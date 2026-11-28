# XAUFORGE — Platform Analisis XAUUSD Berbasis Data (Vercel-Ready)

Proyek ini adalah aplikasi full-stack **XAUFORGE** yang sudah dikonfigurasi agar dapat:
1. **Dijalankan & dimodifikasi langsung di laptop Anda** menggunakan Node.js (`npm run dev`) tanpa perlu menginstal database eksternal yang rumit.
2. **Langsung di-deploy ke Vercel** (baik lewat GitHub maupun Vercel CLI ` npx vercel`) berkat konfigurasi `vercel.json` dan Serverless Function `api/index.js`.

---

## 1. Struktur Folder Proyek

```text
xauforge/
├── api/
│   └── index.js                 # Entrypoint Serverless Function untuk Vercel (/api/*)
├── build/assets/
│   ├── app-BR9b5JM3.css         # Stylesheet sistem desain asli
│   ├── charts-CP1Kaagk.js       # Engine TradingView & Lightweight Charts asli
│   ├── admin-qris-Cdhe8gD4.js   # Decoder matriks QRIS & ekstraktor Merchant Tag 59
│   └── app-DbSmFm4n.js          # Runtime live sync asli
├── css/
│   └── app.css                  # Kustomisasi CSS tambahan (Light/Dark theme)
├── images/
│   ├── xauforge-logo.png        # Logo mode gelap
│   ├── xauforge-logo-light.png  # Logo mode terang
│   └── xauforge-icon.png        # Favicon
├── js/
│   └── app.js                   # Controller frontend (Kalender, Modul Makro, Sinyal, QRIS)
├── index.html                   # Landing Page utama (Hero, Fitur, Kalkulator Harga, FAQ)
├── login.html                   # Halaman Masuk (/login)
├── register.html                # Halaman Daftar (/register)
├── dashboard.html               # Halaman Dashboard Member & Admin (/dashboard)
├── server.js                    # Backend Node.js (Sync Forex Factory, FRED, & Candle XAUUSD)
├── vercel.json                  # Konfigurasi routing & Serverless Vercel
└── package.json                 # Script npm run dev / npm start
```

---

## 2. Cara Menjalankan & Memodifikasi di Laptop Anda

1. Pastikan **Node.js** (minimal versi 18+) sudah terpasang di laptop Anda (`node -v`).
2. Buka folder `xauforge` di **VS Code** atau terminal laptop Anda.
3. Jalankan server lokal:
   ```bash
   npm run dev
   ```
4. Buka browser di laptop Anda ke:
   - Landing Page: `http://localhost:3000`
   - Login: `http://localhost:3000/login`
   - Register: `http://localhost:3000/register`
   - Dashboard Live: `http://localhost:3000/dashboard`

### Bagian yang Sering Dimodifikasi:
- **Mengubah Harga Langganan (Default Rp150.000/bulan)**:
  - Ubah atribut `data-price="150000"` dan teks `Rp150.000` di `index.html` serta `dashboard.html` (bagian `#billing-calc`).
- **Mengubah Payload QRIS / Nama Merchant / Rekening Bank**:
  - Di `dashboard.html` (Tab **Langganan & QRIS**), ganti nilai `<input id="qris_payload" value="000201...">` dengan string payload QRIS statis milik Anda, atau unggah gambar QRIS Anda di panel Admin agar otomatis terbaca.
- **Mengubah Logika Sinyal & Parameter Strategi (`Liquidity Sweep Reversal`)**:
  - Buka `server.js` pada fungsi `runTechnicalAndSignalEngine()` untuk mengatur periode `EMA 50/200`, `RSI(14)`, `ATR(14)`, jarak `Stop Loss`, serta rasio `TP1 (1.3R)`, `TP2 (2.4R)`, dan `TP3 (3.5R)`.
- **Mengubah Tampilan / Warna / Logo**:
  - Ganti file logo di folder `images/` atau sesuaikan variabel warna `--gold`, `--bg`, `--surface`, `--bull`, `--bear` di `css/app.css`.

---

## 3. Cara Deploy ke Vercel

### Opsi A — Lewat GitHub (Direkomendasikan, Otomatis Update Setiap `git push`)
1. Buat repository baru di akun GitHub Anda (misalnya `xauforge`).
2. Di terminal laptop Anda (di dalam folder `xauforge`), jalankan:
   ```bash
   git init
   git add .
   git commit -m "Initial commit XAUFORGE"
   git branch -M main
   git remote add origin https://github.com/USERNAME_ANDA/xauforge.git
   git push -u origin main
   ```
3. Buka [vercel.com/new](https://vercel.com/new), login dengan GitHub, lalu klik **Import** pada repository `xauforge`.
4. Klik **Deploy** (tidak perlu mengubah Build Command karena `vercel.json` sudah mengatur semuanya secara otomatis).

### Opsi B — Langsung dari Laptop Tanpa GitHub (Menggunakan Vercel CLI)
1. Di terminal laptop Anda (di dalam folder `xauforge`), jalankan:
   ```bash
   npx vercel
   ```
2. Ikuti petunjuk login di terminal dan tekan Enter pada pengaturan default.
3. Untuk deploy ke domain utama production:
   ```bash
   npx vercel --prod
   ```
