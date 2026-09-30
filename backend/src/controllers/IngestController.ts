import type { Request, Response } from 'express';

import { handleNotification } from '../jobs/NotificationHandler.js';
import type { NotificationPayload } from '../jobs/NotificationHandler.js';

import { prisma } from '../config/prisma.js';

import { createVerify } from 'node:crypto';

/**
 * handleIngest Controller
 *
 * Endpoint untuk menerima data notifikasi OTP dari perangkat Android/Emulator.
 *
 * Setiap request harus memiliki:
 * - deviceId
 * - phone
 * - title
 * - text
 * - packageName
 * - postedAt
 * - signature
 *
 * Authentication dilakukan menggunakan digital signature ECDSA.
 */
export async function handleIngest(req: Request, res: Response) {
  // =========================================================
  // VALIDASI FIELD REQUEST
  // =========================================================

  /**
   * Ambil data dari request body.
   *
   * Data ini berasal dari NotificationListenerService
   * pada Android Forwarder.
   */
  const payload = req.body as NotificationPayload & {
    deviceId?: string;
    signature?: string;
    postedAt?: number;
  };

  /**
   * Semua field yang diperlukan untuk authentication dan
   * pemrosesan notifikasi harus tersedia.
   */
  if (
    !payload?.deviceId ||
    !payload?.phone ||
    !payload?.text ||
    !payload?.packageName ||
    !payload?.signature ||
    typeof payload?.postedAt !== 'number'
  ) {
    console.log('❌ Ingest request validation failed:', {
      deviceId: payload?.deviceId,
      phone: payload?.phone,
      packageName: payload?.packageName,
      hasText: !!payload?.text,
      hasSignature: !!payload?.signature,
      postedAt: payload?.postedAt,
    });

    return res.status(400).json({
      error:
        'deviceId, phone, text, packageName, postedAt and signature diperlukan',
    });
  }

  // =========================================================
  // MENCARI DEVICE
  // =========================================================

  /**
   * Device ID digunakan untuk mencari public key yang terdaftar
   * pada OTP Webportal.
   *
   * Database hanya menyimpan public key.
   * Private key tetap berada di Android device.
   */
  let device;

  try {
    device = await prisma.device.findUnique({
      where: {
        id: payload.deviceId,
      },
      select: {
        id: true,
        publicKey: true,
      },
    });
  } catch (err) {
    console.log('❌ Gagal mencari device:', {
      deviceId: payload.deviceId,
      error: err,
    });

    return res.status(500).json({
      error: 'Gagal mencari device',
    });
  }

  /**
   * Jika Device ID tidak ditemukan, request tidak boleh
   * diproses karena tidak ada public key yang dapat digunakan
   * untuk memverifikasi signature.
   */
  if (!device) {
    console.log('❌ Device tidak diketahui:', {
      deviceId: payload.deviceId,
    });

    return res.status(401).json({
      error: 'Device tidak diketahui',
    });
  }

  // =========================================================
  // MEMBUAT CANONICAL DATA
  // =========================================================

  /**
   * Android menandatangani data dengan format yang HARUS
   * sama persis dengan yang digunakan backend.
   *
   * Format:
   * deviceId|phone|title|text|packageName|postedAt
   */
  const canonicalData = [
    payload.deviceId,
    payload.phone,
    payload.title ?? '',
    payload.text,
    payload.packageName,
    payload.postedAt.toString(),
  ].join('|');

  // =========================================================
  // VERIFIKASI DIGITAL SIGNATURE
  // =========================================================

  /**
   * Public key dari database disimpan dalam format:
   *
   * Base64(SPKI DER)
   *
   * Buffer.from(..., 'base64') mengubahnya kembali menjadi
   * DER bytes yang dapat digunakan oleh Node.js crypto.
   */
  let publicKeyDer: Buffer;

  try {
    publicKeyDer = Buffer.from(device.publicKey, 'base64');

    if (publicKeyDer.length === 0) {
      console.log('❌ Public key kosong:', {
        deviceId: payload.deviceId,
      });

      return res.status(401).json({
        error: 'Device public key nya invalid',
      });
    }
  } catch (err) {
    console.log('❌ Gagal untuk decode device public key:', {
      deviceId: payload.deviceId,
      error: err,
    });

    return res.status(401).json({
      error: 'Device public key nya invalid',
    });
  }

  /**
   * Gunakan createVerify dengan algoritma SHA256.
   *
   * Android menggunakan:
   * SHA256withECDSA
   *
   * sehingga backend harus menggunakan algoritma hash
   * SHA-256 yang sama.
   */
  const verifier = createVerify('SHA256');

  /**
   * Data yang diverifikasi harus menggunakan UTF-8,
   * sama seperti data yang ditandatangani Android.
   */
  verifier.update(Buffer.from(canonicalData, 'utf8'));
  verifier.end();

  let isValid = false;

  try {
    /**
     * Signature dari Android dikirim dalam bentuk Base64.
     *
     * Public key menggunakan format SPKI DER.
     *
     * Node.js kemudian melakukan verifikasi ECDSA.
     */
    isValid = verifier.verify(
      {
        key: publicKeyDer,
        format: 'der',
        type: 'spki',
      },
      Buffer.from(payload.signature, 'base64')
    );
  } catch (err) {
    /**
     * Error pada parsing public key atau signature dianggap
     * sebagai signature yang tidak valid.
     */
    console.log('❌ Verifikasi signature error:', {
      deviceId: payload.deviceId,
      phone: payload.phone,
      packageName: payload.packageName,
      error: err,
    });

    return res.status(401).json({
      error: 'invalid signature',
    });
  }

  /**
   * Signature berhasil diproses tetapi tidak cocok
   * dengan canonical data dan public key device.
   */
  if (!isValid) {
    console.log('❌ Invalid signature:', {
      deviceId: payload.deviceId,
      phone: payload.phone,
      packageName: payload.packageName,
      postedAt: payload.postedAt,
    });

    return res.status(401).json({
      error: 'invalid signature',
    });
  }

  console.log('✅ Signature telah berhasil diverifikasi:', {
    deviceId: payload.deviceId,
    phone: payload.phone,
    packageName: payload.packageName,
    postedAt: payload.postedAt,
  });

  // =========================================================
  // REQUEST SUDAH TERAUTHENTIKASI
  // =========================================================

  /**
   * Pada titik ini:
   *
   * 1. Device ID terdaftar.
   * 2. Public key ditemukan.
   * 3. Signature valid.
   *
   * Artinya request berhasil membuktikan bahwa request dibuat
   * menggunakan private key yang merupakan pasangan dari
   * public key device tersebut.
   */

  /**
   * Kirim ACK terlebih dahulu agar Android tidak perlu
   * menunggu proses handleNotification selesai.
   */
  res.json({
    ok: true,
  });

  // =========================================================
  // PROSES NOTIFIKASI
  // =========================================================

  /**
   * Jalankan pemrosesan notifikasi setelah request
   * berhasil diautentikasi.
   *
   * handleNotification bertanggung jawab untuk proses
   * selanjutnya seperti ekstraksi OTP dan penyimpanan data.
   */
  try {
    await handleNotification(payload);

    console.log('✅ Notification diproses dengan sukses:', {
      deviceId: payload.deviceId,
      phone: payload.phone,
      packageName: payload.packageName,
    });
  } catch (err: any) {
    console.log('❌ Proses ingest error:', {
      deviceId: payload.deviceId,
      phone: payload.phone,
      packageName: payload.packageName,
      error: err,
      message: err?.message,
      stack: err?.stack,
    });
  }
}

