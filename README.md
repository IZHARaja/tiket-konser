# 🎭 Sistem Pemesanan Tiket Konser
## Festival Stand Up Comedy Tour — Full-Stack QA Project

Proyek ini merupakan sistem pemesanan tiket konser berbasis web yang dirancang sebagai objek pengujian perangkat lunak untuk mata kuliah **Advanced Software Testing & Quality Assurance**.

---

## 📁 Struktur Direktori

```
tiket-konser/
├── backend/                        # RESTful API (Node.js + Express.js)
│   ├── src/
│   │   ├── controllers/            # Logika bisnis
│   │   ├── models/                 # Store in-memory (Product, Order, User)
│   │   ├── routes/                 # Endpoint API
│   │   └── utils/                  # Validator & response helper
│   ├── tests/unit/                 # TDD Unit Tests (Jest + Supertest)
│   └── package.json
│
├── frontend/                       # Web UI (Plain HTML/CSS/JS — Tema Retro Ticket)
│   ├── public/
│   │   ├── login.html
│   │   ├── products.html
│   │   ├── cart.html
│   │   ├── checkout.html
│   │   ├── order-success.html
│   │   └── assets/
│   │       ├── css/retro-ticket.css
│   │       └── js/
│   └── package.json
│
└── e2e-tests/
    ├── ui-automation-selenium/     # Selenium + Pytest (BAB VI)
    │   ├── pages/                  # Page Object Model (POM)
    │   ├── tests/                  # Test scripts
    │   ├── test_data/              # JSON data uji
    │   ├── conftest.py
    │   └── requirements.txt
    ├── bdd-automation/             # Behave + Gherkin (BAB V)
    │   ├── features/               # .feature files
    │   ├── steps/                  # Step definitions
    │   └── requirements.txt
    └── api-automation/postman/     # Postman Collection (BAB VII)
```

---

## 🚀 Cara Menjalankan Aplikasi

### Prasyarat
- **Node.js** v18+ dan **npm** v9+
- **Python** 3.9+
- **Google Chrome** (versi terbaru)
- **Postman** (untuk pengujian API otomatis)

---

### 1. Jalankan Backend API

```bash
cd backend
npm install
npm start
```

Untuk mengirim email ke alamat asli pengguna saat checkout, isi `backend/.env` dengan SMTP Gmail nyata. File `backend/.env` sudah disiapkan memakai akun admin `105841109023@student.unismuh.ac.id`, tetapi `SMTP_PASS` tetap harus diganti dengan App Password Gmail yang valid agar email benar-benar terkirim ke inbox asli. Jika variabel SMTP tidak valid, backend akan fallback ke Ethereal untuk preview email.

Server API berjalan di: **http://localhost:3001**  
Antarmuka Web berjalan di: **http://localhost:3001**

> **Akun Demo Login:**
> - User demo: `user@festival.com` / `password123`
> - Admin: `105841109023@student.unismuh.ac.id` / `admin123`

---

### 2. Endpoint API

| Method | Endpoint                     | Deskripsi                       |
|--------|------------------------------|---------------------------------|
| GET    | `/api/health`                | Health check server             |
| POST   | `/api/auth/login`            | Login pengguna                  |
| GET    | `/api/auth/verify`           | Verifikasi token                |
| GET    | `/api/products`              | Ambil semua tiket               |
| GET    | `/api/products/:id`          | Detail tiket                    |
| POST   | `/api/products`              | Tambah tiket baru               |
| PUT    | `/api/products/:id`          | Update data tiket               |
| DELETE | `/api/products/:id`          | Hapus tiket                     |
| POST   | `/api/orders`                | Checkout (buat pesanan)         |
| GET    | `/api/orders`                | Riwayat pesanan user login / semua pesanan admin |
| GET    | `/api/orders/:id`            | Detail pesanan                  |
| PUT    | `/api/orders/:id/status`     | Ubah status pesanan             |
| POST   | `/api/orders/:id/payment-proof` | Upload bukti pembayaran      |
| GET    | `/api/orders/:id/payment-proof` | Lihat bukti pembayaran       |
| GET    | `/api/orders/:id/struk`      | Unduh struk resmi PDF           |
| GET    | `/api/orders/:id/tickets/:index` | Unduh e-ticket PDF ber-QR  |

---

### 3. State Machine Pesanan

```
DRAFT ──────→ CONFIRMED ──────→ COMPLETED
  │               │
  └──────────────→ CANCELLED
```

