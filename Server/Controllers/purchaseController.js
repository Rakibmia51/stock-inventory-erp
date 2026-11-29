
// const Purchase = require('../Models/Purchase');
// const Product = require('../Models/Product');
// const Supplier = require('../Models/Supplier');

// // ১. সব পারচেজ অর্ডার দেখা
// const getPurchases = async (req, res) => {
//   try {
//     const purchases = await Purchase.find()
//       .populate('supplier', 'name companyName phone dueBalance')
//       .populate('items.product', 'name sku buyPrice sellPrice')
//       .sort({ createdAt: -1 });
//     res.json(purchases);
//   } catch (err) {
//     res.status(500).json({ message: err.message });
//   }
// };

// // ২. নতুন পারচেজ অর্ডার তৈরি, স্টক আপডেট এবং সাপ্লায়ার Due ব্যালেন্স হিসাব করা
// const createPurchase = async (req, res) => {
//   try {
//     const {
//       supplier,
//       items,
//       paidAmount = 0,
//       paymentMethod = 'Cash',
//       mobileProvider = '',
//       reference = '',
//       note = '',
//       status = 'Received'
//     } = req.body;

//     if (!supplier) {
//       return res.status(400).json({ message: 'Supplier is required for purchase order' });
//     }

//     const supplierDoc = await Supplier.findById(supplier);
//     if (!supplierDoc) {
//       return res.status(404).json({ message: 'Supplier not found' });
//     }

//     if (!items || !Array.isArray(items) || items.length === 0) {
//       return res.status(400).json({ message: 'At least one item is required for purchase order' });
//     }

//     let totalAmount = 0;
//     const preparedItems = [];

//     // প্রতিটি আইটেম যাচাই ও মোট মূল্য হিসাব করা
//     for (const item of items) {
//       const product = await Product.findById(item.product);
//       if (!product) {
//         return res.status(404).json({ message: `Product not found with ID: ${item.product}` });
//       }

//       const qty = Number(item.quantity);
//       const unitBuyPrice = Number(item.purchasePrice);

//       if (!qty || qty <= 0) {
//         return res.status(400).json({ message: `Invalid quantity for ${product.name}` });
//       }
//       if (Number.isNaN(unitBuyPrice) || unitBuyPrice < 0) {
//         return res.status(400).json({ message: `Invalid purchase price for ${product.name}` });
//       }

//       totalAmount += qty * unitBuyPrice;
//       preparedItems.push({
//         product: product._id,
//         quantity: qty,
//         purchasePrice: unitBuyPrice
//       });
//     }

//     const normalizedStatus = ['Pending', 'Received', 'Cancelled'].includes(status)
//       ? status
//       : 'Received';

//     const rawPaid = Number(paidAmount || 0);
//     const safePaid = Math.min(totalAmount, Math.max(0, Number.isNaN(rawPaid) ? 0 : rawPaid));
//     const dueAmount = Math.max(0, totalAmount - safePaid);

//     // শুধুমাত্র Received স্ট্যাটাসে স্টক এবং সাপ্লায়ার বকেয়া আপডেট হবে
//     if (normalizedStatus === 'Received') {
//       for (const pItem of preparedItems) {
//         const product = await Product.findById(pItem.product);
//         if (!product) continue;

//         if (pItem.purchasePrice > 0) {
//           product.buyPrice = pItem.purchasePrice;
//         }
//         product.purchasedQty = (product.purchasedQty || 0) + pItem.quantity;
//         product.quantity = (product.quantity || 0) + pItem.quantity;
//         await product.save();
//       }

//       if (dueAmount > 0) {
//         supplierDoc.dueBalance = (supplierDoc.dueBalance || 0) + dueAmount;
//         await supplierDoc.save();
//       }
//     }

//     const count = await Purchase.countDocuments();
//     const purchaseNumber = `PUR-${4001 + count}`;

