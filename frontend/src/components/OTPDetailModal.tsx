import type { ReactNode } from "react";
import { Clock, Mail, Store as StoreIcon, User } from "lucide-react";
import { useTranslation } from "react-i18next";
import { BlueBadge, BlueButton, BlueModal } from "./blue";
import OTPChannelBadge from "./OTPChannelBadge";
import OTPNotificationList from "./OTPNotificationList";
import type { OtpNotification, OtpRevealInfo } from "../types/Model";
import { APP_TIME_ZONE } from "../utils/dateTime";

/** Data detail OTP yang ditampilkan di modal (dipetakan dari data dashboard maupun Riwayat OTP) */
export interface OTPDetailData {
  storeName: string | null;
  /** Nomor penerima OTP (nomor store) */
  storePhoneNumber: string | null;
  receivedDate: string;
  receivedVia: string;
  senderName: string | null;
  /** Tipe OTP: "link" atau kode angka */
  type: string;
  isRevealed: boolean;
  reveal: OtpRevealInfo | null;
  notifications: OtpNotification[];
}

interface OTPDetailModalProps {
  /** Status visibilitas modal */
  isOpen: boolean;
  /** Dijalankan saat modal ditutup */
  onClose: () => void;
  /** Data detail OTP; null saat belum ada OTP yang dipilih */
  otp: OTPDetailData | null;
  /** Konten tambahan di bawah nama store, misalnya kode & pesan OTP dengan tombol reveal (dashboard) */
  children?: ReactNode;
}

/** Satu baris label + nilai pada daftar detail */
function DetailRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-body-2 text-ink-medium">{label}</dt>
      <dd className="text-body-2 text-ink min-w-0">{children}</dd>
    </>
  );
}

/**
 * OTPDetailModal Component
 *
 * Detail lengkap satu OTP: store dan nomor penerima, waktu diterima, saluran, pengirim, tipe,
 * status reveal (siapa & kapan), serta daftar penerima email notifikasi.
 * Dipakai di halaman Riwayat OTP (admin, tanpa kode) dan di dashboard (dengan kode & tombol reveal
 * yang dikirim lewat children).
 */
export default function OTPDetailModal({ isOpen, onClose, otp, children }: OTPDetailModalProps) {
  const { t, i18n } = useTranslation();
  const localeLang = i18n.language === "id" ? "id-ID" : "en-US";

  const formatDate = (date: string) =>
    new Date(date).toLocaleString(localeLang, {
      timeZone: APP_TIME_ZONE,
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });

  return (
    <BlueModal
      open={isOpen && otp !== null}
      onClose={onClose}
      title={t("otpDetail.title", "OTP Details")}
      size="md"
      footer={
        <BlueButton prominence="secondary" size="sm" onClick={onClose}>
          {t("common.close", "Close")}
        </BlueButton>
      }
    >
      {otp && (
        <div className="space-y-5">
          {/* Store penerima */}
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-full bg-info-low text-info flex items-center justify-center shrink-0">
              <StoreIcon size={18} />
            </div>
            <div className="min-w-0">
              <p className="text-subtitle-1 text-ink wrap-break-word">{otp.storeName ?? "-"}</p>
              {otp.storePhoneNumber && (
                <p className="text-caption-1 text-ink-medium">
                  {t("otpDetail.receivedOn", { phone: otp.storePhoneNumber })}
                </p>
              )}
            </div>
          </div>

          {/* Konten tambahan (misalnya kode & pesan OTP) */}
          {children}

          {/* Detail penerimaan dan reveal */}
          <dl className="grid grid-cols-[minmax(7rem,auto)_1fr] gap-x-6 gap-y-3 items-start">
            <DetailRow label={t("otpDetail.receivedDate", "Received Date")}>
              {formatDate(otp.receivedDate)}
            </DetailRow>

            <DetailRow label={t("otpDetail.channel", "Channel")}>
              <OTPChannelBadge via={otp.receivedVia} />
            </DetailRow>

            <DetailRow label={t("otpDetail.sender", "Sender")}>
              <span className="wrap-break-word">
                {otp.senderName ?? t("otpHistory.unknownSender", "Unknown Sender")}
              </span>
            </DetailRow>

            <DetailRow label={t("otpDetail.type", "Type")}>
              {otp.type === "link"
                ? t("otps.filterOptions.link", "Link")
                : t("otps.filterOptions.code", "Numeric Code")}
            </DetailRow>

            <DetailRow label={t("otpDetail.revealStatus", "Reveal Status")}>
              <div className="space-y-1.5">
                {otp.isRevealed ? (
                  <BlueBadge color="green" dot>
                    {t("otpDetail.revealed", "Revealed")}
                  </BlueBadge>
                ) : (
                  <BlueBadge color="gray" dot>
                    {t("otpDetail.hidden", "Hidden")}
                  </BlueBadge>
                )}
                {otp.reveal ? (
                  <div className="space-y-1 text-body-2">
                    <p className="flex items-center gap-2">
                      <User size={14} className="text-icon shrink-0" />
                      <span className="text-label text-ink wrap-break-word">{otp.reveal.user.name}</span>
                    </p>
                    {otp.reveal.user.email && (
                      <p className="flex items-center gap-2 text-ink-medium">
                        <Mail size={14} className="text-icon shrink-0" />
                        <span className="wrap-break-word">{otp.reveal.user.email}</span>
                      </p>
                    )}
                    <p className="flex items-center gap-2 text-ink-medium">
                      <Clock size={14} className="text-icon shrink-0" />
                      {formatDate(otp.reveal.revealedAt)}
                    </p>
                  </div>
                ) : (
                  !otp.isRevealed && (
                    <p className="text-ink-medium">{t("otps.card.neverRevealed", "Never revealed")}</p>
                  )
                )}
              </div>
            </DetailRow>
          </dl>

          {/* Penerima email notifikasi */}
          <section className="space-y-2 pt-4 border-t border-line-medium">
            <h4 className="flex items-center gap-2 text-subtitle-2 text-ink">
              <Mail size={16} className="text-icon" />
              {t("otpNotifications.title", "Email Notifications")}
            </h4>
            <OTPNotificationList notifications={otp.notifications} />
          </section>
        </div>
      )}
    </BlueModal>
  );
}
