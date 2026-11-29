const express = require('express');
const router = express.Router();
const { getInvoices, createInvoice, updateInvoice, deleteInvoice } = require('../Controllers/invoiceController');
const { protect, adminOnly , checkPermission} = require('../middleware/authMiddleware');

router.get('/', protect, getInvoices);
router.post('/', protect, checkPermission('invoices'), createInvoice);
router.put('/:id',protect, checkPermission('invoices'), updateInvoice);
router.delete('/:id', protect, checkPermission('invoices'), deleteInvoice);

module.exports = router;