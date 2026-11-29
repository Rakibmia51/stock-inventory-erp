// const StockReturn = require('../Models/StockReturn');
// const Product = require('../Models/Product');

// // ১. সব রিটার্ন রেকর্ড দেখা
// const getReturns = async (req, res) => {
//   try {
//     const returns = await StockReturn.find()
//       .populate('product', 'name sku category')
//       .populate('createdBy', 'name email')
//       .sort({ createdAt: -1 });
//     res.json(returns);
//   } catch (err) {
//     res.status(500).json({ message: err.message });
//   }
// };

// // ২. নতুন Return এন্ট্রি এবং স্টক লেজার আপডেট
// const createReturn = async (req, res) => {
//   try {
//     const { productId, returnType, amount, reason } = req.body;
//     const qty = Number(amount);

//     if (!productId || !qty || qty <= 0) {
//       return res.status(400).json({ message: 'Valid product and positive return quantity are required' });
//     }

//     const product = await Product.findById(productId);
//     if (!product) {
//       return res.status(404).json({ message: 'Product not found' });
//     }

//     const type = (returnType || 'SALES_RETURN').toUpperCase();

//     if (type === 'PURCHASE_RETURN') {
//       // সাপ্লায়ারকে পণ্য ফেরত দিলে Current Stock থেকে কমবে
//       if ((product.quantity || 0) < qty) {
//         return res.status(400).json({
//           message: `Insufficient stock to return to supplier. Available: ${product.quantity}`
//         });
//       }
//       product.returnedQty = (product.returnedQty || 0) - qty;
//       product.quantity = (product.quantity || 0) - qty;
//     } else if (type === 'SALES_RETURN') {
//       // কাস্টমার পণ্য ফেরত দিলে Return ও Current Stock বাড়বে
//       product.returnedQty = (product.returnedQty || 0) + qty;
//       product.quantity = (product.quantity || 0) + qty;
//     } else {
//       return res.status(400).json({ message: 'Invalid return type' });
//     }

//     await product.save();

//     const count = await StockReturn.countDocuments();
//     const returnNumber = `RET-${2001 + count}`;

//     const stockReturn = await StockReturn.create({
//       returnNumber,
//       returnType: type,
//       product: product._id,
//       quantity: qty,
//       reason: reason || '',
//       createdBy: req.user?._id
//     });

//     res.status(201).json({
//       message: 'Return recorded and stock updated successfully',
//       stockReturn,
//       product
//     });
//   } catch (err) {
//     res.status(500).json({ message: err.message });
//   }
// };

// module.exports = { getReturns, createReturn };


const StockReturn = require('../Models/StockReturn');
const Product = require('../Models/Product');

// ১. সব রিটার্ন রেকর্ড দেখা
const getReturns = async (req, res) => {
  try {
    const returns = await StockReturn.find()
      .populate('product', 'name sku category')
      .populate('createdBy', 'name email')
      .sort({ createdAt: -1 });
    res.json(returns);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ২. নতুন Return এন্ট্রি এবং স্টক লেজার আপডেট
const createReturn = async (req, res) => {
  try {
    const { productId, returnType, amount, reason } = req.body;
    const qty = Number(amount);

    if (!productId || !qty || qty <= 0) {
      return res.status(400).json({ message: 'Valid product and positive return quantity are required' });
    }

    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    const type = (returnType || 'SALES_RETURN').toUpperCase();

    if (type === 'PURCHASE_RETURN') {
      // সাপ্লায়ারকে পণ্য ফেরত দিলে Current Stock থেকে কমবে
      if ((product.quantity || 0) < qty) {
        return res.status(400).json({
          message: `Insufficient stock to return to supplier. Available: ${product.quantity}`
        });
      }
      product.returnedQty = (product.returnedQty || 0) - qty;
      product.quantity = (product.quantity || 0) - qty;
    } else if (type === 'SALES_RETURN') {
      // কাস্টমার পণ্য ফেরত দিলে Return ও Current Stock বাড়বে
      product.returnedQty = (product.returnedQty || 0) + qty;
      product.quantity = (product.quantity || 0) + qty;
    } else {
      return res.status(400).json({ message: 'Invalid return type' });
    }

    await product.save();

    const count = await StockReturn.countDocuments();
    const returnNumber = `RET-${2001 + count}`;

    const stockReturn = await StockReturn.create({
      returnNumber,
      returnType: type,
      product: product._id,
      quantity: qty,
      reason: reason || '',
      createdBy: req.user?._id
    });

    res.status(201).json({
      message: 'Return recorded and stock updated successfully',
      stockReturn,
      product
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ৩. রিটার্ন রেকর্ড ডিলিট করে স্টক ও returnedQty রিভার্স করা
const deleteReturn = async (req, res) => {
  try {
    const stockReturn = await StockReturn.findById(req.params.id);
    if (!stockReturn) {
      return res.status(404).json({ message: 'Return record not found' });
    }

    const qty = Number(stockReturn.quantity || 0);
    const type = String(stockReturn.returnType || 'SALES_RETURN').toUpperCase();
    const productId = stockReturn.product?._id || stockReturn.product;

    let updatedProduct = null;

    if (productId && qty > 0) {
      const product = await Product.findById(productId);
      if (product) {
        if (type === 'PURCHASE_RETURN') {
          // আগে PURCHASE_RETURN এ স্টক ও returnedQty কমেছিল -> ডিলিট করলে আবার যোগ হবে
          product.returnedQty = Number(product.returnedQty || 0) + qty;
          product.quantity = Number(product.quantity || 0) + qty;
        } else if (type === 'SALES_RETURN') {
          // আগে SALES_RETURN এ স্টক ও returnedQty বেড়েছিল -> ডিলিট করলে বিয়োগ হবে
          if (Number(product.quantity || 0) < qty) {
            return res.status(400).json({
              message: `Cannot delete return: ${product.name} has insufficient current stock (${product.quantity}) to reverse ${qty}`
            });
          }
          product.returnedQty = Number(product.returnedQty || 0) - qty;
          product.quantity = Number(product.quantity || 0) - qty;
        }

        updatedProduct = await product.save();
      }
    }

    await stockReturn.deleteOne();

    res.json({
      message: 'Return deleted and stock reversed successfully',
      deletedId: stockReturn._id,
      product: updatedProduct
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

module.exports = { getReturns, createReturn, deleteReturn };