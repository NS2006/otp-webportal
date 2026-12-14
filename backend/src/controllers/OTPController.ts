import type { Request, Response } from 'express';
import { prisma } from '../config/prisma.js';
import { sendOtpEmail, type SendOtpEmailFn } from '../jobs/Mailer.js';
import { decrypt, encrypt } from '../jobs/EncryptionHandler.js';
import { notifyAssignedUsers } from '../jobs/OtpNotifier.js';
import { wibDateRange } from '../config/timezone.js';

// Kolom log notifikasi email yang boleh ditampilkan di UI
const NOTIFICATION_SELECT = {
  id: true,
  recipientName: true,
  recipientEmail: true,
  status: true,
  errorMessage: true,
  sentAt: true,
} as const;

/**
 * Kondisi filter status konten OTP dari query `contentStatus`:
 * active = kode & pesan masih tersedia, archived = sudah dihapus oleh retensi, lainnya = semua.
 */
const contentStatusWhere = (contentStatus: unknown) => {
  if (contentStatus === 'active') return { contentPurgedAt: null };
  if (contentStatus === 'archived') return { contentPurgedAt: { not: null } };
  return {};
};

/** Batas jumlah OTP dalam satu file ekspor Excel (sisanya diberi tahu ke user sebagai "terpotong") */
export const EXPORT_MAX_ROWS = 10_000;

/** Relasi yang dimuat untuk OTP di dashboard user (daftar dan ekspor Excel) */
const USER_OTP_INCLUDE = {
  store: { select: { name: true, phoneNumber: true } },
  sender: { select: { name: true } },
  content: true,
  reveal: {
    select: {
      revealedAt: true,
      user: { select: { name: true, email: true } },
    },
  },
  notifications: {
    select: NOTIFICATION_SELECT,
    orderBy: { id: 'asc' },
  },
} as const;

/** Query OTP dashboard user beserta relasinya */
const findUserOtps = (args: { where: any; orderBy: any; skip?: number; take?: number }) =>
  prisma.otp.findMany({ ...args, include: USER_OTP_INCLUDE });

type UserOtpRow = Awaited<ReturnType<typeof findUserOtps>>[number];

/**
 * Memetakan OTP ke bentuk yang dikirim ke client. Kode & pesan hanya di-decrypt untuk OTP yang
 * sudah direveal dan kontennya belum dihapus; ciphertext tidak pernah dikirim ke client.
 */
const formatUserOtp = ({ content, store, sender, ...otp }: UserOtpRow) => {
  const canShowContent = otp.isRevealed && content !== null;

  return {
    ...otp,
    storeName: store?.name,
    // Nomor penerima OTP (nomor store), ditampilkan di detail OTP
    storePhoneNumber: store?.phoneNumber ?? null,
    senderName: sender?.name || "Unknown Sender",
    hasMessage: content?.message != null,
    code: canShowContent
      ? decrypt(content.code, content.codeNonce, content.codeAuthTag)
      : null,
    message: canShowContent && content.message != null && content.messageNonce != null && content.messageAuthTag != null
      ? decrypt(content.message, content.messageNonce, content.messageAuthTag)
      : null,
  };
};

/** Membaca user ID dari parameter rute; null jika formatnya tidak valid */
const parseUserIdParam = (req: Request) => {
  const idParam = req.params.userId || req.params.id;
  const userId = Number(idParam);
  return !idParam || isNaN(userId) ? null : userId;
};

/**
 * Menyusun kondisi query OTP milik store yang menjadi tanggung jawab user, berdasarkan pencarian
 * dan filter dari query string. Dipakai oleh daftar OTP dashboard dan ekspor Excel-nya, sehingga
 * isi file ekspor selalu sama dengan yang tampil. Mengembalikan null jika user tidak memiliki store.
 */
