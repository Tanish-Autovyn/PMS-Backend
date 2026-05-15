const router = require('express').Router();
const analyticsController = require('../controllers/analytics.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

router.use(authenticate);

router.get('/dashboard', authorize('ADMIN', 'PARKING_MANAGER'), analyticsController.getDashboardAnalytics);
router.get('/revenue', authorize('ADMIN'), analyticsController.getRevenueAnalytics);
router.get('/congestion', analyticsController.getCongestionAnalytics);
router.get('/occupancy-trends', analyticsController.getOccupancyTrends);
router.get('/peak-hours', authorize('ADMIN', 'PARKING_MANAGER'), analyticsController.getPeakHourAnalysis);

module.exports = router;
