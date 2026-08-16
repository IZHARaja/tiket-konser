'use strict';

const { v4: uuidv4 } = require('uuid');
const { db, nowIso } = require('../db/database');

function decorateScan(row) {
  if (!row) return null;
  return {
    ...row,
    ticket_index: Number(row.ticket_index || 0),
    scan_count: Number(row.scan_count || 0),
  };
}

function buildScanWhere({ eventId = '', scanDateFrom = '', scanDateTo = '' } = {}) {
  const where = ['ticket_scans.is_archived = 0'];
  const params = [];

  if (eventId) {
    where.push("COALESCE(NULLIF(ticket_scans.event_id, ''), ticket_scans.event_name) = ?");
    params.push(eventId);
  }
  if (scanDateFrom) {
    where.push('substr(ticket_scans.first_scanned_at, 1, 10) >= ?');
    params.push(scanDateFrom);
  }
  if (scanDateTo) {
    where.push('substr(ticket_scans.first_scanned_at, 1, 10) <= ?');
    params.push(scanDateTo);
  }

  return {
    clause: where.length ? `WHERE ${where.join(' AND ')}` : '',
    params,
  };
}

const TicketScanModel = {
  findByTicketId(ticketId) {
    return decorateScan(db.prepare('SELECT * FROM ticket_scans WHERE ticket_id = ?').get(ticketId));
  },

  findArchivedEventSummaries() {
    return db.prepare(`
      SELECT
        COALESCE(NULLIF(ticket_scans.event_id, ''), ticket_scans.event_name) AS event_key,
        COALESCE(MAX(NULLIF(ticket_scans.event_id, '')), '') AS event_id,
        MAX(ticket_scans.event_name) AS event_name,
        COUNT(*) AS total_checkins,
        MAX(ticket_scans.archived_at) AS archived_at
      FROM ticket_scans
      WHERE ticket_scans.is_archived = 1
      GROUP BY event_key, ticket_scans.event_name
      ORDER BY archived_at DESC, event_name COLLATE NOCASE ASC
    `).all().map((row) => ({
      event_key: row.event_key,
      event_id: row.event_id || '',
      event_name: row.event_name || '',
      total_checkins: Number(row.total_checkins || 0),
      archived_at: row.archived_at || null,
    }));
  },

  getEventSummaries({ scanDateFrom = '', scanDateTo = '' } = {}) {
    const { clause, params } = buildScanWhere({ scanDateFrom, scanDateTo });
    return db.prepare(`
      SELECT
        COALESCE(NULLIF(ticket_scans.event_id, ''), ticket_scans.event_name) AS event_key,
        COALESCE(MAX(NULLIF(ticket_scans.event_id, '')), '') AS event_id,
        MAX(ticket_scans.event_name) AS event_name,
        COUNT(*) AS total_checkins,
        COUNT(DISTINCT ticket_id) AS unique_tickets,
        COUNT(DISTINCT order_id) AS buyer_count,
        COALESCE(SUM(orders.harga_satuan), 0) AS total_revenue,
        MAX(first_scanned_at) AS last_scanned_at
      FROM ticket_scans
      LEFT JOIN orders ON orders.id = ticket_scans.order_id
      ${clause}
      GROUP BY event_key, ticket_scans.event_name
      ORDER BY last_scanned_at DESC, event_name COLLATE NOCASE ASC
    `).all(...params).map((row) => ({
      event_key: row.event_key,
      event_id: row.event_id || '',
      event_name: row.event_name,
      total_checkins: Number(row.total_checkins || 0),
      unique_tickets: Number(row.unique_tickets || 0),
      buyer_count: Number(row.buyer_count || 0),
      total_revenue: Number(row.total_revenue || 0),
      last_scanned_at: row.last_scanned_at || null,
    }));
  },

  getCategorySummaries({ eventId = '', scanDateFrom = '', scanDateTo = '' } = {}) {
    const { clause, params } = buildScanWhere({ eventId, scanDateFrom, scanDateTo });

    return db.prepare(`
      SELECT
        COALESCE(NULLIF(ticket_scans.category_label, ''), orders.kategori, orders.nama_produk) AS category_label,
        COUNT(*) AS total_checkins,
        COUNT(DISTINCT ticket_scans.ticket_id) AS unique_tickets,
        COALESCE(SUM(orders.harga_satuan), 0) AS total_revenue
      FROM ticket_scans
      LEFT JOIN orders ON orders.id = ticket_scans.order_id
      ${clause}
      GROUP BY category_label
      ORDER BY total_revenue DESC, category_label COLLATE NOCASE ASC
    `).all(...params).map((row) => ({
      category_label: row.category_label || '',
      total_checkins: Number(row.total_checkins || 0),
      unique_tickets: Number(row.unique_tickets || 0),
      total_revenue: Number(row.total_revenue || 0),
    }));
  },

  getScanTotals({ eventId = '', scanDateFrom = '', scanDateTo = '' } = {}) {
    const { clause, params } = buildScanWhere({ eventId, scanDateFrom, scanDateTo });

    const totals = db.prepare(`
      SELECT
        COUNT(*) AS total_checkins,
        COUNT(DISTINCT ticket_scans.ticket_id) AS unique_tickets,
        COUNT(DISTINCT ticket_scans.order_id) AS buyer_count,
        COALESCE(SUM(orders.harga_satuan), 0) AS total_revenue
      FROM ticket_scans
      LEFT JOIN orders ON orders.id = ticket_scans.order_id
      ${clause}
    `).get(...params);

    return {
      total_checkins: Number(totals.total_checkins || 0),
      unique_tickets: Number(totals.unique_tickets || 0),
      buyer_count: Number(totals.buyer_count || 0),
      total_revenue: Number(totals.total_revenue || 0),
    };
  },

  getRecentHistory({ eventId = '', scanDateFrom = '', scanDateTo = '', limit = 25 } = {}) {
    const normalizedLimit = Math.max(1, Number(limit) || 25);
    const { clause, params } = buildScanWhere({ eventId, scanDateFrom, scanDateTo });

    return db.prepare(`
      SELECT ticket_scans.*, orders.harga_satuan AS ticket_price, orders.total_harga AS order_total, orders.email AS buyer_email, orders.nama_produk AS product_name
      FROM ticket_scans
      LEFT JOIN orders ON orders.id = ticket_scans.order_id
      ${clause}
      ORDER BY first_scanned_at DESC, last_scanned_at DESC
      LIMIT ?
    `).all(...params, normalizedLimit).map(decorateScan);
  },

  create(data) {
    const timestamp = nowIso();
    const record = {
      id: uuidv4(),
      order_id: data.order_id,
      ticket_id: data.ticket_id,
      qr_payload: data.qr_payload,
      event_id: data.event_id || '',
      ticket_index: Number(data.ticket_index || 1),
      scan_status: 'USED',
      buyer_name: data.buyer_name || '',
      category_label: data.category_label || '',
      order_status: data.order_status || '',
      payment_status: data.payment_status || '',
      event_name: data.event_name || '',
      is_archived: 0,
      archived_at: null,
      archive_reason: '',
      first_scanned_at: timestamp,
      last_scanned_at: timestamp,
      first_scanned_by: data.scanned_by || '',
      last_scanned_by: data.scanned_by || '',
      scan_count: 1,
      created_at: timestamp,
      updated_at: null,
    };

    db.prepare(`
      INSERT INTO ticket_scans (
        id, order_id, ticket_id, qr_payload, event_id, ticket_index, scan_status, buyer_name,
        category_label, order_status, payment_status, event_name, is_archived, archived_at, archive_reason, first_scanned_at,
        last_scanned_at, first_scanned_by, last_scanned_by, scan_count, created_at, updated_at
      ) VALUES (
        @id, @order_id, @ticket_id, @qr_payload, @event_id, @ticket_index, @scan_status, @buyer_name,
        @category_label, @order_status, @payment_status, @event_name, @is_archived, @archived_at, @archive_reason, @first_scanned_at,
        @last_scanned_at, @first_scanned_by, @last_scanned_by, @scan_count, @created_at, @updated_at
      )
    `).run(record);

    return this.findByTicketId(record.ticket_id);
  },

  touch(ticketId, scannedBy = '') {
    const existing = this.findByTicketId(ticketId);
    if (!existing) return null;

    db.prepare(`
      UPDATE ticket_scans
      SET last_scanned_at = ?,
          last_scanned_by = ?,
          scan_count = ?,
          updated_at = ?
      WHERE ticket_id = ?
    `).run(nowIso(), scannedBy || existing.last_scanned_by || '', existing.scan_count + 1, nowIso(), ticketId);

    return this.findByTicketId(ticketId);
  },

  archiveByEvent(eventKey, reason = 'ADMIN_ARCHIVE') {
    const existing = this.getRecentHistory({ eventId: eventKey, limit: 100000 });
    if (!existing.length) return { success: false, reason: 'NOT_FOUND' };

    db.prepare(`
      UPDATE ticket_scans
      SET is_archived = 1,
          archived_at = ?,
          archive_reason = ?,
          updated_at = ?
      WHERE COALESCE(NULLIF(event_id, ''), event_name) = ?
        AND is_archived = 0
    `).run(nowIso(), reason, nowIso(), eventKey);

    return { success: true, scans: existing };
  },

  restoreByEvent(eventKey) {
    const existing = db.prepare(`
      SELECT * FROM ticket_scans
      WHERE COALESCE(NULLIF(event_id, ''), event_name) = ?
        AND is_archived = 1
    `).all(eventKey).map(decorateScan);
    if (!existing.length) return { success: false, reason: 'NOT_FOUND' };

    db.prepare(`
      UPDATE ticket_scans
      SET is_archived = 0,
          archived_at = NULL,
          archive_reason = '',
          updated_at = ?
      WHERE COALESCE(NULLIF(event_id, ''), event_name) = ?
        AND is_archived = 1
    `).run(nowIso(), eventKey);

    return { success: true, scans: existing };
  },

  _reset() {
    db.prepare('DELETE FROM ticket_scans').run();
  },
};

module.exports = TicketScanModel;