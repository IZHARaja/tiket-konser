'use strict';
const express = require('express');
const router  = express.Router();
const {
  createOrder, getOrderById, updateOrderStatus, getAllOrders,
  getArchivedOrders, getOrderAnalytics, hardDeleteArchivedOrder, deleteDraftOrder, deleteDraftOrders, hardDeleteArchivedOrdersByEvent, hardDeleteArchivedOrdersByEvents,
  uploadPaymentProof, uploadMiddleware, getPaymentProof, getStruk, getStrukImage, getTicketFile, getTicketImage,
} = require('../controllers/orderController');

router.get('/',            getAllOrders);
router.get('/analytics',   getOrderAnalytics);
router.get('/archive',     getArchivedOrders);
router.delete('/archive/event', hardDeleteArchivedOrdersByEvents);
router.delete('/drafts', deleteDraftOrders);
router.post('/',           createOrder);
router.delete('/:id',      deleteDraftOrder);
router.get('/:id',         getOrderById);
router.put('/:id/status',  updateOrderStatus);
router.delete('/archive/:id', hardDeleteArchivedOrder);
router.delete('/archive/event/:eventId', hardDeleteArchivedOrdersByEvent);

// Payment proof
router.post('/:id/payment-proof', uploadMiddleware, uploadPaymentProof);
router.get('/:id/payment-proof',  getPaymentProof);

// Struk pembayaran PDF
router.get('/:id/struk', getStruk);
router.get('/:id/struk/image', getStrukImage);
router.get('/:id/tickets/:index', getTicketFile);
router.get('/:id/tickets/:index/image', getTicketImage);

module.exports = router;
