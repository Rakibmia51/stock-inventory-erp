
// const Invoice = require('../Models/Invoice');
// const Product = require('../Models/Product');
// const Client = require('../Models/Client');

// // ১. সব ইনভয়েস দেখা
// const getInvoices = async (req, res) => {
//   try {
//     const invoices = await Invoice.find()
//       .populate('client', 'companyName name phone address dueBalance')
//       .populate('items.product', 'name sku buyPrice sellPrice')
//       .sort({ createdAt: -1 });
//     res.json(invoices);
//   } catch (err) {
//     res.status(500).json({ message: err.message });
//   }
// };

// // ২. নতুন ইনভয়েস তৈরি, স্টক (Sell OUT) এবং কাস্টমারের Due আপডেট করা
// const createInvoice = async (req, res) => {
//   try {
//     const {
//       client,
//       items,
//       discount = 0,
//       paidAmount = 0,
//       paymentMethod = 'Cash',
//       mobileProvider = '',
//       notes = ''
//     } = req.body;

//     if (!client) {
//       return res.status(400).json({ message: 'Client is required' });
//     }

//     if (!Array.isArray(items) || items.length === 0) {
//       return res.status(400).json({ message: 'Invoice must contain at least one item' });
//     }

//     const clientDoc = await Client.findById(client);
//     if (!clientDoc) {
//       return res.status(404).json({ message: 'Client not found' });
//     }

//     let subTotal = 0;
//     let totalCost = 0;
//     const preparedItems = [];

//     for (const item of items) {
//       const productId = item?.product?._id || item?.product;
//       const product = await Product.findById(productId);
//       if (!product) {
//         return res.status(400).json({ message: 'Invalid or missing product in invoice items' });
//       }

//       const qty = Number(item.quantity);
//       if (!Number.isFinite(qty) || qty <= 0) {
//         return res.status(400).json({ message: `Invalid quantity for ${product.name}` });
//       }

//       if (Number(product.quantity || 0) < qty) {
//         return res.status(400).json({
//           message: `${product.name}-এর পর্যাপ্ত স্টক নেই! (বর্তমান স্টক: ${product.quantity})`
//         });
//       }

//       const unitPrice = Number(item.unitPrice ?? product.sellPrice ?? product.price ?? 0);
//       const unitBuyPrice = Number(product.buyPrice ?? 0);

//       const lineTotal = qty * unitPrice;
//       const lineCost = qty * unitBuyPrice;
//       const lineProfit = lineTotal - lineCost;

//       subTotal += lineTotal;
//       totalCost += lineCost;

//       preparedItems.push({
//         product: product._id,
//         quantity: qty,
//         unitPrice,
//         buyPrice: unitBuyPrice,
//         buyPriceAtSale: unitBuyPrice,
//         total: lineTotal,
//         lineTotal,
//         profitAmount: lineProfit
//       });
//     }

//     for (const pItem of preparedItems) {
//       await Product.findByIdAndUpdate(pItem.product, {
//         $inc: {
//           soldQty: pItem.quantity,
//           quantity: -pItem.quantity
//         }
//       });
//     }

//     const parsedDiscount = Math.max(0, Number(discount) || 0);
//     const parsedPaidAmount = Math.max(0, Number(paidAmount) || 0);
//     const grandTotal = Math.max(0, subTotal - parsedDiscount);
//     const dueAmount = Math.max(0, grandTotal - parsedPaidAmount);
//     const netProfit = grandTotal - totalCost;

//     let paymentStatus = 'Paid';
//     if (grandTotal > 0 && dueAmount >= grandTotal) paymentStatus = 'Due';
//     else if (dueAmount > 0) paymentStatus = 'Partial';

//     const allowedMethods = ['Cash', 'Bank', 'Mobile Banking', 'Adjustment'];
//     const allowedProviders = ['', 'bKash', 'Nagad', 'Rocket', 'Upay'];
//     const safeMethod = allowedMethods.includes(paymentMethod) ? paymentMethod : 'Cash';
//     const safeProvider =
//       safeMethod === 'Mobile Banking' && allowedProviders.includes(mobileProvider)
//         ? mobileProvider
//         : '';

