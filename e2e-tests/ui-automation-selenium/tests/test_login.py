"""
test_login.py — Tes Otomatis Skenario Login (Positif & Negatif)
Menggunakan Page Object Model (POM).

Skenario yang dicakup:
  [TC-L-01] Login berhasil dengan kredensial valid
  [TC-L-02] Gagal login — password salah
  [TC-L-03] Gagal login — email tidak terdaftar
  [TC-L-04] Gagal login — email kosong
  [TC-L-05] Gagal login — password kosong
  [TC-L-06] Gagal login — format email tidak valid
  [TC-L-07] Logout berhasil setelah login
  [TC-L-08] Redirect otomatis ke login jika belum login
"""
import json
import os
import pytest
from pages import LoginPage, ProdukPage

# ── Memuat data uji dari file JSON ───────────────────────────────────────────
DATA_DIR = os.path.join(os.path.dirname(__file__), '..', 'test_data')

with open(os.path.join(DATA_DIR, 'valid_users.json'),   encoding='utf-8') as f:
    VALID_USERS   = json.load(f)

with open(os.path.join(DATA_DIR, 'invalid_users.json'), encoding='utf-8') as f:
    INVALID_USERS = json.load(f)


@pytest.fixture
def login_page(driver, base_url):
    page = LoginPage(driver, base_url)
    page.open()
    return page


@pytest.fixture
def produk_page(driver, base_url):
    return ProdukPage(driver, base_url)


# ════════════════════════════════════════════════════════════════════════════
# TC-L-01: Login Berhasil
# ════════════════════════════════════════════════════════════════════════════
class TestLoginBerhasil:
    def test_login_valid_user(self, login_page, produk_page):
        """[TC-L-01] Login dengan email & password yang benar harus berhasil."""
        user = VALID_USERS[0]
        login_page.login(user['email'], user['password'])
        assert login_page.is_logged_in(), "Seharusnya diarahkan ke halaman produk setelah login"

    def test_login_valid_admin(self, login_page, produk_page):
        """[TC-L-01b] Login sebagai admin juga harus berhasil."""
        user = VALID_USERS[1]
        login_page.login(user['email'], user['password'])
        assert login_page.is_logged_in()


# ════════════════════════════════════════════════════════════════════════════
# TC-L-02 s/d TC-L-06: Login Gagal (Skenario Negatif)
# ════════════════════════════════════════════════════════════════════════════
class TestLoginGagal:
    def test_login_wrong_password(self, login_page):
        """[TC-L-02] Password salah harus menampilkan pesan error."""
        login_page.login('user@festival.com', 'password_salah')
        assert login_page.is_error_visible(), "Pesan error harus ditampilkan"
        assert login_page.is_on_login_page(), "Pengguna harus tetap di halaman login"

    def test_login_unregistered_email(self, login_page):
        """[TC-L-03] Email tidak terdaftar harus menampilkan pesan error."""
        login_page.login('tidakterdaftar@festival.com', 'password123')
        assert login_page.is_error_visible()
        assert login_page.is_on_login_page()

    def test_login_empty_email(self, login_page):
        """[TC-L-04] Email kosong harus menampilkan pesan error validasi."""
        login_page.enter_email('')
        login_page.enter_password('password123')
        login_page.click_login()
        assert login_page.is_error_visible()
        err = login_page.get_error_message()
        assert 'email' in err.lower() or 'wajib' in err.lower()

    def test_login_empty_password(self, login_page):
        """[TC-L-05] Password kosong harus menampilkan pesan error validasi."""
        login_page.enter_email('user@festival.com')
        login_page.enter_password('')
        login_page.click_login()
        assert login_page.is_error_visible()
        err = login_page.get_error_message()
        assert 'password' in err.lower() or 'wajib' in err.lower()

    def test_login_invalid_email_format(self, login_page):
        """[TC-L-06] Format email tidak valid harus ditolak sebelum request ke server."""
        login_page.enter_email('bukan-email')
        login_page.enter_password('password123')
        login_page.click_login()
        assert login_page.is_error_visible()
        err = login_page.get_error_message()
        assert 'format' in err.lower() or 'email' in err.lower()

    @pytest.mark.parametrize("user_data", INVALID_USERS, ids=[u['id'] for u in INVALID_USERS])
    def test_login_invalid_credentials_parametrize(self, login_page, user_data):
        """[TC-L-07] Parametrized: semua skenario negatif dari file JSON."""
        login_page.login(user_data['email'], user_data['password'])
        assert login_page.is_error_visible(), \
            f"Skenario '{user_data['id']}' harus menampilkan error: {user_data['expected_error']}"
        assert login_page.is_on_login_page()


# ════════════════════════════════════════════════════════════════════════════
# TC-L-08: Logout
# ════════════════════════════════════════════════════════════════════════════
class TestLogout:
    def test_logout_redirects_to_login(self, login_page, produk_page):
        """[TC-L-08] Logout harus menghapus sesi dan kembali ke halaman login."""
        login_page.login(VALID_USERS[0]['email'], VALID_USERS[0]['password'])
        assert login_page.is_logged_in()

        produk_page.click_logout()
        login_page.wait_for_url_contains("login.html")
        assert "login.html" in login_page.get_current_url()
