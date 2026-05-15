const router = require('express').Router();
const userController = require('../controllers/user.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

router.use(authenticate);

router.get('/', authorize('ADMIN'), userController.getAllUsers);
router.get('/dashboard-stats', authorize('ADMIN'), userController.getDashboardStats);
router.get('/:id', authorize('ADMIN'), userController.getUserById);
router.put('/:id', authorize('ADMIN'), userController.updateUser);
router.delete('/:id', authorize('ADMIN'), userController.deleteUser);

module.exports = router;
