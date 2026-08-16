"""
produk_page.py — Page Object Model untuk halaman Daftar Tiket (products.html).
"""
from selenium.webdriver.common.by import By
from .base_page import BasePage


class ProdukPage(BasePage):
    PAGE_PATH       = "products.html"
    ID_GRID         = "product-grid"
    ID_LOADING      = "product-loading"
    ID_ERROR        = "product-error"
    ID_CART_BADGE   = "cart-count-badge"

    SEED_PRODUCT_IDS = ["prod-001", "prod-002", "prod-003", "prod-004"]

    def open(self):
        super().open(self.PAGE_PATH)

    # ── Menunggu grid selesai dimuat ─────────────────────────────────────────
    def wait_for_products_loaded(self, timeout: int = 10):
        from selenium.webdriver.support.ui import WebDriverWait
        from selenium.webdriver.support import expected_conditions as EC
        WebDriverWait(self.driver, timeout).until(
            EC.presence_of_element_located((By.CSS_SELECTOR, ".ticket-card"))
        )

    # ── Pembacaan ─────────────────────────────────────────────────────────────
    def get_product_cards(self):
        return self.find_all(By.CSS_SELECTOR, ".ticket-card")

    def get_product_count(self) -> int:
        return len(self.get_product_cards())

    def get_cart_badge_count(self) -> int:
        text = self.get_text_by_id(self.ID_CART_BADGE)
        return int(text) if text.isdigit() else 0

    def is_cart_badge_visible(self) -> bool:
        return self.is_visible_by_id(self.ID_CART_BADGE)

    # ── Aksi ─────────────────────────────────────────────────────────────────
    def click_add_to_cart(self, product_id: str):
        """Klik tombol 'Tambah ke Keranjang' untuk produk dengan ID tertentu."""
        safe_id = product_id.replace("/", "-")
        btn_id  = f"btn-tambah-keranjang-{safe_id}"
        self.click_by_id(btn_id)

    def click_cart_nav(self):
        self.click_by_id("nav-link-cart")

    def click_logout(self):
        self.click_by_id("btn-nav-logout")
