import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { useState } from "react";
import { useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ExcelService } from "../../services/ExcelService";
import { BlueBanner, BlueButton, BlueCard, BlueLinkButton, cx } from "../../components/blue";
import type { LayoutContextType } from "../../layouts/MainLayout";

// File template matriks (disajikan statis dari folder public/templates) beserta nama file saat diunduh
const TEMPLATE_URL = `${import.meta.env.BASE_URL}templates/template-matrix-otp-phone-number.xlsx`;
const TEMPLATE_FILENAME = "Template Matrix OTP Phone Number.xlsx";

/**
 * ImportExcel Page
 * 
 * Halaman untuk upload file spreadsheet Excel/CSV
 * untuk sinkronisasi dan update massal pada data User, Store, dan Responsibilities.
 */
export default function ImportExcel() {
    const { t } = useTranslation();

    // State lokal untuk manajemen file yang dipilih, status drag-and-drop, serta status proses
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [isLoading, setIsLoading] = useState(false);

    // Mengambil modal feedback global dari parent layout
    const { showFeedbackModal } = useOutletContext<LayoutContextType>();

    /**
   * Menangani pemilihan file melalui elemen input file standar.
   */
    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            setSelectedFile(e.target.files[0]);
        }
    };

    /**
   * Mencegah perilaku default browser dan menandai status area saat file diseret ke zona drop.
   */
    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    };

    /**
   * Menghilangkan penanda visual saat file keluar dari area zona drop.
   */
    const handleDragLeave = () => {
        setIsDragging(false);
    };

    /**
   * Menangani drop file ke drag and drop area.
   */
    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            setSelectedFile(e.dataTransfer.files[0]);
        }
    };

    /**
   * Handle submit form untuk melakukan validasi file, 
   * parsing data, serta sinkronisasi database.
   */
    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedFile) return;

        setIsLoading(true);

        try {
            const parsedData = await ExcelService.parseAndValidate(selectedFile);
            await ExcelService.syncDatabase(parsedData);

            setSelectedFile(null);

            showFeedbackModal(
                "success",
                t("importExcel.feedback.successTitle", "Sinkronisasi Berhasil!"),
                t("importExcel.feedback.successMessage", "Database berhasil diupdate sesuai dengan file Excel yang diunggah.")
            );
        } catch (error: any) {
            console.error("Error syncing excel:", error);
            showFeedbackModal(
                "error",
                t("importExcel.feedback.errorTitle", "Sinkronisasi Gagal!"),
                error.message || t("importExcel.feedback.errorMessage", "Terjadi kesalahan saat memproses file Excel.")
            );
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="max-w-3xl space-y-6">

            {/* Header Judul & Deskripsi Halaman, dengan tombol unduh template di kanan */}
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h1 className="text-headline-3 text-ink">{t("importExcel.title", "Import Excel Database")}</h1>
                    <p className="mt-1 text-body-2 text-ink-medium">
                        {t("importExcel.subtitle", "Upload your master spreadsheet to sync and update the database records.")}
                    </p>
                </div>
                <BlueLinkButton
                    href={TEMPLATE_URL}
                    download={TEMPLATE_FILENAME}
                    prominence="secondary"
                    size="sm"
                    icon={<Download size={16} />}
                    className="shrink-0"
                >
                    {t("importExcel.downloadTemplate", "Download Template")}
                </BlueLinkButton>
            </div>

            {/* Warning Banner */}
            <BlueBanner variant="info" title={t("importExcel.warningTitle", "Informasi Sinkronisasi")}>
                {t("importExcel.warningText", "Tindakan ini akan memperbarui data User/Store yang sudah ada dan menambahkan data baru. Penugasan (Responsibilities) untuk User dan Store yang ada di file Excel akan diganti sesuai matriks (YES/Kosong). Data lama di database yang tidak ada di Excel tidak akan terhapus.")}
            </BlueBanner>

            {/* Kontainer Utama Upload File */}
            <BlueCard>
                <form onSubmit={handleSubmit} className="space-y-6">

                    {/* Drag and Drop Zone: garis putus-putus, berubah biru saat hover / file diseret */}
                    <div
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        className={cx(
                            "rounded-lg border border-dashed p-8 text-center transition-colors",
                            isDragging
                                ? "border-info-border bg-info-lowest"
                                : "border-line bg-surface-low hover:border-info-border hover:bg-info-lowest"
                        )}
                    >
                        <input
                            type="file"
                            accept=".xlsx, .xls, .csv"
                            onChange={handleFileChange}
                            id="excel-upload"
                            className="hidden"
                        />
                        <label htmlFor="excel-upload" className="cursor-pointer flex flex-col items-center">
                            <div className="w-12 h-12 bg-info-low text-info rounded-full flex items-center justify-center mb-3">
                                <FileSpreadsheet size={24} />
                            </div>
                            <span className="text-subtitle-2 text-ink">
                                {selectedFile ? selectedFile.name : t("importExcel.dropzoneText", "Klik untuk pilih file atau seret file Excel ke sini")}
                            </span>
                            <span className="mt-1 text-caption-1 text-ink-low">
                                {t("importExcel.supportedFormats", "Mendukung format .xlsx, .xls, atau .csv")}
                            </span>
                        </label>
                    </div>

                    {/* Informasi Detail File yang Dipilih */}
                    {selectedFile && (
                        <div className="flex items-center justify-between gap-3 rounded-lg border border-line-medium bg-surface-low px-4 py-3">
                            <div className="flex min-w-0 items-center gap-2 text-body-2 text-ink">
                                <FileSpreadsheet className="shrink-0 text-info" size={18} />
                                <span className="truncate">{selectedFile.name}</span>
                                <span className="shrink-0 text-caption-1 text-ink-low">
                                    ({(selectedFile.size / 1024).toFixed(1)} KB)
                                </span>
                            </div>
                            <BlueButton
                                size="xs"
                                prominence="tertiary"
                                color="danger"
                                onClick={() => setSelectedFile(null)}
                            >
                                {t("importExcel.removeFile", "Hapus")}
                            </BlueButton>
                        </div>
                    )}

                    {/* Tombol Upload */}
                    <div className="flex justify-end gap-3 pt-2">
                        <BlueButton
                            type="submit"
                            disabled={!selectedFile || isLoading}
                            loading={isLoading}
                            icon={<Upload size={16} />}
                        >
                            {isLoading
                                ? t("importExcel.processing", "Memproses Database...")
                                : t("importExcel.uploadButton", "Upload & Sinkronisasi Database")}
                        </BlueButton>
                    </div>

                </form>
            </BlueCard>
        </div>
    );
}