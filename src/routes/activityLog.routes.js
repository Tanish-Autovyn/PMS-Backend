const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { getActivityLogs, getRecentActivity, createLog, getActivityStats } = require('../controllers/activityLog.controller');

router.use(authenticate);
router.use(authorize('ADMIN', 'PARKING_MANAGER'));

router.get('/', getActivityLogs);
router.get('/recent', getRecentActivity);
router.get('/stats', getActivityStats);
router.post('/', createLog);

module.exports = router;
