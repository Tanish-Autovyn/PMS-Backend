const router = require('express').Router();
const parkingZoneController = require('../controllers/parkingZone.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { parkingZoneValidation } = require('../middleware/validation.middleware');
const multer = require('multer');
const path = require('path');

// Multer config
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, path.join(__dirname, '../../uploads')),
  filename: (req, file, cb) => cb(null, `zone-${Date.now()}${path.extname(file.originalname)}`)
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

router.get('/', authenticate, parkingZoneController.getAllZones);
router.get('/nearby', authenticate, parkingZoneController.getNearbyZones);
router.get('/:id', authenticate, parkingZoneController.getZoneById);
router.post('/', authenticate, authorize('ADMIN', 'PARKING_MANAGER'), upload.single('image'), parkingZoneValidation, parkingZoneController.createZone);
router.put('/:id', authenticate, authorize('ADMIN', 'PARKING_MANAGER'), upload.single('image'), parkingZoneController.updateZone);
router.delete('/:id', authenticate, authorize('ADMIN'), parkingZoneController.deleteZone);

module.exports = router;
