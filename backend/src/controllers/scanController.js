'use strict';

const OrderModel = require('../models/Order');
const TicketScanModel = require('../models/TicketScan');
const pdfService = require('../services/pdfService');
const { parseBearerUser, hasScannerAccess } = require('../utils/authToken');

const VALID_ENTRY_STATUSES = new Set(['CONFIRMED', 'COMPLETED']);
const VALID_PAYMENT_STATUSES = new Set(['APPROVED']);

function parseQrPayload(qrPayload) {
  const raw = String(qrPayload || '').trim();
  if (!raw) return null;

  const [ticketId, orderId] = raw.split('|').map((value) => String(value || '').trim());
  if (!ticketId || !orderId) return null;

  return {
    raw,
    ticketId,
    orderId: orderId.toLowerCase(),
  };
}

function resolveTicketIndex(order, ticketId) {
  const existingTicket = (order.ticket_files || []).find((item) => item.ticket_id === ticketId);
  if (existingTicket) return existingTicket.index;

  for (let index = 1; index <= Number(order.jumlah || 0); index += 1) {
    if (pdfService.buildTicketId(order, index) === ticketId) return index;
  }

  return null;
}

function isOrderEligible(order) {
  return VALID_ENTRY_STATUSES.has(order.status) && VALID_PAYMENT_STATUSES.has(order.payment_verification_status);
}

function buildResult(status, message, extra = {}) {
  return {
    validation_status: status,
    screen_tone: status === 'VALID' ? 'green' : (status === 'ALREADY_USED' ? 'red' : 'dark'),
    headline: status === 'VALID'
      ? 'TIKET VALID'
      : (status === 'ALREADY_USED' ? 'TIKET SUDAH DIGUNAKAN' : 'TIKET INVALID'),
    message,
    ...extra,
  };
}

function requireScannerAccess(req, res) {
  const user = parseBearerUser(req);
  if (!user || !hasScannerAccess(user)) {
    res.status(401).json({ success: false, message: 'Login petugas scanner atau admin diperlukan' });
    return null;
  }
  return user;
}

function buildTicketDetails(order, ticketId, ticketIndex) {
  return {
    buyer_name: order.nama_pembeli,
    category_label: order.kategori || order.nama_produk,
    ticket_id: ticketId,
    order_id: order.id.toUpperCase(),
    payment_status: order.payment_verification_status,
    order_status: order.status,
    event_name: order.nama_event || order.nama_produk,
    ticket_index: ticketIndex,
    ticket_total: Number(order.jumlah || 0),
    gate_info: order.gate_info || '',
    venue: order.venue || '',
  };
}

const scanTicket = (req, res) => {
  const scannerUser = requireScannerAccess(req, res);
  if (!scannerUser) return undefined;

  const { qrPayload, action = 'validate' } = req.body || {};
  if (!['validate', 'checkin'].includes(action)) {
    return res.status(400).json({ success: false, message: 'action tidak valid. Pilihan: validate, checkin' });
  }

  const parsed = parseQrPayload(qrPayload);
  if (!parsed) {
    return res.status(200).json({
      success: true,
      message: 'Format QR Code tidak valid',
      data: buildResult('INVALID', 'Format QR Code salah atau kosong.'),
    });
  }

  const order = OrderModel.findById(parsed.orderId);
  if (!order) {
    return res.status(200).json({
      success: true,
      message: 'Tiket tidak ditemukan',
      data: buildResult('INVALID', 'Data tiket tidak terdaftar di database.'),
    });
  }

  const ticketIndex = resolveTicketIndex(order, parsed.ticketId);
  if (!ticketIndex) {
    return res.status(200).json({
      success: true,
      message: 'Tiket tidak ditemukan',
      data: buildResult('INVALID', 'ID tiket tidak cocok dengan pesanan induk.'),
    });
  }

  const ticket = buildTicketDetails(order, parsed.ticketId, ticketIndex);
  const existingScan = TicketScanModel.findByTicketId(parsed.ticketId);
  if (existingScan) {
    if (action === 'checkin') TicketScanModel.touch(parsed.ticketId, scannerUser.email);
    return res.status(200).json({
      success: true,
      message: 'Tiket sudah pernah digunakan',
      data: buildResult('ALREADY_USED', `Tiket ini sudah dipindai pada ${new Date(existingScan.first_scanned_at).toLocaleString('id-ID')}.`, {
        ticket,
        check_in: {
          eligible: false,
          checked_in: true,
          first_scanned_at: existingScan.first_scanned_at,
          scan_count: existingScan.scan_count,
        },
      }),
    });
  }

  if (!isOrderEligible(order)) {
    return res.status(200).json({
      success: true,
      message: 'Tiket belum valid untuk masuk',
      data: buildResult('INVALID', 'Pembayaran tiket belum terkonfirmasi atau status pesanan belum valid untuk masuk.', {
        ticket,
        check_in: {
          eligible: false,
          checked_in: false,
          first_scanned_at: null,
          scan_count: 0,
        },
      }),
    });
  }

  if (action === 'validate') {
    return res.status(200).json({
      success: true,
      message: 'Tiket valid',
      data: buildResult('VALID', 'Tiket asli, pembayaran terkonfirmasi, dan siap check-in.', {
        ticket,
        check_in: {
          eligible: true,
          checked_in: false,
          first_scanned_at: null,
          scan_count: 0,
        },
      }),
    });
  }

  const scanRecord = TicketScanModel.create({
    order_id: order.id,
    ticket_id: parsed.ticketId,
    qr_payload: parsed.raw,
    event_id: order.event_id || '',
    ticket_index: ticketIndex,
    buyer_name: order.nama_pembeli,
    category_label: order.kategori || order.nama_produk,
    order_status: order.status,
    payment_status: order.payment_verification_status,
    event_name: order.nama_event || order.nama_produk,
    scanned_by: scannerUser.email,
  });

  return res.status(200).json({
    success: true,
    message: 'Check-in berhasil',
    data: buildResult('VALID', 'Tiket valid dan check-in berhasil dicatat.', {
      ticket,
      check_in: {
        eligible: true,
        checked_in: true,
        first_scanned_at: scanRecord.first_scanned_at,
        scan_count: scanRecord.scan_count,
      },
    }),
  });
};

