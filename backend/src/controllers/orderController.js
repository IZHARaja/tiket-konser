'use strict';

const path     = require('path');
const fs       = require('fs');
const multer   = require('multer');
const OrderModel   = require('../models/Order');
const ProductModel = require('../models/Product');
const { validateOrderCheckout } = require('../utils/validators');
const { successResponse, errorResponse } = require('../utils/responseHelper');
const emailService = require('../services/emailService');
const pdfService   = require('../services/pdfService');
const { parseBearerUser, isAdminUser } = require('../utils/authToken');

function mergeUniqueOrders(...groups) {
  const byId = new Map();
  groups.flat().forEach((order) => {
    if (order?.id) byId.set(order.id, order);
  });
  return Array.from(byId.values());
}

function canAccessOrder(order, user) {
  if (!user) return true;
  if (isAdminUser(user)) return true;
  return Boolean(
    (order.user_id && order.user_id === user.id)
    || (order.account_email && order.account_email === user.email)
  );
}

function canDeleteDraftOrder(order) {
  return order.status === OrderModel.ORDER_STATUS.DRAFT && !order.payment_proof;
}

function shouldSendEmails() {
  return process.env.NODE_ENV !== 'test';
}

function parsePagination(query, defaults = { page: 1, pageSize: 25 }) {
  const page = Math.max(1, Number(query.page) || defaults.page);
  const pageSizeRaw = query.pageSize || defaults.pageSize;
  const pageSize = pageSizeRaw === 'all' ? 'all' : Math.max(1, Number(pageSizeRaw) || defaults.pageSize);
  return { page, pageSize };
}

function buildOrderQueryOptions(req, archived = false) {
  const { page, pageSize } = parsePagination(req.query, { page: 1, pageSize: archived ? 10 : 25 });
  return {
    archived,
    eventTerm: req.query.event || '',
    buyerTerm: req.query.buyer || '',
    paymentStatus: req.query.paymentStatus || '',
    eventDateFrom: req.query.eventDateFrom || '',
    eventDateTo: req.query.eventDateTo || '',
    purchaseDateFrom: req.query.purchaseDateFrom || '',
    purchaseDateTo: req.query.purchaseDateTo || '',
    sort: req.query.sort || 'newest',
    page,
    pageSize,
  };
}

function getSalesState(product, now = new Date()) {
  if (product.status !== ProductModel.PRODUCT_STATUS.PUBLISHED) return 'DRAFT';

  const start = new Date(product.sales_start_at);
  const end = new Date(product.sales_end_at);
  if (!Number.isNaN(start.getTime()) && now < start) return 'UPCOMING';
  if (!Number.isNaN(end.getTime()) && now > end) return 'ENDED';
  return 'ON_SALE';
}

function countUserTicketsForSameEvent({ user, checkoutEmail, product }) {
  return OrderModel.getActiveQuantityByUserAndEvent({
    userId: user?.id || null,
    accountEmail: user?.email || '',
    checkoutEmail,
    eventId: product.event_id || '',
    namaEvent: product.nama_event || product.nama_produk,
    tanggal: product.tanggal || '',
    venue: product.venue || '',
  });
}

function buildTicketFileName(orderId, index) {
  return `${orderId}_ticket_${String(index).padStart(2, '0')}.pdf`;
}

function buildUploadPath(filename) {
  return path.join(uploadDir, filename);
}

function hasAllTicketFiles(order) {
  return Array.isArray(order.ticket_files)
    && order.ticket_files.length === order.jumlah
    && order.ticket_files.every((ticket) => fs.existsSync(buildUploadPath(ticket.filename)));
}

