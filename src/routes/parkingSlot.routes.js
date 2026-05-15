const router = require('express').Router();
const slotController = require('../controllers/parkingSlot.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

router.get('/', authenticate, slotController.getAllSlots);
router.get('/availability', slotController.getSlotAvailability);
router.get('/zone/:zoneId', authenticate, slotController.getSlotsByZone);
router.post('/', authenticate, authorize('ADMIN', 'PARKING_MANAGER'), slotController.createSlot);
router.put('/:id/status', authenticate, authorize('ADMIN', 'PARKING_MANAGER'), slotController.updateSlotStatus);
router.delete('/:id', authenticate, authorize('ADMIN'), slotController.deleteSlot);

module.exports = router;
