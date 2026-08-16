/* admin.js — Logika halaman Admin Panel */

Auth.requireAdmin();
Auth.renderUserInfo();

let eventCache = [];
let activeOrdersCache = [];
let archivedOrdersCache = [];
let salesAnalyticsCache = { totals: { total_orders: 0, total_tickets: 0, total_revenue: 0 }, categories: [], events: [], products: [] };
let scanDashboardCache = { totals: { total_checkins: 0, unique_tickets: 0, buyer_count: 0, total_revenue: 0 }, summaries: [], categories: [], scans: [], viewer: null };
let archivedScanDashboardCache = [];
let eventEditOnly = false;
const collapsedArchiveFolders = new Set();
const selectedArchiveEventIds = new Set();
const paginationState = {
  orders: { page: 1, pageSize: 10 },
  archive: { page: 1, pageSize: 5 },
};

const ORDER_TRANSITIONS = {
  DRAFT: [['CONFIRMED', 'ab-confirm', 'Konfirmasi Pembayaran'], ['CANCELLED', 'ab-cancel', 'Batalkan']],
  CONFIRMED: [['COMPLETED', 'ab-complete', 'Tandai Selesai'], ['CANCELLED', 'ab-cancel', 'Batalkan']],
  COMPLETED: [],
  CANCELLED: [],
};

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-pane').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${tab}`).classList.add('active');
    if (tab === 'produk') loadProducts();
    if (tab === 'pesanan') loadOrders();
    if (tab === 'arsip') loadArchiveOrders();
    if (tab === 'scanner') loadScannerDashboard();
  });
});

function showAlert(elId, msg, type = 'ok') {
  const el = document.getElementById(elId);
  if (!el) return;
  el.innerHTML = `<div class="a-alert a-${type}">${msg}</div>`;
  setTimeout(() => { el.innerHTML = ''; }, 4000);
}

function formatAdminDate(value) {
  if (!value) return '';
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toISOString().slice(0, 10);
}

function formatAdminDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (num) => String(num).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatAdminEventTime(value, zonaWaktu = 'WIB') {
  if (!value) return 'Jam belum diatur';
  return `${value} ${zonaWaktu || 'WIB'}`;
}

function formatNullableDateTime(value) {
  if (!value) return '—';
  return new Date(value).toLocaleString('id-ID');
}

function getProductSalesRow(productId) {
  return salesAnalyticsCache.products.find((item) => item.product_id === productId)
    || { total_tickets: 0, total_revenue: 0, total_orders: 0 };
}

function renderProductAnalyticsSummary() {
  const metricsEl = document.getElementById('product-analytics-summary');
  const categoryBody = document.getElementById('product-analytics-category-body');
  if (!metricsEl || !categoryBody) return;

  metricsEl.innerHTML = `
    <div class="metric-card">
      <div class="metric-label">Total Order Sukses</div>
      <div class="metric-value">${salesAnalyticsCache.totals.total_orders || 0}</div>
      <div class="metric-sub">Order terbayar dan tervalidasi</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Total Tiket Terjual</div>
      <div class="metric-value">${salesAnalyticsCache.totals.total_tickets || 0}</div>
      <div class="metric-sub">Akumulasi semua kategori tiket</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Total Omzet</div>
      <div class="metric-value">${formatRupiah(salesAnalyticsCache.totals.total_revenue || 0)}</div>
      <div class="metric-sub">Keseluruhan penjualan tiket</div>
    </div>
  `;

  if (!salesAnalyticsCache.categories.length) {
    categoryBody.innerHTML = '<tr><td colspan="4" class="tbl-empty">Belum ada data omzet tiket.</td></tr>';
    return;
  }

  categoryBody.innerHTML = salesAnalyticsCache.categories.map((category) => `
    <tr>
      <td>${category.category_label}</td>
      <td>${category.total_tickets}</td>
      <td>${category.total_orders}</td>
      <td>${formatRupiah(category.total_revenue)}</td>
    </tr>
  `).join('');
}

function getSalesDateFilters() {
  return {
    purchaseDateFrom: document.getElementById('filter-sales-date-from')?.value || '',
    purchaseDateTo: document.getElementById('filter-sales-date-to')?.value || '',
  };
}

function getLifecycleLabel(product) {
  switch (product.sales_state) {
    case 'UPCOMING': return 'SEGERA DIJUAL';
    case 'ON_SALE': return 'SEDANG DIJUAL';
    case 'ENDED': return 'BERAKHIR';
    case 'ARCHIVED': return 'DIARSIPKAN';
    default: return 'DRAFT';
  }
}

function setEventFieldMode(readOnly) {
  ['p-event-name', 'p-status', 'p-tanggal', 'p-waktu', 'p-zona-waktu', 'p-sales-start', 'p-sales-end', 'p-venue', 'p-gate-info'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (el.tagName === 'SELECT') el.disabled = readOnly;
    else el.readOnly = readOnly;
  });
}

function setCategoryFieldMode(disabled) {
  ['p-nama', 'p-kategori', 'p-harga', 'p-stok', 'p-deskripsi'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.disabled = disabled;
    if (disabled) el.value = '';
  });
}

function populateEventSelector(events) {
  const select = document.getElementById('p-existing-event');
  if (!select) return;

  const currentValue = select.value;
  select.innerHTML = '<option value="">Event baru / isi manual</option>';
  events.forEach((event) => {
    const option = document.createElement('option');
    option.value = event.id;
    option.textContent = `${event.nama_event} — ${event.tanggal || 'Tanpa tanggal'} — ${event.venue || 'Tanpa venue'}`;
    select.appendChild(option);
  });
  select.value = events.some((event) => event.id === currentValue) ? currentValue : '';
}

async function loadEvents() {
  const res = await Api.getEvents();
  if (!res.success) return;
  eventCache = res.data || [];
  populateEventSelector(eventCache);
}

function applySelectedEvent(eventId) {
  document.getElementById('selected-event-id').value = eventId || '';
  if (!eventId) {
    setEventFieldMode(false);
    return;
  }

  const event = eventCache.find((item) => item.id === eventId);
  if (!event) {
    setEventFieldMode(false);
    return;
  }

  document.getElementById('p-event-name').value = event.nama_event || '';
  document.getElementById('p-status').value = event.status || 'DRAFT';
  document.getElementById('p-tanggal').value = formatAdminDate(event.tanggal);
  document.getElementById('p-waktu').value = event.waktu || '';
  document.getElementById('p-zona-waktu').value = event.zona_waktu || 'WIB';
  document.getElementById('p-sales-start').value = formatAdminDateTime(event.sales_start_at);
  document.getElementById('p-sales-end').value = formatAdminDateTime(event.sales_end_at);
  document.getElementById('p-venue').value = event.venue || '';
  document.getElementById('p-gate-info').value = event.gate_info || '';
  setEventFieldMode(true);
}

