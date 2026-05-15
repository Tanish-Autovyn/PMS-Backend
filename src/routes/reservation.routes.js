const router = require('express').Router();
const reservationController = require('../controllers/reservation.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { reservationValidation } = require('../middleware/validation.middleware');

router.use(authenticate);

router.post('/', reservationValidation, reservationController.createReservation);
router.get('/my', reservationController.getUserReservations);
router.get('/', authorize('ADMIN', 'PARKING_MANAGER'), reservationController.getAllReservations);
router.put('/:id/cancel', reservationController.cancelReservation);
router.put('/:id/check-in', authorize('ADMIN', 'PARKING_MANAGER'), reservationController.checkIn);
router.put('/:id/check-out', authorize('ADMIN', 'PARKING_MANAGER'), reservationController.checkOut);

module.exports = router;
