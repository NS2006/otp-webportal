import { useState, useEffect } from "react";
import { Save, Clock, ShieldAlert } from "lucide-react";
import { useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { RETENTION_LIMITS, SettingsService } from "../../services/SettingsService";
import { BlueBanner, BlueButton, BlueCard, BlueSpinner, BlueTextField } from "../../components/blue";
import type { LayoutContextType } from "../../layouts/MainLayout";

/**
 * ManageSettings Page
 * 
 * Halaman untuk mengkonfigurasi masa penyimpanan OTP yang dibersihkan otomatis:
 * - Konten OTP (kode & pesan) dalam hitungan hari
 * - Histori OTP (data penerimaan, reveal, dan log email) dalam hitungan bulan
 */
export default function ManageSettings() {
  const { t } = useTranslation();
  
  // State lokal untuk konfigurasi retensi (disimpan sebagai teks agar input bisa dikosongkan saat mengetik),
  // status loading data, dan status proses penyimpanan
  const [contentDays, setContentDays] = useState<string>("7");
  const [historyMonths, setHistoryMonths] = useState<string>("6");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  const { contentDays: contentLimits, historyMonths: historyLimits, minDaysPerMonth } = RETENTION_LIMITS;

  /**
   * Memvalidasi input retensi. Aturan sama dengan validasi di backend:
   * bilangan bulat dalam batas, dan histori harus lebih lama dari konten
   * (1 bulan dihitung 28 hari, bulan terpendek).
   */
  const validate = (): { contentError?: string; historyError?: string } => {
    const days = Number(contentDays);
    const months = Number(historyMonths);
    const errors: { contentError?: string; historyError?: string } = {};

    if (contentDays.trim() === "" || !Number.isInteger(days) || days < contentLimits.min || days > contentLimits.max) {
      errors.contentError = t("manageSettings.errors.contentRange", { min: contentLimits.min, max: contentLimits.max });
    }
    if (historyMonths.trim() === "" || !Number.isInteger(months) || months < historyLimits.min || months > historyLimits.max) {
      errors.historyError = t("manageSettings.errors.historyRange", { min: historyLimits.min, max: historyLimits.max });
    }
    if (!errors.contentError && !errors.historyError && days >= months * minDaysPerMonth) {
      errors.historyError = t("manageSettings.errors.historyTooShort", { days: minDaysPerMonth });
    }
    return errors;
  };

  const { contentError, historyError } = validate();

  // Mengambil fungsi penampil modal feedback global dari parent layout
  const { showFeedbackModal } = useOutletContext<LayoutContextType>();

  /**
   * Mengambil data konfigurasi pengaturan sistem dari server saat komponen dimuat.
   */
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const data = await SettingsService.getSettings();
        setContentDays(String(data.otpContentRetentionDays));
        setHistoryMonths(String(data.otpHistoryRetentionMonths));
      } catch (error) {
        console.error(error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchSettings();
  }, []);

  /**
   * Menangani submit form untuk update konfigurasi.
   */
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (contentError || historyError) return;
    setIsSaving(true);

    try {
      await SettingsService.updateSettings({
        otpContentRetentionDays: Number(contentDays),
        otpHistoryRetentionMonths: Number(historyMonths),
      });
      showFeedbackModal(
        "success", 
        t("manageSettings.feedback.successTitle", "Saved!"), 
        t("manageSettings.feedback.successMessage", "System settings updated successfully.")
      );
    } catch (error: any) {
      showFeedbackModal(
        "error", 
        t("manageSettings.feedback.errorTitle", "Failed!"), 
        error.message || t("manageSettings.feedback.errorMessage", "Failed to save settings.")
      );
    } finally {
      setIsSaving(false);
    }
  };

  // Tampilan loading
  if (isLoading) {
    return (
      <div className="flex justify-center items-center h-64">
        <BlueSpinner size="lg" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl space-y-6">

      {/* Header Judul & Deskripsi Halaman */}
      <div>
        <h1 className="text-headline-3 text-ink">
          {t("manageSettings.title", "System Settings")}
        </h1>
        <p className="mt-1 text-body-2 text-ink-medium">
          {t("manageSettings.subtitle", "Configure global parameters and automated jobs for the application.")}
        </p>
      </div>

      {/* Kontainer Utama Form Pengaturan (form membungkus kartu agar tombol Save di footer tetap ikut submit) */}
      <form onSubmit={handleSave}>
        <BlueCard
          // Header Bagian Pengaturan
          title={
            <span className="flex items-center gap-2">
              <Clock size={18} className="text-icon" />
              {t("manageSettings.sectionTitle", "Auto-Cleanup & Retention")}
            </span>
          }
          // Tombol Save
          footer={
            <div className="flex justify-end">
              <BlueButton
                type="submit"
                loading={isSaving}
                disabled={Boolean(contentError || historyError)}
                icon={<Save size={18} />}
              >
                {isSaving
                  ? t("manageSettings.saving", "Saving...")
                  : t("manageSettings.saveButton", "Save Settings")
                }
              </BlueButton>
            </div>
          }
        >
          <div className="space-y-6">

            {/* Banner Warning */}
            <BlueBanner
              variant="alert"
              icon={<ShieldAlert size={18} />}
              title={t("manageSettings.warningTitle", "Automated Deletion Warning")}
            >
              {t("manageSettings.warningText", "Every midnight the system removes OTP codes and messages older than the content retention, then deletes whole OTP records older than the history retention. Deleted data cannot be restored.")}
            </BlueBanner>

            {/* Retensi konten OTP (satuan hari ditampilkan di dalam field) */}
            <div>
              <BlueTextField
                type="number"
                inputMode="numeric"
                min={contentLimits.min}
                max={contentLimits.max}
                step={1}
                value={contentDays}
                onChange={(e) => setContentDays(e.target.value)}
                label={t("manageSettings.labelContentRetention", "OTP Content Retention")}
                trailing={
                  <span className="text-body-2 text-ink-medium">
                    {t("manageSettings.daysUnit", "Days")}
                  </span>
                }
                error={contentError}
                className="w-full sm:w-60"
                required
              />
              {/* Keterangan di luar field agar tidak terpotong oleh lebar input */}
              <p className="mt-1 text-caption-1 text-ink-medium">
                {t("manageSettings.contentRetentionHelp", "How long the OTP code and original message are kept. After this, the OTP stays in the list as archived and can no longer be revealed.")}
              </p>
              <p className="mt-0.5 text-caption-1 text-ink-medium">
                {t("manageSettings.contentRecommendation", "Recommended: 7 - 14 days.")}
              </p>
            </div>

            {/* Retensi histori OTP (satuan bulan) */}
            <div>
              <BlueTextField
                type="number"
                inputMode="numeric"
                min={historyLimits.min}
                max={historyLimits.max}
                step={1}
                value={historyMonths}
                onChange={(e) => setHistoryMonths(e.target.value)}
                label={t("manageSettings.labelHistoryRetention", "OTP History Retention")}
                trailing={
                  <span className="text-body-2 text-ink-medium">
                    {t("manageSettings.monthsUnit", "Months")}
                  </span>
                }
                error={historyError}
                className="w-full sm:w-60"
                required
              />
              <p className="mt-1 text-caption-1 text-ink-medium">
                {t("manageSettings.historyRetentionHelp", "How long the OTP receipt details (store, sender, channel, time), reveal records and email logs are kept. Must be longer than the content retention.")}
              </p>
            </div>
          </div>
        </BlueCard>
      </form>
    </div>
  );
}