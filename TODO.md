# TODO — Sistem Pemesanan Tiket Konser

## 1. Perbaikan Alur Navigasi & Bug Fixes
- [x] Tombol "Kembali ke Dashboard" di halaman Bukti Pembayaran
- [x] Guard resubmission (redirect otomatis ke dashboard jika sudah pending/confirmed)
- [x] Tombol melayang "PANEL ADMIN" / "Kembali ke Panel Admin" untuk sesi admin
- [x] Blokir checkout admin + pesan "Akun Admin tidak dapat melakukan pembelian tiket"

## 2. Perbaikan UI/UX & Responsivitas
- [x] Perbaikan tumpang tindih tombol "Unduh Struk PDF" di halaman pemesanan
- [x] Tambah `injectAdminFab` di products, cart, my-orders
- [x] Media queries responsif untuk seluruh halaman (mobile & tablet)

## 3. Fitur Pembayaran & Dashboard
- [x] Opsi QRIS kembali di halaman metode pembayaran
- [x] Indikator status pembayaran (PENDING/DIKONFIRMASI/DIBATALKAN) di dashboard
- [x] Menu Riwayat Pemesanan (my-orders.html)

## 4. Sistem PDF, QR Code, dan Email
- [x] Struk PDF otomatis saat admin klik "Konfirmasi"
- [x] Generasi N file tiket PDF sesuai jumlah qty
- [x] QR Code unik + ID Tiket alphanumeric di tiap tiket
- [x] Kirim tiket PDF ke email yang dimasukkan di form checkout

## 5. Sistem Autentikasi
- [x] Register/Login sungguhan (sudah ada)
- [x] Nama profil dashboard sesuai nama/email yang didaftarkan
- [x] Hardcode akun admin (izhardulgom@gmail.com / 12345678)
