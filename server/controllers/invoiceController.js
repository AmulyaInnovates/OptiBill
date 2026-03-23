const Invoice = require("../models/Invoice");
const { calculateInvoice } = require("../utils/calculateInvoice");
const { generateInvoiceNumber } = require("../services/invoiceNumberService");
const { generatePDF } = require("../services/pdfService");

const sanitizeFileName = (name) =>
  String(name || "invoice")
    .replace(/[\\/:*?"<>|]/g, "-")
    .replace(/\s+/g, " ")
    .trim();

const isFiniteNumber = (v) => typeof v === "number" && Number.isFinite(v);

const pickPercent = (primary, fallback) => {
  const parsedPrimary = Number(primary);
  if (Number.isFinite(parsedPrimary)) return parsedPrimary;
  const parsedFallback = Number(fallback);
  if (Number.isFinite(parsedFallback)) return parsedFallback;
  return 0;
};

const normalizeInvoiceFinancials = (invoice) => {
  if (!invoice || !Array.isArray(invoice.items) || invoice.items.length === 0) {
    return { normalized: invoice, patch: null };
  }

  const hasInvalidTopLevelField =
    !isFiniteNumber(invoice.subtotal) ||
    !isFiniteNumber(invoice.total) ||
    !isFiniteNumber(invoice.taxRate) ||
    !isFiniteNumber(invoice.taxPercentage) ||
    !isFiniteNumber(invoice.taxAmount) ||
    !isFiniteNumber(invoice.discountRate) ||
    !isFiniteNumber(invoice.discountPercentage) ||
    !isFiniteNumber(invoice.discountAmount);

  const hasInvalidItem = invoice.items.some(
    (item) => !isFiniteNumber(item.qty) || !isFiniteNumber(item.price) || !isFiniteNumber(item.total)
  );

  if (!hasInvalidTopLevelField && !hasInvalidItem) {
    return { normalized: invoice, patch: null };
  }

  const recalculated = calculateInvoice({
    items: invoice.items,
    taxRate: pickPercent(invoice.taxRate, invoice.taxPercentage),
    discountRate: pickPercent(invoice.discountRate, invoice.discountPercentage),
  });

  return {
    normalized: { ...invoice, ...recalculated },
    patch: {
      items: recalculated.items,
      subtotal: recalculated.subtotal,
      taxRate: recalculated.taxRate,
      taxPercentage: recalculated.taxPercentage,
      taxAmount: recalculated.taxAmount,
      discountRate: recalculated.discountRate,
      discountPercentage: recalculated.discountPercentage,
      discountAmount: recalculated.discountAmount,
      total: recalculated.total,
    },
  };
};

const createInvoice = async (req, res, next) => {
  try {
    const {
      customer,
      items,
      taxRate,
      taxPercentage,
      discountRate,
      discountPercentage,
      date,
      dueDate,
      notes,
      status,
    } = req.body;

    const normalizedTaxRate = pickPercent(taxRate, taxPercentage);
    const normalizedDiscountRate = pickPercent(discountRate, discountPercentage);

    const calculated = calculateInvoice({
      items,
      taxRate: normalizedTaxRate,
      discountRate: normalizedDiscountRate,
    });
    const invoiceNumber = await generateInvoiceNumber();

    const invoice = await Invoice.create({
      userId: req.user._id,
      invoiceNumber,
      date: date || Date.now(),
      dueDate: dueDate || null,
      customer,
      ...calculated,
      notes: notes || null,
      status: status || "draft",
    });

    res.status(201).json({
      message: "Invoice created successfully",
      invoice,
    });
  } catch (err) {
    next(err);
  }
};

const getInvoices = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const filter = { userId: req.user._id };

    if (req.query.status) {
      const validStatuses = ["draft", "sent", "paid", "cancelled"];
      if (!validStatuses.includes(req.query.status)) {
        return res.status(400).json({ message: "Invalid status filter" });
      }
      filter.status = req.query.status;
    }

    if (req.query.search) {
      const searchRegex = new RegExp(req.query.search.trim(), "i");
      filter.$or = [
        { invoiceNumber: searchRegex },
        { "customer.name": searchRegex },
      ];
    }

    const [invoices, total] = await Promise.all([
      Invoice.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Invoice.countDocuments(filter),
    ]);

    const updates = [];
    const normalizedInvoices = invoices.map((invoice) => {
      try {
        const { normalized, patch } = normalizeInvoiceFinancials(invoice);
        if (patch) {
          updates.push({
            updateOne: {
              filter: { _id: invoice._id, userId: req.user._id },
              update: { $set: patch },
            },
          });
        }
        return normalized;
      } catch {
        return invoice;
      }
    });

    if (updates.length > 0) {
      await Invoice.bulkWrite(updates, { ordered: false });
    }

    res.status(200).json({
      invoices: normalizedInvoices,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (err) {
    next(err);
  }
};

const getInvoiceById = async (req, res, next) => {
  try {
    const invoice = await Invoice.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).lean();

    if (!invoice) {
      return res.status(404).json({ message: "Invoice not found" });
    }

    let normalizedInvoice = invoice;
    try {
      const { normalized, patch } = normalizeInvoiceFinancials(invoice);
      normalizedInvoice = normalized;
      if (patch) {
        await Invoice.updateOne(
          { _id: invoice._id, userId: req.user._id },
          { $set: patch }
        );
      }
    } catch {
      normalizedInvoice = invoice;
    }

    res.status(200).json({ invoice: normalizedInvoice });
  } catch (err) {
    next(err);
  }
};

const updateInvoiceStatus = async (req, res, next) => {
  try {
    const inputStatus = String(req.body?.status || "").trim().toLowerCase();
    const statusAliases = {
      pending: "sent",
    };
    const status = statusAliases[inputStatus] || inputStatus;
    const validStatuses = ["draft", "sent", "paid", "cancelled"];

    if (!status || !validStatuses.includes(status)) {
      return res.status(400).json({ message: "Invalid status value" });
    }

    const invoice = await Invoice.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { status },
      { new: true, runValidators: true }
    );

    if (!invoice) {
      return res.status(404).json({ message: "Invoice not found" });
    }

    res.status(200).json({ message: "Status updated", invoice });
  } catch (err) {
    next(err);
  }
};

const deleteInvoice = async (req, res, next) => {
  try {
    const invoice = await Invoice.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!invoice) {
      return res.status(404).json({ message: "Invoice not found" });
    }

    res.status(200).json({ message: "Invoice deleted successfully" });
  } catch (err) {
    next(err);
  }
};

