'use strict';

const request = require('supertest');
const app = require('../../src/app');
const ProductModel = require('../../src/models/Product');
const OrderModel = require('../../src/models/Order');
const TicketScanModel = require('../../src/models/TicketScan');
const pdfService = require('../../src/services/pdfService');

function makeScannerAuth(role = 'scanner') {
  const payload = {
    id: role === 'admin' ? 'admin-001' : 'scanner-001',
    nama: role === 'admin' ? 'Admin Festival' : 'Petugas Scanner',
    email: role === 'admin' ? '105841109023@student.unismuh.ac.id' : 'izhardulgom@gmail.com',
    role,
  };
  return `Bearer ${Buffer.from(JSON.stringify(payload)).toString('base64')}`;
}

const PRODUCT = {
  id: 'scan-prod-1',
  event_id: 'scan-event-1',
  nama_event: 'Scanner Fest 2026',
  nama_produk: 'Scanner Fest 2026 — VVIP',
  kategori: 'VVIP',
  deskripsi: 'Test scanner',
  status: 'PUBLISHED',
  sales_start_at: '2026-08-01T10:00',
  sales_end_at: '2026-12-31T23:00',
  harga: 500000,
  stok: 20,
  tanggal: '2026-12-31',
  waktu: '20:00',
  zona_waktu: 'WITA',
  gate_info: 'Gate buka 18:30',
  venue: 'Makassar',
  created_at: new Date().toISOString(),
};

function createBaseOrder(overrides = {}) {
  const created = OrderModel.create({
    product_id: PRODUCT.id,
    event_id: PRODUCT.event_id,
    nama_event: PRODUCT.nama_event,
    nama_produk: PRODUCT.nama_produk,
    kategori: PRODUCT.kategori,
    harga_satuan: PRODUCT.harga,
    jumlah: 2,
    nama_pembeli: 'Petugas Gerbang',
    telepon: '08123456789',
    email: 'gate@test.com',
    tanggal: PRODUCT.tanggal,
    waktu: PRODUCT.waktu,
    zona_waktu: PRODUCT.zona_waktu,
    gate_info: PRODUCT.gate_info,
    venue: PRODUCT.venue,
    metode_pembayaran: 'bank',
    ...overrides,
  });

  return OrderModel.update(created.id, {
    status: overrides.status || 'CONFIRMED',
    payment_verification_status: overrides.payment_verification_status || 'APPROVED',
  });
}

beforeEach(() => {
  ProductModel._reset([PRODUCT]);
  OrderModel._reset();
  TicketScanModel._reset();
});

