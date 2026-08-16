"""
login_page.py — Page Object Model untuk halaman Login.
Semua interaksi dengan login.html dikapsulasi di sini.
"""
from .base_page import BasePage


class LoginPage(BasePage):
    # ── Locators (id HTML yang eksplisit) ────────────────────────────────────
    PAGE_PATH       = "login.html"
    ID_EMAIL        = "input-email"
    ID_PASSWORD     = "input-password"
    ID_BTN_LOGIN    = "btn-login"
    ID_ERROR_MSG    = "error-msg-login"
    ID_FORM         = "form-login"

    def open(self):
        super().open(self.PAGE_PATH)

    # ── Aksi ─────────────────────────────────────────────────────────────────
    def enter_email(self, email: str):
        self.type_by_id(self.ID_EMAIL, email)

    def enter_password(self, password: str):
        self.type_by_id(self.ID_PASSWORD, password)

    def click_login(self):
        self.click_by_id(self.ID_BTN_LOGIN)

    def login(self, email: str, password: str):
        """Shortcut: isi email + password lalu klik login."""
        self.enter_email(email)
        self.enter_password(password)
        self.click_login()

    # ── Pembacaan ─────────────────────────────────────────────────────────────
    def get_error_message(self) -> str:
        return self.get_text_by_id(self.ID_ERROR_MSG)

    def is_error_visible(self) -> bool:
        return self.is_visible_by_id(self.ID_ERROR_MSG)

    def is_on_login_page(self) -> bool:
        return "login.html" in self.get_current_url()

    def is_logged_in(self) -> bool:
        """Dianggap login jika URL bukan login.html (sudah dialihkan)."""
        try:
            self.wait_for_url_contains("products.html", timeout=6)
            return True
        except Exception:
            return False