const buildUserOtpWhere = async (userId: number, query: Request['query']) => {
  const search = query.search as string || '';
  const receivedVia = query.receivedVia as string;
  const type = query.type as string;
  const startDate = query.startDate as string;
  const endDate = query.endDate as string;

  // Ambil daftar store yang menjadi tanggung jawab dari user tersebut
  const responsibilities = await prisma.userResponsibility.findMany({
    where: { userId: userId },
    select: { storeId: true }
  });

  const storeIds = responsibilities.map(r => r.storeId);

  // User tanpa penugasan toko tidak memiliki data OTP
  if (storeIds.length === 0) return null;

  // Buat kondisi dasar berdasarkan daftar store 
  const whereClause: any = {
    storeId: { in: storeIds },
  };

  // Melakukan Filter
  if (receivedVia) whereClause.receivedVia = receivedVia;

  if (type) {
    whereClause.type = type;
    whereClause.isRevealed = true;
  }

  // Filter status konten: aktif / diarsipkan / semua
  Object.assign(whereClause, contentStatusWhere(query.contentStatus));

  // Rentang tanggal diterima dalam hari kalender WIB
  const receivedRange = wibDateRange(startDate, endDate);
  if (receivedRange) whereClause.receivedDate = receivedRange;

  // Searching
  if (search) {
    // Cari ID Store yang namanya cocok
    const matchingStores = await prisma.store.findMany({
      where: { id: { in: storeIds }, name: { contains: search } },
      select: { id: true }
    });
    const searchedStoreIds = matchingStores.map(s => s.id);

    // Cari ID Sender yang namanya cocok
    const matchingSenders = await prisma.sender.findMany({
      where: { name: { contains: search } },
      select: { id: true }
    });
    const searchedSenderIds = matchingSenders.map(s => s.id);

    // Gunakan pencarian langsung ke Foreign Key untuk performa yang optimal.
    // Kode & pesan tidak ikut dicari karena tersimpan terenkripsi.
    whereClause.OR = [
      { storeId: { in: searchedStoreIds } },
      { senderId: { in: searchedSenderIds } },
    ];
  }

  return whereClause;
};

/**
 * getPaginatedOTPs 
 * 
 * Mengambil daftar histori pesan OTP secara paginasi berdasarkan user ID dengan parameter penyaringan (filtering), pencarian (searching) yang dioptimalkan,
 * serta pengurutan waktu (sorting).
 */
