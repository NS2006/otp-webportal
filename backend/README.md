# Backend Service - OTP Webportal

## Gambaran Umum
**Backend Service - OTP Webportal** adalah Backend API Server dan ingestion pipeline yang digunakan untuk menerima, memproses, dan menyimpan notification OTP dari Android OTP Forwarder.

Backend dibangun menggunakan **Node.js**, **Express**, **TypeScript**, dan **Prisma ORM**.

Backend bertanggung jawab terhadap:
* Menerima notification dari Android OTP Forwarder.
* Melakukan authentication menggunakan ECDSA digital signature.
* Memvalidasi data notification yang diterima.
* Melakukan OTP extraction.
* Menentukan store berdasarkan nomor telepon penerima.
* Menyimpan data OTP ke MySQL.
* Mengelola data user, store, dan device.
* Melakukan database synchronization menggunakan file Excel.
* Mengirim email notification kepada user yang terkait dengan store.
* Menyediakan API yang digunakan oleh Frontend Web Portal.

---

# Teknologi yang Digunakan
* **Node.js** — runtime untuk menjalankan Backend.
* **Express** — framework HTTP server dan API.
* **TypeScript** — static typing untuk source code.
* **Prisma ORM** — ORM untuk berkomunikasi dengan database.
* **MySQL** — relational database.
* **Nodemailer** — pengiriman email notification.
* **Node.js Crypto** — ECDSA signature verification dan cryptographic operations.
* **Docker** — menjalankan Backend dalam container.

---

# Struktur Project
```text id="q2g6m4"
backend/

├── prisma/                    # Database schema dan migrations
│
├── src/
│   ├── config/                # Database dan environment configuration
│   ├── controllers/           # Request handlers
│   ├── jobs/                  # Processing jobs dan business logic
│   └── index.ts               # Entry point Backend server
│
├── .env                       # Konfigurasi environment Backend
├── Dockerfile                 # Instruksi untuk membuat Docker image
├── docker-compose.yaml        # Konfigurasi Docker Compose Backend
├── package.json               # Dependency dan npm scripts
├── prisma.config.ts           # Konfigurasi Prisma
└── tsconfig.json              # Konfigurasi TypeScript compiler
```

---

# Konfigurasi Environment
Backend menggunakan file `.env` untuk menyimpan konfigurasi environment seperti database, server, dan email.

Buat file `.env` di dalam direktori `backend/` dengan menyalin file contoh:

```bash id="c8g7d2"
cp .env.example .env
```

Kemudian isi environment variable sesuai dengan konfigurasi environment yang digunakan.

---

# Menjalankan Secara Lokal

## Prasyarat
Pastikan software berikut sudah terpasang:
* **Node.js**
* **npm**
* **MySQL**
* **Git**

Docker bersifat opsional jika Backend ingin dijalankan menggunakan container.

---

## 1. Install Dependency
Masuk ke direktori Backend:
```bash id="xw5q3v"
cd backend
```

Kemudian install dependency:
```bash id="k1o7nr"
npm install
```

---

# Database & Prisma
Backend menggunakan **Prisma ORM** untuk mengelola schema dan komunikasi dengan MySQL.

## 2. Konfigurasi Database
Pastikan MySQL sudah berjalan dan database connection pada `.env` sudah benar.

Setelah itu, database dapat disiapkan menggunakan Prisma.

### Reset Database
Untuk development environment, database dapat di-reset menggunakan:
```bash id="7x6lqv"
npx prisma db push --force-reset
```

> Perintah ini akan menghapus dan membuat ulang struktur database. Jangan gunakan pada database production yang berisi data penting.

### Generate Prisma Client
Jika terdapat perubahan pada:
```text id="5rcy3a"
prisma/schema.prisma
```

jalankan:
```bash id="5v7b2n"
npx prisma generate
```

Perintah ini akan menghasilkan Prisma Client berdasarkan schema terbaru.

### Melihat Database dengan Prisma Studio
Jika diperlukan, Prisma Studio dapat digunakan untuk melihat dan mengelola data database selama development:
```bash id="m0i5cg"
npx prisma studio
```

---

# Menjalankan Backend

## 3. Jalankan Development Server
Setelah dependency dan database telah dikonfigurasi, jalankan:
```bash id="8m1j6s"
npm run dev
```

Backend akan berjalan pada host dan port yang telah dikonfigurasi melalui environment variable.

---

# Ingest Endpoint
Backend menyediakan endpoint khusus untuk menerima notification dari Android OTP Forwarder:
```text id="n0j2j6"
POST /dangerously-skip-login/ingest
```

Android Forwarder mengirimkan data notification seperti:
```json id="qf5v7s"
{
  "deviceId": "device-001",
  "phone": "628123456789",
  "title": "WhatsApp",
  "text": "Your OTP is 123456",
  "packageName": "com.whatsapp",
  "postedAt": 1759123456789,
  "signature": "MEUCIQD..."
}
```

