'use strict';

const EventModel = require('../models/Event');
const ProductModel = require('../models/Product');
const { validateProduct } = require('../utils/validators');
const { successResponse, errorResponse } = require('../utils/responseHelper');
const { parseBearerUser, isAdminUser } = require('../utils/authToken');

function getSalesState(product, now = new Date()) {
  if (product.status !== ProductModel.PRODUCT_STATUS.PUBLISHED) return 'DRAFT';

  const start = new Date(product.sales_start_at);
  const end = new Date(product.sales_end_at);
  if (!Number.isNaN(start.getTime()) && now < start) return 'UPCOMING';
  if (!Number.isNaN(end.getTime()) && now > end) return 'ENDED';
  return 'ON_SALE';
}

function decorateProduct(product) {
  const now = new Date();
  const salesState = getSalesState(product, now);
  return {
    ...product,
    sales_state: salesState,
    can_checkout: salesState === 'ON_SALE' && product.stok > 0,
    countdown_target: salesState === 'UPCOMING'
      ? product.sales_start_at
      : (salesState === 'ON_SALE' ? product.sales_end_at : null),
    countdown_mode: salesState === 'UPCOMING'
      ? 'starts_in'
      : (salesState === 'ON_SALE' ? 'ends_in' : null),
  };
}

function buildEventPayload(data) {
  return {
    nama_event: data.nama_event,
    tanggal: data.tanggal,
    waktu: data.waktu,
    zona_waktu: data.zona_waktu || 'WIB',
    gate_info: data.gate_info || '',
    venue: data.venue,
    status: data.status,
    sales_start_at: data.sales_start_at,
    sales_end_at: data.sales_end_at,
  };
}

function attachEventData(data, event) {
  return {
    ...data,
    event_id: event.id,
    nama_event: event.nama_event,
    tanggal: event.tanggal,
    waktu: event.waktu,
    zona_waktu: event.zona_waktu,
    gate_info: event.gate_info || '',
    venue: event.venue,
    status: event.status,
    sales_start_at: event.sales_start_at,
    sales_end_at: event.sales_end_at,
  };
}

const getAllProducts = (req, res) => {
  const user = parseBearerUser(req);
  const products = user && isAdminUser(user) ? ProductModel.findAll() : ProductModel.findPublished();
  return successResponse(res, 200, 'Daftar produk berhasil diambil', products.map(decorateProduct));
};

const getProductById = (req, res) => {
  const product = ProductModel.findById(req.params.id);
  if (!product) return errorResponse(res, 404, `Produk '${req.params.id}' tidak ditemukan`);
  return successResponse(res, 200, 'Detail produk berhasil diambil', decorateProduct(product));
};

const createProduct = (req, res) => {
  let payload = req.body;
  if (payload.event_id) {
    const event = EventModel.findById(payload.event_id);
    if (!event) return errorResponse(res, 404, `Event '${payload.event_id}' tidak ditemukan`);
    payload = attachEventData(payload, event);
  }

  const { valid, errors } = validateProduct(payload);
  if (!valid) return errorResponse(res, 400, 'Validasi gagal', errors);

  if (!payload.event_id) {
    const event = EventModel.create(buildEventPayload(payload));
    payload = attachEventData(payload, event);
  }

  return successResponse(res, 201, 'Produk berhasil ditambahkan', ProductModel.create(payload));
};

const updateProduct = (req, res) => {
  const existing = ProductModel.findById(req.params.id);
  if (!existing) return errorResponse(res, 404, `Produk '${req.params.id}' tidak ditemukan`);

  const merged = { ...existing, ...req.body };
  let payload = merged;

  const selectedEventId = req.body.event_id || existing.event_id;
  if (selectedEventId) {
    if (existing.event_id === selectedEventId) {
      const updatedEvent = EventModel.update(selectedEventId, buildEventPayload(merged));
      if (!updatedEvent) return errorResponse(res, 404, `Event '${selectedEventId}' tidak ditemukan`);
      payload = attachEventData(merged, updatedEvent);
    } else {
      const targetEvent = EventModel.findById(selectedEventId);
      if (!targetEvent) return errorResponse(res, 404, `Event '${selectedEventId}' tidak ditemukan`);
      payload = attachEventData(merged, targetEvent);
    }
  }

  // Merge with existing so partial updates still pass full validation
  const { valid, errors } = validateProduct(payload);
  if (!valid) return errorResponse(res, 400, 'Validasi gagal', errors);

  return successResponse(res, 200, 'Produk berhasil diperbarui', ProductModel.update(req.params.id, payload));
};

const deleteProduct = (req, res) => {
  const deleted = ProductModel.delete(req.params.id);
  if (!deleted) return errorResponse(res, 404, `Produk '${req.params.id}' tidak ditemukan`);
  return successResponse(res, 200, 'Produk berhasil dihapus', deleted);
};

module.exports = { getAllProducts, getProductById, createProduct, updateProduct, deleteProduct };