const getScanHistory = (req, res) => {
  const scannerUser = requireScannerAccess(req, res);
  if (!scannerUser) return undefined;

  const limit = Math.max(1, Number(req.query.limit) || 25);
  const eventId = String(req.query.eventId || '').trim();
  const scanDateFrom = String(req.query.scanDateFrom || '').trim();
  const scanDateTo = String(req.query.scanDateTo || '').trim();
  const summaries = TicketScanModel.getEventSummaries({ scanDateFrom, scanDateTo });
  const categories = TicketScanModel.getCategorySummaries({ eventId, scanDateFrom, scanDateTo });
  const scans = TicketScanModel.getRecentHistory({ eventId, scanDateFrom, scanDateTo, limit });
  const totals = TicketScanModel.getScanTotals({ eventId, scanDateFrom, scanDateTo });

  return res.status(200).json({
    success: true,
    message: 'Riwayat check-in berhasil diambil',
    data: {
      viewer: {
        nama: scannerUser.nama,
        email: scannerUser.email,
        role: scannerUser.role,
      },
      filters: { eventId, scanDateFrom, scanDateTo, limit },
      totals,
      summaries,
      categories,
      scans,
    },
  });
};

const getArchivedScanHistory = (req, res) => {
  const scannerUser = requireScannerAccess(req, res);
  if (!scannerUser) return undefined;

  return res.status(200).json({
    success: true,
    message: 'Arsip riwayat check-in berhasil diambil',
    data: TicketScanModel.findArchivedEventSummaries(),
  });
};

const archiveScanEvent = (req, res) => {
  const scannerUser = requireScannerAccess(req, res);
  if (!scannerUser) return undefined;

  const eventKey = String(req.body?.eventKey || '').trim();
  if (!eventKey) return res.status(400).json({ success: false, message: 'eventKey wajib diisi' });

  const result = TicketScanModel.archiveByEvent(eventKey, 'ADMIN_ARCHIVE');
  if (!result.success) return res.status(404).json({ success: false, message: 'Riwayat check-in event tidak ditemukan' });
  return res.status(200).json({ success: true, message: 'Riwayat check-in event berhasil diarsipkan', data: result.scans });
};

const restoreScanEvent = (req, res) => {
  const scannerUser = requireScannerAccess(req, res);
  if (!scannerUser) return undefined;

  const eventKey = String(req.body?.eventKey || '').trim();
  if (!eventKey) return res.status(400).json({ success: false, message: 'eventKey wajib diisi' });

  const result = TicketScanModel.restoreByEvent(eventKey);
  if (!result.success) return res.status(404).json({ success: false, message: 'Arsip check-in event tidak ditemukan' });
  return res.status(200).json({ success: true, message: 'Arsip check-in event berhasil dipulihkan', data: result.scans });
};

module.exports = { scanTicket, getScanHistory, getArchivedScanHistory, archiveScanEvent, restoreScanEvent };