'use strict';

const { randomUUID } = require('crypto');
const { db, nowIso } = require('../db/database');
const ProductModel = require('./Product');

const EVENT_STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  PUBLISHED: 'PUBLISHED',
  ARCHIVED: 'ARCHIVED',
});

function normalizeTimezoneLabel(value, venue = '') {
  const normalized = String(value || '').trim().toUpperCase();
  if (['WIB', 'WITA', 'WIT'].includes(normalized)) return normalized;

  const location = String(venue || '').toUpperCase();
  if (/(MAKASSAR|SULAWESI|DENPASAR|BALI|MATARAM|KUPANG|SAMARINDA|BALIKPAPAN|KENDARI|PALU|MANADO)/.test(location)) return 'WITA';
  if (/(PAPUA|JAYAPURA|AMBON|SORONG|TERNATE|TIDORE)/.test(location)) return 'WIT';
  return 'WIB';
}

function decorateEvent(row) {
  if (!row) return null;
  return {
    ...row,
    category_count: Number(row.category_count || 0),
    total_stock: Number(row.total_stock || 0),
  };
}

const EventModel = {
  EVENT_STATUS,

  findAll() {
    const rows = db.prepare(`
      SELECT e.*, COUNT(p.id) AS category_count, COALESCE(SUM(p.stok), 0) AS total_stock
      FROM events e
      LEFT JOIN products p ON p.event_id = e.id
      WHERE e.status != ?
      GROUP BY e.id
      ORDER BY e.created_at ASC
    `).all(EVENT_STATUS.ARCHIVED);
    return rows.map(decorateEvent);
  },

  findArchived() {
    const rows = db.prepare(`
      SELECT e.*, COUNT(p.id) AS category_count, COALESCE(SUM(p.stok), 0) AS total_stock
      FROM events e
      LEFT JOIN products p ON p.event_id = e.id
      WHERE e.status = ?
      GROUP BY e.id
      ORDER BY e.updated_at DESC, e.created_at DESC
    `).all(EVENT_STATUS.ARCHIVED);
    return rows.map(decorateEvent);
  },

  findById(id) {
    const row = db.prepare(`
      SELECT e.*, COUNT(p.id) AS category_count, COALESCE(SUM(p.stok), 0) AS total_stock
      FROM events e
      LEFT JOIN products p ON p.event_id = e.id
      WHERE e.id = ?
      GROUP BY e.id
    `).get(id);
    return decorateEvent(row);
  },

  create(data) {
    const event = {
      id: randomUUID(),
      nama_event: data.nama_event,
      tanggal: data.tanggal,
      waktu: data.waktu,
      zona_waktu: normalizeTimezoneLabel(data.zona_waktu, data.venue),
      gate_info: data.gate_info || '',
      venue: data.venue,
      status: data.status || EVENT_STATUS.DRAFT,
      archived_from_status: data.archived_from_status || '',
      sales_start_at: data.sales_start_at || '',
      sales_end_at: data.sales_end_at || '',
      created_at: nowIso(),
      updated_at: null,
    };

    db.prepare(`
      INSERT INTO events (id, nama_event, tanggal, waktu, zona_waktu, gate_info, venue, status, archived_from_status, sales_start_at, sales_end_at, created_at, updated_at)
      VALUES (@id, @nama_event, @tanggal, @waktu, @zona_waktu, @gate_info, @venue, @status, @archived_from_status, @sales_start_at, @sales_end_at, @created_at, @updated_at)
    `).run(event);

    return this.findById(event.id);
  },

  update(id, data) {
    const existing = this.findById(id);
    if (!existing) return null;

    const next = {
      ...existing,
      ...data,
      zona_waktu: normalizeTimezoneLabel(data.zona_waktu ?? existing.zona_waktu, data.venue ?? existing.venue),
      id,
      updated_at: nowIso(),
    };

    db.prepare(`
      UPDATE events SET
        nama_event = @nama_event,
        tanggal = @tanggal,
        waktu = @waktu,
        zona_waktu = @zona_waktu,
        gate_info = @gate_info,
        venue = @venue,
        status = @status,
        archived_from_status = @archived_from_status,
        sales_start_at = @sales_start_at,
        sales_end_at = @sales_end_at,
        updated_at = @updated_at
      WHERE id = @id
    `).run(next);

    ProductModel.syncEventFields(id, next);
    return this.findById(id);
  },

  restoreMany(eventIds) {
    const validIds = Array.isArray(eventIds) ? eventIds.filter(Boolean) : [];
    if (!validIds.length) return [];
    const restored = [];
    validIds.forEach((id) => {
      const event = this.findById(id);
      if (event && event.status === EVENT_STATUS.ARCHIVED) {
        restored.push(this.update(id, {
          status: event.archived_from_status || EVENT_STATUS.DRAFT,
          archived_from_status: '',
        }));
      }
    });
    return restored.filter(Boolean);
  },

  delete(id) {
    const existing = this.findById(id);
    if (!existing) return { success: false, reason: 'NOT_FOUND' };
    if (existing.category_count > 0) return { success: false, reason: 'HAS_CATEGORIES' };

    db.prepare('DELETE FROM events WHERE id = ?').run(id);
    return { success: true, event: existing };
  },

  _reset(seed = null) {
    db.prepare('DELETE FROM events').run();
    if (!Array.isArray(seed) || !seed.length) return;

    const stmt = db.prepare(`
      INSERT INTO events (id, nama_event, tanggal, waktu, zona_waktu, gate_info, venue, status, sales_start_at, sales_end_at, created_at, updated_at)
      VALUES (@id, @nama_event, @tanggal, @waktu, @zona_waktu, @gate_info, @venue, @status, @sales_start_at, @sales_end_at, @created_at, @updated_at)
    `);
    const insertMany = db.transaction((rows) => {
      rows.forEach((row) => stmt.run({
        id: row.id || randomUUID(),
        nama_event: row.nama_event,
        tanggal: row.tanggal || '',
        waktu: row.waktu || '',
        zona_waktu: normalizeTimezoneLabel(row.zona_waktu, row.venue),
        gate_info: row.gate_info || '',
        venue: row.venue || '',
        status: row.status || EVENT_STATUS.DRAFT,
        archived_from_status: row.archived_from_status || '',
        sales_start_at: row.sales_start_at || '',
        sales_end_at: row.sales_end_at || '',
        created_at: row.created_at || nowIso(),
        updated_at: row.updated_at || null,
      }));
    });
    insertMany(seed);
  },
};

module.exports = EventModel;