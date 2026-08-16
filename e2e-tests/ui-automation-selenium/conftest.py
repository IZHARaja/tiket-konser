"""
conftest.py — Konfigurasi WebDriver global untuk seluruh sesi pytest.

Cara menjalankan:
  cd e2e-tests/ui-automation-selenium
  pytest tests/ -v --html=report.html --self-contained-html

Prasyarat:
  1. Backend berjalan di http://localhost:3001  (cd backend && npm start)
  2. Google Chrome sudah terinstal
  3. pip install -r requirements.txt
"""
import pytest
from selenium import webdriver
from selenium.webdriver.chrome.options import Options

BASE_URL = "http://localhost:3001"


def pytest_addoption(parser):
    parser.addoption("--headless", action="store_true", default=False,
                     help="Jalankan Chrome dalam mode headless (tanpa GUI)")


@pytest.fixture(scope="session")
def base_url():
    return BASE_URL


@pytest.fixture(scope="session")
def driver(request):
    """WebDriver sesi tunggal — dibuka sekali, ditutup setelah semua tes selesai."""
    options = Options()
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--disable-gpu")
    options.add_argument("--window-size=1280,800")

    if request.config.getoption("--headless"):
        options.add_argument("--headless=new")

    # Selenium 4.6+ built-in Selenium Manager otomatis mengelola ChromeDriver
    drv = webdriver.Chrome(options=options)
    drv.implicitly_wait(10)
    drv.maximize_window()

    yield drv

    drv.quit()


@pytest.fixture(autouse=True)
def reset_browser_state(driver, base_url):
    """Hapus localStorage dan cookie sebelum setiap tes untuk isolasi penuh."""
    driver.get(base_url)
    driver.execute_script("localStorage.clear(); sessionStorage.clear();")
    driver.delete_all_cookies()
