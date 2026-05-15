const express = require('express');
const router = express.Router();
const { authenticate, authorize } = require('../middleware/auth.middleware');
const {
  getAllComplaints, getComplaintById, createComplaint,
  updateComplaint, deleteComplaint, getComplaintStats
} = require('../controllers/complaint.controller');

router.use(authenticate);

router.get('/', getAllComplaints);
router.get('/stats', getComplaintStats);
router.get('/:id', getComplaintById);
router.post('/', createComplaint);
router.put('/:id', authorize('ADMIN', 'PARKING_MANAGER'), updateComplaint);
router.delete('/:id', authorize('ADMIN'), deleteComplaint);

module.exports = router;
