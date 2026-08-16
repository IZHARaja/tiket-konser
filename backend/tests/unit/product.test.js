'use strict';
/**
 * TDD — Product API Unit Tests  (Red → Green → Refactor)
 * Pola: [RED-N] menulis tes yang gagal dulu, [GREEN-N] membuat tes lulus,
 *       [REFACTOR-N] memperbaiki kode tanpa mengubah perilaku.
 */
const request    = require('supertest');
const app        = require('../../src/app');
const ProductModel = require('../../src/models/Product');

// Seed minimal untuk isolasi tes
const TEST_SEED = [
  {
    id: 'test-prod-1', nama_event: 'Festival Test 2026', nama_produk: 'Tiket VIP Test', kategori: 'VIP',
    deskripsi: 'Test', status: 'PUBLISHED', sales_start_at: '2026-08-01T10:00', sales_end_at: '2026-12-31T22:00', harga: 500000, stok: 100, tanggal: '2026-12-31', waktu: '19:30', zona_waktu: 'WIB', gate_info: 'Gate buka 17:30', venue: 'Ballroom Test', created_at: new Date().toISOString(),
  },
];

beforeEach(() => ProductModel._reset(TEST_SEED));

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/products
// ─────────────────────────────────────────────────────────────────────────────
describe('GET /api/products', () => {
  it('[RED-1] harus mengembalikan 200 dan array produk', async () => {
    const res = await request(app).get('/api/products');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data)).toBe(true);
  });

  it('[GREEN-1] harus mengembalikan semua produk yang ada', async () => {
    const res = await request(app).get('/api/products');
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].nama_produk).toBe('Tiket VIP Test');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/products/:id
// ─────────────────────────────────────────────────────────────────────────────
describe('GET /api/products/:id', () => {
  it('[RED-2] harus mengembalikan 200 dan detail produk jika ditemukan', async () => {
    const res = await request(app).get('/api/products/test-prod-1');
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe('test-prod-1');
  });

  it('[RED-3] harus mengembalikan 404 jika produk tidak ada', async () => {
    const res = await request(app).get('/api/products/tidak-ada');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/products
// ─────────────────────────────────────────────────────────────────────────────
describe('POST /api/products', () => {
  const validBody = {
    nama_event: 'Festival Reguler 2026', nama_produk: 'Tiket Reguler Baru', kategori: 'Reguler',
    deskripsi: 'Deskripsi baru', status: 'DRAFT', sales_start_at: '2026-09-01T09:00', sales_end_at: '2026-11-10T20:00', harga: 200000, stok: 50, tanggal: '2026-11-10', waktu: '20:00', zona_waktu: 'WIT', gate_info: 'Check-in maksimal 19:30', venue: 'Gedung Serbaguna',
  };

  it('[RED-4] harus berhasil membuat produk baru (201)', async () => {
    const res = await request(app).post('/api/products').send(validBody);
    expect(res.status).toBe(201);
    expect(res.body.data.nama_event).toBe('Festival Reguler 2026');
    expect(res.body.data.nama_produk).toBe('Tiket Reguler Baru');
    expect(res.body.data.id).toBeDefined();
    expect(res.body.data.tanggal).toBe('2026-11-10');
    expect(res.body.data.waktu).toBe('20:00');
    expect(res.body.data.zona_waktu).toBe('WIT');
    expect(res.body.data.gate_info).toBe('Check-in maksimal 19:30');
    expect(res.body.data.venue).toBe('Gedung Serbaguna');
  });

  it('[RED-5] harus mengembalikan 400 jika harga = 0', async () => {
    const res = await request(app).post('/api/products').send({ ...validBody, harga: 0 });
    expect(res.status).toBe(400);
    expect(res.body.errors).toContain('harga harus lebih dari 0');
  });

  it('[RED-6] harus mengembalikan 400 jika harga negatif', async () => {
    const res = await request(app).post('/api/products').send({ ...validBody, harga: -1 });
    expect(res.status).toBe(400);
    expect(res.body.errors).toContain('harga harus lebih dari 0');
  });

  it('[RED-7] harus mengembalikan 400 jika stok negatif', async () => {
    const res = await request(app).post('/api/products').send({ ...validBody, stok: -1 });
    expect(res.status).toBe(400);
    expect(res.body.errors).toContain('stok tidak boleh negatif');
  });

  it('[RED-8] harus mengembalikan 400 jika nama_produk kosong', async () => {
    const res = await request(app).post('/api/products').send({ ...validBody, nama_produk: '' });
    expect(res.status).toBe(400);
  });

  it('[RED-8b] harus mengembalikan 400 jika nama_event kosong', async () => {
    const res = await request(app).post('/api/products').send({ ...validBody, nama_event: '' });
    expect(res.status).toBe(400);
    expect(res.body.errors).toContain('nama_event wajib diisi');
  });

  it('[REFACTOR-1] harus mengembalikan 400 jika stok desimal (1.5)', async () => {
    const res = await request(app).post('/api/products').send({ ...validBody, stok: 1.5 });
    expect(res.status).toBe(400);
    expect(res.body.errors).toContain('stok harus berupa bilangan bulat');
  });

  it('[REFACTOR-2] harus mengembalikan 400 jika stok berupa string teks', async () => {
    const res = await request(app).post('/api/products').send({ ...validBody, stok: 'sepuluh' });
    expect(res.status).toBe(400);
    expect(res.body.errors).toContain('stok harus berupa angka');
  });

  it('[REFACTOR-3] boleh membuat produk dengan stok = 0', async () => {
    const res = await request(app).post('/api/products').send({ ...validBody, stok: 0 });
    expect(res.status).toBe(201);
    expect(res.body.data.stok).toBe(0);
  });

  it('[REFACTOR-4] harus mengembalikan 400 jika waktu event kosong', async () => {
    const res = await request(app).post('/api/products').send({ ...validBody, waktu: '' });
    expect(res.status).toBe(400);
    expect(res.body.errors).toContain('waktu wajib diisi');
  });

  it('[REFACTOR-5] harus mengembalikan 400 jika periode jual berakhir sebelum dimulai', async () => {
    const res = await request(app).post('/api/products').send({
      ...validBody,
      sales_start_at: '2026-11-10T20:00',
      sales_end_at: '2026-11-10T19:00',
    });
    expect(res.status).toBe(400);
    expect(res.body.errors).toContain('sales_end_at harus lebih besar dari sales_start_at');
  });

  it('[REFACTOR-6] harus mengikuti metadata event yang dipilih saat membuat kategori baru', async () => {
    const eventRes = await request(app).post('/api/events').send({
      nama_event: 'Festival Existing 2026',
      tanggal: '2026-12-01',
      waktu: '19:00',
      zona_waktu: 'WITA',
      gate_info: 'Gate buka 17:00',
      venue: 'Makassar',
      status: 'PUBLISHED',
      sales_start_at: '2026-10-01T09:00',
      sales_end_at: '2026-12-01T18:00',
    });

    const res = await request(app).post('/api/products').send({
      ...validBody,
      event_id: eventRes.body.data.id,
      nama_event: 'Berbeda Tapi Harus Ditimpa',
      tanggal: '2030-01-01',
      waktu: '00:00',
      zona_waktu: 'WIB',
      gate_info: 'Check-in 21:00',
      venue: 'Tempat Lain',
    });

    expect(res.status).toBe(201);
    expect(res.body.data.event_id).toBe(eventRes.body.data.id);
    expect(res.body.data.nama_event).toBe('Festival Existing 2026');
    expect(res.body.data.tanggal).toBe('2026-12-01');
    expect(res.body.data.waktu).toBe('19:00');
    expect(res.body.data.zona_waktu).toBe('WITA');
    expect(res.body.data.gate_info).toBe('Gate buka 17:00');
    expect(res.body.data.venue).toBe('Makassar');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /api/products/:id
// ─────────────────────────────────────────────────────────────────────────────
describe('PUT /api/products/:id', () => {
  it('[RED-9] harus berhasil memperbarui stok produk', async () => {
    const res = await request(app).put('/api/products/test-prod-1').send({ stok: 200 });
    expect(res.status).toBe(200);
    expect(res.body.data.stok).toBe(200);
  });

  it('[RED-10] harus mengembalikan 404 jika ID produk tidak ada', async () => {
    const res = await request(app).put('/api/products/tidak-ada').send({ stok: 50 });
    expect(res.status).toBe(404);
  });

  it('[RED-11] harus mengembalikan 400 jika update menyebabkan harga tidak valid', async () => {
    const res = await request(app).put('/api/products/test-prod-1').send({ harga: -999 });
    expect(res.status).toBe(400);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// DELETE /api/products/:id
// ─────────────────────────────────────────────────────────────────────────────
describe('DELETE /api/products/:id', () => {
  it('[RED-12] harus berhasil menghapus produk yang ada', async () => {
    const res = await request(app).delete('/api/products/test-prod-1');
    expect(res.status).toBe(200);
    expect(res.body.data.id).toBe('test-prod-1');
  });

  it('[RED-13] setelah dihapus, GET produk tersebut harus 404', async () => {
    await request(app).delete('/api/products/test-prod-1');
    const res = await request(app).get('/api/products/test-prod-1');
    expect(res.status).toBe(404);
  });

  it('[RED-14] harus mengembalikan 404 saat menghapus ID yang tidak ada', async () => {
    const res = await request(app).delete('/api/products/tidak-ada');
    expect(res.status).toBe(404);
  });
});
