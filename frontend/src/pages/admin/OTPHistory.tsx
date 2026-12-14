import { useEffect, useState } from "react";
import {
    Archive,
    KeyRound,
    Search,
    Clock,
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    User,
    Mail,
    Filter,
    FileSpreadsheet,
    Store as StoreIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useOutletContext } from "react-router-dom";
import type { LayoutContextType } from "../../layouts/MainLayout";
import { OTPService, countNotifications, type OTPHistory } from "../../services/OTPService";
import FilterModal from "../../components/FilterModal";
import OTPDetailModal from "../../components/OTPDetailModal";
import OTPContentStatusFilter, { type ContentStatus } from "../../components/OTPContentStatusFilter";
import { APP_TIME_ZONE } from "../../utils/dateTime";
import {
    BlueBadge,
    BlueButton,
    BlueCard,
    BlueEmptyState,
    BluePagination,
    BlueSpinner,
    BlueTextField,
    cx,
} from "../../components/blue";

// Tipe data untuk kolom yang dapat diurutkan
type SortColumn = "receivedDate" | "store" | "revealedAt";

/**
 * OTPHistory Component
 *
 * Komponen ini menampilkan halaman riwayat OTP secara keseluruhan.
 * Dilengkapi dengan fitur pencarian (debounced), pengurutan tabel (sorting),
 * penyaringan data lanjutan (filtering) melalui modal, dan penomoran halaman (pagination) server-side.
 */
