'use strict';

const { v4: uuidv4 } = require('uuid');
const { db, nowIso } = require('../db/database');

function buildPlaceholders(items = []) {
  return items.map(() => '?').join(',');
}

// ── State Machine ────────────────────────────────────────────────────────────
const ORDER_STATUS = Object.freeze({
  DRAFT:     'DRAFT',
  CONFIRMED: 'CONFIRMED',
  COMPLETED: 'COMPLETED',
  CANCELLED: 'CANCELLED',
});

// Maps each status to its allowed next statuses
const VALID_TRANSITIONS = Object.freeze({
  DRAFT:     ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['COMPLETED', 'CANCELLED'],
  COMPLETED: [],   // terminal — no further transitions
  CANCELLED: [],   // terminal — no further transitions
});

function hydrateOrder(row) {
  if (!row) return null;

  return {
    ...row,
    ticket_files: (() => {
      try { return JSON.parse(row.ticket_files || '[]'); }
      catch { return []; }
    })(),
  };
}

function hydrateOrders(rows) {
  return rows.map(hydrateOrder);
}

function serializeFields(fields) {
  return {
    ...fields,
    ticket_files: JSON.stringify(fields.ticket_files || []),
  };
}

function buildLike(term) {
  return `%${String(term || '').trim().toLowerCase()}%`;
}

function normalizeSortDirection(sort) {
  return sort === 'oldest' ? 'ASC' : 'DESC';
}

function buildOrderQueryParts({
  archived = false,
  eventTerm = '',
  buyerTerm = '',
  paymentStatus = '',
  eventDateFrom = '',
  eventDateTo = '',
  purchaseDateFrom = '',
  purchaseDateTo = '',
  email = '',
  userId = null,
  accountEmail = '',
  checkoutEmail = '',
} = {}) {
  const where = ['is_archived = ?'];
  const params = [archived ? 1 : 0];

  if (email) {
    where.push('email = ?');
    params.push(email);
  }

  if (userId || accountEmail || checkoutEmail) {
    const scopes = [];
    if (userId) {
      scopes.push('user_id = ?');
      params.push(userId);
    }
    if (accountEmail) {
      scopes.push('account_email = ?');
      params.push(accountEmail);
    }
    if (checkoutEmail) {
      scopes.push('email = ?');
      params.push(checkoutEmail);
    }
    if (scopes.length) where.push(`(${scopes.join(' OR ')})`);
  }

  if (eventTerm) {
    const like = buildLike(eventTerm);
    where.push('(LOWER(nama_event) LIKE ? OR LOWER(nama_produk) LIKE ?)');
    params.push(like, like);
  }

  if (buyerTerm) {
    const like = buildLike(buyerTerm);
    where.push('(LOWER(nama_pembeli) LIKE ? OR LOWER(email) LIKE ?)');
    params.push(like, like);
  }

  if (paymentStatus) {
    where.push('payment_verification_status = ?');
    params.push(paymentStatus);
  }

  if (eventDateFrom) {
    where.push('substr(tanggal, 1, 10) >= ?');
    params.push(eventDateFrom);
  }
  if (eventDateTo) {
    where.push('substr(tanggal, 1, 10) <= ?');
    params.push(eventDateTo);
  }
  if (purchaseDateFrom) {
    where.push('substr(created_at, 1, 10) >= ?');
    params.push(purchaseDateFrom);
  }
  if (purchaseDateTo) {
    where.push('substr(created_at, 1, 10) <= ?');
    params.push(purchaseDateTo);
  }

  return { whereClause: where.join(' AND '), params };
}

function normalizePage(page) {
  return Math.max(1, Number(page) || 1);
}

function normalizePageSize(pageSize, fallback = 25) {
  return pageSize === 'all' ? 'all' : Math.max(1, Number(pageSize) || fallback);
}

function buildMeta({ total, page, pageSize, sort, extra = {} }) {
  const totalPages = pageSize === 'all' ? 1 : Math.max(1, Math.ceil(total / pageSize));
  const safePage = pageSize === 'all' ? 1 : Math.min(page, totalPages);
  return {
    page: safePage,
    pageSize,
    total,
    totalPages,
    sort,
    ...extra,
  };
}

