import { useEffect } from "react";
import { CheckCircle2, XCircle } from "lucide-react";
import { BlueModal } from "./blue";
import type { FeedbackModalProps } from "../types/Props";

/**
 * FeedbackModal Component
 *
 * Modal untuk menampilkan feedback instan kepada pengguna
 * dengan indikator sukses atau gagal yang akan auto-close setelah 2 detik.
 */
export default function FeedbackModal({ isOpen, onClose, type, title, message }: FeedbackModalProps) {

  // Untuk menjalankan timer auto-close setelah 2 detik ketika modal terbuka
  useEffect(() => {
    if (isOpen) {
      const timer = setTimeout(() => {
        onClose();
      }, 2000);

      // Membersihkan timer jika modal ditutup lebih awal
      return () => clearTimeout(timer);
    }
  }, [isOpen, onClose]);

  // Evaluasi tipe feedback (apakah bernilai sukses atau error)
  const isSuccess = type === "success";

  return (
    <BlueModal open={isOpen} onClose={onClose} size="sm">
      <div className="flex flex-col items-center text-center pb-4 space-y-3">

        {/* Ikon Indikator Status dengan Warna Tema Dinamis */}
        <div className={`w-16 h-16 rounded-full flex items-center justify-center ${
          isSuccess ? "bg-success-low text-success" : "bg-danger-low text-danger"
        }`}>
          {isSuccess ? <CheckCircle2 size={32} /> : <XCircle size={32} />}
        </div>

        {/* Judul & Pesan Keterangan Umpan Balik */}
        <h3 className="text-title-1 text-ink">{title}</h3>
        <p className="text-body-2 text-ink-medium">
          {message}
        </p>

      </div>
    </BlueModal>
  );
}
