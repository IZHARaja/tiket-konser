'use strict';

const fs = require('fs');
const path = require('path');
const Database = require('better-sqlite3');
const { randomUUID } = require('crypto');

const dataDir = path.join(__dirname, '../../data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const isTest = process.env.NODE_ENV === 'test';
const testSuffix = process.env.JEST_WORKER_ID ? `-test-${process.env.JEST_WORKER_ID}` : '';
const dbPath = path.join(dataDir, isTest ? `festival-ticket${testSuffix}.db` : 'festival-ticket.db');
const db = new Database(dbPath);

if (!isTest) db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    nama TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    created_at TEXT NOT NULL,
    updated_at TEXT
  );

  CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    event_id TEXT,
    nama_event TEXT NOT NULL DEFAULT '',
    nama_produk TEXT NOT NULL,
    kategori TEXT NOT NULL,
    deskripsi TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'DRAFT',
    sales_start_at TEXT NOT NULL DEFAULT '',
    sales_end_at TEXT NOT NULL DEFAULT '',
    harga INTEGER NOT NULL,
    stok INTEGER NOT NULL,
    tanggal TEXT NOT NULL DEFAULT '',
    waktu TEXT NOT NULL DEFAULT '',
    zona_waktu TEXT NOT NULL DEFAULT 'WIB',
    gate_info TEXT NOT NULL DEFAULT '',
    venue TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT
  );

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    event_id TEXT,
    checkout_batch_id TEXT,
    user_id TEXT,
    account_email TEXT,
    nama_event TEXT NOT NULL DEFAULT '',
    nama_produk TEXT NOT NULL,
    kategori TEXT NOT NULL,
    harga_satuan INTEGER NOT NULL,
    jumlah INTEGER NOT NULL,
    total_harga INTEGER NOT NULL,
    nama_pembeli TEXT NOT NULL,
    telepon TEXT NOT NULL,
    email TEXT NOT NULL,
    tanggal TEXT NOT NULL DEFAULT '',
    waktu TEXT NOT NULL DEFAULT '',
    zona_waktu TEXT NOT NULL DEFAULT 'WIB',
    gate_info TEXT NOT NULL DEFAULT '',
    venue TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL,
    alamat_pengiriman TEXT NOT NULL DEFAULT '',
    metode_pembayaran TEXT NOT NULL DEFAULT '',
    payment_proof TEXT,
    payment_proof_uploaded_at TEXT,
    payment_verification_status TEXT NOT NULL DEFAULT 'WAITING_FOR_PROOF',
    payment_verified_at TEXT,
    struk TEXT,
    ticket_files TEXT NOT NULL DEFAULT '[]',
    ticket_email_sent_at TEXT,
    completed_at TEXT,
    last_customer_notice TEXT NOT NULL DEFAULT 'Menunggu pembayaran',
    created_at TEXT NOT NULL,
    updated_at TEXT
  );

  CREATE TABLE IF NOT EXISTS events (
    id TEXT PRIMARY KEY,
    nama_event TEXT NOT NULL,
    tanggal TEXT NOT NULL DEFAULT '',
    waktu TEXT NOT NULL DEFAULT '',
    zona_waktu TEXT NOT NULL DEFAULT 'WIB',
    gate_info TEXT NOT NULL DEFAULT '',
    venue TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'DRAFT',
    archived_from_status TEXT NOT NULL DEFAULT '',
    sales_start_at TEXT NOT NULL DEFAULT '',
    sales_end_at TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT
  );

  CREATE TABLE IF NOT EXISTS ticket_scans (
    id TEXT PRIMARY KEY,
    order_id TEXT NOT NULL,
    ticket_id TEXT NOT NULL UNIQUE,
    qr_payload TEXT NOT NULL,
    event_id TEXT,
    ticket_index INTEGER NOT NULL,
    scan_status TEXT NOT NULL DEFAULT 'USED',
    buyer_name TEXT NOT NULL DEFAULT '',
    category_label TEXT NOT NULL DEFAULT '',
    order_status TEXT NOT NULL DEFAULT '',
    payment_status TEXT NOT NULL DEFAULT '',
    event_name TEXT NOT NULL DEFAULT '',
    is_archived INTEGER NOT NULL DEFAULT 0,
    archived_at TEXT,
    archive_reason TEXT NOT NULL DEFAULT '',
    first_scanned_at TEXT NOT NULL,
    last_scanned_at TEXT NOT NULL,
    first_scanned_by TEXT NOT NULL DEFAULT '',
    last_scanned_by TEXT NOT NULL DEFAULT '',
    scan_count INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT
  );
`);

function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!cols.some((item) => item.name === column)) {
    db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`).run();
  }
}