Backend melakukan beberapa tahap validasi sebelum notification diproses:
```text id="s1ax2d"
Incoming Request
       │
       ▼
Validate Required Fields
       │
       ▼
Find Device
       │
       ▼
Get Public Key
       │
       ▼
Verify ECDSA Signature
       │
       ▼
OTP Extraction
       │
       ▼
Find Target Store
       │
       ▼
Store Data
       │
       ▼
Find Active Users
       │
       ▼
Send Email Notification
```

---

# ECDSA Authentication
Setiap Android device memiliki key pair sendiri.

```text id="e9wz8g"
Android Device
│
├── Device ID
│
└── Private Key
        │
        │ Sign
        ▼
   Notification Data
        │
        ▼
     Signature
        │
        │
        ▼
     Backend
        │
        │ Device ID
        ▼
     Database
        │
        │ Public Key
        ▼
   Verify Signature
```

Backend hanya menyimpan **public key**.

Private key tidak dikirimkan oleh Android Forwarder dan tidak diperlukan oleh Backend untuk melakukan verification.

## Canonical Data
Android dan Backend harus membuat canonical string dengan urutan field yang sama:
```text id="j8r6b3"
deviceId|phone|title|text|packageName|postedAt
```

Contoh:
```text id="h5q0b4"
device-001|628123456789|WhatsApp|Your OTP is 123456|com.whatsapp|1759123456789
```

String tersebut ditandatangani menggunakan:
```text id="n5f8b7"
SHA256withECDSA
```

Backend kemudian melakukan verification menggunakan public key yang terdaftar untuk `deviceId`.

Jika signature valid, request dapat dilanjutkan ke proses OTP.

Jika signature tidak valid, Backend mengembalikan:

```http
401 Unauthorized
```

---

# OTP Extraction
Backend melakukan extraction terhadap isi notification untuk menemukan informasi OTP.

Extraction mendukung beberapa bentuk data.

## Verification Link
Contoh:
```text id="x4w8s1"
https://shopee.co.id/verify/xxx

id.shp.ee/dlink/we42bd0
```

## OTP Berdasarkan Keyword
Contoh:
```text id="p6r4c2"
OTP: 123456

Kode verifikasi Anda adalah 123456

Verification code: 123456

PIN 123456
```

---

# Store Identification
Setelah OTP berhasil diekstrak, Backend menentukan store yang terkait dengan notification.

Identifikasi dilakukan berdasarkan **nomor telepon penerima**.

Secara umum alurnya:

```text id="z6c1mx"
Notification
     │
     ▼
Phone Number
     │
     ▼
Find Store
     │
     ▼
Store Found
     │
     ▼
Find Active Users
     │
     ▼
Send Notification
```

Jika store telah ditemukan, Backend mengambil user aktif yang memiliki assignment terhadap store tersebut.

---

# Database Storage
Backend menggunakan **Prisma ORM** untuk menyimpan dan mengambil data dari MySQL.

Data yang dikelola Backend mencakup:

* OTP header (`otps`): waktu diterima, saluran, tipe, status reveal, store, sender, dan `contentPurgedAt`.
* OTP content (`otp_contents`, relasi 1:1): kode & pesan terenkripsi AES-256-GCM.
* Catatan reveal OTP (`otp_reveals`).
* Log email notifikasi (`otp_notifications`).
* Device.
* Device public key.
* User.
* Store.
* User-store assignment.
* Notification data.
* Konfigurasi sistem.
* Data lain yang diperlukan oleh aplikasi.

Database schema tersedia pada:
```text id="1o6f5n"
prisma/schema.prisma
```

Migrasi manual untuk database yang sudah berisi data tersedia pada:
```text id="x8q0vc"
prisma/manual-migrations/
```

> Untuk database lama, jalankan `prisma/manual-migrations/2026-12-14_split-otp-content.sql` (setelah backup) sebelum deploy kode baru. Jangan gunakan `prisma db push` untuk upgrade ini karena kolom kode/pesan OTP akan terhapus sebelum datanya dipindahkan ke `otp_contents`.

---

# Email Notification
Setelah OTP berhasil diproses dan store berhasil diidentifikasi, Backend mencari user aktif yang memiliki assignment terhadap store tersebut.

Backend kemudian mengirimkan email notification menggunakan **Nodemailer**.

Alur:
```text id="2g6v9p"
OTP Received
     │
     ▼
OTP Extraction
     │
     ▼
Find Store
     │
     ▼
Find Active Users
     │
     ▼
Generate Email
     │
     ▼
Nodemailer
     │
     ▼
User Email Inbox
```

