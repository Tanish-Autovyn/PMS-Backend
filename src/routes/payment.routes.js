const router = require('express').Router();
const paymentController = require('../controllers/payment.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

router.use(authenticate);

router.post('/', paymentController.createPayment);
router.get('/my', paymentController.getUserPayments);
router.get('/', authorize('ADMIN'), paymentController.getAllPayments);

module.exports = router;
