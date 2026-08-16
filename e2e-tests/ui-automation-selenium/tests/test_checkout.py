"""
test_checkout.py — Tes Otomatis Skenario Checkout & Batas Pembelian
Menggunakan Page Object Model (POM).

Skenario yang dicakup:
  [TC-C-01] Checkout berhasil dengan data valid
  [TC-C-02] Gagal checkout — keranjang kosong
  [TC-C-03] Gagal checkout — nama kosong
  [TC-C-04] Gagal checkout — email tidak valid
  [TC-C-05] Gagal checkout — telepon kosong
  [TC-C-06] Batas bawah: jumlah = 1 tiket (valid)
  [TC-C-07] Batas atas:  jumlah = 10 tiket (valid)
  [TC-C-08] Melebihi batas: jumlah > 10 harus ditolak
  [TC-C-09] Jumlah = 0 harus ditolak
  [TC-C-10] Penambahan tiket ke keranjang dari halaman produk
"""
import pytest
from pages import LoginPage, ProdukPage, KeranjangPage, CheckoutPage

VALID_USER     = {"email": "user@festival.com", "password": "password123"}
PRODUCT_ID     = "prod-003"   # Tiket Reguler — stok banyak, cocok untuk batas beli
BUYER_VALID    = {
    "nama":    "Budi Santoso",
    "telepon": "081234567890",
    "email":   "budi@email.com",
    "alamat":  "Jl. Jenderal Sudirman No. 1, Jakarta Pusat",
}


# ── Fixture: login + tambah 1 tiket ke keranjang ────────────────────────────
@pytest.fixture
def logged_in_with_cart(driver, base_url):
    """Login, navigasi ke halaman produk, tambah 1 tiket ke keranjang, buka checkout."""
    login = LoginPage(driver, base_url)
    login.open()
    login.login(VALID_USER['email'], VALID_USER['password'])
    login.wait_for_url_contains("products.html")

    produk = ProdukPage(driver, base_url)
    produk.wait_for_products_loaded()
    produk.click_add_to_cart(PRODUCT_ID)

    keranjang = KeranjangPage(driver, base_url)
    keranjang.open()

    checkout = CheckoutPage(driver, base_url)
    checkout.open()

    return {"login": login, "produk": produk, "keranjang": keranjang, "checkout": checkout}


@pytest.fixture
def logged_in(driver, base_url):
    """Hanya login, tanpa keranjang."""
    login = LoginPage(driver, base_url)
    login.open()
    login.login(VALID_USER['email'], VALID_USER['password'])
    login.wait_for_url_contains("products.html")
    return login


# ════════════════════════════════════════════════════════════════════════════
# TC-C-01: Checkout Berhasil
# ════════════════════════════════════════════════════════════════════════════
class TestCheckoutBerhasil:
    def test_checkout_success_valid_data(self, logged_in_with_cart):
        """[TC-C-01] Checkout dengan semua data valid harus berhasil."""
        checkout = logged_in_with_cart['checkout']
        checkout.submit_checkout(BUYER_VALID['nama'], BUYER_VALID['telepon'], BUYER_VALID['email'],
                                    BUYER_VALID['alamat'])
        assert checkout.is_order_successful(), "Harus diarahkan ke halaman payment-proof"


# ════════════════════════════════════════════════════════════════════════════
# TC-C-02 s/d TC-C-05: Validasi Form Pembeli
# ════════════════════════════════════════════════════════════════════════════
class TestValidasiFormCheckout:
    def test_checkout_fail_empty_cart(self, logged_in, driver, base_url):
        """[TC-C-02] Checkout tanpa item di keranjang harus redirect ke cart.html."""
        checkout = CheckoutPage(driver, base_url)
        checkout.open()
        # checkout.js redirect otomatis ke cart.html jika keranjang kosong
        checkout.wait_for_url_contains('cart.html')
        assert 'cart.html' in driver.current_url

    def test_checkout_fail_empty_nama(self, logged_in_with_cart):
        """[TC-C-03] Nama pembeli kosong harus ditolak."""
        checkout = logged_in_with_cart['checkout']
        checkout.fill_buyer_form('', BUYER_VALID['telepon'], BUYER_VALID['email'])
        checkout.click_checkout()
        assert checkout.is_error_visible()
        err = checkout.get_error_message()
        assert 'nama' in err.lower()

    def test_checkout_fail_invalid_email(self, logged_in_with_cart):
        """[TC-C-04] Email tidak valid harus ditolak."""
        checkout = logged_in_with_cart['checkout']
        checkout.fill_buyer_form(BUYER_VALID['nama'], BUYER_VALID['telepon'], 'bukan-email')
        checkout.click_checkout()
        assert checkout.is_error_visible()
        err = checkout.get_error_message()
        assert 'email' in err.lower()

    def test_checkout_fail_empty_telepon(self, logged_in_with_cart):
        """[TC-C-05] Telepon kosong harus ditolak."""
        checkout = logged_in_with_cart['checkout']
        checkout.fill_buyer_form(BUYER_VALID['nama'], '', BUYER_VALID['email'])
        checkout.click_checkout()
        assert checkout.is_error_visible()