const recalculateInvoices = async (req, res, next) => {
  try {
    const invoices = await Invoice.find({ userId: req.user._id }).lean();

    if (invoices.length === 0) {
      return res.status(200).json({ message: "No invoices to recalculate", updated: 0 });
    }

    const updates = [];

    for (const invoice of invoices) {
      if (!Array.isArray(invoice.items) || invoice.items.length === 0) continue;

      const recalculated = calculateInvoice({
        items: invoice.items,
        taxRate: pickPercent(invoice.taxRate, invoice.taxPercentage),
        discountRate: pickPercent(invoice.discountRate, invoice.discountPercentage),
      });

      updates.push({
        updateOne: {
          filter: { _id: invoice._id, userId: req.user._id },
          update: {
            $set: {
              items: recalculated.items,
              subtotal: recalculated.subtotal,
              taxRate: recalculated.taxRate,
              taxPercentage: recalculated.taxPercentage,
              taxAmount: recalculated.taxAmount,
              discountRate: recalculated.discountRate,
              discountPercentage: recalculated.discountPercentage,
              discountAmount: recalculated.discountAmount,
              total: recalculated.total,
            },
          },
        },
      });
    }

    if (updates.length > 0) {
      await Invoice.bulkWrite(updates, { ordered: false });
    }

    res.status(200).json({
      message: "Invoices recalculated successfully",
      updated: updates.length,
    });
  } catch (err) {
    next(err);
  }
};

const downloadInvoicePDF = async (req, res, next) => {
  try {
    const invoice = await Invoice.findOne({
      _id: req.params.id,
      userId: req.user._id,
    }).lean();

    if (!invoice) {
      return res.status(404).json({ message: "Invoice not found" });
    }

    let normalizedInvoice = invoice;
    try {
      const { normalized, patch } = normalizeInvoiceFinancials(invoice);
      normalizedInvoice = normalized;
      if (patch) {
        await Invoice.updateOne(
          { _id: invoice._id, userId: req.user._id },
          { $set: patch }
        );
      }
    } catch {
      normalizedInvoice = invoice;
    }

    const seller = {
      businessName: req.user.businessName,
      name: req.user.name,
      email: req.user.email,
      phone: req.user.phone,
      address: req.user.address,
      gstin: req.user.gstin,
    };

    const pdfBuffer = Buffer.from(await generatePDF(normalizedInvoice, seller));
    const safeName = sanitizeFileName(normalizedInvoice.invoiceNumber || "invoice");

    res.set({
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${safeName}.pdf"`,
      "Content-Length": pdfBuffer.length,
      "Content-Transfer-Encoding": "binary",
      "Cache-Control": "no-store",
    });

    res.status(200).send(pdfBuffer);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createInvoice,
  getInvoices,
  getInvoiceById,
  updateInvoiceStatus,
  deleteInvoice,
  recalculateInvoices,
  downloadInvoicePDF,
};
