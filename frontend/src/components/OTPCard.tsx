import { useState } from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import { Archive, Clock, Mail, Store as StoreIcon, Send } from "lucide-react";
import { useTranslation } from "react-i18next";
import ConfirmationModal from "./ConfirmationModal";
import OTPChannelBadge from "./OTPChannelBadge";
import OTPContent from "./OTPContent";
import OTPDetailModal from "./OTPDetailModal";
import { ApiError, OTPService, OTP_CONTENT_PURGED_STATUS, countNotifications } from "../services/OTPService";
import type { LayoutContextType } from "../layouts/MainLayout";
import { useOutletContext } from "react-router-dom";
import { BlueBadge } from "./blue";
import type { Otp, OtpRevealInfo } from "../types/Model";
import { APP_TIME_ZONE } from "../utils/dateTime";

interface OtpCardProps {
  /** Objek data record OTP yang akan ditampilkan di dalam kartu */
  otp: Otp;
}

// Jumlah nama penerima email yang ditampilkan langsung di kartu sebelum diringkas menjadi "+N"
const MAX_VISIBLE_RECIPIENTS = 2;

type CombinedContextType = LayoutContextType;

/**
 * OTPCard Component
 *
 * Komponen kartu interaktif untuk merender informasi detail rekaman OTP masuk,
 * termasuk informasi store, pengirim, saluran penerimaan, pesan asli, serta fitur salin kode/tautan.
 * Klik kartu untuk membuka modal detail OTP (status reveal dan penerima email notifikasi);
 * status reveal dibagi bersama antara kartu dan modal.
 */
