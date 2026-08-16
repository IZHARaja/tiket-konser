"""
base_page.py — Kelas dasar Page Object Model.
Menyediakan abstraksi atas aksi-aksi Selenium yang paling sering digunakan
sehingga setiap POM anak cukup mendefinisikan logika bisnis halaman.
"""
from selenium.webdriver.support.ui import WebDriverWait
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.common.by import By
from selenium.common.exceptions import TimeoutException, NoSuchElementException


class BasePage:
    DEFAULT_TIMEOUT = 10  # detik

    def __init__(self, driver, base_url: str = "http://localhost:3001"):
        self.driver   = driver
        self.base_url = base_url
        self.wait     = WebDriverWait(driver, self.DEFAULT_TIMEOUT)

    # ── Navigasi ────────────────────────────────────────────────────────────
    def open(self, path: str = ""):
        self.driver.get(f"{self.base_url}/{path.lstrip('/')}")

    def get_current_url(self) -> str:
        return self.driver.current_url

    def get_title(self) -> str:
        return self.driver.title

    # ── Pencarian elemen ─────────────────────────────────────────────────────
    def find(self, by: By, value: str):
        return self.wait.until(EC.presence_of_element_located((by, value)))

    def find_by_id(self, element_id: str):
        return self.find(By.ID, element_id)

    def find_all(self, by: By, value: str):
        return self.driver.find_elements(by, value)

    # ── Interaksi ────────────────────────────────────────────────────────────
    def click(self, by: By, value: str):
        el = self.wait.until(EC.element_to_be_clickable((by, value)))
        self.driver.execute_script("arguments[0].scrollIntoView({block:'center'});", el)
        el.click()

    def click_by_id(self, element_id: str):
        self.click(By.ID, element_id)

    def type_text(self, by: By, value: str, text: str, clear: bool = True):
        el = self.find(by, value)
        if clear:
            el.clear()
        el.send_keys(text)

    def type_by_id(self, element_id: str, text: str, clear: bool = True):
        self.type_text(By.ID, element_id, text, clear)

    def set_input_value(self, element_id: str, value: str):
        """Menetapkan nilai input via JavaScript (untuk input angka non-interaktif)."""
        el = self.find_by_id(element_id)
        self.driver.execute_script("arguments[0].value = arguments[1];", el, str(value))
        self.driver.execute_script(
            "arguments[0].dispatchEvent(new Event('change', {bubbles:true}));", el
        )

    # ── Pembacaan teks ───────────────────────────────────────────────────────
    def get_text(self, by: By, value: str) -> str:
        return self.find(by, value).text.strip()

    def get_text_by_id(self, element_id: str) -> str:
        return self.get_text(By.ID, element_id)

    def get_value(self, element_id: str) -> str:
        return self.find_by_id(element_id).get_attribute("value") or ""

    # ── Kondisi elemen ───────────────────────────────────────────────────────
    def is_visible(self, by: By, value: str, timeout: int = 5) -> bool:
        try:
            WebDriverWait(self.driver, timeout).until(
                EC.visibility_of_element_located((by, value))
            )
            return True
        except TimeoutException:
            return False

    def is_visible_by_id(self, element_id: str, timeout: int = 5) -> bool:
        return self.is_visible(By.ID, element_id, timeout)

    def wait_for_url_contains(self, fragment: str, timeout: int = 10):
        WebDriverWait(self.driver, timeout).until(EC.url_contains(fragment))

    def wait_for_element_visible(self, by: By, value: str, timeout: int = 10):
        return WebDriverWait(self.driver, timeout).until(
            EC.visibility_of_element_located((by, value))
        )

    # ── Utilitas ─────────────────────────────────────────────────────────────
    def clear_local_storage(self):
        self.driver.execute_script("localStorage.clear();")

    def scroll_into_view(self, element_id: str):
        el = self.find_by_id(element_id)
        self.driver.execute_script("arguments[0].scrollIntoView({block:'center'});", el)
