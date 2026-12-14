/** Representasi User */
export type User = {
  id: number;
  name: string;
  email: string;
  phoneNumber?: string;
  isAdmin: boolean;
  isActive: boolean;
};

/** Representasi Store */
export type Store = {
  id: number;
  name: string;
  phoneNumber: string;
};

/** Representasi Sender OTP */
export type Sender = {
  id: number;
  name: string;
  phoneNumber: string;
  otps?: Otp[];
};

/** Status pengiriman email notifikasi OTP */
export type OtpNotificationStatus = "SENT" | "FAILED";

/** Log email notifikasi OTP: satu baris per penerima */
export type OtpNotification = {
  id: number;
  recipientName: string;
  recipientEmail: string;
  status: OtpNotificationStatus;
  errorMessage: string | null;
  sentAt: string;
};

/** Siapa dan kapan sebuah OTP ditampilkan (reveal) */
export type OtpRevealInfo = {
  revealedAt: string;
  user: { name: string; email?: string };
};

/** Representasi pesan OTP pada dashboard user */
export type Otp = {
  id: number;
  receivedDate: string;
  receivedVia: string;
  type: string;
  isRevealed: boolean;
  /** Waktu konten (kode & pesan) dihapus oleh job retensi; null = konten masih tersedia */
  contentPurgedAt: string | null;
  storeId: number;
  senderId: number;
  storeName: string;
  /** Nomor penerima OTP (nomor store) */
  storePhoneNumber: string | null;
  senderName: string;
  /** Kode/tautan OTP, hanya terisi jika sudah direveal dan kontennya belum dihapus */
  code: string | null;
  /** Pesan asli, hanya terisi jika sudah direveal dan kontennya belum dihapus */
  message: string | null;
  /** Apakah OTP memiliki pesan asli (tetap diketahui walau belum direveal) */
  hasMessage: boolean;
  reveal: OtpRevealInfo | null;
  notifications: OtpNotification[];
};

/** Representasi UserResponsibility */
export type UserResponsibility = {
  id: number;
  userId: number;
  storeId: number;
  store: Store; 
};

export type Device = { 
  id: string; 
};