import { useEffect, useState } from "react";
import { Clock, MessageSquare, ExternalLink, Copy, Check, Store as StoreIcon, Send, Eye, EyeOff, } from "lucide-react";
import { useTranslation } from "react-i18next";
import ConfirmationModal from "./ConfirmationModal";
import { OTPService } from "../services/OTPService";
import type { LayoutContextType } from "../layouts/MainLayout";
import { useOutletContext } from "react-router-dom";

interface OtpCardProps {
  /** Objek data record OTP yang akan ditampilkan di dalam kartu */
  otp: any;
}

type CombinedContextType = LayoutContextType;

/**
 * OTPCard Component
 * 
 * Komponen kartu interaktif untuk merender informasi detail rekaman OTP masuk,
 * termasuk informasi store, pengirim, saluran penerimaan, pesan asli, serta fitur salin kode/tautan.
 */
export default function OTPCard({ otp }: OtpCardProps) {
  const { t, i18n } = useTranslation();

  // State lokal 
  const [isCopied, setIsCopied] = useState(false);
  const [isOtpRevealed, setIsOtpRevealed] = useState(false);
  const [showRevealConfirmation, setShowRevealConfirmation] = useState(false);

  const [revealedOtp, setRevealedOtp] = useState<{
    code: string;
    message: string | null;
  } | null>(null);

  // Evaluasi apakah OTP berupa tautan (link) atau kode angka biasa
  const isLink = otp.type === 'link';

  // Mengambil modal feedback global dari parent layout
  const { showFeedbackModal } = useOutletContext<CombinedContextType>();

  /**
   * Mengubah status Otp Revealed dan Data Otp saat komponen dimuat.
   */
  useEffect(() => {
    const otpRevealed = otp.isRevealed
    setIsOtpRevealed(otpRevealed);

    setRevealedOtp({
      code: otp.code,
      message: otp.message,
    });
  }, []);

  /**
   * Menyalin teks kode atau tautan OTP ke clipboard perangkat pengguna
   * serta memicu feedback visual 'tersalin' selama 2 detik.
   */
  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  /**
   * Merender badge keterangan channel penerimaan OTP secara dinamis (WhatsApp / SMS).
   */
  const renderChannelBadge = (via: string) => {
    const upperVia = via?.toUpperCase();
    if (upperVia === 'WA4B') return <span className="font-bold text-emerald-700">WhatsApp Business</span>;
    if (upperVia === 'WA') return <span className="font-bold text-emerald-700">WhatsApp</span>;
    return <span className="font-bold text-blue-700">SMS</span>;
  };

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

      showFeedbackModal(
        "success",
        t("otps.feedback.successTitle", "Berhasil!"),
        t("otps.feedback.revealSuccess", "OTP berhasil ditampilkan.")
      );

      setIsOtpRevealed(true);
    } catch (error: any) {
      console.error("Error revealing OTP:", error);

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

  // Format bahasa pada i18n ('id-ID' atau 'en-US')
  const localeLang = i18n.language === 'id' ? 'id-ID' : 'en-US';

  return (
    <div className="p-5 rounded-2xl border border-gray-100 bg-white hover:border-emerald-200 hover:shadow-md transition-all space-y-4">

      {/* Header: Informasi Store, Pengirim, Saluran, dan Waktu */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 border-b border-gray-100 pb-4">
        <div className="space-y-1.5">

          {/* Informasi Nama Store */}
          <div className="flex items-center gap-2">
            <StoreIcon size={16} className="text-emerald-600" />
            <span className="text-md font-bold text-slate-800">{otp.storeName}</span>
          </div>

          {/* Informasi Pengirim & Saluran Penerimaan */}
          <div className="flex items-center gap-2 text-sm text-gray-500 flex-wrap">
            <span className="flex items-center gap-1.5">
              <Send size={12} className="text-gray-400" />
              {t("otps.card.from", "Dari")}: <strong className="text-slate-700">{otp.senderName}</strong>
            </span>
            <span className="text-gray-300">•</span>
            <span>
              {t("otps.card.via", "Melalui")}: {renderChannelBadge(otp.receivedVia)}
            </span>
          </div>
        </div>

        {/* Timestamp Waktu Diterima */}
        <div className="flex items-center gap-1.5 text-xs text-gray-500 font-mono bg-gray-50 px-2.5 py-1.5 rounded-lg shrink-0 w-fit">
          <Clock size={12} className="text-gray-400" />
          {new Date(otp.receivedDate).toLocaleString(localeLang, {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false
          })}
        </div>
      </div>

      {/* Sensitive OTP Content */}
      <div className="relative">

        {/* Area Pesan Asli */}
        {otp.message && (
          <div className="bg-slate-50/70 rounded-xl p-3.5 border border-slate-100">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <MessageSquare size={13} className="text-emerald-500" />
                <span>{t("otps.originalMessage", "Pesan Asli")}</span>
              </div>
            </div>

            {isOtpRevealed ? (
              <p className="text-xs text-gray-600 wrap-break-word leading-relaxed">
                {revealedOtp?.message}
              </p>
            ) : (
              <div className="flex items-center gap-2 py-1">
                <EyeOff size={14} className="text-slate-400" />
                <span className="text-xs text-slate-400 italic">
                  {t("otps.hiddenMessage", "Pesan disembunyikan")}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Kode / Tautan beserta Tombol Aksi */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-2">

          <div className="min-w-0 flex-1">

            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1.5">
              {isOtpRevealed
                ? (
                  isLink
                    ? t("otps.verificationLink", "Tautan Verifikasi")
                    : t("otps.verificationCode", "Kode Verifikasi")
                )
                : t("otps.verificationHidden", "Informasi Verifikasi")
              }
            </span>

            {isOtpRevealed ? (
              <>
                {/* Tautan */}
                {isLink ? (
                  <a
                    href={revealedOtp?.code}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="group inline-flex items-center gap-2 font-mono text-sm font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3.5 py-2 rounded-xl border border-emerald-200 transition-colors break-all w-full sm:w-130"
                    title={t("otps.openLink", "Buka Tautan")}
                  >
                    <ExternalLink
                      size={14}
                      className="shrink-0 group-hover:scale-110 transition-transform"
                    />

                    <span className="underline truncate">
                      {revealedOtp?.code}
                    </span>
                  </a>
                ) : (
                  <div className="inline-flex items-center gap-2 font-mono text-lg font-bold text-slate-800 bg-gray-50 px-4 py-2 rounded-xl border border-gray-200 tracking-[0.15em] break-all w-full sm:w-auto">
                    {revealedOtp?.code}
                  </div>
                )}
              </>
            ) : (
              /* Hidden OTP */
              <div className="inline-flex items-center gap-2 font-mono text-lg font-bold text-slate-400 bg-gray-50 px-4 py-2 rounded-xl border border-gray-200 tracking-[0.15em] w-full sm:w-auto">
                <EyeOff size={16} className="text-slate-400 shrink-0" />
                <span className="blur-sm select-none">
                  ••••••
                </span>
              </div>
            )}
          </div>

          {/* Tombol Aksi */}
          <div className="flex items-center gap-2 sm:shrink-0 w-full sm:w-auto">

            {!isOtpRevealed ? (
              /* Tombol Tampilkan ketika OTP masih tersembunyi */
              <button
                type="button"
                onClick={() => setShowRevealConfirmation(true)}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-900 text-white shadow-sm transition-colors"
              >
                <Eye size={14} />
                <span>
                  {t("otps.show", "Tampilkan Kode OTP")}
                </span>
              </button>
            ) : (
              /* Tombol aksi ketika OTP sudah ditampilkan */
              <>
                {isLink && (
                  <a
                    href={otp.code}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-900 text-white shadow-sm transition-colors"
                  >
                    {t("otps.openLink", "Buka Tautan")}
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => handleCopyCode(revealedOtp?.code ?? "")}
                  className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-semibold transition-all ${isCopied
                    ? "bg-emerald-500 text-white shadow-sm border-emerald-500"
                    : "bg-white border border-gray-200 text-slate-700 hover:bg-slate-50 shadow-sm"
                    }`}
                >
                  {isCopied ? (
                    <>
                      <Check size={14} className="text-white" />
                      <span>{t("otps.copied", "Tersalin!")}</span>
                    </>
                  ) : (
                    <>
                      <Copy size={14} className="text-gray-500" />
                      <span>
                        {isLink
                          ? t("otps.copyLink", "Salin Tautan")
                          : t("otps.copyCode", "Salin Kode")}
                      </span>
                    </>
                  )}
                </button>
              </>
            )}

          </div>
        </div>
      </div>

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

    </div>
  );
}