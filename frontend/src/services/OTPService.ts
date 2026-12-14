import { API_BASE_URL } from "../App";
import type { Otp, OtpNotification, OtpRevealInfo } from "../types/Model";

/** Error dari API yang membawa HTTP status, agar UI bisa membedakan penyebabnya */
export class ApiError extends Error {
    status: number;

    constructor(message: string, status: number) {
        super(message);
        this.name = "ApiError";
        this.status = status;
    }
}

/** HTTP status saat konten OTP sudah dihapus oleh job retensi */
export const OTP_CONTENT_PURGED_STATUS = 410;

/**
 * Menghitung jumlah email notifikasi yang terkirim dan gagal dari log notifikasi sebuah OTP.
 */
export function countNotifications(notifications: OtpNotification[]) {
    const sent = notifications.filter((n) => n.status === "SENT").length;
    return { sent, failed: notifications.length - sent };
}

interface RevealOTPResponse {
    message: string;
    data: {
        id: number;
        code: string;
        message: string | null;
        isRevealed: boolean;
        /** Siapa dan kapan OTP ditampilkan */
        reveal: OtpRevealInfo;
    };
}


interface PaginatedResponse<T> {
    data: T[];
    totalItems: number;
    totalPages: number;
    currentPage: number;
}

/** Hasil data untuk ekspor Excel OTP Logs: semua OTP yang cocok dengan filter (dibatasi jumlah maksimum) */
export interface OtpExportResponse {
    data: Otp[];
    /** Jumlah OTP yang cocok dengan filter */
    totalItems: number;
    /** Jumlah OTP yang ikut dalam data ekspor */
    exportedItems: number;
    /** true jika ada OTP yang tidak ikut karena melebihi batas maksimum */
    truncated: boolean;
}

/** Hasil ekspor Excel OTP History (admin): seluruh histori yang cocok, tanpa kode & pesan */
export interface OtpHistoryExportResponse {
    data: OTPHistory[];
    /** Jumlah OTP yang cocok dengan filter */
    totalItems: number;
    /** Jumlah OTP yang ikut dalam data ekspor */
    exportedItems: number;
    /** true jika ada OTP yang tidak ikut karena melebihi batas maksimum */
    truncated: boolean;
}

export interface OTPHistory {
    id: number;
    type: string;
    receivedVia: string;
    receivedDate: string;
    isRevealed: boolean;
    /** Waktu konten (kode & pesan) dihapus; null = konten masih tersedia */
    contentPurgedAt: string | null;

    store: {
        name: string;
        /** Nomor penerima OTP (nomor store) */
        phoneNumber: string;
    } | null;

    sender: {
        name: string;
    } | null;

    reveal: {
        revealedAt: string;
        user: {
            id: number;
            name: string;
            email: string;
        };
    } | null;

    /** Log email notifikasi: siapa saja yang dikirimi email saat OTP diterima */
    notifications: OtpNotification[];
}