function prepareFormForNewTicket() {
  eventEditOnly = false;
  setCategoryFieldMode(false);
  setEventFieldMode(Boolean(document.getElementById('selected-event-id').value));
}

function useEventForNewCategory(eventId) {
  resetProdukForm();
  document.getElementById('p-existing-event').value = eventId;
  applySelectedEvent(eventId);
  prepareFormForNewTicket();
  document.getElementById('form-produk-title').textContent = '➕ TAMBAH KATEGORI TIKET KE EVENT';
  document.getElementById('btn-simpan').textContent = 'SIMPAN KATEGORI';
  document.getElementById('btn-batal-edit').style.display = 'inline';
  document.getElementById('p-nama').focus();
  document.getElementById('tab-produk').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function editEventGroup(eventId) {
  resetProdukForm();
  document.getElementById('p-existing-event').value = eventId;
  applySelectedEvent(eventId);
  eventEditOnly = true;
  setEventFieldMode(false);
  setCategoryFieldMode(true);
  document.getElementById('form-produk-title').textContent = '✏️ EDIT EVENT';
  document.getElementById('btn-simpan').textContent = 'SIMPAN EVENT';
  document.getElementById('btn-batal-edit').style.display = 'inline';
  document.getElementById('p-event-name').focus();
}

async function archiveEventGroup(eventId, eventName) {
  if (!eventId) {
    showAlert('alert-produk-tbl', 'Event ini belum memiliki ID event terpisah untuk diarsipkan.', 'err');
    return;
  }
  if (!confirm(`Arsipkan event "${eventName}" beserta seluruh riwayat pesanan terkait?`)) return;

  const res = await Api.deleteEvent(eventId);
  if (res.success) {
    showAlert('alert-produk-tbl', `Event "${eventName}" berhasil dipindahkan ke arsip.`);
    await loadEvents();
    loadProducts();
  } else {
    showAlert('alert-produk-tbl', res.message || 'Gagal mengarsipkan event.', 'err');
  }
}

function groupProductsByEvent(products) {
  const groups = new Map();
  products.forEach((product) => {
    const eventKey = product.event_id || [product.nama_event || product.nama_produk, product.tanggal || '', product.waktu || '', product.zona_waktu || 'WIB', product.venue || ''].join('||');
    if (!groups.has(eventKey)) {
      groups.set(eventKey, {
        key: eventKey,
        event_id: product.event_id || '',
        nama_event: product.nama_event || product.nama_produk,
        tanggal: product.tanggal || '',
        waktu: product.waktu || '',
        zona_waktu: product.zona_waktu || 'WIB',
        venue: product.venue || '',
        categories: [],
      });
    }
    groups.get(eventKey).categories.push(product);
  });

  return Array.from(groups.values()).sort((a, b) => {
    const eventCompare = String(a.nama_event).localeCompare(String(b.nama_event), 'id');
    if (eventCompare !== 0) return eventCompare;
    return String(a.tanggal).localeCompare(String(b.tanggal), 'id');
  });
}

function buildEventSummary(group) {
  const totalStock = group.categories.reduce((sum, product) => sum + Number(product.stok || 0), 0);
  const draftCount = group.categories.filter((product) => product.status === 'DRAFT').length;
  const onSaleCount = group.categories.filter((product) => product.sales_state === 'ON_SALE').length;
  const soldTickets = group.categories.reduce((sum, product) => sum + Number(getProductSalesRow(product.id).total_tickets || 0), 0);
  const totalRevenue = group.categories.reduce((sum, product) => sum + Number(getProductSalesRow(product.id).total_revenue || 0), 0);
  return { totalStock, draftCount, onSaleCount, soldTickets, totalRevenue };
}

function renderEventGroup(group) {
  const summary = buildEventSummary(group);
  return `
    <section class="event-group">
      <div class="event-group-head">
        <div>
          <div class="event-group-title">${group.nama_event}</div>
          <div class="event-group-meta">
            <span>📅 ${group.tanggal || 'Tanggal belum diatur'}</span>
            <span>🕒 ${formatAdminEventTime(group.waktu, group.zona_waktu)}</span>
            <span>📍 ${group.venue || 'Venue belum diatur'}</span>
          </div>
        </div>
        <div>
          <div class="event-group-chiprow">
            <span class="event-chip">${group.categories.length} kategori</span>
            <span class="event-chip">${summary.totalStock} stok total</span>
            <span class="event-chip">${summary.soldTickets} tiket terjual</span>
            <span class="event-chip">${formatRupiah(summary.totalRevenue)}</span>
            <span class="event-chip">${summary.onSaleCount} aktif dijual</span>
            ${summary.draftCount ? `<span class="event-chip">${summary.draftCount} draft</span>` : ''}
          </div>
          <div class="event-group-actions">
            <button class="btn btn-gold btn-sm" onclick="useEventForNewCategory('${group.event_id || ''}')">+ TAMBAH KATEGORI</button>
            <button class="btn btn-outline btn-sm" onclick="editEventGroup('${group.event_id || ''}')">EDIT EVENT</button>
            <button class="btn btn-danger btn-sm" onclick="archiveEventGroup('${group.event_id || ''}', '${group.nama_event.replace(/'/g, "\\'")}')">ARSIPKAN EVENT</button>
          </div>
        </div>
      </div>
      <div class="event-group-body category-table-wrap">
        <table class="category-table">
          <thead>
            <tr>
              <th>ID</th>
              <th>Paket Tiket</th>
              <th>Kategori</th>
              <th>Status</th>
              <th>Periode Jual</th>
              <th>Harga</th>
              <th>Stok</th>
              <th>Terjual</th>
              <th>Omzet</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${group.categories.map((p) => {
              const salesRow = getProductSalesRow(p.id);
              return `
              <tr>
                <td><code style="font-size:.73rem;color:var(--c-faded)">${p.id}</code></td>
                <td>
                  <span class="category-name">${p.nama_produk}</span>
                  <span class="category-desc">${p.deskripsi || 'Tanpa deskripsi'}</span>
                </td>
                <td>${p.kategori || '—'}</td>
                <td>
                  <span class="s-badge s-${p.status}">${p.status || 'DRAFT'}</span>
                  <span class="s-badge s-${p.sales_state}" style="margin-left:4px">${getLifecycleLabel(p)}</span>
                </td>
                <td>${p.sales_start_at ? new Date(p.sales_start_at).toLocaleString('id-ID') : '—'}<br><small style="color:var(--c-faded)">${p.sales_end_at ? 's/d ' + new Date(p.sales_end_at).toLocaleString('id-ID') : '—'}</small></td>
                <td>${formatRupiah(p.harga)}</td>
                <td><strong style="${p.stok === 0 ? 'color:var(--c-err)' : ''}">${p.stok}</strong></td>
                <td>${salesRow.total_tickets || 0}</td>
                <td>${formatRupiah(salesRow.total_revenue || 0)}</td>
                <td>
                  <button class="ab ab-edit" onclick="editProduct('${p.id}')">Edit</button>
                  <button class="ab ab-delete" onclick="deleteProduct('${p.id}', '${p.nama_produk.replace(/'/g, "\\'")}')">Hapus</button>
                </td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </section>`;
}

function matchesDate(value, filterDate) {
  if (!filterDate) return true;
  return String(value).slice(0, 10) === filterDate;
}

function matchesDateRange(value, fromDate, toDate) {
  if (!fromDate && !toDate) return true;
  if (!value) return false;
  const normalized = String(value).slice(0, 10);
  if (fromDate && normalized < fromDate) return false;
  if (toDate && normalized > toDate) return false;
  return true;
}

function paginateItems(items, stateKey) {
  const state = paginationState[stateKey];
  const total = items.length;
  const pageSize = state.pageSize === 'all' ? total || 1 : Number(state.pageSize || 10);
  const totalPages = state.pageSize === 'all' ? 1 : Math.max(1, Math.ceil(total / pageSize));
  state.page = Math.min(Math.max(1, state.page), totalPages);
  const start = state.pageSize === 'all' ? 0 : (state.page - 1) * pageSize;
  const paged = state.pageSize === 'all' ? items : items.slice(start, start + pageSize);
  return { paged, total, totalPages, page: state.page };
}

function renderPaginationMeta(metaId, buttonPrevId, buttonNextId, total, page, totalPages, visibleCount = total) {
  const metaEl = document.getElementById(metaId);
  if (metaEl) metaEl.textContent = total ? `Menampilkan ${visibleCount} dari ${total} data • halaman ${page} dari ${totalPages}` : 'Tidak ada data';
  const prevBtn = document.getElementById(buttonPrevId);
  const nextBtn = document.getElementById(buttonNextId);
  if (prevBtn) prevBtn.disabled = page <= 1;
  if (nextBtn) nextBtn.disabled = page >= totalPages;
}

function renderScannerDashboard() {
  const metricsEl = document.getElementById('scanner-overview-metrics');
  const summaryEl = document.getElementById('scanner-event-summary');
  const categoryBody = document.getElementById('scanner-category-body');
  const historyBody = document.getElementById('scanner-history-body');
  const eventSelect = document.getElementById('filter-scan-event');
  if (!metricsEl || !summaryEl || !categoryBody || !historyBody || !eventSelect) return;

  const selectedValue = eventSelect.value;
  eventSelect.innerHTML = '<option value="">Semua event</option>';
  scanDashboardCache.summaries.forEach((summary) => {
    const option = document.createElement('option');
    option.value = summary.event_id || summary.event_key;
    option.textContent = `${summary.event_name} (${summary.unique_tickets} tiket)`;
    eventSelect.appendChild(option);
  });
  eventSelect.value = scanDashboardCache.summaries.some((summary) => (summary.event_id || summary.event_key) === selectedValue) ? selectedValue : '';

  metricsEl.innerHTML = `
    <div class="metric-card">
      <div class="metric-label">Total Scan</div>
      <div class="metric-value">${scanDashboardCache.totals.total_checkins || 0}</div>
      <div class="metric-sub">Keseluruhan aktivitas pemindaian</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Tiket Masuk</div>
      <div class="metric-value">${scanDashboardCache.totals.unique_tickets || 0}</div>
      <div class="metric-sub">Tiket unik yang berhasil check-in</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Pembeli Terlayani</div>
      <div class="metric-value">${scanDashboardCache.totals.buyer_count || 0}</div>
      <div class="metric-sub">Jumlah pesanan/buyer yang sudah hadir</div>
    </div>
    <div class="metric-card">
      <div class="metric-label">Omzet Tiket Terscan</div>
      <div class="metric-value">${formatRupiah(scanDashboardCache.totals.total_revenue || 0)}</div>
      <div class="metric-sub">Akumulasi nilai tiket yang masuk</div>
    </div>
  `;

  if (!scanDashboardCache.summaries.length) {
    summaryEl.innerHTML = '<div class="event-empty">Belum ada event yang memiliki riwayat check-in.</div>';
  } else {
    summaryEl.innerHTML = scanDashboardCache.summaries.map((summary) => `
      <article class="scan-event-card">
        <h3>${summary.event_name}</h3>
        <p><strong>${summary.unique_tickets}</strong> tiket unik masuk • <strong>${summary.buyer_count}</strong> pembeli</p>
        <p>Total scan: ${summary.total_checkins}</p>
        <p>Omzet terscan: ${formatRupiah(summary.total_revenue || 0)}</p>
        <p>Scan terakhir: ${formatNullableDateTime(summary.last_scanned_at)}</p>
        <div class="event-group-actions">
          <button class="btn btn-outline btn-sm" onclick="archiveScanHistoryEvent('${(summary.event_id || summary.event_key).replace(/'/g, "\\'")}', '${summary.event_name.replace(/'/g, "\\'")}')">Arsipkan Riwayat</button>
        </div>
      </article>
    `).join('');
  }

  if (!scanDashboardCache.categories.length) {
    categoryBody.innerHTML = '<tr><td colspan="4" class="tbl-empty">Belum ada kategori tiket yang terscan.</td></tr>';
  } else {
    categoryBody.innerHTML = scanDashboardCache.categories.map((category) => `
      <tr>
        <td>${category.category_label}</td>
        <td>${category.total_checkins}</td>
        <td>${category.unique_tickets}</td>
        <td>${formatRupiah(category.total_revenue)}</td>
      </tr>
    `).join('');
  }

  if (!scanDashboardCache.scans.length) {
    historyBody.innerHTML = '<tr><td colspan="8" class="tbl-empty">Belum ada history check-in untuk filter ini.</td></tr>';
  } else {
    historyBody.innerHTML = scanDashboardCache.scans.map((scan) => `
      <tr>
        <td>${scan.event_name}</td>
        <td>${scan.buyer_name}<br><small style="color:var(--c-faded)">${scan.buyer_email || '—'}</small></td>
        <td><code>${scan.ticket_id}</code></td>
        <td>${scan.category_label}</td>
        <td>${formatRupiah(scan.ticket_price || 0)}</td>
        <td><code>${String(scan.order_id || '').substring(0, 8)}…</code></td>
        <td>${formatNullableDateTime(scan.first_scanned_at)}<br><small style="color:var(--c-faded)">${scan.scan_count || 0} scan</small></td>
        <td>${scan.first_scanned_by || '—'}</td>
      </tr>
    `).join('');
  }
}

function renderArchivedScanDashboard() {
  const container = document.getElementById('scanner-archive-summary');
  if (!container) return;

  if (!archivedScanDashboardCache.length) {
    container.innerHTML = '<div class="event-empty">Belum ada arsip riwayat check-in event.</div>';
    return;
  }

  container.innerHTML = archivedScanDashboardCache.map((summary) => `
    <article class="scan-event-card">
      <h3>${summary.event_name}</h3>
      <p>${summary.total_checkins} riwayat scan diarsipkan</p>
      <p>Diarsipkan: ${formatNullableDateTime(summary.archived_at)}</p>
      <div class="event-group-actions">
        <button class="btn btn-gold btn-sm" onclick="restoreArchivedScanHistoryEvent('${(summary.event_id || summary.event_key).replace(/'/g, "\\'")}')">Pulihkan Arsip</button>
      </div>
    </article>
  `).join('');
}

function toCsvCell(value) {
  const safe = String(value ?? '').replace(/"/g, '""');
  return `"${safe}"`;
}

function downloadCsv(filename, rows) {
  const csv = rows.map((row) => row.map(toCsvCell).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function exportScannerHistoryCsv() {
  const rows = [
    ['Event', 'Nama Pemilik Tiket', 'Email Penerima Tiket', 'ID Tiket', 'Kategori', 'Harga Tiket', 'ID Pesanan', 'Scan Pertama', 'Jumlah Scan', 'Petugas Scanner'],
    ...scanDashboardCache.scans.map((scan) => [
      scan.event_name,
      scan.buyer_name || '—',
      scan.buyer_email || '—',
      scan.ticket_id,
      scan.category_label,
      scan.ticket_price || 0,
      scan.order_id,
      formatNullableDateTime(scan.first_scanned_at),
      scan.scan_count || 0,
      scan.first_scanned_by || '—',
    ]),
  ];
  downloadCsv('riwayat-checkin.csv', rows);
}

function exportSalesAnalyticsCsv() {
  const rows = [
    ['Ringkasan Omzet', 'Nilai'],
    ['Total Order Sukses', salesAnalyticsCache.totals.total_orders || 0],
    ['Total Tiket Terjual', salesAnalyticsCache.totals.total_tickets || 0],
    ['Total Omzet Penjualan', salesAnalyticsCache.totals.total_revenue || 0],
    [],
    ['Kategori Tiket', 'Tiket Terjual', 'Jumlah Order', 'Omzet'],
    ...salesAnalyticsCache.categories.map((category) => [
      category.category_label,
      category.total_tickets,
      category.total_orders,
      category.total_revenue,
    ]),
    [],
    ['Paket Tiket', 'Event', 'Kategori', 'Harga Satuan', 'Tiket Terjual', 'Jumlah Order', 'Omzet'],
    ...salesAnalyticsCache.products.map((product) => [
      product.product_name,
      product.event_name,
      product.category_label,
      product.unit_price,
      product.total_tickets,
      product.total_orders,
      product.total_revenue,
    ]),
    [],
    ['ID Pesanan', 'Nama Pemilik Tiket', 'Email Penerima Tiket', 'Event', 'Paket Tiket', 'Kategori', 'Harga Satuan', 'Jumlah Tiket', 'Total Omzet', 'Tanggal Order'],
    ...(salesAnalyticsCache.orders || []).map((order) => [
      order.order_id,
      order.buyer_name || '—',
      order.buyer_email || '—',
      order.event_name || '—',
      order.product_name || '—',
      order.category_label || '—',
      order.unit_price || 0,
      order.total_tickets || 0,
      order.total_revenue || 0,
      formatNullableDateTime(order.created_at),
    ]),
  ];
  downloadCsv('omzet-tiket.csv', rows);
}

function updateArchiveSelectionBadge() {
  const badge = document.getElementById('archive-selection-count');
  if (!badge) return;
  const count = selectedArchiveEventIds.size;
  badge.textContent = `${count} dipilih`;
  badge.style.display = count ? 'inline-flex' : 'none';
}

function filterOrdersData(orders, { eventInputId, buyerInputId, eventDateId, purchaseDateId, paymentStatusId }) {
  const eventTerm = (document.getElementById(eventInputId)?.value || '').trim().toLowerCase();
  const buyerTerm = (document.getElementById(buyerInputId)?.value || '').trim().toLowerCase();
  const eventDateFrom = document.getElementById(`${eventDateId}-from`)?.value || '';
  const eventDateTo = document.getElementById(`${eventDateId}-to`)?.value || '';
  const purchaseDateFrom = document.getElementById(`${purchaseDateId}-from`)?.value || '';
  const purchaseDateTo = document.getElementById(`${purchaseDateId}-to`)?.value || '';
  const paymentStatus = document.getElementById(paymentStatusId)?.value || '';

  return orders.filter((order) => {
    const haystack = `${order.nama_event || ''} ${order.nama_produk || ''}`.toLowerCase();
    const matchesEvent = !eventTerm || haystack.includes(eventTerm);
    const buyerHaystack = `${order.nama_pembeli || ''} ${order.email || ''}`.toLowerCase();
    const matchesBuyer = !buyerTerm || buyerHaystack.includes(buyerTerm);
    const matchesEventDate = matchesDateRange(order.tanggal, eventDateFrom, eventDateTo);
    const matchesPurchaseDate = matchesDateRange(order.created_at, purchaseDateFrom, purchaseDateTo);
    const matchesPaymentStatus = !paymentStatus || (order.payment_verification_status || '') === paymentStatus;
    return matchesEvent && matchesBuyer && matchesEventDate && matchesPurchaseDate && matchesPaymentStatus;
  });
}

function renderActiveOrdersTable(orders) {
  const tbody = document.getElementById('tbody-pesanan');
  if (!orders.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="tbl-empty">Tidak ada pesanan yang cocok dengan filter.</td></tr>';
    return;
  }

  tbody.innerHTML = orders.map((o) => {
    const btns = (ORDER_TRANSITIONS[o.status] || [])
      .map(([status, cls, label]) => `<button class="ab ${cls}" onclick="changeStatus('${o.id}','${status}','${label}')">${label}</button>`)
      .join('') || '<span style="color:#aaa;font-size:.8rem">—</span>';
    const proofBtn = o.payment_proof
      ? `<button class="ab ab-proof" onclick="viewProof('${o.id}')" title="Lihat Bukti Pembayaran">🖼 Bukti</button>`
      : '<span style="color:#bbb;font-size:.75rem">Belum ada</span>';

    return `
      <tr>
        <td title="${o.id}"><code style="font-size:.72rem;color:var(--c-faded)">${o.id.substring(0, 8)}…</code></td>
        <td>${o.nama_pembeli}<br><small style="color:var(--c-faded)">${o.email}</small></td>
        <td><strong>${o.nama_event || o.nama_produk}</strong><br><small style="color:var(--c-faded)">${o.nama_produk} · ${o.kategori || ''}</small></td>
        <td style="text-align:center">${o.jumlah}</td>
        <td>${formatRupiah(o.total_harga)}</td>
        <td><span class="s-badge s-${o.status}">${o.status}</span><br><small style="color:var(--c-faded)">${o.payment_verification_status || '—'}</small></td>
        <td>${btns}</td>
        <td>${proofBtn}</td>
      </tr>`;
  }).join('');
}

function groupArchivedOrdersByEvent(orders) {
  const groups = new Map();
  orders.forEach((order) => {
    const key = order.event_id || [order.nama_event, order.tanggal, order.venue].join('||');
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        event_id: order.event_id || '',
        nama_event: order.nama_event || order.nama_produk,
        tanggal: order.tanggal || '',
        venue: order.venue || '',
        orders: [],
      });
    }
    groups.get(key).orders.push(order);
  });
  return Array.from(groups.values()).sort((a, b) => String(a.nama_event).localeCompare(String(b.nama_event), 'id'));
}

function renderArchiveFolders(folders) {
  const container = document.getElementById('archive-folders-container');
  if (!folders.length) {
    container.innerHTML = '<div class="event-empty">Tidak ada arsip yang cocok dengan filter.</div>';
    return;
  }

  container.innerHTML = folders.map((group) => `
    <section class="archive-folder">
      <div class="archive-folder-head">
        <div>
          <div class="archive-folder-title">${group.nama_event}</div>
          <div class="archive-folder-meta">
            <span>📅 ${group.tanggal || 'Tanggal tidak tersedia'}</span>
            <span>📍 ${group.venue || 'Venue tidak tersedia'}</span>
            <span>${group.orders.length} riwayat</span>
          </div>
        </div>
        <div class="event-group-actions">
          <label class="event-chip" style="cursor:pointer"><input type="checkbox" ${selectedArchiveEventIds.has(group.event_id || group.key) ? 'checked' : ''} onchange="toggleArchiveSelection('${group.event_id || ''}', '${group.key.replace(/'/g, "\\'")}')" style="margin-right:6px">Pilih</label>
          <button class="btn btn-outline btn-sm" onclick="toggleArchiveFolder('${group.key.replace(/'/g, "\\'")}')">${collapsedArchiveFolders.has(group.key) ? 'BUKA' : 'TUTUP'}</button>
          ${group.event_id ? `<button class="btn btn-gold btn-sm" onclick="restoreArchivedEvent('${group.event_id}', '${group.nama_event.replace(/'/g, "\\'")}')">Pulihkan Event</button>` : ''}
          <button class="btn btn-danger btn-sm" onclick="deleteArchiveEventFolder('${group.event_id || ''}', '${group.key.replace(/'/g, "\\'")}', '${group.nama_event.replace(/'/g, "\\'")}')">Hapus Drive Event</button>
        </div>
      </div>
      <div class="archive-folder-body category-table-wrap" style="display:${collapsedArchiveFolders.has(group.key) ? 'none' : 'block'}">
        <table class="category-table">
          <thead>
            <tr>
              <th>ID Riwayat</th>
              <th>Pembeli</th>
              <th>Paket</th>
              <th>Qty</th>
              <th>Total</th>
              <th>Alasan Arsip</th>
              <th>Diarsipkan</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            ${group.orders.map((o) => `
              <tr>
                <td><code style="font-size:.72rem;color:var(--c-faded)">${o.id.substring(0, 8)}…</code></td>
                <td>${o.nama_pembeli}<br><small style="color:var(--c-faded)">${o.email}</small></td>
                <td>${o.nama_produk}<br><small style="color:var(--c-faded)">${o.kategori || ''}</small></td>
                <td style="text-align:center">${o.jumlah}</td>
                <td>${formatRupiah(o.total_harga)}</td>
                <td>${o.archive_reason || '—'}</td>
                <td>${o.archived_at ? new Date(o.archived_at).toLocaleString('id-ID') : '—'}<br><small style="color:var(--c-faded)">${o.payment_verification_status || '—'}</small></td>
                <td><button class="ab ab-delete" onclick="deleteArchiveOrder('${o.id}')">Hapus Permanen</button></td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
    </section>`).join('');
}

