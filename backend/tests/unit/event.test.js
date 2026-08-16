'use strict';

const request = require('supertest');
const app = require('../../src/app');
const EventModel = require('../../src/models/Event');
const ProductModel = require('../../src/models/Product');
const OrderModel = require('../../src/models/Order');

beforeEach(() => {
  ProductModel._reset([]);
  OrderModel._reset();
  EventModel._reset([]);
});

describe('Event API', () => {
  const validEvent = {
    nama_event: 'Festival Pemisahan Event',
    tanggal: '2026-12-24',
    waktu: '20:00',
    zona_waktu: 'WITA',
    venue: 'Makassar',
    status: 'DRAFT',
    sales_start_at: '2026-09-01T10:00',
    sales_end_at: '2026-12-24T19:00',
  };

  it('[EV-1] harus berhasil membuat event baru', async () => {
    const res = await request(app).post('/api/events').send(validEvent);
    expect(res.status).toBe(201);
    expect(res.body.data.nama_event).toBe('Festival Pemisahan Event');
    expect(res.body.data.zona_waktu).toBe('WITA');
  });

  it('[EV-2] harus mengembalikan daftar event', async () => {
    await request(app).post('/api/events').send(validEvent);
    const res = await request(app).get('/api/events');
    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data[0].nama_event).toBe('Festival Pemisahan Event');
  });
});