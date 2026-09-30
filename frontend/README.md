# Frontend Application - OTP Webportal

## Overview
**Frontend Application - OTP Webportal** adalah aplikasi antarmuka pengguna yang digunakan untuk mengakses dan mengelola sistem OTP Webportal.

Aplikasi ini dibangun menggunakan **React**, **Vite**, dan **TypeScript**.

Frontend menyediakan antarmuka untuk:
* Melihat OTP history secara paginated.
* Mengelola user.
* Mengelola store.
* Mengelola device.
* Mengelola user-store assignment dan responsibility.
* Mengatur system settings.
* Melakukan bulk database synchronization menggunakan file Excel.
* Berkomunikasi dengan Backend melalui API.

Frontend berfungsi sebagai client-side application. Proses pemrosesan OTP, authentication request dari Android Forwarder, penyimpanan database, dan pengiriman email ditangani oleh Backend.

---

# Teknologi yang Digunakan

* **React** — library untuk membangun user interface.
* **Vite** — development server dan build tool.
* **TypeScript** — static typing untuk source code.
* **ESLint** — pemeriksaan kualitas dan konsistensi kode.
* **CSS** — styling untuk aplikasi.
* **Docker** — digunakan untuk menjalankan Frontend dalam container.

---

# Struktur Project

```text
frontend/

├── public/                  # Static public assets
│
├── src/                     # Source code utama
│   │
│   ├── components/          # Reusable UI components
│   ├── hooks/               # Custom React hooks
│   ├── layouts/             # Struktur layout halaman
│   ├── locales/             # File bahasa dan internationalization
│   ├── pages/               # Halaman aplikasi
│   ├── services/            # API service connectors dan handlers
│   ├── types/               # TypeScript types dan interfaces
│   │
│   ├── App.tsx              # Root React component
│   ├── index.css            # Global stylesheet
│   └── main.tsx             # Application entry point
│
├── .env                     # Konfigurasi environment Frontend
├── Dockerfile               # Instruksi untuk membuat Docker image
├── docker-compose.yaml      # Konfigurasi Docker Compose Frontend
├── eslint.config.js         # Konfigurasi ESLint
├── index.html               # HTML root template
├── package.json             # Dependency dan npm scripts
└── ...
```

---

# Konfigurasi Environment

Frontend menggunakan file `.env` untuk menyimpan konfigurasi environment.

Buat file `.env` di dalam direktori `frontend/` dengan menyalin file contoh yang tersedia:

```bash
cp .env.example .env
```

Kemudian sesuaikan nilai environment variable dengan konfigurasi Backend yang digunakan.

Contoh struktur:

```text
frontend/
├── .env.example
└── .env
```

---

# Menjalankan Secara Lokal

## Prasyarat

Pastikan software berikut sudah terpasang:
* **Node.js**
* **npm**
* **Git**

Pastikan Backend OTP Webportal juga tersedia apabila Frontend membutuhkan API Backend untuk menjalankan fitur-fitur aplikasinya.

---

## 1. Install Dependency

Masuk ke direktori `frontend`:
```bash
cd frontend
```

Kemudian install seluruh dependency:
```bash
npm install
```

---

## 2. Konfigurasi Environment

Buat file `.env`:
```bash
cp .env.example .env
```

Kemudian isi konfigurasi yang diperlukan oleh Frontend.
Pastikan API URL mengarah ke Backend OTP Webportal yang sedang digunakan.

---

## 3. Jalankan Development Server
Jalankan:
```bash
npm run dev
```

Vite akan menjalankan development server dan menampilkan alamat aplikasi pada terminal.

Contoh:
```text
Local: http://localhost:5173/
```

Buka alamat tersebut melalui browser untuk mengakses OTP Webportal.

---

# Fitur Frontend

## OTP History
Frontend menyediakan halaman untuk melihat riwayat OTP yang telah diterima oleh sistem.

Fitur ini mencakup:
* Menampilkan OTP records.
* Pagination.
* Melihat informasi notification terkait.
* Melihat store yang terkait dengan OTP.
* Melakukan filtering berdasarkan data yang tersedia.

Data OTP diperoleh dari Backend melalui API.

---

## Device Management
Frontend menyediakan halaman untuk mengelola device yang digunakan oleh Android OTP Forwarder.

Fitur device management mencakup:

* Melihat device yang terdaftar.
* Membuat device baru.
* Menghasilkan key pair untuk device.
* Melihat informasi device.
* Menyediakan informasi provisioning untuk Android device.