async function ensureOrderArtifacts(order) {
  const latest = OrderModel.findById(order.id) || order;

  let ticketFiles = latest.ticket_files || [];
  if (!hasAllTicketFiles(latest)) {
    ticketFiles = [];
    for (let index = 1; index <= latest.jumlah; index += 1) {
      const filename = buildTicketFileName(latest.id, index);
      const filePath = buildUploadPath(filename);
      const buffer = await pdfService.buildSingleTicketPDF(latest, index);

      fs.writeFileSync(filePath, buffer);
      ticketFiles.push({
        index,
        ticket_id: pdfService.buildTicketId(latest, index),
        filename,
      });
    }
  }

  let struk = latest.struk;
  if (!struk || !fs.existsSync(buildUploadPath(struk))) {
    struk = `${latest.id}_struk.pdf`;
    const strukBuffer = await pdfService.buildStrukPDF(latest);
    fs.writeFileSync(buildUploadPath(struk), strukBuffer);
  }

  return OrderModel.update(latest.id, { ticket_files: ticketFiles, struk });
}
// ── Multer setup ─────────────────────────────────────────────────────────────
const uploadDir = path.join(__dirname, '../../uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  // Filename: <orderId>_proof.<ext>  — safe, no user input in name
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '');
    cb(null, `${req.params.id}_proof${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (_req, file, cb) => {
    if (/\.(jpe?g|png|pdf)$/i.test(file.originalname)) cb(null, true);
    else cb(new Error('Hanya file JPG, PNG, atau PDF yang diizinkan'));
  },
});

// Export middleware agar route bisa pasang
const uploadMiddleware = upload.single('bukti');

const createOrder = async (req, res) => {
  const user = parseBearerUser(req);
  const { valid, errors } = validateOrderCheckout(req.body);
  if (!valid) return errorResponse(res, 400, 'Validasi checkout gagal', errors);

  const product = ProductModel.findById(req.body.product_id);
  if (!product) return errorResponse(res, 404, `Produk '${req.body.product_id}' tidak ditemukan`);

  const salesState = getSalesState(product);
  if (salesState === 'DRAFT') {
    return errorResponse(res, 400, 'Kategori tiket ini masih draft dan belum diluncurkan admin');
  }
  if (salesState === 'UPCOMING') {
    return errorResponse(res, 400, 'Penjualan tiket ini belum dimulai');
  }
  if (salesState === 'ENDED') {
    return errorResponse(res, 400, 'Periode penjualan tiket ini sudah berakhir');
  }

  const existingQty = countUserTicketsForSameEvent({
    user,
    checkoutEmail: req.body.email,
    product,
  });
  const requestedQty = Number(req.body.jumlah);
  const totalQty = existingQty + requestedQty;

  if (totalQty > 10) {
    return errorResponse(
      res,
      400,
      `Batas maksimal 10 tiket untuk event '${product.nama_event || product.nama_produk}' telah terlampaui. Anda sudah memiliki ${existingQty} tiket untuk event ini.`
    );
  }

  if (product.stok < req.body.jumlah) {
    return errorResponse(
      res, 400,
      `Stok tidak mencukupi. Diminta: ${req.body.jumlah}, tersedia: ${product.stok}`
    );
  }

  ProductModel.decreaseStock(product.id, req.body.jumlah);

  const order = OrderModel.create({
    product_id:        product.id,
    event_id:          product.event_id || null,
    checkout_batch_id: req.body.checkout_batch_id || null,
    user_id:           user?.id || null,
    account_email:     user?.email || null,
    nama_event:        product.nama_event || product.nama_produk,
    nama_produk:       product.nama_produk,
    kategori:          product.kategori,
    harga_satuan:      product.harga,
    tanggal:           product.tanggal,
    waktu:             product.waktu,
    zona_waktu:        product.zona_waktu || 'WIB',
    gate_info:         product.gate_info || '',
    venue:             product.venue,
    jumlah:            req.body.jumlah,
    nama_pembeli:      req.body.nama_pembeli,
    telepon:           req.body.telepon,
    email:             req.body.email,
    alamat_pengiriman: req.body.alamat_pengiriman || '',
    metode_pembayaran: req.body.metode_pembayaran || '',
  });

  // Kirim email konfirmasi (fire-and-forget, tidak blokir respons)
  if (shouldSendEmails()) {
    emailService.sendOrderConfirmation(order).catch(() => {});
  }

  return successResponse(res, 201, 'Pesanan berhasil dibuat dengan status DRAFT', order);
};

const getOrderById = (req, res) => {
  const user = parseBearerUser(req);
  const order = OrderModel.findById(req.params.id);
  if (!order) return errorResponse(res, 404, `Pesanan '${req.params.id}' tidak ditemukan`);
  if (!canAccessOrder(order, user)) return errorResponse(res, 403, 'Anda tidak berhak mengakses pesanan ini');
  return successResponse(res, 200, 'Detail pesanan berhasil diambil', order);
};

const updateOrderStatus = async (req, res) => {
  const user = parseBearerUser(req);
  if (user && !isAdminUser(user)) {
    return errorResponse(res, 403, 'Hanya admin yang dapat mengubah status pesanan');
  }

  const { status } = req.body;
  const valid = Object.values(OrderModel.ORDER_STATUS);

  if (!status || !valid.includes(status)) {
    return errorResponse(res, 400, `Status tidak valid. Pilihan: ${valid.join(', ')}`);
  }

  const result = OrderModel.updateStatus(req.params.id, status);
  if (!result.success) {
    if (result.reason === 'NOT_FOUND') {
      return errorResponse(res, 404, `Pesanan '${req.params.id}' tidak ditemukan`);
    }
    return errorResponse(
      res, 400,
      `Transisi status tidak valid: ${result.currentStatus} → ${result.requestedStatus}`
    );
  }

// Kirim e-ticket saat admin konfirmasi pembayaran
  if (status === 'CONFIRMED') {
    OrderModel.update(req.params.id, {
      payment_verification_status: 'APPROVED',
      payment_verified_at: new Date().toISOString(),
      last_customer_notice: 'Pembayaran berhasil diverifikasi. Notifikasi email akan dikirim ke email checkout Anda.',
    });
    const readyOrder = await ensureOrderArtifacts(OrderModel.findById(req.params.id));

    if (shouldSendEmails()) {
      const mailResult = await emailService.sendETicket(readyOrder);
      if (mailResult.success) {
        OrderModel.update(req.params.id, {
          ticket_email_sent_at: new Date().toISOString(),
          last_customer_notice: `Pembayaran sukses. Notifikasi telah dikirim ke ${readyOrder.email}. Tiket dan struk tersedia di akun Anda.`,
        });
      } else {
        OrderModel.update(req.params.id, {
          last_customer_notice: `Pembayaran sukses, tetapi notifikasi email ke ${readyOrder.email} gagal dikirim${mailResult.error ? `: ${mailResult.error}` : '.'} Tiket dan struk tetap tersedia di akun Anda.`,
        });
      }
    } else {
      OrderModel.update(req.params.id, {
        last_customer_notice: 'Pembayaran sukses. Tiket dan struk resmi sudah tersedia di akun Anda.',
      });
    }
  }

  if (status === 'COMPLETED') {
    await ensureOrderArtifacts(OrderModel.findById(req.params.id));
    OrderModel.update(req.params.id, {
      completed_at: new Date().toISOString(),
      last_customer_notice: 'Pesanan selesai. E-ticket dan struk siap digunakan.',
    });
  }

  if (status === 'CANCELLED') {
    OrderModel.update(req.params.id, {
      payment_verification_status: result.order.payment_proof ? 'REJECTED' : 'WAITING_FOR_PROOF',
      last_customer_notice: 'Pesanan dibatalkan.',
    });
  }

  return successResponse(
    res,
    200,
    `Status pesanan diubah menjadi ${status}`,
    OrderModel.findById(req.params.id)
  );
};

// Unduh struk pembayaran PDF
const getStruk = async (req, res) => {
  const user = parseBearerUser(req);
  let order = OrderModel.findById(req.params.id);
  if (!order) return errorResponse(res, 404, 'Pesanan tidak ditemukan');
  if (!canAccessOrder(order, user)) return errorResponse(res, 403, 'Anda tidak berhak mengakses pesanan ini');
  if (!order.struk && [OrderModel.ORDER_STATUS.CONFIRMED, OrderModel.ORDER_STATUS.COMPLETED].includes(order.status)) {
    order = await ensureOrderArtifacts(order);
  }
  if (!order.struk) return errorResponse(res, 404, 'Struk belum tersedia. Konfirmasi admin diperlukan.');

  const filePath = buildUploadPath(order.struk);
  if (!fs.existsSync(filePath)) return errorResponse(res, 404, 'File struk tidak ditemukan di server');

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="struk-${req.params.id.substring(0, 8).toUpperCase()}.pdf"`);
  return res.sendFile(filePath);
};