//     // ইউনিক ইনভয়েস নম্বর তৈরি (ডুপ্লিকেট হলে রিট্রাই)
//     let savedInvoice = null;
//     for (let attempt = 0; attempt < 5; attempt++) {
//       const totalDocs = await Invoice.countDocuments();
//       const invoiceNumber = `INV-${1001 + totalDocs + attempt}`;

//       try {
//         const newInvoice = new Invoice({
//           invoiceNumber,
//           client: clientDoc._id,
//           items: preparedItems,
//           subTotal,
//           discount: parsedDiscount,
//           grandTotal,
//           paidAmount: parsedPaidAmount,
//           dueAmount,
//           totalCost,
//           netProfit,
//           paymentMethod: safeMethod,
//           mobileProvider: safeProvider,
//           paymentStatus,
//           status: 'Active',
//           notes: typeof notes === 'string' ? notes.trim() : ''
//         });

//         savedInvoice = await newInvoice.save();
//         break;
//       } catch (saveErr) {
//         if (saveErr?.code === 11000 && attempt < 4) {
//           continue;
//         }
//         throw saveErr;
//       }
//     }

//     if (dueAmount > 0) {
//       await Client.findByIdAndUpdate(clientDoc._id, {
//         $inc: { dueBalance: dueAmount }
//       });
//     }

//     const populatedInvoice = await Invoice.findById(savedInvoice._id)
//       .populate('client', 'companyName name phone address dueBalance')
//       .populate('items.product', 'name sku buyPrice sellPrice');

//     res.status(201).json(populatedInvoice);
//   } catch (err) {
//     res.status(400).json({ message: err.message });
//   }
// };

// // ৩. ইনভয়েস ডিলিট এবং স্টক ও Due রিভার্স করা
// const deleteInvoice = async (req, res) => {
//   try {
//     const invoice = await Invoice.findById(req.params.id);
//     if (!invoice) {
//       return res.status(404).json({ message: 'Invoice not found' });
//     }

//     for (const item of invoice.items) {
//       const qty = Number(item.quantity || 0);
//       const productId = item?.product?._id || item?.product;
//       const product = productId ? await Product.findById(productId) : null;
//       if (product) {
//         const currentSold = Number(product.soldQty || 0);
//         const deductSold = Math.min(currentSold, qty);
//         product.soldQty = currentSold - deductSold;
//         product.quantity = Number(product.quantity || 0) + qty;
//         await product.save();
//       }
//     }

//     const invDue = Number(invoice.dueAmount || 0);
//     const clientId = invoice?.client?._id || invoice?.client;
//     if (invDue > 0 && clientId) {
//       const clientDoc = await Client.findById(clientId);
//       if (clientDoc) {
//         clientDoc.dueBalance = Math.max(0, Number(clientDoc.dueBalance || 0) - invDue);
//         await clientDoc.save();
//       }
//     }

//     await invoice.deleteOne();
//     res.json({ message: 'Invoice deleted and stock restored successfully' });
//   } catch (err) {
//     res.status(500).json({ message: err.message });
//   }
// };

// module.exports = { getInvoices, createInvoice, deleteInvoice };


const Invoice = require('../Models/Invoice');
const Product = require('../Models/Product');
const Client = require('../Models/Client');