export const getPaginatedOTPs = async (req: Request, res: Response) => {
  try {
    const userId = parseUserIdParam(req);

    // Validasi format ID user pada parameter rute
    if (userId === null) {
      return res.status(400).json({ error: "Invalid User ID format" });
    }

    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 5;
    const sort = req.query.sort === 'asc' ? 'asc' : 'desc';

    const whereClause = await buildUserOtpWhere(userId, req.query);

    // Jika user tidak memiliki penugasan toko, kembalikan data kosong secara langsung
    if (!whereClause) {
      return res.json({ data: [], totalItems: 0, totalPages: 0, currentPage: page });
    }

    // Menjalankan query hitung total item dan pencarian data secara paralel menggunakan Prisma Transaction
    const [totalItems, otps] = await prisma.$transaction([
      prisma.otp.count({ where: whereClause }),
      findUserOtps({
        where: whereClause,
        orderBy: { receivedDate: sort },
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    return res.json({
      data: otps.map(formatUserOtp),
      totalItems,
      totalPages: Math.ceil(totalItems / limit),
      currentPage: page
    });

  } catch (error) {
    console.error("Error fetching paginated OTPs:", error);
    return res.status(500).json({ error: "Gagal mengambil data OTP" });
  }
};

/**
 * exportUserOTPs
 *
 * Mengambil SEMUA OTP dashboard user (tanpa paginasi) yang cocok dengan pencarian, filter, dan
 * urutan yang sedang aktif, untuk dibuat menjadi file Excel di client. Aturan kontennya sama dengan
 * daftar OTP: kode & pesan hanya ada untuk OTP yang sudah direveal dan kontennya belum dihapus.
 * Jumlah baris dibatasi `maxRows`; `truncated` bernilai true jika ada OTP yang tidak ikut terekspor.
 */
export const createExportUserOTPs = (maxRows: number) => async (req: Request, res: Response) => {
  try {
    const userId = parseUserIdParam(req);
    if (userId === null) {
      return res.status(400).json({ error: "Invalid User ID format" });
    }

    const sort = req.query.sort === 'asc' ? 'asc' : 'desc';
    const whereClause = await buildUserOtpWhere(userId, req.query);

    if (!whereClause) {
      return res.json({ data: [], totalItems: 0, exportedItems: 0, truncated: false });
    }

    const [totalItems, otps] = await prisma.$transaction([
      prisma.otp.count({ where: whereClause }),
      findUserOtps({
        where: whereClause,
        orderBy: { receivedDate: sort },
        take: maxRows,
      }),
    ]);

    return res.json({
      data: otps.map(formatUserOtp),
      totalItems,
      exportedItems: otps.length,
      truncated: totalItems > otps.length,
    });
  } catch (error) {
    console.error("Error exporting OTPs:", error);
    return res.status(500).json({ error: "Gagal mengekspor data OTP" });
  }
};

export const exportUserOTPs = createExportUserOTPs(EXPORT_MAX_ROWS);

/**
 * revealOTP
 *
 * Mengubah status OTP menjadi telah ditampilkan (revealed) dan mencatat
 * user yang melakukan proses reveal melalui tabel OtpReveal.
 */
export const revealOTP = async (req: Request, res: Response) => {
  try {
    // ========================================================
    // PARAMETER & USER
    // ========================================================

    const { id } = req.params;
    const otpId = Number(id)

    const { userId } = req.body;


    if (!userId) {
      return res.status(401).json({
        message: 'User tidak terautentikasi.',
      });
    }

    if (!Number.isInteger(otpId) || otpId <= 0) {
      return res.status(400).json({
        message: 'ID OTP tidak valid.',
      });
    }

    // ========================================================
    // VALIDASI OTP
    // ========================================================

    const otp = await prisma.otp.findUnique({
      where: {
        id: otpId,
      },
      include: {
        content: true,
      },
    });

    if (!otp) {
      return res.status(404).json({
        message: 'OTP tidak ditemukan.',
      });
    }

    // ========================================================
    // CEK STATUS REVEAL & KETERSEDIAAN KONTEN
    // ========================================================

    if (otp.isRevealed) {
      return res.status(400).json({
        message: 'OTP sudah pernah ditampilkan.',
      });
    }

    // Konten (kode & pesan) sudah dihapus oleh job purge konten
    const contentExpiredResponse = () => res.status(410).json({
      code: 'OTP_CONTENT_PURGED',
      message: 'Konten OTP sudah kedaluwarsa dan telah dihapus sesuai masa retensi.',
    });

    if (otp.contentPurgedAt || !otp.content) {
      return contentExpiredResponse();
    }

    const content = otp.content;

    // ========================================================
    // REVEAL OTP & CREATE REVEAL RECORD
    // ========================================================

    // Berisi catatan reveal (siapa & kapan) jika reveal berhasil, null jika gagal
    const revealRecord = await prisma.$transaction(async (tx) => {
      // Ubah status OTP menjadi revealed, hanya jika belum direveal dan kontennya
      // belum dihapus (mencegah reveal ganda dan bentrok dengan job purge konten).
      const updated = await tx.otp.updateMany({
        where: {
          id: otpId,
          isRevealed: false,
          contentPurgedAt: null,
        },
        data: {
          isRevealed: true,
        },
      });

      if (updated.count === 0) return null;

      // Catat user yang melakukan reveal.
      return tx.otpReveal.create({
        data: {
          userId: userId,
          otpId: otpId,
        },
        select: {
          revealedAt: true,
          user: { select: { name: true } },
        },
      });
    });

    if (!revealRecord) {
      // Status berubah di antara pengecekan dan update: cek ulang penyebabnya
      const latest = await prisma.otp.findUnique({
        where: { id: otpId },
        select: { contentPurgedAt: true },
      });

      if (!latest) {
        return res.status(404).json({ message: 'OTP tidak ditemukan.' });
      }
      if (latest.contentPurgedAt) {
        return contentExpiredResponse();
      }
      return res.status(400).json({ message: 'OTP sudah pernah ditampilkan.' });
    }

    // ========================================================
    // DECRYPT OTP DATA
    // ========================================================

    const decryptedCode = decrypt(
      content.code,
      content.codeNonce,
      content.codeAuthTag
    );

    const decryptedMessage = content.message && content.messageNonce && content.messageAuthTag
      ? decrypt(
        content.message,
        content.messageNonce,
        content.messageAuthTag
      )
      : null;

    // ========================================================
    // RESPONSE
    // ========================================================

    return res.status(200).json({
      message: 'OTP berhasil ditampilkan.',
      data: {
        id: otp.id,
        code: decryptedCode,
        message: decryptedMessage,
        isRevealed: true,
        // Siapa dan kapan OTP ditampilkan, agar UI bisa langsung menampilkannya
        reveal: revealRecord,
      },
    });
  } catch (error) {
    console.error('Error revealing OTP:', error);

    return res.status(500).json({
      message: 'Gagal menampilkan OTP.',
    });
  }
};

/**
 * insertNewOTP
 */
export async function insertNewOTP(req: Request, res: Response) {
  try {
    const newOtpRecord = await processOtpLogic(req.body);

    return res.status(201).json({
      success: true,
      message: 'OTP berhasil disimpan dan email notifikasi telah dikirim ke assigned users.',
      data: newOtpRecord,
    });
  } catch (error: any) {
    console.error('Error in insertNewOTP:', error);
    const statusCode = error.message.includes('tidak ditemukan') ? 404 : 400;
    return res.status(statusCode).json({ error: error.message || 'Internal server error' });
  }
}

// Interface untuk payload data OTP
interface OtpPayload {
  storePhoneNumber: string;
  senderName?: string;
  senderPhone?: string;
  receivedVia?: string;
  type?: string;
  code: string;
  message?: string;
  receivedDate?: string | Date;
}

/**
 * Core Logic untuk memproses, menyimpan OTP, dan mengirim email notifikasi.
 *
 * @param sendEmail Pengirim email (default: SMTP). Dapat diganti saat testing.
 */
export async function processOtpLogic(data: OtpPayload, sendEmail: SendOtpEmailFn = sendOtpEmail) {
  const { storePhoneNumber, senderName, senderPhone, receivedVia, type, code, message, receivedDate } = data;

  if (!storePhoneNumber || !code) {
    throw new Error('storePhoneNumber and code are required');
  }

  // Normalisasi format nomor telepon store
  let normalizedPhone = storePhoneNumber.trim();
  if (normalizedPhone.startsWith('+62')) {
    normalizedPhone = '0' + normalizedPhone.slice(3);
  } else if (normalizedPhone.startsWith('62')) {
    normalizedPhone = '0' + normalizedPhone.slice(2);
  }

  // Cari data store berdasarkan nomor telepon unik
  const store = await prisma.store.findFirst({
    where: { phoneNumber: normalizedPhone },
  });

  if (!store) {
    throw new Error(`Store dengan nomor telepon ${storePhoneNumber} tidak ditemukan di database.`);
  }

  // Menangani data Sender
  const finalSenderName = senderName || 'Unknown';
  const finalSenderPhone = senderPhone || 'Unknown';

  let sender = await prisma.sender.findFirst({
    where: { phoneNumber: finalSenderPhone },
  });

  if (!sender) {
    sender = await prisma.sender.create({
      data: {
        name: finalSenderName,
        phoneNumber: finalSenderPhone,
      },
    });
  }

  // Enrkipsi Data OTP
  const encryptedCode = encrypt(code);
  const encryptedMessage = message
    ? encrypt(message)
    : null;

  // Simpan header OTP beserta kontennya (terenkripsi) dalam satu operasi atomik
  const newOtpRecord = await prisma.otp.create({
    data: {
      storeId: store.id,
      senderId: sender.id,

      receivedVia: receivedVia || 'WA',
      type: type || 'code',

      receivedDate: receivedDate
        ? new Date(receivedDate)
        : new Date(),

      content: {
        create: {
          code: encryptedCode.encrypted,
          codeNonce: encryptedCode.nonce,
          codeAuthTag: encryptedCode.authTag,

          message: encryptedMessage?.encrypted ?? null,
          messageNonce: encryptedMessage?.nonce ?? null,
          messageAuthTag: encryptedMessage?.authTag ?? null,
        },
      },
    },

    include: {
      store: true,
      sender: true,
    },
  });

  // Kirim email ke setiap user aktif yang di-assign ke store dan catat hasilnya.
  // Kegagalan di tahap ini tidak membatalkan OTP yang sudah tersimpan.
  try {
    await notifyAssignedUsers({
      otpId: newOtpRecord.id,
      storeId: store.id,
      storePhoneNumber: store.phoneNumber,
      receivedVia: newOtpRecord.receivedVia,
      type: newOtpRecord.type,
      receivedDate: newOtpRecord.receivedDate,
      senderName: newOtpRecord.sender.name,
      senderPhone: newOtpRecord.sender.phoneNumber,
      code,
      message: message || null,
    }, sendEmail);
  } catch (err: any) {
    console.error(`Gagal memproses email notifikasi OTP #${newOtpRecord.id}:`, err.message);
  }

  return newOtpRecord;
}

/**
 * Kolom OTP History. Sengaja TIDAK memuat konten (kode & pesan): admin hanya menelusuri riwayat
 * penerimaan, reveal, dan pengiriman email, tidak dapat melihat kode OTP.
 */
const OTP_HISTORY_SELECT = {
    id: true,
    type: true,
    receivedVia: true,
    receivedDate: true,
    isRevealed: true,
    contentPurgedAt: true,
    store: { select: { name: true, phoneNumber: true } },
    sender: { select: { name: true } },
    notifications: {
        select: NOTIFICATION_SELECT,
        orderBy: { id: 'asc' },
    },
    reveal: {
        select: {
            revealedAt: true,
            user: {
                select: { id: true, name: true, email: true },
            },
        },
    },
} as const;

/**
 * Kondisi pencarian & filter OTP History dari query (dipakai daftar dan ekspor Excel):
 * search (nama store / pengirim / nama atau email user yang mereveal), receivedVia, contentStatus,
 * rentang tanggal diterima, dan rentang tanggal reveal (hari kalender WIB).
 */
const buildOtpHistoryWhere = async (query: Request['query']) => {
    const search = (query.search as string) || "";
    const receivedVia = query.receivedVia as string;
    const receivedStartDate = query.receivedStartDate as string;
    const receivedEndDate = query.receivedEndDate as string;
    const revealStartDate = query.revealStartDate as string;
    const revealEndDate = query.revealEndDate as string;

    const whereClause: any = {};

    // Query terpisah ke tabel relasi
    if (search) {
        // Cari ID Store yang cocok
        const matchingStores = await prisma.store.findMany({
            where: { name: { contains: search } },
            select: { id: true }
        });
        const storeIds = matchingStores.map(s => s.id);

        // Cari ID Sender yang cocok
        const matchingSenders = await prisma.sender.findMany({
            where: { name: { contains: search } },
            select: { id: true }
        });
        const senderIds = matchingSenders.map(s => s.id);

        // Cari User yang cocok untuk tabel Reveal
        const matchingUsers = await prisma.user.findMany({
            where: {
                OR: [
                    { name: { contains: search } },
                    { email: { contains: search } }
                ]
            },
            select: { id: true }
        });
        const userIds = matchingUsers.map(u => u.id);

        // Cari OtpId yang direveal oleh user tersebut
        let otpIdsFromReveal: number[] = [];
        if (userIds.length > 0) {
            const reveals = await prisma.otpReveal.findMany({
                where: { userId: { in: userIds } },
                select: { otpId: true }
            });
            otpIdsFromReveal = reveals.map(r => r.otpId);
        }

        // Gabungkan pencarian ke Foreign Key langsung
        whereClause.OR = [
            { storeId: { in: storeIds } },
            { senderId: { in: senderIds } },
            { id: { in: otpIdsFromReveal } } // Langsung mencari berdasarkan ID OTP hasil reveal
        ];
    }

    // Untuk Filtering
    if (receivedVia) {
        whereClause.receivedVia = receivedVia;
    }

    // Filter status konten: aktif / diarsipkan / semua
    Object.assign(whereClause, contentStatusWhere(query.contentStatus));

    // Rentang tanggal diterima & tanggal reveal dalam hari kalender WIB
    const receivedRange = wibDateRange(receivedStartDate, receivedEndDate);
    if (receivedRange) {
        whereClause.receivedDate = receivedRange;
    }

    const revealRange = wibDateRange(revealStartDate, revealEndDate);
    if (revealRange) {
        whereClause.reveal = { is: { revealedAt: revealRange } };
    }

    return whereClause;
};

/** Urutan OTP History dari query sortBy & sortOrder (dipakai daftar dan ekspor Excel) */
const otpHistoryOrderBy = (query: Request['query']): any => {
    const sortBy = (query.sortBy as string) || "receivedDate";
    const sortOrder = (query.sortOrder as string) === "asc" ? "asc" : "desc";

    if (sortBy === "store") {
        return { store: { name: sortOrder } };
    } else if (sortBy === "revealStatus") {
        return { isRevealed: sortOrder };
    } else if (sortBy === "revealedAt") {
        return { reveal: { revealedAt: sortOrder } };
    }
    return { receivedDate: sortOrder };
};

/**
 * getOTPHistories
 *
 * Mengambil seluruh histori OTP yang tersimpan di database.
 */
export const getOTPHistories = async (req: Request, res: Response) => {
    try {
        // Ambil parameter dari query
        const page = parseInt(req.query.page as string) || 1;
        const limit = parseInt(req.query.limit as string) || 10;
        const skip = (page - 1) * limit;

        // Buat kondisi pencarian, filter (Where), dan urutan
        const whereClause = await buildOtpHistoryWhere(req.query);
        const orderByClause = otpHistoryOrderBy(req.query);

        // Menggunakan $transaction untuk efisiensi koneksi DB
        const [totalItems, otpHistories] = await prisma.$transaction([
            prisma.otp.count({ where: whereClause }),
            prisma.otp.findMany({
                where: whereClause,
                skip,
                take: limit,
                orderBy: orderByClause,
                select: OTP_HISTORY_SELECT,
            })
        ]);

        const totalPages = Math.ceil(totalItems / limit);

        return res.json({
            data: otpHistories,
            totalItems,
            totalPages,
            currentPage: page
        });

    } catch (error) {
        console.error("Error fetching OTP history:", error);
        return res.status(500).json({
            error: "Gagal mengambil histori OTP",
        });
    }
};

/**
 * Ekspor Excel OTP History (sisi admin).
 *
 * Mengembalikan SELURUH histori yang cocok dengan pencarian, status konten, filter, dan urutan
 * yang sama dengan daftar OTP History (tanpa paginasi), dibatasi `maxRows` baris.
 * Tujuannya penelusuran (traceback): penerimaan, reveal, dan log email. Kode & pesan OTP tidak
 * pernah ikut, karena admin memang tidak dapat melihatnya.
 */
export const createExportOTPHistories = (maxRows: number) => async (req: Request, res: Response) => {
    try {
        const whereClause = await buildOtpHistoryWhere(req.query);

        const [totalItems, otpHistories] = await prisma.$transaction([
            prisma.otp.count({ where: whereClause }),
            prisma.otp.findMany({
                where: whereClause,
                take: maxRows,
                orderBy: otpHistoryOrderBy(req.query),
                select: OTP_HISTORY_SELECT,
            })
        ]);

        return res.json({
            data: otpHistories,
            totalItems,
            exportedItems: otpHistories.length,
            truncated: totalItems > otpHistories.length,
        });
    } catch (error) {
        console.error("Error exporting OTP history:", error);
        return res.status(500).json({ error: "Gagal mengekspor histori OTP" });
    }
};

export const exportOTPHistories = createExportOTPHistories(EXPORT_MAX_ROWS);