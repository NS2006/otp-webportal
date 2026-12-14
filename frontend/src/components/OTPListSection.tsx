import { useState, useEffect } from "react";
import { KeyRound, Search, Clock, RefreshCw, Filter, ArrowDown, ArrowUp, FileSpreadsheet } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useOutletContext } from "react-router-dom";
import type { LayoutContextType } from "../layouts/MainLayout";
import { OTPService } from "../services/OTPService";
import FilterModal from "./FilterModal";
import OTPCard from "./OTPCard";
import OTPContentStatusFilter, { type ContentStatus } from "./OTPContentStatusFilter";
import {
  BlueBadge,
  BlueButton,
  BlueCard,
  BlueChip,
  BlueEmptyState,
  BlueIconButton,
  BluePagination,
  BlueSpinner,
  BlueTextField,
  cx,
} from "./blue";

/**
 * OtpListSection Component
 * 
 * Komponen section daftar OTP untuk menampilkan rekaman pesan OTP masuk berdasarkan user tertentu,
 * lengkap dengan fitur pencarian (debounced search), pagination, filter lanjutan, dan pengurutan (sorting).
 */
export default function OtpListSection({ userId }: { userId: number }) {
  const { t } = useTranslation();

  // Konfigurasi field form filter lanjutan untuk modal pencarian
  const FILTER_FIELDS = [
    {
      id: "receivedVia",
      label: t("otps.filterFields.receivedVia"),
      type: "select" as const,
      options: [
        { label: "WhatsApp (WA)", value: "WA" },
        { label: "WhatsApp Business (WA4B)", value: "WA4B" },
        { label: "SMS", value: "SMS" },
      ],
    },
    {
      id: "type",
      label: t("otps.filterFields.type"),
      type: "select" as const,
      options: [
        { label: t("otps.filterOptions.code", "Kode Angka (Code)"), value: "code" },
        { label: t("otps.filterOptions.link", "Tautan (Link)"), value: "link" },
      ],
    },
    {
      id: "startDate",
      label: t("otps.filterFields.startDate"),
      type: "date" as const,
    },
    {
      id: "endDate",
      label: t("otps.filterFields.endDate"),
      type: "date" as const,
    },
  ];

  // State Manajemen Data & Status Loading
  const [otps, setOtps] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // State Manajemen Pencarian, Pagination, & Filter
  const [searchQuery, setSearchQuery] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);

  // State untuk Kontrol Modal Filter, Pengurutan (Sorting), & Refresh Manual
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [filters, setFilters] = useState<Record<string, string>>({});
  const [contentStatus, setContentStatus] = useState<ContentStatus>("active");
  const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [isExporting, setIsExporting] = useState(false);

  // Modal feedback global dari layout (hasil ekspor Excel)
  const { showFeedbackModal } = useOutletContext<LayoutContextType>();

  // Menerapkan penundaan (debouncing) 500ms pada input pencarian
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1); // Reset ke halaman 1 saat pencarian berubah
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Fetch data OTP dari API setiap kali parameter berubah
  useEffect(() => {
    if (!userId) return;

    const fetchOTPs = async () => {
      setIsLoading(true);
      try {
        // "all" berarti tanpa filter status konten
        const requestFilters = contentStatus === "all" ? filters : { ...filters, contentStatus };
        const response = await OTPService.getPaginatedOTPs(userId, currentPage, 5, debouncedSearch, requestFilters, sortOrder);
        setOtps(response.data);
        setTotalPages(response.totalPages);
        setTotalItems(response.totalItems);
      } catch (error) {
        console.error("Gagal memuat OTP:", error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchOTPs();
  }, [userId, currentPage, debouncedSearch, filters, contentStatus, sortOrder, refreshTrigger]);

  /**
   * Menerapkan filter baru
   */
  const handleApplyFilter = (newFilters: Record<string, string>) => {
    setFilters(newFilters);
    setCurrentPage(1); // Reset ke halaman 1 saat filter diterapkan
  };

  /**
   * Mengekspor semua OTP yang cocok dengan pencarian, status konten, filter, dan urutan yang sedang
   * aktif ke file Excel. Kode & pesan hanya ikut untuk OTP yang sudah direveal.
   */
  const handleExportExcel = async () => {
    setIsExporting(true);
    try {
      const requestFilters = contentStatus === "all" ? filters : { ...filters, contentStatus };
      const result = await OTPService.exportOTPs(userId, debouncedSearch, requestFilters, sortOrder);

      if (result.exportedItems === 0) {
        showFeedbackModal(
          "error",
          t("otpExport.feedback.emptyTitle", "Nothing to export"),
          t("otpExport.feedback.empty", "No OTP matches the current filters.")
        );
        return;
      }

      const storedUser = localStorage.getItem("currentUser");
      const currentUser = storedUser ? JSON.parse(storedUser) : null;

      const { downloadOtpLogsExcel } = await import("../services/OtpExcelExport");
      await downloadOtpLogsExcel(result, {
        search: debouncedSearch,
        contentStatus,
        filters,
        sortOrder,
        exportedBy: currentUser ? { name: currentUser.name, email: currentUser.email } : null,
      }, t);

      showFeedbackModal(
        "success",
        t("otpExport.feedback.successTitle", "Export complete"),
        result.truncated
          ? t("otpExport.feedback.truncated", { count: result.exportedItems, total: result.totalItems })
          : t("otpExport.feedback.success", { count: result.exportedItems })
      );
    } catch (error) {
      console.error("Gagal mengekspor OTP:", error);
      showFeedbackModal(
        "error",
        t("otpExport.feedback.errorTitle", "Export failed"),
        t("otpExport.feedback.error", "The Excel file could not be created. Please try again.")
      );
    } finally {
      setIsExporting(false);
    }
  };

  /**
   * Mengganti status konten yang ditampilkan (aktif / diarsipkan / semua)
   */
  const handleContentStatusChange = (status: ContentStatus) => {
    setContentStatus(status);
    setCurrentPage(1);
  };


  /**
   * Mengganti urutan pengurutan timestamp
   */
  const toggleSortOrder = () => {
    setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"));
    setCurrentPage(1); // Reset ke halaman 1 saat urutan sorting berubah
  };

  // Mengecek apakah ada filter aktif
  const isFilterActive = Object.values(filters).some((val) => val !== "");

  return (
    <BlueCard
      id="otps-section"
      // Header Kartu: Judul & Total Counter OTP
      title={
        <span className="flex items-center gap-2">
          <KeyRound size={20} className="text-info shrink-0" />
          <span>{t("otps.title")}</span>
          <BlueBadge color="blue">
            {totalItems} {t("otps.total")}
          </BlueBadge>
        </span>
      }
      // Sisi kanan header: salinan pagination (sama dengan footer, agar bisa pindah halaman tanpa scroll ke bawah),
      // tombol refresh, dan tombol Ekspor Excel
      actions={
        <>
          {totalPages > 1 && (
            <div inert={isLoading} className={cx("transition-opacity", isLoading && "opacity-50")}>
              <BluePagination current={currentPage} totalPages={totalPages} onChange={setCurrentPage} />
            </div>
          )}
          <BlueIconButton
            icon={<RefreshCw size={18} className={isLoading ? "animate-spin" : undefined} />}
            aria-label={t("otps.refreshTitle")}
            title={t("otps.refreshTitle")}
            onClick={() => setRefreshTrigger(prev => prev + 1)}
            disabled={isLoading}
          />

          {/* Pemisah antara navigasi data dan aksi ekspor */}
          <span aria-hidden="true" className="w-px h-6 bg-line-medium" />

          {/* Tombol Ekspor Excel: mengikuti pencarian, status konten, filter, dan urutan yang aktif */}
          <BlueButton
            size="sm"
            prominence="secondary"
            loading={isExporting}
            disabled={isLoading || totalItems === 0}
            onClick={handleExportExcel}
            icon={<FileSpreadsheet size={16} />}
            title={t("otpExport.buttonTooltip", "Download every OTP matching the current filters as an Excel file")}
            aria-label={t("otpExport.button", "Export Excel")}
          >
            <span className="hidden sm:inline">
              {isExporting ? t("otpExport.exporting", "Exporting...") : t("otpExport.button", "Export Excel")}
            </span>
          </BlueButton>
        </>
      }
      // Navigasi Pagination di footer kartu (dinonaktifkan sementara saat data dimuat)
      footer={
        totalPages > 1 ? (
          <div inert={isLoading} className={cx("flex justify-end transition-opacity", isLoading && "opacity-50")}>
            <BluePagination current={currentPage} totalPages={totalPages} onChange={setCurrentPage} />
          </div>
        ) : undefined
      }
    >
      <div className="space-y-4">

        {/* Kontrol Toolbar: pencarian & status konten di kiri, urutan & filter di kanan */}
        <div className="flex flex-wrap items-center justify-between gap-3">

          <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
            {/* Search Bar */}
            <BlueTextField
              type="text"
              fieldSize="sm"
              variant="outline"
              leadingIcon={<Search size={16} />}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t("otps.search")}
              aria-label={t("otps.search")}
              className="w-full sm:w-72"
            />

            {/* Pilihan status konten: aktif (bawaan), diarsipkan, atau semua */}
            <OTPContentStatusFilter value={contentStatus} onChange={handleContentStatusChange} />
          </div>

          <div className="flex items-center gap-2">

            {/* Tombol Sort Order */}
            <BlueChip
              onClick={toggleSortOrder}
              title={t("otps.sortTitle")}
              icon={<Clock size={16} className={sortOrder === "desc" ? "text-info" : "text-icon"} />}
            >
              <span>{sortOrder === "desc" ? t("otps.latest") : t("otps.oldest")}</span>
              {sortOrder === "desc" ? (
                <ArrowDown size={16} className="text-icon" />
              ) : (
                <ArrowUp size={16} className="text-icon" />
              )}
            </BlueChip>

            {/* Tombol Modal Filter (berstatus terpilih ketika ada filter aktif) */}
            <BlueChip
              selected={isFilterActive}
              onClick={() => setIsFilterOpen(true)}
              title={t("otps.filterTooltip")}
              icon={<Filter size={16} className={isFilterActive ? undefined : "text-icon"} />}
            >
              <span className="hidden xl:inline">{t("otps.filter")}</span>
              {isFilterActive && (
                <span className="flex items-center justify-center w-4 h-4 text-caption-2 text-ink-inverted bg-brand rounded-full">
                  !
                </span>
              )}
            </BlueChip>
          </div>
        </div>

        {/* Area Konten: Kondisi Loading, Kosong, atau Daftar Kartu OTP */}
        {isLoading ? (
          <div className="py-12 flex flex-col items-center gap-3">
            <BlueSpinner size="lg" />
            <span className="text-body-2 text-ink-medium">{t("otps.loading")}</span>
          </div>
        ) : otps.length === 0 ? (
          <BlueEmptyState icon={<KeyRound size={28} />} title={t("otps.empty")} />
        ) : (
          <div className="space-y-4">
            {otps.map((otp: any) => (
              <OTPCard key={otp.id} otp={otp} />
            ))}
          </div>
        )}
      </div>

      {/* Modal Dialog Pengaturan Filter Lanjutan */}
      <FilterModal
        isOpen={isFilterOpen}
        onClose={() => setIsFilterOpen(false)}
        onApply={handleApplyFilter}
        title={t("otps.filterTitle")}
        fields={FILTER_FIELDS}
        currentFilters={filters}
      />
    </BlueCard>
  );
}