const getStrukImage = async (req, res) => {
  const user = parseBearerUser(req);
  let order = OrderModel.findById(req.params.id);
  if (!order) return errorResponse(res, 404, 'Pesanan tidak ditemukan');
  if (!canAccessOrder(order, user)) return errorResponse(res, 403, 'Anda tidak berhak mengakses struk ini');
  if (![OrderModel.ORDER_STATUS.CONFIRMED, OrderModel.ORDER_STATUS.COMPLETED].includes(order.status)) {
    return errorResponse(res, 404, 'Struk belum tersedia. Konfirmasi admin diperlukan.');
  }

  if (!order.struk) {
    order = await ensureOrderArtifacts(order);
  }

  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="struk-${req.params.id.substring(0, 8).toUpperCase()}.svg"`);
  return res.send(await pdfService.buildStrukSVG(order));
};

const getTicketFile = async (req, res) => {
  const user = parseBearerUser(req);
  let order = OrderModel.findById(req.params.id);
  if (!order) return errorResponse(res, 404, 'Pesanan tidak ditemukan');
  if (!canAccessOrder(order, user)) return errorResponse(res, 403, 'Anda tidak berhak mengakses tiket ini');

  if (![OrderModel.ORDER_STATUS.CONFIRMED, OrderModel.ORDER_STATUS.COMPLETED].includes(order.status)) {
    return errorResponse(res, 404, 'Tiket belum tersedia. Konfirmasi admin diperlukan.');
  }

  if (!hasAllTicketFiles(order)) {
    order = await ensureOrderArtifacts(order);
  }

  const index = Number(req.params.index);
  if (!Number.isInteger(index) || index < 1) {
    return errorResponse(res, 400, 'Nomor tiket tidak valid');
  }

  const ticket = (order.ticket_files || []).find((item) => item.index === index);
  if (!ticket) return errorResponse(res, 404, 'Tiket tidak ditemukan');

  const filePath = buildUploadPath(ticket.filename);
  if (!fs.existsSync(filePath)) return errorResponse(res, 404, 'File tiket tidak ditemukan di server');

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${ticket.ticket_id}.pdf"`);
  return res.sendFile(filePath);
};