Private key hanya diberikan pada saat proses provisioning dan tidak digunakan kembali sebagai data yang disimpan oleh Frontend.

---

## User Management
Frontend menyediakan halaman untuk mengelola user sistem.

Administrator dapat:
* Melihat user.
* Membuat user.
* Mengatur status user.
* Mengelola assignment user.

---

## Store Management
Frontend menyediakan halaman untuk mengelola store.

Fitur yang tersedia mencakup:

* Melihat store.
* Membuat store.
* Mengubah informasi store.
* Mengelola informasi nomor telepon yang terkait dengan store.
* Mengatur hubungan store dengan user.

---

## User-Store Assignment
Frontend digunakan untuk mengatur user yang bertanggung jawab terhadap store tertentu.

Hubungan tersebut digunakan oleh Backend untuk menentukan user yang akan menerima email notification ketika OTP untuk store terkait diterima.

---

## Bulk Synchronization
Frontend menyediakan fitur untuk melakukan sinkronisasi data secara bulk menggunakan file Excel.

Fitur ini dapat digunakan untuk memperbarui data dalam jumlah besar tanpa harus melakukan perubahan satu per satu melalui UI.

Alur umumnya:
```text
Excel File
    │
    ▼
Upload melalui Web Portal
    │
    ▼
Validasi Data
    │
    ▼
Kirim ke Backend
    │
    ▼
Database Synchronization
```

Format file Excel harus mengikuti format/template yang didukung oleh aplikasi.

---

## System Settings
Frontend menyediakan halaman untuk mengatur konfigurasi sistem yang tersedia bagi user yang memiliki akses.

Konfigurasi yang dapat diubah bergantung pada implementasi Backend dan permission user.

---

# Struktur Komunikasi dengan Backend
Frontend berkomunikasi dengan Backend melalui API service yang berada di:
```text
/backend/src/services/
```

Secara umum alur komunikasi adalah:
```text
┌─────────────────────┐
│   User / Browser    │
└──────────┬──────────┘
           │
           │ User Interaction
           ▼
┌─────────────────────┐
│      React UI       │
│                     │
│ Components / Pages  │
└──────────┬──────────┘
           │
           │ API Request
           ▼
┌─────────────────────┐
│    API Services     │
│    src/services/    │
└──────────┬──────────┘
           │
           │ HTTP Request
           ▼
┌─────────────────────┐
│   Backend Server    │
│  Node.js / Express  │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│   MySQL Database    │
└─────────────────────┘
```

Frontend bertanggung jawab terhadap tampilan dan interaksi user, sedangkan validasi bisnis, database operation, OTP processing, dan proses server-side lainnya ditangani oleh Backend.

---

# Docker

Frontend juga dapat dijalankan menggunakan Docker.

Konfigurasi Docker tersedia pada:

```text
Dockerfile
docker-compose.yaml
```

Untuk menjalankan Frontend menggunakan Docker Compose, gunakan:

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

---

# Development

## Development Server

```bash
npm run dev
```

## Build Production

Untuk membuat production build:

```bash
npm run build
```

Hasil build akan dibuat oleh Vite pada direktori output yang dikonfigurasi oleh project.

---

# Hubungan dengan Repository Utama
Frontend ini merupakan bagian dari **OTP Webportal & Ingest System**.

Struktur repository secara keseluruhan:
```text
otp-webportal/
│
├── backend/
│   └── Backend & Ingest Server
│
├── frontend/
│   └── OTP Webportal
│
├── DB Design/
│   └── Database Design
│
└── docker-compose.yaml
```

Frontend berkomunikasi dengan Backend melalui API:
```text
┌─────────────────────┐
│   OTP Webportal     │
│      Frontend       │
│ React / Vite / TS   │
└──────────┬──────────┘
           │
           │ HTTP / HTTPS
           │ API
           ▼
┌─────────────────────┐
│   OTP Webportal     │
│      Backend        │
│ Node / Express / TS │
└──────────┬──────────┘
           │
           ▼
┌─────────────────────┐
│        MySQL        │
└─────────────────────┘
```

Untuk dokumentasi lengkap mengenai keseluruhan sistem, termasuk Backend, database, Android OTP Forwarder, ECDSA authentication, dan alur pemrosesan OTP, lihat README pada root repository.

Aplikasi Android yang bertugas membaca dan meneruskan notification dikelola pada repository terpisah:

[WA OTP Forwarder — GitHub](https://github.com/ivanndavidd/whatapp-otp?utm_source=chatgpt.com)