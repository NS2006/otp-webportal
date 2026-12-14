// backend/src/jobs/OtpCleanup.ts
import cron from 'node-cron';
import { prisma } from '../config/prisma.js';
import { APP_TIME_ZONE, WIB_OFFSET_MS } from '../config/timezone.js';

/**
 * Aturan retensi OTP.
 *
 * - Konten (kode & pesan, tabel otp_contents) disimpan dalam hitungan HARI.
 * - Histori (header OTP, reveal, dan log notifikasi email) disimpan dalam hitungan BULAN.
 *
 * Histori harus selalu lebih lama dari konten. Karena bulan terpendek berisi 28 hari,
 * aturannya: retensi konten (hari) < retensi histori (bulan) x 28.
 *
 * Batas ini juga dipakai di frontend (ManageSettings), pastikan keduanya tetap sama.
 */
export const RETENTION_LIMITS = {
  contentDays: { min: 1, max: 90, default: 7 },
  historyMonths: { min: 1, max: 24, default: 6 },
} as const;

export const MIN_DAYS_PER_MONTH = 28;

// Jumlah OTP yang diproses per batch agar query dan lock tabel tetap singkat
const BATCH_SIZE = 500;

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface RetentionSettings {
  otpContentRetentionDays: number;
  otpHistoryRetentionMonths: number;
}

/**
 * Memvalidasi kombinasi retensi konten (hari) dan histori (bulan).
 *
 * @returns Pesan error (bahasa Inggris) atau null jika valid.
 */
export function validateRetentionSettings(contentDays: unknown, historyMonths: unknown): string | null {
  const { contentDays: c, historyMonths: h } = RETENTION_LIMITS;

  if (typeof contentDays !== 'number' || !Number.isInteger(contentDays) || contentDays < c.min || contentDays > c.max) {
    return `Content retention must be a whole number of days between ${c.min} and ${c.max}.`;
  }
  if (typeof historyMonths !== 'number' || !Number.isInteger(historyMonths) || historyMonths < h.min || historyMonths > h.max) {
    return `History retention must be a whole number of months between ${h.min} and ${h.max}.`;
  }
  if (contentDays >= historyMonths * MIN_DAYS_PER_MONTH) {
    return `History retention must be longer than content retention (1 month counts as ${MIN_DAYS_PER_MONTH} days).`;
  }
  return null;
}

/**
 * Mengurangi tanggal sebanyak N hari.
 */
export function subtractDays(date: Date, days: number): Date {
  return new Date(date.getTime() - days * MS_PER_DAY);
}

/**
 * Mengurangi tanggal sebanyak N bulan menurut kalender WIB. Jika tanggalnya tidak ada di bulan
 * tujuan, dipakai hari terakhir bulan tersebut, sama seperti DATE_SUB di MySQL
 * (contoh: 31 Maret - 1 bulan = 28/29 Februari, bukan 3 Maret). Jam (WIB) tetap sama.
 */
export function subtractMonths(date: Date, months: number): Date {
  // Geser ke "jam dinding" WIB, hitung bulan kalendernya, lalu geser kembali ke instan aslinya
  const wib = new Date(date.getTime() + WIB_OFFSET_MS);
  const year = wib.getUTCFullYear();
  const month = wib.getUTCMonth() - months;
  const lastDayOfTargetMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();

  wib.setUTCFullYear(year, month, Math.min(wib.getUTCDate(), lastDayOfTargetMonth));
  return new Date(wib.getTime() - WIB_OFFSET_MS);
}

/**
 * Mengambil pengaturan retensi dari database. Nilai yang kosong atau di luar batas
 * diganti nilai default agar job tidak pernah menghapus data secara berlebihan.
 */
export async function getRetentionSettings(): Promise<RetentionSettings> {
  const setting = await prisma.systemSetting.findUnique({
    where: { id: 'default' },
  });

  const contentDays = setting?.otpContentRetentionDays;
  const historyMonths = setting?.otpHistoryRetentionMonths;

  if (setting && validateRetentionSettings(contentDays, historyMonths) === null) {
    return {
      otpContentRetentionDays: contentDays!,
      otpHistoryRetentionMonths: historyMonths!,
    };
  }

  if (setting) {
    console.warn(
      `[CRON] Pengaturan retensi tidak valid (konten ${contentDays} hari, histori ${historyMonths} bulan); memakai nilai default.`
    );
  }

  return {
    otpContentRetentionDays: RETENTION_LIMITS.contentDays.default,
    otpHistoryRetentionMonths: RETENTION_LIMITS.historyMonths.default,
  };
}

