import crypto from 'node:crypto';

/**
 * Algoritma enkripsi yang digunakan untuk mengamankan data sensitif.
 */
const ALGORITHM = 'aes-256-gcm';

/**
 * Panjang nonce yang digunakan oleh AES-GCM.
 */
const NONCE_LENGTH = 12;

/**
 * Encryption key yang digunakan untuk proses enkripsi dan dekripsi.
 */
const encryptionKey = Buffer.from(
  process.env.ENCRYPTION_SECRET_KEY ?? '',
  'base64'
);

/**
 * Memastikan encryption key memiliki ukuran yang sesuai dengan AES-256.
 */
if (encryptionKey.length !== 32) {
  throw new Error(
    'ENCRYPTION_SECRET_KEY harus menghasilkan tepat 32 byte setelah di-decode.'
  );
}

/**
 * Mengenkripsi teks menggunakan AES-256-GCM.
 *
 * Setiap proses enkripsi menghasilkan nonce baru secara acak.
 * Selain ciphertext, fungsi ini juga menghasilkan authentication tag
 * yang diperlukan untuk memverifikasi integritas data ketika proses dekripsi
 */
export function encrypt(text: string) {
  const nonce = crypto.randomBytes(NONCE_LENGTH);

  const cipher = crypto.createCipheriv(
    ALGORITHM,
    encryptionKey,
    nonce
  );

  const encrypted = Buffer.concat([
    cipher.update(text, 'utf8'),
    cipher.final(),
  ]);

  const authTag = cipher.getAuthTag();

  return {
    // Ciphertext disimpan sebagai Base64 agar mudah disimpan
    encrypted: encrypted.toString('base64'),

    // Nonce diperlukan kembali ketika melakukan dekripsi.
    nonce: Buffer.from(nonce),

    // Authentication tag digunakan untuk memverifikasi
    // bahwa ciphertext tidak mengalami perubahan.
    authTag: Buffer.from(authTag),
  };
}

/**
 * Mendekripsi ciphertext yang sebelumnya dienkripsi menggunakan
 * fungsi encrypt().
 *
 * Proses dekripsi menggunakan encryption key, nonce, dan authentication
 * tag yang dihasilkan pada saat proses enkripsi.
 */
export function decrypt(
  encrypted: string,
  nonce: Uint8Array,
  authTag: Uint8Array
): string {
  const decipher = crypto.createDecipheriv(
    ALGORITHM,
    encryptionKey,
    Buffer.from(nonce)
  );

  decipher.setAuthTag(
    Buffer.from(authTag)
  );

  const decrypted = Buffer.concat([
    decipher.update(
      Buffer.from(encrypted, 'base64')
    ),
    decipher.final(),
  ]);

  // Mengembalikan plaintext dalam format UTF-8.
  return decrypted.toString('utf8');
}