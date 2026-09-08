import { useEffect, useState } from "react";
import {
    KeyRound,
    Search,
    ChevronLeft,
    ChevronRight,
    Clock,
    Loader2,
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    Eye,
    User,
    Mail,
    Filter,
    Store as StoreIcon,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { OTPService, type OTPHistory } from "../../services/OTPService";
import FilterModal from "../../components/FilterModal";

// Tipe data untuk kolom yang dapat diurutkan
type SortColumn = "receivedDate" | "store" | "revealStatus" | "revealedAt";

/**
 * OTPHistory Component
 * 
 * Komponen ini menampilkan halaman riwayat OTP secara keseluruhan.
 * Dilengkapi dengan fitur pencarian (debounced), pengurutan tabel (sorting), 
 * penyaringan data lanjutan (filtering) melalui modal, dan penomoran halaman (pagination) server-side.
 */
export default function OTPHistory() {
    const { t, i18n } = useTranslation();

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
                    filters 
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
    }, [page, debouncedSearch, sortBy, sortOrder, filters]);

    // Helper
    const localeLang = i18n.language === "id" ? "id-ID" : "en-US";

    /**
     * Memformat string tanggal mentah ke dalam format lokal yang lebih mudah dibaca.
     */
    const formatDate = (date: string | null | undefined) => {
        if (!date) return "-";
        return new Date(date).toLocaleString(localeLang, {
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
     */
    const renderChannelBadge = (via: string) => {
        const upperVia = via?.toUpperCase();
        if (upperVia === "WA4B") {
            return (
                <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-teal-50 text-teal-700 border border-teal-200">
                    WhatsApp Business
                </span>
            );
        }
        if (upperVia === "WA") {
            return (
                <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                    WhatsApp
                </span>
            );
        }
        return (
            <span className="inline-flex items-center px-2.5 py-1 rounded-md text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                SMS
            </span>
        );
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

    // Mengecek apakah terdapat setidaknya satu filter yang sedang aktif
    const isFilterActive = Object.values(filters).some((val) => val !== "");

    // Kolom Tabel
    const columns = [
        {
            header: t("otpHistory.columns.receivedDate", "Received Date"),
            sortKey: "receivedDate",
            accessor: (otp: OTPHistory) => (
                <div className="flex items-center gap-2 text-sm text-slate-600 font-medium">
                    <Clock size={14} className="text-slate-400" />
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
                <div className="flex items-center gap-2">
                    <StoreIcon size={16} className="text-emerald-500" />
                    <span className="font-medium text-slate-700">{otp.store?.name ?? "-"}</span>
                </div>
            )
        },
        {
            header: t("otpHistory.columns.sender", "Sender"),
            accessor: (otp: OTPHistory) => (
                <span className="text-slate-600 font-medium">
                    {otp.sender?.name ?? t("otpHistory.unknownSender", "Unknown Sender")}
                </span>
            )
        },
        {
            header: t("otpHistory.columns.revealStatus", "Reveal Status"),
            sortKey: "revealStatus",
            accessor: (otp: OTPHistory) => (
                otp.isRevealed ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
                        <Eye size={12} /> {t("otpHistory.status.revealed", "Revealed")}
                    </span>
                ) : (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-100 text-slate-500 text-xs font-bold border border-slate-200">
                        {t("otpHistory.status.hidden", "Hidden")}
                    </span>
                )
            )
        },
        {
            header: t("otpHistory.columns.revealedBy", "Revealed By"),
            sortKey: "revealedAt",
            accessor: (otp: OTPHistory) => (
                otp.reveal ? (
                    <div className="space-y-1.5">
                        <div className="flex items-center gap-2">
                            <User size={14} className="text-slate-400 shrink-0" />
                            <span className="font-semibold text-slate-800 text-xs truncate max-w-37.5">
                                {otp.reveal.user.name}
                            </span>
                        </div>
                        <div className="flex items-center gap-2">
                            <Mail size={14} className="text-slate-400 shrink-0" />
                            <span className="text-slate-500 text-[11px] font-medium truncate max-w-37.5">
                                {otp.reveal.user.email}
                            </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1 pt-1 border-t border-slate-100">
                            <Clock size={12} className="text-emerald-600 shrink-0" />
                            <span className="text-emerald-700 text-[11px] font-medium">
                                {formatDate(otp.reveal.revealedAt)}
                            </span>
                        </div>
                    </div>
                ) : (
                    <span className="text-slate-300 font-medium">-</span>
                )
            )
        }
    ];

    return (
        <div className="space-y-6 max-w-full overflow-x-hidden p-1">
            
            {/* Bagian Judul dan Deskripsi Halaman */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2">
                        <div className="p-2 bg-emerald-100 text-emerald-600 rounded-xl">
                            <KeyRound size={20} />
                        </div>
                        <h1 className="text-2xl font-bold text-slate-800 tracking-tight">
                            {t("otpHistory.title", "OTP History")}
                        </h1>
                    </div>
                    <p className="mt-1.5 text-sm text-slate-500">
                        {t("otpHistory.subtitle", "History of received OTPs and reveal activities.")}
                    </p>
                </div>
            </div>

            {/* Kartu Utama Berisi Tabel Data */}
            <section className="bg-white rounded-2xl shadow-sm border border-gray-200 overflow-hidden flex flex-col">
                
                {/* Bilah Alat (Toolbar): Informasi Jumlah Data, Tombol Filter, dan Pencarian */}
                <div className="p-5 border-b border-gray-100 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-slate-50/50">
                    <div className="flex items-center gap-3">
                        <div>
                            <h2 className="text-base font-bold text-slate-800 leading-tight">
                                {t("otpHistory.dataRecords", "Data Records")}
                            </h2>
                            <p className="text-xs font-medium text-slate-500 mt-0.5">
                                {totalItems} {t("otpHistory.totalEntries", "total entries")}
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
                        {/* Tombol Pemanggil Modal Filter */}
                        <button
                            type="button"
                            onClick={() => setIsFilterOpen(true)}
                            className={`flex items-center gap-1.5 px-4 py-2 rounded-xl transition-all border text-sm font-semibold shadow-sm ${
                                isFilterActive
                                    ? "bg-emerald-50 text-emerald-600 border-emerald-200"
                                    : "bg-white text-slate-700 hover:text-emerald-600 hover:bg-emerald-50 border-gray-200 hover:border-emerald-200"
                            }`}
                            title={t("otpHistory.filterTitle", "Filter Records")}
                        >
                            <Filter size={16} className={isFilterActive ? "text-emerald-600" : "text-slate-400"} />
                            <span className="hidden sm:inline">{t("otpHistory.filter", "Filter")}</span>
                            {isFilterActive && (
                                <span className="flex items-center justify-center w-4 h-4 ml-1 text-[10px] text-white bg-emerald-500 rounded-full">
                                    !
                                </span>
                            )}
                        </button>

                        {/* Input Pencarian */}
                        <div className="relative flex-1 sm:flex-none sm:w-96 lg:w-100">
                            <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder={t("otpHistory.searchPlaceholder", "Search by store, sender, user name, or user email...")}
                                className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-xl text-sm font-medium text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 shadow-sm transition-all"
                            />
                        </div>
                    </div>
                </div>

                {/* Konten Tabel Dinamis */}
                <div className="overflow-x-auto">
                    <table className="w-full text-sm text-left">
                        {/* Judul Kolom (Header) */}
                        <thead className="bg-slate-50/80 border-b border-gray-100 text-slate-500 select-none">
                            <tr>
                                {columns.map((col, idx) => {
                                    const isSortable = Boolean(col.sortKey);
                                    const isCurrentSort = sortBy === col.sortKey;

                                    return (
                                        <th 
                                            key={idx} 
                                            onClick={() => isSortable && handleSort(col.sortKey as SortColumn)}
                                            className={`px-6 py-4 text-xs font-bold uppercase tracking-wider whitespace-nowrap ${isSortable ? "cursor-pointer hover:text-slate-700 transition-colors group" : ""}`}
                                        >
                                            <div className="inline-flex items-center gap-1.5">
                                                <span>{col.header}</span>
                                                {isSortable && (
                                                    <span className="text-gray-400">
                                                        {isCurrentSort ? (
                                                            sortOrder === "asc" ? <ArrowUp size={14} className="text-emerald-600" /> : <ArrowDown size={14} className="text-emerald-600" />
                                                        ) : (
                                                            <ArrowUpDown size={14} className="opacity-50 group-hover:opacity-100 transition-opacity" />
                                                        )}
                                                    </span>
                                                )}
                                            </div>
                                        </th>
                                    );
                                })}
                            </tr>
                        </thead>

                        {/* Baris Data (Body) */}
                        <tbody className="divide-y divide-gray-100">
                            {isLoading ? (
                                // Tampilan saat data sedang diambil
                                <tr>
                                    <td colSpan={columns.length} className="py-24 text-center">
                                        <div className="flex flex-col items-center gap-3">
                                            <Loader2 size={32} className="animate-spin text-emerald-500" />
                                            <span className="text-sm font-medium text-slate-500">
                                                {t("otpHistory.loading", "Fetching OTP records...")}
                                            </span>
                                        </div>
                                    </td>
                                </tr>
                            ) : otpHistories.length === 0 ? (
                                // Tampilan saat tidak ada data yang cocok
                                <tr>
                                    <td colSpan={columns.length} className="py-24 text-center">
                                        <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-slate-50 mb-3">
                                            <KeyRound size={28} className="text-slate-300" />
                                        </div>
                                        <p className="text-sm font-medium text-slate-500">
                                            {t("otpHistory.empty", "No OTP history found matching your criteria.")}
                                        </p>
                                    </td>
                                </tr>
                            ) : (
                                // Tampilan baris data OTP
                                otpHistories.map((otp) => (
                                    <tr key={otp.id} className="hover:bg-slate-50/80 transition-colors group">
                                        {columns.map((col, idx) => (
                                            <td key={idx} className="px-6 py-4 whitespace-nowrap">
                                                {col.accessor(otp)}
                                            </td>
                                        ))}
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {/* Navigasi Paginasi Bagian Bawah */}
                {!isLoading && totalPages > 1 && (
                    <div className="flex items-center justify-between px-6 py-4 border-t border-gray-100 bg-slate-50/50">
                        <span className="text-sm font-medium text-slate-500">
                            {t("otpHistory.pagination.showingPage", "Showing page")} <span className="font-bold text-slate-800">{page}</span> {t("otpHistory.pagination.of", "of")} <span className="font-bold text-slate-800">{totalPages}</span>
                        </span>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setPage((p) => Math.max(p - 1, 1))}
                                disabled={page === 1}
                                className="p-2 rounded-lg border border-gray-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-sm"
                            >
                                <ChevronLeft size={18} />
                            </button>
                            <button
                                type="button"
                                onClick={() => setPage((p) => Math.min(p + 1, totalPages))}
                                disabled={page === totalPages}
                                className="p-2 rounded-lg border border-gray-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-sm"
                            >
                                <ChevronRight size={18} />
                            </button>
                        </div>
                    </div>
                )}
            </section>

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