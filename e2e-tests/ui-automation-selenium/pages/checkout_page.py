"""
checkout_page.py — Page Object Model untuk halaman Checkout (checkout.html).
"""
from selenium.webdriver.common.by import By
from .base_page import BasePage


class CheckoutPage(BasePage):
    PAGE_PATH               = "checkout.html"
    ID_NAMA                 = "input-nama-lengkap"
    ID_TELEPON              = "input-nomor-telepon"
    ID_EMAIL                = "input-email"
    ID_ALAMAT               = "input-alamat-pengiriman"
    ID_RADIO_BANK           = "radio-bank"
    ID_RADIO_DANA           = "radio-dana"
    ID_RADIO_QRIS           = "radio-qris"
    ID_CHECKBOX_TNC         = "checkbox-tnc"
    ID_BTN_CHECKOUT         = "btn-konfirmasi-pesanan"
    ID_ERROR_MSG            = "error-msg-checkout"
    ID_SUMMARY              = "checkout-order-summary"
    ID_TOTAL_PRICE          = "checkout-total-price"
    ID_BTN_KEMBALI          = "btn-kembali-cart"

    def open(self):
        super().open(self.PAGE_PATH)

    # ── Isi form data pembeli ─────────────────────────────────────────────────
    def enter_nama(self, nama: str):
        self.type_by_id(self.ID_NAMA, nama)

    def enter_telepon(self, telepon: str):
        self.type_by_id(self.ID_TELEPON, telepon)

    def enter_email(self, email: str):
        self.type_by_id(self.ID_EMAIL, email)

    def enter_alamat(self, alamat: str):
        self.type_by_id(self.ID_ALAMAT, alamat)

    def fill_buyer_form(self, nama: str, telepon: str, email: str,
                        alamat: str = ""):
        """Mengisi seluruh data pembeli sekaligus."""
        self.enter_nama(nama)
        self.enter_telepon(telepon)
        self.enter_email(email)
        if alamat:
            self.enter_alamat(alamat)

    # ── Metode pembayaran ─────────────────────────────────────────────────────
    def select_payment(self, method: str = "bank"):
        """Pilih metode pembayaran: 'bank', 'dana', atau 'qris'."""
        radio_map = {"bank": self.ID_RADIO_BANK, "dana": self.ID_RADIO_DANA, "qris": self.ID_RADIO_QRIS}
        el_id = radio_map.get(method, self.ID_RADIO_BANK)
        self.driver.execute_script(
            "document.getElementById(arguments[0]).click();", el_id
        )

    # ── Syarat & Ketentuan ────────────────────────────────────────────────────
    def check_tnc(self):
        """Centang checkbox syarat dan ketentuan jika belum dicentang."""
        cb = self.find(By.ID, self.ID_CHECKBOX_TNC)
        if not cb.is_selected():
            cb.click()

    # ── Submit ────────────────────────────────────────────────────────────────
    def click_checkout(self):
        self.click_by_id(self.ID_BTN_CHECKOUT)

    def submit_checkout(self, nama: str, telepon: str, email: str,
                        alamat: str = "Jl. Jenderal Sudirman No. 1, Jakarta",
                        payment: str = "bank",
                        check_tnc: bool = True):
        """Shortcut: isi semua field, pilih pembayaran, centang TnC, lalu submit."""
        self.fill_buyer_form(nama, telepon, email, alamat)
        self.select_payment(payment)
        if check_tnc:
            self.check_tnc()
        self.click_checkout()

    def click_kembali(self):
        self.click_by_id(self.ID_BTN_KEMBALI)

    # ── Pembacaan ─────────────────────────────────────────────────────────────
    def get_error_message(self) -> str:
        return self.get_text_by_id(self.ID_ERROR_MSG)

    def is_error_visible(self) -> bool:
        return self.is_visible_by_id(self.ID_ERROR_MSG)

    def get_total_price_text(self) -> str:
        return self.get_text_by_id(self.ID_TOTAL_PRICE)

    def get_current_url(self) -> str:
        return self.driver.current_url

    def is_order_successful(self) -> bool:
        """Cek apakah pengguna sudah diarahkan ke halaman payment-proof."""
        try:
            self.wait_for_url_contains("payment-proof.html", timeout=10)
            return True
        except Exception:
            return False



class CheckoutPage(BasePage):
    PAGE_PATH            = "checkout.html"
    ID_NAMA              = "input-nama"
    ID_TELEPON           = "input-telepon"
    ID_EMAIL             = "input-email-checkout"
    ID_BTN_CHECKOUT      = "btn-checkout"
    ID_ERROR_MSG         = "error-msg-checkout"
    ID_SUMMARY           = "checkout-order-summary"
    ID_TOTAL_PRICE       = "checkout-total-price"
    ID_BTN_KEMBALI       = "btn-kembali-cart"

    def open(self):
        super().open(self.PAGE_PATH)

    # ── Aksi ─────────────────────────────────────────────────────────────────
    def enter_nama(self, nama: str):
        self.type_by_id(self.ID_NAMA, nama)

    def enter_telepon(self, telepon: str):
        self.type_by_id(self.ID_TELEPON, telepon)

    def enter_email(self, email: str):
        self.type_by_id(self.ID_EMAIL, email)

    def fill_buyer_form(self, nama: str, telepon: str, email: str):
        """Mengisi seluruh data pembeli sekaligus."""
        self.enter_nama(nama)
        self.enter_telepon(telepon)
        self.enter_email(email)

    def click_checkout(self):
        self.click_by_id(self.ID_BTN_CHECKOUT)

    def submit_checkout(self, nama: str, telepon: str, email: str):
        """Shortcut: isi form + klik konfirmasi."""
        self.fill_buyer_form(nama, telepon, email)
        self.click_checkout()

    def click_kembali(self):
        self.click_by_id(self.ID_BTN_KEMBALI)

    # ── Pembacaan ─────────────────────────────────────────────────────────────
    def get_error_message(self) -> str:
        return self.get_text_by_id(self.ID_ERROR_MSG)

    def is_error_visible(self) -> bool:
        return self.is_visible_by_id(self.ID_ERROR_MSG)

    def get_total_price_text(self) -> str:
        return self.get_text_by_id(self.ID_TOTAL_PRICE)

    def is_order_successful(self) -> bool:
        """Cek apakah pengguna sudah diarahkan ke halaman sukses."""
        try:
            self.wait_for_url_contains("order-success.html", timeout=10)
            return True
        except Exception:
            return False
