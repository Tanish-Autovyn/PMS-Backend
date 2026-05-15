const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth.middleware');
const {
  getAllBlacklisted, checkVehicle, blacklistVehicle,
  unblacklistVehicle, autoBlacklistCheck, getBlacklistStats
} = require('../controllers/blacklist.controller');

router.use(authenticate);

router.get('/', getAllBlacklisted);
router.get('/stats', getBlacklistStats);
router.get('/check/:vehicleNumber', checkVehicle);
router.post('/', authorize('ADMIN', 'PARKING_MANAGER'), blacklistVehicle);
router.put('/:id/unblacklist', authorize('ADMIN', 'PARKING_MANAGER'), unblacklistVehicle);
router.post('/auto-check', authorize('ADMIN'), autoBlacklistCheck);

module.exports = router;
