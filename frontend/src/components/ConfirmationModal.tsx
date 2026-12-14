import { AlertTriangle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { BlueButton, BlueModal } from "./blue";
import type { ConfirmationModalProps } from "../types/Props";

/**
 * ConfirmationModal Component
 * Komponen modal dialog konfirmasi yang mendukung berbagai tipe tema (danger, warning, info)
 */
export default function ConfirmationModal({
  isOpen,
  onClose,
  onConfirm,
  title,
  message,
  confirmText,
  cancelText,
  type = "danger",
  isLoading = false,
}: ConfirmationModalProps) {
  const { t } = useTranslation();

  // Teks fallback menggunakan i18n jika props tidak diberikan oleh komponen induk
  const resolvedTitle = title || t("confirmationModal.defaultTitle", "Konfirmasi");
  const resolvedConfirmText = confirmText || t("confirmationModal.defaultConfirm", "Ya, Lanjutkan");
  const resolvedCancelText = cancelText || t("common.cancel", "Batal");
  const resolvedLoadingText = t("confirmationModal.loading", "Memproses...");

  // Konfigurasi tema warna ikon berdasarkan tipe modal (danger / warning / info)
  const iconTheme = {
    danger: "bg-danger-low text-danger",
    warning: "bg-alert-low text-alert",
    info: "bg-info-low text-info",
  }[type];

  return (
    <BlueModal
      open={isOpen}
      onClose={onClose}
      title={resolvedTitle}
      size="sm"
      closeOnBackdrop={!isLoading}
      footer={
        <>
          {/* Tombol Aksi (Batal & Konfirmasi) */}
          <BlueButton prominence="secondary" size="sm" className="flex-1" onClick={onClose} disabled={isLoading}>
            {resolvedCancelText}
          </BlueButton>
          <BlueButton
            color={type === "danger" ? "danger" : "common"}
            size="sm"
            className="flex-1"
            onClick={onConfirm}
            loading={isLoading}
          >
            {isLoading ? resolvedLoadingText : resolvedConfirmText}
          </BlueButton>
        </>
      }
    >
      <div className="flex items-start gap-3">

        {/* Ikon Peringatan dengan Warna Tema Dinamis */}
        <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${iconTheme}`}>
          <AlertTriangle size={20} />
        </div>

        {/* Pesan Detail Konfirmasi */}
        <p className="text-body-2 text-ink-medium pt-2.5">
          {message}
        </p>

      </div>
    </BlueModal>
  );
}