describe('POST /api/scan-ticket', () => {
  it('mengembalikan tiket valid saat QR benar dan belum pernah dipindai', async () => {
    const order = createBaseOrder();
    const ticketId = pdfService.buildTicketId(order, 1);
    const res = await request(app).post('/api/scan-ticket').set('Authorization', makeScannerAuth()).send({
      qrPayload: `${ticketId}|${order.id.toUpperCase()}`,
      action: 'validate',
    });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.validation_status).toBe('VALID');
    expect(res.body.data.ticket.ticket_id).toBe(ticketId);
    expect(res.body.data.check_in.checked_in).toBe(false);
  });

  it('mencatat check-in pertama dan menandai tiket sudah digunakan', async () => {
    const order = createBaseOrder();
    const ticketId = pdfService.buildTicketId(order, 1);
    const res = await request(app).post('/api/scan-ticket').set('Authorization', makeScannerAuth()).send({
      qrPayload: `${ticketId}|${order.id.toUpperCase()}`,
      action: 'checkin',
    });

    expect(res.status).toBe(200);
    expect(res.body.data.validation_status).toBe('VALID');
    expect(res.body.data.check_in.checked_in).toBe(true);
    expect(TicketScanModel.findByTicketId(ticketId)).not.toBeNull();
  });

  it('mengembalikan status sudah digunakan saat tiket dipindai ulang', async () => {
    const order = createBaseOrder();
    const ticketId = pdfService.buildTicketId(order, 1);
    await request(app).post('/api/scan-ticket').set('Authorization', makeScannerAuth()).send({
      qrPayload: `${ticketId}|${order.id.toUpperCase()}`,
      action: 'checkin',
    });

    const res = await request(app).post('/api/scan-ticket').set('Authorization', makeScannerAuth()).send({
      qrPayload: `${ticketId}|${order.id.toUpperCase()}`,
      action: 'validate',
    });

    expect(res.status).toBe(200);
    expect(res.body.data.validation_status).toBe('ALREADY_USED');
    expect(res.body.data.check_in.checked_in).toBe(true);
    expect(res.body.data.check_in.first_scanned_at).toBeTruthy();
  });

  it('mengembalikan invalid jika QR tidak terdaftar', async () => {
    const res = await request(app).post('/api/scan-ticket').set('Authorization', makeScannerAuth()).send({
      qrPayload: 'TIX-FEST-001-AAAA|unknown-order-id',
      action: 'validate',
    });

    expect(res.status).toBe(200);
    expect(res.body.data.validation_status).toBe('INVALID');
  });

  it('mengembalikan invalid jika pembayaran belum dikonfirmasi', async () => {
    const order = createBaseOrder({ status: 'DRAFT', payment_verification_status: 'WAITING_FOR_PROOF' });
    const ticketId = pdfService.buildTicketId(order, 1);
    const res = await request(app).post('/api/scan-ticket').set('Authorization', makeScannerAuth()).send({
      qrPayload: `${ticketId}|${order.id.toUpperCase()}`,
      action: 'validate',
    });

    expect(res.status).toBe(200);
    expect(res.body.data.validation_status).toBe('INVALID');
    expect(res.body.data.ticket.payment_status).toBe('WAITING_FOR_PROOF');
  });

  it('menolak akses scan tanpa login petugas', async () => {
    const order = createBaseOrder();
    const ticketId = pdfService.buildTicketId(order, 1);
    const res = await request(app).post('/api/scan-ticket').send({
      qrPayload: `${ticketId}|${order.id.toUpperCase()}`,
      action: 'validate',
    });

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });
});

describe('GET /api/scan-ticket/history', () => {
  it('mengembalikan ringkasan event dan daftar scan untuk dashboard panitia', async () => {
    const order = createBaseOrder();
    const ticketId = pdfService.buildTicketId(order, 1);
    await request(app).post('/api/scan-ticket').set('Authorization', makeScannerAuth()).send({
      qrPayload: `${ticketId}|${order.id.toUpperCase()}`,
      action: 'checkin',
    });

    const res = await request(app)
      .get('/api/scan-ticket/history')
      .set('Authorization', makeScannerAuth());

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(Array.isArray(res.body.data.summaries)).toBe(true);
    expect(Array.isArray(res.body.data.scans)).toBe(true);
    expect(res.body.data.summaries[0].event_name).toBe(PRODUCT.nama_event);
    expect(res.body.data.scans[0].ticket_id).toBe(ticketId);
  });

  it('dapat mengarsipkan dan memulihkan riwayat scan per event', async () => {
    const order = createBaseOrder();
    const ticketId = pdfService.buildTicketId(order, 1);
    const eventKey = order.event_id;

    await request(app).post('/api/scan-ticket').set('Authorization', makeScannerAuth()).send({
      qrPayload: `${ticketId}|${order.id.toUpperCase()}`,
      action: 'checkin',
    });

    const archiveRes = await request(app)
      .put('/api/scan-ticket/history/archive')
      .set('Authorization', makeScannerAuth())
      .send({ eventKey });

    expect(archiveRes.status).toBe(200);

    const archivedList = await request(app)
      .get('/api/scan-ticket/history/archive')
      .set('Authorization', makeScannerAuth());

    expect(archivedList.status).toBe(200);
    expect(archivedList.body.data[0].event_id).toBe(eventKey);

    const restoreRes = await request(app)
      .put('/api/scan-ticket/history/archive/restore')
      .set('Authorization', makeScannerAuth())
      .send({ eventKey });

    expect(restoreRes.status).toBe(200);
  });
});