const getTicketImage = async (req, res) => {
  const user = parseBearerUser(req);
  let order = OrderModel.findById(req.params.id);
  if (!order) return errorResponse(res, 404, 'Pesanan tidak ditemukan');
  if (!canAccessOrder(order, user)) return errorResponse(res, 403, 'Anda tidak berhak mengakses tiket ini');

  if (![OrderModel.ORDER_STATUS.CONFIRMED, OrderModel.ORDER_STATUS.COMPLETED].includes(order.status)) {
    return errorResponse(res, 404, 'Tiket belum tersedia. Konfirmasi admin diperlukan.');
  }

  if (!hasAllTicketFiles(order)) {
    order = await ensureOrderArtifacts(order);
  }

  const index = Number(req.params.index);
  if (!Number.isInteger(index) || index < 1) {
    return errorResponse(res, 400, 'Nomor tiket tidak valid');
  }

  const ticket = (order.ticket_files || []).find((item) => item.index === index);
  if (!ticket) return errorResponse(res, 404, 'Tiket tidak ditemukan');

  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${ticket.ticket_id}.svg"`);
  return res.send(await pdfService.buildTicketSVG(order, index));
};

const getAllOrders = (_req, res) => {
  const { email } = _req.query;
  const user = parseBearerUser(_req);

  const queryOptions = buildOrderQueryOptions(_req, false);
  queryOptions.email = user && !isAdminUser(user) ? '' : (email || '');
  queryOptions.userId = user && !isAdminUser(user) ? user.id : null;
  queryOptions.accountEmail = user && !isAdminUser(user) ? (user.email || '') : '';
  queryOptions.checkoutEmail = user && !isAdminUser(user) ? (user.email || '') : '';

  const result = OrderModel.queryOrders(queryOptions);

  return res.status(200).json({
    success: true,
    message: `${result.meta.total} pesanan ditemukan`,
    data: result.items,
    meta: result.meta,
  });
};