export default function OTPHistory() {
    const { t, i18n } = useTranslation();
    const { showFeedbackModal } = useOutletContext<LayoutContextType>();

    // Struktur input yang akan ditampilkan di dalam FilterModal
    const FILTER_FIELDS = [
        {
            id: "receivedVia",
            label: t("otpHistory.filterFields.receivedVia", "Channel"),
            type: "select" as const,
            options: [
                { label: "WhatsApp (WA)", value: "WA" },
                { label: "WhatsApp Business (WA4B)", value: "WA4B" },
                { label: "SMS", value: "SMS" },
            ],
        },
        {
            id: "receivedStartDate",
            label: t("otpHistory.filterFields.receivedStartDate", "Received Start Date"),
            type: "date" as const,
        },
        {
            id: "receivedEndDate",
            label: t("otpHistory.filterFields.receivedEndDate", "Received End Date"),
            type: "date" as const,
        },
        {
            id: "revealStartDate",
            label: t("otpHistory.filterFields.revealStartDate", "Revealed Start Date"),
            type: "date" as const,
        },
        {
            id: "revealEndDate",
            label: t("otpHistory.filterFields.revealEndDate", "Revealed End Date"),
            type: "date" as const,
        },
    ];

    // State manajemen data dan status antarmuka
    const [otpHistories, setOtpHistories] = useState<OTPHistory[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    // State untuk fitur pencarian dengan teknik debounce
    const [search, setSearch] = useState("");
    const [debouncedSearch, setDebouncedSearch] = useState("");

    // State untuk fitur paginasi server-side
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [totalItems, setTotalItems] = useState(0);

    // State untuk fitur pengurutan dan penyaringan
    const [sortBy, setSortBy] = useState<SortColumn>("receivedDate");
    const [sortOrder, setSortOrder] = useState<"desc" | "asc">("desc");
    const [isFilterOpen, setIsFilterOpen] = useState(false);
    const [filters, setFilters] = useState<Record<string, string>>({});
    // Status konten yang ditampilkan; bawaan hanya OTP aktif (kode & pesan masih tersedia)
    const [contentStatus, setContentStatus] = useState<ContentStatus>("active");

    // OTP yang detailnya sedang dibuka (klik pada baris tabel)
    const [selectedOtp, setSelectedOtp] = useState<OTPHistory | null>(null);

    // Status proses ekspor Excel
    const [isExporting, setIsExporting] = useState(false);

    /**
     * Menunda pembaruan nilai pencarian selama 500ms setelah pengguna berhenti mengetik.
     * Mencegah panggilan API yang berlebihan di setiap ketikan (keystroke).
     */
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(search);
            setPage(1); // Reset ke halaman pertama setiap kali kata kunci pencarian berubah
        }, 500);
        return () => clearTimeout(timer);
    }, [search]);

    /**
     * Memanggil API untuk mengambil data riwayat OTP setiap kali ada perubahan pada parameter
     * (halaman, pencarian, pengurutan, atau filter).
     */
    useEffect(() => {
        const fetchOTPHistories = async () => {
            // Hanya tampilkan status loading layar penuh jika data saat ini kosong (initial load)
            if (otpHistories.length === 0) {
                setIsLoading(true);
            }

            try {
                const response = await OTPService.getOTPHistories(
                    page,
                    10,
                    debouncedSearch,
                    sortBy,
                    sortOrder,
                    // "all" berarti tanpa filter status konten
                    contentStatus === "all" ? filters : { ...filters, contentStatus }
                );
                setOtpHistories(response.data);
                setTotalPages(response.totalPages);
                setTotalItems(response.totalItems);
            } catch (error) {
                console.error("Gagal memuat histori OTP:", error);
            } finally {
                setIsLoading(false);
            }
        };

        fetchOTPHistories();
    }, [page, debouncedSearch, sortBy, sortOrder, filters, contentStatus]);

    // Helper
    const localeLang = i18n.language === "id" ? "id-ID" : "en-US";

    /**
     * Memformat string tanggal mentah ke dalam format lokal yang lebih mudah dibaca.
     */
    const formatDate = (date: string | null | undefined) => {
        if (!date) return "-";
        return new Date(date).toLocaleString(localeLang, {
            timeZone: APP_TIME_ZONE,
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
        });
    };

    /**
     * Merender badge visual untuk menunjukkan saluran pengiriman OTP (WA, WA4B, SMS).
     * Warna badge: WhatsApp = hijau, WhatsApp Business = tosca, SMS = biru.
     */
    const renderChannelBadge = (via: string) => {
        const upperVia = via?.toUpperCase();
        if (upperVia === "WA4B") {
            return <BlueBadge color="tosca">WhatsApp Business</BlueBadge>;
        }
        if (upperVia === "WA") {
            return <BlueBadge color="green">WhatsApp</BlueBadge>;
        }
        return <BlueBadge color="blue">SMS</BlueBadge>;
    };

    /**
     * Menangani interaksi klik pada header tabel untuk mengurutkan data (Sort).
     */
    const handleSort = (column: SortColumn) => {
        if (sortBy === column) {
            setSortOrder((prev) => (prev === "desc" ? "asc" : "desc"));
        } else {
            setSortBy(column);
            setSortOrder("desc");
        }
        setPage(1); // Reset ke halaman pertama saat pengurutan berubah
    };

    /**
     * Menerapkan objek filter dari FilterModal ke state komponen.
     */
    const handleApplyFilter = (newFilters: Record<string, string>) => {
        setFilters(newFilters);
        setPage(1); // Reset ke halaman pertama saat filter diterapkan
    };

    /**
     * Mengganti status konten yang ditampilkan (aktif / diarsipkan / semua).
     */
    const handleContentStatusChange = (status: ContentStatus) => {
        setContentStatus(status);
        setPage(1);
    };

    // Mengecek apakah terdapat setidaknya satu filter yang sedang aktif
    const isFilterActive = Object.values(filters).some((val) => val !== "");

    /**
     * Mengekspor SELURUH riwayat OTP yang sesuai dengan pencarian, status konten, filter, dan urutan
     * yang sedang aktif ke file Excel. Untuk penelusuran (traceback): file tidak memuat kode & pesan OTP.
     */
    const handleExportExcel = async () => {
        setIsExporting(true);
        try {
            const requestFilters = contentStatus === "all" ? filters : { ...filters, contentStatus };
            const result = await OTPService.exportOTPHistories(debouncedSearch, sortBy, sortOrder, requestFilters);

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

            // Pembuat file Excel hanya dimuat saat admin benar-benar mengekspor
            const { downloadOtpHistoryExcel } = await import("../../services/OtpExcelExport");
            await downloadOtpHistoryExcel(result, {
                search: debouncedSearch,
                contentStatus,
                filters,
                sortBy,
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
            console.error("Gagal mengekspor histori OTP:", error);
            showFeedbackModal(
                "error",
                t("otpExport.feedback.errorTitle", "Export failed"),
                t("otpExport.feedback.error", "The Excel file could not be created. Please try again.")
            );
        } finally {
            setIsExporting(false);
        }
    };

    // Kolom Tabel
    const columns = [
        {
            header: t("otpHistory.columns.receivedDate", "Received Date"),
            sortKey: "receivedDate",
            accessor: (otp: OTPHistory) => (
                <div className="flex items-center gap-2 text-ink-medium">
                    <Clock size={14} className="text-icon" />
                    {formatDate(otp.receivedDate)}
                </div>
            )
        },
        {
            header: t("otpHistory.columns.channel", "Channel"),
            accessor: (otp: OTPHistory) => renderChannelBadge(otp.receivedVia)
        },
        {
            header: t("otpHistory.columns.store", "Store"),
            sortKey: "store",
            accessor: (otp: OTPHistory) => (
                // Nama store panjang dibungkus ke baris berikutnya agar kolom tidak melebar
                <div className="flex items-start gap-2 min-w-56 max-w-72 whitespace-normal">
                    <StoreIcon size={16} className="text-icon shrink-0 mt-0.5" />
                    <span className="text-subtitle-2 text-ink wrap-break-word">{otp.store?.name ?? "-"}</span>
                </div>
            )
        },
        {
            header: t("otpHistory.columns.sender", "Sender"),
            accessor: (otp: OTPHistory) => (
                <span className="block min-w-28 max-w-48 whitespace-normal wrap-break-word text-ink-medium">
                    {otp.sender?.name ?? t("otpHistory.unknownSender", "Unknown Sender")}
                </span>
            )
        },
        {
            header: t("otpHistory.columns.emailed", "Emailed To"),
            accessor: (otp: OTPHistory) => {
                // Ringkasan log email notifikasi (daftar penerima ada di detail OTP)
                const notifications = otp.notifications ?? [];
                if (notifications.length === 0) {
                    return (
                        <span className="text-ink-low" title={t("otpNotifications.emptyTitle", "No email record")}>-</span>
                    );
                }
                const { sent, failed } = countNotifications(notifications);
                return (
                    <div className="flex flex-wrap items-center gap-1.5">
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
                );
            }
        },
        {
            // Status reveal digabung dengan siapa dan kapan OTP ditampilkan
            header: t("otpHistory.columns.revealStatus", "Reveal Status"),
            sortKey: "revealedAt",
            accessor: (otp: OTPHistory) => (
                <div className="space-y-2">
                    {/* Status reveal: hijau = sudah dibuka, abu-abu = belum dibuka */}
                    {otp.isRevealed ? (
                        <BlueBadge color="green" dot>
                            {t("otpHistory.status.revealed", "Revealed")}
                        </BlueBadge>
                    ) : (
                        <BlueBadge color="gray" dot>
                            {t("otpHistory.status.hidden", "Hidden")}
                        </BlueBadge>
                    )}

                    {/* User yang menampilkan OTP beserta waktunya */}
                    {otp.reveal && (
                        <div className="space-y-1">
                            <div className="flex items-center gap-2">
                                <User size={14} className="text-icon shrink-0" />
                                <span className="text-label text-ink truncate max-w-48">
                                    {otp.reveal.user.name}
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                <Mail size={14} className="text-icon shrink-0" />
                                <span className="text-caption-1 text-ink-medium truncate max-w-48">
                                    {otp.reveal.user.email}
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                <Clock size={14} className="text-icon shrink-0" />
                                <span className="text-caption-1 text-ink-medium">
                                    {formatDate(otp.reveal.revealedAt)}
                                </span>
                            </div>
                        </div>
                    )}

                    {/* Kode & pesan sudah dihapus oleh job retensi konten */}
                    {otp.contentPurgedAt && (
                        <div
                            className="flex items-center gap-1.5 pt-1.5 border-t border-line-medium text-caption-1 text-ink-medium"
                            title={t("otpHistory.status.contentPurgedHint", "The OTP code and message were deleted under the retention policy.")}
                        >
                            <Archive size={12} className="text-icon shrink-0" />
                            {t("otpHistory.status.contentPurged", { date: formatDate(otp.contentPurgedAt) })}
                        </div>
                    )}
                </div>
            )
        }
    ];

    // Navigasi paginasi di footer kartu (hanya tampil jika lebih dari satu halaman)
    const paginationFooter = !isLoading && totalPages > 1 ? (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-body-2 text-ink-medium">
                {t("otpHistory.pagination.showingPage", "Showing page")} <span className="text-subtitle-2 text-ink">{page}</span> {t("otpHistory.pagination.of", "of")} <span className="text-subtitle-2 text-ink">{totalPages}</span>
            </span>
            <BluePagination current={page} totalPages={totalPages} onChange={setPage} />
        </div>
    ) : null;

    return (
        <div className="space-y-6 max-w-full overflow-x-hidden p-1">

            {/* Bagian Judul dan Deskripsi Halaman */}
            <div>
                <h1 className="text-headline-3 text-ink">
                    {t("otpHistory.title", "OTP History")}
                </h1>
                <p className="mt-1 text-body-2 text-ink-medium">
                    {t("otpHistory.subtitle", "History of received OTPs and reveal activities.")}
                </p>
            </div>

            {/* Kartu Utama Berisi Tabel Data */}
            <BlueCard footer={paginationFooter}>

                {/* Bilah Alat (Toolbar) */}
                <div className="space-y-4 mb-4">

                    {/* Baris atas: informasi jumlah data dan pagination */}
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <h2 className="text-title-2 text-ink">
                                {t("otpHistory.dataRecords", "Data Records")}
                            </h2>
                            <p className="mt-0.5 text-caption-1 text-ink-medium">
                                {totalItems} {t("otpHistory.totalEntries", "total entries")}
                            </p>
                        </div>

                        {/* Kanan: salinan pagination footer (agar bisa pindah halaman tanpa scroll ke bawah) dan tombol Ekspor Excel */}
                        <div className="flex flex-wrap items-center justify-end gap-3">
                            {!isLoading && totalPages > 1 && (
                                <BluePagination current={page} totalPages={totalPages} onChange={setPage} />
                            )}

                            {/* Pemisah antara navigasi data dan aksi ekspor */}
                            {!isLoading && totalPages > 1 && (
                                <span aria-hidden="true" className="w-px h-6 bg-line-medium" />
                            )}

                            {/* Tombol Ekspor Excel: mengikuti pencarian, status konten, filter, dan urutan yang aktif */}
                            <BlueButton
                                size="sm"
                                prominence="secondary"
                                loading={isExporting}
                                disabled={isLoading || totalItems === 0}
                                onClick={handleExportExcel}
                                icon={<FileSpreadsheet size={16} />}
                                title={t("otpExport.historyButtonTooltip", "Download the full OTP history matching the current filters as an Excel file (without OTP codes or messages)")}
                                aria-label={t("otpExport.button", "Export Excel")}
                            >
                                <span className="hidden sm:inline">
                                    {isExporting ? t("otpExport.exporting", "Exporting...") : t("otpExport.button", "Export Excel")}
                                </span>
                            </BlueButton>
                        </div>
                    </div>

                    {/* Baris bawah: pencarian & status konten di kiri; filter di kanan */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                            <BlueTextField
                                type="text"
                                fieldSize="sm"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder={t("otpHistory.searchPlaceholder", "Search by store, sender, user name, or user email...")}
                                leadingIcon={<Search size={16} />}
                                className="w-full sm:w-96 lg:w-100"
                            />

                            {/* Pilihan status konten: aktif (bawaan), diarsipkan, atau semua */}
                            <OTPContentStatusFilter value={contentStatus} onChange={handleContentStatusChange} />
                        </div>

                        <div className="flex items-center gap-2">
                            {/* Tombol Pemanggil Modal Filter */}
                            <BlueButton
                                size="sm"
                                prominence="secondary"
                                icon={<Filter size={16} />}
                                onClick={() => setIsFilterOpen(true)}
                                title={t("otpHistory.filterTitle", "Filter Records")}
                            >
                                <span className="hidden sm:inline">{t("otpHistory.filter", "Filter")}</span>
                                {/* Indikator bahwa ada filter yang sedang aktif */}
                                {isFilterActive && (
                                    <span className="flex items-center justify-center w-4 h-4 rounded-full bg-brand text-caption-2 text-ink-inverted">
                                        !
                                    </span>
                                )}
                            </BlueButton>
                        </div>
                    </div>
                </div>

                {/* Konten Tabel Dinamis */}
                <div className="blue-table-wrap">
                    <table className="blue-table">
                        {/* Judul Kolom (Header) */}
                        <thead className="select-none">
                            <tr>
                                {columns.map((col, idx) => {
                                    const isSortable = Boolean(col.sortKey);
                                    const isCurrentSort = sortBy === col.sortKey;

                                    return (
                                        <th
                                            key={idx}
                                            aria-sort={isCurrentSort ? (sortOrder === "asc" ? "ascending" : "descending") : undefined}
                                        >
                                            {isSortable ? (
                                                <button
                                                    type="button"
                                                    onClick={() => handleSort(col.sortKey as SortColumn)}
                                                    className={cx("blue-table__sort", isCurrentSort && "blue-table__sort--active")}
                                                >
                                                    <span>{col.header}</span>
                                                    {isCurrentSort ? (
                                                        sortOrder === "asc" ? <ArrowUp size={14} /> : <ArrowDown size={14} />
                                                    ) : (
                                                        <ArrowUpDown size={14} className="opacity-50" />
                                                    )}
                                                </button>
                                            ) : (
                                                col.header
                                            )}
                                        </th>
                                    );
                                })}
                            </tr>
                        </thead>

                        {/* Baris Data (Body) */}
                        <tbody>
                            {isLoading ? (
                                // Tampilan saat data sedang diambil
                                <tr>
                                    <td colSpan={columns.length}>
                                        <div className="flex flex-col items-center gap-3 py-20">
                                            <BlueSpinner size="lg" />
                                            <span className="text-body-2 text-ink-medium">
                                                {t("otpHistory.loading", "Fetching OTP records...")}
                                            </span>
                                        </div>
                                    </td>
                                </tr>
                            ) : otpHistories.length === 0 ? (
                                // Tampilan saat tidak ada data yang cocok
                                <tr>
                                    <td colSpan={columns.length}>
                                        <BlueEmptyState
                                            icon={<KeyRound size={28} />}
                                            title={t("otpHistory.empty", "No OTP history found matching your criteria.")}
                                        />
                                    </td>
                                </tr>
                            ) : (
                                // Tampilan baris data OTP
                                otpHistories.map((otp) => (
                                    // Klik (atau Enter) pada baris untuk membuka detail OTP
                                    <tr
                                        key={otp.id}
                                        tabIndex={0}
                                        onClick={() => setSelectedOtp(otp)}
                                        onKeyDown={(e) => {
                                            if (e.key === "Enter" || e.key === " ") {
                                                e.preventDefault();
                                                setSelectedOtp(otp);
                                            }
                                        }}
                                        title={t("otpDetail.openHint", "View OTP details")}
                                        className="cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-info"
                                    >
                                        {columns.map((col, idx) => (
                                            <td key={idx} className="whitespace-nowrap">
                                                {col.accessor(otp)}
                                            </td>
                                        ))}
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </BlueCard>

            {/* Modal detail OTP (dibuka dengan klik baris tabel) */}
            <OTPDetailModal
                isOpen={selectedOtp !== null}
                onClose={() => setSelectedOtp(null)}
                otp={selectedOtp && {
                    storeName: selectedOtp.store?.name ?? null,
                    storePhoneNumber: selectedOtp.store?.phoneNumber ?? null,
                    receivedDate: selectedOtp.receivedDate,
                    receivedVia: selectedOtp.receivedVia,
                    senderName: selectedOtp.sender?.name ?? null,
                    type: selectedOtp.type,
                    isRevealed: selectedOtp.isRevealed,
                    reveal: selectedOtp.reveal,
                    notifications: selectedOtp.notifications ?? [],
                }}
            />

            {/* Komponen Modal untuk Pengaturan Filter Tambahan */}
            <FilterModal
                isOpen={isFilterOpen}
                onClose={() => setIsFilterOpen(false)}
                onApply={handleApplyFilter}
                title={t("otpHistory.filterTitle", "Filter Records")}
                fields={FILTER_FIELDS}
                currentFilters={filters}
            />
        </div>
    );
}