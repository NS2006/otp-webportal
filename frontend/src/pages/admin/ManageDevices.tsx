import { useEffect, useState } from "react";
import { Trash2, Copy, Download } from "lucide-react";
import { useOutletContext } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { QRCodeSVG } from "qrcode.react";
import { DeviceService } from "../../services/DeviceService";
import ManageEntityTable from "../../components/ManageEntityTable";
import ConfirmationModal from "../../components/ConfirmationModal";
import Modal from "../../components/Modal";
import { BlueBanner, BlueButton } from "../../components/blue";
import type { Device } from "../../types/Model";
import type { LayoutContextType } from "../../layouts/MainLayout";
import type { ManageContextType } from "../../layouts/ManageLayout";

type CombinedContextType = ManageContextType & LayoutContextType;

/**
 * ManageDevices Page
 *
 * Halaman untuk mengelola daftar device yang terdaftar
 * dan digunakan untuk autentikasi aplikasi Android.
 */
export default function ManageDevices() {
    const { t } = useTranslation();

    // State lokal untuk daftar device, loading, dan modal delete
    const [devices, setDevices] = useState<Device[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [deviceToDelete, setDeviceToDelete] =
        useState<Device | null>(null);
    const [isDeleting, setIsDeleting] = useState(false);

    // State untuk private key yang baru dibuat
    const [privateKey, setPrivateKey] =
        useState<string | null>(null);

    // ID device yang private key-nya sedang ditampilkan
    const [newDeviceId, setNewDeviceId] =
        useState<string | null>(null);

    // Mengambil fungsi penampil modal feedback global dari parent layout
    const { showFeedbackModal } =
        useOutletContext<CombinedContextType>();

    /**
     * Fetch seluruh data device dari DeviceService.
     */
    const fetchDevices = async () => {
        try {
            setIsLoading(true);

            const data = await DeviceService.getAll();

            setDevices(data);
        } catch (error) {
            console.error(
                "Gagal mengambil data device:",
                error
            );
        } finally {
            setIsLoading(false);
        }
    };

    // Mengambil data device saat komponen pertama kali dimuat
    useEffect(() => {
        fetchDevices();
    }, []);

    /**
     * Menangani pembuatan device baru.
     *
     * Backend akan membuat public key dan private key.
     * Public key disimpan di database, sedangkan private key
     * hanya dikembalikan satu kali melalui response.
     */
    const handleCreateDevice = async (data: {
        id: string;
        [key: string]: string;
    }) => {
        const result = await DeviceService.create(data.id);

        // Simpan private key hanya di memory frontend
        setPrivateKey(result.privateKey);

        // Simpan ID device untuk ditampilkan pada modal
        setNewDeviceId(result.device.id);
    };

    /**
     * Menutup modal private key.
     *
     * Setelah modal ditutup, private key dihapus dari state
     * sehingga frontend tidak lagi memiliki salinan private key.
     */
    const handleClosePrivateKeyModal = () => {
        setPrivateKey(null);
        setNewDeviceId(null);
    };

    /**
     * Menyalin private key ke clipboard.
     */
    const handleCopyPrivateKey = async () => {
        if (!privateKey) return;

        try {
            await navigator.clipboard.writeText(privateKey);
        } catch (error) {
            console.error(
                "Gagal menyalin private key:",
                error
            );
        }
    };

    /**
     * Mengunduh private key sebagai file PEM.
     *
     * Ini memberikan opsi kepada admin untuk menyimpan
     * private key sebelum menutup modal.
     */
    const handleDownloadPrivateKey = () => {
        if (!privateKey || !newDeviceId) return;

        const blob = new Blob(
            [privateKey],
            {
                type: "application/x-pem-file",
            }
        );

        const url = URL.createObjectURL(blob);

        const anchor = document.createElement("a");

        anchor.href = url;
        anchor.download = `${newDeviceId}-private-key.pem`;

        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);

        URL.revokeObjectURL(url);
    };

    /**
     * Menangani proses konfirmasi penghapusan device.
     */
    const handleConfirmDelete = async () => {
        if (!deviceToDelete) return;

        setIsDeleting(true);

        try {
            await DeviceService.delete(deviceToDelete.id);

            await fetchDevices();

            setDeviceToDelete(null);

            showFeedbackModal(
                "success",
                t(
                    "manageDevices.feedback.successTitle",
                    "Berhasil!"
                ),
                t("manageDevices.feedback.deleted", {
                    deviceId: deviceToDelete.id,
                })
            );
        } catch (error: any) {
            console.error(
                "Error deleting device:",
                error
            );

            showFeedbackModal(
                "error",
                t(
                    "manageDevices.feedback.errorTitle",
                    "Gagal!"
                ),
                error.message ||
                t(
                    "manageDevices.feedback.deleteError",
                    "Gagal menghapus device."
                )
            );
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <>
            <ManageEntityTable
                entityTitle={t(
                    "manageDevices.entityTitle",
                    "Device"
                )}
                items={devices}
                isLoading={isLoading}
                onFetch={fetchDevices}
                onCreate={handleCreateDevice}
                filterFn={(device, query) =>
                    device.id
                        .toLowerCase()
                        .includes(query.toLowerCase())
                }
                targetType="device"
                formFields={[
                    {
                        name: "id",
                        label: t(
                            "manageDevices.form.deviceId",
                            "Device ID"
                        ),
                        type: "text",
                        placeholder: t(
                            "manageDevices.form.deviceIdPlaceholder",
                            "e.g. ANDROID-001"
                        ),
                    },
                ]}
                columns={[
                    {
                        header: t(
                            "manageDevices.columns.deviceId",
                            "DEVICE ID"
                        ),
                        sortKey: "id",
                        accessor: (device) => (
                            <span className="text-subtitle-2 text-ink">
                                {device.id}
                            </span>
                        ),
                    },
                ]}
                renderActions={(device) => (
                    <div className="flex items-center justify-end gap-2">
                        {/* Aksi baris: tombol hapus tertiary berwarna danger */}
                        <BlueButton
                            size="xs"
                            prominence="tertiary"
                            color="danger"
                            icon={<Trash2 size={14} />}
                            onClick={() =>
                                setDeviceToDelete(device)
                            }
                            title={t(
                                "manageDevices.actions.delete",
                                "Delete Device"
                            )}
                        >
                            <span className="hidden xl:inline">
                                {t(
                                    "manageDevices.actions.deleteLabel",
                                    "Delete"
                                )}
                            </span>
                        </BlueButton>
                    </div>
                )}
            />


            {/* Private Key Modal */}

            {privateKey && newDeviceId && (
                <Modal
                    isOpen={Boolean(privateKey)}
                    onClose={handleClosePrivateKeyModal}
                    title={t(
                        "manageDevices.privateKey.title",
                        "Device Private Key"
                    )}
                    maxWidth="max-w-4xl"
                >
                    <div className="space-y-4">
                        {/* Warning: private key hanya ditampilkan satu kali */}
                        <BlueBanner
                            variant="alert"
                            title={t(
                                "manageDevices.privateKey.warningTitle",
                                "Save this private key!"
                            )}
                        >
                            {t(
                                "manageDevices.privateKey.warningMessage",
                                "This private key will only be shown once. If you close this window without saving it, the private key cannot be recovered."
                            )}
                        </BlueBanner>

                        {/* Main Content */}
                        <div className="grid grid-cols-1 gap-6 sm:grid-cols-[320px_1fr]">
                            {/* Left: Device + QR */}
                            <div className="flex flex-col items-center">
                                {/* Device ID */}
                                <div className="mb-3 w-full">
                                    <p className="text-caption-1 text-ink-medium">
                                        {t(
                                            "manageDevices.privateKey.deviceId",
                                            "Device ID"
                                        )}
                                    </p>

                                    <p className="mt-1 text-subtitle-2 text-ink">
                                        {newDeviceId}
                                    </p>
                                </div>

                                {/* QR Code: tetap hitam di atas putih (warna default) agar mudah dipindai */}
                                <div className="rounded-lg border border-line bg-surface p-2">
                                    <QRCodeSVG
                                        value={`${newDeviceId}|${privateKey}`}
                                        size={300}
                                        level="M"
                                        includeMargin
                                    />
                                </div>

                                <p className="mt-2 text-center text-caption-1 text-ink-medium">
                                    {t(
                                        "manageDevices.privateKey.scanQr",
                                        "Scan this QR code from the Android device"
                                    )}
                                </p>
                            </div>

                            {/* Right: Private Key */}
                            <div className="flex min-w-0 flex-col">
                                <div className="mb-2 flex items-center justify-between gap-2">
                                    <p className="text-subtitle-2 text-ink">
                                        {t(
                                            "manageDevices.privateKey.privateKey",
                                            "Private Key"
                                        )}
                                    </p>

                                    <div className="flex gap-2">
                                        <BlueButton
                                            size="xs"
                                            prominence="secondary"
                                            icon={<Copy size={14} />}
                                            onClick={handleCopyPrivateKey}
                                        >
                                            {t(
                                                "manageDevices.privateKey.copy",
                                                "Copy"
                                            )}
                                        </BlueButton>

                                        <BlueButton
                                            size="xs"
                                            prominence="secondary"
                                            icon={<Download size={14} />}
                                            onClick={handleDownloadPrivateKey}
                                        >
                                            {t(
                                                "manageDevices.privateKey.download",
                                                "Download"
                                            )}
                                        </BlueButton>
                                    </div>
                                </div>

                                {/* Area private key: monospace, read-only, latar abu muda */}
                                <textarea
                                    readOnly
                                    value={privateKey}
                                    className="h-[190px] w-full resize-none rounded-lg border border-line bg-surface-low p-3 font-mono text-caption-2 text-ink-medium outline-none focus-visible:border-info-border"
                                />

                                <p className="mt-2 text-caption-1 text-ink-medium">
                                    {t(
                                        "manageDevices.privateKey.qrDescription",
                                        "The QR code contains the private key required by this device."
                                    )}
                                </p>
                            </div>
                        </div>

                        {/* Close */}
                        <div className="flex justify-end border-t border-line-medium pt-4">
                            <BlueButton
                                size="sm"
                                onClick={handleClosePrivateKeyModal}
                            >
                                {t(
                                    "manageDevices.privateKey.done",
                                    "I've saved the private key"
                                )}
                            </BlueButton>
                        </div>
                    </div>
                </Modal>
            )}


            {/* Confirmation Modal */}
            {deviceToDelete && (
                <ConfirmationModal
                    isOpen={Boolean(deviceToDelete)}
                    onClose={() =>
                        setDeviceToDelete(null)
                    }
                    onConfirm={handleConfirmDelete}
                    title={t(
                        "manageDevices.modal.deleteTitle",
                        "Delete Device"
                    )}
                    message={t(
                        "manageDevices.modal.deleteMessage",
                        {
                            deviceId: deviceToDelete.id,
                        }
                    )}
                    confirmText={t(
                        "manageDevices.modal.confirmDelete",
                        "Yes, Delete"
                    )}
                    cancelText={t(
                        "manageDevices.modal.cancel",
                        "Cancel"
                    )}
                    type="danger"
                    isLoading={isDeleting}
                />
            )}
        </>
    );
}