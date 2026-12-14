import { CheckCircle2, Clock, Mail, MailX, XCircle } from "lucide-react";
import { useTranslation } from "react-i18next";
import { BlueBadge, BlueEmptyState } from "./blue";
import type { OtpNotification } from "../types/Model";
import { countNotifications } from "../services/OTPService";
import { APP_TIME_ZONE } from "../utils/dateTime";

interface OTPNotificationListProps {
  /** Log email notifikasi milik satu OTP */
  notifications: OtpNotification[];
}

/**
 * OTPNotificationList Component
 *
 * Ringkasan (jumlah terkirim / gagal) dan daftar penerima email notifikasi sebuah OTP:
 * nama dan email penerima saat email dikirim, status, waktu, dan alasan gagal.
 * Dipakai di modal notifikasi email (dashboard) dan modal detail OTP (Riwayat OTP).
 */
export default function OTPNotificationList({ notifications }: OTPNotificationListProps) {
  const { t, i18n } = useTranslation();
  const localeLang = i18n.language === "id" ? "id-ID" : "en-US";
  const { sent, failed } = countNotifications(notifications);

  const formatDate = (date: string) =>
    new Date(date).toLocaleString(localeLang, {
      timeZone: APP_TIME_ZONE,
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });

  if (notifications.length === 0) {
    return (
      <BlueEmptyState
        icon={<MailX size={28} />}
        title={t("otpNotifications.emptyTitle", "No email record")}
        description={t(
          "otpNotifications.emptyDescription",
          "No email was sent for this OTP: no active user was assigned to the store, or the OTP was received before email logging started."
        )}
      />
    );
  }

  return (
    <div className="space-y-3">
      {/* Ringkasan jumlah terkirim / gagal */}
      <div className="flex flex-wrap items-center gap-2">
        {sent > 0 && (
          <BlueBadge color="green" dot>
            {t("otpNotifications.sentCount", { count: sent })}
          </BlueBadge>
        )}
        {failed > 0 && (
          <BlueBadge color="red" dot>
            {t("otpNotifications.failedCount", { count: failed })}
          </BlueBadge>
        )}
      </div>

      {/* Daftar penerima */}
      <ul className="max-h-80 overflow-y-auto custom-scrollbar rounded-lg border border-line-medium divide-y divide-line-medium">
        {notifications.map((notification) => {
          const isSent = notification.status === "SENT";
          return (
            <li key={notification.id} className="px-3 py-2.5 space-y-1">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-label text-ink truncate">{notification.recipientName}</p>
                  <p className="flex items-center gap-1.5 text-caption-1 text-ink-medium truncate">
                    <Mail size={12} className="text-icon shrink-0" />
                    {notification.recipientEmail}
                  </p>
                </div>
                {isSent ? (
                  <BlueBadge color="green" icon={<CheckCircle2 size={12} />}>
                    {t("otpNotifications.status.sent", "Sent")}
                  </BlueBadge>
                ) : (
                  <BlueBadge color="red" icon={<XCircle size={12} />}>
                    {t("otpNotifications.status.failed", "Failed")}
                  </BlueBadge>
                )}
              </div>

              <p className="flex items-center gap-1.5 text-caption-1 text-ink-low">
                <Clock size={12} className="shrink-0" />
                {formatDate(notification.sentAt)}
              </p>

              {/* Alasan gagal dari SMTP server */}
              {!isSent && notification.errorMessage && (
                <p className="text-caption-1 text-danger wrap-break-word">
                  {notification.errorMessage}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
