import { API_BASE_URL } from "../App";

interface RevealOTPResponse {
    message: string;
    data: {
        id: number;
        code: string;
        message: string | null;
        isRevealed: boolean;
    };
}


interface PaginatedResponse<T> {
    data: T[];
    totalItems: number;
    totalPages: number;
    currentPage: number;
}

export interface OTPHistory {
    id: number;
    type: string;
    receivedVia: string;
    receivedDate: string;
    isRevealed: boolean;

    store: {
        name: string;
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
}

export const OTPService = {
    /**
     * Mengambil data histori OTP secara paginasi berdasarkan parameter query, pencarian, filter lanjutan, dan urutan waktu (sorting).
     */
    getPaginatedOTPs: async (userId: number, page: number, limit: number, search: string, filters: Record<string, string> = {}, sortOrder: string = "desc") => {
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
            throw new Error("Gagal mengubah status revealed OTP");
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
};