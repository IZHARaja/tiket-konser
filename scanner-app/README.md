# Gatekeeper Scanner App

Aplikasi scanner QR tiket yang berjalan terpisah dari website utama. Frontend ini memindai QR melalui kamera browser, memvalidasi tiket ke backend utama, lalu memberi opsi check-in manual untuk petugas gerbang.

## Run

1. Salin `.env.example` menjadi `.env` bila ingin mengganti URL backend atau ID scanner.
2. Jalankan `npm install`.
3. Jalankan `npm run dev`.
4. Buka `https://localhost:4000` (atau `https://<IP_LAPTOP>:4000` di HP).
5. Login memakai akun petugas scanner bawaan:
   - email: `izhardulgom@gmail.com`
   - password: `scanner123`

## Akses Kamera dari HP

Browser HP (Chrome/Safari) mewajibkan protokol **HTTPS** agar izin kamera aktif. Vite telah dikonfigurasi dengan plugin SSL otomatis:
- Di browser HP, buka URL HTTPS sesuai network IP (misal: `https://192.168.43.121:4000`).
- Jika muncul peringatan sertifikat mandiri, klik **Advanced / Lanjutan** lalu **Proceed / Lanjutkan**.
- Berikan izin kamera saat diminta ("Allow / Izinkan").
- Kamera belakang HP akan langsung aktif dan otomatis melakukan scan QR code secara realtime.
- Permintaan API otomatis di-proxy oleh server Vite ke backend utama di port 3001.
- `src/components/ValidationCard.jsx`: kartu status hijau/merah/hitam dan tombol aksi.
- `src/services/scannerApi.js`: komunikasi ke backend utama pada `/api/scan-ticket`.
- `.env.example`: konfigurasi URL backend utama dan identitas scanner.
 - `src/components/ScannerLogin.jsx`: layar login petugas scanner/admin.
 - `src/components/HistoryDashboard.jsx`: dashboard ringkasan check-in per event untuk panitia.
 - `src/services/scannerAuth.js`: login, verifikasi sesi, dan penyimpanan token scanner.
 - `src/utils/scanSound.js`: bunyi sukses/gagal scan tanpa file audio eksternal.

## Kontrak API Backend

- `POST /api/scan-ticket` dengan `action: validate` untuk preview validasi tiket.
- `POST /api/scan-ticket` dengan `action: checkin` untuk mencatat tiket sebagai sudah digunakan.
 - `GET /api/scan-ticket/history` untuk dashboard riwayat check-in per event.

## Catatan Infrastruktur

- Scanner app berjalan terpisah di port `4000`.
- Backend utama tetap berjalan di port `3001` dan sekarang mengizinkan origin scanner dari `localhost`, `127.0.0.1`, dan host IPv4 LAN pada port `4000` atau `3001`.
