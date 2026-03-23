import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { invoiceAPI } from "../services/api";
import { calculateTotals, formatCurrency } from "../utils/calculations";
import { Alert } from "../components/UI";

const PlusIcon = () => (
  <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
    <line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" />
  </svg>
);

const TrashIcon = () => (
  <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
    <path d="M10 11v6" /><path d="M14 11v6" /><path d="M9 6V4h6v2" />
  </svg>
);

const emptyItem = () => ({ name: "", qty: 1, price: "" });

const CreateInvoicePage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [customer, setCustomer] = useState({ name: "", phone: "", email: "", address: "" });
  const [items, setItems] = useState([emptyItem()]);
  const [taxRate, setTaxRate] = useState(0);
  const [discountRate, setDiscountRate] = useState(0);
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [dueDate, setDueDate] = useState("");
  const [notes, setNotes] = useState("");
  const [status, setStatus] = useState("draft");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});

  useEffect(() => {
    if (!user) return;
    const defaultTax = Number(user.defaultTaxRate ?? 0);
    if (Number.isFinite(defaultTax)) {
      setTaxRate(defaultTax);
    }
    setNotes(String(user.defaultNote || ""));
  }, [user?.id]);

  const totals = calculateTotals(items, taxRate, discountRate);

  const updateCustomer = (e) => {
    setCustomer((c) => ({ ...c, [e.target.name]: e.target.value }));
    setFieldErrors((p) => ({ ...p, [`customer.${e.target.name}`]: "" }));
  };

  const updateItem = (index, field, value) => {
    setItems((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  };

  const addItem = () => setItems((prev) => [...prev, emptyItem()]);

  const removeItem = (index) => {
    if (items.length === 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
  };

  const validate = () => {
    const errors = {};
    if (!customer.name.trim()) errors["customer.name"] = "Customer name required";
    if (!customer.phone.trim()) errors["customer.phone"] = "Customer phone required";
    items.forEach((item, i) => {
      if (!item.name.trim()) errors[`items[${i}].name`] = "Item name required";
      if (!item.qty || parseFloat(item.qty) < 1) errors[`items[${i}].qty`] = "Qty ≥ 1";
      if (item.price === "" || parseFloat(item.price) < 0) errors[`items[${i}].price`] = "Price ≥ 0";
    });
    return errors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const errors = validate();
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      setError("Please fix the errors below.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const payload = {
        customer,
        items: items.map((i) => ({
          name: i.name.trim(),
          qty: parseFloat(i.qty),
          price: parseFloat(i.price),
        })),
        taxRate: parseFloat(taxRate) || 0,
        taxPercentage: parseFloat(taxRate) || 0,
        discountRate: parseFloat(discountRate) || 0,
        discountPercentage: parseFloat(discountRate) || 0,
        date,
        dueDate: dueDate || undefined,
        notes: notes.trim() || undefined,
        status,
      };

      const res = await invoiceAPI.create(payload);
      navigate(`/invoices/${res.data.invoice._id}`, { replace: true });
    } catch (err) {
      const serverErrors = err.response?.data?.errors;
      if (serverErrors) {
        const mapped = {};
        serverErrors.forEach(({ field, message }) => {
          mapped[field] = message;
        });
        setFieldErrors(mapped);
      }
      setError(err.response?.data?.message || "Failed to create invoice");
    } finally {
      setLoading(false);
    }
  };

  const fe = (key) => fieldErrors[key];

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 page-enter">
      <div className="flex items-center gap-3 mb-8">
        <button
          onClick={() => navigate("/dashboard")}
          className="btn-ghost p-2"
        >
          ←
        </button>
        <div>
          <h1 className="text-2xl font-extrabold" style={{ color: "var(--text)" }}>
            New Invoice
          </h1>
          <p className="text-sm" style={{ color: "var(--text-muted)" }}>
            from {user?.businessName}
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        <Alert message={error} type="error" />

        {/* Invoice Meta */}
        <div className="card p-5">
          <h2
            className="text-xs font-bold uppercase tracking-widest mb-4"
            style={{ color: "var(--text-muted)" }}
          >
            Invoice Details
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="label">Invoice Date</label>
              <input
                type="date"
                className="input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                disabled={loading}
              />
            </div>
            <div>
              <label className="label">Due Date (optional)</label>
              <input
                type="date"
                className="input"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                disabled={loading}
              />
            </div>
            <div>
              <label className="label">Status</label>
              <select
                className="input"
                value={status}
                onChange={(e) => setStatus(e.target.value)}
                disabled={loading}
              >
                <option value="draft">Draft</option>
                <option value="sent">Sent</option>
                <option value="paid">Paid</option>
              </select>
            </div>
          </div>
        </div>

        {/* Customer */}
        <div className="card p-5">
          <h2
            className="text-xs font-bold uppercase tracking-widest mb-4"
            style={{ color: "var(--text-muted)" }}
          >
            Bill To
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="label">Customer Name *</label>
              <input
                type="text"
                name="name"
                className={`input ${fe("customer.name") ? "border-[var(--danger)]" : ""}`}
                placeholder="John Smith"
                value={customer.name}
                onChange={updateCustomer}
                disabled={loading}
              />
              {fe("customer.name") && (
                <p className="text-xs mt-1" style={{ color: "var(--danger)" }}>
                  {fe("customer.name")}
                </p>
              )}
            </div>
            <div>
              <label className="label">Phone *</label>
              <input
                type="tel"
                name="phone"
                className={`input ${fe("customer.phone") ? "border-[var(--danger)]" : ""}`}
                placeholder="+91 98765 43210"
                value={customer.phone}
                onChange={updateCustomer}
                disabled={loading}
              />
              {fe("customer.phone") && (
                <p className="text-xs mt-1" style={{ color: "var(--danger)" }}>
                  {fe("customer.phone")}
                </p>
              )}
            </div>
            <div>
              <label className="label">Email (optional)</label>
              <input
                type="email"
                name="email"
                className="input"
                placeholder="customer@example.com"
                value={customer.email}
                onChange={updateCustomer}
                disabled={loading}
              />
            </div>
            <div>
              <label className="label">Address (optional)</label>
              <input
                type="text"
                name="address"
                className="input"
                placeholder="123 Street, City"
                value={customer.address}
                onChange={updateCustomer}
                disabled={loading}
              />
            </div>
          </div>
        </div>

        {/* Line Items */}
        <div className="card p-5">
          <h2
            className="text-xs font-bold uppercase tracking-widest mb-4"
            style={{ color: "var(--text-muted)" }}
          >
            Line Items
          </h2>

          <div className="space-y-2">
            {/* Header row */}
            <div className="hidden sm:grid grid-cols-12 gap-2 text-xs font-semibold uppercase tracking-wide mb-1"
              style={{ color: "var(--text-muted)" }}>
              <div className="col-span-5">Item / Service</div>
              <div className="col-span-2">Qty</div>
              <div className="col-span-3">Unit Price</div>
              <div className="col-span-2 text-right">Total</div>
            </div>

            {items.map((item, i) => (
              <div key={i} className="grid grid-cols-12 gap-2 items-start">
                <div className="col-span-12 sm:col-span-5">
                  <input
                    type="text"
                    className={`input ${fe(`items[${i}].name`) ? "border-[var(--danger)]" : ""}`}
                    placeholder="Service or product name"
                    value={item.name}
                    onChange={(e) => updateItem(i, "name", e.target.value)}
                    disabled={loading}
                  />
                  {fe(`items[${i}].name`) && (
                    <p className="text-xs mt-0.5" style={{ color: "var(--danger)" }}>
                      {fe(`items[${i}].name`)}
                    </p>
                  )}
                </div>
                <div className="col-span-4 sm:col-span-2">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    className={`input ${fe(`items[${i}].qty`) ? "border-[var(--danger)]" : ""}`}
                    placeholder="1"
                    value={item.qty}
                    onChange={(e) => updateItem(i, "qty", e.target.value)}
                    disabled={loading}
                  />
                </div>
                <div className="col-span-5 sm:col-span-3">
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className={`input ${fe(`items[${i}].price`) ? "border-[var(--danger)]" : ""}`}
                    placeholder="0.00"
                    value={item.price}
                    onChange={(e) => updateItem(i, "price", e.target.value)}
                    disabled={loading}
                  />
                </div>
                <div className="col-span-2 sm:col-span-1 flex items-center justify-end gap-1 pt-2">
                  <span
                    className="text-xs font-bold hidden sm:block"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {formatCurrency(
                      parseFloat(item.qty || 0) * parseFloat(item.price || 0)
                    )}
                  </span>
                  {items.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeItem(i)}
                      className="p-1 rounded"
                      style={{ color: "var(--danger)" }}
                      disabled={loading}
                    >
                      <TrashIcon />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addItem}
            className="btn-ghost mt-4 text-sm"
            disabled={loading}
          >
            <PlusIcon /> Add Item
          </button>
        </div>

        {/* Totals + Tax/Discount */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
          {/* Tax & Discount */}
          <div className="card p-5">
            <h2
              className="text-xs font-bold uppercase tracking-widest mb-4"
              style={{ color: "var(--text-muted)" }}
            >
              Adjustments
            </h2>
            <div className="space-y-3">
              <div>
                <label className="label">Discount Rate (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  className="input"
                  placeholder="0"
                  value={discountRate}
                  onChange={(e) => setDiscountRate(e.target.value)}
                  disabled={loading}
                />
              </div>
              <div>
                <label className="label">Tax Rate (%)</label>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  className="input"
                  placeholder="0"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                  disabled={loading}
                />
              </div>
              <div>
                <label className="label">Notes (optional)</label>
                <textarea
                  className="input resize-none h-16 text-sm"
                  placeholder="Payment terms, bank details, etc."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  disabled={loading}
                />
              </div>
            </div>
          </div>

          {/* Summary */}
          <div className="card p-5 flex flex-col justify-between">
            <h2
              className="text-xs font-bold uppercase tracking-widest mb-4"
              style={{ color: "var(--text-muted)" }}
            >
              Summary
            </h2>
            <div className="space-y-2 text-sm">
              <SummaryRow label="Subtotal" value={formatCurrency(totals.subtotal)} />
              {parseFloat(discountRate) > 0 && (
                <SummaryRow
                  label={`Discount (${discountRate}%)`}
                  value={`− ${formatCurrency(totals.discountAmount)}`}
                  muted
                />
              )}
              {parseFloat(taxRate) > 0 && (
                <SummaryRow
                  label={`Tax (${taxRate}%)`}
                  value={formatCurrency(totals.taxAmount)}
                  muted
                />
              )}
              <div
                className="flex justify-between items-center pt-3 mt-3 border-t font-extrabold text-base"
                style={{ borderColor: "var(--border)", color: "var(--text)" }}
              >
                <span>Total</span>
                <span style={{ color: "var(--accent)" }}>{formatCurrency(totals.total)}</span>
              </div>
            </div>
            <button
              type="submit"
              className="continue-application w-full mt-6"
              disabled={loading}
            >
              <div>
                <div className="pencil"></div>
                <div className="folder">
                  <div className="top">
                    <svg viewBox="0 0 24 27">
                      <path d="M1,0 L23,0 C23.5522847,-1.01453063e-16 24,0.44771525 24,1 L24,8.17157288 C24,8.70200585 23.7892863,9.21071368 23.4142136,9.58578644 L20.5857864,12.4142136 C20.2107137,12.7892863 20,13.2979941 20,13.8284271 L20,26 C20,26.5522847 19.5522847,27 19,27 L1,27 C0.44771525,27 6.76353751e-17,26.5522847 0,26 L0,1 C-6.76353751e-17,0.44771525 0.44771525,1.01453063e-16 1,0 Z"></path>
                    </svg>
                  </div>
                  <div className="paper"></div>
                </div>
              </div>
              {loading ? "Creating Invoice..." : "Create Invoice"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

const SummaryRow = ({ label, value, muted }) => (
  <div
    className="flex justify-between items-center"
    style={{ color: muted ? "var(--text-muted)" : "var(--text)" }}
  >
    <span>{label}</span>
    <span className="font-semibold">{value}</span>
  </div>
);

export default CreateInvoicePage;