ensureColumn('products', 'waktu', "TEXT NOT NULL DEFAULT ''");
ensureColumn('products', 'zona_waktu', "TEXT NOT NULL DEFAULT 'WIB'");
ensureColumn('products', 'gate_info', "TEXT NOT NULL DEFAULT ''");
ensureColumn('products', 'event_id', 'TEXT');
ensureColumn('products', 'nama_event', "TEXT NOT NULL DEFAULT ''");
ensureColumn('products', 'status', "TEXT NOT NULL DEFAULT 'DRAFT'");
ensureColumn('products', 'sales_start_at', "TEXT NOT NULL DEFAULT ''");
ensureColumn('products', 'sales_end_at', "TEXT NOT NULL DEFAULT ''");
ensureColumn('orders', 'nama_event', "TEXT NOT NULL DEFAULT ''");
ensureColumn('orders', 'event_id', 'TEXT');
ensureColumn('orders', 'checkout_batch_id', 'TEXT');
ensureColumn('orders', 'tanggal', "TEXT NOT NULL DEFAULT ''");
ensureColumn('orders', 'waktu', "TEXT NOT NULL DEFAULT ''");
ensureColumn('orders', 'zona_waktu', "TEXT NOT NULL DEFAULT 'WIB'");
ensureColumn('orders', 'gate_info', "TEXT NOT NULL DEFAULT ''");
ensureColumn('orders', 'venue', "TEXT NOT NULL DEFAULT ''");
ensureColumn('orders', 'is_archived', "INTEGER NOT NULL DEFAULT 0");
ensureColumn('orders', 'archived_at', 'TEXT');
ensureColumn('orders', 'archive_reason', "TEXT NOT NULL DEFAULT ''");
ensureColumn('events', 'archived_from_status', "TEXT NOT NULL DEFAULT ''");
ensureColumn('events', 'zona_waktu', "TEXT NOT NULL DEFAULT 'WIB'");
ensureColumn('events', 'gate_info', "TEXT NOT NULL DEFAULT ''");
ensureColumn('ticket_scans', 'event_id', 'TEXT');
ensureColumn('ticket_scans', 'is_archived', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('ticket_scans', 'archived_at', 'TEXT');
ensureColumn('ticket_scans', 'archive_reason', "TEXT NOT NULL DEFAULT ''");

function resolveTimezoneLabel(venue) {
  const location = String(venue || '').toUpperCase();
  if (/(MAKASSAR|SULAWESI|DENPASAR|BALI|MATARAM|KUPANG|SAMARINDA|BALIKPAPAN|KENDARI|PALU|MANADO)/.test(location)) return 'WITA';
  if (/(PAPUA|JAYAPURA|AMBON|SORONG|TERNATE|TIDORE)/.test(location)) return 'WIT';
  return 'WIB';
}

function backfillTimezone(table) {
  const rows = db.prepare(`SELECT id, venue FROM ${table} WHERE zona_waktu IS NULL OR TRIM(zona_waktu) = ''`).all();
  const stmt = db.prepare(`UPDATE ${table} SET zona_waktu = ? WHERE id = ?`);
  rows.forEach((row) => stmt.run(resolveTimezoneLabel(row.venue), row.id));
}

backfillTimezone('products');
backfillTimezone('orders');
backfillTimezone('events');

db.prepare("UPDATE orders SET is_archived = 0 WHERE is_archived IS NULL").run();
db.prepare("UPDATE orders SET archive_reason = '' WHERE archive_reason IS NULL").run();
db.prepare("UPDATE events SET archived_from_status = '' WHERE archived_from_status IS NULL").run();

db.prepare("UPDATE products SET nama_event = nama_produk WHERE nama_event = '' OR nama_event IS NULL").run();
db.prepare("UPDATE products SET status = 'PUBLISHED' WHERE status = '' OR status IS NULL").run();
db.prepare("UPDATE products SET sales_start_at = created_at WHERE sales_start_at = '' OR sales_start_at IS NULL").run();
db.prepare("UPDATE orders SET nama_event = nama_produk WHERE nama_event = '' OR nama_event IS NULL").run();

const legacyEvents = db.prepare(`
  SELECT DISTINCT nama_event, tanggal, waktu, zona_waktu, gate_info, venue, status, sales_start_at, sales_end_at, MIN(created_at) AS created_at
  FROM products
  WHERE nama_event != ''
`).all();

legacyEvents.forEach((event) => {
  if (!event.nama_event) return;

  const existing = db.prepare('SELECT id FROM events WHERE nama_event = ? AND tanggal = ? AND waktu = ? AND zona_waktu = ? AND venue = ? LIMIT 1')
    .get(event.nama_event, event.tanggal || '', event.waktu || '', event.zona_waktu || resolveTimezoneLabel(event.venue), event.venue || '');
  const eventId = existing?.id || randomUUID();

  if (!existing) {
    db.prepare(`
      INSERT INTO events (id, nama_event, tanggal, waktu, zona_waktu, gate_info, venue, status, sales_start_at, sales_end_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
    `).run(
      eventId,
      event.nama_event,
      event.tanggal || '',
      event.waktu || '',
      event.zona_waktu || resolveTimezoneLabel(event.venue),
      event.gate_info || '',
      event.venue || '',
      event.status || 'DRAFT',
      event.sales_start_at || '',
      event.sales_end_at || '',
      event.created_at || new Date().toISOString()
    );
  }

  db.prepare(`
    UPDATE products SET event_id = ?
    WHERE (event_id IS NULL OR event_id = '')
      AND nama_event = ? AND tanggal = ? AND waktu = ? AND zona_waktu = ? AND venue = ?
  `).run(eventId, event.nama_event, event.tanggal || '', event.waktu || '', event.zona_waktu || resolveTimezoneLabel(event.venue), event.venue || '');

  db.prepare(`
    UPDATE orders SET event_id = ?
    WHERE (event_id IS NULL OR event_id = '')
      AND nama_event = ? AND tanggal = ? AND waktu = ? AND zona_waktu = ? AND venue = ?
  `).run(eventId, event.nama_event, event.tanggal || '', event.waktu || '', event.zona_waktu || resolveTimezoneLabel(event.venue), event.venue || '');
});

const nowIso = () => new Date().toISOString();

const ADMIN_ID = 'admin-001';
const LEGACY_ADMIN_EMAIL = 'izhardulgom@gmail.com';
const CURRENT_ADMIN_EMAIL = '105841109023@student.unismuh.ac.id';
const CURRENT_ADMIN_PASSWORD = 'admin123';
const SCANNER_ID = 'scanner-001';
const SCANNER_EMAIL = 'izhardulgom@gmail.com';
const SCANNER_PASSWORD = 'scanner123';

function seedAdminUser() {
  const existing = db.prepare(
    'SELECT id, email, created_at FROM users WHERE id = ? OR email = ? OR email = ? ORDER BY CASE WHEN id = ? THEN 0 ELSE 1 END LIMIT 1'
  ).get(ADMIN_ID, CURRENT_ADMIN_EMAIL, LEGACY_ADMIN_EMAIL, ADMIN_ID);

  const admin = {
    id: existing?.id || ADMIN_ID,
    nama: 'Admin Festival',
    email: CURRENT_ADMIN_EMAIL,
    password: CURRENT_ADMIN_PASSWORD,
    role: 'admin',
    created_at: existing?.created_at || nowIso(),
    updated_at: nowIso(),
  };

  const syncAdmin = db.transaction(() => {
    db.prepare('DELETE FROM users WHERE email = ? AND id != ?').run(CURRENT_ADMIN_EMAIL, admin.id);
    db.prepare('DELETE FROM users WHERE email = ? AND id != ?').run(LEGACY_ADMIN_EMAIL, admin.id);

    db.prepare(`
      INSERT INTO users (id, nama, email, password, role, created_at, updated_at)
      VALUES (@id, @nama, @email, @password, @role, @created_at, @updated_at)
      ON CONFLICT(id) DO UPDATE SET
        nama = excluded.nama,
        email = excluded.email,
        password = excluded.password,
        role = excluded.role,
        updated_at = excluded.updated_at
    `).run(admin);
  });

  syncAdmin();
}

function seedDemoUser() {
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get('user@festival.com');
  const user = {
    id: existing?.id || 'user-demo-001',
    nama: 'Budi Santoso',
    email: 'user@festival.com',
    password: 'password123',
    role: 'user',
    created_at: nowIso(),
    updated_at: nowIso(),
  };

  db.prepare(`
    INSERT INTO users (id, nama, email, password, role, created_at, updated_at)
    VALUES (@id, @nama, @email, @password, @role, @created_at, @updated_at)
    ON CONFLICT(email) DO UPDATE SET
      nama = excluded.nama,
      password = excluded.password,
      role = excluded.role,
      updated_at = excluded.updated_at
  `).run(user);
}

function seedScannerUser() {
  const existing = db.prepare('SELECT id, created_at FROM users WHERE id = ? OR email = ? LIMIT 1').get(SCANNER_ID, SCANNER_EMAIL);
  const scanner = {
    id: existing?.id || SCANNER_ID,
    nama: 'Petugas Scanner',
    email: SCANNER_EMAIL,
    password: SCANNER_PASSWORD,
    role: 'scanner',
    created_at: existing?.created_at || nowIso(),
    updated_at: nowIso(),
  };

  db.prepare(`
    INSERT INTO users (id, nama, email, password, role, created_at, updated_at)
    VALUES (@id, @nama, @email, @password, @role, @created_at, @updated_at)
    ON CONFLICT(id) DO UPDATE SET
      nama = excluded.nama,
      email = excluded.email,
      password = excluded.password,
      role = excluded.role,
      updated_at = excluded.updated_at
  `).run(scanner);
}

function cleanupLegacyProducts() {
  if (isTest) return;

  const legacyIds = [
    'tix-vvip-001',
    'tix-vip-001',
    'tix-reguler-001',
    'tix-early-001',
    'test-prod-1',
    'prod-test-1',
    'prod-test-stok-0',
  ];

  const placeholders = legacyIds.map(() => '?').join(',');
  db.prepare(`DELETE FROM products WHERE id IN (${placeholders})`).run(...legacyIds);
}

seedAdminUser();
seedDemoUser();
seedScannerUser();
cleanupLegacyProducts();

module.exports = { db, nowIso, dbPath };