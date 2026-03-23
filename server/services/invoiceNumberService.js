const Counter = require("../models/Counter");

/**
 * Generates a unique invoice number using MongoDB atomic findByIdAndUpdate.
 * This prevents race conditions in concurrent environments.
 * Format: INV-YYYY-XXXXX (e.g., INV-2024-00001)
 */
const generateInvoiceNumber = async () => {
  const year = new Date().getFullYear();
  const counterId = `invoice_${year}`;
  const seq = await Counter.getNextSequence(counterId);
  return `INV-${year}-${String(seq).padStart(5, "0")}`;
};

module.exports = { generateInvoiceNumber };
