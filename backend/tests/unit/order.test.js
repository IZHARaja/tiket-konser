'use strict';
/**
 * TDD — Order API & State Machine Unit Tests  (Red → Green → Refactor)
 * Mencakup: Checkout (POST /api/orders), Status Machine (PUT /api/orders/:id/status),
 *           dan pengambilan detail pesanan (GET /api/orders/:id).
 */
const request      = require('supertest');
const app          = require('../../src/app');
const ProductModel = require('../../src/models/Product');
const OrderModel   = require('../../src/models/Order');

const PROD_NORMAL = {
  id: 'prod-test-1', event_id: 'event-shared-001', nama_event: 'Konser Spektakuler 2026', nama_produk: 'Konser Spektakuler 2026 — Tiket VIP Festival', kategori: 'VIP',
  deskripsi: 'Test', status: 'PUBLISHED', sales_start_at: '2026-08-01T10:00', sales_end_at: '2026-12-31T22:00', harga: 750000, stok: 10, tanggal: '2026-12-31', waktu: '19:45', zona_waktu: 'WITA', gate_info: 'Gate buka 18:30', venue: 'Auditorium Unismuh Makassar', created_at: new Date().toISOString(),
};
const PROD_SAME_EVENT_OTHER_CATEGORY = {
  id: 'prod-test-2', event_id: 'event-shared-001', nama_event: 'Konser Spektakuler Berbeda Label', nama_produk: 'Konser Spektakuler 2026 — Tiket Reguler', kategori: 'Reguler',
  deskripsi: 'Test', status: 'PUBLISHED', sales_start_at: '2026-08-01T10:00', sales_end_at: '2026-12-31T22:00', harga: 350000, stok: 50, tanggal: '2026-12-31', waktu: '19:45', zona_waktu: 'WITA', gate_info: 'Gate buka 18:30', venue: 'Auditorium Unismuh Makassar', created_at: new Date().toISOString(),
};
const PROD_OTHER_EVENT = {
  id: 'prod-test-3', nama_event: 'Konser Berbeda 2026', nama_produk: 'Konser Berbeda 2026 — Tiket VIP', kategori: 'VIP',
  deskripsi: 'Test', status: 'PUBLISHED', sales_start_at: '2026-08-01T10:00', sales_end_at: '2027-01-02T22:00', harga: 550000, stok: 50, tanggal: '2027-01-02', waktu: '20:00', zona_waktu: 'WIB', gate_info: 'Check-in maksimal 19:20', venue: 'Gedung Kesenian Baru', created_at: new Date().toISOString(),
};
const PROD_DRAFT = {
  id: 'prod-test-draft', nama_event: 'Konser Draft 2026', nama_produk: 'Konser Draft 2026 — Tiket VIP', kategori: 'VIP',
  deskripsi: 'Test', status: 'DRAFT', sales_start_at: '2026-08-01T10:00', sales_end_at: '2026-12-31T22:00', harga: 650000, stok: 50, tanggal: '2026-12-31', waktu: '19:45', zona_waktu: 'WITA', gate_info: 'Gate buka 18:00', venue: 'Makassar', created_at: new Date().toISOString(),
};
const PROD_UPCOMING = {
  id: 'prod-test-upcoming', nama_event: 'Konser Upcoming 2099', nama_produk: 'Konser Upcoming 2099 — Tiket VIP', kategori: 'VIP',
  deskripsi: 'Test', status: 'PUBLISHED', sales_start_at: '2099-01-01T10:00', sales_end_at: '2099-02-01T22:00', harga: 650000, stok: 50, tanggal: '2099-02-10', waktu: '19:45', zona_waktu: 'WITA', gate_info: 'Gate buka 18:00', venue: 'Makassar', created_at: new Date().toISOString(),
};
const PROD_ENDED = {
  id: 'prod-test-ended', nama_event: 'Konser Ended 2020', nama_produk: 'Konser Ended 2020 — Tiket VIP', kategori: 'VIP',
  deskripsi: 'Test', status: 'PUBLISHED', sales_start_at: '2020-01-01T10:00', sales_end_at: '2020-02-01T22:00', harga: 650000, stok: 50, tanggal: '2020-02-10', waktu: '19:45', zona_waktu: 'WITA', gate_info: 'Gate buka 18:00', venue: 'Makassar', created_at: new Date().toISOString(),
};
const PROD_EMPTY = {
  id: 'prod-test-stok-0', nama_event: 'Konser Habis 2026', nama_produk: 'Tiket Habis', kategori: 'Reguler',
  deskripsi: 'Test', status: 'PUBLISHED', sales_start_at: '2026-08-01T10:00', sales_end_at: '2026-12-31T22:00', harga: 100000, stok: 0, tanggal: '2026-12-31', waktu: '19:45', zona_waktu: 'WITA', gate_info: 'Gate buka 18:00', venue: 'Auditorium Unismuh Makassar', created_at: new Date().toISOString(),
};