- **Transisi valid:** `DRAFT→CONFIRMED`, `CONFIRMED→COMPLETED`, `DRAFT/CONFIRMED→CANCELLED`
- **Terminal state:** `COMPLETED` dan `CANCELLED` tidak dapat diubah lagi (HTTP 400)
- Saat bukti pembayaran diunggah, akun user menampilkan status verifikasi sampai admin mengubah order ke `CONFIRMED`.
- Saat status `CONFIRMED`, backend otomatis membuat struk resmi dan e-ticket PDF ber-QR unik untuk setiap tiket.

---

## 🧪 Menjalankan Pengujian

### BAB IV — TDD Unit Tests (Jest)

```bash
cd backend
npm install
npm test
```

Menjalankan ~30 test case (Red-Green-Refactor) untuk validasi bisnis dan State Machine.  
Laporan coverage otomatis dibuat di folder `coverage/`.

---

### BAB VI — UI Automation (Selenium + Pytest)

```bash
# 1. Pastikan backend sudah berjalan di port 3001
cd e2e-tests/ui-automation-selenium
pip install -r requirements.txt

# 2. Jalankan semua tes
pytest tests/ -v

# 3. Dengan laporan HTML
pytest tests/ -v --html=report.html --self-contained-html

# 4. Headless (tanpa membuka browser)
pytest tests/ -v --headless

# 5. Hanya tes login
pytest tests/test_login.py -v

# 6. Hanya tes checkout
pytest tests/test_checkout.py -v
```

---

### BAB V — BDD Automation (Behave + Gherkin)

```bash
# 1. Pastikan backend sudah berjalan
cd e2e-tests/bdd-automation
pip install -r requirements.txt

# 2. Jalankan semua skenario Gherkin
behave features/

# 3. Jalankan satu feature
behave features/login.feature
behave features/checkout.feature

# 4. Dengan laporan
behave features/ --format=pretty --outfile=bdd_report.txt
```

---

### BAB VII — API Automation (Postman)

1. Buka **Postman**
2. **Import Collection:** `e2e-tests/api-automation/postman/collections/tiket_konser_api.json`
3. **Import Environment:** `e2e-tests/api-automation/postman/environments/local_environment.json`
4. Pilih environment **"Tiket Konser — Local Development"**
5. Klik **"Run Collection"** untuk menjalankan semua request secara berurutan

> ⚠️ Jalankan koleksi dari folder **01. Auth** terlebih dahulu agar token tersimpan ke environment variable.

---

## 🎨 Desain UI — Tema Retro Ticket / Vintage Pop

- **Warna:** Krem (`#F4EDD8`), Oranye Bata (`#B83A1A`), Biru Dongker (`#1A2845`), Emas Pudar (`#C9913A`)
- **Font:** Bebas Neue (judul), Courier Prime (isi), Special Elite (aksen)
- **Efek Karcis:** Tepi berlubang (perforated edge) menggunakan `radial-gradient` CSS
- **Garis Stub:** Garis putus-putus dengan takik setengah lingkaran di kiri-kanan

---

## ✅ Aturan Bisnis

| Aturan | Detail |
|--------|--------|
| Pembelian minimum | 1 tiket |
| Pembelian maksimum | 10 tiket per transaksi |
| Stok produk | Tidak boleh negatif; wajib integer |
| Harga produk | Harus > 0 |
| Checkout | Memerlukan: login, keranjang tidak kosong, stok cukup, data pembeli lengkap |
| Email | Wajib format valid `x@x.x` |
| Jumlah tiket | Wajib integer positif, tidak boleh pecahan |

---

## 💾 Persistensi Data

- Aplikasi sekarang menyimpan `users`, `products`, dan `orders` ke database SQLite lokal di `backend/data/festival-ticket.db`
- Bukti pembayaran, struk, dan file e-ticket tetap tersimpan di folder `backend/uploads/`
- Tidak ada lagi seed tiket default saat aplikasi pertama kali dijalankan; admin harus menambahkan tiket manual dari panel admin
- Riwayat pembelian user, status verifikasi, struk, dan metadata e-ticket tetap ada setelah logout atau restart server

---

## 🔑 ID HTML untuk Selenium POM

| Elemen | ID |
|--------|----|
| Input email login | `input-email` |
| Input password login | `input-password` |
| Tombol login | `btn-login` |
| Pesan error login | `error-msg-login` |
| Grid produk | `product-grid` |
| Tombol tambah keranjang | `btn-tambah-keranjang-{product_id}` |
| Input jumlah tiket | `input-jumlah-{product_id}` |
| Tombol lanjut checkout | `btn-lanjut-checkout` |
| Nama pembeli | `input-nama` |
| Telepon pembeli | `input-telepon` |
| Email checkout | `input-email-checkout` |
| Tombol konfirmasi pesanan | `btn-checkout` |
| Pesan error checkout | `error-msg-checkout` |
| Tombol logout | `btn-nav-logout` |
