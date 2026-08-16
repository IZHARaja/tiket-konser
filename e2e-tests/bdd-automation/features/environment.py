"""
environment.py — Konfigurasi behave: setup dan teardown WebDriver.
Dijalankan secara otomatis oleh behave sebelum/sesudah skenario.
"""
import sys
import os

# Tambahkan path POM Selenium ke sys.path agar bisa diimpor di step definitions
POM_PATH = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', 'ui-automation-selenium'))
if POM_PATH not in sys.path:
    sys.path.insert(0, POM_PATH)

from selenium import webdriver
from selenium.webdriver.chrome.options import Options

BASE_URL = "http://localhost:3001"


def before_all(context):
    """Inisialisasi WebDriver sekali untuk seluruh sesi."""
    options = Options()
    options.add_argument("--no-sandbox")
    options.add_argument("--disable-dev-shm-usage")
    options.add_argument("--disable-gpu")
    options.add_argument("--window-size=1280,800")
    # Uncomment untuk headless:
    # options.add_argument("--headless=new")

    # Selenium 4.6+ built-in Selenium Manager otomatis mengelola ChromeDriver
    context.driver = webdriver.Chrome(options=options)
    context.base_url = BASE_URL
    context.driver.implicitly_wait(10)
    context.driver.maximize_window()


def before_scenario(context, scenario):
    """Bersihkan state browser sebelum setiap skenario."""
    context.driver.get(context.base_url)
    context.driver.execute_script("localStorage.clear(); sessionStorage.clear();")
    context.driver.delete_all_cookies()


def after_all(context):
    """Tutup browser setelah semua skenario selesai."""
    if hasattr(context, 'driver'):
        context.driver.quit()
