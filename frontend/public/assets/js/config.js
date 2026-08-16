/* config.js — Konstanta global, Cart, dan utilitas UI */

const CONFIG = Object.freeze({
  API_BASE: '/api',
  MAX_QTY:  10,
  MIN_QTY:  1,
});

function buildEventKey(source = {}) {
  if (source.event_id) return `event:${source.event_id}`;
  return [
    source.nama_event || source.nama_produk || '',
    source.tanggal || '',
    source.waktu || '',
    source.zona_waktu || '',
    source.venue || '',
  ].join('||');
}

function getEventLabel(source = {}) {
  return source.nama_event || source.nama_produk || 'event ini';
}

/* ── Toast Notification ─────────────────────────────────────────────────── */
const Toast = (() => {
  let _container = null;

  function _init() {
    if (!_container) {
      _container = document.createElement('div');
      _container.className = 'toast-container';
      _container.id = 'toast-container';
      document.body.appendChild(_container);
    }
  }

  function show(message, type = 'info') {
    _init();
    const el = document.createElement('div');
    el.className = `toast toast-${type}`;
    el.textContent = message;
    _container.appendChild(el);
    setTimeout(() => el.remove(), 3100);
  }

  return {
    show,
    success: (m) => show(m, 'success'),
    error:   (m) => show(m, 'error'),
    warning: (m) => show(m, 'warning'),
  };
})();

/* ── Cart (localStorage) ────────────────────────────────────────────────── */
const Cart = (() => {
  const KEY = 'fsct_cart';

  const getAll = () => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; } };
  const save   = (items) => localStorage.setItem(KEY, JSON.stringify(items));

  return {
    getAll,
    save,

    addItem(product, jumlah = 1) {
      const items    = getAll();
      const existing = items.find((i) => i.product_id === product.id);
      if (existing) {
        existing.jumlah = Math.min(existing.jumlah + jumlah, CONFIG.MAX_QTY);
      } else {
        items.push({
          product_id:  product.id,
          event_id:    product.event_id || '',
          nama_event:  product.nama_event || product.nama_produk,
          nama_produk: product.nama_produk,
          kategori:    product.kategori,
          harga:       product.harga,
          stok:        product.stok,
          tanggal:     product.tanggal || '',
          waktu:       product.waktu || '',
          zona_waktu:  product.zona_waktu || 'WIB',
          venue:       product.venue || '',
          jumlah,
        });
      }
      save(items);
    },

    updateQty(product_id, jumlah) {
      const items = getAll();
      const idx   = items.findIndex((i) => i.product_id === product_id);
      if (idx !== -1) {
        if (jumlah <= 0)       items.splice(idx, 1);
        else items[idx].jumlah = Math.min(jumlah, CONFIG.MAX_QTY);
        save(items);
      }
    },

    removeItem(product_id) { save(getAll().filter((i) => i.product_id !== product_id)); },
    clear()   { localStorage.removeItem(KEY); },
    getTotal(){ return getAll().reduce((s, i) => s + i.harga * i.jumlah, 0); },
    isEmpty() { return getAll().length === 0; },
  };
})();

/* ── Cart badge updater ─────────────────────────────────────────────────── */
function updateCartBadge() {
  const badge = document.getElementById('cart-count-badge');
  if (!badge) return;
  const count = Cart.getAll().reduce((s, i) => s + i.jumlah, 0);
  badge.textContent = count;
  badge.classList.toggle('visible', count > 0);
}

/* ── Currency formatter (IDR) ───────────────────────────────────────────── */
function formatRupiah(amount) {
  return new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(amount);
}

/* ── Floating "Kembali ke Panel Admin" untuk sesi admin ────────────────── */
function injectAdminFab() {
  if (!window.Auth || !window.Auth.isAdmin || !Auth.isAdmin()) return;
  if (document.getElementById('fab-admin')) return;

  const fab = document.createElement('a');
  fab.id = 'fab-admin';
  fab.href = 'admin.html';
  fab.textContent = '⚙ PANEL ADMIN';
  fab.style.cssText = [
    'position:fixed', 'bottom:24px', 'right:24px', 'z-index:9999',
    'background:#1A2845', 'color:#C9913A', 'padding:12px 20px',
    'border-radius:4px', 'font-family:var(--f-display)', 'font-size:.85rem',
    'letter-spacing:.07em', 'text-decoration:none', 'box-shadow:0 4px 14px rgba(0,0,0,.35)',
    'border:2px solid #C9913A',
  ].join(';');
  document.body.appendChild(fab);
}
