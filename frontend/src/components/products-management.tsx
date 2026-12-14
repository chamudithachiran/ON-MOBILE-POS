
"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import JsBarcode from "jsbarcode";
import {
  Plus,
  Search,
  Pencil,
  X,
  RefreshCw,
  Package,
  Boxes,
  ArrowUpDown,
  Trash2,
  Printer,
} from "lucide-react";


type ProductRecord = {
  id: string;
  productCode: string;
  barcode: string;
  name: string;
  description: string;
  costPrice: number;
  sellingPrice: number;
  stockQuantity: number;
  category: string | null;
  brand: string | null;
  model: string | null;
  photoPath: string | null;
  createdAt: string;
  updatedAt: string;
};

type ProductInput = {
  name: string;
  description: string;
  costPrice: number;
  sellingPrice: number;
  stockQuantity: number;
  barcode: string;
  category: string;
  brand: string;
  model: string;
};

const emptyForm: ProductInput = {
  name: "",
  description: "",
  costPrice: 0,
  sellingPrice: 0,
  stockQuantity: 0,
  barcode: "",
  category: "",
  brand: "",
  model: "",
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

export default function ProductsManagement({
  isOwner,
}: {
  isOwner: boolean;
}) {
  const [productPhotos, setProductPhotos] = useState<
  Record<string, string>
>({});
  const [products, setProducts] = useState<ProductRecord[]>([]);
  const [form, setForm] = useState<ProductInput>(emptyForm);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [adjustingProduct, setAdjustingProduct] =
    useState<ProductRecord | null>(null);
  const [adjustmentQuantity, setAdjustmentQuantity] = useState("0");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [summaryPreset, setSummaryPreset] = useState<
    "today" | "7days" | "month" | "custom"
  >("today");
  const [customStartDate, setCustomStartDate] = useState(getLocalDateString());
  const [customEndDate, setCustomEndDate] = useState(getLocalDateString());
  const [productSummary, setProductSummary] =
    useState<ProductSalesSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState("");
  const [barcodePrintProduct, setBarcodePrintProduct] =
  useState<ProductRecord | null>(null);

const [barcodePrintQuantity, setBarcodePrintQuantity] =
  useState("1");

      function handlePrintBarcode(product: ProductRecord) {
    if (!product.barcode.trim()) {
      setError("This product does not have a barcode.");
      return;
    }

    setError("");
    setBarcodePrintQuantity("1");
    setBarcodePrintProduct(product);
  }

  function printBarcodeStickers(
    product: ProductRecord,
    quantity: number
  ) {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
      setError("Please enter a quantity between 1 and 100.");
      return;
    }

    const barcodeSvg = document.createElementNS(
      "http://www.w3.org/2000/svg",
      "svg"
    );

    JsBarcode(barcodeSvg, product.barcode, {
      format: "CODE128",
      displayValue: true,
      width: 1.5,
      height: 45,
      margin: 2,
      fontSize: 12,
    });

    const escapeHtml = (value: string) =>
      value.replace(/[&<>"']/g, (character) => {
        const entities: Record<string, string> = {
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        };

        return entities[character];
      });

    const printWindow = window.open("", "_blank", "width=600,height=600");

    if (!printWindow) {
      setError("Please allow pop-ups to print barcode stickers.");
      return;
    }

    const stickers = Array.from({ length: quantity }, () => `
      <div class="sticker">
        <strong>ON MOBILE</strong>
        <div class="product-name">${escapeHtml(product.name)}</div>
        <div class="price">${escapeHtml(formatCurrency(product.sellingPrice))}</div>
        ${barcodeSvg.outerHTML}
      </div>
    `).join("");

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Barcode Stickers</title>
          <style>
            @page {
              size: 50mm 30mm;
              margin: 0;
            }

            body {
              margin: 0;
              font-family: Arial, sans-serif;
            }

            .sticker {
              width: 50mm;
              height: 30mm;
              box-sizing: border-box;
              padding: 2mm;
              display: flex;
              flex-direction: column;
              align-items: center;
              justify-content: center;
              text-align: center;
              overflow: hidden;
              page-break-after: always;
            }

            .sticker strong {
              font-size: 11px;
            }

            .product-name {
              font-size: 10px;
              font-weight: bold;
              margin-top: 1mm;
            }

            .price {
              font-size: 10px;
              margin-top: 1mm;
            }

            svg {
              max-width: 100%;
              height: 12mm;
            }
          </style>
        </head>
        <body>
          ${stickers}
          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `);

    printWindow.document.close();
    setError("");
    setBarcodePrintProduct(null);
  }

  async function loadProducts() {
    try {
      setLoading(true);
      setError("");

      const api = window.desktop?.products;

      if (!api) {
        throw new Error("Desktop application is not available.");
      }

     const records = await api.list();

setProducts(
  records.map((product) => ({
    ...product,
    barcode: product.barcode,
    costPrice: product.costPrice ?? 0,
  }))
);

const photoEntries = await Promise.all(
  records.map(async (product) => {
    try {
      const photo = await api.getPhoto(product.id);
      return [product.id, photo] as const;
    } catch {
      return [product.id, null] as const;
    }
  })
);

setProductPhotos(
  Object.fromEntries(
    photoEntries.filter(
      (entry): entry is readonly [string, string] => entry[1] !== null
    )
  )
);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load products."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadProducts();
  }, []);

  const summaryDateRange = useMemo(() => {
    const today = new Date();
    const endDate = getLocalDateString(today);

    if (summaryPreset === "today") {
      return { startDate: endDate, endDate };
    }

    if (summaryPreset === "7days") {
      const start = new Date(today);
      start.setDate(start.getDate() - 6);
      return { startDate: getLocalDateString(start), endDate };
    }

    if (summaryPreset === "month") {
      const start = new Date(today.getFullYear(), today.getMonth(), 1);
      return { startDate: getLocalDateString(start), endDate };
    }

    return { startDate: customStartDate, endDate: customEndDate };
  }, [summaryPreset, customStartDate, customEndDate]);

  useEffect(() => {
    if (!isOwner) {
      setProductSummary(null);
      setSummaryError("");
      return;
    }

    const { startDate, endDate } = summaryDateRange;

    if (!startDate || !endDate || startDate > endDate) {
      setProductSummary(null);
      setSummaryError("Please select a valid date range.");
      setSummaryLoading(false);
      return;
    }

    let cancelled = false;

    async function loadProductSummary() {
      try {
        setSummaryLoading(true);
        setSummaryError("");

        const api = window.desktop?.products;
        if (!api) {
          throw new Error("Desktop application is not available.");
        }

        const result = await api.summary({ startDate, endDate });

        if (!cancelled) {
          setProductSummary(result);
        }
      } catch (err) {
        if (!cancelled) {
          setProductSummary(null);
          setSummaryError(
            err instanceof Error
              ? err.message
              : "Could not load product summary."
          );
        }
      } finally {
        if (!cancelled) {
          setSummaryLoading(false);
        }
      }
    }

    void loadProductSummary();

    return () => {
      cancelled = true;
    };
  }, [isOwner, summaryDateRange]);
  const categoryOptions = useMemo(() => {
    const categories = new Map<string, string>();
    let hasUncategorized = false;

    for (const product of products) {
      const category = product.category?.trim();

      if (!category) {
        hasUncategorized = true;
        continue;
      }

      const key = category.toLowerCase();
      if (!categories.has(key)) {
        categories.set(key, category);
      }
    }

    const options = Array.from(categories, ([value, label]) => ({
      value,
      label,
    })).sort((a, b) => a.label.localeCompare(b.label));

    if (hasUncategorized) {
      options.push({
        value: "__UNCATEGORIZED__",
        label: "Uncategorized",
      });
    }

    return options;
  }, [products]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLowerCase();

    return products.filter((product) => {
      const category = product.category?.trim().toLowerCase() || "";

      const matchesCategory =
        selectedCategory === "ALL" ||
        (selectedCategory === "__UNCATEGORIZED__"
          ? !category
          : category === selectedCategory);

      const matchesSearch =
        !query ||
        [
          product.productCode,
          product.name,
          product.description,
        ].some((value) => value.toLowerCase().includes(query));

      return matchesCategory && matchesSearch;
    });
  }, [products, search, selectedCategory]);

  function openNewForm() {
    if (!isOwner) return;

    setForm(emptyForm);
    setEditingId(null);
    setMessage("");
    setError("");
    setShowForm(true);
  }

  function openEditForm(product: ProductRecord) {
    if (!isOwner) return;

    setForm({
      category: product.category ?? "",
brand: product.brand ?? "",
model: product.model ?? "",
      name: product.name,
      description: product.description,
      costPrice: product.costPrice,
      sellingPrice: product.sellingPrice,
      stockQuantity: product.stockQuantity,
      barcode: product.barcode,
    });

    setEditingId(product.id);
    setMessage("");
    setError("");
    setShowForm(true);
  }

  function closeForm() {
    setShowForm(false);
    setEditingId(null);
    setForm(emptyForm);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!isOwner) {
      setError("Only the Owner can add or edit products.");
      return;
    }

    if (!form.name.trim()) {
      setError("Please enter a product name.");
      return;
    }

    if (
      !Number.isFinite(form.costPrice) ||
      !Number.isFinite(form.sellingPrice) ||
      !Number.isFinite(form.stockQuantity) ||
      form.costPrice < 0 ||
      form.sellingPrice < 0 ||
      form.stockQuantity < 0 ||
      !Number.isInteger(form.stockQuantity)
    ) {
      setError("Please enter valid prices and a whole-number stock quantity.");
      return;
    }

    if (form.sellingPrice < form.costPrice) {
      setError("Selling price should not be lower than cost price.");
      return;
    }

    const api = window.desktop?.products;

    if (!api) {
      setError("Desktop application is not available.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const result = editingId
        ? await api.update(editingId, form)
        : await api.create(form);

      if (!result.success) {
        setError(result.message || "Could not save product.");
        return;
      }

      closeForm();

      setMessage(
        editingId
          ? "Product updated successfully."
          : "New product added successfully."
      );

      await loadProducts();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save product."
      );
    } finally {
      setSaving(false);
    }
  }

  function openStockAdjustment(product: ProductRecord) {
    if (!isOwner) return;

    setAdjustingProduct(product);
    setAdjustmentQuantity(String(product.stockQuantity));
    setError("");
    setMessage("");
  }

  async function handleStockAdjustment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!isOwner || !adjustingProduct) {
      setError("Only the Owner can adjust stock.");
      return;
    }

    const quantity = Number(adjustmentQuantity);

    if (
      !Number.isInteger(quantity) ||
      !Number.isFinite(quantity) ||
      quantity < 0
    ) {
      setError("Please enter a valid whole-number stock quantity.");
      return;
    }

    const api = window.desktop?.products;

    if (!api) {
      setError("Desktop application is not available.");
      return;
    }

    try {
      setSaving(true);
      setError("");
      setMessage("");

      const result = await api.updateStock(adjustingProduct.id, quantity);

      if (!result.success) {
        setError(result.message || "Could not update stock.");
        return;
      }

      setAdjustingProduct(null);
      setMessage("Stock quantity updated successfully.");

      await loadProducts();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not update stock."
      );
    } finally {
      setSaving(false);
    }
  }
    async function handleDeleteProduct(product: ProductRecord) {
  if (!isOwner) {
    setError("Only the Owner can delete products.");
    return;
  }

  const confirmed = window.confirm(
    `Delete product ${product.name} (${product.productCode})?\n\n` +
      "This product will be hidden from normal product lists. " +
      "Existing customer bills and payment history will be preserved. " +
      "Stock will not be changed."
  );

  if (!confirmed) return;

  const api = window.desktop?.products;

  if (!api) {
    setError("Desktop application is not available.");
    return;
  }

  try {
    setDeletingId(product.id);
    setError("");
    setMessage("");

    const result = await api.delete(product.id);

    if (!result.success) {
      setError(result.message || "Could not delete product.");
      return;
    }

    setMessage("Product deleted successfully.");

    await loadProducts();
  } catch (err) {
    setError(
      err instanceof Error ? err.message : "Could not delete product."
    );
  } finally {
    setDeletingId(null);
  }
}
const [uploadingPhotoId, setUploadingPhotoId] = useState<string | null>(null);

async function handleUploadPhoto(product: ProductRecord) {
  if (!isOwner) return;

  const api = window.desktop?.products;

  if (!api) {
    setError("Desktop application is not available.");
    return;
  }

  try {
    setUploadingPhotoId(product.id);
    setError("");
    setMessage("");

    const result = await api.uploadPhoto(product.id);

    if (!result.success) {
      setError(result.message || "Could not upload product photo.");
      return;
    }

    const photo = await api.getPhoto(product.id);

    setProductPhotos((previous) => {
      const updated = { ...previous };

      if (photo) {
        updated[product.id] = photo;
      } else {
        delete updated[product.id];
      }

      return updated;
    });

    setMessage("Product photo uploaded successfully.");
  } catch (err) {
    setError(
      err instanceof Error ? err.message : "Could not upload product photo."
    );
  } finally {
    setUploadingPhotoId(null);
  }
}
  const inputStyle = {
    width: "100%",
    minHeight: 40,
    padding: "9px 11px",
    border: "1px solid #dce2ea",
    borderRadius: 7,
    outline: "none",
    background: "#fff",
    color: "#243248",
    fontSize: 13,
  } as const;

  const labelStyle = {
    display: "block",
    marginBottom: 6,
    color: "#536174",
    fontSize: 12,
    fontWeight: 650,
  } as const;

  return (
    <div className="dashboard-content">
      <div className="panel" style={{ marginBottom: 18 }}>
        <div
          className="panel-heading"
          style={{ alignItems: "center", flexWrap: "wrap" }}
        >
          <div>
            <h4>Products / Items</h4>
            <p>Manage products, selling prices and available stock.</p>
          </div>

          {isOwner && (
            <button className="primary-button" onClick={openNewForm}>
              <Plus size={15} />
              Add Product
            </button>
          )}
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
          <label style={{ fontSize: 13, fontWeight: 600, color: "#536174" }}>
            Category
          </label>
          <select
            value={selectedCategory}
            onChange={(event) => setSelectedCategory(event.target.value)}
            style={{
              minWidth: 200,
              padding: "10px 12px",
              border: "1px solid #dce2ea",
              borderRadius: 8,
              background: "#fff",
              color: "#334155",
              fontSize: 13,
            }}
          >
            <option value="ALL">All Items</option>
            {categoryOptions.map((category) => (
              <option key={category.value} value={category.value}>
                {category.label}
              </option>
            ))}
          </select>
        </div>

        <div
          style={{
            display: "flex",
            gap: 10,
            marginTop: 18,
            flexWrap: "wrap",
          }}
        >
          <div
            className="search-box"
            style={{ flex: 1, minWidth: 200 }}
          >
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  void loadProducts();
                }
              }}
              placeholder="Search product name or product code..."
            />
          </div>

          <button
            type="button"
            className="primary-button"
            onClick={() => void loadProducts()}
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
              <h4>Product Sales & Stock Summary</h4>
              <p>Stock cost value and product sales performance.</p>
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

          {productSummary && (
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
                      productSummary.currentStockCostValue
                    ),
                    description: "Cost value of current active stock",
                  },
                  {
                    label: "Sold Products Cost",
                    value: formatCurrency(productSummary.soldProductsCost),
                    description: "Cost of sold products with saved cost data",
                  },
                  {
                    label: "Sold Products Selling Value",
                    value: formatCurrency(
                      productSummary.soldProductsSellingValue
                    ),
                    description: "After allocated bill discounts",
                  },
                  {
                    label: "Gross Profit",
                    value:
                      productSummary.totalSoldItemCount > 0 &&
                      productSummary.knownCostItemCount === 0
                        ? "Not available"
                        : formatCurrency(productSummary.grossProfit),
                    description: "Based on sales with saved cost data",
                  },
                  {
                    label: "Sales Without Cost Data",
                    value: formatCurrency(
                      productSummary.unavailableCostSalesValue
                    ),
                    description:
                      `${productSummary.unavailableCostItemCount} item(s) without saved cost`,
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

              {!productSummary.costDataComplete && (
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
      {message && (
        <div
          role="status"
          style={{
            padding: 12,
            marginBottom: 14,
            borderRadius: 8,
            background: "#ecfdf3",
            color: "#167044",
            fontSize: 13,
          }}
        >
          {message}
        </div>
      )}

      {error && (
        <div
          role="alert"
          style={{
            padding: 12,
            marginBottom: 14,
            borderRadius: 8,
            background: "#fff1f1",
            color: "#b42318",
            fontSize: 13,
          }}
        >
          {error}
        </div>
      )}

      {showForm && isOwner && (
        <div className="panel" style={{ marginBottom: 18 }}>
          <div
            className="panel-heading"
            style={{ alignItems: "center", marginBottom: 18 }}
          >
            <div>
              <h4>{editingId ? "Edit Product" : "Add New Product"}</h4>
              <p>Enter product information and stock details.</p>
            </div>

            <button
              type="button"
              onClick={closeForm}
              aria-label="Close form"
              style={{
                border: 0,
                background: "transparent",
                color: "#64748b",
                padding: 5,
              }}
            >
              <X size={19} />
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: 15,
              }}
            >
              <label>
                <span style={labelStyle}>Product Name *</span>
                <input
                  style={inputStyle}
                  value={form.name}
                  onChange={(event) =>
                    setForm({ ...form, name: event.target.value })
                  }
                  placeholder="Enter product name"
                  required
                />
              </label>
              <label>
                <span style={labelStyle}>Barcode Number</span>
                <input
                  style={inputStyle}
                  value={form.barcode}
                  onChange={(event) =>
                    setForm({ ...form, barcode: event.target.value })
                  }
                  placeholder="Auto-generated if left empty"
                />
              </label>
              <label>
                <span style={labelStyle}>Cost Price (LKR) *</span>
                <input
                  style={inputStyle}
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.costPrice}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      costPrice: Number(event.target.value),
                    })
                  }
                  required
                />
              </label>

              <label>
                <span style={labelStyle}>Selling Price (LKR) *</span>
                <input
                  style={inputStyle}
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.sellingPrice}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      sellingPrice: Number(event.target.value),
                    })
                  }
                  required
                />
              </label>

              <label>
                <span style={labelStyle}>Stock Quantity *</span>
                <input
                  style={inputStyle}
                  type="number"
                  min="0"
                  step="1"
                  value={form.stockQuantity}
                  onChange={(event) =>
                    setForm({
                      ...form,
                      stockQuantity: Number(event.target.value),
                    })
                  }
                  required
                />
              </label>
<label>
  <span style={labelStyle}>Category</span>
  <input
    style={inputStyle}
    value={form.category}
    onChange={(event) =>
      setForm({ ...form, category: event.target.value })
    }
    placeholder="e.g. Display, Battery, Charger"
  />
</label>

<label>
  <span style={labelStyle}>Brand</span>
  <input
    style={inputStyle}
    value={form.brand}
    onChange={(event) =>
      setForm({ ...form, brand: event.target.value })
    }
    placeholder="e.g. Samsung, Apple, Xiaomi"
  />
</label>

<label>
  <span style={labelStyle}>Model</span>
  <input
    style={inputStyle}
    value={form.model}
    onChange={(event) =>
      setForm({ ...form, model: event.target.value })
    }
    placeholder="e.g. A15, iPhone 13"
  />
</label>
              <label style={{ gridColumn: "1 / -1" }}>
                <span style={labelStyle}>Description</span>
                <textarea
                  style={{
                    ...inputStyle,
                    minHeight: 85,
                    resize: "vertical",
                  }}
                  value={form.description}
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                  placeholder="Enter product description..."
                />
              </label>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 9,
                marginTop: 18,
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                style={{
                  padding: "9px 15px",
                  border: "1px solid #dce2ea",
                  borderRadius: 7,
                  background: "#fff",
                  color: "#536174",
                }}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="primary-button"
                disabled={saving}
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Update Product"
                    : "Save Product"}
              </button>
            </div>
          </form>
        </div>
      )}

      {adjustingProduct && isOwner && (
        <div className="panel" style={{ marginBottom: 18 }}>
          <div
            className="panel-heading"
            style={{ alignItems: "center", marginBottom: 18 }}
          >
            <div>
              <h4>Adjust Stock</h4>
              <p>
                {adjustingProduct.name} ({adjustingProduct.productCode})
              </p>
            </div>

            <button
              type="button"
              onClick={() => setAdjustingProduct(null)}
              aria-label="Close stock adjustment"
              style={{
                border: 0,
                background: "transparent",
                color: "#64748b",
                padding: 5,
              }}
            >
              <X size={19} />
            </button>
          </div>

          <form onSubmit={handleStockAdjustment}>
            <label style={{ display: "block", maxWidth: 350 }}>
              <span style={labelStyle}>New Stock Quantity</span>
              <input
                style={inputStyle}
                type="number"
                min="0"
                step="1"
                value={adjustmentQuantity}
                onChange={(event) =>
                  setAdjustmentQuantity(event.target.value)
                }
                required
              />
            </label>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 9,
                marginTop: 18,
              }}
            >
              <button
                type="button"
                onClick={() => setAdjustingProduct(null)}
                disabled={saving}
                style={{
                  padding: "9px 15px",
                  border: "1px solid #dce2ea",
                  borderRadius: 7,
                  background: "#fff",
                  color: "#536174",
                }}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="primary-button"
                disabled={saving}
              >
                {saving ? "Updating..." : "Update Stock"}
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="panel">
        <div
          className="panel-heading"
          style={{ alignItems: "center", marginBottom: 15 }}
        >
          <div>
            <h4>{selectedCategory === "ALL" ? "All Items" : (categoryOptions.find((category) => category.value === selectedCategory)?.label ?? "Products")}</h4>
            <p>{filteredProducts.length} products found</p>
          </div>

          <div style={{ color: "#718096", fontSize: 12 }}>
            <Boxes size={15} style={{ verticalAlign: "middle" }} />{" "}
            {products.length} Total
          </div>
        </div>

        {loading ? (
          <p style={{ padding: 25, textAlign: "center", color: "#718096" }}>
            Loading products...
          </p>
        ) : filteredProducts.length === 0 ? (
          <div style={{ padding: 35, textAlign: "center", color: "#718096" }}>
            <Package size={30} style={{ margin: "0 auto 10px" }} />
            <p style={{ margin: 0, fontSize: 13 }}>
              {selectedCategory !== "ALL"
                ? "No products found in this category."
                : search
                  ? "No matching products found."
                  : "No products yet. Add your first product."}
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product Code</th>
                  <th>Photo</th>
                  <th>Product</th>
                  {isOwner && <th>Cost Price</th>}
                  <th>Selling Price</th>
                  <th>Available Stock</th>
                  {isOwner && <th>Actions</th>}
                </tr>
              </thead>

              <tbody>
                {filteredProducts.map((product) => (
                  <tr key={product.id}>
                    <td style={{ fontWeight: 650, whiteSpace: "nowrap" }}>
                      {product.productCode}
                    </td>
                    <td>
  {productPhotos[product.id] ? (
    <img
      src={productPhotos[product.id]}
      alt={product.name}
      style={{
        width: 58,
        height: 58,
        objectFit: "contain",
        borderRadius: 7,
        border: "1px solid #dce2ea",
        background: "#fff",
      }}
    />
  ) : (
    <div
      style={{
        width: 58,
        height: 58,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        border: "1px dashed #cbd5e1",
        borderRadius: 7,
        color: "#94a3b8",
        fontSize: 10,
      }}
    >
      No Photo
    </div>
  )}
</td>

                    <td>
                      <div style={{ fontWeight: 600 }}>{product.name}</div>
                      {product.description && (
                        <div
                          style={{
                            color: "#8792a2",
                            fontSize: 11,
                            maxWidth: 220,
                          }}
                        >
                          {product.description}
                        </div>
                      )}
                    </td>

                    {isOwner && (
                      <td style={{ whiteSpace: "nowrap" }}>
                        {formatCurrency(product.costPrice)}
                      </td>
                    )}

                    <td style={{ whiteSpace: "nowrap" }}>
                      {formatCurrency(product.sellingPrice)}
                    </td>

                    <td>
                      <span
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 5,
                          color:
                            product.stockQuantity <= 0
                              ? "#b42318"
                              : product.stockQuantity <= 5
                                ? "#b54708"
                                : "#167044",
                          fontWeight: 650,
                          fontSize: 12,
                        }}
                      >
                        {product.stockQuantity}
                        {product.stockQuantity <= 0
                          ? " (Out of stock)"
                          : product.stockQuantity <= 5
                            ? " (Low stock)"
                            : ""}
                      </span>
                    </td>

                    {isOwner && (
                      <td>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 7,
                          }}
                        >
                                                    <button
                            type="button"
                            onClick={() => handlePrintBarcode(product)}
                            title="Print barcode stickers"
                            aria-label={`Print barcode for ${product.name}`}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              width: 32,
                              height: 32,
                              border: "1px solid #dce2ea",
                              borderRadius: 7,
                              background: "#fff",
                              color: "#536174",
                              fontSize: 10,
                            }}
                          >
                            BAR
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditForm(product)}
                            title="Edit product"
                            aria-label={`Edit ${product.name}`}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              width: 32,
                              height: 32,
                              border: "1px solid #dce2ea",
                              borderRadius: 7,
                              background: "#fff",
                              color: "#536174",
                            }}
                          >
                            <Pencil size={14} />
                          </button>
                          <button
  type="button"
  onClick={() => void handleUploadPhoto(product)}
  title="Upload or change product photo"
  aria-label={`Upload photo for ${product.name}`}
  disabled={uploadingPhotoId === product.id}
  style={{
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 32,
    height: 32,
    border: "1px solid #dce2ea",
    borderRadius: 7,
    background: "#fff",
    color: "#536174",
    opacity: uploadingPhotoId === product.id ? 0.5 : 1,
  }}
>
  {uploadingPhotoId === product.id ? "..." : "📷"}
</button>

                          <button
                            type="button"
                            onClick={() => openStockAdjustment(product)}
                            title="Adjust stock"
                            aria-label={`Adjust stock for ${product.name}`}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              width: 32,
                              height: 32,
                              border: "1px solid #dce2ea",
                              borderRadius: 7,
                              background: "#fff",
                              color: "#536174",
                            }}
                          >
                            <ArrowUpDown size={14} />
                          </button>
<button
  type="button"
  onClick={() => void handleDeleteProduct(product)}
  title="Delete product"
  aria-label={`Delete ${product.name}`}
  disabled={deletingId === product.id}
  style={{
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    width: 32,
    height: 32,
    border: "1px solid #fecdca",
    borderRadius: 7,
    background: "#fff",
    color: "#b42318",
    opacity: deletingId === product.id ? 0.5 : 1,
    cursor: deletingId === product.id ? "not-allowed" : "pointer",
  }}
>
  <Trash2 size={14} />
</button>


                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
         )}

      {barcodePrintProduct && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 9999,
            background: "rgba(0,0,0,0.55)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 20,
          }}
        >
          <div
            className="product-modal"
            style={{
              width: "100%",
              maxWidth: 400,
              background: "#fff",
              borderRadius: 12,
              padding: 24,
              boxShadow: "0 10px 30px rgba(0,0,0,0.2)",
            }}
          >
            <h3 style={{ marginTop: 0 }}>Print Barcode Stickers</h3>

            <p style={{ marginBottom: 16 }}>
              {barcodePrintProduct.name}
            </p>

            <label>
              <span style={labelStyle}>Sticker Quantity (1–100)</span>
              <input
                type="number"
                min="1"
                max="100"
                step="1"
                autoFocus
                style={inputStyle}
                value={barcodePrintQuantity}
                onChange={(event) =>
                  setBarcodePrintQuantity(event.target.value)
                }
              />
            </label>

            <div
              className="product-modal-actions"
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 10,
                marginTop: 24,
              }}
            >
              <button
                type="button"
                className="secondary-button"
                onClick={() => setBarcodePrintProduct(null)}
              >
                Cancel
              </button>

              <button
                type="button"
                className="primary-button"
                onClick={() => {
                  const quantity = Number(barcodePrintQuantity);

                  if (
                    !Number.isInteger(quantity) ||
                    quantity < 1 ||
                    quantity > 100
                  ) {
                    setError("Please enter a quantity between 1 and 100.");
                    return;
                  }

                  printBarcodeStickers(barcodePrintProduct, quantity);
                }}
              >
                <Printer size={15} /> Print
              </button>
            </div>
          </div>
        </div>
      )}

      </div>
    </div>
  );
}
