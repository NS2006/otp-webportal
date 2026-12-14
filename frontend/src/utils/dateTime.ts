/**
 * Zona waktu aplikasi.
 *
 * Seluruh waktu di portal ditampilkan dalam WIB (Asia/Jakarta, UTC+7), tidak bergantung pada
 * zona waktu komputer pengguna. WIB tidak memakai daylight saving, sehingga selisihnya selalu +7 jam.
 */
export const APP_TIME_ZONE = "Asia/Jakarta";

/** Label zona waktu yang ditampilkan bersama waktu (misalnya di file Excel) */
export const APP_TIME_ZONE_LABEL = "WIB";

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Komponen tanggal & jam menurut WIB (bulan 1-12) */
export interface WibDateParts {
  year: number;
  month: number;
  day: number;
  hours: number;
  minutes: number;
  seconds: number;
}

/** Memecah sebuah waktu menjadi komponen tanggal & jam WIB */
export const toWibParts = (value: string | Date): WibDateParts => {
  const shifted = new Date(new Date(value).getTime() + WIB_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hours: shifted.getUTCHours(),
    minutes: shifted.getUTCMinutes(),
    seconds: shifted.getUTCSeconds(),
  };
};
