const express = require('express');
const router = express.Router();
const { getPurchases, createPurchase, updatePurchase, deletePurchase } = require('../Controllers/purchaseController');
const { protect, adminOnly, checkPermission } = require('../middleware/authMiddleware');

router.get('/', protect, getPurchases);
router.post('/', protect, checkPermission('purchases'), createPurchase);
router.put('/:id', checkPermission('purchases'), updatePurchase);
router.delete('/:id', protect, checkPermission('purchases'), deletePurchase);

module.exports = router;