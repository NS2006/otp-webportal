import crypto from 'node:crypto';

/**
 * Algoritma asymmetric key yang digunakan untuk signature.
 *
 * Menggunakan ECDSA dengan kurva P-256.
 */
const KEY_TYPE = 'ec';

/**
 * Kurva elliptic curve yang digunakan.
 *
 * prime256v1 = NIST P-256
 */
const CURVE = 'prime256v1';

/**
 * Algoritma hashing yang digunakan untuk signature.
 */
const SIGNATURE_ALGORITHM = 'SHA256';

/**
 * Menghasilkan pasangan public key dan private key baru.
 *
 * Public key disimpan di database dan digunakan oleh
 * backend untuk memverifikasi signature dari device.
 *
 * Private key diberikan kepada device dan TIDAK disimpan
 * di database.
 *
 * Private key menggunakan format PKCS#8 DER yang kemudian
 * di-encode menjadi Base64 agar mudah dikirim melalui API
 * dan digunakan sebagai QR code.
 */
export function generateKeyPair() {
    const { publicKey, privateKey } =
        crypto.generateKeyPairSync(KEY_TYPE, {
            namedCurve: CURVE,

            publicKeyEncoding: {
                type: 'spki',
                format: 'der',
            },

            privateKeyEncoding: {
                type: 'pkcs8',
                format: 'der',
            },
        });

    return {
        publicKey: publicKey.toString('base64'),
        privateKey: privateKey.toString('base64'),
    };
}

/**
 * Membuat signature dari data menggunakan private key.
 *
 * Digunakan oleh device ketika ingin membuktikan bahwa
 * request benar-benar berasal dari device yang memiliki
 * private key tersebut.
 *
 * Private key yang diterima berupa Base64-encoded
 * PKCS#8 DER.
 */
export function signData(
    data: string,
    privateKey: string
): string {
    const signer = crypto.createSign(SIGNATURE_ALGORITHM);

    signer.update(data);
    signer.end();

    const privateKeyDer = Buffer.from(
        privateKey,
        'base64'
    );

    return signer.sign(
        {
            key: privateKeyDer,
            format: 'der',
            type: 'pkcs8',
        },
        'base64'
    );
}

/**
 * Memverifikasi signature menggunakan public key.
 *
 * Digunakan oleh backend untuk memverifikasi signature
 * yang dikirim oleh device.
 */
export function verifySignature(
    data: string,
    signature: string,
    publicKey: string
): boolean {
    const verifier = crypto.createVerify(
        SIGNATURE_ALGORITHM
    );

    verifier.update(data);
    verifier.end();

    return verifier.verify(
        publicKey,
        signature,
        'base64'
    );
}