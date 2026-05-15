const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { getAllDues, createDue, markDuePaid, waiveDue, getDueStats } = require('../controllers/paymentDue.controller');

router.use(authenticate);

router.get('/', getAllDues);
router.get('/stats', getDueStats);
router.post('/', authorize('ADMIN', 'PARKING_MANAGER'), createDue);
router.put('/:id/pay', authorize('ADMIN', 'PARKING_MANAGER'), markDuePaid);
router.put('/:id/waive', authorize('ADMIN'), waiveDue);

module.exports = router;
