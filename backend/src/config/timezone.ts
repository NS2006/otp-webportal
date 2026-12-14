/**
 * Zona waktu aplikasi.
 *
 * Seluruh aplikasi memakai WIB (Asia/Jakarta, UTC+7): tampilan waktu, filter tanggal, perhitungan
 * hari/bulan retensi, dan jadwal job. Waktu tetap disimpan di database sebagai instan UTC; WIB
 * hanya dipakai saat menafsirkan atau menampilkan tanggal kalender. WIB tidak memakai daylight
 * saving, sehingga selisihnya selalu +07:00.
 */
export const APP_TIME_ZONE = 'Asia/Jakarta';

/** Selisih WIB terhadap UTC dalam format ISO 8601 */
export const WIB_OFFSET = '+07:00';

/** Selisih WIB terhadap UTC dalam milidetik */
export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

const DATE_ONLY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Awal hari kalender WIB (00:00:00.000 WIB) dari tanggal "YYYY-MM-DD".
 * Mengembalikan null jika format tanggal tidak valid.
 */
export const startOfWibDay = (date: string): Date | null => {
  if (!DATE_ONLY_PATTERN.test(date)) return null;
  const result = new Date(`${date}T00:00:00.000${WIB_OFFSET}`);
  return isNaN(result.getTime()) ? null : result;
};

/**
 * Akhir hari kalender WIB (23:59:59.999 WIB) dari tanggal "YYYY-MM-DD".
 * Mengembalikan null jika format tanggal tidak valid.
 */
export const endOfWibDay = (date: string): Date | null => {
  if (!DATE_ONLY_PATTERN.test(date)) return null;
  const result = new Date(`${date}T23:59:59.999${WIB_OFFSET}`);
  return isNaN(result.getTime()) ? null : result;
};

/**
 * Kondisi rentang tanggal (Prisma) untuk filter "dari tanggal ... sampai tanggal ..." dalam hari WIB.
 * Mengembalikan undefined jika kedua tanggal kosong atau tidak valid.
 */
export const wibDateRange = (startDate?: string, endDate?: string) => {
  const gte = startDate ? startOfWibDay(startDate) : null;
  const lte = endDate ? endOfWibDay(endDate) : null;
  if (!gte && !lte) return undefined;
  return { ...(gte ? { gte } : {}), ...(lte ? { lte } : {}) };
};

/** Format tanggal & jam WIB untuk email dan log, contoh "14 Des 2026, 13.55.31 WIB" */
export const formatWib = (date: Date): string =>
  `${date.toLocaleString('id-ID', {
    timeZone: APP_TIME_ZONE,
    dateStyle: 'medium',
    timeStyle: 'medium',
    hour12: false,
  })} WIB`;