function toggleArchiveSelection(eventId, fallbackKey) {
  const key = eventId || fallbackKey;
  if (selectedArchiveEventIds.has(key)) selectedArchiveEventIds.delete(key);
  else selectedArchiveEventIds.add(key);
  updateArchiveSelectionBadge();
}

function toggleArchiveFolder(folderKey) {
  if (collapsedArchiveFolders.has(folderKey)) collapsedArchiveFolders.delete(folderKey);
  else collapsedArchiveFolders.add(folderKey);
  renderArchiveFromCache();
}

async function restoreArchivedEvent(eventId, eventName) {
  if (!confirm(`Pulihkan event "${eventName}" dari arsip?`)) return;
  const res = await Api.restoreEvent(eventId);
  if (res.success) {
    showAlert('alert-arsip', `Event "${eventName}" berhasil dipulihkan dari arsip.`);
    await loadEvents();
    loadArchiveOrders();
    loadProducts();
  } else {
    showAlert('alert-arsip', res.message || 'Gagal memulihkan event dari arsip.', 'err');
  }
}

async function restoreSelectedArchiveEvents() {
  const selectedIds = Array.from(selectedArchiveEventIds).filter((id) => id && !id.includes('||'));
  if (!selectedIds.length) {
    showAlert('alert-arsip', 'Pilih minimal satu event arsip yang memiliki ID event untuk dipulihkan.', 'err');
    return;
  }
  if (!confirm(`Pulihkan ${selectedIds.length} event terpilih dari arsip?`)) return;
  const res = await Api.restoreEventsBulk(selectedIds);
  if (res.success) {
    selectedArchiveEventIds.clear();
    updateArchiveSelectionBadge();
    showAlert('alert-arsip', `${selectedIds.length} event berhasil dipulihkan dari arsip.`);
    await loadEvents();
    loadArchiveOrders();
    loadProducts();
  } else {
    showAlert('alert-arsip', res.message || 'Gagal memulihkan event terpilih.', 'err');
  }
}

