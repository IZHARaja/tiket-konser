'use strict';

const express = require('express');
const { scanTicket, getScanHistory, getArchivedScanHistory, archiveScanEvent, restoreScanEvent } = require('../controllers/scanController');

const router = express.Router();

router.get('/history', getScanHistory);
router.get('/history/archive', getArchivedScanHistory);
router.put('/history/archive', archiveScanEvent);
router.put('/history/archive/restore', restoreScanEvent);
router.post('/', scanTicket);

module.exports = router;