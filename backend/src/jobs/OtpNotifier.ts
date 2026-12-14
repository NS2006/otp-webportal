import { prisma } from '../config/prisma.js';
import { sendOtpEmail, type SendOtpEmailFn, type SendOtpEmailParams } from './Mailer.js';
import { formatWib } from '../config/timezone.js';

/** Status pengiriman yang dicatat di tabel otp_notifications. */
export const NOTIFICATION_STATUS = {
  SENT: 'SENT',
  FAILED: 'FAILED',
} as const;

// Batas email yang dikirim bersamaan, agar tidak melebihi batas koneksi SMTP server
const MAX_PARALLEL_EMAILS = 3;

/**
 * Aturan coba ulang email notifikasi.
 *
 * - Hanya kegagalan SEMENTARA yang dicoba ulang (lihat isTemporaryEmailError). Kegagalan permanen,
 *   misalnya alamat tidak dikenal atau login SMTP ditolak, akan gagal lagi sehingga tidak dicoba ulang.
 * - Dicoba ulang SATU kali, 30 detik setelah gagal. Jika gagal lagi, selesai (status tetap FAILED).
 *   Kode OTP biasanya hanya berlaku beberapa menit, jadi jeda dibuat singkat.
 * - Coba ulang berjalan di latar belakang (timer di memori), sehingga request ingest dari perangkat
 *   tidak ikut menunggu. Tidak ada data tambahan yang disimpan: hasil coba ulang hanya memperbarui
 *   baris log yang sama (status, alasan gagal, Message-ID, dan waktu kirim). Jika backend dimatikan
 *   sebelum coba ulang berjalan, coba ulang tidak dilakukan.
 * - Coba ulang dibatalkan jika baru berjalan lebih dari 2 menit setelah gagal (misalnya server sempat
 *   tertahan), agar OTP yang kemungkinan sudah kedaluwarsa tidak dikirim.
 */
export const EMAIL_RETRY_DELAY_MS = 30_000;
export const EMAIL_RETRY_WINDOW_MS = 2 * 60_000;

/** Penjadwal coba ulang: menjalankan `run` setelah `delayMs` milidetik */
export type EmailRetryScheduler = (run: () => Promise<void>, delayMs: number) => void;

// Bawaan: timer yang tidak menahan proses Node tetap hidup
const defaultRetryScheduler: EmailRetryScheduler = (run, delayMs) => {
  setTimeout(() => { void run(); }, delayMs).unref();
};
let scheduleRetry: EmailRetryScheduler = defaultRetryScheduler;

/** Mengganti penjadwal coba ulang (dipakai saat testing); mengembalikan penjadwal sebelumnya. */
export function setEmailRetryScheduler(scheduler: EmailRetryScheduler): EmailRetryScheduler {
  const previous = scheduleRetry;
  scheduleRetry = scheduler;
  return previous;
}

// Kode error koneksi dari Nodemailer / Node.js yang biasanya hanya sementara
const TEMPORARY_ERROR_CODES = new Set([
  'ECONNECTION', 'ESOCKET', 'ETIMEDOUT', 'EDNS',
  'ECONNREFUSED', 'ECONNRESET', 'EPIPE', 'EHOSTUNREACH', 'ENETUNREACH', 'EAI_AGAIN', 'ENOTFOUND',
]);

/**
 * Menentukan apakah kegagalan kirim email bersifat sementara (layak dicoba ulang):
 * - balasan SMTP 4xx, misalnya 421 server sibuk / koneksi diputus, 450/451/452 mailbox sementara tidak tersedia;
 * - server email tidak dapat dihubungi (koneksi ditolak, timeout, DNS).
 * Balasan 5xx (alamat tidak dikenal, login ditolak, pesan ditolak) bersifat permanen.
 */
export function isTemporaryEmailError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const { responseCode, code } = err as { responseCode?: unknown; code?: unknown };
  if (typeof responseCode === 'number') return responseCode >= 400 && responseCode < 500;
  return typeof code === 'string' && TEMPORARY_ERROR_CODES.has(code);
}

// Panjang maksimum kolom VARCHAR(255) di otp_notifications
const MAX_TEXT_LENGTH = 255;

/** Data OTP (plaintext) yang dibutuhkan untuk menyusun email notifikasi. */
export interface OtpNotificationInput {
  otpId: number;
  storeId: number;
  storePhoneNumber: string;
  receivedVia: string;
  type: string;
  receivedDate: Date;
  senderName: string;
  senderPhone: string;
  code: string;
  message: string | null;
}

