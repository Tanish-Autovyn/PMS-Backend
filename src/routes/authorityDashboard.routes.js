const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { getAuthorityDashboard, getDashboardCharts } = require('../controllers/authorityDashboard.controller');

router.use(authenticate);
router.use(authorize('ADMIN', 'PARKING_MANAGER'));

router.get('/', getAuthorityDashboard);
router.get('/charts', getDashboardCharts);

module.exports = router;