async function loadProducts() {
  const container = document.getElementById('event-groups-container');
  container.innerHTML = '<div class="event-empty">Memuat data event…</div>';

  const [res, analytics] = await Promise.all([
    Api.getProducts(),
    Api.getOrderAnalytics(getSalesDateFilters()).catch(() => ({ success: false })),
  ]);

  if (!res.success) {
    container.innerHTML = '<div class="event-empty">Gagal memuat data event.</div>';
    return;
  }
  salesAnalyticsCache = analytics.success
    ? analytics.data
    : { totals: { total_orders: 0, total_tickets: 0, total_revenue: 0 }, categories: [], events: [], products: [] };
  renderProductAnalyticsSummary();
  if (!res.data.length) {
    container.innerHTML = '<div class="event-empty">Belum ada event atau kategori tiket.</div>';
    return;
  }

  const groups = groupProductsByEvent(res.data);
  container.innerHTML = groups.map(renderEventGroup).join('');
}

async function loadScannerDashboard() {
  const alertEl = document.getElementById('alert-scanner-admin');
  if (alertEl) alertEl.innerHTML = '';
  const limit = document.getElementById('filter-scan-limit')?.value || '25';
  const eventId = document.getElementById('filter-scan-event')?.value || '';
  const scanDateFrom = document.getElementById('filter-scan-date-from')?.value || '';
  const scanDateTo = document.getElementById('filter-scan-date-to')?.value || '';

  const [res, archived] = await Promise.all([
    Api.getScanHistory({ eventId, limit, scanDateFrom, scanDateTo }),
    Api.getArchivedScanHistory().catch(() => ({ success: false, data: [] })),
  ]);
  if (!res.success) {
    showAlert('alert-scanner-admin', res.message || 'Gagal memuat dashboard check-in.', 'err');
    return;
  }

  scanDashboardCache = res.data || { totals: {}, summaries: [], categories: [], scans: [] };
  archivedScanDashboardCache = archived.success ? (archived.data || []) : [];
  renderScannerDashboard();
  renderArchivedScanDashboard();
}

