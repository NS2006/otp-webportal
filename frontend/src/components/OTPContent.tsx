import { useState } from "react";
import { Archive, Check, Copy, ExternalLink, Eye, EyeOff, MessageSquare, UserCheck } from "lucide-react";
import { useTranslation } from "react-i18next";
import { BlueButton, BlueLinkButton } from "./blue";
import type { OtpRevealInfo } from "../types/Model";
import { APP_TIME_ZONE } from "../utils/dateTime";

interface OTPContentProps {
  /** Tipe OTP: "link" atau kode angka */
  type: string;
  /** Apakah OTP memiliki pesan asli (tetap diketahui walau belum direveal) */
  hasMessage: boolean;
  /** Apakah kode & pesan sudah ditampilkan */
  isRevealed: boolean;
  /** Apakah kode & pesan sudah dihapus oleh job retensi */
  isContentPurged: boolean;
  /** Waktu konten dihapus (jika diketahui) */
  contentPurgedAt: string | null;
  /** Kode / tautan OTP (terisi setelah direveal) */
  code: string | null;
  /** Pesan asli OTP (terisi setelah direveal) */
  message: string | null;
  /** Siapa dan kapan OTP ditampilkan */
  reveal: OtpRevealInfo | null;
  /** Dijalankan saat tombol "Tampilkan" diklik (membuka konfirmasi reveal) */
  onRevealClick: () => void;
  /** Sembunyikan baris "ditampilkan oleh" pada kotak arsip (jika sudah ditampilkan di tempat lain) */
  hideRevealInfo?: boolean;
}

/**
 * OTPContent Component
 *
 * Bagian sensitif sebuah OTP: pesan asli dan kode/tautan verifikasi.
 * Tersembunyi sampai direveal (dengan tombol "Tampilkan"), lalu dapat disalin/dibuka.
 * Jika konten sudah dihapus oleh retensi, yang tampil hanya kotak keterangan arsip.
 * Dipakai di kartu OTP dan di modal detail OTP pada dashboard.
 */
