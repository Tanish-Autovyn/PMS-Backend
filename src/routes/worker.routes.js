const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth.middleware');
const {
  getAllWorkers, getWorkerById, createWorker, updateWorker,
  deleteWorker, markAttendance, getAttendance, getWorkerStats
} = require('../controllers/worker.controller');

router.use(authenticate);
router.use(authorize('ADMIN', 'PARKING_MANAGER'));

router.get('/', getAllWorkers);
router.get('/stats', getWorkerStats);
router.get('/attendance', getAttendance);
router.get('/:id', getWorkerById);
router.post('/', createWorker);
router.put('/:id', updateWorker);
router.delete('/:id', deleteWorker);
router.post('/attendance', markAttendance);

module.exports = router;
