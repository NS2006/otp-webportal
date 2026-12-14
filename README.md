# OTP Webportal & Ingest System

## Overview

**OTP Webportal & Ingest System** adalah aplikasi full-stack yang digunakan untuk menerima, memproses, menyimpan, dan mengelola OTP yang diterima melalui **SMS dan WhatsApp** pada perangkat Android.

Sistem terdiri dari beberapa komponen utama:

* **Backend** — menerima notification dari Android Forwarder, melakukan authentication dan OTP extraction, menyimpan data ke database, serta mengirimkan email notification.
* **Frontend** — web portal untuk melihat OTP history, mengelola device, user, store, dan konfigurasi sistem.
* **MySQL Database** — menyimpan data OTP, device, user, store, dan relasi antar data.
* **Android Forwarder** — aplikasi Android terpisah yang membaca notification pada primary Android device dan meneruskannya ke Backend.

### Aplikasi Android

Aplikasi Android **tidak berada di repository ini**.

Repository Android Forwarder:

[WA OTP Forwarder — GitHub](https://github.com/ivanndavidd/whatapp-otp?utm_source=chatgpt.com)

Repository tersebut berisi aplikasi Android yang menggunakan `NotificationListenerService` untuk membaca notification dari WhatsApp, WhatsApp Business, dan SMS pada primary Android device.

---

# Arsitektur Sistem

```text
                    ┌──────────────────────────┐
                    │    Primary Android       │
                    │         Device           │
                    │                          │
                    │ WhatsApp / SMS           │
                    │        │                 │
                    │        ▼                 │
                    │ NotificationListener     │
                    │        │                 │
                    │        ▼                 │
                    │ WA OTP Forwarder         │
                    └─────────┬────────────────┘
                              │
                              │ HTTPS POST
                              │ deviceId
                              │ notification data
                              │ ECDSA signature
                              ▼
                   ┌──────────────────────────────┐
                   │        Backend Server        │
                   │                              │
                   │  1. Validasi request         │
                   │  2. Cari Device              │
                   │  3. Verifikasi ECDSA         │
                   │  4. Ekstraksi OTP            │
                   │  5. Cari Store tujuan        │
                   │  6. Simpan OTP               │
                   │  7. Kirim email              │
                   └──────────────┬───────────────┘
                                  │
                    ┌─────────────┴─────────────┐
                    │                           │
                    ▼                           ▼
          ┌──────────────────┐        ┌──────────────────┐
          │  MySQL Database  │        │ Assigned Users   │
          │                  │        │                  │
          │ OTP              │        │ Email            │
          │ Device           │        │ Inbox            │
          │ User             │        └──────────────────┘
          │ Store            │
          │ Relations        │
          └────────▲─────────┘
                   │
                   │
          ┌────────┴─────────┐
          │  Frontend App    │
          │   Web Portal     │
          │                  │
          │ OTP History      │
          │ Device Management│
          │ User Management  │
          │ Store Management │
          │ Settings         │
          └──────────────────┘
```

---

# Alur Sistem

Sistem secara keseluruhan bekerja melalui tahapan berikut.

## 1. Menangkap Notification
Primary Android device menerima OTP melalui WhatsApp, WhatsApp Business, atau SMS.
Aplikasi **WA OTP Forwarder** memantau notification menggunakan Android `NotificationListenerService`.

Aplikasi Android tersebut berada di repository terpisah:
[WA OTP Forwarder Repository](https://github.com/ivanndavidd/whatapp-otp?utm_source=chatgpt.com)

## 2. Authentication & Ingest
Android Forwarder mengirimkan notification ke Backend melalui endpoint:

```text
POST /dangerously-skip-login/ingest
```

Request berisi:

```text
deviceId
phone
title
text
packageName
postedAt
signature
```

Request diauthentikasi menggunakan **ECDSA P-256 digital signature**.

Android membuat signature menggunakan private key terhadap canonical string:
```text
deviceId|phone|title|text|packageName|postedAt
```

Backend kemudian mengambil public key berdasarkan `deviceId` dan melakukan verifikasi terhadap signature tersebut.
Private key **tidak pernah dikirimkan ke Backend**.

## 3. Pemrosesan OTP
Setelah request berhasil diauthentikasi, Backend memproses notification.

Isi notification dianalisis untuk mendeteksi:

* OTP code.
* Verification link.
* Format OTP lain yang didukung.
Backend kemudian menentukan store tujuan berdasarkan nomor telepon penerima.

## 4. Penyimpanan Database
Informasi OTP dan data notification yang relevan disimpan ke MySQL menggunakan Prisma ORM.

Database menyimpan informasi seperti:

* OTP records: header OTP (`otps`) dan konten terenkripsi berupa kode & pesan (`otp_contents`, relasi 1:1).
* Catatan reveal OTP (`otp_reveals`) dan log email notifikasi (`otp_notifications`).
* Device dan public key.
* Store.
* User.
* User-store assignment.
* Konfigurasi sistem terkait.

## 5. Email Notification
Backend mencari user aktif yang terhubung dengan store terkait.
Informasi OTP kemudian dikirimkan kepada user tersebut melalui email menggunakan **Nodemailer**.

Email dikirim **satu per penerima**, dan setiap pengiriman dicatat di tabel `otp_notifications` (nama & email penerima saat itu, status `SENT`/`FAILED`, waktu, dan alasan gagal). Catatan ini dapat dilihat di kartu OTP pada dashboard dan di halaman Riwayat OTP, sehingga penerima email tetap dapat ditelusuri walaupun kode OTP sudah dihapus.

Email yang gagal **sementara** (balasan SMTP `4xx` atau server email tidak dapat dihubungi) dicoba ulang otomatis **satu kali**, 30 detik setelah gagal; jika gagal lagi, selesai. Karena OTP cepat kedaluwarsa, coba ulang dibatalkan jika baru berjalan lebih dari 2 menit setelah gagal. Kegagalan permanen (`5xx`, misalnya alamat tidak dikenal atau login SMTP ditolak) tidak dicoba ulang. Rincian ada di `backend/README.md`.

## 6. Retensi Data OTP
Data OTP dihapus otomatis dalam dua tahap (diatur di halaman **Pengaturan Sistem**):

| Tahap | Waktu job | Yang dihapus | Default |
|---|---|---|---|
| Purge konten | Setiap hari 00:00 WIB | Kode & pesan OTP (`otp_contents`). OTP tetap tampil sebagai **arsip** dan tidak dapat ditampilkan lagi. | 7 hari (1-90) |
| Hapus histori | Setiap hari 00:30 WIB | Seluruh data OTP (`otps`) beserta catatan reveal dan log email (cascade). | 6 bulan (1-24) |

Retensi histori harus lebih lama dari retensi konten (1 bulan dihitung 28 hari).

> **Zona waktu:** seluruh aplikasi memakai **WIB** (Asia/Jakarta, UTC+7): waktu yang ditampilkan di portal, email notifikasi, dan file Excel; filter tanggal (satu tanggal = 00:00-23:59 WIB); hitungan bulan retensi; dan jadwal job. Database tetap menyimpan waktu sebagai UTC. Pengaturan ada di `backend/src/config/timezone.ts` dan `frontend/src/utils/dateTime.ts`.

## 7. Pengelolaan melalui Web Portal
Administrator dan user yang memiliki akses dapat menggunakan Frontend Web Portal untuk:
* Melihat OTP history.
* Mengelola device.
* Mengelola user.
* Mengelola store.
* Mengelola user-store assignment.
* Melakukan bulk user/store synchronization menggunakan Excel.
* Mengatur konfigurasi sistem.
* Memantau OTP yang masuk.

---

# Authentication
Sistem menggunakan **per-device ECDSA authentication** sebagai pengganti shared ingest token.

Setiap Android device yang terdaftar memiliki key pair sendiri:
```text
Device
│
├── Private Key
│     └── Disimpan pada Android device
│
└── Public Key
      └── Disimpan pada Backend database
```

Backend tidak membutuhkan private key milik device.

## Alur Authentication
```text
Android Device

     │
     │ Private Key
     ▼
Canonical Data
     │
     ▼
SHA256withECDSA
     │
     ▼
Signature
     │
     │ deviceId + data + signature
     ▼
Backend
     │
     │ Cari deviceId
     ▼
Database
     │
     │ Public Key
     ▼
ECDSA Verification
     │
     ├───────────────┐
     │               │
   Valid           Invalid
     │               │
     ▼               ▼
 Process          HTTP 401
 Request
```

## Canonical Data
Android application dan Backend harus menggunakan field dengan urutan yang sama:
```text
deviceId|phone|title|text|packageName|postedAt
```

Contoh:
```text
device-001|628123456789|WhatsApp|Your OTP is 123456|com.whatsapp|1759123456789
```

String tersebut ditandatangani menggunakan:
```text
SHA256withECDSA
```

Signature yang dihasilkan kemudian di-encode menggunakan Base64 dan dikirimkan ke Backend.

## Data Device
Backend menyimpan:
```text
Device ID
Public Key
```

Android application menyimpan:
```text
Device ID
Private Key
```

Private key diberikan kepada Android application pada saat device setup, umumnya melalui QR provisioning yang disediakan oleh Web Portal.

---

# Struktur Project

```text
otp-webportal/

│
├── docker-compose.yaml
│
├── backend/
│   ├── .env
│   ├── Dockerfile
│   ├── docker-compose.yaml
│   ├── package.json
│   │
│   ├── prisma/
│   │   ├── schema.prisma
│   │   └── migrations/
│   │
│   └── src/
│       ├── config/
│       ├── controllers/
│       ├── jobs/
│       ├── routes/
│       └── ...
│
└── frontend/
    ├── .env
    ├── Dockerfile
    ├── docker-compose.yaml
    ├── package.json
    │
    ├── public/
    │
    └── src/
        ├── components/
        ├── pages/
        ├── services/
        └── ...
```

---

# Teknologi yang Digunakan

## Backend

* **Node.js**
* **Express**
* **TypeScript**
* **Prisma ORM**
* **MySQL**
* **Nodemailer**
* **Node.js Crypto**
  * ECDSA
  * SHA-256

## Frontend
* **React**
* **Vite**
* **TypeScript**

## Infrastruktur
* **Docker**
* **Docker Compose**
* **MySQL**

## Android
Aplikasi Android dikelola pada repository terpisah:

[WA OTP Forwarder — GitHub Repository](https://github.com/ivanndavidd/whatapp-otp?utm_source=chatgpt.com)

---

# Persiapan

## Prasyarat
Pastikan software berikut sudah terpasang:

* Node.js v18 atau lebih baru.
* npm.
* MySQL.
* Git.
* Docker & Docker Desktop (opsional).
* SMTP account/server yang sudah dikonfigurasi untuk pengiriman email.

---

# Menjalankan Secara Lokal

## 1. Clone Repository
Clone repository dan masuk ke direktori project:
```bash
git clone <repository-url>

cd otp-webportal
```

---

# Konfigurasi Backend

## 2. Konfigurasi Environment Backend
Masuk ke direktori Backend:
```bash
cd backend
```

Buat file:
```text
.env
```
Isi environment variable sesuai dengan konfigurasi project.

Environment variable Backend mencakup konfigurasi seperti:
* Database connection.
* Server configuration.
* Email/SMTP configuration.
* Konfigurasi Backend lainnya.

**Jangan commit file `.env` yang berisi credential atau secret ke GitHub.**

---

## 3. Install Dependency Backend
```bash
npm install
```

---

## 4. Konfigurasi Database
Pastikan MySQL sudah berjalan.

Kemudian jalankan Prisma migration:
```bash
npx prisma migrate dev
```

Jika Prisma Client perlu dibuat ulang:
```bash
npx prisma generate
```

### Upgrade database yang sudah berisi data
Perubahan struktur OTP (pemisahan `otp_contents`, tabel `otp_notifications`, dan retensi konten/histori) **wajib** dijalankan dengan script migrasi manual, **bukan** `prisma db push`, karena `db push` akan menghapus kolom kode/pesan OTP sebelum datanya dipindahkan.

```bash
# 1. Backup database terlebih dahulu
mysqldump -u <user> -p <database> > backup-before-otp-split.sql

# 2. Jalankan migrasi (sekali saja, sebelum deploy kode baru)
mysql -u <user> -p <database> < prisma/manual-migrations/2026-12-14_split-otp-content.sql

# 3. Generate ulang Prisma Client
npx prisma generate
```

Script ini menyalin konten setiap OTP, mengecek tidak ada yang tertinggal, lalu baru menghapus kolom lama. Script menolak berjalan jika database sudah dimigrasi.

---

## 5. Jalankan Backend
```bash
npm run dev
```

Backend akan tersedia pada alamat server lokal yang telah dikonfigurasi.

---

# Konfigurasi Frontend

Buka terminal baru dan masuk ke direktori Frontend:
```bash
cd frontend
```

## 1. Konfigurasi Environment Frontend

Buat atau konfigurasi:
```text
.env
```

Atur Backend API URL dan konfigurasi Frontend lainnya sesuai dengan kebutuhan aplikasi.
Jangan commit environment file yang berisi konfigurasi sensitif.

## 2. Install Dependency
```bash
npm install
```

## 3. Jalankan Frontend
```bash
npm run dev
```

Vite akan menampilkan URL Frontend lokal pada terminal.

---

# Deployment dengan Docker
Docker dapat digunakan untuk menjalankan sistem menggunakan konfigurasi Docker Compose yang tersedia.

Dari root project:
```bash
docker-compose up --build
```

Untuk menjalankan container di background:
```bash
docker-compose up --build -d
```

Untuk menghentikan container:
```bash
docker-compose down
```

File `docker-compose.yaml` pada root project digunakan untuk menjalankan dan mengatur service yang dibutuhkan oleh project.

---

# Konfigurasi Android Forwarder

Aplikasi Android dikelola pada repository terpisah dari repository ini.

Repository:
[WA OTP Forwarder](https://github.com/ivanndavidd/whatapp-otp?utm_source=chatgpt.com)

Android application perlu dikonfigurasi menggunakan:
```text
Server URL
Phone Number
Device ID
Private Key
```

Aplikasi kemudian mengirimkan notification yang telah ditandatangani ke endpoint:
```text
/dangerously-skip-login/ingest
```

Untuk panduan lengkap mengenai:
* Build Android application.
* Instalasi APK.
* QR provisioning.
* Notification Access.
* Konfigurasi device.

Silakan lihat README pada repository Android Forwarder.

---

# Device Management

Device dapat didaftarkan melalui Web Portal.
Ketika sebuah device dibuat, Backend menghasilkan ECDSA key pair.
Backend menyimpan public key dan memberikan private key satu kali untuk kebutuhan provisioning device.

Secara konseptual:
```text
Create Device

      │
      ▼
Generate ECDSA Key Pair

      │
      ├───────────────┐
      ▼               ▼
Public Key        Private Key
      │               │
      ▼               ▼
Database          Android
```

Private key harus diberikan hanya kepada Android device yang dituju dan tidak boleh dibagikan secara sembarangan.

Jika private key hilang atau terkompromi, buat device/key pair baru melalui Web Portal. Private key lama tidak dapat diambil kembali dari Backend.

---

# Ingest Endpoint

Android Forwarder mengirimkan notification ke:

```text
POST /dangerously-skip-login/ingest
```

Contoh request:

```json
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

Backend melakukan pengecekan berikut:

```text
Request
  │
  ├── Required fields?
  │       │
  │       └── No → 400
  │
  ├── Device exists?
  │       │
  │       └── No → 401
  │
  ├── Signature valid?
  │       │
  │       └── No → 401
  │
  └── Yes
       │
       ▼
   Process OTP
       │
       ▼
   Store Data
       │
       ▼
   Send Email
```
Authentication saat ini menggunakan **per-device ECDSA digital signature**.


---

# OTP Extraction
Backend memiliki utility OTP extraction yang mendukung beberapa format.

## Verification Link

Contoh:
```text
https://shopee.co.id/verify/xxx

id.shp.ee/dlink/we42bd0
```

## OTP Berdasarkan Keyword

Contoh:
```text
OTP: 123456

Kode verifikasi Anda adalah 123456

Verification code: 123456

PIN 123456
```

Extraction mendukung OTP dengan panjang sekitar **4–8 digit**.

## OTP Tanpa Keyword
Jika tidak ditemukan keyword yang didukung, sistem juga memeriksa angka 4–8 digit sebagai fallback.

---

# Pengelolaan Store & User
Web Portal menyediakan fitur untuk mengelola hubungan antara store dan user.

Administrator dapat mengelola:
* Store.
* User.
* User-store assignment.
* Device registration.
* OTP records.
* Konfigurasi sistem terkait.

Sistem menggunakan nomor telepon penerima untuk menentukan store yang terkait dengan OTP yang masuk.

Setelah store ditemukan, Backend mencari user aktif yang terhubung dengan store tersebut dan mengirimkan OTP notification kepada user terkait.

---

# Sinkronisasi User / Store secara Bulk

Web Portal mendukung proses bulk synchronization menggunakan file Excel.

Fitur ini dapat digunakan untuk memperbarui user-store assignment tanpa harus mengubah setiap record secara manual melalui Web Portal.

Format Excel harus mengikuti template yang digunakan oleh implementasi Frontend dan Backend.

---

# Development Command

## Backend

```bash
cd backend

npm install

npm run dev
```

Prisma:

```bash
npx prisma generate

npx prisma migrate dev
```

## Frontend

```bash
cd frontend

npm install

npm run dev
```

## Docker

Dari root project:

```bash
docker-compose up --build
```

---

# Hubungan Antar-Repository

Repository ini berisi **OTP Webportal dan Backend/Ingest Server**.

Aplikasi Android yang bertugas meneruskan notification dikelola pada repository yang berbeda.

```text
┌───────────────────────────────────────────────┐
│           OTP Webportal Repository            │
│                                               │
│  ┌─────────────┐       ┌─────────────┐        │
│  │  Frontend   │       │   Backend   │        │
│  │   React     │◄─────►│ Node/Express│        │
│  └─────────────┘       └──────┬──────┘        │
│                               │               │
│                               ▼               │
│                         ┌───────────┐         │
│                         │   MySQL   │         │
│                         └───────────┘         │
└──────────────────────────────▲────────────────┘
                               │
                               │ HTTPS
                               │ ECDSA
                               │
                  ┌────────────┴───────────┐
                  │   Android Repository   │
                  │    WA OTP Forwarder    │
                  └────────────────────────┘
```

Repository Android:

[WA OTP Forwarder — GitHub](https://github.com/ivanndavidd/whatapp-otp?utm_source=chatgpt.com)

Kedua repository tersebut bekerja bersama sebagai satu sistem pemrosesan OTP:

```text
Android Forwarder
       │
       │ Notification
       │ + ECDSA Signature
       ▼
Backend Ingest
       │
       ▼
OTP Extraction
       │
       ▼
MySQL
       │
       ├──────────► Web Portal
       │
       └──────────► Email Notification
```