// =============================================================
// OTP EXTRACTION
// =============================================================

/**
 * Tipe hasil ekstraksi pesan OTP.
 *
 * "code" -> OTP berupa kode angka.
 * "link" -> OTP berupa URL/link verifikasi.
 */
export type OtpResult =
  | {
      type: 'code';
      value: string;
    }
  | {
      type: 'link';
      value: string;
    };

/**
 * extractOtp Utility Function
 *
 * Menganalisis isi pesan SMS/WhatsApp untuk mencari:
 *
 * 1. Link verifikasi
 * 2. OTP yang memiliki keyword
 * 3. OTP angka standalone sebagai fallback
 *
 * Fungsi ini tidak berhubungan dengan authentication request.
 * Fungsi ini hanya bertanggung jawab untuk mengekstrak OTP
 * dari isi pesan yang sudah diterima oleh backend.
 */
export function extractOtp(messageBody: string): OtpResult | null {
  /**
   * Jika pesan kosong, tidak ada OTP yang dapat diekstrak.
   */
  if (!messageBody) {
    return null;
  }

  // =========================================================
  // PATTERN 1: LINK VERIFIKASI
  // =========================================================

  /**
   * Mencari URL HTTP/HTTPS atau domain yang memiliki path.
   *
   * Contoh:
   * https://shopee.co.id/verify/xxx
   * id.shp.ee/dlink/we42bd0
   */
  const linkPattern =
    /https?:\/\/[^\s]+|(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s]+/gi;

  const linkMatches = messageBody.match(linkPattern);

  /**
   * Jika terdapat link, gunakan link pertama yang ditemukan
   * sebagai hasil ekstraksi.
   */
  if (linkMatches) {
    return {
      type: 'link',
      value: linkMatches[0],
    };
  }

  // =========================================================
  // NORMALISASI OTP
  // =========================================================

  /**
   * Beberapa pesan memisahkan angka OTP menggunakan dash
   * atau spasi.
   *
   * Contoh:
   * 123-456 → 123456
   * 123 456 → 123456
   *
   * Normalisasi dilakukan agar pattern OTP berikutnya
   * dapat menemukan kode tersebut.
   */
  const normalized = messageBody.replace(
    /(\d)[-\s](\d)/g,
    '$1$2'
  );

  // =========================================================
  // PATTERN 2: KEYWORD + OTP
  // =========================================================

  /**
   * Mencari keyword yang umum digunakan untuk OTP,
   * kemudian mengambil 4-8 digit setelah keyword tersebut.
   *
   * Contoh:
   * OTP: 123456
   * Kode verifikasi Anda adalah 123456
   * Verification code: 123456
   * PIN 123456
   */
  const keywordPattern =
    /(?:otp|kode|code|verifikasi|verification|pin|password)[^\d]{0,20}(\d{4,8})/i;

  const keywordMatch = normalized.match(keywordPattern);

  if (keywordMatch && keywordMatch[1]) {
    return {
      type: 'code',
      value: keywordMatch[1],
    };
  }

  // =========================================================
  // PATTERN 3: STANDALONE OTP
  // =========================================================

  /**
   * Jika tidak ditemukan keyword OTP, gunakan fallback
   * berupa angka standalone dengan panjang 4-8 digit.
   *
   * Contoh:
   * "Kode Anda adalah 123456"
   *
   * akan menghasilkan:
   * 123456
   */
  const standalonePattern = /\b(\d{4,8})\b/;

  const standaloneMatch = normalized.match(standalonePattern);

  if (standaloneMatch && standaloneMatch[1]) {
    return {
      type: 'code',
      value: standaloneMatch[1],
    };
  }

  /**
   * Tidak ditemukan OTP atau link yang sesuai pattern.
   */
  return null;
}