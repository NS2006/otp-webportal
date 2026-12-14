import type { ReactNode } from "react";
import { Archive, CircleCheck, Layers } from "lucide-react";
import { useTranslation } from "react-i18next";
import { BlueChip } from "./blue";

/**
 * Status konten OTP yang ditampilkan:
 * active = kode & pesan masih tersedia (bawaan), archived = konten sudah dihapus oleh retensi, all = semua.
 */
export type ContentStatus = "active" | "archived" | "all";

interface OTPContentStatusFilterProps {
  /** Status konten yang sedang dipilih */
  value: ContentStatus;
  /** Dijalankan saat pengguna memilih status lain */
  onChange: (status: ContentStatus) => void;
}

/**
 * OTPContentStatusFilter Component
 *
 * Pilihan chip "Aktif / Diarsipkan / Semua" untuk menyaring OTP berdasarkan status kontennya.
 * Dipakai di Log OTP (dashboard) dan Riwayat OTP (admin).
 */
export default function OTPContentStatusFilter({ value, onChange }: OTPContentStatusFilterProps) {
  const { t } = useTranslation();

  const options: { value: ContentStatus; label: string; icon: ReactNode }[] = [
    { value: "active", label: t("otps.contentStatus.active", "Active"), icon: <CircleCheck size={16} /> },
    { value: "archived", label: t("otps.contentStatus.archived", "Archived"), icon: <Archive size={16} /> },
    { value: "all", label: t("otps.contentStatus.all", "All"), icon: <Layers size={16} /> },
  ];

  return (
    <div
      role="group"
      aria-label={t("otps.contentStatus.label", "Content status")}
      title={t("otps.contentStatus.hint", "Archived OTPs are kept for history, but their code and message have been deleted.")}
      className="flex items-center gap-1"
    >
      {options.map((option) => {
        const isSelected = value === option.value;
        return (
          <BlueChip
            key={option.value}
            selected={isSelected}
            onClick={() => onChange(option.value)}
            icon={<span className={isSelected ? undefined : "text-icon"}>{option.icon}</span>}
          >
            {option.label}
          </BlueChip>
        );
      })}
    </div>
  );
}
