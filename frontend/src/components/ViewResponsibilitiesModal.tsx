import { Store, Users, Search } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { BlueButton, BlueEmptyState, BlueModal, BlueTextField } from "./blue";
import type { ViewResponsibilitiesModalProps } from "../types/Props";

/**
 * ViewResponsibilitiesModal Component
 * 
 * Komponen modal untuk menampilkan daftar lengkap entitas yang saling terhubung, seperti daftar store yang di-assign ke user tertentu atau sebaliknya, dan dengan fitur pencarian real-time.
 */
export default function ViewResponsibilitiesModal({
  isOpen,
  onClose,
  targetName,
  targetType,
  items,
}: ViewResponsibilitiesModalProps) {
  const { t } = useTranslation();
  
  // State lokal untuk menampung query pencarian entitas dalam modal
  const [searchQuery, setSearchQuery] = useState("");

  // Cek apakah target adalah user atau store
  const isUserTarget = targetType === "user";
  
  // Judul modal dan ikon representatif berdasarkan tipe target
  const title = isUserTarget 
    ? t("viewResponsibilitiesModal.titleUser", { name: targetName }) 
    : t("viewResponsibilitiesModal.titleStore", { name: targetName });
  const Icon = isUserTarget ? Store : Users;

  // Filter daftar item berdasarkan query pencarian
  const filteredItems = items.filter((item: any) => {
    const entity = isUserTarget ? item.store : item.user;
    const name = entity?.name || item.name || "";
    const secondary = entity?.phoneNumber || entity?.email || "";

    return (
      name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      secondary.toLowerCase().includes(searchQuery.toLowerCase())
    );
  });

  return (
    <BlueModal
      open={isOpen}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        /* Tombol Close Modal */
        <BlueButton prominence="secondary" size="sm" onClick={onClose}>
          {t("common.close", "Close")}
        </BlueButton>
      }
    >
      <div className="space-y-3">

        {/* Deskripsi */}
        <p className="text-body-2 text-ink-medium">
          {isUserTarget
            ? t("viewResponsibilitiesModal.descUser", "Daftar lengkap store yang terhubung dengan entitas ini:")
            : t("viewResponsibilitiesModal.descStore", "Daftar lengkap user yang terhubung dengan entitas ini:")}
        </p>

        {/* Kotak Pencarian */}
        {items.length > 0 && (
          <BlueTextField
            type="text"
            fieldSize="sm"
            variant="outline"
            leadingIcon={<Search size={16} />}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={isUserTarget ? t("viewResponsibilitiesModal.searchStore", "Cari nama store...") : t("viewResponsibilitiesModal.searchUser", "Cari nama user...")}
          />
        )}

        {/* Kondisi Konten: Kosong Total, Tidak Ada Hasil Filter, atau Daftar Item Terhubung */}
        {items.length === 0 ? (
          <BlueEmptyState
            icon={<Icon size={28} />}
            title={isUserTarget
              ? t("viewResponsibilitiesModal.emptyStore", "Belum ada store yang ditugaskan.")
              : t("viewResponsibilitiesModal.emptyUser", "Belum ada user yang ditugaskan.")}
          />
        ) : filteredItems.length === 0 ? (
          <BlueEmptyState
            icon={<Search size={28} />}
            title={t("viewResponsibilitiesModal.noResult", { query: searchQuery })}
          />
        ) : (
          <ul className="max-h-72 overflow-y-auto custom-scrollbar rounded-lg border border-line-medium divide-y divide-line-medium">
            {filteredItems.map((item: any) => {
              const entity = isUserTarget ? item.store : item.user;
              return (
                <li
                  key={entity?.id || item.id}
                  className="flex items-center justify-between gap-3 px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-7 h-7 rounded-full bg-info-low text-info flex items-center justify-center shrink-0">
                      <Icon size={14} />
                    </div>
                    <span className="text-body-2 text-ink truncate">
                      {entity?.name || item.name}
                    </span>
                  </div>

                  {/* Informasi Nomor Telepon atau Email */}
                  {(entity?.phoneNumber || entity?.email) && (
                    <span className="text-caption-1 text-ink-low shrink-0">
                      {entity.phoneNumber || entity.email}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}

      </div>
    </BlueModal>
  );
}