Email dikirim **satu per penerima** (maksimal 3 sekaligus), sehingga kegagalan satu alamat tidak menggagalkan penerima lain. Setiap hasil pengiriman dicatat di tabel `otp_notifications`:

| Kolom | Keterangan |
|---|---|
| `recipientName`, `recipientEmail` | Disalin saat pengiriman, tetap terbaca walau user diubah atau dihapus (`userId` menjadi `NULL`). |
| `status` | `SENT` atau `FAILED`. |
| `errorMessage` | Alasan gagal dari SMTP (maksimal 255 karakter). |
| `smtpMessageId` | Message-ID dari SMTP server untuk penelusuran di log mail server. |
| `sentAt` | Waktu pengiriman (waktu coba ulang jika email dicoba ulang). |

Subjek dan isi email tidak disimpan karena memuat kode OTP. Jika tidak ada user aktif yang di-assign ke store, tidak ada email dan tidak ada baris log.

### Coba ulang otomatis
Email yang gagal **sementara** dicoba ulang **satu kali**, 30 detik setelah gagal. Jika gagal lagi, selesai (status tetap `FAILED`). Tidak ada data tambahan yang disimpan: hasil coba ulang hanya memperbarui baris log yang sama (status, alasan gagal, Message-ID, dan `sentAt`).

| Jenis kegagalan | Contoh | Dicoba ulang? |
|---|---|---|
| Balasan SMTP `4xx` (sementara) | `421` koneksi diputus / server sibuk, `450`/`451`/`452` mailbox sementara tidak tersedia | Ya |
| Server email tidak dapat dihubungi | `ECONNREFUSED`, `ETIMEDOUT`, `ENOTFOUND` (kode Nodemailer `ESOCKET`, `ETIMEDOUT`, `EDNS`) | Ya |
| Balasan SMTP `5xx` (permanen) | `550` alamat tidak dikenal, `553` alamat tidak valid, `554` pesan ditolak | Tidak |
| Login SMTP ditolak | `535` (cek `MAIL_USERNAME`/`MAIL_PASSWORD`) | Tidak, agar akun SMTP tidak terkunci |

Coba ulang berjalan di latar belakang dengan timer di memori (`src/jobs/OtpNotifier.ts`), sehingga request ingest dari perangkat tidak ikut menunggu. Jika backend dimatikan sebelum coba ulang berjalan, coba ulang tidak dilakukan. Coba ulang dibatalkan jika baru berjalan lebih dari **2 menit** setelah gagal, karena OTP kemungkinan sudah kedaluwarsa. Jeda dan batas waktu ini diatur oleh `EMAIL_RETRY_DELAY_MS` dan `EMAIL_RETRY_WINDOW_MS`.

`SENT` berarti email diterima SMTP server perusahaan. Penolakan setelah itu (bounce, diblokir kebijakan admin, spam) dikirim sebagai email bounce ke mailbox pengirim dan tidak tercatat di aplikasi.

Konfigurasi SMTP/email disimpan melalui environment variable Backend.

---

# Retensi Data OTP
Dua job harian di `src/jobs/OtpCleanup.ts`, dijadwalkan dalam **WIB** (`Asia/Jakarta`) apa pun zona waktu server:

| Job | Jadwal | Proses |
|---|---|---|
| Purge konten | `0 0 * * *` | Menghapus `otp_contents` milik OTP yang lebih lama dari `otpContentRetentionDays` dan mengisi `otps.contentPurgedAt`. Header, reveal, dan log email tetap disimpan. |
| Hapus histori | `30 0 * * *` | Menghapus `otps` yang lebih lama dari `otpHistoryRetentionMonths`; `otp_contents`, `otp_reveals`, dan `otp_notifications` ikut terhapus (cascade). |

* Pengaturan disimpan di `system_settings` dan divalidasi oleh `PUT /api/settings`: konten 1-90 hari, histori 1-24 bulan, dan histori harus lebih lama dari konten (1 bulan = 28 hari).
* Perhitungan bulan memakai tanggal terakhir bulan jika tanggalnya tidak ada (31 Maret - 1 bulan = 28/29 Februari).
* Data diproses per batch 500 OTP. Jika nilai di database tidak valid, job memakai nilai default (7 hari / 6 bulan).
* Reveal OTP yang kontennya sudah dihapus mengembalikan HTTP `410` dengan kode `OTP_CONTENT_PURGED`.

---

# Bulk Database Synchronization
Backend mendukung proses synchronization data menggunakan file Excel yang dikirim melalui Frontend.

Fitur ini digunakan untuk melakukan perubahan data dalam jumlah besar, seperti user-store assignment.