const getArchivedOrders = (_req, res) => {
  const result = OrderModel.queryArchivedFolders(buildOrderQueryOptions(_req, true));

  return res.status(200).json({
    success: true,
    message: `${result.meta.total} drive arsip ditemukan`,
    data: result.items,
    meta: result.meta,
  });
};

const getOrderAnalytics = (req, res) => {
  const user = parseBearerUser(req);
  if (!user || !isAdminUser(user)) {
    return errorResponse(res, 403, 'Hanya admin yang dapat mengakses analytics pesanan');
  }

  return successResponse(res, 200, 'Analytics penjualan berhasil diambil', OrderModel.getSalesAnalytics({
    purchaseDateFrom: String(req.query.purchaseDateFrom || '').trim(),
    purchaseDateTo: String(req.query.purchaseDateTo || '').trim(),
  }));
};

const hardDeleteArchivedOrder = (req, res) => {
  const result = OrderModel.hardDeleteArchived(req.params.id);
  if (!result.success) {
    if (result.reason === 'NOT_FOUND') return errorResponse(res, 404, 'Riwayat arsip tidak ditemukan');
    if (result.reason === 'NOT_ARCHIVED') return errorResponse(res, 400, 'Pesanan ini belum berada di arsip');
  }
  return successResponse(res, 200, 'Riwayat arsip berhasil dihapus permanen', result.order);
};

const deleteDraftOrder = (req, res) => {
  const user = parseBearerUser(req);
  if (!user) return errorResponse(res, 403, 'Anda harus login untuk menghapus draft pesanan');

  const order = OrderModel.findById(req.params.id);
  if (!order) return errorResponse(res, 404, `Pesanan '${req.params.id}' tidak ditemukan`);
  if (!canAccessOrder(order, user)) return errorResponse(res, 403, 'Anda tidak berhak menghapus draft pesanan ini');
  if (!canDeleteDraftOrder(order)) return errorResponse(res, 400, 'Hanya draft tanpa bukti pembayaran yang bisa dihapus');

  const result = OrderModel.deleteDrafts([req.params.id]);
  if (!result.success) return errorResponse(res, 400, 'Gagal menghapus draft pesanan');
  return successResponse(res, 200, 'Draft pesanan berhasil dihapus', result.orders[0]);
};

