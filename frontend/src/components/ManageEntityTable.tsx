import {
    Users,
    Store as StoreIcon,
    Smartphone,
    ArrowUpDown,
    ArrowUp,
    ArrowDown,
} from "lucide-react";

import { useState, useEffect, useId } from "react";

import { useOutletContext } from "react-router-dom";

import { useTranslation } from "react-i18next";

import {
    BlueButton,
    BlueEmptyState,
    BlueModal,
    BluePagination,
    BlueSpinner,
    BlueTextField,
    cx,
} from "./blue";

import type { LayoutContextType } from "../layouts/MainLayout";

import type { ManageContextType } from "../layouts/ManageLayout";

import type { ManageEntityTableProps } from "../types/Props";

type CombinedContextType = ManageContextType & LayoutContextType;

/**
 * ManageEntityTable Component
 *
 * Komponen tabel generik yang dapat digunakan kembali untuk mengelola entitas
 * (seperti User, Store, atau Device),
 * terdapat fitur pencarian, pengurutan (sorting), penomoran halaman (pagination),
 * serta modal form tambah data.
 */
export default function ManageEntityTable<
    T extends { id: string | number }
>({
    entityTitle,
    items,
    isLoading,
    onFetch,
    onCreate,
    filterFn,
    columns,
    formFields,
    targetType,
    renderActions,
}: ManageEntityTableProps<T>) {
    const {
        isAddModalOpen,
        setIsAddModalOpen,
        searchQuery,
        showFeedbackModal,
    } = useOutletContext<CombinedContextType>();

    const { t } = useTranslation();

    // State lokal untuk form penambahan entitas baru dan status pengiriman
    const [formData, setFormData] = useState<Record<string, string>>({});

    const [isSubmitting, setIsSubmitting] = useState(false);

    // ID unik form agar tombol submit di footer modal tetap terhubung ke form
    const formId = useId();

    // State untuk pengaturan pengurutan tabel (sorting)
    const [sortField, setSortField] = useState<string>("id");

    const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");

    // State untuk manajemen pagination
    const [currentPage, setCurrentPage] = useState(1);

    const itemsPerPage = 10;

    /**
     * Mengatur ulang halaman aktif ke halaman 1 setiap kali query pencarian berubah.
     */
    useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery]);

    /**
     * Menangani perubahan nilai input pada form tambah entitas.
     */
    const handleInputChange = (
        field: string,
        value: string
    ) => {
        setFormData((prev) => ({
            ...prev,
            [field]: value,
        }));
    };

    /**
     * Menangani proses pengiriman (submit) form untuk membuat entitas baru.
     */
    const handleSubmit = async (
        e: React.FormEvent
    ) => {
        e.preventDefault();

        setIsSubmitting(true);

        try {
            await onCreate(formData);

            setFormData({});

            setIsAddModalOpen(false);

            onFetch();

            showFeedbackModal(
                "success",
                t(
                    "manageEntityTable.feedback.successTitle",
                    "Berhasil!"
                ),
                t(
                    "manageEntityTable.feedback.addSuccess",
                    "{{entity}} baru berhasil ditambahkan.",
                    {
                        entity: entityTitle,
                    }
                )
            );
        } catch (error: any) {
            console.error(
                `Error adding ${entityTitle.toLowerCase()}:`,
                error
            );

            showFeedbackModal(
                "error",
                t(
                    "manageEntityTable.feedback.errorTitle",
                    "Gagal!"
                ),
                error.message ||
                    t(
                        "manageEntityTable.feedback.addError",
                        "Gagal menambahkan {{entity}}.",
                        {
                            entity: entityTitle.toLowerCase(),
                        }
                    )
            );
        } finally {
            setIsSubmitting(false);
        }
    };

    // Menyaring data item berdasarkan fungsi filter dan query pencarian
    const filteredItems = items.filter((item) =>
        filterFn(item, searchQuery)
    );

    // Mengurutkan data item berdasarkan kolom dan urutan (asc/desc) yang dipilih
    const sortedItems = [...filteredItems].sort(
        (a: any, b: any) => {
            let aVal = a[sortField];
            let bVal = b[sortField];

            if (typeof aVal === "string") {
                aVal = aVal.toLowerCase();
                bVal = bVal.toLowerCase();
            }

            if (aVal < bVal) {
                return sortOrder === "asc" ? -1 : 1;
            }

            if (aVal > bVal) {
                return sortOrder === "asc" ? 1 : -1;
            }

            return 0;
        }
    );

    // Perhitungan data untuk memotong (slice) item sesuai halaman aktif
    const totalPages = Math.max(
        1,
        Math.ceil(sortedItems.length / itemsPerPage)
    );

    const indexOfLastItem =
        currentPage * itemsPerPage;

    const indexOfFirstItem =
        indexOfLastItem - itemsPerPage;

    const currentItems = sortedItems.slice(
        indexOfFirstItem,
        indexOfLastItem
    );

    /**
     * Mengatur kolom dan arah pengurutan saat header tabel diklik.
     */
    const handleSort = (sortKey?: string) => {
        if (!sortKey) return;

        if (sortField === sortKey) {
            setSortOrder(
                sortOrder === "asc"
                    ? "desc"
                    : "asc"
            );
        } else {
            setSortField(sortKey);
            setSortOrder("asc");
        }

        setCurrentPage(1);
    };

    return (
        <>
            {/* Modal Dialog Form Tambah Entitas Baru */}
            <BlueModal
                open={isAddModalOpen}

                onClose={() =>
                    setIsAddModalOpen(false)
                }

                title={t(
                    "manageEntityTable.addNew",
                    "Tambah {{entity}} Baru",
                    {
                        entity: entityTitle,
                    }
                )}

                size="sm"

                footer={
                    <>
                        <BlueButton
                            prominence="secondary"
                            size="sm"
                            onClick={() =>
                                setIsAddModalOpen(false)
                            }
                        >
                            {t(
                                "manageEntityTable.cancel",
                                "Batal"
                            )}
                        </BlueButton>

                        {/* Tombol submit berada di footer modal dan terhubung ke form melalui atribut form */}
                        <BlueButton
                            type="submit"
                            form={formId}
                            size="sm"
                            loading={isSubmitting}
                        >
                            {isSubmitting
                                ? t(
                                      "manageEntityTable.saving",
                                      "Menyimpan..."
                                  )
                                : t(
                                      "manageEntityTable.save",
                                      "Simpan {{entity}}",
                                      {
                                          entity: entityTitle,
                                      }
                                  )}
                        </BlueButton>
                    </>
                }
            >
                <form
                    id={formId}
                    onSubmit={handleSubmit}
                    className="space-y-4"
                >
                    {formFields.map((field) => (
                        <BlueTextField
                            key={field.name}

                            label={field.label}

                            fieldSize="md"

                            type={field.type}

                            value={
                                formData[field.name] ||
                                ""
                            }

                            onChange={(e) =>
                                handleInputChange(
                                    field.name,
                                    e.target.value
                                )
                            }

                            required

                            placeholder={
                                field.placeholder
                            }
                        />
                    ))}
                </form>
            </BlueModal>

            {isLoading && items.length === 0 ? (
                /* Indikator Loading Saat Data Pertama Kali Dimuat */
                <div
                    className="flex items-center justify-center h-full min-h-100"
                    aria-busy="true"
                >
                    <BlueSpinner size="lg" />
                </div>
            ) : sortedItems.length === 0 ? (
                /* Tampilan Kondisional Jika Data Kosong */
                <div className="flex items-center justify-center h-full min-h-100">
                    <BlueEmptyState
                        icon={
                            targetType === "user" ? (
                                <Users size={28} />
                            ) : targetType === "device" ? (
                                <Smartphone size={28} />
                            ) : (
                                <StoreIcon size={28} />
                            )
                        }

                        title={t(
                            "manageEntityTable.noItemsFound",
                            "Tidak Ada {{entity}} yang Ditemukan",
                            {
                                entity: entityTitle,
                            }
                        )}

                        description={
                            items.length === 0
                                ? t(
                                      "manageEntityTable.noItemsRegistered",
                                      "Belum ada {{entity}} yang terdaftar di sistem.",
                                      {
                                          entity: entityTitle.toLowerCase(),
                                      }
                                  )
                                : t(
                                      "manageEntityTable.noSearchResults",
                                      "Tidak ada hasil yang cocok dengan \"{{query}}\".",
                                      {
                                          query: searchQuery,
                                      }
                                  )
                        }
                    />
                </div>
            ) : (
                <div className="space-y-4">
                    {/* Salinan pagination bawah di atas tabel, agar bisa pindah halaman tanpa scroll ke bawah */}
                    {totalPages > 1 && (
                        <div className="flex justify-end">
                            <BluePagination
                                current={currentPage}
                                totalPages={totalPages}
                                onChange={setCurrentPage}
                            />
                        </div>
                    )}

                    {/* Tabel Data Utama (diberi lapisan spinner saat data sedang dimuat ulang) */}
                    <div
                        className="relative"
                        aria-busy={isLoading}
                    >
                        <div className="blue-table-wrap">
                            <table className="blue-table">
                                <thead>
                                    <tr>
                                        {columns.map(
                                            (
                                                col,
                                                idx
                                            ) => {
                                                const isSortable =
                                                    Boolean(
                                                        col.sortKey
                                                    );

                                                const isCurrentSort =
                                                    sortField ===
                                                    col.sortKey;

                                                return (
                                                    <th
                                                        key={idx}
                                                        className={
                                                            col.className
                                                        }
                                                    >
                                                        {isSortable ? (
                                                            <button
                                                                type="button"

                                                                onClick={() =>
                                                                    handleSort(
                                                                        col.sortKey
                                                                    )
                                                                }

                                                                className={cx(
                                                                    "blue-table__sort",
                                                                    isCurrentSort &&
                                                                        "blue-table__sort--active"
                                                                )}
                                                            >
                                                                {
                                                                    col.header
                                                                }

                                                                {isCurrentSort ? (
                                                                    sortOrder ===
                                                                    "asc" ? (
                                                                        <ArrowUp
                                                                            size={
                                                                                14
                                                                            }
                                                                        />
                                                                    ) : (
                                                                        <ArrowDown
                                                                            size={
                                                                                14
                                                                            }
                                                                        />
                                                                    )
                                                                ) : (
                                                                    <ArrowUpDown
                                                                        size={
                                                                            14
                                                                        }
                                                                        className="opacity-50"
                                                                    />
                                                                )}
                                                            </button>
                                                        ) : (
                                                            col.header
                                                        )}
                                                    </th>
                                                );
                                            }
                                        )}

                                        <th className="text-right">
                                            {t(
                                                "manageEntityTable.actions",
                                                "ACTIONS"
                                            )}
                                        </th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {currentItems.map(
                                        (item: any) => (
                                            <tr key={item.id}>
                                                {columns.map(
                                                    (
                                                        col,
                                                        idx
                                                    ) => (
                                                        <td
                                                            key={
                                                                idx
                                                            }
                                                            className={
                                                                col.className
                                                            }
                                                        >
                                                            {col.accessor(
                                                                item
                                                            )}
                                                        </td>
                                                    )
                                                )}

                                                <td className="text-right">
                                                    {renderActions
                                                        ? renderActions(
                                                              item
                                                          )
                                                        : null}
                                                </td>
                                            </tr>
                                        )
                                    )}
                                </tbody>
                            </table>
                        </div>

                        {isLoading && (
                            <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-surface/60">
                                <BlueSpinner size="lg" />
                            </div>
                        )}
                    </div>

                    {/* Bottom Bar: Informasi jumlah data & Kontrol Pagination */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <p className="text-caption-1 text-ink-medium">
                            {t(
                                "manageEntityTable.showing",
                                "Menampilkan"
                            )}{" "}

                            <span className="font-semibold text-ink">
                                {sortedItems.length > 0
                                    ? indexOfFirstItem + 1
                                    : 0}
                            </span>{" "}

                            {t(
                                "manageEntityTable.to",
                                "sampai"
                            )}{" "}

                            <span className="font-semibold text-ink">
                                {Math.min(
                                    indexOfLastItem,
                                    sortedItems.length
                                )}
                            </span>{" "}

                            {t(
                                "manageEntityTable.of",
                                "dari"
                            )}{" "}

                            <span className="font-semibold text-ink">
                                {sortedItems.length}
                            </span>{" "}

                            {t(
                                "manageEntityTable.data",
                                "data"
                            )}
                        </p>

                        {/* Pagination hanya tampil jika jumlah halaman lebih dari 1 */}
                        <BluePagination
                            current={currentPage}
                            totalPages={totalPages}
                            onChange={setCurrentPage}
                            className="shrink-0"
                        />
                    </div>
                </div>
            )}
        </>
    );
}