async function archiveScanHistoryEvent(eventKey, eventName) {
  if (!confirm(`Arsipkan riwayat check-in untuk event "${eventName}"?`)) return;
  const res = await Api.archiveScanEvent(eventKey);
  if (!res.success) {
    showAlert('alert-scanner-admin', res.message || 'Gagal mengarsipkan riwayat check-in.', 'err');
    return;
  }
  showAlert('alert-scanner-admin', `Riwayat check-in event "${eventName}" berhasil diarsipkan.`);
  loadScannerDashboard();
}

async function restoreArchivedScanHistoryEvent(eventKey) {
  const res = await Api.restoreScanEvent(eventKey);
  if (!res.success) {
    showAlert('alert-scanner-admin', res.message || 'Gagal memulihkan arsip check-in.', 'err');
    return;
  }
  showAlert('alert-scanner-admin', 'Arsip check-in event berhasil dipulihkan.');
  loadScannerDashboard();
}

async function editProduct(id) {
  const res = await Api.getProduct(id);
  if (!res.success) return;
  const p = res.data;

  eventEditOnly = false;
  document.getElementById('edit-product-id').value = p.id;
  document.getElementById('selected-event-id').value = p.event_id || '';
  document.getElementById('p-existing-event').value = p.event_id || '';
  document.getElementById('p-event-name').value = p.nama_event || p.nama_produk;
  document.getElementById('p-nama').value = p.nama_produk;
  document.getElementById('p-kategori').value = p.kategori || '';
  document.getElementById('p-status').value = p.status || 'DRAFT';
  document.getElementById('p-harga').value = p.harga;
  document.getElementById('p-stok').value = p.stok;
  document.getElementById('p-tanggal').value = formatAdminDate(p.tanggal);
  document.getElementById('p-waktu').value = p.waktu || '';
  document.getElementById('p-zona-waktu').value = p.zona_waktu || 'WIB';
  document.getElementById('p-sales-start').value = formatAdminDateTime(p.sales_start_at);
  document.getElementById('p-sales-end').value = formatAdminDateTime(p.sales_end_at);
  document.getElementById('p-venue').value = p.venue || '';
  document.getElementById('p-gate-info').value = p.gate_info || '';
  document.getElementById('p-deskripsi').value = p.deskripsi || '';
  setEventFieldMode(false);
  setCategoryFieldMode(false);

  document.getElementById('form-produk-title').textContent = '✏️ EDIT TIKET';
  document.getElementById('btn-simpan').textContent = 'SIMPAN PERUBAHAN';
  document.getElementById('btn-batal-edit').style.display = 'inline';
  document.getElementById('p-nama').scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function deleteProduct(id, nama) {
  if (!confirm(`Hapus tiket "${nama}"?\nTindakan ini tidak dapat dibatalkan.`)) return;
  const res = await Api.deleteProduct(id);
  if (res.success) {
    showAlert('alert-produk-tbl', `Tiket "${nama}" berhasil dihapus.`);
    await loadEvents();
    loadProducts();
  } else {
    showAlert('alert-produk-tbl', res.message || 'Gagal menghapus tiket.', 'err');
  }
}

function resetProdukForm() {
  document.getElementById('form-produk').reset();
  document.getElementById('edit-product-id').value = '';
  document.getElementById('selected-event-id').value = '';
  document.getElementById('p-existing-event').value = '';
  document.getElementById('form-produk-title').textContent = '➕ TAMBAH TIKET BARU';
  document.getElementById('btn-simpan').textContent = 'SIMPAN';
  document.getElementById('btn-batal-edit').style.display = 'none';
  eventEditOnly = false;
  setEventFieldMode(false);
  setCategoryFieldMode(false);
}

document.getElementById('btn-batal-edit').addEventListener('click', resetProdukForm);
document.getElementById('p-existing-event').addEventListener('change', (e) => {
  const eventId = e.target.value;
  eventEditOnly = false;
  applySelectedEvent(eventId);
  if (eventId) prepareFormForNewTicket();
});

document.getElementById('form-produk').addEventListener('submit', async (e) => {
  e.preventDefault();

  const eventPayload = {
    nama_event: document.getElementById('p-event-name').value.trim(),
    tanggal: document.getElementById('p-tanggal').value.trim(),
    waktu: document.getElementById('p-waktu').value.trim(),
    zona_waktu: document.getElementById('p-zona-waktu').value,
    gate_info: document.getElementById('p-gate-info').value.trim(),
    venue: document.getElementById('p-venue').value.trim(),
    status: document.getElementById('p-status').value,
    sales_start_at: document.getElementById('p-sales-start').value,
    sales_end_at: document.getElementById('p-sales-end').value,
  };

  let res;
  if (eventEditOnly) {
    const eventId = document.getElementById('selected-event-id').value;
    res = await Api.updateEvent(eventId, eventPayload);
    if (res.success) {
      showAlert('alert-produk-form', 'Event berhasil diperbarui.');
      await loadEvents();
      resetProdukForm();
      loadProducts();
    } else {
      showAlert('alert-produk-form', res.message || 'Gagal menyimpan event.', 'err');
    }
    return;
  }

  const id = document.getElementById('edit-product-id').value;
  const payload = {
    event_id: document.getElementById('selected-event-id').value || undefined,
    ...eventPayload,
    nama_produk: document.getElementById('p-nama').value.trim(),
    kategori: document.getElementById('p-kategori').value.trim(),
    harga: Number(document.getElementById('p-harga').value),
    stok: Number(document.getElementById('p-stok').value),
    deskripsi: document.getElementById('p-deskripsi').value.trim(),
  };

  res = id ? await Api.updateProduct(id, payload) : await Api.createProduct(payload);
  if (res.success) {
    showAlert('alert-produk-form', id ? 'Tiket berhasil diperbarui.' : 'Tiket baru berhasil ditambahkan.');
    await loadEvents();
    resetProdukForm();
    loadProducts();
  } else {
    showAlert('alert-produk-form', res.message || 'Gagal menyimpan tiket.', 'err');
  }
});

function renderOrdersFromCache() {
  renderActiveOrdersTable(activeOrdersCache);
}

async function loadOrders() {
  const tbody = document.getElementById('tbody-pesanan');
  tbody.innerHTML = '<tr><td colspan="8" class="tbl-empty">Memuat…</td></tr>';
  const res = await Api.getOrders({
    event: document.getElementById('filter-order-event')?.value || '',
    buyer: document.getElementById('filter-order-buyer')?.value || '',
    eventDateFrom: document.getElementById('filter-order-event-date-from')?.value || '',
    eventDateTo: document.getElementById('filter-order-event-date-to')?.value || '',
    purchaseDateFrom: document.getElementById('filter-order-purchase-date-from')?.value || '',
    purchaseDateTo: document.getElementById('filter-order-purchase-date-to')?.value || '',
    paymentStatus: document.getElementById('filter-order-payment-status')?.value || '',
    sort: document.getElementById('filter-order-sort')?.value || 'newest',
    page: paginationState.orders.page,
    pageSize: paginationState.orders.pageSize,
  });
  if (!res.success) {
    tbody.innerHTML = '<tr><td colspan="8" class="tbl-empty">Gagal memuat pesanan.</td></tr>';
    return;
  }

  activeOrdersCache = res.data || [];
  const counts = res.meta?.statusCounts || { DRAFT: 0, CONFIRMED: 0, COMPLETED: 0, CANCELLED: 0 };
  document.getElementById('stat-draft').textContent = counts.DRAFT;
  document.getElementById('stat-confirmed').textContent = counts.CONFIRMED;
  document.getElementById('stat-completed').textContent = counts.COMPLETED;
  document.getElementById('stat-cancelled').textContent = counts.CANCELLED;
  renderOrdersFromCache();
  if (res.meta) {
    renderPaginationMeta('order-pagination-meta', 'btn-order-prev', 'btn-order-next', res.meta.total, res.meta.page, res.meta.totalPages, activeOrdersCache.length);
  }
}

function viewProof(orderId) {
  window.open(`${CONFIG.API_BASE}/orders/${orderId}/payment-proof`, '_blank');
}

async function changeStatus(orderId, newStatus, label) {
  if (!confirm(`${label} pesanan ini?`)) return;
  const res = await Api.updateStatus(orderId, newStatus);
  if (res.success) {
    showAlert('alert-pesanan', `Status pesanan diubah ke <strong>${newStatus}</strong>.`);
    loadOrders();
  } else {
    showAlert('alert-pesanan', res.message || 'Gagal mengubah status pesanan.', 'err');
  }
}

function renderArchiveFromCache() {
  renderArchiveFolders(archivedOrdersCache);
}

async function loadArchiveOrders() {
  const container = document.getElementById('archive-folders-container');
  container.innerHTML = '<div class="event-empty">Memuat arsip…</div>';
  const res = await Api.getArchivedOrders({
    event: document.getElementById('filter-archive-event')?.value || '',
    buyer: document.getElementById('filter-archive-buyer')?.value || '',
    eventDateFrom: document.getElementById('filter-archive-event-date-from')?.value || '',
    eventDateTo: document.getElementById('filter-archive-event-date-to')?.value || '',
    purchaseDateFrom: document.getElementById('filter-archive-purchase-date-from')?.value || '',
    purchaseDateTo: document.getElementById('filter-archive-purchase-date-to')?.value || '',
    paymentStatus: document.getElementById('filter-archive-payment-status')?.value || '',
    sort: document.getElementById('filter-archive-sort')?.value || 'newest',
    page: paginationState.archive.page,
    pageSize: paginationState.archive.pageSize,
  });
  if (!res.success) {
    container.innerHTML = '<div class="event-empty">Gagal memuat arsip pesanan.</div>';
    return;
  }
  archivedOrdersCache = res.data || [];
  renderArchiveFromCache();
  if (res.meta) {
    renderPaginationMeta('archive-pagination-meta', 'btn-archive-prev', 'btn-archive-next', res.meta.total, res.meta.page, res.meta.totalPages, archivedOrdersCache.length);
  }
}

async function deleteArchiveOrder(orderId) {
  if (!confirm('Apakah yakin ingin menghapus riwayat ini secara permanen? Tindakan ini tidak dapat dibatalkan.')) return;
  const res = await Api.deleteArchivedOrder(orderId);
  if (res.success) {
    showAlert('alert-arsip', 'Riwayat arsip berhasil dihapus permanen.');
    loadArchiveOrders();
  } else {
    showAlert('alert-arsip', res.message || 'Gagal menghapus arsip secara permanen.', 'err');
  }
}

async function deleteArchiveEventFolder(eventId, fallbackKey, eventName) {
  if (!confirm(`Apakah yakin ingin menghapus satu Drive Arsip event "${eventName}" secara permanen? Semua riwayat di dalamnya akan hilang.`)) return;

  let res;
  if (eventId) {
    res = await Api.deleteArchivedOrdersByEvent(eventId);
  } else {
    const group = archivedOrdersCache.find((item) => item.key === fallbackKey);
    if (!group) {
      showAlert('alert-arsip', 'Drive arsip event tidak ditemukan.', 'err');
      return;
    }
    for (const order of group.orders) {
      // eslint-disable-next-line no-await-in-loop
      await Api.deleteArchivedOrder(order.id);
    }
    res = { success: true };
  }

  if (res.success) {
    showAlert('alert-arsip', `Drive arsip event "${eventName}" berhasil dihapus permanen.`);
    selectedArchiveEventIds.delete(eventId || fallbackKey);
    updateArchiveSelectionBadge();
    loadArchiveOrders();
  } else {
    showAlert('alert-arsip', res.message || 'Gagal menghapus drive arsip event.', 'err');
  }
}

async function deleteSelectedArchiveEvents() {
  const selectedKeys = Array.from(selectedArchiveEventIds);
  if (!selectedKeys.length) {
    showAlert('alert-arsip', 'Pilih minimal satu drive arsip event untuk dihapus.', 'err');
    return;
  }
  if (!confirm(`Hapus permanen ${selectedKeys.length} drive arsip event terpilih? Tindakan ini tidak dapat dibatalkan.`)) return;

  const eventIds = selectedKeys.filter((id) => id && !id.includes('||'));
  const legacyFolders = archivedOrdersCache.filter((folder) => selectedArchiveEventIds.has(folder.key) && !folder.event_id);

  if (eventIds.length) {
    const res = await Api.deleteArchivedOrdersByEvents(eventIds);
    if (!res.success) {
      showAlert('alert-arsip', res.message || 'Gagal menghapus drive arsip event terpilih.', 'err');
      return;
    }
  }

  for (const folder of legacyFolders) {
    // eslint-disable-next-line no-await-in-loop
    await Promise.all((folder.orders || []).map((order) => Api.deleteArchivedOrder(order.id)));
  }

  selectedArchiveEventIds.clear();
  updateArchiveSelectionBadge();
  showAlert('alert-arsip', `${selectedKeys.length} drive arsip event berhasil dihapus permanen.`);
  loadArchiveOrders();
}

function selectAllVisibleArchiveFolders() {
  archivedOrdersCache.forEach((folder) => selectedArchiveEventIds.add(folder.event_id || folder.key));
  updateArchiveSelectionBadge();
  renderArchiveFromCache();
}

function clearArchiveSelection() {
  selectedArchiveEventIds.clear();
  updateArchiveSelectionBadge();
  renderArchiveFromCache();
}

function setOrdersPage(direction) {
  paginationState.orders.page += direction;
  loadOrders();
}

function setArchivePage(direction) {
  paginationState.archive.page += direction;
  loadArchiveOrders();
}

function resetOrderPagination() {
  paginationState.orders.page = 1;
  loadOrders();
}

function resetArchivePagination() {
  paginationState.archive.page = 1;
  loadArchiveOrders();
}

function bindFilterInput(id, handler) {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('input', handler);
  el.addEventListener('change', handler);
}

bindFilterInput('filter-order-event', resetOrderPagination);
bindFilterInput('filter-order-buyer', resetOrderPagination);
bindFilterInput('filter-order-event-date-from', resetOrderPagination);
bindFilterInput('filter-order-event-date-to', resetOrderPagination);
bindFilterInput('filter-order-purchase-date-from', resetOrderPagination);
bindFilterInput('filter-order-purchase-date-to', resetOrderPagination);
bindFilterInput('filter-order-payment-status', resetOrderPagination);
bindFilterInput('filter-order-sort', resetOrderPagination);
bindFilterInput('filter-archive-event', resetArchivePagination);
bindFilterInput('filter-archive-buyer', resetArchivePagination);
bindFilterInput('filter-archive-event-date-from', resetArchivePagination);
bindFilterInput('filter-archive-event-date-to', resetArchivePagination);
bindFilterInput('filter-archive-purchase-date-from', resetArchivePagination);
bindFilterInput('filter-archive-purchase-date-to', resetArchivePagination);
bindFilterInput('filter-archive-payment-status', resetArchivePagination);
bindFilterInput('filter-archive-sort', resetArchivePagination);
bindFilterInput('filter-sales-date-from', loadProducts);
bindFilterInput('filter-sales-date-to', loadProducts);
bindFilterInput('filter-scan-event', loadScannerDashboard);
bindFilterInput('filter-scan-limit', loadScannerDashboard);
bindFilterInput('filter-scan-date-from', loadScannerDashboard);
bindFilterInput('filter-scan-date-to', loadScannerDashboard);

document.getElementById('order-page-size').addEventListener('change', (e) => {
  paginationState.orders.pageSize = e.target.value === 'all' ? 'all' : Number(e.target.value);
  paginationState.orders.page = 1;
  loadOrders();
});
document.getElementById('archive-page-size').addEventListener('change', (e) => {
  paginationState.archive.pageSize = e.target.value === 'all' ? 'all' : Number(e.target.value);
  paginationState.archive.page = 1;
  loadArchiveOrders();
});
document.getElementById('btn-order-prev').addEventListener('click', () => setOrdersPage(-1));
document.getElementById('btn-order-next').addEventListener('click', () => setOrdersPage(1));
document.getElementById('btn-archive-prev').addEventListener('click', () => setArchivePage(-1));
document.getElementById('btn-archive-next').addEventListener('click', () => setArchivePage(1));
document.getElementById('btn-refresh-scan-dashboard').addEventListener('click', loadScannerDashboard);
document.getElementById('btn-export-scan-history').addEventListener('click', exportScannerHistoryCsv);
document.getElementById('btn-export-sales-analytics').addEventListener('click', exportSalesAnalyticsCsv);

document.getElementById('btn-select-all-archives').addEventListener('click', selectAllVisibleArchiveFolders);
document.getElementById('btn-clear-selected-archives').addEventListener('click', clearArchiveSelection);

document.getElementById('btn-restore-selected-archives').addEventListener('click', restoreSelectedArchiveEvents);
document.getElementById('btn-delete-selected-archives').addEventListener('click', deleteSelectedArchiveEvents);

updateArchiveSelectionBadge();
loadEvents().then(loadProducts);
