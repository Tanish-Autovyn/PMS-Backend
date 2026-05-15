const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { searchVehicleHistory, getVehicleFrequency } = require('../controllers/vehicleHistory.controller');

router.use(authenticate);
router.use(authorize('ADMIN', 'PARKING_MANAGER'));

router.get('/search', searchVehicleHistory);
router.get('/frequency', getVehicleFrequency);

module.exports = router;
