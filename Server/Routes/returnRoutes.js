const express = require('express');
const router = express.Router();
const { getReturns, createReturn, deleteReturn } = require('../Controllers/returnController');
const { protect, checkPermission } = require('../middleware/authMiddleware');

router.get('/', protect, getReturns);
router.post('/', protect, checkPermission('products'), createReturn);
router.delete('/:id', protect, checkPermission('products'), deleteReturn);

module.exports = router;