function buildSalesWhere({ purchaseDateFrom = '', purchaseDateTo = '' } = {}) {
  const where = ["payment_verification_status = 'APPROVED'", "status IN ('CONFIRMED', 'COMPLETED')"];
  const params = [];

  if (purchaseDateFrom) {
    where.push('substr(created_at, 1, 10) >= ?');
    params.push(purchaseDateFrom);
  }
  if (purchaseDateTo) {
    where.push('substr(created_at, 1, 10) <= ?');
    params.push(purchaseDateTo);
  }

  return { clause: where.join(' AND '), params };
}

const OrderModel = {
  ORDER_STATUS,
  VALID_TRANSITIONS,

  findAll() {
    return hydrateOrders(db.prepare('SELECT * FROM orders WHERE is_archived = 0 ORDER BY created_at ASC').all());
  },

  findArchived() {
    return hydrateOrders(db.prepare('SELECT * FROM orders WHERE is_archived = 1 ORDER BY archived_at DESC, created_at DESC').all());
  },

  findByUserId(userId) {
    return hydrateOrders(db.prepare('SELECT * FROM orders WHERE user_id = ? AND is_archived = 0 ORDER BY created_at ASC').all(userId));
  },

  findByAccountEmail(email) {
    return hydrateOrders(db.prepare('SELECT * FROM orders WHERE account_email = ? AND is_archived = 0 ORDER BY created_at ASC').all(email));
  },

  findByEmail(email) {
    return hydrateOrders(db.prepare('SELECT * FROM orders WHERE email = ? AND is_archived = 0 ORDER BY created_at ASC').all(email));
  },

  findManyByIds(orderIds) {
    const validIds = Array.isArray(orderIds) ? orderIds.filter(Boolean) : [];
    if (!validIds.length) return [];
    const placeholders = buildPlaceholders(validIds);
    return hydrateOrders(db.prepare(`SELECT * FROM orders WHERE id IN (${placeholders}) ORDER BY created_at ASC`).all(...validIds));
  },

  findActiveByUserAndEvent({ userId = null, accountEmail = '', checkoutEmail = '', eventId = '', namaEvent = '', tanggal = '', venue = '' }) {
    const eventCondition = eventId
      ? '(event_id = ? OR (nama_event = ? AND tanggal = ? AND venue = ?))'
      : '(nama_event = ? AND tanggal = ? AND venue = ?)';
    const eventParams = eventId
      ? [eventId, namaEvent, tanggal, venue]
      : [namaEvent, tanggal, venue];

    const rows = db.prepare(`
      SELECT * FROM orders
      WHERE status != ?
        AND is_archived = 0
        AND ${eventCondition}
        AND (
          (? IS NOT NULL AND user_id = ?)
          OR (? != '' AND account_email = ?)
          OR (? != '' AND email = ?)
        )
      ORDER BY created_at ASC
    `).all(
      ORDER_STATUS.CANCELLED,
      ...eventParams,
      userId,
      userId,
      accountEmail,
      accountEmail,
      checkoutEmail,
      checkoutEmail
    );

    return hydrateOrders(rows);
  },

  getActiveQuantityByUserAndEvent(criteria) {
    return this.findActiveByUserAndEvent(criteria)
      .reduce((sum, order) => sum + Number(order.jumlah || 0), 0);
  },

  findById(id) {
    return hydrateOrder(db.prepare('SELECT * FROM orders WHERE id = ?').get(id));
  },

  archiveByEventId(eventId, reason = 'EVENT_ARCHIVED') {
    db.prepare(`
      UPDATE orders
      SET is_archived = 1,
          archived_at = ?,
          archive_reason = ?,
          updated_at = ?
      WHERE event_id = ? AND is_archived = 0
    `).run(nowIso(), reason, nowIso(), eventId);
    return this.findArchived().filter((order) => order.event_id === eventId);
  },

  hardDeleteArchived(id) {
    const existing = this.findById(id);
    if (!existing) return { success: false, reason: 'NOT_FOUND' };
    if (!existing.is_archived) return { success: false, reason: 'NOT_ARCHIVED' };
    db.prepare('DELETE FROM orders WHERE id = ?').run(id);
    return { success: true, order: existing };
  },

  hardDeleteArchivedByEvent(eventId) {
    const orders = hydrateOrders(db.prepare('SELECT * FROM orders WHERE event_id = ? AND is_archived = 1 ORDER BY archived_at DESC, created_at DESC').all(eventId));
    if (!orders.length) return { success: false, reason: 'NOT_FOUND' };
    db.prepare('DELETE FROM orders WHERE event_id = ? AND is_archived = 1').run(eventId);
    return { success: true, orders };
  },

  hardDeleteArchivedByEventIds(eventIds) {
    const validIds = Array.isArray(eventIds) ? eventIds.filter(Boolean) : [];
    if (!validIds.length) return { success: false, reason: 'NOT_FOUND' };
    const placeholders = validIds.map(() => '?').join(',');
    const orders = hydrateOrders(db.prepare(`SELECT * FROM orders WHERE event_id IN (${placeholders}) AND is_archived = 1 ORDER BY archived_at DESC, created_at DESC`).all(...validIds));
    if (!orders.length) return { success: false, reason: 'NOT_FOUND' };
    db.prepare(`DELETE FROM orders WHERE event_id IN (${placeholders}) AND is_archived = 1`).run(...validIds);
    return { success: true, orders };
  },

  unarchiveByEventId(eventId) {
    db.prepare(`
      UPDATE orders
      SET is_archived = 0,
          archived_at = NULL,
          archive_reason = '',
          updated_at = ?
      WHERE event_id = ? AND is_archived = 1
    `).run(nowIso(), eventId);
    return hydrateOrders(db.prepare('SELECT * FROM orders WHERE event_id = ? AND is_archived = 0 ORDER BY created_at ASC').all(eventId));
  },

create(data) {
    const order = {
      id:           uuidv4(),
      product_id:   data.product_id,
  event_id:     data.event_id || null,
  checkout_batch_id: data.checkout_batch_id || null,
  user_id:      data.user_id || null,
  account_email:data.account_email || null,
      nama_event:   data.nama_event || data.nama_produk,
      nama_produk:  data.nama_produk,
      kategori:     data.kategori,
      harga_satuan: data.harga_satuan,
      jumlah:       data.jumlah,
      total_harga:  data.harga_satuan * data.jumlah,
      nama_pembeli: data.nama_pembeli,
      telepon:      data.telepon,
      email:        data.email,
      tanggal:      data.tanggal || '',
      waktu:        data.waktu || '',
      zona_waktu:   data.zona_waktu || 'WIB',
      gate_info:    data.gate_info || '',
      venue:        data.venue || '',
      status:              ORDER_STATUS.DRAFT,
      alamat_pengiriman:   data.alamat_pengiriman || '',
      metode_pembayaran:   data.metode_pembayaran || '',
      payment_proof:       null,
      payment_proof_uploaded_at: null,
      payment_verification_status: 'WAITING_FOR_PROOF',
      payment_verified_at: null,
      struk:               null,
      ticket_files:        [],
      ticket_email_sent_at:null,
      completed_at:        null,
      is_archived:        0,
      archived_at:        null,
      archive_reason:     '',
      last_customer_notice:'Menunggu pembayaran',
      created_at:          nowIso(),
      updated_at:          null,
    };

    db.prepare(`
      INSERT INTO orders (
        id, product_id, event_id, checkout_batch_id, user_id, account_email, nama_event, nama_produk, kategori, harga_satuan, jumlah,
        total_harga, nama_pembeli, telepon, email, tanggal, waktu, zona_waktu, gate_info, venue, status, alamat_pengiriman,
        metode_pembayaran, payment_proof, payment_proof_uploaded_at,
        payment_verification_status, payment_verified_at, struk, ticket_files,
        ticket_email_sent_at, completed_at, is_archived, archived_at, archive_reason, last_customer_notice, created_at, updated_at
      ) VALUES (
        @id, @product_id, @event_id, @checkout_batch_id, @user_id, @account_email, @nama_event, @nama_produk, @kategori, @harga_satuan, @jumlah,
        @total_harga, @nama_pembeli, @telepon, @email, @tanggal, @waktu, @zona_waktu, @gate_info, @venue, @status, @alamat_pengiriman,
        @metode_pembayaran, @payment_proof, @payment_proof_uploaded_at,
        @payment_verification_status, @payment_verified_at, @struk, @ticket_files,
        @ticket_email_sent_at, @completed_at, @is_archived, @archived_at, @archive_reason, @last_customer_notice, @created_at, @updated_at
      )
    `).run(serializeFields(order));

    return { ...order };
  },

  queryOrders({
    archived = false,
    eventTerm = '',
    buyerTerm = '',
    paymentStatus = '',
    eventDateFrom = '',
    eventDateTo = '',
    purchaseDateFrom = '',
    purchaseDateTo = '',
    email = '',
    userId = null,
    accountEmail = '',
    checkoutEmail = '',
    sort = 'newest',
    page = 1,
    pageSize = 25,
  } = {}) {
    const { whereClause, params } = buildOrderQueryParts({
      archived,
      eventTerm,
      buyerTerm,
      paymentStatus,
      eventDateFrom,
      eventDateTo,
      purchaseDateFrom,
      purchaseDateTo,
      email,
      userId,
      accountEmail,
      checkoutEmail,
    });
    const orderColumn = archived ? 'COALESCE(archived_at, created_at)' : 'created_at';
    const direction = normalizeSortDirection(sort);
    const normalizedPage = normalizePage(page);
    const normalizedPageSize = normalizePageSize(pageSize);
    const total = db.prepare(`SELECT COUNT(*) AS total FROM orders WHERE ${whereClause}`).get(...params).total || 0;
    const statusCountsRows = archived
      ? []
      : db.prepare(`SELECT status, COUNT(*) AS total FROM orders WHERE ${whereClause} GROUP BY status`).all(...params);
    const statusCounts = statusCountsRows.reduce((acc, row) => ({ ...acc, [row.status]: row.total }), {
      DRAFT: 0,
      CONFIRMED: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    });

    const meta = buildMeta({
      total,
      page: normalizedPage,
      pageSize: normalizedPageSize,
      sort,
      extra: archived ? {} : { statusCounts },
    });

    let sql = `
      SELECT * FROM orders
      WHERE ${whereClause}
      ORDER BY ${orderColumn} ${direction}
    `;
    const rowParams = [...params];
    if (normalizedPageSize !== 'all') {
      sql += ' LIMIT ? OFFSET ?';
      rowParams.push(meta.pageSize, (meta.page - 1) * meta.pageSize);
    }

    const rows = db.prepare(sql).all(...rowParams);
    return { items: hydrateOrders(rows), meta };
  },

  queryArchivedFolders({
    eventTerm = '',
    buyerTerm = '',
    paymentStatus = '',
    eventDateFrom = '',
    eventDateTo = '',
    purchaseDateFrom = '',
    purchaseDateTo = '',
    sort = 'newest',
    page = 1,
    pageSize = 10,
  } = {}) {
    const { whereClause, params } = buildOrderQueryParts({
      archived: true,
      eventTerm,
      buyerTerm,
      paymentStatus,
      eventDateFrom,
      eventDateTo,
      purchaseDateFrom,
      purchaseDateTo,
    });
    const groupKeyExpr = "COALESCE(NULLIF(event_id, ''), nama_event || '||' || COALESCE(tanggal, '') || '||' || COALESCE(venue, ''))";
    const direction = normalizeSortDirection(sort);
    const normalizedPage = normalizePage(page);
    const normalizedPageSize = normalizePageSize(pageSize, 10);
    const total = db.prepare(`
      SELECT COUNT(*) AS total FROM (
        SELECT ${groupKeyExpr} AS group_key
        FROM orders
        WHERE ${whereClause}
        GROUP BY group_key
      )
    `).get(...params).total || 0;
    const meta = buildMeta({ total, page: normalizedPage, pageSize: normalizedPageSize, sort });

    let folderSql = `
      SELECT
        ${groupKeyExpr} AS group_key,
        COALESCE(MAX(NULLIF(event_id, '')), '') AS event_id,
        MAX(nama_event) AS nama_event,
        MAX(tanggal) AS tanggal,
        MAX(venue) AS venue,
        COUNT(*) AS order_count,
        MAX(COALESCE(archived_at, created_at)) AS sort_value
      FROM orders
      WHERE ${whereClause}
      GROUP BY group_key
      ORDER BY sort_value ${direction}, nama_event COLLATE NOCASE ASC
    `;
    const folderParams = [...params];
    if (normalizedPageSize !== 'all') {
      folderSql += ' LIMIT ? OFFSET ?';
      folderParams.push(meta.pageSize, (meta.page - 1) * meta.pageSize);
    }

    const folderRows = db.prepare(folderSql).all(...folderParams);
    if (!folderRows.length) {
      return { items: [], meta };
    }

    const folderKeys = folderRows.map((row) => row.group_key);
    const placeholders = folderKeys.map(() => '?').join(',');
    const orderRows = hydrateOrders(db.prepare(`
      SELECT *, ${groupKeyExpr} AS group_key
      FROM orders
      WHERE ${whereClause}
        AND ${groupKeyExpr} IN (${placeholders})
      ORDER BY COALESCE(archived_at, created_at) ${direction}, created_at ${direction}
    `).all(...params, ...folderKeys));

    const ordersByKey = new Map();
    orderRows.forEach((order) => {
      const key = order.group_key;
      if (!ordersByKey.has(key)) ordersByKey.set(key, []);
      ordersByKey.get(key).push(order);
    });

    const items = folderRows.map((folder) => ({
      key: folder.group_key,
      event_id: folder.event_id || '',
      nama_event: folder.nama_event || '',
      tanggal: folder.tanggal || '',
      venue: folder.venue || '',
      orders: ordersByKey.get(folder.group_key) || [],
    }));

    return { items, meta };
  },

  getSalesAnalytics({ purchaseDateFrom = '', purchaseDateTo = '' } = {}) {
    const { clause: baseWhere, params } = buildSalesWhere({ purchaseDateFrom, purchaseDateTo });
    const totals = db.prepare(`
      SELECT
        COUNT(*) AS total_orders,
        COALESCE(SUM(jumlah), 0) AS total_tickets,
        COALESCE(SUM(total_harga), 0) AS total_revenue
      FROM orders
      WHERE ${baseWhere}
    `).get(...params);

    const categories = db.prepare(`
      SELECT
        COALESCE(NULLIF(kategori, ''), nama_produk) AS category_label,
        COUNT(*) AS total_orders,
        COALESCE(SUM(jumlah), 0) AS total_tickets,
        COALESCE(SUM(total_harga), 0) AS total_revenue
      FROM orders
      WHERE ${baseWhere}
      GROUP BY category_label
      ORDER BY total_revenue DESC, category_label COLLATE NOCASE ASC
    `).all(...params).map((row) => ({
      category_label: row.category_label,
      total_orders: Number(row.total_orders || 0),
      total_tickets: Number(row.total_tickets || 0),
      total_revenue: Number(row.total_revenue || 0),
    }));

    const events = db.prepare(`
      SELECT
        COALESCE(NULLIF(event_id, ''), nama_event) AS event_key,
        COALESCE(MAX(NULLIF(event_id, '')), '') AS event_id,
        MAX(nama_event) AS event_name,
        COUNT(*) AS total_orders,
        COALESCE(SUM(jumlah), 0) AS total_tickets,
        COALESCE(SUM(total_harga), 0) AS total_revenue
      FROM orders
      WHERE ${baseWhere}
      GROUP BY event_key
      ORDER BY total_revenue DESC, event_name COLLATE NOCASE ASC
    `).all(...params).map((row) => ({
      event_key: row.event_key,
      event_id: row.event_id || '',
      event_name: row.event_name || '',
      total_orders: Number(row.total_orders || 0),
      total_tickets: Number(row.total_tickets || 0),
      total_revenue: Number(row.total_revenue || 0),
    }));

    const products = db.prepare(`
      SELECT
        product_id,
        COALESCE(MAX(NULLIF(event_id, '')), '') AS event_id,
        MAX(nama_event) AS event_name,
        MAX(nama_produk) AS product_name,
        COALESCE(MAX(NULLIF(kategori, '')), MAX(nama_produk)) AS category_label,
        MAX(harga_satuan) AS unit_price,
        COUNT(*) AS total_orders,
        COALESCE(SUM(jumlah), 0) AS total_tickets,
        COALESCE(SUM(total_harga), 0) AS total_revenue
      FROM orders
      WHERE ${baseWhere}
      GROUP BY product_id
      ORDER BY total_revenue DESC, product_name COLLATE NOCASE ASC
    `).all(...params).map((row) => ({
      product_id: row.product_id,
      event_id: row.event_id || '',
      event_name: row.event_name || '',
      product_name: row.product_name || '',
      category_label: row.category_label || '',
      unit_price: Number(row.unit_price || 0),
      total_orders: Number(row.total_orders || 0),
      total_tickets: Number(row.total_tickets || 0),
      total_revenue: Number(row.total_revenue || 0),
    }));

    const orders = db.prepare(`
      SELECT
        id AS order_id,
        COALESCE(NULLIF(event_id, ''), nama_event) AS event_key,
        COALESCE(MAX(NULLIF(event_id, '')), '') AS event_id,
        nama_event AS event_name,
        nama_produk AS product_name,
        COALESCE(NULLIF(kategori, ''), nama_produk) AS category_label,
        nama_pembeli AS buyer_name,
        email AS buyer_email,
        harga_satuan AS unit_price,
        jumlah AS total_tickets,
        total_harga AS total_revenue,
        created_at
      FROM orders
      WHERE ${baseWhere}
      ORDER BY created_at DESC, nama_event COLLATE NOCASE ASC
    `).all(...params).map((row) => ({
      order_id: row.order_id,
      event_key: row.event_key,
      event_id: row.event_id || '',
      event_name: row.event_name || '',
      product_name: row.product_name || '',
      category_label: row.category_label || '',
      buyer_name: row.buyer_name || '',
      buyer_email: row.buyer_email || '',
      unit_price: Number(row.unit_price || 0),
      total_tickets: Number(row.total_tickets || 0),
      total_revenue: Number(row.total_revenue || 0),
      created_at: row.created_at || '',
    }));

    return {
      totals: {
        total_orders: Number(totals.total_orders || 0),
        total_tickets: Number(totals.total_tickets || 0),
        total_revenue: Number(totals.total_revenue || 0),
      },
      categories,
      events,
      products,
      orders,
    };
  },

  updateStatus(id, newStatus) {
    const existing = this.findById(id);
    if (!existing) return { success: false, reason: 'NOT_FOUND' };

    const current = existing.status;
    if (!VALID_TRANSITIONS[current].includes(newStatus)) {
      return {
        success:         false,
        reason:          'INVALID_TRANSITION',
        currentStatus:   current,
        requestedStatus: newStatus,
      };
    }

    db.prepare('UPDATE orders SET status = ?, updated_at = ? WHERE id = ?')
      .run(newStatus, nowIso(), id);
    return { success: true, order: this.findById(id) };
  },

  deleteDrafts(orderIds) {
    const validIds = Array.isArray(orderIds) ? Array.from(new Set(orderIds.filter(Boolean))) : [];
    if (!validIds.length) return { success: false, reason: 'NOT_FOUND' };

    const placeholders = buildPlaceholders(validIds);
    const orders = this.findManyByIds(validIds);
    if (!orders.length || orders.length !== validIds.length) return { success: false, reason: 'NOT_FOUND' };

    const runDelete = db.transaction(() => {
      orders.forEach((order) => {
        db.prepare('UPDATE products SET stok = stok + ?, updated_at = ? WHERE id = ?')
          .run(Number(order.jumlah || 0), nowIso(), order.product_id);
      });
      db.prepare(`DELETE FROM orders WHERE id IN (${placeholders})`).run(...validIds);
    });

    runDelete();
    return { success: true, orders };
  },

  // Generic patch (for payment_proof etc)
  update(id, fields) {
    const existing = this.findById(id);
    if (!existing) return null;

    const next = serializeFields({ ...existing, ...fields, id, updated_at: nowIso() });
    db.prepare(`
      UPDATE orders SET
        product_id = @product_id,
        event_id = @event_id,
        checkout_batch_id = @checkout_batch_id,
        user_id = @user_id,
        account_email = @account_email,
        nama_event = @nama_event,
        nama_produk = @nama_produk,
        kategori = @kategori,
        harga_satuan = @harga_satuan,
        jumlah = @jumlah,
        total_harga = @total_harga,
        nama_pembeli = @nama_pembeli,
        telepon = @telepon,
        email = @email,
        tanggal = @tanggal,
        waktu = @waktu,
        zona_waktu = @zona_waktu,
        gate_info = @gate_info,
        venue = @venue,
        status = @status,
        alamat_pengiriman = @alamat_pengiriman,
        metode_pembayaran = @metode_pembayaran,
        payment_proof = @payment_proof,
        payment_proof_uploaded_at = @payment_proof_uploaded_at,
        payment_verification_status = @payment_verification_status,
        payment_verified_at = @payment_verified_at,
        struk = @struk,
        ticket_files = @ticket_files,
        ticket_email_sent_at = @ticket_email_sent_at,
        completed_at = @completed_at,
        is_archived = @is_archived,
        archived_at = @archived_at,
        archive_reason = @archive_reason,
        last_customer_notice = @last_customer_notice,
        updated_at = @updated_at
      WHERE id = @id
    `).run(next);
    return this.findById(id);
  },

  // Reset store (used by unit tests)
  _reset() { db.prepare('DELETE FROM orders').run(); },
};

module.exports = OrderModel;
