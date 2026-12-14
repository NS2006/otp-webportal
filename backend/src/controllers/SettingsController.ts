import type { Request, Response } from 'express';
import { prisma } from '../config/prisma.js'; 
import { RETENTION_LIMITS, validateRetentionSettings } from '../jobs/OtpCleanup.js';

/**
 * Mengubah input angka dari body request (number atau string angka) menjadi number.
 * Nilai lain dikembalikan apa adanya agar ditolak oleh validasi.
 */
const toNumberInput = (value: unknown): unknown => {
  if (typeof value === 'string' && value.trim() !== '') return Number(value);
  return value;
};

/**
 * getSettings 
 * 
 * Mengambil konfigurasi pengaturan sistem global aplikasi (masa retensi konten & histori OTP)
 * berdasarkan pengenal unik default ('default').
 */
export const getSettings = async (req: Request, res: Response) => {
  try {
    const setting = await prisma.systemSetting.findUnique({
      where: { id: 'default' }
    });

    // Jika belum ada di database, kirimkan nilai fallback default
    return res.status(200).json(setting || {
      id: 'default',
      otpContentRetentionDays: RETENTION_LIMITS.contentDays.default,
      otpHistoryRetentionMonths: RETENTION_LIMITS.historyMonths.default,
    });
  } catch (error) {
    console.error("Error fetching settings:", error);
    return res.status(500).json({ message: "Failed to fetch settings" });
  }
}

/**
 * updateSettings
 * 
 * Update atau membuat konfigurasi parameter pengaturan sistem global:
 * - otpContentRetentionDays   : lama kode & pesan OTP disimpan (hari)
 * - otpHistoryRetentionMonths : lama histori OTP disimpan (bulan), harus lebih lama dari konten
 */
export const updateSettings = async (req: Request, res: Response) => {
  try {
    const contentDays = toNumberInput(req.body?.otpContentRetentionDays);
    const historyMonths = toNumberInput(req.body?.otpHistoryRetentionMonths);

    // Validasi kedua nilai retensi dan aturan "histori lebih lama dari konten"
    const validationError = validateRetentionSettings(contentDays, historyMonths);
    if (validationError) {
      return res.status(400).json({ message: validationError });
    }

    const data = {
      otpContentRetentionDays: contentDays as number,
      otpHistoryRetentionMonths: historyMonths as number,
    };

    // Upsert: Memperbarui data jika ID 'default' sudah ada, atau membuat baru jika belum ada
    const updatedSetting = await prisma.systemSetting.upsert({
      where: { id: 'default' },
      update: data,
      create: { id: 'default', ...data }
    });

    return res.status(200).json(updatedSetting);
  } catch (error) {
    console.error("Error updating settings:", error);
    return res.status(500).json({ message: "Failed to update settings" });
  }
}