beforeEach(() => {
  ProductModel._reset([PROD_NORMAL, PROD_SAME_EVENT_OTHER_CATEGORY, PROD_OTHER_EVENT, PROD_DRAFT, PROD_UPCOMING, PROD_ENDED, PROD_EMPTY]);
  OrderModel._reset();
});

const VALID_ORDER = {
  product_id:   'prod-test-1',
  jumlah:        2,
  nama_pembeli: 'Budi Santoso',
  telepon:      '081234567890',
  email:        'budi@email.com',
};

function makeUserAuthHeader(payload = {}) {
  return { Authorization: `Bearer ${makeUserToken(payload)}` };
}

function makeAdminAuthHeader(payload = {}) {
  return {
    Authorization: `Bearer ${Buffer.from(JSON.stringify({
      id: 'admin-001',
      nama: 'Admin Festival',
      email: '105841109023@student.unismuh.ac.id',
      role: 'admin',
      ...payload,
    })).toString('base64')}`,
  };
}

function makeUserToken(payload = {}) {
  return Buffer.from(JSON.stringify({
    id: 'user-001',
    nama: 'Budi Akun',
    email: 'akun@festival.com',
    role: 'user',
    ...payload,
  })).toString('base64');
}

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/orders  — Checkout
// ─────────────────────────────────────────────────────────────────────────────
describe('POST /api/orders (Checkout)', () => {
  it('[RED-1] harus berhasil membuat pesanan berstatus DRAFT (201)', async () => {
    const res = await request(app).post('/api/orders').send(VALID_ORDER);
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe('DRAFT');
    expect(res.body.data.jumlah).toBe(2);
  });

  it('[RED-2] harus mengurangi stok produk sebesar jumlah yang dipesan', async () => {
    await request(app).post('/api/orders').send(VALID_ORDER);
    expect(ProductModel.findById('prod-test-1').stok).toBe(8); // 10 - 2
  });

  it('[RED-3] harus menghitung total_harga dengan benar', async () => {
    const res = await request(app).post('/api/orders').send(VALID_ORDER);
    expect(res.body.data.total_harga).toBe(750000 * 2);
  });

  it('[RED-3b] harus menyalin tanggal, jam, dan venue produk ke order', async () => {
    const res = await request(app).post('/api/orders').send(VALID_ORDER);
    expect(res.body.data.nama_event).toBe('Konser Spektakuler 2026');
    expect(res.body.data.tanggal).toBe('2026-12-31');
    expect(res.body.data.waktu).toBe('19:45');
    expect(res.body.data.zona_waktu).toBe('WITA');
    expect(res.body.data.gate_info).toBe('Gate buka 18:30');
    expect(res.body.data.venue).toBe('Auditorium Unismuh Makassar');
  });

  it('[RED-3c] harus menolak jika total tiket user untuk event yang sama melebihi 10 walau beda kategori produk', async () => {
    const token = makeUserToken({ id: 'user-limit-001', email: 'limit@test.com' });

    const first = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...VALID_ORDER, jumlah: 10, email: 'limit@test.com' });

    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...VALID_ORDER, product_id: 'prod-test-2', jumlah: 1, email: 'limit@test.com' });

    expect(second.status).toBe(400);
    expect(second.body.message).toContain('Batas maksimal 10 tiket untuk event');
  });

  it('[RED-3c2] harus tetap menghitung limit berdasarkan event_id walau metadata kategori berbeda', async () => {
    const token = makeUserToken({ id: 'user-limit-003', email: 'limit3@test.com' });

    const first = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...VALID_ORDER, jumlah: 9, email: 'limit3@test.com' });

    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...VALID_ORDER, product_id: 'prod-test-2', jumlah: 2, email: 'limit3@test.com' });

    expect(second.status).toBe(400);
    expect(second.body.message).toContain('Batas maksimal 10 tiket untuk event');
  });

  it('[RED-3d] harus mengizinkan user membeli lagi untuk event yang berbeda', async () => {
    const token = makeUserToken({ id: 'user-limit-002', email: 'limit2@test.com' });

    const first = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...VALID_ORDER, jumlah: 10, email: 'limit2@test.com' });

    expect(first.status).toBe(201);

    const second = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...VALID_ORDER, product_id: 'prod-test-3', jumlah: 10, email: 'limit2@test.com' });

    expect(second.status).toBe(201);
  });

  it('[RED-3e] harus menolak pembelian kategori tiket yang masih draft', async () => {
    const res = await request(app).post('/api/orders').send({ ...VALID_ORDER, product_id: 'prod-test-draft' });
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('masih draft');
  });

  it('[RED-3f] harus menolak pembelian sebelum penjualan dimulai', async () => {
    const res = await request(app).post('/api/orders').send({ ...VALID_ORDER, product_id: 'prod-test-upcoming' });
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('belum dimulai');
  });

  it('[RED-3g] harus menolak pembelian jika periode penjualan sudah berakhir', async () => {
    const res = await request(app).post('/api/orders').send({ ...VALID_ORDER, product_id: 'prod-test-ended' });
    expect(res.status).toBe(400);
    expect(res.body.message).toContain('sudah berakhir');
  });

  it('[RED-4] harus mengembalikan 400 jika jumlah melebihi stok (diminta 11, stok 10)', async () => {
    const res = await request(app).post('/api/orders').send({ ...VALID_ORDER, jumlah: 11 });
    // jumlah 11 gagal di validasi bisnis (> 10) sebelum sampai ke cek stok
    expect(res.status).toBe(400);
  });

  it('[RED-5] harus mengembalikan 400 jika stok produk = 0', async () => {
    const res = await request(app).post('/api/orders')
      .send({ ...VALID_ORDER, product_id: 'prod-test-stok-0', jumlah: 1 });
    expect(res.status).toBe(400);
  });

  it('[RED-6] harus mengembalikan 400 jika jumlah = 0', async () => {
    const res = await request(app).post('/api/orders').send({ ...VALID_ORDER, jumlah: 0 });
    expect(res.status).toBe(400);
    expect(res.body.errors).toContain('jumlah minimal adalah 1 tiket');
  });

  it('[RED-7] harus mengembalikan 400 jika jumlah > 10 (batas per transaksi)', async () => {
    const res = await request(app).post('/api/orders').send({ ...VALID_ORDER, jumlah: 11 });
    expect(res.status).toBe(400);
    expect(res.body.errors).toContain('jumlah maksimal adalah 10 tiket per transaksi');
  });

  it('[RED-8] harus mengembalikan 400 jika email tidak valid', async () => {
    const res = await request(app).post('/api/orders').send({ ...VALID_ORDER, email: 'bukan-email' });
    expect(res.status).toBe(400);
    expect(res.body.errors).toContain('format email tidak valid');
  });

  it('[RED-9] harus mengembalikan 400 jika nama_pembeli kosong', async () => {
    const res = await request(app).post('/api/orders').send({ ...VALID_ORDER, nama_pembeli: '' });
    expect(res.status).toBe(400);
    expect(res.body.errors).toContain('nama_pembeli wajib diisi');
  });

  it('[RED-10] harus mengembalikan 400 jika telepon kosong', async () => {
    const res = await request(app).post('/api/orders').send({ ...VALID_ORDER, telepon: '' });
    expect(res.status).toBe(400);
    expect(res.body.errors).toContain('telepon wajib diisi');
  });

  it('[REFACTOR-1] harus mengembalikan 400 jika jumlah adalah bilangan pecahan', async () => {
    const res = await request(app).post('/api/orders').send({ ...VALID_ORDER, jumlah: 1.5 });
    expect(res.status).toBe(400);
    expect(res.body.errors).toContain('jumlah tidak boleh berupa pecahan');
  });

  it('[REFACTOR-2] harus mengembalikan 400 jika jumlah negatif', async () => {
    const res = await request(app).post('/api/orders').send({ ...VALID_ORDER, jumlah: -1 });
    expect(res.status).toBe(400);
    expect(res.body.errors).toContain('jumlah minimal adalah 1 tiket');
  });

  it('[REFACTOR-3] harus mengembalikan 404 jika product_id tidak ditemukan', async () => {
    const res = await request(app).post('/api/orders').send({ ...VALID_ORDER, product_id: 'tidak-ada' });
    expect(res.status).toBe(404);
  });

  it('[REFACTOR-4] Nilai batas bawah: jumlah = 1 harus berhasil', async () => {
    const res = await request(app).post('/api/orders').send({ ...VALID_ORDER, jumlah: 1 });
    expect(res.status).toBe(201);
  });

  it('[REFACTOR-5] Nilai batas atas: jumlah = 10 harus berhasil', async () => {
    const res = await request(app).post('/api/orders').send({ ...VALID_ORDER, jumlah: 10 });
    expect(res.status).toBe(201);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// PUT /api/orders/:id/status  — State Machine
// ─────────────────────────────────────────────────────────────────────────────
describe('PUT /api/orders/:id/status (State Machine)', () => {
  let orderId;

  beforeEach(async () => {
    const res = await request(app).post('/api/orders').send(VALID_ORDER);
    orderId = res.body.data.id;
  });

  it('[SM-1] Izinkan: DRAFT → CONFIRMED', async () => {
    const res = await request(app).put(`/api/orders/${orderId}/status`).send({ status: 'CONFIRMED' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CONFIRMED');
  });

  it('[SM-2] Izinkan: CONFIRMED → COMPLETED', async () => {
    await request(app).put(`/api/orders/${orderId}/status`).send({ status: 'CONFIRMED' });
    const res = await request(app).put(`/api/orders/${orderId}/status`).send({ status: 'COMPLETED' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('COMPLETED');
  });

  it('[SM-3] Tolak: COMPLETED → apa pun (terminal state)', async () => {
    await request(app).put(`/api/orders/${orderId}/status`).send({ status: 'CONFIRMED' });
    await request(app).put(`/api/orders/${orderId}/status`).send({ status: 'COMPLETED' });
    const res = await request(app).put(`/api/orders/${orderId}/status`).send({ status: 'CONFIRMED' });
    expect(res.status).toBe(400);
  });

  it('[SM-4] Izinkan: DRAFT → CANCELLED', async () => {
    const res = await request(app).put(`/api/orders/${orderId}/status`).send({ status: 'CANCELLED' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CANCELLED');
  });

  it('[SM-5] Izinkan: CONFIRMED → CANCELLED', async () => {
    await request(app).put(`/api/orders/${orderId}/status`).send({ status: 'CONFIRMED' });
    const res = await request(app).put(`/api/orders/${orderId}/status`).send({ status: 'CANCELLED' });
    expect(res.status).toBe(200);
    expect(res.body.data.status).toBe('CANCELLED');
  });

  it('[SM-6] Tolak: CANCELLED → reaktivasi apa pun (terminal state)', async () => {
    await request(app).put(`/api/orders/${orderId}/status`).send({ status: 'CANCELLED' });
    const res = await request(app).put(`/api/orders/${orderId}/status`).send({ status: 'CONFIRMED' });
    expect(res.status).toBe(400);
  });

  it('[SM-7] Tolak: DRAFT → COMPLETED (loncati CONFIRMED)', async () => {
    const res = await request(app).put(`/api/orders/${orderId}/status`).send({ status: 'COMPLETED' });
    expect(res.status).toBe(400);
  });

  it('[SM-8] harus mengembalikan 400 untuk status yang tidak dikenal', async () => {
    const res = await request(app).put(`/api/orders/${orderId}/status`).send({ status: 'INVALID' });
    expect(res.status).toBe(400);
  });

  it('[SM-9] harus mengembalikan 404 untuk ID pesanan yang tidak ditemukan', async () => {
    const res = await request(app).put('/api/orders/tidak-ada/status').send({ status: 'CONFIRMED' });
    expect(res.status).toBe(404);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/orders/:id
// ─────────────────────────────────────────────────────────────────────────────
describe('GET /api/orders/:id', () => {
  it('[RED-11] harus mengembalikan detail pesanan yang ada', async () => {
    const create = await request(app).post('/api/orders').send(VALID_ORDER);
    const res    = await request(app).get(`/api/orders/${create.body.data.id}`);
    expect(res.status).toBe(200);
    expect(res.body.data.nama_pembeli).toBe('Budi Santoso');
  });

  it('[RED-12] harus mengembalikan 404 untuk pesanan yang tidak ada', async () => {
    const res = await request(app).get('/api/orders/tidak-ada');
    expect(res.status).toBe(404);
  });
});

describe('DELETE /api/orders/:id and /api/orders/drafts', () => {
  it('[DRAFT-1] harus menghapus draft pesanan dan mengembalikan stok produk', async () => {
    const createRes = await request(app)
      .post('/api/orders')
      .set(makeUserAuthHeader())
      .send({ ...VALID_ORDER, checkout_batch_id: 'batch-1' });

    expect(createRes.status).toBe(201);
    expect(ProductModel.findById('prod-test-1').stok).toBe(8);

    const deleteRes = await request(app)
      .delete(`/api/orders/${createRes.body.data.id}`)
      .set(makeUserAuthHeader());

    expect(deleteRes.status).toBe(200);
    expect(ProductModel.findById('prod-test-1').stok).toBe(10);
    expect(OrderModel.findById(createRes.body.data.id)).toBeNull();
  });

  it('[DRAFT-2] harus menghapus banyak draft checkout sekaligus', async () => {
    const tokenHeader = makeUserAuthHeader({ id: 'user-batch-001', email: 'batch@test.com' });
    const first = await request(app)
      .post('/api/orders')
      .set(tokenHeader)
      .send({ ...VALID_ORDER, email: 'batch@test.com', checkout_batch_id: 'batch-2' });
    const second = await request(app)
      .post('/api/orders')
      .set(tokenHeader)
      .send({ ...VALID_ORDER, product_id: 'prod-test-2', jumlah: 3, email: 'batch@test.com', checkout_batch_id: 'batch-2' });

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);

    const deleteRes = await request(app)
      .delete('/api/orders/drafts')
      .set(tokenHeader)
      .send({ orderIds: [first.body.data.id, second.body.data.id] });

    expect(deleteRes.status).toBe(200);
    expect(OrderModel.findById(first.body.data.id)).toBeNull();
    expect(OrderModel.findById(second.body.data.id)).toBeNull();
    expect(ProductModel.findById('prod-test-1').stok).toBe(10);
    expect(ProductModel.findById('prod-test-2').stok).toBe(50);
  });
});

describe('GET /api/orders/analytics', () => {
  it('mengembalikan ringkasan omzet tiket untuk admin', async () => {
    const first = await request(app).post('/api/orders').send(VALID_ORDER);
    const second = await request(app).post('/api/orders').send({ ...VALID_ORDER, product_id: 'prod-test-2', jumlah: 3 });

    await request(app).put(`/api/orders/${first.body.data.id}/status`).send({ status: 'CONFIRMED' });
    await request(app).put(`/api/orders/${second.body.data.id}/status`).send({ status: 'CONFIRMED' });

    const res = await request(app)
      .get('/api/orders/analytics')
      .set(makeAdminAuthHeader());

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.totals.total_orders).toBe(2);
    expect(res.body.data.totals.total_tickets).toBe(5);
    expect(Array.isArray(res.body.data.categories)).toBe(true);
    expect(Array.isArray(res.body.data.products)).toBe(true);
    expect(Array.isArray(res.body.data.orders)).toBe(true);
    expect(res.body.data.orders[0].buyer_name).toBeTruthy();
    expect(res.body.data.orders[0].buyer_email).toBeTruthy();
  });

  it('menghormati filter tanggal penjualan pada analytics', async () => {
    const create = await request(app).post('/api/orders').send(VALID_ORDER);
    await request(app).put(`/api/orders/${create.body.data.id}/status`).send({ status: 'CONFIRMED' });

    const today = new Date().toISOString().slice(0, 10);
    const res = await request(app)
      .get(`/api/orders/analytics?purchaseDateFrom=${today}&purchaseDateTo=${today}`)
      .set(makeAdminAuthHeader());

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.totals.total_orders).toBeGreaterThanOrEqual(1);
  });
});

describe('Order ownership and fulfillment artifacts', () => {
  it('[OWN-1] pesanan user tetap muncul di akun walau email checkout berbeda', async () => {
    const token = makeUserToken();

    const create = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ ...VALID_ORDER, email: 'checkout-berbeda@mail.com' });

    expect(create.status).toBe(201);
    expect(create.body.data.user_id).toBe('user-001');
    expect(create.body.data.email).toBe('checkout-berbeda@mail.com');

    const list = await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${token}`);

    expect(list.status).toBe(200);
    expect(list.body.data).toHaveLength(1);
    expect(list.body.data[0].id).toBe(create.body.data.id);
  });

  it('[OWN-2] upload bukti pembayaran menandai pesanan sedang diverifikasi', async () => {
    const token = makeUserToken();

    const create = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send(VALID_ORDER);

    const res = await request(app)
      .post(`/api/orders/${create.body.data.id}/payment-proof`)
      .set('Authorization', `Bearer ${token}`)
      .attach('bukti', Buffer.from('fake-image-content'), 'proof.png');

    expect(res.status).toBe(200);

    const order = OrderModel.findById(create.body.data.id);
    expect(order.payment_verification_status).toBe('UNDER_REVIEW');
    expect(order.payment_proof_uploaded_at).toBeTruthy();
  });

  it('[OWN-3] tiket PDF resmi bisa diunduh setelah pembayaran dikonfirmasi', async () => {
    const create = await request(app).post('/api/orders').send(VALID_ORDER);
    const orderId = create.body.data.id;

    const confirm = await request(app)
      .put(`/api/orders/${orderId}/status`)
      .send({ status: 'CONFIRMED' });

    expect(confirm.status).toBe(200);
    expect(confirm.body.data.ticket_files).toHaveLength(2);
    expect(confirm.body.data.struk).toBeTruthy();

    const ticket = await request(app).get(`/api/orders/${orderId}/tickets/1`);
    expect(ticket.status).toBe(200);
    expect(ticket.headers['content-type']).toContain('application/pdf');
  });

  it('[OWN-4] struk dan tiket image resmi bisa diunduh dari akun setelah pembayaran dikonfirmasi', async () => {
    const create = await request(app).post('/api/orders').send(VALID_ORDER);
    const orderId = create.body.data.id;

    await request(app)
      .put(`/api/orders/${orderId}/status`)
      .send({ status: 'CONFIRMED' });

    const strukImage = await request(app).get(`/api/orders/${orderId}/struk/image`);
    expect(strukImage.status).toBe(200);
    expect(strukImage.headers['content-type']).toContain('image/svg+xml');

    const ticketImage = await request(app).get(`/api/orders/${orderId}/tickets/1/image`);
    expect(ticketImage.status).toBe(200);
    expect(ticketImage.headers['content-type']).toContain('image/svg+xml');
    const svgMarkup = ticketImage.text || ticketImage.body.toString('utf8');
    expect(svgMarkup).toContain('KONSER SPEKTAKULER 2026');
    expect(svgMarkup).toContain('data:image/png;base64');
    expect(svgMarkup).toContain('19:45 WITA');
  });
});
