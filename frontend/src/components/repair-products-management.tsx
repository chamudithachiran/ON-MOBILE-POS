"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Search, RefreshCw, Pencil, Trash2, X, Package } from "lucide-react";

type RepairProduct = RepairProductRecord;

type FormData = RepairProductInput;

const emptyForm: FormData = {
  categoryId: "uncategorized",
  partName: "",
  brandModel: "",
  costPrice: 0,
  sellingPrice: 0,
  stockQuantity: 0,
};

function getLocalDateString(date: Date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatCurrency(value: number) {
  return `LKR ${Number(value || 0).toLocaleString("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function RepairProductsManagement({
  isOwner,
}: {
  isOwner: boolean;
}) {
  const [products, setProducts] = useState<RepairProduct[]>([]);
  const [categories, setCategories] = useState<RepairProductCategoryRecord[]>([]);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [showCategoryForm, setShowCategoryForm] = useState(false);
  const [editingCategoryId, setEditingCategoryId] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [categorySaving, setCategorySaving] = useState(false);
  const [search, setSearch] = useState("");
  const [form, setForm] = useState<FormData>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [summaryPreset, setSummaryPreset] = useState<
    "today" | "7days" | "month" | "custom"
  >("today");
  const [customStartDate, setCustomStartDate] = useState(getLocalDateString);
  const [customEndDate, setCustomEndDate] = useState(getLocalDateString);
  const [repairSummary, setRepairSummary] =
    useState<RepairProductSalesSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [summaryError, setSummaryError] = useState("");
  const [summaryRefreshVersion, setSummaryRefreshVersion] = useState(0);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const desktop = window.desktop;
      if (!desktop) throw new Error("Desktop API is unavailable.");
      const [result, categoryResult] = await Promise.all([
        desktop.repairProducts.list(search),
        desktop.repairProductCategories.list(),
      ]);
      setCategories(categoryResult);
      setProducts(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load repair products.");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    void loadProducts();
  }, [loadProducts]);

  const refreshSummary = useCallback(() => {
    setSummaryRefreshVersion((current) => current + 1);
  }, []);

  useEffect(() => {
    if (!isOwner) return;

    const unsubscribe =
      window.desktop?.dashboard.onUpdated(refreshSummary);

    return () => {
      unsubscribe?.();
    };
  }, [isOwner, refreshSummary]);

  useEffect(() => {
    if (!isOwner) {
      setRepairSummary(null);
      setSummaryError("");
      setSummaryLoading(false);
      return;
    }

    const today = new Date();
    let endDate = getLocalDateString(today);
    let startDate = endDate;

    if (summaryPreset === "7days") {
      const start = new Date(today);
      start.setDate(start.getDate() - 6);
      startDate = getLocalDateString(start);
    } else if (summaryPreset === "month") {
      startDate = getLocalDateString(
        new Date(today.getFullYear(), today.getMonth(), 1)
      );
    } else if (summaryPreset === "custom") {
      startDate = customStartDate;
      endDate = customEndDate;
    }

    if (!startDate || !endDate || startDate > endDate) {
      setRepairSummary(null);
      setSummaryError("Please select a valid date range.");
      setSummaryLoading(false);
      return;
    }

    let cancelled = false;

    async function loadRepairSummary() {
      setSummaryLoading(true);
      setSummaryError("");
      setRepairSummary(null);

      try {
        const api = window.desktop?.repairProducts;

        if (!api) {
          throw new Error("Desktop application is not available.");
        }

        const result = await api.summary({
          startDate,
          endDate,
          categoryId: categoryFilter,
        });

        if (!cancelled) {
          setRepairSummary(result);
        }
      } catch (err) {
        if (!cancelled) {
          setRepairSummary(null);
          setSummaryError(
            err instanceof Error
              ? err.message
              : "Could not load repair product summary."
          );
        }
      } finally {
        if (!cancelled) {
          setSummaryLoading(false);
        }
      }
    }

    void loadRepairSummary();

    return () => {
      cancelled = true;
    };
  }, [
    isOwner,
    summaryPreset,
    customStartDate,
    customEndDate,
    categoryFilter,
    summaryRefreshVersion,
  ]);

  function openNewForm() {
    setEditingId(null);
    setForm(emptyForm);
    setMessage("");
    setError("");
    setShowForm(true);
  }

  function openEditForm(product: RepairProduct) {
    setEditingId(product.id);
    setForm({
      categoryId: product.categoryId,
      partName: product.partName,
      brandModel: product.brandModel,
      costPrice: product.costPrice,
      sellingPrice: product.sellingPrice,
      stockQuantity: product.stockQuantity,
    });
    setMessage("");
    setError("");
    setShowForm(true);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isOwner || saving) return;

    if (!categories.some((category) => category.id === form.categoryId)) {
      setError("Please select a valid category.");
      return;
    }

    if (!form.partName.trim()) {
      setError("Part Name is required.");
      return;
    }

    if (
      !Number.isFinite(form.costPrice) ||
      !Number.isFinite(form.sellingPrice) ||
      !Number.isSafeInteger(form.stockQuantity) ||
      form.costPrice < 0 ||
      form.sellingPrice < form.costPrice ||
      form.stockQuantity < 0
    ) {
      setError("Check the prices and stock quantity. Selling Price must not be below Cost Price.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const desktop = window.desktop;
      if (!desktop) throw new Error("Desktop API is unavailable.");
      const result = editingId
        ? await desktop.repairProducts.update(editingId, form)
        : await desktop.repairProducts.create(form);

      if (!result.success) {
        setError(result.message || "Unable to save repair product.");
        return;
      }

      setShowForm(false);
      setForm(emptyForm);
      setEditingId(null);
      setMessage(editingId ? "Repair product updated." : "Repair product added.");
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save repair product.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(product: RepairProduct) {
    if (!isOwner) return;
    if (!window.confirm(`Delete ${product.partName}?`)) return;

    setError("");
    setMessage("");

    try {
      const desktop = window.desktop;
      if (!desktop) throw new Error("Desktop API is unavailable.");
      const result = await desktop.repairProducts.delete(product.id);
      if (!result.success) {
        setError(result.message || "Unable to delete repair product.");
        return;
      }
      setMessage("Repair product deleted.");
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to delete repair product.");
    }
  }

  const filteredProducts = products.filter(
    (product) => !categoryFilter || product.categoryId === categoryFilter
  );

  function getCategoryName(id: string): string {
    return categories.find((category) => category.id === id)?.name
      ?? "Uncategorized";
  }

  function openCategoryForm(category?: RepairProductCategoryRecord) {
    if (!isOwner || category?.id === "uncategorized") return;

    setEditingCategoryId(category?.id ?? null);
    setCategoryName(category?.name ?? "");
    setMessage("");
    setError("");
    setShowCategoryForm(true);
  }

  async function handleSaveCategory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!isOwner || categorySaving) return;

    const name = categoryName.trim();

    if (!name || name.length > 100) {
      setError("Please enter a valid category name.");
      return;
    }

    setCategorySaving(true);
    setError("");
    setMessage("");

    try {
      const desktop = window.desktop;

      if (!desktop) {
        throw new Error("Desktop API is unavailable.");
      }

      const result = editingCategoryId
        ? await desktop.repairProductCategories.update(editingCategoryId, name)
        : await desktop.repairProductCategories.create(name);

      if (!result.success) {
        setError(result.message);
        return;
      }

      setShowCategoryForm(false);
      setCategoryName("");
      setEditingCategoryId(null);
      setMessage(result.message);
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save category.");
    } finally {
      setCategorySaving(false);
    }
  }

  const inputStyle: React.CSSProperties = {
    width: "100%",
    minHeight: 40,
    padding: "9px 11px",
    border: "1px solid #dce2ea",
    borderRadius: 7,
    background: "#fff",
    color: "#243248",
    fontSize: 13,
  };

  const labelStyle: React.CSSProperties = {
    display: "block",
    marginBottom: 6,
    color: "#536174",
    fontSize: 12,
    fontWeight: 650,
  };

  if (!isOwner) {
    return <div className="dashboard-content"><div className="panel">Access denied.</div></div>;
  }

  return (
    <div className="dashboard-content">
      <div className="panel" style={{ marginBottom: 18 }}>
        <div
          className="panel-heading"
          style={{ alignItems: "center", flexWrap: "wrap", gap: 14 }}
        >
          <div>
            <h4>Repair Products</h4>
            <p>Manage repair parts, cost prices, selling prices and available stock.</p>
          </div>

          <button
            type="button"
            className="primary-button"
            onClick={openNewForm}
            style={{ whiteSpace: "nowrap" }}
          >
            <Plus size={15} />
            Add Repair Product
          </button>
        </div>

        <div
          style={{
            marginTop: 20,
            padding: "16px",
            background: "#f8fafc",
            border: "1px solid #e5eaf0",
            borderRadius: 8,
          }}
        >
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 13, fontWeight: 650, color: "#243248" }}>
              Category Management
            </div>
            <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>
              Organize and filter repair products by category.
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 10,
            }}
          >
            <select
              aria-label="Filter repair products by category"
              style={{ ...inputStyle, flex: "1 1 220px", minWidth: 170, width: "auto" }}
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="">All Categories</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              className="primary-button"
              style={{
                minHeight: 40,
                whiteSpace: "nowrap",
              }}
              onClick={() => openCategoryForm()}
            >
              <Plus size={15} />
              Add Category
            </button>

            <button
              type="button"
              className="primary-button"
              style={{
                minHeight: 40,
                whiteSpace: "nowrap",
                background: "#ffffff",
                color: "#243248",
                border: "1px solid #dce2ea",
              }}
              disabled={!categoryFilter || categoryFilter === "uncategorized" || loading}
              onClick={() => {
                const category = categories.find((item) => item.id === categoryFilter);
                if (category) openCategoryForm(category);
              }}
            >
              <Pencil size={14} />
              Edit Category
            </button>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: 10,
            marginTop: 18,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <div className="search-box" style={{ flex: 1, minWidth: 200 }}>
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") void loadProducts();
              }}
              placeholder="Search part name, brand/model or code..."
            />
          </div>

          <button
            type="button"
            className="primary-button"
            onClick={() => { void loadProducts(); refreshSummary(); }}
            disabled={loading}
          >
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>
      </div>


      {isOwner && (
        <div className="panel" style={{ marginBottom: 18 }}>
          <div
            className="panel-heading"
            style={{ alignItems: "center", flexWrap: "wrap" }}
          >
            <div>
              <h4>Repair Sales & Stock Summary</h4>
              <p>Stock cost value and repair product sales performance.</p>
            </div>

            {summaryLoading && (
              <span style={{ fontSize: 12, color: "#64748b" }}>
                Loading summary...
              </span>
            )}
          </div>

          <div
            style={{
              display: "flex",
              gap: 8,
              flexWrap: "wrap",
              marginTop: 16,
            }}
          >
            {([
              ["today", "Today"],
              ["7days", "Last 7 Days"],
              ["month", "This Month"],
              ["custom", "Custom Date"],
            ] as const).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setSummaryPreset(value)}
                style={{
                  padding: "8px 13px",
                  borderRadius: 7,
                  border: "1px solid #dce2ea",
                  background:
                    summaryPreset === value ? "#eaf2ff" : "#fff",
                  color:
                    summaryPreset === value ? "#2457a7" : "#536174",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {summaryPreset === "custom" && (
            <div
              style={{
                display: "flex",
                gap: 12,
                flexWrap: "wrap",
                marginTop: 14,
              }}
            >
              <label style={{ minWidth: 180 }}>
                <span style={labelStyle}>Start Date</span>
                <input
                  type="date"
                  style={inputStyle}
                  value={customStartDate}
                  max={customEndDate}
                  onChange={(event) =>
                    setCustomStartDate(event.target.value)
                  }
                />
              </label>

              <label style={{ minWidth: 180 }}>
                <span style={labelStyle}>End Date</span>
                <input
                  type="date"
                  style={inputStyle}
                  value={customEndDate}
                  min={customStartDate}
                  onChange={(event) =>
                    setCustomEndDate(event.target.value)
                  }
                />
              </label>
            </div>
          )}

          <div style={{ marginTop: 12, fontSize: 12, color: "#64748b" }}>
            Selected Category:{" "}
            <strong>
              {categoryFilter ? getCategoryName(categoryFilter) : "All Categories"}
            </strong>
            <div style={{ marginTop: 4 }}>
              Stock value reflects current inventory. Date filters apply to sales.
            </div>
          </div>

          {summaryError && (
            <div
              role="alert"
              style={{
                marginTop: 14,
                padding: 11,
                borderRadius: 7,
                background: "#fff1f1",
                color: "#b42318",
                fontSize: 12,
              }}
            >
              {summaryError}
            </div>
          )}

          {repairSummary && (
            <>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
                  gap: 12,
                  marginTop: 18,
                }}
              >
                {[
                  {
                    label: "Current Stock Cost Value",
                    value: formatCurrency(
                      repairSummary.currentStockCostValue
                    ),
                    description: "Cost value of current active repair stock",
                  },
                  {
                    label: "Sold Repair Products Cost",
                    value: formatCurrency(repairSummary.soldProductsCost),
                    description: "Cost of sold repair products with saved cost data",
                  },
                  {
                    label: "Sold Repair Products Selling Value",
                    value: formatCurrency(
                      repairSummary.soldProductsSellingValue
                    ),
                    description: "After allocated bill discounts",
                  },
                  {
                    label: "Gross Profit",
                    value:
                      repairSummary.totalSoldItemCount > 0 &&
                      repairSummary.knownCostItemCount === 0
                        ? "Not available"
                        : formatCurrency(repairSummary.grossProfit),
                    description: "Based on sales with saved cost data",
                  },
                  {
                    label: "Sales Without Cost Data",
                    value: formatCurrency(
                      repairSummary.unavailableCostSalesValue
                    ),
                    description:
                      `${repairSummary.unavailableCostItemCount} item(s) without saved cost`,
                  },
                ].map((card) => (
                  <div
                    key={card.label}
                    style={{
                      padding: 15,
                      border: "1px solid #e2e8f0",
                      borderRadius: 9,
                      background: "#fff",
                      minWidth: 0,
                    }}
                  >
                    <div
                      style={{
                        color: "#64748b",
                        fontSize: 12,
                        fontWeight: 600,
                        marginBottom: 9,
                      }}
                    >
                      {card.label}
                    </div>
                    <div
                      style={{
                        color: "#172b4d",
                        fontSize: 19,
                        fontWeight: 750,
                        overflowWrap: "anywhere",
                      }}
                    >
                      {card.value}
                    </div>
                    <div
                      style={{
                        color: "#8792a2",
                        fontSize: 11,
                        marginTop: 7,
                      }}
                    >
                      {card.description}
                    </div>
                  </div>
                ))}
              </div>

              {!repairSummary.costDataComplete && (
                <div
                  role="status"
                  style={{
                    marginTop: 14,
                    padding: 12,
                    borderRadius: 8,
                    background: "#fff7e6",
                    color: "#8a5700",
                    fontSize: 12,
                    lineHeight: 1.6,
                  }}
                >
                  Some sales in this date range have no saved cost data.
                  Gross Profit includes only sales with saved cost data.
                  Historical sales without cost data are excluded from
                  the profit calculation.
                </div>
              )}
            </>
          )}
        </div>
      )}

      {message && <div className="panel" style={{ marginBottom: 14, color: "#15803d" }}>{message}</div>}
      {error && <div className="panel" style={{ marginBottom: 14, color: "#dc2626" }}>{error}</div>}

      <div className="panel">
        <div className="panel-heading">
          <div>
            <h4><Package size={17} style={{ verticalAlign: "middle", marginRight: 7 }} />Repair Parts Inventory</h4>
            <p>{filteredProducts.length} repair product(s)</p>
          </div>
        </div>

        {loading ? (
          <p style={{ padding: 20, color: "#64748b" }}>Loading repair products...</p>
        ) : filteredProducts.length === 0 ? (
          <p style={{ padding: 20, color: "#64748b" }}>No repair products found.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product Code</th>
                  <th>Part Name</th>
                  <th>Category</th>
                  <th>Brand / Model</th>
                  <th>Cost Price</th>
                  <th>Selling Price</th>
                  <th>Stock Qty</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredProducts.map((product) => (
                  <tr key={product.id}>
                    <td>{product.productCode}</td>
                    <td>{product.partName}</td>
                    <td>{getCategoryName(product.categoryId)}</td>
                    <td>{product.brandModel || "—"}</td>
                    <td>{formatCurrency(product.costPrice)}</td>
                    <td>{formatCurrency(product.sellingPrice)}</td>
                    <td>
                      <span style={{ color: product.stockQuantity <= 0 ? "#dc2626" : product.stockQuantity <= 5 ? "#d97706" : "#15803d", fontWeight: 700 }}>
                        {product.stockQuantity}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 7 }}>
                        <button type="button" className="secondary-button" onClick={() => openEditForm(product)} title="Edit">
                          <Pencil size={14} />
                        </button>
                        <button type="button" className="secondary-button" onClick={() => void handleDelete(product)} title="Delete">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCategoryForm && (
        <div className="modal-overlay">
          <div className="product-modal" style={{ maxWidth: 440, width: "95%" }}>
            <div className="panel-heading">
              <div>
                <h4>{editingCategoryId ? "Edit Category" : "Add Category"}</h4>
                <p>Organize your repair products by category.</p>
              </div>
              <button
                type="button"
                className="secondary-button"
                disabled={categorySaving}
                onClick={() => setShowCategoryForm(false)}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSaveCategory}>
              <label style={{ display: "block", marginTop: 18 }}>
                <span style={labelStyle}>Category Name *</span>
                <input
                  style={inputStyle}
                  value={categoryName}
                  onChange={(event) => setCategoryName(event.target.value)}
                  placeholder="e.g. Charging Pins"
                  maxLength={100}
                  required
                  autoFocus
                />
              </label>

              {error && (
                <p style={{ color: "#dc2626", fontSize: 13, marginTop: 12 }}>
                  {error}
                </p>
              )}

              <div className="product-modal-actions" style={{ marginTop: 20 }}>
                <button
                  type="button"
                  className="secondary-button"
                  disabled={categorySaving}
                  onClick={() => setShowCategoryForm(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-button"
                  disabled={categorySaving}
                >
                  {categorySaving ? "Saving..." : editingCategoryId ? "Update Category" : "Save Category"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showForm && (
        <div className="modal-overlay">
          <div className="product-modal" style={{ maxWidth: 560, width: "95%" }}>
            <div className="panel-heading">
              <div>
                <h4>{editingId ? "Edit Repair Product" : "Add Repair Product"}</h4>
                <p>Repair inventory is separate from Customer Billing products.</p>
              </div>
              <button type="button" className="secondary-button" onClick={() => setShowForm(false)}>
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleSave}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 13, marginTop: 18 }}>
                <label style={{ gridColumn: "1 / -1" }}>
                  <span style={labelStyle}>Part Name *</span>
                  <input style={inputStyle} value={form.partName} onChange={(e) => setForm((current) => ({ ...current, partName: e.target.value }))} required maxLength={150} />
                </label>
                <label style={{ gridColumn: "1 / -1" }}>
                  <span style={labelStyle}>Category *</span>
                  <select
                    style={inputStyle}
                    value={form.categoryId}
                    onChange={(event) => setForm((current) => ({
                      ...current,
                      categoryId: event.target.value,
                    }))}
                    required
                  >
                    {categories.map((category) => (
                      <option key={category.id} value={category.id}>
                        {category.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ gridColumn: "1 / -1" }}>
                  <span style={labelStyle}>Brand / Model</span>
                  <input style={inputStyle} value={form.brandModel} onChange={(e) => setForm((current) => ({ ...current, brandModel: e.target.value }))} maxLength={150} />
                </label>
                <label>
                  <span style={labelStyle}>Cost Price (LKR)</span>
                  <input style={inputStyle} type="number" min="0" step="0.01" value={form.costPrice} onChange={(e) => setForm((current) => ({ ...current, costPrice: Number(e.target.value) }))} required />
                </label>
                <label>
                  <span style={labelStyle}>Selling Price (LKR)</span>
                  <input style={inputStyle} type="number" min={form.costPrice} step="0.01" value={form.sellingPrice} onChange={(e) => setForm((current) => ({ ...current, sellingPrice: Number(e.target.value) }))} required />
                </label>
                <label style={{ gridColumn: "1 / -1" }}>
                  <span style={labelStyle}>Stock Quantity</span>
                  <input style={inputStyle} type="number" min="0" step="1" value={form.stockQuantity} onChange={(e) => setForm((current) => ({ ...current, stockQuantity: Number(e.target.value) }))} required />
                </label>
              </div>

              {error && <p style={{ color: "#dc2626", fontSize: 13, marginTop: 12 }}>{error}</p>}

              <div className="product-modal-actions" style={{ marginTop: 20 }}>
                <button type="button" className="secondary-button" onClick={() => setShowForm(false)} disabled={saving}>Cancel</button>
                <button type="submit" className="primary-button" disabled={saving}>
                  {saving ? "Saving..." : editingId ? "Update Product" : "Save Product"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
