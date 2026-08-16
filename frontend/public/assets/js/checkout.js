/* checkout.js — Logika halaman Checkout */

Auth.requireAuth();

// Blokir admin dari halaman checkout
if (Auth.isAdmin()) {
  document.addEventListener('DOMContentLoaded', () => {
    document.body.innerHTML = `
      <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;background:var(--c-bg,#E8E0CC);padding:24px">
        <div style="max-width:400px;text-align:center;background:#FFF8EC;border:2px solid #C9913A;border-radius:6px;padding:36px 28px">
          <div style="font-size:2.5rem;margin-bottom:12px">🚫</div>
          <h2 style="font-family:'Bebas Neue',sans-serif;color:#1A2845;font-size:1.6rem;letter-spacing:.06em;margin:0 0 12px">AKSES DITOLAK</h2>
          <p style="color:#3D2B1A;font-size:.9rem;line-height:1.7;margin:0 0 20px">
            <strong>Akun Admin tidak dapat melakukan pembelian tiket.</strong><br>
            Gunakan akun pengguna biasa untuk membeli tiket.
          </p>
          <a href="admin.html" style="display:inline-block;background:#1A2845;color:#C9913A;padding:10px 24px;border-radius:4px;font-family:'Bebas Neue',sans-serif;letter-spacing:.07em;text-decoration:none;font-size:.95rem">
            KEMBALI KE PANEL ADMIN
          </a>
        </div>
      </div>`;
  });
}

Auth.renderUserInfo();
updateCartBadge();

// Tombol melayang "Kembali ke Panel Admin" untuk sesi admin
if (Auth.isAdmin()) {
  const fab = document.createElement('a');
  fab.href = 'admin.html';
  fab.textContent = '⚙ PANEL ADMIN';
  fab.id = 'fab-admin-checkout';
  fab.style.cssText = [
    'position:fixed', 'bottom:24px', 'right:24px', 'z-index:9999',
    'background:#1A2845', 'color:#C9913A', 'padding:12px 20px',
    'border-radius:4px', 'font-family:var(--f-display)', 'font-size:.85rem',
    'letter-spacing:.07em', 'text-decoration:none', 'box-shadow:0 4px 14px rgba(0,0,0,.35)',
    'border:2px solid #C9913A',
  ].join(';');
  document.body.appendChild(fab);
}

// ── Render ringkasan pesanan di sidebar ──────────────────────────────────────
function renderOrderSummary() {
  const items   = Cart.getAll();
  const sumEl   = document.getElementById('checkout-summary-items');
  const totalEl = document.getElementById('checkout-total-price');

  if (!items.length) {
    window.location.href = 'cart.html';
    return;
  }

  sumEl.innerHTML = items.map((item) => `
    <div class="summary-row">
      <span class="lbl">${item.nama_produk} x${item.jumlah}</span>
      <span class="val">${formatRupiah(item.harga * item.jumlah)}</span>
    </div>
  `).join('');

  totalEl.textContent = formatRupiah(Cart.getTotal());
}

// ── Tampilkan/sembunyikan instruksi pembayaran ───────────────────────────────
function initPaymentOptions() {
  const radios = document.querySelectorAll('input[name="metode_pembayaran"]');
  const opts   = document.querySelectorAll('.payment-option');

  radios.forEach((radio) => {
    radio.addEventListener('change', () => {
      // Reset semua opsi dan instruksi
      opts.forEach((o)  => o.classList.remove('selected'));
      document.querySelectorAll('.payment-instruction').forEach((p) => p.classList.remove('active'));

      // Aktifkan yang dipilih
      radio.closest('.payment-option').classList.add('selected');
      const panel = document.getElementById(`instruksi-${radio.value}`);
      if (panel) panel.classList.add('active');
    });
  });
}

// ── Validasi form sebelum submit ─────────────────────────────────────────────
function validateForm(nama, telepon, email, alamat, metode, tncChecked) {
  const errors = [];
  if (!nama.trim())    errors.push('Nama lengkap wajib diisi.');
  if (!telepon.trim()) errors.push('Nomor telepon wajib diisi.');
  if (!email.trim())   errors.push('Email wajib diisi.');
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.push('Format email tidak valid.');
  if (!alamat.trim())  errors.push('Alamat pengiriman wajib diisi.');
  if (!metode)         errors.push('Pilih salah satu metode pembayaran.');
  if (!tncChecked)     errors.push('Anda harus menyetujui syarat dan ketentuan.');
  return errors;
}

