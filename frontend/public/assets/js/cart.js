/* cart.js — Logika halaman Keranjang Belanja */

Auth.requireAuth();
Auth.renderUserInfo();
updateCartBadge();
injectAdminFab();

let latestProductMap = new Map();

// ── Validasi kuantitas ───────────────────────────────────────────────────────
function validateQty(qty) {
  if (!Number.isInteger(qty))          return `Jumlah harus berupa bilangan bulat.`;
  if (qty < CONFIG.MIN_QTY)            return `Jumlah minimal adalah ${CONFIG.MIN_QTY} tiket.`;
  if (qty > CONFIG.MAX_QTY)            return `Jumlah maksimal adalah ${CONFIG.MAX_QTY} tiket per transaksi.`;
  return null;
}

function getCartEventSource(item) {
  return latestProductMap.get(item.product_id) || item;
}

function validateEventLimitForCart(product_id, newQty) {
  const items = Cart.getAll();
  const targetItem = items.find((item) => item.product_id === product_id);
  if (!targetItem) return null;

  const targetSource = getCartEventSource(targetItem);
  const eventKey = buildEventKey(targetSource);
  const nextTotal = items.reduce((sum, item) => {
    const source = getCartEventSource(item);
    if (buildEventKey(source) !== eventKey) return sum;
    return sum + Number(item.product_id === product_id ? newQty : item.jumlah || 0);
  }, 0);

  if (nextTotal > CONFIG.MAX_QTY) {
    return `Total semua kategori untuk ${getEventLabel(targetSource)} maksimal ${CONFIG.MAX_QTY} tiket.`;
  }

  return null;
}

function validateGroupedEventTotals(items = Cart.getAll()) {
  const grouped = new Map();

  items.forEach((item) => {
    const source = getCartEventSource(item);
    const key = buildEventKey(source);
    const current = grouped.get(key) || { label: getEventLabel(source), total: 0 };
    current.total += Number(item.jumlah || 0);
    grouped.set(key, current);
  });

  const overLimit = Array.from(grouped.values()).find((group) => group.total > CONFIG.MAX_QTY);
  if (!overLimit) return null;
  return `Total semua kategori untuk ${overLimit.label} maksimal ${CONFIG.MAX_QTY} tiket. Saat ini: ${overLimit.total} tiket.`;
}

function normalizeCartItemsFromProducts(products) {
  const items = Cart.getAll();
  const normalized = items.map((item) => {
    const latest = products.get(item.product_id);
    if (!latest) return item;
    return {
      ...item,
      event_id: latest.event_id || '',
      nama_event: latest.nama_event || latest.nama_produk,
      nama_produk: latest.nama_produk,
      kategori: latest.kategori,
      harga: latest.harga,
      stok: latest.stok,
      tanggal: latest.tanggal || '',
      waktu: latest.waktu || '',
      zona_waktu: latest.zona_waktu || 'WIB',
      venue: latest.venue || '',
    };
  });
  Cart.save(normalized);
}

// ── Render baris tabel keranjang ─────────────────────────────────────────────
function renderCartRows(items) {
  if (!items.length) return '';
  return items.map((item) => {
    const safeId = item.product_id.replace(/[^a-z0-9-]/gi, '-');
    return `
      <tr id="cart-row-${safeId}" data-product-id="${item.product_id}">
        <td><strong>${item.nama_produk}</strong></td>
        <td>${item.kategori}</td>
        <td>${formatRupiah(item.harga)}</td>
        <td>
          <div class="qty-control">
            <button class="qty-btn" id="btn-kurang-${safeId}"
              onclick="ubahQty('${item.product_id}', ${item.jumlah - 1})" aria-label="Kurangi">−</button>
            <input
              type="number"
              id="input-jumlah-${safeId}"
              class="qty-input form-control"
              value="${item.jumlah}"
              min="1" max="10"
              onchange="ubahQtyDariInput('${item.product_id}', this)"
              aria-label="Jumlah tiket ${item.nama_produk}"
            >
            <button class="qty-btn" id="btn-tambah-qty-${safeId}"
              onclick="ubahQty('${item.product_id}', ${item.jumlah + 1})" aria-label="Tambah">+</button>
          </div>
        </td>
        <td class="fw-bold text-brick">${formatRupiah(item.harga * item.jumlah)}</td>
        <td>
          <button class="btn btn-danger btn-sm" id="btn-hapus-${safeId}"
            onclick="hapusItem('${item.product_id}')" aria-label="Hapus">HAPUS</button>
        </td>
      </tr>
    `;
  }).join('');
}

