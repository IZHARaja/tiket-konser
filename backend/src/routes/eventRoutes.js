'use strict';

const express = require('express');
const router = express.Router();
const { getAllEvents, getArchivedEvents, getEventById, createEvent, updateEvent, restoreEvent, restoreEventsBulk, deleteEvent } = require('../controllers/eventController');

router.get('/', getAllEvents);
router.get('/archive', getArchivedEvents);
router.put('/archive/restore-bulk', restoreEventsBulk);
router.get('/:id', getEventById);
router.post('/', createEvent);
router.put('/:id', updateEvent);
router.put('/:id/restore', restoreEvent);
router.delete('/:id', deleteEvent);

module.exports = router;