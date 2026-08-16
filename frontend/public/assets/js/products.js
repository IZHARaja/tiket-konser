/* products.js — Memuat dan merender grid tiket dari API */

Auth.requireAuth();
Auth.renderUserInfo();
updateCartBadge();
injectAdminFab();

// ── Helper: tentukan kelas badge berdasarkan kategori ────────────────────────
function getBadgeClass(kategori) {
  const map = { VVIP: 'badge-vvip', VIP: 'badge-vip', Reguler: 'badge-reguler', 'Early Bird': 'badge-early-bird' };
  return map[kategori] || 'badge-reguler';
}

function formatEventDate(value) {
  if (!value) return 'Tanggal belum ditentukan';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date);
}

function formatEventTime(value, zonaWaktu = 'WIB') {
  if (!value) return 'Jam belum ditentukan';
  return `${value} ${zonaWaktu || 'WIB'}`;
}

function formatCountdown(target) {
  if (!target) return '';
  const diff = new Date(target).getTime() - Date.now();
  if (Number.isNaN(diff) || diff <= 0) return '00h 00m 00s';

  const totalSeconds = Math.floor(diff / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const hh = String(hours).padStart(2, '0');
  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');
  return days > 0 ? `${days}h ${hh}j ${mm}m ${ss}d` : `${hh}j ${mm}m ${ss}d`;
}

function getSalesBadge(product) {
  switch (product.sales_state) {
    case 'UPCOMING':
      return { text: `Dijual dalam ${formatCountdown(product.countdown_target)}`, cls: 'text-gold' };
    case 'ON_SALE':
      return product.countdown_target
        ? { text: `Berakhir dalam ${formatCountdown(product.countdown_target)}`, cls: 'text-brick' }
        : { text: 'Sedang dijual', cls: 'text-gold' };
    case 'ENDED':
      return { text: 'Penjualan berakhir', cls: 'text-brick' };
    default:
      return { text: 'Belum diluncurkan', cls: 'text-muted' };
  }
}

// ── Render satu kartu tiket ──────────────────────────────────────────────────
function renderTicketCard(product) {
  const stok       = product.stok;
  const habis      = stok === 0 || product.sales_state === 'ENDED';
  const hampirHabis= stok > 0 && stok <= 10;
  const stokClass  = habis ? 'sold' : (hampirHabis ? 'low' : '');
  const stokTeks   = stok === 0 ? 'HABIS TERJUAL' : (product.sales_state === 'ENDED' ? 'PENJUALAN DITUTUP' : `Stok: ${stok}`);
  const safeId     = product.id.replace(/[^a-z0-9-]/gi, '-');
  const eventName  = product.nama_event || product.nama_produk;
  const salesBadge = getSalesBadge(product);
  const notOnSale = product.sales_state !== 'ON_SALE';

  return `
    <article class="ticket-card" data-product-id="${product.id}" role="listitem">
      <div class="ticket-header">
        <span class="ticket-event-title">${eventName}</span>
        <span class="ticket-category-badge ${getBadgeClass(product.kategori)}">${product.kategori}</span>
      </div>

      <div class="ticket-body">
        <p class="ticket-desc"><strong>Paket:</strong> ${product.nama_produk}<br>${product.deskripsi}</p>
        <div class="ticket-meta">
          <span>📅 ${formatEventDate(product.tanggal)}</span>
          <span>🕒 ${formatEventTime(product.waktu, product.zona_waktu)}</span>
          <span>📍 ${product.venue  || 'Lokasi belum ditentukan'}</span>
          <span class="${salesBadge.cls}">⏳ ${salesBadge.text}</span>
        </div>
      </div>

      <!-- Garis stub dengan takik -->
      <div class="ticket-stub-divider">
        <div class="stub-dashes"></div>
      </div>

      <div class="ticket-stub">
        <div class="ticket-price-block">
          <div class="ticket-price">${formatRupiah(product.harga)}</div>
          <div class="ticket-stock ${stokClass}" id="stok-${safeId}">${stokTeks}</div>
        </div>
        <button
          class="btn btn-primary btn-sm"
          id="btn-tambah-keranjang-${safeId}"
          data-id="${product.id}"
          ${habis || notOnSale ? 'disabled' : ''}
          onclick="tambahKeKeranjang(${JSON.stringify(product).replace(/"/g, '&quot;')})"
          aria-label="Tambah ${product.nama_produk} ke keranjang"
        >
          ${stok === 0 ? 'HABIS' : (product.sales_state === 'UPCOMING' ? 'SEGERA DIJUAL' : (product.sales_state === 'ENDED' ? 'DITUTUP' : '+ KERANJANG'))}
        </button>
      </div>
    </article>
  `;
}

// ── Tambah ke keranjang ──────────────────────────────────────────────────────
function tambahKeKeranjang(product) {
  if (product.sales_state !== 'ON_SALE') {
    Toast.warning('Kategori tiket ini belum atau tidak lagi dijual.');
    return;
  }

  const cartItems = Cart.getAll();
  const existing  = cartItems.find((i) => i.product_id === product.id);
  const currentQty= existing ? existing.jumlah : 0;
  const eventKey = buildEventKey(product);
  const sameEventQty = cartItems
    .filter((item) => buildEventKey(item) === eventKey)
    .reduce((sum, item) => sum + Number(item.jumlah || 0), 0);

  if (currentQty >= CONFIG.MAX_QTY) {
    Toast.warning(`Batas maksimal ${CONFIG.MAX_QTY} tiket per transaksi sudah tercapai.`);
    return;
  }

  if (sameEventQty + 1 > CONFIG.MAX_QTY) {
    Toast.warning(`Total semua kategori untuk ${getEventLabel(product)} maksimal ${CONFIG.MAX_QTY} tiket.`);
    return;
  }

  Cart.addItem(product, 1);
  updateCartBadge();
  Toast.success(`"${product.nama_produk}" berhasil ditambahkan ke keranjang!`);
}

// ── Inisialisasi halaman ─────────────────────────────────────────────────────
(async () => {
  const grid    = document.getElementById('product-grid');
  const loading = document.getElementById('product-loading');
  const errEl   = document.getElementById('product-error');
  let products = [];

  const renderProducts = () => {
    grid.innerHTML = products.map(renderTicketCard).join('');
  };

  try {
    const res = await Api.getProducts();
    loading.classList.add('hidden');

    if (!res.success || !res.data.length) {
      errEl.textContent = 'Tidak ada tiket yang tersedia saat ini.';
      errEl.classList.remove('hidden');
      return;
    }

    products = res.data;
    renderProducts();
    setInterval(renderProducts, 1000);
  } catch {
    loading.classList.add('hidden');
    errEl.textContent = 'Gagal memuat daftar tiket. Pastikan server backend berjalan.';
    errEl.classList.remove('hidden');
  }
})();
