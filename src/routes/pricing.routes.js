const router = require('express').Router();
const pricingController = require('../controllers/pricing.controller');
const { authenticate, authorize } = require('../middleware/auth.middleware');

router.get('/', pricingController.getPricingRules);
router.post('/', authenticate, authorize('ADMIN'), pricingController.createPricingRule);
router.put('/:id', authenticate, authorize('ADMIN'), pricingController.updatePricingRule);
router.delete('/:id', authenticate, authorize('ADMIN'), pricingController.deletePricingRule);

module.exports = router;
