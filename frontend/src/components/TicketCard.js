/**
 * TicketCard.js — Komponen generator HTML untuk kartu tiket.
 * Digunakan oleh products.js untuk merender setiap produk dalam grid.
 */

function getBadgeClass(kategori) {
  const map = {
    VVIP:          'badge-vvip',
    VIP:           'badge-vip',
    Reguler:       'badge-reguler',
    'Early Bird':  'badge-early-bird',
  };
  return map[kategori] || 'badge-reguler';
}

function TicketCard(product) {
  const safeId      = product.id.replace(/[^a-z0-9-]/gi, '-');
  const habis       = product.stok === 0;
  const hampirHabis = product.stok > 0 && product.stok <= 10;
  const stokClass   = habis ? 'sold' : (hampirHabis ? 'low' : '');
  const stokTeks    = habis ? 'HABIS TERJUAL' : `Stok: ${product.stok}`;

  return `
    <article class="ticket-card" data-product-id="${product.id}" role="listitem">
      <div class="ticket-header">
        <span class="ticket-event-title">FESTIVAL STAND UP COMEDY TOUR</span>
        <span class="ticket-category-badge ${getBadgeClass(product.kategori)}">${product.kategori}</span>
      </div>
      <div class="ticket-body">
        <p class="ticket-desc">${product.deskripsi}</p>
        <div class="ticket-meta">
          <span>📅 ${product.tanggal || ''}</span>
          <span>📍 ${product.venue   || ''}</span>
        </div>
      </div>
      <div class="ticket-stub-divider"><div class="stub-dashes"></div></div>
      <div class="ticket-stub">
        <div>
          <div class="ticket-price">${formatRupiah(product.harga)}</div>
          <div class="ticket-stock ${stokClass}" id="stok-${safeId}">${stokTeks}</div>
        </div>
        <button
          class="btn btn-primary btn-sm"
          id="btn-tambah-keranjang-${safeId}"
          data-id="${product.id}"
          ${habis ? 'disabled' : ''}
          onclick="tambahKeKeranjang(${JSON.stringify(product).replace(/"/g, '&quot;')})"
          aria-label="Tambah ${product.nama_produk} ke keranjang"
        >${habis ? 'HABIS' : '+ KERANJANG'}</button>
      </div>
    </article>
  `;
}