# ════════════════════════════════════════════════════════════════════════════
# TC-C-06 s/d TC-C-09: Batas Pembelian (Boundary Value Analysis)
# ════════════════════════════════════════════════════════════════════════════
class TestBatasPembelian:
    def _setup_cart_with_qty(self, driver, base_url, qty: int):
        """Helper: login, tambah tiket, atur kuantitas di keranjang."""
        login = LoginPage(driver, base_url)
        login.open()
        login.login(VALID_USER['email'], VALID_USER['password'])
        login.wait_for_url_contains("products.html")

        produk = ProdukPage(driver, base_url)
        produk.wait_for_products_loaded()
        produk.click_add_to_cart(PRODUCT_ID)

        keranjang = KeranjangPage(driver, base_url)
        keranjang.open()
        keranjang.set_qty(PRODUCT_ID, qty)
        keranjang.click_checkout()

        checkout = CheckoutPage(driver, base_url)
        return checkout

    def test_boundary_min_qty_1(self, driver, base_url):
        """[TC-C-06] Batas bawah: jumlah = 1 tiket harus berhasil checkout."""
        checkout = self._setup_cart_with_qty(driver, base_url, 1)
        checkout.submit_checkout(BUYER_VALID['nama'], BUYER_VALID['telepon'], BUYER_VALID['email'],
                                    BUYER_VALID['alamat'])
        assert checkout.is_order_successful()

    def test_boundary_max_qty_10(self, driver, base_url):
        """[TC-C-07] Batas atas: jumlah = 10 tiket harus berhasil checkout."""
        checkout = self._setup_cart_with_qty(driver, base_url, 10)
        checkout.submit_checkout(BUYER_VALID['nama'], BUYER_VALID['telepon'], BUYER_VALID['email'],
                                    BUYER_VALID['alamat'])
        assert checkout.is_order_successful()

    def test_exceed_max_qty_keranjang(self, driver, base_url):
        """[TC-C-08] Melebihi batas: set qty > 10 di keranjang harus menampilkan error."""
        login = LoginPage(driver, base_url)
        login.open()
        login.login(VALID_USER['email'], VALID_USER['password'])
        login.wait_for_url_contains("products.html")

        produk = ProdukPage(driver, base_url)
        produk.wait_for_products_loaded()
        produk.click_add_to_cart(PRODUCT_ID)

        keranjang = KeranjangPage(driver, base_url)
        keranjang.open()
        keranjang.set_qty(PRODUCT_ID, 11)  # Coba atur 11

        # Setelah mengubah input, cek apakah error ditampilkan atau nilai dikembalikan ke 10
        err_visible = keranjang.is_error_visible()
        qty_val     = keranjang.get_qty_value(PRODUCT_ID)
        assert err_visible or qty_val <= 10, \
            "Kuantitas > 10 harus ditolak atau dikoreksi ke batas maksimal"

    def test_qty_zero_keranjang(self, driver, base_url):
        """[TC-C-09] Jumlah = 0 harus menghapus item atau menampilkan error."""
        login = LoginPage(driver, base_url)
        login.open()
        login.login(VALID_USER['email'], VALID_USER['password'])
        login.wait_for_url_contains("products.html")

        produk = ProdukPage(driver, base_url)
        produk.wait_for_products_loaded()
        produk.click_add_to_cart(PRODUCT_ID)

        keranjang = KeranjangPage(driver, base_url)
        keranjang.open()
        keranjang.set_qty(PRODUCT_ID, 0)

        # Item seharusnya dihapus (keranjang kosong) atau error ditampilkan
        import time; time.sleep(0.5)  # tunggu sebentar agar UI berubah
        assert keranjang.is_cart_empty() or keranjang.is_error_visible(), \
            "Jumlah 0 harus menghapus item atau menampilkan error"


# ════════════════════════════════════════════════════════════════════════════
# TC-C-10: Alur Penambahan Tiket dari Halaman Produk
# ════════════════════════════════════════════════════════════════════════════
class TestAlurPenambahan:
    def test_add_to_cart_updates_badge(self, logged_in, driver, base_url):
        """[TC-C-10] Menambah tiket harus memperbarui angka badge keranjang."""
        produk = ProdukPage(driver, base_url)
        produk.wait_for_products_loaded()

        badge_before = produk.get_cart_badge_count()
        produk.click_add_to_cart(PRODUCT_ID)
        badge_after  = produk.get_cart_badge_count()

        assert badge_after > badge_before, "Badge keranjang harus bertambah"
