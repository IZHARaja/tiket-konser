'use strict';

const EventModel = require('../models/Event');
const OrderModel = require('../models/Order');
const { successResponse, errorResponse } = require('../utils/responseHelper');

const getAllEvents = (_req, res) => {
  return successResponse(res, 200, 'Daftar event berhasil diambil', EventModel.findAll());
};

const getArchivedEvents = (_req, res) => {
  return successResponse(res, 200, 'Daftar event arsip berhasil diambil', EventModel.findArchived());
};

const getEventById = (req, res) => {
  const event = EventModel.findById(req.params.id);
  if (!event) return errorResponse(res, 404, `Event '${req.params.id}' tidak ditemukan`);
  return successResponse(res, 200, 'Detail event berhasil diambil', event);
};

const createEvent = (req, res) => {
  const event = EventModel.create(req.body);
  return successResponse(res, 201, 'Event berhasil dibuat', event);
};

const updateEvent = (req, res) => {
  const updated = EventModel.update(req.params.id, req.body);
  if (!updated) return errorResponse(res, 404, `Event '${req.params.id}' tidak ditemukan`);

  if (updated.status === EventModel.EVENT_STATUS.ARCHIVED) {
    OrderModel.archiveByEventId(updated.id, 'EVENT_COMPLETED');
  }

  return successResponse(res, 200, 'Event berhasil diperbarui', updated);
};

const restoreEvent = (req, res) => {
  const existing = EventModel.findById(req.params.id);
  if (!existing) return errorResponse(res, 404, `Event '${req.params.id}' tidak ditemukan`);
  if (existing.status !== EventModel.EVENT_STATUS.ARCHIVED) {
    return errorResponse(res, 400, 'Event ini tidak berada di arsip');
  }

  const restoredStatus = existing.archived_from_status || EventModel.EVENT_STATUS.DRAFT;
  const restored = EventModel.update(req.params.id, {
    status: restoredStatus,
    archived_from_status: '',
  });
  OrderModel.unarchiveByEventId(req.params.id);
  return successResponse(res, 200, 'Event berhasil dipulihkan dari arsip', restored);
};

const restoreEventsBulk = (req, res) => {
  const eventIds = Array.isArray(req.body?.eventIds) ? req.body.eventIds : [];
  const restored = EventModel.restoreMany(eventIds);
  if (!restored.length) return errorResponse(res, 404, 'Tidak ada event arsip yang berhasil dipulihkan');
  restored.forEach((event) => OrderModel.unarchiveByEventId(event.id));
  return successResponse(res, 200, 'Event arsip terpilih berhasil dipulihkan', restored);
};

const deleteEvent = (req, res) => {
  const existing = EventModel.findById(req.params.id);
  if (!existing) return errorResponse(res, 404, `Event '${req.params.id}' tidak ditemukan`);

  const archived = EventModel.update(req.params.id, {
    status: EventModel.EVENT_STATUS.ARCHIVED,
    archived_from_status: existing.status,
  });
  OrderModel.archiveByEventId(req.params.id, 'EVENT_DELETED');
  return successResponse(res, 200, 'Event berhasil dipindahkan ke arsip', archived);
};

module.exports = { getAllEvents, getArchivedEvents, getEventById, createEvent, updateEvent, restoreEvent, restoreEventsBulk, deleteEvent };