//     const newPurchase = new Purchase({
//       purchaseNumber,
//       supplier: supplierDoc._id,
//       items: preparedItems,
//       totalAmount,
//       paidAmount: safePaid,
//       dueAmount,
//       paymentMethod: paymentMethod || 'Cash',
//       mobileProvider: paymentMethod === 'Mobile Banking' ? mobileProvider : '',
//       reference: reference?.trim() || '',
//       note: note?.trim() || '',
//       status: normalizedStatus
//     });

//     const savedPurchase = await newPurchase.save();
//     const populatedPurchase = await Purchase.findById(savedPurchase._id)
//       .populate('supplier', 'name companyName phone dueBalance')
//       .populate('items.product', 'name sku buyPrice sellPrice');

//     res.status(201).json({
//       message: 'Purchase Order created successfully and stock updated!',
//       savedPurchase: populatedPurchase,
//       purchase: populatedPurchase
//     });
//   } catch (err) {
//     res.status(400).json({ message: err.message });
//   }
// };

// // ৩. পারচেজ অর্ডার ডিলিট এবং স্টক ও সাপ্লায়ার Due রিভার্স করা
// const deletePurchase = async (req, res) => {
//   try {
//     const purchase = await Purchase.findById(req.params.id);
//     if (!purchase) {
//       return res.status(404).json({ message: 'Purchase order not found' });
//     }

//     if (purchase.status === 'Received') {
//       // আগে স্টক যথেষ্ট আছে কি না যাচাই করা (যাতে নেগেটিভ স্টক না হয়)
//       for (const item of purchase.items) {
//         const qty = Number(item.quantity || 0);
//         const product = await Product.findById(item.product);
//         if (product && (product.quantity || 0) < qty) {
//           return res.status(400).json({
//             message: `Cannot delete: ${product.name} already has fewer stock (${product.quantity}) than purchase qty (${qty})`
//           });
//         }
//       }

//       // আগে দেওয়া Purchase (IN) ও Current Stock রিভার্স করা
//       for (const item of purchase.items) {
//         const qty = Number(item.quantity || 0);
//         await Product.findByIdAndUpdate(item.product, {
//           $inc: {
//             purchasedQty: -qty,
//             quantity: -qty
//           }
//         });
//       }

//       // সাপ্লায়ার dueBalance রিভার্স করা
//       const dueToReverse = Number(purchase.dueAmount || 0);
//       if (dueToReverse > 0 && purchase.supplier) {
//         const supplierDoc = await Supplier.findById(purchase.supplier);
//         if (supplierDoc) {
//           supplierDoc.dueBalance = Math.max(
//             0,
//             Number(supplierDoc.dueBalance || 0) - dueToReverse
//           );
//           await supplierDoc.save();
//         }
//       }
//     }

//     await purchase.deleteOne();
//     res.json({ message: 'Purchase deleted and stock/balances reversed successfully' });
//   } catch (err) {
//     res.status(500).json({ message: err.message });
//   }
// };

// module.exports = { getPurchases, createPurchase, deletePurchase };




const Purchase = require('../Models/Purchase');
const Product = require('../Models/Product');
const Supplier = require('../Models/Supplier');

const VALID_STATUSES = ['Pending', 'Received', 'Cancelled'];