// ১. সব ইনভয়েস দেখা
const getInvoices = async (req, res) => {
  try {
    const invoices = await Invoice.find()
      .populate('client', 'companyName name phone address dueBalance')
      .populate('items.product', 'name sku buyPrice sellPrice')
      .sort({ createdAt: -1 });
    res.json(invoices);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ২. নতুন ইনভয়েস তৈরি, স্টক (Sell OUT) এবং কাস্টমারের Due আপডেট করা
const createInvoice = async (req, res) => {
  try {
    const {
      client,
      items,
      discount = 0,
      paidAmount = 0,
      paymentMethod = 'Cash',
      mobileProvider = '',
      notes = ''
    } = req.body;

    if (!client) {
      return res.status(400).json({ message: 'Client is required' });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: 'Invoice must contain at least one item' });
    }

    const clientDoc = await Client.findById(client);
    if (!clientDoc) {
      return res.status(404).json({ message: 'Client not found' });
    }

    let subTotal = 0;
    let totalCost = 0;
    const preparedItems = [];

    for (const item of items) {
      const productId = item?.product?._id || item?.product;
      const product = await Product.findById(productId);
      if (!product) {
        return res.status(400).json({ message: 'Invalid or missing product in invoice items' });
      }

      const qty = Number(item.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        return res.status(400).json({ message: `Invalid quantity for ${product.name}` });
      }

      if (Number(product.quantity || 0) < qty) {
        return res.status(400).json({
          message: `${product.name}-এর পর্যাপ্ত স্টক নেই! (বর্তমান স্টক: ${product.quantity})`
        });
      }

      const unitPrice = Number(item.unitPrice ?? product.sellPrice ?? product.price ?? 0);
      const unitBuyPrice = Number(product.buyPrice ?? 0);

      const lineTotal = qty * unitPrice;
      const lineCost = qty * unitBuyPrice;
      const lineProfit = lineTotal - lineCost;

      subTotal += lineTotal;
      totalCost += lineCost;

      preparedItems.push({
        product: product._id,
        quantity: qty,
        unitPrice,
        buyPrice: unitBuyPrice,
        buyPriceAtSale: unitBuyPrice,
        total: lineTotal,
        lineTotal,
        profitAmount: lineProfit
      });
    }

    for (const pItem of preparedItems) {
      await Product.findByIdAndUpdate(pItem.product, {
        $inc: {
          soldQty: pItem.quantity,
          quantity: -pItem.quantity
        }
      });
    }

    const parsedDiscount = Math.max(0, Number(discount) || 0);
    const parsedPaidAmount = Math.max(0, Number(paidAmount) || 0);
    const grandTotal = Math.max(0, subTotal - parsedDiscount);
    const dueAmount = Math.max(0, grandTotal - parsedPaidAmount);
    const netProfit = grandTotal - totalCost;

    let paymentStatus = 'Paid';
    if (grandTotal > 0 && dueAmount >= grandTotal) paymentStatus = 'Due';
    else if (dueAmount > 0) paymentStatus = 'Partial';

    const allowedMethods = ['Cash', 'Bank', 'Mobile Banking', 'Adjustment'];
    const allowedProviders = ['', 'bKash', 'Nagad', 'Rocket', 'Upay'];
    const safeMethod = allowedMethods.includes(paymentMethod) ? paymentMethod : 'Cash';
    const safeProvider =
      safeMethod === 'Mobile Banking' && allowedProviders.includes(mobileProvider)
        ? mobileProvider
        : '';

    let savedInvoice = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const totalDocs = await Invoice.countDocuments();
      const invoiceNumber = `INV-${1001 + totalDocs + attempt}`;

      try {
        const newInvoice = new Invoice({
          invoiceNumber,
          client: clientDoc._id,
          items: preparedItems,
          subTotal,
          discount: parsedDiscount,
          grandTotal,
          paidAmount: parsedPaidAmount,
          dueAmount,
          totalCost,
          netProfit,
          paymentMethod: safeMethod,
          mobileProvider: safeProvider,
          paymentStatus,
          status: 'Active',
          notes: typeof notes === 'string' ? notes.trim() : ''
        });

        savedInvoice = await newInvoice.save();
        break;
      } catch (saveErr) {
        if (saveErr?.code === 11000 && attempt < 4) {
          continue;
        }
        throw saveErr;
      }
    }

    if (dueAmount > 0) {
      await Client.findByIdAndUpdate(clientDoc._id, {
        $inc: { dueBalance: dueAmount }
      });
    }

    const populatedInvoice = await Invoice.findById(savedInvoice._id)
      .populate('client', 'companyName name phone address dueBalance')
      .populate('items.product', 'name sku buyPrice sellPrice');

    res.status(201).json(populatedInvoice);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// ৩. ইনভয়েস এডিট (স্টক ও Client Due রিভার্স করে নতুন হিসাব আপডেট)
const updateInvoice = async (req, res) => {
  try {
    const existingInvoice = await Invoice.findById(req.params.id);
    if (!existingInvoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    const {
      client,
      items,
      discount,
      paidAmount,
      paymentMethod,
      mobileProvider,
      notes,
      status
    } = req.body;

    const targetClientId =
      client?._id || client || existingInvoice.client?._id || existingInvoice.client;
    if (!targetClientId) {
      return res.status(400).json({ message: 'Client is required' });
    }

    const targetClientDoc = await Client.findById(targetClientId);
    if (!targetClientDoc) {
      return res.status(404).json({ message: 'Client not found' });
    }

    const incomingItems = Array.isArray(items) ? items : existingInvoice.items;
    if (!Array.isArray(incomingItems) || incomingItems.length === 0) {
      return res.status(400).json({ message: 'Invoice must contain at least one item' });
    }

    // পুরনো ইনভয়েসের আইটেমগুলোর পরিমাণ ম্যাপ তৈরি (Available stock হিসাবের জন্য)
    const oldQtyByProduct = new Map();
    for (const oldItem of existingInvoice.items) {
      const pid = String(oldItem?.product?._id || oldItem?.product || '');
      if (!pid) continue;
      oldQtyByProduct.set(pid, (oldQtyByProduct.get(pid) || 0) + Number(oldItem.quantity || 0));
    }

    let subTotal = 0;
    let totalCost = 0;
    const preparedItems = [];

    for (const item of incomingItems) {
      const productId = item?.product?._id || item?.product;
      const product = await Product.findById(productId);
      if (!product) {
        return res.status(400).json({ message: 'Invalid or missing product in invoice items' });
      }

      const qty = Number(item.quantity);
      if (!Number.isFinite(qty) || qty <= 0) {
        return res.status(400).json({ message: `Invalid quantity for ${product.name}` });
      }

      const previouslySoldInThisInvoice = oldQtyByProduct.get(String(product._id)) || 0;
      const effectiveAvailableStock = Number(product.quantity || 0) + previouslySoldInThisInvoice;

      if (effectiveAvailableStock < qty) {
        return res.status(400).json({
          message: `${product.name}-এর পর্যাপ্ত স্টক নেই! (সর্বোচ্চ অনুমোদিত স্টক: ${effectiveAvailableStock})`
        });
      }

      const unitPrice = Number(item.unitPrice ?? product.sellPrice ?? product.price ?? 0);
      const unitBuyPrice = Number(item.buyPrice ?? item.buyPriceAtSale ?? product.buyPrice ?? 0);

      const lineTotal = qty * unitPrice;
      const lineCost = qty * unitBuyPrice;
      const lineProfit = lineTotal - lineCost;

      subTotal += lineTotal;
      totalCost += lineCost;

      preparedItems.push({
        product: product._id,
        quantity: qty,
        unitPrice,
        buyPrice: unitBuyPrice,
        buyPriceAtSale: unitBuyPrice,
        total: lineTotal,
        lineTotal,
        profitAmount: lineProfit
      });
    }

    // ১. পুরনো ইনভয়েসের স্টক রিভার্স করুন
    for (const oldItem of existingInvoice.items) {
      const qty = Number(oldItem.quantity || 0);
      const pid = oldItem?.product?._id || oldItem?.product;
      const product = pid ? await Product.findById(pid) : null;
      if (product) {
        const currentSold = Number(product.soldQty || 0);
        product.soldQty = Math.max(0, currentSold - qty);
        product.quantity = Number(product.quantity || 0) + qty;
        await product.save();
      }
    }

    // ২. পুরনো Client Due রিভার্স করুন
    const oldDue = Number(existingInvoice.dueAmount || 0);
    const oldClientId = existingInvoice.client?._id || existingInvoice.client;
    if (oldDue > 0 && oldClientId) {
      const oldClientDoc = await Client.findById(oldClientId);
      if (oldClientDoc) {
        oldClientDoc.dueBalance = Math.max(0, Number(oldClientDoc.dueBalance || 0) - oldDue);
        await oldClientDoc.save();
      }
    }

    // ৩. নতুন আইটেমগুলোর স্টক আপডেট করুন
    for (const pItem of preparedItems) {
      await Product.findByIdAndUpdate(pItem.product, {
        $inc: {
          soldQty: pItem.quantity,
          quantity: -pItem.quantity
        }
      });
    }

    const parsedDiscount =
      discount !== undefined
        ? Math.max(0, Number(discount) || 0)
        : Math.max(0, Number(existingInvoice.discount) || 0);
    const parsedPaidAmount =
      paidAmount !== undefined
        ? Math.max(0, Number(paidAmount) || 0)
        : Math.max(0, Number(existingInvoice.paidAmount) || 0);

    const grandTotal = Math.max(0, subTotal - parsedDiscount);
    const dueAmount = Math.max(0, grandTotal - parsedPaidAmount);
    const netProfit = grandTotal - totalCost;

    let paymentStatus = 'Paid';
    if (grandTotal > 0 && dueAmount >= grandTotal) paymentStatus = 'Due';
    else if (dueAmount > 0) paymentStatus = 'Partial';

    const allowedMethods = ['Cash', 'Bank', 'Mobile Banking', 'Adjustment'];
    const allowedProviders = ['', 'bKash', 'Nagad', 'Rocket', 'Upay'];
    const rawMethod = paymentMethod ?? existingInvoice.paymentMethod ?? 'Cash';
    const safeMethod = allowedMethods.includes(rawMethod) ? rawMethod : 'Cash';
    const rawProvider = mobileProvider ?? existingInvoice.mobileProvider ?? '';
    const safeProvider =
      safeMethod === 'Mobile Banking' && allowedProviders.includes(rawProvider)
        ? rawProvider
        : '';

    existingInvoice.client = targetClientDoc._id;
    existingInvoice.items = preparedItems;
    existingInvoice.subTotal = subTotal;
    existingInvoice.discount = parsedDiscount;
    existingInvoice.grandTotal = grandTotal;
    existingInvoice.paidAmount = parsedPaidAmount;
    existingInvoice.dueAmount = dueAmount;
    existingInvoice.totalCost = totalCost;
    existingInvoice.netProfit = netProfit;
    existingInvoice.paymentMethod = safeMethod;
    existingInvoice.mobileProvider = safeProvider;
    existingInvoice.paymentStatus = paymentStatus;
    if (status !== undefined) existingInvoice.status = status;
    if (notes !== undefined) {
      existingInvoice.notes = typeof notes === 'string' ? notes.trim() : '';
    }

    await existingInvoice.save();

    // ৪. নতুন Client Due যোগ করুন
    if (dueAmount > 0) {
      await Client.findByIdAndUpdate(targetClientDoc._id, {
        $inc: { dueBalance: dueAmount }
      });
    }

    const populatedInvoice = await Invoice.findById(existingInvoice._id)
      .populate('client', 'companyName name phone address dueBalance')
      .populate('items.product', 'name sku buyPrice sellPrice');

    res.json(populatedInvoice);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// ৪. ইনভয়েস ডিলিট এবং স্টক ও Due রিভার্স করা
const deleteInvoice = async (req, res) => {
  try {
    const invoice = await Invoice.findById(req.params.id);
    if (!invoice) {
      return res.status(404).json({ message: 'Invoice not found' });
    }

    for (const item of invoice.items) {
      const qty = Number(item.quantity || 0);
      const productId = item?.product?._id || item?.product;
      const product = productId ? await Product.findById(productId) : null;
      if (product) {
        const currentSold = Number(product.soldQty || 0);
        const deductSold = Math.min(currentSold, qty);
        product.soldQty = currentSold - deductSold;
        product.quantity = Number(product.quantity || 0) + qty;
        await product.save();
      }
    }

    const invDue = Number(invoice.dueAmount || 0);
    const clientId = invoice?.client?._id || invoice?.client;
    if (invDue > 0 && clientId) {
      const clientDoc = await Client.findById(clientId);
      if (clientDoc) {
        clientDoc.dueBalance = Math.max(0, Number(clientDoc.dueBalance || 0) - invDue);
        await clientDoc.save();
      }
    }

    await invoice.deleteOne();
    res.json({ message: 'Invoice deleted and stock restored successfully' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

module.exports = { getInvoices, createInvoice, updateInvoice, deleteInvoice };