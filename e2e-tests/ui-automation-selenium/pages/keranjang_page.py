"""
keranjang_page.py — Page Object Model untuk halaman Keranjang Belanja (cart.html).
"""
from selenium.webdriver.common.by import By
from .base_page import BasePage


class KeranjangPage(BasePage):
    PAGE_PATH             = "cart.html"
    ID_CART_CONTAINER     = "cart-container"
    ID_EMPTY_MSG          = "empty-cart-msg"
    ID_TOTAL_PRICE        = "cart-total-price"
    ID_BTN_CHECKOUT       = "btn-lanjut-checkout"
    ID_BTN_LANJUT_BELANJA = "btn-lanjut-belanja"
    ID_ERROR_MSG          = "error-msg-cart"
    ID_ITEM_COUNT         = "cart-item-count"

    def open(self):
        super().open(self.PAGE_PATH)

    # ── Pembacaan ─────────────────────────────────────────────────────────────
    def is_cart_empty(self) -> bool:
        return self.is_visible_by_id(self.ID_EMPTY_MSG)

    def get_cart_rows(self):
        return self.find_all(By.CSS_SELECTOR, "#cart-table-body tr")

    def get_total_price_text(self) -> str:
        return self.get_text_by_id(self.ID_TOTAL_PRICE)

    def get_error_message(self) -> str:
        return self.get_text_by_id(self.ID_ERROR_MSG)

    def is_error_visible(self) -> bool:
        return self.is_visible_by_id(self.ID_ERROR_MSG)

    def get_qty_value(self, product_id: str) -> int:
        safe_id = product_id.replace("/", "-")
        val = self.get_value(f"input-jumlah-{safe_id}")
        return int(val) if val.isdigit() else 0

    # ── Aksi ─────────────────────────────────────────────────────────────────
    def set_qty(self, product_id: str, qty: int):
        """Mengubah kuantitas item menggunakan JavaScript untuk keandalan Selenium."""
        safe_id = product_id.replace("/", "-")
        self.set_input_value(f"input-jumlah-{safe_id}", str(qty))

    def click_increase_qty(self, product_id: str):
        safe_id = product_id.replace("/", "-")
        self.click_by_id(f"btn-tambah-qty-{safe_id}")

    def click_decrease_qty(self, product_id: str):
        safe_id = product_id.replace("/", "-")
        self.click_by_id(f"btn-kurang-{safe_id}")

    def click_remove_item(self, product_id: str):
        safe_id = product_id.replace("/", "-")
        self.click_by_id(f"btn-hapus-{safe_id}")

    def click_checkout(self):
        self.click_by_id(self.ID_BTN_CHECKOUT)

    def click_lanjut_belanja(self):
        self.click_by_id(self.ID_BTN_LANJUT_BELANJA)
