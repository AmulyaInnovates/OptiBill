import React, { useEffect, useState, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useInvoices } from "../hooks/useInvoices";
import { invoiceAPI } from "../services/api";
import { StatusBadge, EmptyState, ConfirmModal, Spinner, Alert } from "../components/UI";
import { formatCurrency, formatDate } from "../utils/calculations";

const DownloadIcon = () => (
  <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" />
  </svg>
);

const TrashIcon = () => (
  <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M9 6V4h6v2" />
  </svg>
);

const EyeIcon = () => (
  <svg width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" />
  </svg>
);

const STATUSES = ["all", "draft", "sent", "paid", "cancelled"];
const getInvoiceId = (invoice) => String(invoice?._id || invoice?.id || "").trim();

const DashboardPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { invoices, pagination, loading, error, fetchInvoices, deleteInvoice, updateStatus } = useInvoices();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [pdfLoading, setPdfLoading] = useState({});
  const [statusSaving, setStatusSaving] = useState({});
  const [actionError, setActionError] = useState("");

  const load = useCallback(() => {
    setActionError("");
    const params = { page, limit: 15 };
    if (statusFilter !== "all") params.status = statusFilter;
    if (search.trim()) params.search = search.trim();
    fetchInvoices(params);
  }, [fetchInvoices, page, statusFilter, search]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setPage(1);
    load();
  };

  const handleStatusChange = (status) => {
    setStatusFilter(status);
    setPage(1);
  };

  const handleDelete = async () => {
    setDeleteLoading(true);
    setDeleteError("");
    try {
      await deleteInvoice(getInvoiceId(deleteTarget));
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(err.response?.data?.message || "Failed to delete");
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleDownloadPDF = async (invoice) => {
    const invoiceId = getInvoiceId(invoice);
    if (!invoiceId) {
      setActionError("Unable to download PDF for this invoice right now.");
      return;
    }

    setPdfLoading((p) => ({ ...p, [invoiceId]: true }));
    setActionError("");
    try {
      const res = await invoiceAPI.downloadPDF(invoiceId);
      const contentType = res.headers?.["content-type"] || "application/pdf";
      if (!contentType.toLowerCase().includes("application/pdf")) {
        throw new Error("Unexpected response while generating PDF");
      }

      const bytes = new Uint8Array(res.data);
      if (bytes.length < 100) {
        throw new Error("Generated file is too small to be a valid PDF");
      }

      const dispo = res.headers?.["content-disposition"] || "";
      const fileMatch = dispo.match(/filename\*=UTF-8''([^;]+)|filename=\"?([^\";]+)\"?/i);
      const serverFileName = decodeURIComponent((fileMatch?.[1] || fileMatch?.[2] || "").trim());
      const fallbackName = `${invoice.invoiceNumber}.pdf`;
      const safeName = (serverFileName || fallbackName)
        .replace(/[\\/:*?"<>|]/g, "-")
        .replace(/\s+/g, " ")
        .trim();

      const fileName = safeName.toLowerCase().endsWith(".pdf") ? safeName : `${safeName}.pdf`;
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setActionError(err.message || "Failed to generate PDF. Please try again.");
    } finally {
      setPdfLoading((p) => ({ ...p, [invoiceId]: false }));
    }
  };

  const handleStatusUpdate = async (id, currentStatus, newStatus) => {
    const normalizedCurrent = String(currentStatus || "").trim().toLowerCase();
    const normalizedNew = String(newStatus || "").trim().toLowerCase();
    const normalizedId = String(id || "").trim();

    if (!normalizedId) {
      setActionError("Unable to update this invoice right now. Please refresh and try again.");
      return;
    }

    if (normalizedNew === normalizedCurrent) return;
    setStatusSaving((p) => ({ ...p, [normalizedId]: true }));

    try {
      await updateStatus(normalizedId, normalizedNew);
      setActionError("");
    } catch (err) {
      const serverMessage =
        err.response?.data?.message ||
        err.response?.data?.error?.message ||
        "";

      const isInvoiceNotFound =
        err.response?.status === 404 && /invoice\s+not\s+found/i.test(serverMessage || "");

      if (isInvoiceNotFound) {
        const params = { page, limit: 15 };
        if (statusFilter !== "all") params.status = statusFilter;
        if (search.trim()) params.search = search.trim();

        await fetchInvoices(params);
        setActionError("That invoice was not found on the server. The list has been refreshed.");
        return;
      }

      setActionError(
        serverMessage ||
          err.message ||
          "Failed to update status"
      );
    } finally {
      setStatusSaving((p) => ({ ...p, [normalizedId]: false }));
    }
  };

  const stats = [
    {
      label: "Total Invoices",
      value: pagination?.total ?? "—",
      color: "var(--accent)",
      bg: "var(--accent-soft)",
    },
    {
      label: "Paid",
      value: invoices.filter((i) => i.status === "paid").length,
      color: "var(--success)",
      bg: "var(--success-soft)",
    },
    {
      label: "Pending",
      value: invoices.filter((i) => i.status === "sent").length,
      color: "var(--warning)",
      bg: "var(--warning-soft)",
    },
    {
      label: "Total Value",
      value: formatCurrency(invoices.reduce((s, i) => s + i.total, 0)),
      color: "var(--text)",
      bg: "var(--surface-2)",
      small: true,
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 page-enter">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-extrabold" style={{ color: "var(--text)" }}>
            Good {getGreeting()}, {user?.name?.split(" ")[0]} 👋
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--text-muted)" }}>
            {user?.businessName}
          </p>
        </div>
        <Link to="/invoices/create" className="btn-primary">
          + New Invoice
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
        {stats.map((s) => (
          <div key={s.label} className="card p-4">
            <p className="text-xs font-semibold mb-1" style={{ color: "var(--text-muted)" }}>
              {s.label}
            </p>
            <p
              className={`font-extrabold ${s.small ? "text-base" : "text-2xl"}`}
              style={{ color: s.color }}
            >
              {s.value}
            </p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
        <form onSubmit={handleSearchSubmit} className="flex gap-2 flex-1">
          <input
            type="text"
            className="input flex-1"
            placeholder="Search by invoice # or customer…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="submit" className="btn-primary px-4">
            Search
          </button>
        </form>

        <div className="flex gap-1 flex-wrap">
          {STATUSES.map((s) => (
            <button
              key={s}
              onClick={() => handleStatusChange(s)}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold capitalize transition-colors"
              style={{
                background: statusFilter === s ? "var(--accent)" : "var(--surface-2)",
                color: statusFilter === s ? "white" : "var(--text-muted)",
              }}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      <Alert message={actionError} type="error" className="mb-4" />

      {/* Table */}
      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16">
            <Spinner size="md" style={{ color: "var(--accent)" }} />
          </div>
        ) : error ? (
          <Alert message={error} type="error" className="m-4" />
        ) : invoices.length === 0 ? (
          <EmptyState
            icon="🧾"
            title="No invoices yet"
            description="Create your first invoice to get started"
            action={
              <Link to="/invoices/create" className="btn-primary">
                Create Invoice
              </Link>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr
                  className="text-xs font-semibold uppercase tracking-wide border-b"
                  style={{
                    borderColor: "var(--border)",
                    color: "var(--text-muted)",
                    background: "var(--surface-2)",
                  }}
                >
                  <th className="text-left px-4 py-3">Invoice #</th>
                  <th className="text-left px-4 py-3">Customer</th>
                  <th className="text-left px-4 py-3 hidden md:table-cell">Date</th>
                  <th className="text-right px-4 py-3">Amount</th>
                  <th className="text-center px-4 py-3">Status</th>
                  <th className="text-right px-4 py-3">Actions</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv, idx) => {
                  const invoiceId = getInvoiceId(inv);
                  return (
                  <tr
                    key={invoiceId || inv.invoiceNumber}
                    className="border-b transition-colors"
                    style={{
                      borderColor: "var(--border)",
                      background: idx % 2 === 0 ? "var(--surface)" : "var(--surface-2)",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.background = "var(--accent-soft)")}
                    onMouseLeave={(e) =>
                      (e.currentTarget.style.background =
                        idx % 2 === 0 ? "var(--surface)" : "var(--surface-2)")
                    }
                  >
                    <td className="px-4 py-3">
                      <span
                        className="font-mono text-xs font-semibold"
                        style={{ color: "var(--accent)" }}
                      >
                        {inv.invoiceNumber}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-medium" style={{ color: "var(--text)" }}>
                      {inv.customer.name}
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell" style={{ color: "var(--text-muted)" }}>
                      {formatDate(inv.date)}
                    </td>
                    <td className="px-4 py-3 text-right" style={{ color: "var(--text)" }}>
                      <div className="font-semibold">{formatCurrency(inv.total)}</div>
                      <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                        <span>
                          Disc ({Number(inv.discountPercentage ?? inv.discountRate ?? 0)}%): {formatCurrency(inv.discountAmount || 0)}
                        </span>
                        <span> · </span>
                        <span>
                          Tax ({Number(inv.taxPercentage ?? inv.taxRate ?? 0)}%): {formatCurrency(inv.taxAmount || 0)}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <select
                        value={inv.status}
                        onChange={(e) => handleStatusUpdate(invoiceId, inv.status, e.target.value)}
                        disabled={statusSaving[invoiceId]}
                        className="status-select text-xs rounded-full px-2 py-1 font-semibold border-0 outline-none cursor-pointer"
                        style={{
                          background:
                            inv.status === "paid"
                              ? "var(--success-soft)"
                              : inv.status === "sent"
                              ? "var(--accent-soft)"
                              : inv.status === "cancelled"
                              ? "var(--danger-soft)"
                              : "var(--warning-soft)",
                          color:
                            inv.status === "paid"
                              ? "var(--success)"
                              : inv.status === "sent"
                              ? "var(--accent)"
                              : inv.status === "cancelled"
                              ? "var(--danger)"
                              : "var(--warning)",
                        }}
                      >
                        {["draft", "sent", "paid", "cancelled"].map((s) => (
                          <option key={s} value={s}>
                            {s.charAt(0).toUpperCase() + s.slice(1)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => navigate(`/invoices/${invoiceId}`)}
                          className="btn-ghost p-1.5 rounded-lg"
                          title="View"
                          disabled={!invoiceId}
                        >
                          <EyeIcon />
                        </button>
                        <button
                          onClick={() => handleDownloadPDF(inv)}
                          className="btn-ghost p-1.5 rounded-lg"
                          title="Download PDF"
                          disabled={pdfLoading[invoiceId] || !invoiceId}
                        >
                          {pdfLoading[invoiceId] ? <Spinner /> : <DownloadIcon />}
                        </button>
                        <button
                          onClick={() => setDeleteTarget(inv)}
                          className="p-1.5 rounded-lg transition-colors"
                          title="Delete"
                          style={{ color: "var(--danger)" }}
                        >
                          <TrashIcon />
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination */}
      {pagination && pagination.totalPages > 1 && (
        <div className="flex justify-center items-center gap-2 mt-4">
          <button
            className="btn-ghost"
            disabled={page === 1}
            onClick={() => setPage((p) => p - 1)}
          >
            ← Prev
          </button>
          <span className="text-sm font-semibold" style={{ color: "var(--text-muted)" }}>
            {page} / {pagination.totalPages}
          </span>
          <button
            className="btn-ghost"
            disabled={page === pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next →
          </button>
        </div>
      )}

      <ConfirmModal
        open={!!deleteTarget}
        onClose={() => { setDeleteTarget(null); setDeleteError(""); }}
        onConfirm={handleDelete}
        title="Delete Invoice"
        message={`Are you sure you want to delete invoice ${deleteTarget?.invoiceNumber}? This cannot be undone.`}
        loading={deleteLoading}
      />
      {deleteError && <Alert message={deleteError} type="error" className="mt-2" />}
    </div>
  );
};

const getGreeting = () => {
  const h = new Date().getHours();
  if (h < 12) return "morning";
  if (h < 17) return "afternoon";
  return "evening";
};

export default DashboardPage;
