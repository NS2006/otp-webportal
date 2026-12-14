import { API_BASE_URL } from "../App";

/** Pengaturan retensi OTP */
export interface RetentionSettings {
  /** Lama kode & pesan OTP disimpan (hari) */
  otpContentRetentionDays: number;
  /** Lama histori OTP disimpan (bulan) */
  otpHistoryRetentionMonths: number;
}

/**
 * Batas nilai retensi. Harus sama dengan RETENTION_LIMITS di backend (jobs/OtpCleanup.ts).
 * Histori harus lebih lama dari konten; 1 bulan dihitung 28 hari (bulan terpendek).
 */
export const RETENTION_LIMITS = {
  contentDays: { min: 1, max: 90 },
  historyMonths: { min: 1, max: 24 },
  minDaysPerMonth: 28,
} as const;

export const SettingsService = {
  /**
   * Mengambil data konfigurasi pengaturan sistem global dari server.
   */
  getSettings: async (): Promise<RetentionSettings> => {
    const response = await fetch(`${API_BASE_URL}/api/settings`);
    if (!response.ok) throw new Error("Gagal mengambil pengaturan");
    return response.json();
  },

  /**
   * Memperbarui parameter konfigurasi pengaturan sistem global:
   * masa retensi konten OTP (hari) dan histori OTP (bulan).
   */
  updateSettings: async (settings: RetentionSettings): Promise<RetentionSettings> => {
    const response = await fetch(`${API_BASE_URL}/api/settings`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    if (!response.ok) {
      // Teruskan pesan validasi dari server jika ada
      const body = await response.json().catch(() => null);
      throw new Error(body?.message || "Gagal menyimpan pengaturan");
    }
    return response.json();
  }
};