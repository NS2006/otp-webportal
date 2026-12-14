import { useId, useState } from "react";
import { ShieldPlus, Search } from "lucide-react";
import { useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { BlueButton, BlueCheckbox, BlueEmptyState, BlueModal, BlueSpinner, BlueTextField } from "./blue";
import type { FormEvent } from "react";
import type { LayoutContextType } from "../layouts/MainLayout";
import type { AssignButtonProps } from "../types/Props";

import { StoreService } from "../services/StoreService";
import { UserService } from "../services/UserService";
import { ResponsibilityService } from "../services/ResponsibilityService";

/**
 * AssignButton Component
 * 
 * Komponen reusable untuk membuka modal manajemen relasi/penugasan (responsibility).
 * Dapat digunakan secara dinamis untuk:
 * - Menugaskan beberapa Store ke seorang User (`targetType === "user"`)
 * - Menugaskan beberapa User ke sebuah Store (`targetType === "store"`)
 */
export default function AssignButton({ targetId, targetName, targetType, onAssigned }: AssignButtonProps) {
  const { t } = useTranslation();
  const { showFeedbackModal } = useOutletContext<LayoutContextType>() || { showFeedbackModal: null };

  // Local State Management
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [items, setItems] = useState<Array<{ id: number; name: string; subtitle?: string }>>([]);
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [searchQuery, setSearchQuery] = useState(""); 
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // ID unik form agar tombol simpan di footer modal tetap terhubung ke form
  const formId = useId();

  /**
   * Menangani aksi pembukaan modal dan melakukan pengambilan data awal (fetching)
   * secara paralel berdasarkan apakah targetnya adalah User atau Store.
   */
  const handleOpenModal = async () => {
    setIsModalOpen(true);
    setIsLoading(true);
    setSearchQuery(""); 

    try {
      if (targetType === "user") {
        // Ambil semua daftar store dan store yang sudah di-assign ke user ini
        const [allStores, assignedData] = await Promise.all([
          StoreService.getAll(),
          ResponsibilityService.getUserResponsibilities(targetId)
        ]);

        setItems(allStores.map((s: any) => ({ id: s.id, name: s.name, subtitle: s.phoneNumber })));
        setSelectedIds(assignedData.map((item: any) => item.storeId));
        
      } else {
        // Ambil semua daftar user dan user yang sudah di-assign ke store ini
        const [allUsers, assignedData] = await Promise.all([
          UserService.getAll(),
          ResponsibilityService.getStoreResponsibilities(targetId)
        ]);

        setItems(allUsers.map((u: any) => ({ id: u.id, name: u.name, subtitle: u.email })));
        setSelectedIds(assignedData.map((item: any) => item.userId));
      }
    } catch (error) {
      console.error("Gagal memuat data assignment:", error);
      if (showFeedbackModal) {
        showFeedbackModal("error", t("assignButton.feedback.errorTitle", "Error"), t("assignButton.feedback.loadError", "Gagal memuat data penugasan."));
      }
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Mengubah status centang (checkbox) pada item yang dipilih/dibatalkan.
   */
  const handleCheckboxChange = (id: number) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(item => item !== id) : [...prev, id]
    );
  };

  /**
   * Melakukan filter pada daftar item berdasarkan query pencarian (nama atau subtitle).
   */
  const filteredItems = items.filter(item => 
    item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (item.subtitle && item.subtitle.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  /**
   * Menyimpan perubahan data penugasan ke backend melalui service yang sesuai.
   */
  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setIsSaving(true);

    try {
      if (targetType === "user") {
        await ResponsibilityService.updateUserResponsibilities(targetId, selectedIds);
      } else {
        await ResponsibilityService.updateStoreResponsibilities(targetId, selectedIds);
      }

      setIsModalOpen(false);
      onAssigned(); // Callback untuk pembaruan data di komponen parent
      
      if (showFeedbackModal) {
        showFeedbackModal("success", t("assignButton.feedback.successTitle", "Berhasil!"), t("assignButton.feedback.saveSuccess", "Penugasan berhasil diperbarui."));
      }
    } catch (error: any) {
      console.error("Error saving assignment:", error);
      if (showFeedbackModal) {
        showFeedbackModal("error", t("assignButton.feedback.errorTitle", "Gagal!"), error.message || t("assignButton.feedback.saveError", "Gagal menyimpan penugasan."));
      } else {
        alert(t("assignButton.feedback.saveError", "Gagal menyimpan penugasan."));
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      {/* Tombol untuk Modal */}
      <BlueButton
        prominence="tertiary"
        size="xs"
        icon={<ShieldPlus size={14} />}
        onClick={handleOpenModal}
        title={targetType === "user" ? t("assignButton.assignStores", "Assign Stores") : t("assignButton.assignUsers", "Assign Users")}
      >
        {targetType === "user" ? t("assignButton.assignStores", "Assign Stores") : t("assignButton.assignUsers", "Assign Users")}
      </BlueButton>

      {/* Modal Dialog Management */}
      <BlueModal
        open={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={targetType === "user" ? t("assignButton.modalTitleUser", { name: targetName }) : t("assignButton.modalTitleStore", { name: targetName })}
        size="md"
        footer={
          <>
            {/* Tombol Aksi Bawah (Cancel & Save), tombol Save terhubung ke form melalui atribut form */}
            <BlueButton prominence="secondary" size="sm" onClick={() => setIsModalOpen(false)}>
              {t("common.cancel", "Cancel")}
            </BlueButton>
            <BlueButton type="submit" form={formId} size="sm" loading={isSaving} disabled={isLoading}>
              {isSaving ? t("assignButton.saving", "Saving...") : t("assignButton.save", "Save Assignments")}
            </BlueButton>
          </>
        }
      >
        <form id={formId} onSubmit={handleSave} className="space-y-4">
          <p className="text-body-2 text-ink-medium">
            {targetType === "user"
              ? t("assignButton.descriptionUser", "Pilih store yang menjadi tanggung jawab user ini:")
              : t("assignButton.descriptionStore", "Pilih user yang bertanggung jawab atas store ini:")}
          </p>

          {/* Kotak Pencarian (Hanya muncul jika data selesai dimuat dan ada item) */}
          {!isLoading && items.length > 0 && (
            <BlueTextField
              type="text"
              fieldSize="sm"
              variant="outline"
              leadingIcon={<Search size={16} />}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={targetType === "user" ? t("assignButton.searchStorePlaceholder", "Cari nama store...") : t("assignButton.searchUserPlaceholder", "Cari nama user atau email...")}
            />
          )}

          {/* Kondisi Loading / Tampilan Daftar Item */}
          {isLoading ? (
            <div className="py-12 flex flex-col items-center justify-center gap-3 text-body-2 text-ink-medium">
              <BlueSpinner size="lg" />
              <span>{t("assignButton.loading", "Memuat data...")}</span>
            </div>
          ) : (
            <div className="max-h-64 overflow-y-auto custom-scrollbar flex flex-col rounded-lg border border-line-medium divide-y divide-line-medium">
              {filteredItems.length === 0 ? (
                <BlueEmptyState
                  icon={<Search size={28} />}
                  title={t("assignButton.noDataMatch", { query: searchQuery })}
                />
              ) : (
                filteredItems.map((item) => (
                  // Seluruh baris dapat diklik untuk mencentang item (label checkbox melebar penuh)
                  <BlueCheckbox
                    key={item.id}
                    checked={selectedIds.includes(item.id)}
                    onChange={() => handleCheckboxChange(item.id)}
                    className="w-full px-3 py-2.5 hover:bg-surface-low transition-colors [&>span]:flex-1 [&>span]:min-w-0"
                    label={
                      <span className="flex items-center justify-between gap-3">
                        <span className="text-body-2 text-ink truncate min-w-0" title={item.name}>
                          {item.name}
                        </span>

                        {item.subtitle && (
                          <span className="text-caption-1 text-ink-low shrink-0">
                            {item.subtitle}
                          </span>
                        )}
                      </span>
                    }
                  />
                ))
              )}
            </div>
          )}
        </form>
      </BlueModal>
    </>
  );
}