// ১. সব পারচেজ অর্ডার দেখা
const getPurchases = async (req, res) => {
  try {
    const purchases = await Purchase.find()
      .populate('supplier', 'name companyName phone dueBalance')
      .populate('items.product', 'name sku buyPrice sellPrice')
      .sort({ createdAt: -1 });
    res.json(purchases);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ২. নতুন পারচেজ অর্ডার তৈরি, স্টক আপডেট এবং সাপ্লায়ার Due ব্যালেন্স হিসাব করা
const createPurchase = async (req, res) => {
  try {
    const {
      supplier,
      items,
      paidAmount = 0,
      paymentMethod = 'Cash',
      mobileProvider = '',
      reference = '',
      note = '',
      status = 'Received'
    } = req.body;

    if (!supplier) {
      return res.status(400).json({ message: 'Supplier is required for purchase order' });
    }

    const supplierDoc = await Supplier.findById(supplier);
    if (!supplierDoc) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'At least one item is required for purchase order' });
    }

    let totalAmount = 0;
    const preparedItems = [];

    for (const item of items) {
      const productId = item?.product?._id || item?.product;
      const product = await Product.findById(productId);
      if (!product) {
        return res.status(404).json({ message: `Product not found with ID: ${productId}` });
      }

      const qty = Number(item.quantity);
      const unitBuyPrice = Number(item.purchasePrice);

      if (!qty || qty <= 0) {
        return res.status(400).json({ message: `Invalid quantity for ${product.name}` });
      }
      if (Number.isNaN(unitBuyPrice) || unitBuyPrice < 0) {
        return res.status(400).json({ message: `Invalid purchase price for ${product.name}` });
      }

      totalAmount += qty * unitBuyPrice;
      preparedItems.push({
        product: product._id,
        quantity: qty,
        purchasePrice: unitBuyPrice
      });
    }

    const normalizedStatus = VALID_STATUSES.includes(status) ? status : 'Received';
    const rawPaid = Number(paidAmount || 0);
    const safePaid = Math.min(totalAmount, Math.max(0, Number.isNaN(rawPaid) ? 0 : rawPaid));
    const dueAmount = Math.max(0, totalAmount - safePaid);

    if (normalizedStatus === 'Received') {
      for (const pItem of preparedItems) {
        const product = await Product.findById(pItem.product);
        if (!product) continue;

        if (pItem.purchasePrice > 0) {
          product.buyPrice = pItem.purchasePrice;
        }
        product.purchasedQty = (product.purchasedQty || 0) + pItem.quantity;
        product.quantity = (product.quantity || 0) + pItem.quantity;
        await product.save();
      }

      if (dueAmount > 0) {
        supplierDoc.dueBalance = (supplierDoc.dueBalance || 0) + dueAmount;
        await supplierDoc.save();
      }
    }

    const count = await Purchase.countDocuments();
    const purchaseNumber = `PUR-${4001 + count}`;

    const newPurchase = new Purchase({
      purchaseNumber,
      supplier: supplierDoc._id,
      items: preparedItems,
      totalAmount,
      paidAmount: safePaid,
      dueAmount,
      paymentMethod: paymentMethod || 'Cash',
      mobileProvider: paymentMethod === 'Mobile Banking' ? mobileProvider : '',
      reference: reference?.trim() || '',
      note: note?.trim() || '',
      status: normalizedStatus
    });

    const savedPurchase = await newPurchase.save();
    const populatedPurchase = await Purchase.findById(savedPurchase._id)
      .populate('supplier', 'name companyName phone dueBalance')
      .populate('items.product', 'name sku buyPrice sellPrice');

    res.status(201).json({
      message: 'Purchase Order created successfully and stock updated!',
      savedPurchase: populatedPurchase,
      purchase: populatedPurchase
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// ৩. পারচেজ অর্ডার এডিট (পুরনো Received স্টক/Due রিভার্স করে নতুন হিসাব আপডেট)
const updatePurchase = async (req, res) => {
  try {
    const existingPurchase = await Purchase.findById(req.params.id);
    if (!existingPurchase) {
      return res.status(404).json({ message: 'Purchase order not found' });
    }

    const {
      supplier,
      items,
      paidAmount,
      paymentMethod,
      mobileProvider,
      reference,
      note,
      status
    } = req.body;

    const targetSupplierId =
      supplier?._id || supplier || existingPurchase.supplier?._id || existingPurchase.supplier;
    if (!targetSupplierId) {
      return res.status(400).json({ message: 'Supplier is required for purchase order' });
    }

    const targetSupplierDoc = await Supplier.findById(targetSupplierId);
    if (!targetSupplierDoc) {
      return res.status(404).json({ message: 'Supplier not found' });
    }

    const incomingItems = Array.isArray(items) ? items : existingPurchase.items;
    if (!Array.isArray(incomingItems) || incomingItems.length === 0) {
      return res.status(400).json({ message: 'At least one item is required for purchase order' });
    }

    const nextStatus =
      status !== undefined && VALID_STATUSES.includes(status)
        ? status
        : existingPurchase.status || 'Received';

    let totalAmount = 0;
    const preparedItems = [];

    for (const item of incomingItems) {
      const productId = item?.product?._id || item?.product;
      const product = await Product.findById(productId);
      if (!product) {
        return res.status(404).json({ message: `Product not found with ID: ${productId}` });
      }

      const qty = Number(item.quantity);
      const unitBuyPrice = Number(item.purchasePrice);

      if (!qty || qty <= 0) {
        return res.status(400).json({ message: `Invalid quantity for ${product.name}` });
      }
      if (Number.isNaN(unitBuyPrice) || unitBuyPrice < 0) {
        return res.status(400).json({ message: `Invalid purchase price for ${product.name}` });
      }

      totalAmount += qty * unitBuyPrice;
      preparedItems.push({
        product: product._id,
        quantity: qty,
        purchasePrice: unitBuyPrice
      });
    }

    // আগে Received থাকলে স্টক ও Due রিভার্স করা যাবে কি না যাচাই
    if (existingPurchase.status === 'Received') {
      const oldQtyByProduct = new Map();
      for (const oldItem of existingPurchase.items) {
        const pid = String(oldItem?.product?._id || oldItem?.product || '');
        if (!pid) continue;
        oldQtyByProduct.set(pid, (oldQtyByProduct.get(pid) || 0) + Number(oldItem.quantity || 0));
      }

      const newQtyIfReceived = new Map();
      if (nextStatus === 'Received') {
        for (const newItem of preparedItems) {
          const pid = String(newItem.product);
          newQtyIfReceived.set(pid, (newQtyIfReceived.get(pid) || 0) + Number(newItem.quantity || 0));
        }
      }

      for (const [pid, oldQty] of oldQtyByProduct.entries()) {
        const newQty = newQtyIfReceived.get(pid) || 0;
        const netStockDelta = newQty - oldQty;
        if (netStockDelta < 0) {
          const product = await Product.findById(pid);
          const neededReduction = Math.abs(netStockDelta);
          if (product && Number(product.quantity || 0) < neededReduction) {
            return res.status(400).json({
              message: `Cannot update: ${product.name} has insufficient stock (${product.quantity}) to reduce by ${neededReduction}`
            });
          }
        }
      }

      // পুরনো Received স্টক রিভার্স
      for (const oldItem of existingPurchase.items) {
        const qty = Number(oldItem.quantity || 0);
        const pid = oldItem?.product?._id || oldItem?.product;
        const product = pid ? await Product.findById(pid) : null;
        if (product) {
          product.purchasedQty = Math.max(0, Number(product.purchasedQty || 0) - qty);
          product.quantity = Math.max(0, Number(product.quantity || 0) - qty);
          await product.save();
        }
      }

      // পুরনো Supplier Due রিভার্স
      const oldDue = Number(existingPurchase.dueAmount || 0);
      const oldSupplierId = existingPurchase.supplier?._id || existingPurchase.supplier;
      if (oldDue > 0 && oldSupplierId) {
        const oldSupplierDoc = await Supplier.findById(oldSupplierId);
        if (oldSupplierDoc) {
          oldSupplierDoc.dueBalance = Math.max(
            0,
            Number(oldSupplierDoc.dueBalance || 0) - oldDue
          );
          await oldSupplierDoc.save();
        }
      }
    }

    const rawPaid =
      paidAmount !== undefined ? Number(paidAmount || 0) : Number(existingPurchase.paidAmount || 0);
    const safePaid = Math.min(totalAmount, Math.max(0, Number.isNaN(rawPaid) ? 0 : rawPaid));
    const dueAmount = Math.max(0, totalAmount - safePaid);
    const nextMethod = paymentMethod ?? existingPurchase.paymentMethod ?? 'Cash';
    const nextProvider =
      nextMethod === 'Mobile Banking'
        ? (mobileProvider ?? existingPurchase.mobileProvider ?? '')
        : '';

    // নতুন Received হলে স্টক ও Due যোগ
    if (nextStatus === 'Received') {
      for (const pItem of preparedItems) {
        const product = await Product.findById(pItem.product);
        if (!product) continue;

        if (pItem.purchasePrice > 0) {
          product.buyPrice = pItem.purchasePrice;
        }
        product.purchasedQty = Number(product.purchasedQty || 0) + pItem.quantity;
        product.quantity = Number(product.quantity || 0) + pItem.quantity;
        await product.save();
      }

      if (dueAmount > 0) {
        const freshSupplierDoc = await Supplier.findById(targetSupplierDoc._id);
        if (freshSupplierDoc) {
          freshSupplierDoc.dueBalance = Number(freshSupplierDoc.dueBalance || 0) + dueAmount;
          await freshSupplierDoc.save();
        }
      }
    }

    existingPurchase.supplier = targetSupplierDoc._id;
    existingPurchase.items = preparedItems;
    existingPurchase.totalAmount = totalAmount;
    existingPurchase.paidAmount = safePaid;
    existingPurchase.dueAmount = dueAmount;
    existingPurchase.paymentMethod = nextMethod;
    existingPurchase.mobileProvider = nextProvider;
    if (reference !== undefined) {
      existingPurchase.reference = String(reference || '').trim();
    }
    if (note !== undefined) {
      existingPurchase.note = String(note || '').trim();
    }
    existingPurchase.status = nextStatus;

    await existingPurchase.save();

    const populatedPurchase = await Purchase.findById(existingPurchase._id)
      .populate('supplier', 'name companyName phone dueBalance')
      .populate('items.product', 'name sku buyPrice sellPrice');

    res.json({
      message: 'Purchase Order updated successfully!',
      savedPurchase: populatedPurchase,
      purchase: populatedPurchase
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// ৪. পারচেজ অর্ডার ডিলিট এবং স্টক ও সাপ্লায়ার Due রিভার্স করা
const deletePurchase = async (req, res) => {
  try {
    const purchase = await Purchase.findById(req.params.id);
    if (!purchase) {
      return res.status(404).json({ message: 'Purchase order not found' });
    }

    if (purchase.status === 'Received') {
      for (const item of purchase.items) {
        const qty = Number(item.quantity || 0);
        const product = await Product.findById(item.product);
        if (product && (product.quantity || 0) < qty) {
          return res.status(400).json({
            message: `Cannot delete: ${product.name} already has fewer stock (${product.quantity}) than purchase qty (${qty})`
          });
        }
      }

      for (const item of purchase.items) {
        const qty = Number(item.quantity || 0);
        await Product.findByIdAndUpdate(item.product, {
          $inc: {
            purchasedQty: -qty,
            quantity: -qty
          }
        });
      }

      const dueToReverse = Number(purchase.dueAmount || 0);
      if (dueToReverse > 0 && purchase.supplier) {
        const supplierDoc = await Supplier.findById(purchase.supplier);
        if (supplierDoc) {
          supplierDoc.dueBalance = Math.max(
            0,
            Number(supplierDoc.dueBalance || 0) - dueToReverse
          );
          await supplierDoc.save();
        }
      }
    }

    await purchase.deleteOne();
    res.json({ message: 'Purchase deleted and stock/balances reversed successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

module.exports = { getPurchases, createPurchase, updatePurchase, deletePurchase };