/**
 * Tahap 1 — purge konten.
 *
 * Menghapus kode & pesan (otp_contents) dari OTP yang lebih lama dari retensi konten,
 * lalu menandai header OTP dengan contentPurgedAt. Header, reveal, dan log notifikasi
 * tetap disimpan.
 */
export async function purgeExpiredOtpContent(now: Date = new Date()) {
  const { otpContentRetentionDays } = await getRetentionSettings();
  const cutoff = subtractDays(now, otpContentRetentionDays);

  let purged = 0;
  while (true) {
    const batch = await prisma.otp.findMany({
      where: { receivedDate: { lt: cutoff }, contentPurgedAt: null },
      select: { id: true },
      orderBy: { id: 'asc' },
      take: BATCH_SIZE,
    });
    if (batch.length === 0) break;

    const ids = batch.map((otp) => otp.id);

    // Hapus konten dan tandai header dalam satu transaksi
    const [, marked] = await prisma.$transaction([
      prisma.otpContent.deleteMany({ where: { otpId: { in: ids } } }),
      prisma.otp.updateMany({
        where: { id: { in: ids }, contentPurgedAt: null },
        data: { contentPurgedAt: now },
      }),
    ]);
    purged += marked.count;
  }

  return { purged, cutoff, retentionDays: otpContentRetentionDays };
}

/**
 * Tahap 2 — hapus histori.
 *
 * Menghapus OTP yang lebih lama dari retensi histori. Konten, reveal, dan log notifikasi
 * milik OTP tersebut ikut terhapus melalui ON DELETE CASCADE.
 */
export async function deleteExpiredOtpHistory(now: Date = new Date()) {
  const { otpHistoryRetentionMonths } = await getRetentionSettings();
  const cutoff = subtractMonths(now, otpHistoryRetentionMonths);

  let deleted = 0;
  while (true) {
    const batch = await prisma.otp.findMany({
      where: { receivedDate: { lt: cutoff } },
      select: { id: true },
      orderBy: { id: 'asc' },
      take: BATCH_SIZE,
    });
    if (batch.length === 0) break;

    const result = await prisma.otp.deleteMany({
      where: { id: { in: batch.map((otp) => otp.id) } },
    });
    deleted += result.count;
  }

  return { deleted, cutoff, retentionMonths: otpHistoryRetentionMonths };
}

/**
 * Mendaftarkan dua job harian (WIB, tidak bergantung pada zona waktu server):
 * - 00:00 WIB purge konten OTP (hari)
 * - 00:30 WIB hapus histori OTP (bulan), diberi jeda agar kedua job tidak berjalan bersamaan
 */
export const startOtpCleanupJobs = () => {
  cron.schedule('0 0 * * *', async () => {
    console.log('[CRON] Memulai purge konten OTP kedaluwarsa...');
    try {
      const { purged, retentionDays } = await purgeExpiredOtpContent();
      console.log(`[CRON] Konten ${purged} OTP yang berumur lebih dari ${retentionDays} hari berhasil dihapus.`);
    } catch (error) {
      console.error('[CRON] Gagal menjalankan purge konten OTP:', error);
    }
  }, { name: 'otp-content-purge', noOverlap: true, timezone: APP_TIME_ZONE });

  cron.schedule('30 0 * * *', async () => {
    console.log('[CRON] Memulai penghapusan histori OTP kedaluwarsa...');
    try {
      const { deleted, retentionMonths } = await deleteExpiredOtpHistory();
      console.log(`[CRON] ${deleted} OTP yang berumur lebih dari ${retentionMonths} bulan berhasil dihapus beserta reveal & log notifikasinya.`);
    } catch (error) {
      console.error('[CRON] Gagal menjalankan penghapusan histori OTP:', error);
    }
  }, { name: 'otp-history-cleanup', noOverlap: true, timezone: APP_TIME_ZONE });
};