export const OTPService = {
    /**
     * Mengambil data histori OTP secara paginasi berdasarkan parameter query, pencarian, filter lanjutan, dan urutan waktu (sorting).
     */
    getPaginatedOTPs: async (userId: number, page: number, limit: number, search: string, filters: Record<string, string> = {}, sortOrder: string = "desc"): Promise<PaginatedResponse<Otp>> => {
        const url = new URL(`${API_BASE_URL}/api/user/${userId}/otps/paginated`);
        url.searchParams.append('page', page.toString());
        url.searchParams.append('limit', limit.toString());
        url.searchParams.append('sort', sortOrder);

        // Menambahkan parameter query pencarian jika tersedia
        if (search) url.searchParams.append('search', search);

        // Menambahkan parameter filter lanjutan ke query string
        Object.entries(filters).forEach(([key, value]) => {
            if (value) {
                url.searchParams.append(key, value);
            }
        });

        const response = await fetch(url.toString());
        if (!response.ok) throw new Error("Gagal mengambil OTP log");
        return response.json();
    },

    /**
     * Mengambil SEMUA OTP (tanpa paginasi) yang cocok dengan pencarian, filter, dan urutan yang
     * sedang aktif, untuk diekspor ke Excel. Kode & pesan hanya terisi untuk OTP yang sudah direveal.
     */
    exportOTPs: async (userId: number, search: string, filters: Record<string, string> = {}, sortOrder: string = "desc"): Promise<OtpExportResponse> => {
        const url = new URL(`${API_BASE_URL}/api/user/${userId}/otps/export`);
        url.searchParams.append('sort', sortOrder);
        if (search) url.searchParams.append('search', search);
        Object.entries(filters).forEach(([key, value]) => {
            if (value) {
                url.searchParams.append(key, value);
            }
        });

        const response = await fetch(url.toString());
        if (!response.ok) throw new Error("Gagal mengambil data ekspor OTP");
        return response.json();
    },

    /**
   * Mengubah reveal status OTP berdasarkan ID.
   */
    revealOTP: async (otpId: number): Promise<RevealOTPResponse> => {
        const storedUser = localStorage.getItem("currentUser");

        if (!storedUser) {
            throw new Error("Gagal mengubah status revealed OTP");
        }

        const parsedUser = JSON.parse(storedUser)

        const userId = parsedUser.id

        const response = await fetch(`${API_BASE_URL}/api/otp/${otpId}/reveal`, {
            method: "PATCH",
            headers: {
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ userId }),
        });

        if (!response.ok) {
            // Teruskan pesan dari server (misalnya konten OTP sudah kedaluwarsa) beserta status HTTP-nya
            const body = await response.json().catch(() => null);
            throw new ApiError(body?.message || "Gagal mengubah status revealed OTP", response.status);
        }

        return response.json()
    },

    /**
     * Mengambil seluruh histori OTP yang tersimpan di database
     * secara paginasi.
     * Data sensitif seperti code dan message
     * tidak dikembalikan.
     */
    getOTPHistories: async (
        page: number,
        limit: number,
        search: string = "",
        sortBy: string = "receivedDate", 
        sortOrder: string = "desc",
        filters: Record<string, string> = {}
    ): Promise<PaginatedResponse<OTPHistory>> => {

        const url = new URL(`${API_BASE_URL}/api/otp/get-otp-histories`);

        url.searchParams.append("page", page.toString());
        url.searchParams.append("limit", limit.toString());
        url.searchParams.append("sortBy", sortBy);      
        url.searchParams.append("sortOrder", sortOrder);

        if (search) {
            url.searchParams.append("search", search);
        }

        Object.entries(filters).forEach(([key, value]) => {
            if (value) {
                url.searchParams.append(key, value);
            }
        });

        const response = await fetch(url.toString());

        if (!response.ok) {
            throw new Error("Gagal mengambil histori OTP");
        }

        return response.json();
    },

    /**
     * Mengambil SELURUH histori OTP yang cocok dengan pencarian, filter, dan urutan saat ini
     * (tanpa paginasi) untuk diekspor ke Excel oleh admin. Data tidak memuat kode & pesan OTP.
     */
    exportOTPHistories: async (
        search: string = "",
        sortBy: string = "receivedDate",
        sortOrder: string = "desc",
        filters: Record<string, string> = {}
    ): Promise<OtpHistoryExportResponse> => {
        const url = new URL(`${API_BASE_URL}/api/otp/otp-histories/export`);
        url.searchParams.append("sortBy", sortBy);
        url.searchParams.append("sortOrder", sortOrder);
        if (search) url.searchParams.append("search", search);
        Object.entries(filters).forEach(([key, value]) => {
            if (value) {
                url.searchParams.append(key, value);
            }
        });

        const response = await fetch(url.toString());
        if (!response.ok) throw new Error("Gagal mengambil data ekspor histori OTP");
        return response.json();
    },
};