function buildCheckoutEventLimitError(items, productMap) {
  const grouped = new Map();

  items.forEach((item) => {
    const latest = productMap.get(item.product_id) || item;
    const key = buildEventKey(latest);
    const current = grouped.get(key) || { label: getEventLabel(latest), total: 0 };
    current.total += Number(item.jumlah || 0);
    grouped.set(key, current);
  });

  const overLimit = Array.from(grouped.values()).find((group) => group.total > CONFIG.MAX_QTY);
  return overLimit
    ? `Total semua kategori untuk ${overLimit.label} maksimal ${CONFIG.MAX_QTY} tiket. Saat ini: ${overLimit.total} tiket.`
    : null;
}

// ── Submit checkout ──────────────────────────────────────────────────────────
document.getElementById('form-checkout').addEventListener('submit', async (e) => {
  e.preventDefault();

  const btn    = document.getElementById('btn-konfirmasi-pesanan');
  const errEl  = document.getElementById('error-msg-checkout');
  const nama   = document.getElementById('input-nama-lengkap').value;
  const telepon= document.getElementById('input-nomor-telepon').value;
  const email  = document.getElementById('input-email').value;
  const alamat = document.getElementById('input-alamat-pengiriman').value;
  const metode = (document.querySelector('input[name="metode_pembayaran"]:checked') || {}).value || '';
  const tncOk  = document.getElementById('checkbox-tnc').checked;

  errEl.classList.add('hidden');
  errEl.textContent = '';

  if (Cart.isEmpty()) {
    errEl.innerHTML = 'Keranjang kosong. Silakan tambahkan tiket terlebih dahulu.';
    errEl.classList.remove('hidden');
    return;
  }

  const formErrors = validateForm(nama, telepon, email, alamat, metode, tncOk);
  if (formErrors.length) {
    errEl.innerHTML = formErrors.map((e) => `• ${e}`).join('<br>');
    errEl.classList.remove('hidden');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }

  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> MEMPROSES…';

  const items    = Cart.getAll();
  const orderIds = [];
  const failed   = [];
  const checkoutBatchId = window.crypto?.randomUUID?.() || `checkout-${Date.now()}`;

  try {
    const latestProducts = await Api.getProducts();
    if (!latestProducts.success) {
      throw new Error('Gagal memuat data tiket terbaru');
    }

    const productMap = new Map(latestProducts.data.map((product) => [product.id, product]));
    const eventLimitError = buildCheckoutEventLimitError(items, productMap);
    if (eventLimitError) {
      errEl.textContent = eventLimitError;
      errEl.classList.remove('hidden');
      return;
    }

    for (const item of items) {
      const payload = {
        product_id:          item.product_id,
        checkout_batch_id:   checkoutBatchId,
        jumlah:              item.jumlah,
        nama_pembeli:        nama.trim(),
        telepon:             telepon.trim(),
        email:               email.trim(),
        alamat_pengiriman:   alamat.trim(),
        metode_pembayaran:   metode,
      };

      const res = await Api.createOrder(payload);
      if (res.success) {
        orderIds.push(res.data.id);
      } else {
        failed.push(`${item.nama_produk}: ${res.message}`);
      }
    }

    if (failed.length) {
      errEl.innerHTML = '<strong>Sebagian pesanan gagal:</strong><br>' + failed.map((e) => `• ${e}`).join('<br>');
      errEl.classList.remove('hidden');
    }

    if (orderIds.length) {
      Cart.clear();
      // replaceState agar tombol Back tidak kembali ke form checkout
      const dest = `payment-proof.html?ids=${orderIds.join(',')}&method=${encodeURIComponent(metode)}`;
      history.replaceState(null, '', 'my-orders.html');
      window.location.replace(dest);
    }
  } catch {
    errEl.textContent = 'Gagal menghubungi server atau memeriksa tiket terbaru. Pastikan backend berjalan di port 3001.';
    errEl.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.textContent = 'KONFIRMASI PEMESANAN';
  }
});

// ── Init ─────────────────────────────────────────────────────────────────────
renderOrderSummary();
initPaymentOptions();