/** Ringkasan hasil pengiriman email notifikasi. */
export interface OtpNotificationSummary {
  sent: number;
  failed: number;
}

/** Memotong teks agar muat di kolom VARCHAR(255) dan menghapus baris baru. */
const toColumnText = (value: string | undefined | null): string | null => {
  if (!value) return null;
  return value.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT_LENGTH);
};

/** Pesan error yang disimpan di kolom errorMessage */
const errorText = (err: unknown) => toColumnText(err instanceof Error ? err.message : String(err)) ?? 'Unknown error';

/** Isi email notifikasi untuk satu penerima (dipakai saat kirim pertama dan saat coba ulang) */
const buildEmailParams = (input: Omit<OtpNotificationInput, 'otpId' | 'storeId'>, toEmail: string): SendOtpEmailParams => ({
  toEmail,
  otp: input.code,
  otpType: input.type === 'link' ? 'link' : 'code',
  otpFrom: input.receivedVia === 'SMS' ? 'SMS' : 'Whatsapp',
  senderPhone: input.senderPhone,
  senderName: input.senderName,
  receiverPhone: input.storePhoneNumber,
  messageBody: input.message || '',
  // Waktu diterima ditampilkan dalam WIB, tidak bergantung pada zona waktu server
  timestamp: formatWib(input.receivedDate),
});

/**
 * notifyAssignedUsers
 *
 * Mengirim email notifikasi OTP ke setiap user aktif yang di-assign ke store penerima,
 * satu email per penerima, lalu mencatat hasilnya (SENT / FAILED) ke tabel otp_notifications.
 * Penerima yang gagal karena masalah sementara dicoba ulang satu kali 30 detik kemudian.
 *
 * Nama dan email penerima disalin saat pengiriman agar catatan tetap terbaca walaupun
 * data user berubah atau dihapus di kemudian hari. Subjek dan isi email tidak disimpan
 * karena keduanya memuat kode OTP.
 *
 * Kegagalan pengiriman ke satu penerima tidak membatalkan pengiriman ke penerima lain,
 * dan kegagalan mencatat log tidak membatalkan OTP yang sudah tersimpan.
 */
export async function notifyAssignedUsers(
  input: OtpNotificationInput,
  sendEmail: SendOtpEmailFn = sendOtpEmail
): Promise<OtpNotificationSummary> {
  // Ambil daftar user aktif yang di-assign ke store
  const responsibilities = await prisma.userResponsibility.findMany({
    where: { storeId: input.storeId, user: { isActive: true } },
    select: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { userId: 'asc' },
  });

  const recipients = responsibilities
    .map((item) => item.user)
    .filter((user) => Boolean(user.email));

  if (recipients.length === 0) {
    console.log(`Tidak ada user aktif yang di-assign ke store OTP #${input.otpId}; email tidak dikirim.`);
    return { sent: 0, failed: 0 };
  }

  const records: {
    otpId: number;
    userId: number;
    recipientName: string;
    recipientEmail: string;
    status: string;
    errorMessage: string | null;
    smtpMessageId: string | null;
    sentAt: Date;
  }[] = [];

  // Penerima yang gagal karena masalah sementara (akan dicoba ulang satu kali)
  const retryRecipients: EmailRecipient[] = [];

  // Kirim per penerima, maksimal MAX_PARALLEL_EMAILS email sekaligus
  for (let i = 0; i < recipients.length; i += MAX_PARALLEL_EMAILS) {
    const batch = recipients.slice(i, i + MAX_PARALLEL_EMAILS);

    const results = await Promise.all(
      batch.map(async (user) => {
        try {
          const messageId = await sendEmail(buildEmailParams(input, user.email));
          return { user, status: NOTIFICATION_STATUS.SENT, errorMessage: null, smtpMessageId: toColumnText(messageId), retry: false };
        } catch (err: unknown) {
          return { user, status: NOTIFICATION_STATUS.FAILED, errorMessage: errorText(err), smtpMessageId: null, retry: isTemporaryEmailError(err) };
        }
      })
    );

    const attemptedAt = new Date();
    for (const result of results) {
      records.push({
        otpId: input.otpId,
        userId: result.user.id,
        recipientName: result.user.name.slice(0, MAX_TEXT_LENGTH),
        recipientEmail: result.user.email.slice(0, MAX_TEXT_LENGTH),
        status: result.status,
        errorMessage: result.errorMessage,
        smtpMessageId: result.smtpMessageId,
        sentAt: attemptedAt,
      });
      if (result.retry) retryRecipients.push(result.user);
    }
  }

  const sent = records.filter((r) => r.status === NOTIFICATION_STATUS.SENT).length;
  const failed = records.length - sent;

  // Catat hasil pengiriman; jika gagal, hasilnya tetap muncul di log server
  try {
    await prisma.otpNotification.createMany({ data: records });
  } catch (err: unknown) {
    console.error(
      `Gagal mencatat log notifikasi OTP #${input.otpId}:`,
      err instanceof Error ? err.message : err,
      records.map((r) => `${r.recipientEmail}=${r.status}`).join(', ')
    );
  }

  console.log(
    `Email notifikasi OTP #${input.otpId}: ${sent} terkirim, ${failed} gagal` +
    (retryRecipients.length > 0 ? ` (${retryRecipients.length} dicoba ulang dalam ${EMAIL_RETRY_DELAY_MS / 1000} detik).` : '.')
  );

  // Jadwalkan satu kali coba ulang untuk kegagalan sementara
  if (retryRecipients.length > 0) {
    const failedAt = Date.now();
    scheduleRetry(async () => {
      try {
        await retryFailedEmails(input, retryRecipients, failedAt, sendEmail);
      } catch (err: unknown) {
        console.error(`Gagal mencoba ulang email notifikasi OTP #${input.otpId}:`, err instanceof Error ? err.message : err);
      }
    }, EMAIL_RETRY_DELAY_MS);
  }

  return { sent, failed };
}

