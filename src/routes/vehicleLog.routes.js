const router = require('express').Router();
const vehicleLogController = require('../controllers/vehicleLog.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

router.use(authenticate);

router.get('/', authorize('ADMIN', 'PARKING_MANAGER'), vehicleLogController.getAllLogs);
router.get('/active', authorize('ADMIN', 'PARKING_MANAGER'), vehicleLogController.getActiveVehicles);
router.post('/', authorize('ADMIN', 'PARKING_MANAGER'), vehicleLogController.createVehicleLog);
router.put('/:id/exit', authorize('ADMIN', 'PARKING_MANAGER'), vehicleLogController.exitVehicle);

module.exports = router;
