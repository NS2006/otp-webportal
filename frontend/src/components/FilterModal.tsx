import { useState, useEffect } from "react";
import Modal from "./Modal";
import { useTranslation } from "react-i18next";
import type { FilterField } from "../types/Helper";
import { BlueButton, BlueSelect, BlueTextField } from "./blue";

interface FilterModalProps {
  /** Status visibilitas modal */
  isOpen: boolean;
  /** Dijalankan saat modal ditutup atau dibatalkan */
  onClose: () => void;
  /** Mengirim data kumpulan filter yang dipilih ke komponen parent */
  onApply: (filters: Record<string, string>) => void;
  /** Judul modal */
  title?: string;
  /** Array konfigurasi untuk field input filter yang akan dirender*/
  fields: FilterField[];
  /** Nilai filter yang sedang aktif saat ini sebagai state awal */
  currentFilters: Record<string, string>;
}

/**
 * FilterModal Component
 * 
 * Modal untuk menyaring data berdasarkan kumpulan field 
 * yang dikonfigurasi (mendukung tipe text, date, dan select option).
 */
export default function FilterModal({
  isOpen,
  onClose,
  onApply,
  title,
  fields,
  currentFilters,
}: FilterModalProps) {
  const { t } = useTranslation();
  
  // State lokal untuk menampung nilai input filter sebelum diterapkan
  const [localFilters, setLocalFilters] = useState<Record<string, string>>({});

  const resolvedTitle = title || t("filterModal.defaultTitle", "Filter Data");

  // Sinkronisasi state filter lokal dengan filter aktif setiap kali modal dibuka
  useEffect(() => {
    if (isOpen) {
      setLocalFilters(currentFilters);
    }
  }, [isOpen, currentFilters]);

  /**
   * Menangani perubahan nilai pada field filter tertentu secara dinamis.
   */
  const handleChange = (id: string, value: string) => {
    setLocalFilters((prev) => ({
      ...prev,
      [id]: value,
    }));
  };

  /**
   * Menerapkan filter yang dipilih ke komponen induk dan menutup modal.
   */
  const handleApply = (e: React.FormEvent) => {
    e.preventDefault();
    onApply(localFilters);
    onClose();
  };

  /**
   * Menghapus semua nilai filter (reset) dan menutup modal.
   */
  const handleReset = () => {
    setLocalFilters({});
    onApply({});
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={resolvedTitle}>
      <form onSubmit={handleApply} className="space-y-4">
        
        {/* Render Form Field secara Dinamis Berdasarkan Konfigurasi Fields */}
        {fields.map((field) => (
          <div key={field.id}>
            {/* Render Input Tipe Text */}
            {field.type === "text" && (
              <BlueTextField
                type="text"
                label={field.label}
                value={localFilters[field.id] || ""}
                onChange={(e) => handleChange(field.id, e.target.value)}
                placeholder={field.placeholder}
              />
            )}

            {/* Render Input Tipe Date */}
            {field.type === "date" && (
              <BlueTextField
                type="date"
                label={field.label}
                value={localFilters[field.id] || ""}
                onChange={(e) => handleChange(field.id, e.target.value)}
              />
            )}

            {/* Render Input Tipe Select (Dropdown) */}
            {field.type === "select" && (
              <BlueSelect
                label={field.label}
                value={localFilters[field.id] || ""}
                onChange={(e) => handleChange(field.id, e.target.value)}
              >
                <option value="">{t("filterModal.allPrefix", "Semua")} {field.label}</option>
                {field.options?.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </BlueSelect>
            )}
          </div>
        ))}

        {/* Tombol Aksi Bawah (Reset, Batal, & Terapkan) */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
          <BlueButton
            prominence="tertiary"
            color="danger"
            onClick={handleReset}
          >
            {t("filterModal.reset", "Reset Filter")}
          </BlueButton>

          <div className="flex gap-2">
            <BlueButton
              prominence="secondary"
              onClick={onClose}
            >
              {t("common.cancel", "Batal")}
            </BlueButton>
            <BlueButton type="submit">
              {t("filterModal.apply", "Terapkan")}
            </BlueButton>
          </div>
        </div>

      </form>
    </Modal>
  );
}