export default function OTPCard({ otp }: OtpCardProps) {
  const { t, i18n } = useTranslation();

  // State lokal (status reveal dan data OTP diambil dari data awal kartu)
  const [isOtpRevealed, setIsOtpRevealed] = useState(otp.isRevealed);
  const [revealInfo, setRevealInfo] = useState<OtpRevealInfo | null>(otp.reveal);
  const [showRevealConfirmation, setShowRevealConfirmation] = useState(false);
  const [showDetail, setShowDetail] = useState(false);

  // Konten (kode & pesan) sudah dihapus oleh job retensi: dari data server, atau
  // terdeteksi saat reveal (job berjalan ketika halaman masih terbuka)
  const [isContentPurged, setIsContentPurged] = useState(otp.contentPurgedAt !== null);

  const [revealedOtp, setRevealedOtp] = useState<{
    code: string | null;
    message: string | null;
  }>({
    code: otp.code,
    message: otp.message,
  });

  // Ringkasan penerima email notifikasi
  const notifications = otp.notifications ?? [];
  const { failed: failedEmails } = countNotifications(notifications);
  const visibleRecipients = notifications.slice(0, MAX_VISIBLE_RECIPIENTS).map((n) => n.recipientName);
  const hiddenRecipientCount = notifications.length - visibleRecipients.length;

  // Mengambil modal feedback global dari parent layout
  const { showFeedbackModal } = useOutletContext<CombinedContextType>();

  /**
     * Menangani proses konfirmasi melihat OTP.
     */
  const handleConfirmReveal = async () => {
    try {
      const response = await OTPService.revealOTP(otp.id);

      setRevealedOtp({
        code: response.data.code,
        message: response.data.message,
      });
      setRevealInfo(response.data.reveal ?? null);

      showFeedbackModal(
        "success",
        t("otps.feedback.successTitle", "Berhasil!"),
        t("otps.feedback.revealSuccess", "OTP berhasil ditampilkan.")
      );

      setIsOtpRevealed(true);
    } catch (error: any) {
      console.error("Error revealing OTP:", error);

      // Konten sudah dihapus sesuai masa retensi: ubah kartu ke tampilan arsip
      if (error instanceof ApiError && error.status === OTP_CONTENT_PURGED_STATUS) {
        setIsContentPurged(true);
        showFeedbackModal(
          "error",
          t("otps.feedback.contentExpiredTitle", "Content expired"),
          t("otps.feedback.contentExpired", "The code and message of this OTP were already deleted under the retention policy.")
        );
        return;
      }

      showFeedbackModal(
        "error",
        t("otps.feedback.errorTitle", "Gagal!"),
        error.message ||
        t("otps.feedback.revealError", "Gagal menampilkan OTP.")
      );
    } finally {
      setShowRevealConfirmation(false);
    }
  };

  /**
   * Membuka modal detail saat kartu diklik. Klik pada tombol/tautan di dalam kartu, klik yang
   * berasal dari modal (portal), dan klik setelah menyeleksi teks tidak membuka detail.
   */
  const handleCardClick = (e: MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (!e.currentTarget.contains(target)) return;
    if (target.closest("button, a")) return;
    if (window.getSelection()?.toString()) return;
    setShowDetail(true);
  };

  /** Enter / Spasi pada kartu yang sedang fokus juga membuka detail */
  const handleCardKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setShowDetail(true);
    }
  };

  // Format bahasa pada i18n ('id-ID' atau 'en-US')
  const localeLang = i18n.language === 'id' ? 'id-ID' : 'en-US';

  /**
   * Memformat tanggal ke format lokal yang ringkas (tanggal & jam).
   */
  const formatDateTime = (date: string) =>
    new Date(date).toLocaleString(localeLang, {
      timeZone: APP_TIME_ZONE,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });

  // Kode & pesan beserta tombol reveal/salin; sama persis di kartu dan di modal detail
  const contentProps = {
    type: otp.type,
    hasMessage: otp.hasMessage,
    isRevealed: isOtpRevealed,
    isContentPurged,
    contentPurgedAt: otp.contentPurgedAt,
    code: revealedOtp.code,
    message: revealedOtp.message,
    reveal: revealInfo,
    onRevealClick: () => setShowRevealConfirmation(true),
  };

  return (
    <div
      tabIndex={0}
      onClick={handleCardClick}
      onKeyDown={handleCardKeyDown}
      title={t("otpDetail.openHint", "View OTP details")}
      className="p-5 rounded-2xl border border-line-medium bg-surface hover:border-info-border-low transition-colors space-y-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-info"
    >

      {/* Header: Informasi Store, Pengirim, Saluran, dan Waktu */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-line-medium pb-4">
        <div className="space-y-2 min-w-0">

          {/* Informasi Nama Store */}
          <div className="flex items-center gap-2">
            <StoreIcon size={18} className="text-info shrink-0" />
            <span className="text-subtitle-1 text-ink">{otp.storeName}</span>
          </div>

          {/* Informasi Pengirim & Saluran Penerimaan */}
          <div className="flex items-center gap-2 text-body-2 text-ink-medium flex-wrap">
            <span className="flex items-center gap-1.5">
              <Send size={14} className="text-icon" />
              {t("otps.card.from", "Dari")}: <strong className="font-semibold text-ink">{otp.senderName}</strong>
            </span>
            <span className="text-ink-low">•</span>
            <span className="flex items-center gap-1.5">
              {t("otps.card.via", "Melalui")}: <OTPChannelBadge via={otp.receivedVia} />
            </span>
            {isContentPurged && (
              <BlueBadge color="gray" icon={<Archive size={12} />}>
                {t("otps.card.archived", "Archived")}
              </BlueBadge>
            )}
          </div>

          {/* Ringkasan penerima email notifikasi (daftar lengkap ada di modal detail) */}
          <div className="flex items-center gap-2 text-caption-1 text-ink-medium flex-wrap">
            <Mail size={14} className="text-icon shrink-0" />
            {notifications.length === 0 ? (
              <span className="text-ink-low">{t("otps.card.noEmailRecord", "No email record")}</span>
            ) : (
              <span>
                {t("otps.card.emailedTo", "Emailed to")}:{" "}
                <strong className="font-semibold text-ink">{visibleRecipients.join(", ")}</strong>
                {hiddenRecipientCount > 0 && (
                  <span> {t("otps.card.moreRecipients", { count: hiddenRecipientCount })}</span>
                )}
              </span>
            )}
            {failedEmails > 0 && (
              <BlueBadge color="red" size="sm">
                {t("otpNotifications.failedCount", { count: failedEmails })}
              </BlueBadge>
            )}
          </div>
        </div>

        {/* Timestamp Waktu Diterima */}
        <div className="flex items-center gap-1.5 text-caption-1 text-ink-medium tabular-nums bg-surface-medium px-2.5 py-1.5 rounded-lg shrink-0 w-fit">
          <Clock size={14} className="text-icon" />
          {formatDateTime(otp.receivedDate)}
        </div>
      </div>

      {/* Kode & pesan OTP (tersembunyi sampai direveal; kotak arsip jika konten sudah dihapus) */}
      <OTPContent {...contentProps} />

      {showRevealConfirmation && (
        <ConfirmationModal
          isOpen={showRevealConfirmation}
          onClose={() => setShowRevealConfirmation(false)}
          onConfirm={handleConfirmReveal}
          title={t("otps.revealTitle", "Tampilkan OTP")}
          message={t(
            "otps.revealMessage",
            "Apakah Anda yakin ingin menampilkan pesan asli dan kode verifikasi?"
          )}
          confirmText={t("otps.revealConfirm", "Ya, Tampilkan")}
          cancelText={t("common.cancel", "Batal")}
          type="warning"
        />
      )}

      {/* Modal detail OTP; tombol reveal di dalamnya memakai alur konfirmasi yang sama dengan kartu */}
      <OTPDetailModal
        isOpen={showDetail}
        onClose={() => setShowDetail(false)}
        otp={{
          storeName: otp.storeName,
          storePhoneNumber: otp.storePhoneNumber,
          receivedDate: otp.receivedDate,
          receivedVia: otp.receivedVia,
          senderName: otp.senderName,
          type: otp.type,
          isRevealed: isOtpRevealed,
          reveal: revealInfo,
          notifications,
        }}
      >
        <OTPContent {...contentProps} hideRevealInfo />
      </OTPDetailModal>

    </div>
  );
}
