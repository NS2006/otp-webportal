import { API_BASE_URL } from "../App";
import type { Device } from "../types/Model";

export type CreateDeviceResponse = {
    device: Device;
    privateKey: string;
};

export const DeviceService = {
    getAll: async (): Promise<Device[]> => {
        const response = await fetch(`${API_BASE_URL}/api/device`);

        if (!response.ok) {
            throw new Error("Gagal mengambil data device");
        }

        return response.json();
    },

    create: async (id: string): Promise<CreateDeviceResponse> => {
        const response = await fetch(`${API_BASE_URL}/api/device`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ id }),
        });

        if (!response.ok) {
            throw new Error("Gagal menambahkan device");
        }

        return response.json();
    },

    delete: async (id: string): Promise<void> => {
        const response = await fetch(
            `${API_BASE_URL}/api/device/${id}`,
            {
                method: "DELETE",
            }
        );

        if (!response.ok) {
            throw new Error("Gagal menghapus device");
        }
    },
};