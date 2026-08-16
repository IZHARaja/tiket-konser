'use strict';

const { v4: uuidv4 } = require('uuid');
const { db, nowIso } = require('../db/database');

const PRODUCT_STATUS = Object.freeze({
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

const ProductModel = {
  PRODUCT_STATUS,

  findAll() {
    return db.prepare('SELECT * FROM products WHERE status != ? ORDER BY created_at ASC').all(PRODUCT_STATUS.ARCHIVED);
  },

  findAllIncludingArchived() {
    return db.prepare('SELECT * FROM products ORDER BY created_at ASC').all();
  },

  findPublished() {
    return db.prepare('SELECT * FROM products WHERE status = ? ORDER BY created_at ASC').all(PRODUCT_STATUS.PUBLISHED);
  },

  findById(id) {
    return db.prepare('SELECT * FROM products WHERE id = ?').get(id) || null;
  },

  syncEventFields(eventId, eventFields) {
    db.prepare(`
      UPDATE products
      SET nama_event = ?,
          tanggal = ?,
          waktu = ?,
          zona_waktu = ?,
          gate_info = ?,
          venue = ?,
          status = ?,
          sales_start_at = ?,
          sales_end_at = ?,
          updated_at = ?
      WHERE event_id = ?
    `).run(
      eventFields.nama_event,
      eventFields.tanggal,
      eventFields.waktu,
      normalizeTimezoneLabel(eventFields.zona_waktu, eventFields.venue),
      eventFields.gate_info || '',
      eventFields.venue,
      eventFields.status,
      eventFields.sales_start_at,
      eventFields.sales_end_at,
      nowIso(),
      eventId
    );
  },

  create(data) {
    const product = {
      id:          uuidv4(),
      event_id:    data.event_id || null,
      nama_event:  data.nama_event,
      nama_produk: data.nama_produk,
      kategori:    data.kategori,
      deskripsi:   data.deskripsi   || '',
      status:      data.status || PRODUCT_STATUS.DRAFT,
      sales_start_at: data.sales_start_at || '',
      sales_end_at: data.sales_end_at || '',
      harga:       data.harga,
      stok:        data.stok,
      tanggal:     data.tanggal     || '',
      waktu:       data.waktu       || '',
      zona_waktu: normalizeTimezoneLabel(data.zona_waktu, data.venue),
      gate_info:   data.gate_info || '',
      venue:       data.venue       || '',
      created_at:  nowIso(),
    };

    db.prepare(`
      INSERT INTO products (id, event_id, nama_event, nama_produk, kategori, deskripsi, status, sales_start_at, sales_end_at, harga, stok, tanggal, waktu, zona_waktu, gate_info, venue, created_at)
      VALUES (@id, @event_id, @nama_event, @nama_produk, @kategori, @deskripsi, @status, @sales_start_at, @sales_end_at, @harga, @stok, @tanggal, @waktu, @zona_waktu, @gate_info, @venue, @created_at)
    `).run(product);

    return { ...product };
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
      UPDATE products
        SET event_id = @event_id,
          nama_event = @nama_event,
          nama_produk = @nama_produk,
          kategori = @kategori,
          deskripsi = @deskripsi,
          status = @status,
          sales_start_at = @sales_start_at,
          sales_end_at = @sales_end_at,
          harga = @harga,
          stok = @stok,
          tanggal = @tanggal,
          waktu = @waktu,
          zona_waktu = @zona_waktu,
          gate_info = @gate_info,
          venue = @venue,
          updated_at = @updated_at
      WHERE id = @id
    `).run(next);
    return this.findById(id);
  },

  delete(id) {
    const deleted = this.findById(id);
    if (!deleted) return null;
    db.prepare('DELETE FROM products WHERE id = ?').run(id);
    return deleted;
  },

  decreaseStock(id, qty) {
    const existing = this.findById(id);
    if (!existing) return null;
    const nextStock = existing.stok - qty;
    db.prepare('UPDATE products SET stok = ?, updated_at = ? WHERE id = ?')
      .run(nextStock, nowIso(), id);
    return this.findById(id);
  },

  _reset(seed = null) {
    db.prepare('DELETE FROM products').run();
    if (!Array.isArray(seed) || !seed.length) return;

    const stmt = db.prepare(`
      INSERT INTO products (id, event_id, nama_event, nama_produk, kategori, deskripsi, status, sales_start_at, sales_end_at, harga, stok, tanggal, waktu, zona_waktu, gate_info, venue, created_at, updated_at)
      VALUES (@id, @event_id, @nama_event, @nama_produk, @kategori, @deskripsi, @status, @sales_start_at, @sales_end_at, @harga, @stok, @tanggal, @waktu, @zona_waktu, @gate_info, @venue, @created_at, @updated_at)
    `);

    const insertMany = db.transaction((rows) => {
      rows.forEach((row) => stmt.run({
        id: row.id,
        event_id: row.event_id || null,
        nama_event: row.nama_event || row.nama_produk,
        nama_produk: row.nama_produk,
        kategori: row.kategori,
        deskripsi: row.deskripsi || '',
        status: row.status || PRODUCT_STATUS.PUBLISHED,
        sales_start_at: row.sales_start_at || row.created_at || nowIso(),
        sales_end_at: row.sales_end_at || '',
        harga: row.harga,
        stok: row.stok,
        tanggal: row.tanggal || '',
        waktu: row.waktu || '',
        zona_waktu: normalizeTimezoneLabel(row.zona_waktu, row.venue),
        gate_info: row.gate_info || '',
        venue: row.venue || '',
        created_at: row.created_at || nowIso(),
        updated_at: row.updated_at || null,
      }));
    });

    insertMany(seed);
  },
};

module.exports = ProductModel;
