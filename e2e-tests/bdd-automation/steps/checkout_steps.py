"""
checkout_steps.py — Step Definitions untuk checkout.feature dan cart.feature.
"""
import time
from behave import given, when, then
from pages import ProdukPage, KeranjangPage, CheckoutPage


# ── Shared setup steps ──────────────────────────────────────────────────────

@given('pengguna telah menambahkan tiket "{product_id}" ke keranjang')
def step_add_ticket_to_cart(context, product_id):
    produk = ProdukPage(context.driver, context.base_url)
    produk.open()
    produk.wait_for_products_loaded()
    produk.click_add_to_cart(product_id)
    context.product_id = product_id


@given('pengguna mengatur jumlah tiket "{product_id}" menjadi {qty:d} di keranjang')
def step_set_ticket_qty_in_cart(context, product_id, qty):
    keranjang = KeranjangPage(context.driver, context.base_url)
    keranjang.open()
    keranjang.set_qty(product_id, qty)
    context.product_id = product_id


# ── Navigasi ────────────────────────────────────────────────────────────────

@given('pengguna berada di halaman produk')
def step_open_products(context):
    produk = ProdukPage(context.driver, context.base_url)
    produk.open()
    produk.wait_for_products_loaded()
    context.produk_page = produk


@given('pengguna berada di halaman keranjang')
def step_open_cart(context):
    keranjang = KeranjangPage(context.driver, context.base_url)
    keranjang.open()
    context.keranjang_page = keranjang


@given('pengguna berada di halaman checkout')
def step_open_checkout(context):
    checkout = CheckoutPage(context.driver, context.base_url)
    checkout.open()
    context.checkout_page = checkout


# ── Aksi keranjang ───────────────────────────────────────────────────────────

@when('pengguna menekan tombol tambah keranjang pada tiket "{product_id}"')
def step_click_add_to_cart(context, product_id):
    context.produk_page.click_add_to_cart(product_id)
    context.product_id = product_id


@when('pengguna mengubah jumlah tiket "{product_id}" menjadi {qty:d}')
def step_change_qty(context, product_id, qty):
    context.keranjang_page.set_qty(product_id, qty)
    context.expected_qty = qty


@when('pengguna mencoba mengubah jumlah tiket "{product_id}" menjadi {qty:d}')
def step_try_change_qty(context, product_id, qty):
    context.keranjang_page.set_qty(product_id, qty)


@when('pengguna menekan tombol hapus pada tiket "{product_id}"')
def step_click_remove(context, product_id):
    context.keranjang_page.click_remove_item(product_id)
    time.sleep(0.5)


@when('pengguna menekan tombol lanjut checkout')
def step_click_checkout_btn(context):
    if not hasattr(context, 'keranjang_page'):
        context.keranjang_page = KeranjangPage(context.driver, context.base_url)
    context.keranjang_page.click_checkout()


# ── Aksi checkout ────────────────────────────────────────────────────────────

@when('pengguna mengisi nama "{nama}"')
def step_fill_nama(context, nama):
    if not hasattr(context, 'checkout_page'):
        context.checkout_page = CheckoutPage(context.driver, context.base_url)
    context.checkout_page.enter_nama(nama)


@when('pengguna mengisi telepon "{telepon}"')
def step_fill_telepon(context, telepon):
    context.checkout_page.enter_telepon(telepon)


@when('pengguna mengisi email checkout "{email}"')
def step_fill_email_checkout(context, email):
    context.checkout_page.enter_email(email)


@when('pengguna menekan tombol konfirmasi pesanan')
def step_click_confirm_order(context):
    context.checkout_page.click_checkout()


# ── Assertions keranjang ─────────────────────────────────────────────────────

@then('badge keranjang menunjukkan jumlah yang bertambah')
def step_badge_increased(context):
    produk = ProdukPage(context.driver, context.base_url)
    assert produk.is_cart_badge_visible(), "Badge keranjang harus terlihat"


@then('tiket tersebut tersedia di halaman keranjang')
def step_ticket_in_cart(context):
    keranjang = KeranjangPage(context.driver, context.base_url)
    keranjang.open()
    assert not keranjang.is_cart_empty(), "Keranjang tidak boleh kosong"


@then('jumlah tiket di baris tersebut adalah {qty:d}')
def step_qty_is(context, qty):
    actual = context.keranjang_page.get_qty_value(context.product_id)
    assert actual == qty, f"Jumlah tiket seharusnya {qty}, tapi {actual}"


@then('total harga keranjang diperbarui')
def step_total_updated(context):
    total = context.keranjang_page.get_total_price_text()
    assert 'Rp' in total, "Total harga harus menampilkan format Rupiah"


@then('tiket tersebut tidak lagi ada di keranjang')
def step_ticket_removed(context):
    assert context.keranjang_page.is_cart_empty() or \
           len(context.keranjang_page.get_cart_rows()) == 0, \
           "Tiket seharusnya sudah dihapus"


@then('pesan keranjang kosong ditampilkan')
def step_empty_cart_msg(context):
    if not hasattr(context, 'keranjang_page'):
        context.keranjang_page = KeranjangPage(context.driver, context.base_url)
    assert context.keranjang_page.is_cart_empty() or \
           context.keranjang_page.is_error_visible(), \
           "Pesan keranjang kosong atau error harus ditampilkan"


@then('jumlah tiket tidak boleh melebihi 10')
def step_qty_max_10(context):
    keranjang = context.keranjang_page
    err_visible = keranjang.is_error_visible()
    qty_val     = keranjang.get_qty_value(context.product_id)
    assert err_visible or qty_val <= 10, \
        f"Kuantitas melebihi 10 seharusnya ditolak, kuantitas saat ini: {qty_val}"


# ── Assertions checkout ──────────────────────────────────────────────────────

@then('pengguna diarahkan ke halaman sukses pesanan')
def step_order_success(context):
    assert context.checkout_page.is_order_successful(), \
        f"Seharusnya diarahkan ke halaman sukses, URL saat ini: {context.driver.current_url}"


@then('ID pesanan ditampilkan di halaman sukses')
def step_order_id_shown(context):
    from selenium.webdriver.support.ui import WebDriverWait
    from selenium.webdriver.support import expected_conditions as EC
    from selenium.webdriver.common.by import By
    WebDriverWait(context.driver, 10).until(
        EC.presence_of_element_located((By.ID, "order-id"))
    )
    order_id_text = context.driver.find_element("id", "order-id").text
    assert order_id_text, "ID pesanan harus ditampilkan di halaman sukses"


@then('pesan error checkout "{keyword}" ditampilkan')
def step_checkout_error_contains(context, keyword):
    assert context.checkout_page.is_error_visible(), "Pesan error checkout harus terlihat"
    err_text = context.checkout_page.get_error_message().lower()
    assert keyword.lower() in err_text, \
        f"Pesan error '{err_text}' seharusnya mengandung kata '{keyword}'"


@then('pengguna tetap berada di halaman checkout')
def step_still_on_checkout(context):
    assert "checkout.html" in context.driver.current_url, \
        f"Seharusnya masih di checkout.html, URL saat ini: {context.driver.current_url}"