// ── Render ulang seluruh tampilan keranjang ──────────────────────────────────
function renderCart() {
  const items     = Cart.getAll();
  const tbody     = document.getElementById('cart-table-body');
  const emptyMsg  = document.getElementById('empty-cart-msg');
  const container = document.getElementById('cart-container');
  const totalEl   = document.getElementById('cart-total-price');
  const countEl   = document.getElementById('cart-item-count');
  const checkoutBtn = document.getElementById('btn-lanjut-checkout');
  const errEl = document.getElementById('error-msg-cart');

  if (!items.length) {
    container.classList.add('hidden');
    emptyMsg.classList.remove('hidden');
    updateCartBadge();
    return;
  }

  emptyMsg.classList.add('hidden');
  container.classList.remove('hidden');
  tbody.innerHTML = renderCartRows(items);

  const totalQty  = items.reduce((s, i) => s + i.jumlah, 0);
  totalEl.textContent = formatRupiah(Cart.getTotal());
  countEl.textContent = `${totalQty} tiket`;

  const eventLimitError = validateGroupedEventTotals(items);
  if (checkoutBtn) checkoutBtn.disabled = Boolean(eventLimitError);
  if (eventLimitError) {
    errEl.textContent = eventLimitError;
    errEl.classList.remove('hidden');
  }

  updateCartBadge();
}

// ── Ubah kuantitas via tombol ± ──────────────────────────────────────────────
function ubahQty(product_id, newQty) {
  const errEl = document.getElementById('error-msg-cart');
  errEl.classList.add('hidden');

  if (newQty === 0) {
    hapusItem(product_id);
    return;
  }

  const err = validateQty(newQty);
  if (err) {
    errEl.textContent = err;
    errEl.classList.remove('hidden');
    return;
  }

  const eventErr = validateEventLimitForCart(product_id, newQty);
  if (eventErr) {
    errEl.textContent = eventErr;
    errEl.classList.remove('hidden');
    return;
  }

  Cart.updateQty(product_id, newQty);
  renderCart();
}

// ── Ubah kuantitas via input langsung ───────────────────────────────────────
function ubahQtyDariInput(product_id, inputEl) {
  const errEl = document.getElementById('error-msg-cart');
  const val   = parseInt(inputEl.value, 10);
  errEl.classList.add('hidden');

  if (Number.isNaN(val)) {
    errEl.textContent = 'Jumlah harus berupa angka.';
    errEl.classList.remove('hidden');
    return;
  }

  const err = validateQty(val);
  if (err) {
    errEl.textContent = err;
    errEl.classList.remove('hidden');
    inputEl.value = Cart.getAll().find((i) => i.product_id === product_id)?.jumlah || 1;
    return;
  }

  const eventErr = validateEventLimitForCart(product_id, val);
  if (eventErr) {
    errEl.textContent = eventErr;
    errEl.classList.remove('hidden');
    inputEl.value = Cart.getAll().find((i) => i.product_id === product_id)?.jumlah || 1;
    return;
  }

  Cart.updateQty(product_id, val);
  renderCart();
}

// ── Hapus item dari keranjang ────────────────────────────────────────────────
function hapusItem(product_id) {
  Cart.removeItem(product_id);
  Toast.warning('Tiket dihapus dari keranjang.');
  renderCart();
}

// ── Navigasi ke checkout ─────────────────────────────────────────────────────
async function goToCheckout() {
  if (Cart.isEmpty()) {
    const errEl = document.getElementById('error-msg-cart');
    errEl.textContent = 'Keranjang masih kosong. Tambahkan tiket terlebih dahulu.';
    errEl.classList.remove('hidden');
    return;
  }

  const errEl = document.getElementById('error-msg-cart');
  errEl.classList.add('hidden');

  const items = Cart.getAll();
  const latestProducts = await Api.getProducts().catch(() => null);
  if (!latestProducts || !latestProducts.success) {
    errEl.textContent = 'Gagal memeriksa data tiket terbaru. Coba lagi.';
    errEl.classList.remove('hidden');
    return;
  }

  const productMap = new Map(latestProducts.data.map((product) => [product.id, product]));
  latestProductMap = productMap;
  normalizeCartItemsFromProducts(productMap);
  const invalidItems = [];

  items.forEach((item) => {
    const latest = productMap.get(item.product_id);
    if (!latest) {
      invalidItems.push(item.nama_produk);
      Cart.removeItem(item.product_id);
      return;
    }

    if (!latest.can_checkout || latest.stok <= 0) {
      invalidItems.push(item.nama_produk);
      Cart.removeItem(item.product_id);
    }
  });

  if (invalidItems.length) {
    renderCart();
    errEl.innerHTML = `Tiket berikut sudah tidak bisa dibeli dan telah dihapus dari keranjang:<br>${invalidItems.map((name) => `• ${name}`).join('<br>')}`;
    errEl.classList.remove('hidden');
    return;
  }

  const eventLimitError = validateGroupedEventTotals();
  if (eventLimitError) {
    renderCart();
    errEl.textContent = eventLimitError;
    errEl.classList.remove('hidden');
    return;
  }

  window.location.href = 'checkout.html';
}

async function syncCartWithLatestProducts() {
  const latestProducts = await Api.getProducts().catch(() => null);
  if (!latestProducts || !latestProducts.success) return;
  latestProductMap = new Map(latestProducts.data.map((product) => [product.id, product]));
  normalizeCartItemsFromProducts(latestProductMap);
  renderCart();
}

// ── Inisialisasi ─────────────────────────────────────────────────────────────
renderCart();
syncCartWithLatestProducts();