const deleteDraftOrders = (req, res) => {
  const user = parseBearerUser(req);
  if (!user) return errorResponse(res, 403, 'Anda harus login untuk menghapus draft pesanan');

  const orderIds = Array.isArray(req.body?.orderIds) ? Array.from(new Set(req.body.orderIds.filter(Boolean))) : [];
  if (!orderIds.length) return errorResponse(res, 400, 'orderIds wajib diisi');

  const orders = OrderModel.findManyByIds(orderIds);
  if (!orders.length || orders.length !== orderIds.length) return errorResponse(res, 404, 'Sebagian draft pesanan tidak ditemukan');
  if (orders.some((order) => !canAccessOrder(order, user))) return errorResponse(res, 403, 'Anda tidak berhak menghapus salah satu draft pesanan ini');
  if (orders.some((order) => !canDeleteDraftOrder(order))) return errorResponse(res, 400, 'Hanya draft tanpa bukti pembayaran yang bisa dihapus');

  const result = OrderModel.deleteDrafts(orderIds);
  if (!result.success) return errorResponse(res, 400, 'Gagal menghapus draft pesanan');
  return successResponse(res, 200, 'Draft pesanan terpilih berhasil dihapus', result.orders);
};

const hardDeleteArchivedOrdersByEvent = (req, res) => {
  const result = OrderModel.hardDeleteArchivedByEvent(req.params.eventId);
  if (!result.success) return errorResponse(res, 404, 'Drive arsip event tidak ditemukan');
  return successResponse(res, 200, 'Drive arsip event berhasil dihapus permanen', result.orders);
};

const hardDeleteArchivedOrdersByEvents = (req, res) => {
  const eventIds = Array.isArray(req.body?.eventIds) ? req.body.eventIds : [];
  const result = OrderModel.hardDeleteArchivedByEventIds(eventIds);
  if (!result.success) return errorResponse(res, 404, 'Drive arsip event tidak ditemukan');
  return successResponse(res, 200, 'Drive arsip event terpilih berhasil dihapus permanen', result.orders);
};

// Upload bukti pembayaran
const uploadPaymentProof = (req, res) => {
  const user = parseBearerUser(req);
  if (!req.file) return errorResponse(res, 400, 'File bukti pembayaran wajib dilampirkan');

  const order = OrderModel.findById(req.params.id);
  if (!order) return errorResponse(res, 404, `Pesanan '${req.params.id}' tidak ditemukan`);
  if (!canAccessOrder(order, user)) return errorResponse(res, 403, 'Anda tidak berhak mengunggah bukti untuk pesanan ini');

  OrderModel.update(req.params.id, {
    payment_proof: req.file.filename,
    payment_proof_uploaded_at: new Date().toISOString(),
    payment_verification_status: 'UNDER_REVIEW',
    last_customer_notice: 'Bukti pembayaran diterima dan sedang diverifikasi admin.',
  });
  return successResponse(res, 200, 'Bukti pembayaran berhasil diunggah', { filename: req.file.filename });
};

// Ambil/tampilkan file bukti pembayaran
const getPaymentProof = (req, res) => {
  const user = parseBearerUser(req);
  const order = OrderModel.findById(req.params.id);
  if (!order) return errorResponse(res, 404, 'Pesanan tidak ditemukan');
  if (!canAccessOrder(order, user)) return errorResponse(res, 403, 'Anda tidak berhak mengakses bukti pembayaran ini');
  if (!order.payment_proof) return errorResponse(res, 404, 'Bukti pembayaran belum diunggah');

  const filePath = path.join(uploadDir, order.payment_proof);
  if (!fs.existsSync(filePath)) return errorResponse(res, 404, 'File tidak ditemukan di server');

  res.sendFile(filePath);
};

module.exports = {
  createOrder,
  getOrderById,
  updateOrderStatus,
  getAllOrders,
  getArchivedOrders,
  getOrderAnalytics,
  hardDeleteArchivedOrder,
  deleteDraftOrder,
  deleteDraftOrders,
  hardDeleteArchivedOrdersByEvent,
  hardDeleteArchivedOrdersByEvents,
  uploadPaymentProof,
  uploadMiddleware,
  getPaymentProof,
  getStruk,
  getStrukImage,
  getTicketFile,
  getTicketImage,
};