export default function OTPContent({
  type,
  hasMessage,
  isRevealed,
  isContentPurged,
  contentPurgedAt,
  code,
  message,
  reveal,
  onRevealClick,
  hideRevealInfo = false,
}: OTPContentProps) {
  const { t, i18n } = useTranslation();
  const [isCopied, setIsCopied] = useState(false);

  // Evaluasi apakah OTP berupa tautan (link) atau kode angka biasa
  const isLink = type === "link";

  const localeLang = i18n.language === "id" ? "id-ID" : "en-US";
  const formatDateTime = (date: string) =>
    new Date(date).toLocaleString(localeLang, {
      timeZone: APP_TIME_ZONE,
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });

  /**
   * Menyalin teks kode atau tautan OTP ke clipboard perangkat pengguna
   * serta memicu feedback visual 'tersalin' selama 2 detik.
   */
  const handleCopyCode = (value: string) => {
    navigator.clipboard.writeText(value);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  // Konten sudah dihapus: hanya detail penerimaan yang tersisa
  if (isContentPurged) {
    return (
      <div className="bg-surface-low rounded-lg p-3 border border-line-medium space-y-2">
        <div className="flex items-center gap-1.5 text-label text-ink">
          <Archive size={14} className="text-icon" />
          <span>{t("otps.card.contentExpiredTitle", "Content expired")}</span>
        </div>
        <p className="text-body-2 text-ink-medium">
          {contentPurgedAt
            ? t("otps.card.contentExpiredOn", { date: formatDateTime(contentPurgedAt) })
            : t("otps.card.contentExpired", "The OTP code and message were deleted under the retention policy. Only the receipt details are kept.")}
        </p>
        {!hideRevealInfo && (
          <p className="flex items-center gap-1.5 text-caption-1 text-ink-medium">
            <UserCheck size={14} className="text-icon shrink-0" />
            {reveal
              ? t("otps.card.revealedBy", { name: reveal.user.name, date: formatDateTime(reveal.revealedAt) })
              : t("otps.card.neverRevealed", "Never revealed")}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="relative">

      {/* Area Pesan Asli */}
      {hasMessage && (
        <div className="bg-surface-low rounded-lg p-3 border border-line-medium">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <div className="flex items-center gap-1.5 text-label text-ink">
              <MessageSquare size={14} className="text-info" />
              <span>{t("otps.originalMessage", "Pesan Asli")}</span>
            </div>
          </div>

          {isRevealed ? (
            <p className="text-body-2 text-ink-medium wrap-break-word">
              {message}
            </p>
          ) : (
            <div className="flex items-center gap-2 py-1">
              <EyeOff size={14} className="text-ink-low" />
              <span className="text-caption-1 text-ink-low italic">
                {t("otps.hiddenMessage", "Pesan disembunyikan")}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Kode / Tautan beserta Tombol Aksi */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-3">

        <div className="min-w-0 flex-1">

          <span className="text-label text-ink-medium block mb-1.5">
            {isRevealed
              ? (
                isLink
                  ? t("otps.verificationLink", "Tautan Verifikasi")
                  : t("otps.verificationCode", "Kode Verifikasi")
              )
              : t("otps.verificationHidden", "Informasi Verifikasi")
            }
          </span>

          {isRevealed ? (
            <>
              {/* Tautan */}
              {isLink ? (
                <a
                  href={code ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex items-center gap-2 text-body-2 text-info bg-info-lowest hover:bg-info-low px-3.5 py-2.5 rounded-lg border border-info-border-low transition-colors break-all w-full max-w-130"
                  title={t("otps.openLink", "Buka Tautan")}
                >
                  <ExternalLink
                    size={16}
                    className="shrink-0 group-hover:scale-110 transition-transform"
                  />

                  <span className="underline truncate">
                    {code}
                  </span>
                </a>
              ) : (
                <div className="inline-flex items-center gap-2 font-mono text-title-2 text-ink bg-surface-low px-4 py-2 rounded-lg border border-line-medium tracking-[0.15em] break-all w-full sm:w-auto">
                  {code}
                </div>
              )}
            </>
          ) : (
            /* Hidden OTP */
            <div className="inline-flex items-center gap-2 font-mono text-title-2 text-ink-low bg-surface-low px-4 py-2 rounded-lg border border-line-medium tracking-[0.15em] w-full sm:w-auto">
              <EyeOff size={16} className="text-ink-low shrink-0" />
              <span className="blur-sm select-none">
                ••••••
              </span>
            </div>
          )}
        </div>

        {/* Tombol Aksi */}
        <div className="flex items-center gap-2 sm:shrink-0 w-full sm:w-auto">

          {!isRevealed ? (
            /* Tombol Tampilkan ketika OTP masih tersembunyi */
            <BlueButton
              size="sm"
              icon={<Eye size={16} />}
              onClick={onRevealClick}
              className="flex-1 sm:flex-none"
            >
              {t("otps.show", "Tampilkan Kode OTP")}
            </BlueButton>
          ) : (
            /* Tombol aksi ketika OTP sudah ditampilkan */
            <>
              {/* Tautan bergaya tombol primary (BlueLinkButton karena elemennya <a>) */}
              {isLink && (
                <BlueLinkButton
                  href={code ?? undefined}
                  target="_blank"
                  rel="noopener noreferrer"
                  size="sm"
                  className="flex-1 sm:flex-none"
                >
                  {t("otps.openLink", "Buka Tautan")}
                </BlueLinkButton>
              )}

              {/* Tombol salin: berubah menjadi primary dengan ikon centang selama 2 detik setelah disalin */}
              <BlueButton
                size="sm"
                prominence={isCopied ? "primary" : "secondary"}
                icon={isCopied ? <Check size={16} /> : <Copy size={16} />}
                onClick={() => handleCopyCode(code ?? "")}
                className="flex-1 sm:flex-none"
              >
                {isCopied
                  ? t("otps.copied", "Tersalin!")
                  : isLink
                    ? t("otps.copyLink", "Salin Tautan")
                    : t("otps.copyCode", "Salin Kode")}
              </BlueButton>
            </>
          )}

        </div>
      </div>
    </div>
  );
}