/** Penerima email (disalin dari data user saat pengiriman pertama) */
interface EmailRecipient {
  id: number;
  name: string;
  email: string;
}

/**
 * retryFailedEmails
 *
 * Satu-satunya coba ulang untuk penerima yang gagal sementara: mengirim ulang email yang sama ke
 * alamat yang sama, lalu memperbarui baris log penerima tersebut (status, alasan gagal, Message-ID,
 * dan waktu kirim). Tidak ada coba ulang berikutnya. Dibatalkan jika sudah lebih dari 2 menit sejak gagal.
 */
export async function retryFailedEmails(
  input: OtpNotificationInput,
  recipients: EmailRecipient[],
  failedAt: number,
  sendEmail: SendOtpEmailFn = sendOtpEmail,
  now: number = Date.now()
): Promise<OtpNotificationSummary> {
  if (now - failedAt > EMAIL_RETRY_WINDOW_MS) {
    console.log(`Coba ulang email notifikasi OTP #${input.otpId} dibatalkan: lebih dari 2 menit sejak gagal.`);
    return { sent: 0, failed: 0 };
  }

  let sent = 0;
  let failed = 0;

  for (let i = 0; i < recipients.length; i += MAX_PARALLEL_EMAILS) {
    await Promise.all(recipients.slice(i, i + MAX_PARALLEL_EMAILS).map(async (user) => {
      let result: { status: string; errorMessage: string | null; smtpMessageId: string | null };
      try {
        const messageId = await sendEmail(buildEmailParams(input, user.email));
        result = { status: NOTIFICATION_STATUS.SENT, errorMessage: null, smtpMessageId: toColumnText(messageId) };
        sent++;
      } catch (err: unknown) {
        result = { status: NOTIFICATION_STATUS.FAILED, errorMessage: errorText(err), smtpMessageId: null };
        failed++;
      }

      // Perbarui baris log yang sama milik penerima ini
      try {
        await prisma.otpNotification.updateMany({
          where: {
            otpId: input.otpId,
            userId: user.id,
            recipientEmail: user.email.slice(0, MAX_TEXT_LENGTH),
            status: NOTIFICATION_STATUS.FAILED,
          },
          data: { ...result, sentAt: new Date() },
        });
      } catch (err: unknown) {
        console.error(
          `Gagal mencatat hasil coba ulang email OTP #${input.otpId} ke ${user.email} (${result.status}):`,
          err instanceof Error ? err.message : err
        );
      }
    }));
  }

  console.log(`Coba ulang email notifikasi OTP #${input.otpId}: ${sent} terkirim, ${failed} gagal.`);
  return { sent, failed };
}
