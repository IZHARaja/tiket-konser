"""
login_steps.py — Pemetaan Gherkin ke kode Python (Step Definitions) untuk login.feature.
Menggunakan Page Object Model dari direktori ui-automation-selenium.
"""
from behave import given, when, then
from pages import LoginPage, ProdukPage


@given('pengguna berada di halaman login')
def step_open_login_page(context):
    context.login_page = LoginPage(context.driver, context.base_url)
    context.login_page.open()


@given('pengguna sudah login sebagai "{email}" dengan password "{password}"')
def step_user_already_logged_in(context, email, password):
    context.login_page = LoginPage(context.driver, context.base_url)
    context.login_page.open()
    context.login_page.login(email, password)
    context.login_page.wait_for_url_contains("products.html")


@when('pengguna memasukkan email "{email}"')
def step_enter_email(context, email):
    context.login_page.enter_email(email)


@when('pengguna memasukkan password "{password}"')
def step_enter_password(context, password):
    context.login_page.enter_password(password)


@when('pengguna menekan tombol login')
def step_click_login(context):
    context.login_page.click_login()


@then('pengguna diarahkan ke halaman produk')
def step_redirected_to_products(context):
    context.login_page.wait_for_url_contains("products.html")
    assert "products.html" in context.driver.current_url, \
        f"Seharusnya diarahkan ke products.html, URL saat ini: {context.driver.current_url}"


@then('informasi pengguna ditampilkan di navigasi')
def step_user_info_displayed(context):
    produk_page = ProdukPage(context.driver, context.base_url)
    assert produk_page.is_visible_by_id("nav-user-info"), "Info pengguna harus ditampilkan"


@then('pesan error login ditampilkan')
def step_error_message_displayed(context):
    assert context.login_page.is_error_visible(), \
        "Pesan error harus terlihat di halaman login"


@then('pesan error "{keyword}" ditampilkan')
def step_error_contains_keyword(context, keyword):
    assert context.login_page.is_error_visible(), "Pesan error harus terlihat"
    err_text = context.login_page.get_error_message().lower()
    assert keyword.lower() in err_text, \
        f"Pesan error '{err_text}' seharusnya mengandung kata '{keyword}'"


@then('pengguna tetap berada di halaman login')
def step_still_on_login(context):
    assert context.login_page.is_on_login_page(), \
        f"Seharusnya masih di halaman login, URL saat ini: {context.driver.current_url}"


@when('pengguna menekan tombol logout')
def step_click_logout(context):
    context.driver.find_element("id", "btn-nav-logout").click()


@then('pengguna diarahkan kembali ke halaman login')
def step_redirected_to_login(context):
    from selenium.webdriver.support.ui import WebDriverWait
    from selenium.webdriver.support import expected_conditions as EC
    WebDriverWait(context.driver, 10).until(EC.url_contains("login.html"))
    assert "login.html" in context.driver.current_url
