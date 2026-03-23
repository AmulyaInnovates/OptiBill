const puppeteer = require("puppeteer");
const PDFDocument = require("pdfkit");

const formatCurrency = (amount) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
  }).format(amount);

const formatDate = (date) =>
  new Date(date).toLocaleDateString("en-IN", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

const generateInvoiceHTML = (invoice, seller) => {
  const itemRows = invoice.items
    .map(
      (item, i) => `
    <tr class="${i % 2 === 0 ? "row-even" : "row-odd"}">
      <td class="td-name">${item.name}</td>
      <td class="td-center">${item.qty}</td>
      <td class="td-right">${formatCurrency(item.price)}</td>
      <td class="td-right td-total">${formatCurrency(item.total)}</td>
    </tr>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Invoice ${invoice.invoiceNumber}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body {
    font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif;
    font-size: 13px;
    color: #1a1a2e;
    background: #fff;
    padding: 48px;
  }
  .header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 48px;
    padding-bottom: 32px;
    border-bottom: 3px solid #0f3460;
  }
  .brand-block h1 {
    font-size: 28px;
    font-weight: 800;
    color: #0f3460;
    letter-spacing: -0.5px;
  }
  .brand-block p {
    margin-top: 4px;
    color: #64748b;
    font-size: 12px;
    line-height: 1.6;
  }
  .invoice-meta {
    text-align: right;
  }
  .invoice-meta .inv-badge {
    display: inline-block;
    background: #0f3460;
    color: #fff;
    padding: 6px 18px;
    border-radius: 4px;
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 1.5px;
    text-transform: uppercase;
    margin-bottom: 12px;
  }
  .invoice-meta p {
    color: #475569;
    font-size: 12px;
    line-height: 1.8;
  }
  .invoice-meta span {
    font-weight: 600;
    color: #1a1a2e;
  }
  .status-badge {
    display: inline-block;
    padding: 3px 10px;
    border-radius: 20px;
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.5px;
    margin-top: 8px;
  }
  .status-draft { background: #fef3c7; color: #92400e; }
  .status-sent { background: #dbeafe; color: #1e40af; }
  .status-paid { background: #d1fae5; color: #065f46; }
  .status-cancelled { background: #fee2e2; color: #991b1b; }
  .parties {
    display: flex;
    justify-content: space-between;
    margin-bottom: 36px;
    gap: 32px;
  }
  .party-block {
    flex: 1;
  }
  .party-block h3 {
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 1.5px;
    color: #94a3b8;
    margin-bottom: 10px;
    font-weight: 700;
  }
  .party-block p {
    font-size: 13px;
    line-height: 1.7;
    color: #334155;
  }
  .party-block .party-name {
    font-size: 15px;
    font-weight: 700;
    color: #0f3460;
    margin-bottom: 4px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 0;
  }
  thead tr {
    background: #0f3460;
  }
  thead th {
    color: #fff;
    padding: 12px 16px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.8px;
    text-transform: uppercase;
  }
  th:first-child { text-align: left; }
  th:not(:first-child) { text-align: right; }
  .td-name { padding: 11px 16px; color: #334155; font-weight: 500; }
  .td-center { padding: 11px 16px; text-align: right; color: #64748b; }
  .td-right { padding: 11px 16px; text-align: right; color: #334155; }
  .td-total { font-weight: 600; color: #0f3460; }
  .row-even { background: #f8fafc; }
  .row-odd { background: #fff; }
  .summary-section {
    display: flex;
    justify-content: flex-end;
    margin-top: 0;
    border-top: 2px solid #e2e8f0;
    padding-top: 0;
  }
  .summary-table {
    width: 300px;
  }
  .summary-row {
    display: flex;
    justify-content: space-between;
    padding: 8px 16px;
    font-size: 13px;
    color: #475569;
    border-bottom: 1px solid #f1f5f9;
  }
  .summary-row.total-row {
    background: #0f3460;
    color: #fff;
    font-weight: 700;
    font-size: 15px;
    padding: 12px 16px;
    border-bottom: none;
  }
  .summary-row span:last-child {
    font-weight: 600;
  }
  .notes-section {
    margin-top: 36px;
    padding: 16px;
    background: #f8fafc;
    border-left: 4px solid #0f3460;
    border-radius: 0 4px 4px 0;
  }
  .notes-section h4 {
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: 1px;
    color: #94a3b8;
    margin-bottom: 6px;
  }
  .notes-section p { color: #475569; line-height: 1.6; }
  .footer {
    margin-top: 48px;
    padding-top: 20px;
    border-top: 1px solid #e2e8f0;
    text-align: center;
    color: #94a3b8;
    font-size: 11px;
  }
  .gstin-badge {
    display: inline-block;
    background: #f1f5f9;
    border: 1px solid #e2e8f0;
    padding: 2px 8px;
    border-radius: 3px;
    font-size: 11px;
    font-family: monospace;
    color: #475569;
    margin-top: 4px;
  }
</style>
</head>
<body>
  <div class="header">
    <div class="brand-block">
      <h1>${seller.businessName}</h1>
      <p>
        ${seller.address}<br/>
        ${seller.phone}<br/>
        ${seller.email}
      </p>
      ${seller.gstin ? `<span class="gstin-badge">GSTIN: ${seller.gstin}</span>` : ""}
    </div>
    <div class="invoice-meta">
      <div class="inv-badge">Invoice</div>
      <p><span>#</span> ${invoice.invoiceNumber}</p>
      <p>Date: <span>${formatDate(invoice.date)}</span></p>
      ${invoice.dueDate ? `<p>Due: <span>${formatDate(invoice.dueDate)}</span></p>` : ""}
      <div>
        <span class="status-badge status-${invoice.status}">${invoice.status}</span>
      </div>
    </div>
  </div>

  <div class="parties">
    <div class="party-block">
      <h3>Billed To</h3>
      <p class="party-name">${invoice.customer.name}</p>
      <p>${invoice.customer.phone}</p>
      ${invoice.customer.email ? `<p>${invoice.customer.email}</p>` : ""}
      ${invoice.customer.address ? `<p>${invoice.customer.address}</p>` : ""}
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Item / Service</th>
        <th>Qty</th>
        <th>Unit Price</th>
        <th>Amount</th>
      </tr>
    </thead>
    <tbody>
      ${itemRows}
    </tbody>
  </table>

  <div class="summary-section">
    <div class="summary-table">
      <div class="summary-row">
        <span>Subtotal</span>
        <span>${formatCurrency(invoice.subtotal)}</span>
      </div>
      <div class="summary-row">
        <span>${Number(invoice.discountPercentage ?? invoice.discountRate) > 0 ? `Discount (${invoice.discountPercentage ?? invoice.discountRate}%)` : "Discount (0%)"}</span>
        <span>- ${formatCurrency(invoice.discountAmount || 0)}</span>
      </div>
      <div class="summary-row">
        <span>${Number(invoice.taxPercentage ?? invoice.taxRate) > 0 ? `Tax (${invoice.taxPercentage ?? invoice.taxRate}%)` : "Tax (0%)"}</span>
        <span>${formatCurrency(invoice.taxAmount || 0)}</span>
      </div>
      <div class="summary-row total-row">
        <span>Total</span>
        <span>${formatCurrency(invoice.total)}</span>
      </div>
    </div>
  </div>

  ${
    invoice.notes
      ? `<div class="notes-section">
          <h4>Notes</h4>
          <p>${invoice.notes}</p>
        </div>`
      : ""
  }

  <div class="footer">
    <p>Thank you for your business. Generated on ${formatDate(new Date())}.</p>
  </div>
</body>
</html>`;
};

const generatePDF = async (invoice, seller) => {
  const html = generateInvoiceHTML(invoice, seller);

  try {
    const browser = await puppeteer.launch({
      headless: "new",
      args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
    });

    try {
      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: "networkidle0" });
      const pdf = await page.pdf({
        format: "A4",
        printBackground: true,
        margin: { top: "0mm", right: "0mm", bottom: "0mm", left: "0mm" },
      });
      return pdf;
    } finally {
      await browser.close();
    }
  } catch (err) {
    // Fallback for environments where Puppeteer cannot launch Chrome.
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ size: "A4", margin: 44 });
      const chunks = [];

      doc.on("data", (c) => chunks.push(c));
      doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.on("error", reject);

      doc.fontSize(22).fillColor("#0f3460").text(seller.businessName || "Business");
      doc.moveDown(0.3);
      doc.fontSize(10).fillColor("#334155");
      if (seller.address) doc.text(seller.address);
      if (seller.phone) doc.text(seller.phone);
      if (seller.email) doc.text(seller.email);
      if (seller.gstin) doc.text(`GSTIN: ${seller.gstin}`);

      doc.moveDown(1);
      doc.fontSize(12).fillColor("#0f172a").text(`Invoice #${invoice.invoiceNumber}`, { align: "right" });
      doc.fontSize(10).fillColor("#475569").text(`Date: ${formatDate(invoice.date)}`, { align: "right" });
      if (invoice.dueDate) {
        doc.text(`Due: ${formatDate(invoice.dueDate)}`, { align: "right" });
      }
      doc.text(`Status: ${String(invoice.status || "draft").toUpperCase()}`, { align: "right" });

      doc.moveDown(1.2);
      doc.fontSize(10).fillColor("#64748b").text("BILLED TO");
      doc.fontSize(13).fillColor("#0f172a").text(invoice.customer?.name || "Customer");
      if (invoice.customer?.phone) doc.fontSize(11).fillColor("#475569").text(invoice.customer.phone);
      if (invoice.customer?.email) doc.text(invoice.customer.email);
      if (invoice.customer?.address) doc.text(invoice.customer.address);

      doc.moveDown(1.2);
      doc.fontSize(10).fillColor("#64748b").text("ITEM", 44, doc.y);
      doc.text("QTY", 300, doc.y - 10, { width: 40, align: "right" });
      doc.text("PRICE", 380, doc.y - 10, { width: 80, align: "right" });
      doc.text("TOTAL", 470, doc.y - 10, { width: 80, align: "right" });
      doc.moveTo(44, doc.y + 4).lineTo(550, doc.y + 4).strokeColor("#e2e8f0").stroke();
      doc.moveDown(0.8);

      (invoice.items || []).forEach((item) => {
        const y = doc.y;
        doc.fontSize(11).fillColor("#0f172a").text(item.name || "Item", 44, y, { width: 240 });
        doc.fillColor("#475569").text(String(item.qty ?? ""), 300, y, { width: 40, align: "right" });
        doc.text(formatCurrency(item.price || 0), 380, y, { width: 80, align: "right" });
        doc.fillColor("#0f172a").text(formatCurrency(item.total || 0), 470, y, { width: 80, align: "right" });
        doc.moveDown(1.2);
      });

      doc.moveDown(0.6);
      const summaryRight = 550;
      const summaryLine = (label, value, bold = false) => {
        doc.font(bold ? "Helvetica-Bold" : "Helvetica").fontSize(bold ? 14 : 11).fillColor(bold ? "#0f172a" : "#475569");
        doc.text(label, 370, doc.y, { width: 90, align: "left" });
        doc.text(value, 460, doc.y - (bold ? 14 : 11), { width: summaryRight - 460, align: "right" });
        doc.moveDown(bold ? 0.8 : 0.6);
      };

      summaryLine("Subtotal", formatCurrency(invoice.subtotal || 0));
      const discountPercent = Number(invoice.discountPercentage ?? invoice.discountRate ?? 0);
      const taxPercent = Number(invoice.taxPercentage ?? invoice.taxRate ?? 0);

      summaryLine(
        discountPercent > 0 ? `Discount (${discountPercent}%)` : "Discount (0%)",
        `- ${formatCurrency(invoice.discountAmount || 0)}`
      );
      summaryLine(
        taxPercent > 0 ? `Tax (${taxPercent}%)` : "Tax (0%)",
        formatCurrency(invoice.taxAmount || 0)
      );
      summaryLine("Total", formatCurrency(invoice.total || 0), true);

      if (invoice.notes) {
        doc.moveDown(0.8);
        doc.font("Helvetica-Bold").fontSize(10).fillColor("#64748b").text("NOTES");
        doc.font("Helvetica").fontSize(10).fillColor("#475569").text(String(invoice.notes));
      }

      doc.end();
    });
  }
};

module.exports = { generatePDF };
