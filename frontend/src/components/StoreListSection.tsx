import { useState, useEffect } from "react";
import { Store as StoreIcon, Search, Phone, ShieldCheck, RefreshCw } from "lucide-react";
import { useTranslation } from "react-i18next";
import { ResponsibilityService } from "../services/ResponsibilityService";
import {
  BlueBadge,
  BlueCard,
  BlueEmptyState,
  BlueIconButton,
  BluePagination,
  BlueSpinner,
  BlueTextField,
} from "./blue";

/**
 * StoreListSection Component
 * 
 * Menampilkan daftar store yang ditugaskan kepada user tertentu dengan fitur pencarian real-time, tombol refresh manual, dan kontrol pagination data.
 */
export default function StoreListSection({ userId }: { userId: number }) {
  const { t } = useTranslation();

  // State Manajemen Data & Status Loading
  const [stores, setStores] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  // State Manajemen Pencarian & Pagination
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 6;

  // State Refresh Manual
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  /**
   * Efek samping untuk mengambil data store yang di-assign berdasarkan userId
   * setiap kali terjadi perubahan pada userId atau ketika tombol refresh ditekan.
   */
  useEffect(() => {
    if (!userId) return;

    const fetchStores = async () => {
      setIsLoading(true);
      try {
        const responsibilities = await ResponsibilityService.getUserResponsibilities(userId);
        
        // Ekstraksi data store dari objek relasi responsibility
        const fetchedStores = responsibilities
          .map((item: any) => item.store)
          .filter(Boolean);
          
        setStores(fetchedStores);
      } catch (error) {
        console.error("Gagal memuat store:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchStores();
  }, [userId, refreshTrigger]);

  // Mengatur ulang halaman aktif ke halaman 1 setiap kali query pencarian berubah
  useEffect(() => setCurrentPage(1), [searchQuery]);

  // Filter daftar store berdasarkan nama atau nomor telepon serta mengurutkannya berdasarkan ID
  const filteredStores = stores.filter((store: any) => {
    const storeName = store?.name?.toLowerCase() || "";
    const storePhone = store?.phoneNumber?.toLowerCase() || "";
    const query = searchQuery.toLowerCase();
    return storeName.includes(query) || storePhone.includes(query);
  }).sort((a: any, b: any) => a.id - b.id);

  // Total halaman dan slicing untuk pagination
  const totalPages = Math.max(1, Math.ceil(filteredStores.length / itemsPerPage));
  const currentStores = filteredStores.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <BlueCard
      id="stores-section"
      // Header Kartu: Judul & Badge Total Store Terkait
      title={
        <span className="flex items-center gap-2">
          <StoreIcon size={20} className="text-info shrink-0" />
          <span>{t("stores.title")}</span>
          <BlueBadge color="blue">
            {filteredStores.length} {t("stores.total")}
          </BlueBadge>
        </span>
      }
      // Sisi kanan header: salinan pagination (sama dengan footer, agar bisa pindah halaman tanpa scroll ke bawah) & tombol refresh
      actions={
        <>
          {totalPages > 1 && !isLoading && (
            <BluePagination current={currentPage} totalPages={totalPages} onChange={setCurrentPage} />
          )}
          <BlueIconButton
            icon={<RefreshCw size={18} className={isLoading ? "animate-spin" : undefined} />}
            aria-label="Refresh Stores"
            title="Refresh Stores"
            onClick={() => setRefreshTrigger(prev => prev + 1)}
            disabled={isLoading}
          />
        </>
      }
      // Kontrol Navigasi Pagination di footer kartu (disembunyikan saat data dimuat)
      footer={
        totalPages > 1 && !isLoading ? (
          <div className="flex justify-end">
            <BluePagination current={currentPage} totalPages={totalPages} onChange={setCurrentPage} />
          </div>
        ) : undefined
      }
    >
      <div className="space-y-4">

        {/* Kotak Input Pencarian */}
        {stores.length > 0 && (
          <BlueTextField
            type="text"
            fieldSize="sm"
            variant="outline"
            leadingIcon={<Search size={16} />}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("stores.search")}
            aria-label={t("stores.search")}
            className="w-full sm:w-72"
          />
        )}

        {/* Kondisi Konten: Loading, Kosong Total, Tidak Cocok Pencarian, atau Grid Data Store */}
        {isLoading ? (
          <div className="py-12 flex flex-col items-center gap-3">
            <BlueSpinner size="lg" />
            <span className="text-body-2 text-ink-medium">{t("common.loading", "Memuat assigned stores...")}</span>
          </div>
        ) : stores.length === 0 ? (
          <BlueEmptyState icon={<StoreIcon size={28} />} title={t("stores.empty")} />
        ) : filteredStores.length === 0 ? (
          <BlueEmptyState
            icon={<Search size={28} />}
            title={t("stores.notFound", { query: searchQuery })}
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {currentStores.map((store: any) => (
              <div key={store.id} className="p-4 rounded-lg border border-line-medium bg-surface-low hover:bg-surface hover:border-info-border-low transition-colors flex items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-subtitle-2 text-ink truncate">{store.name}</h3>
                  </div>
                  <p className="text-caption-1 text-ink-medium flex items-center gap-1.5 tabular-nums">
                    <Phone size={14} className="text-icon" />
                    {store.phoneNumber || "No phone number"}
                  </p>
                </div>
                <BlueBadge color="green" icon={<ShieldCheck size={12} />} className="shrink-0">
                  {t("stores.assignedBadge")}
                </BlueBadge>
              </div>
            ))}
          </div>
        )}
      </div>
    </BlueCard>
  );
}