Alur secara umum:
```text id="5i9k2m"
Excel File
    │
    ▼
Frontend Upload
    │
    ▼
Backend API
    │
    ▼
Read Excel Matrix
    │
    ▼
Validate Data
    │
    ▼
Synchronize Database
    │
    ▼
MySQL
```

Format Excel harus mengikuti format yang didukung oleh implementasi Backend.

---

# API untuk Frontend
Selain menerima notification dari Android Forwarder, Backend menyediakan API yang digunakan oleh Frontend Web Portal.

Frontend menggunakan API tersebut untuk melakukan operasi seperti:
* Mengambil OTP history.
* Mengambil data device.
* Membuat device.
* Mengambil data user.
* Membuat atau memperbarui user.
* Mengambil data store.
* Membuat atau memperbarui store.
* Mengelola user-store assignment.
* Melakukan bulk synchronization.
* Mengambil dan memperbarui system settings.

Struktur API dipisahkan berdasarkan controller dan route pada:

```text id="7w1q5b"
src/controllers/
src/routes/
```

---

# Docker
Backend dapat dijalankan menggunakan Docker.

Konfigurasi Docker tersedia pada:
```text id="m6z2qc"
Dockerfile
docker-compose.yaml
```

Untuk membuat dan menjalankan container:
```bash id="n9w2bx"
docker-compose up --build
```

Untuk menjalankan container di background:
```bash id="f3q7lm"
docker-compose up --build -d
```

Untuk menghentikan container:
```bash id="t4v8pa"
docker-compose down
```

---

# Development Command

## Install Dependency

```bash id="g2q6w9"
npm install
```

## Jalankan Development Server

```bash id="r8n1kc"
npm run dev
```

## Generate Prisma Client

```bash id="v4j7sa"
npx prisma generate
```

## Reset Database
```bash id="b6m3xf"
npx prisma db push --force-reset
```

## Integration Test
Test berjalan pada database MySQL terpisah (nama harus diakhiri `_test`, seluruh datanya akan dihapus) dan tidak pernah mengirim email sungguhan.

```bash
# Sekali: buat database kosong otp_webportal_test, lalu
DATABASE_URL="mysql://root@localhost:3306/otp_webportal_test" npx prisma db push

# Jalankan test (Git Bash)
DATABASE_URL="mysql://root@localhost:3306/otp_webportal_test" MAIL_HOST=127.0.0.1 MAIL_PORT=9 npm test
```

## Prisma Studio
```bash id="q9c5ht"
npx prisma studio
```

## Build
Jika tersedia pada `package.json`:

```bash id="u3k8dn"
npm run build
```

---

# Struktur Arsitektur Backend
Secara umum, Backend menggunakan pemisahan berdasarkan tanggung jawab:

```text id="c7f2md"
Incoming Request
       │
       ▼
    Routes
       │
       ▼
 Controllers
       │
       ├───────────────┐
       │               │
       ▼               ▼
   OTP Jobs        Database
       │               │
       ▼               ▼
 OTP Processing      Prisma
       │               │
       └───────┬───────┘
               │
               ▼
        Email Notification
```

### `config/`
Berisi konfigurasi yang digunakan oleh Backend, termasuk konfigurasi database dan environment.

### `controllers/`
Berisi request handler untuk API endpoint.

Controller bertanggung jawab menerima request, melakukan validasi awal, dan meneruskan proses ke logic yang sesuai.

### `jobs/`
Berisi proses dan logic yang berkaitan dengan pemrosesan notification, OTP extraction, database processing, dan email notification.

### `prisma/`
Berisi database schema dan migration yang digunakan oleh Prisma.

---

# Hubungan dengan Komponen Sistem Lain
Backend merupakan komponen penghubung antara Android OTP Forwarder, Frontend Web Portal, dan MySQL.

```text id="r5n9bx"
                    ┌─────────────────────┐
                    │   Android Forwarder │
                    └──────────┬──────────┘
                               │
                               │ HTTPS
                               │ ECDSA
                               ▼
                    ┌─────────────────────┐
                    │      Backend        │
                    │ Node / Express / TS │
                    └──────┬───────┬──────┘
                           │       │
                    Prisma │       │ API
                           │       │
                           ▼       ▼
                    ┌──────────┐ ┌─────────────┐
                    │  MySQL   │ │   Frontend  │
                    │ Database │ │  Web Portal │
                    └──────────┘ └─────────────┘
                           │
                           ▼
                    ┌─────────────┐
                    │    Email    │
                    │ Notification│
                    └─────────────┘
```

Untuk dokumentasi lengkap mengenai keseluruhan sistem, lihat README pada root repository **OTP Webportal & Ingest System**.

Aplikasi Android yang bertugas membaca dan meneruskan notification dikelola pada repository terpisah:

[WA OTP Forwarder — GitHub](https://github.com/ivanndavidd/whatapp-otp?utm_source=chatgpt.com)
