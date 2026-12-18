"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  ShoppingCart,
  Plus,
  Search,
  RefreshCw,
  X,
  CreditCard,
  Printer,
  History,
  Trash2,
} from "lucide-react";

type CartItem = {
  productId: string;
  quantity: number;
};

const paymentLabels: Record<CustomerPaymentMethod, string> = {
  CASH: "Cash",
  CARD: "Card",
  BANK_TRANSFER: "Bank Transfer",
  OTHER: "Other",
};

const paymentStatusLabels: Record<RepairPaymentStatus, string> = {
  UNPAID: "Unpaid",
  PARTIALLY_PAID: "Partially Paid",
  PAID: "Paid",
};

function formatCurrency(value: number) {
  return `LKR ${Number(value || 0).toLocaleString("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDate(value: string) {
  const isSqliteUtc =
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value);

  const date = new Date(
    isSqliteUtc ? value.replace(" ", "T") + "Z" : value
  );

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleString("en-LK", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}
function formatDateOnly(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return value;

  return date.toLocaleDateString("en-LK", {
    dateStyle: "medium",
  });
}

function formatTime(value: string) {
  const isSqliteUtc =
    /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(value);

  const date = new Date(
    isSqliteUtc ? value.replace(" ", "T") + "Z" : value
  );

  if (Number.isNaN(date.getTime())) return "";

  return date.toLocaleTimeString("en-LK", {
    timeStyle: "short",
  });
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };

    return entities[character];
  });
}

function printCustomerBill(bill: CustomerBillRecord) {
  const printWindow = window.open("", "_blank", "width=420,height=800");

  if (!printWindow) {
    alert("Please allow pop-ups to print the customer bill.");
    return;
  }

  const logoUrl = new URL("/on-mobile-logo.webp", window.location.href).href;

  const itemsHtml = bill.items
    .map(
      (item) => `
        <tr>
          <td>
            <strong>${escapeHtml(item.productName)}</strong><br />
            <span class="muted">${escapeHtml(item.productCode)}</span>
          </td>
          <td>${item.quantity}</td>
          <td class="amount">${escapeHtml(formatCurrency(item.lineTotal))}</td>
        </tr>
      `
    )
    .join("");

  const printedPaymentMethods = Array.from(
    new Set(
      bill.payments.map(
        (payment) => paymentLabels[payment.paymentMethod]
      )
    )
  ).join(" / ");

  const totalChange = bill.payments.reduce(
    (sum, payment) => sum + payment.changeAmount,
    0
  );

  printWindow.document.open();
  printWindow.document.write(`
    <!DOCTYPE html>
    <html>
      <head>
        <title>${escapeHtml(bill.billNumber)}</title>
        <meta charset="UTF-8" />
        <style>
          * { box-sizing: border-box; }
          @page { size: 80mm auto; margin: 3mm; }

          body {
            width: 72mm;
            max-width: 100%;
            margin: 0 auto;
            padding: 3mm 0;
            font-family: Arial, sans-serif;
            color: #222;
            font-size: 11px;
            line-height: 1.45;
          }

          .shop-logo {
            display: block;
            width: 22mm;
            max-width: 100%;
            height: auto;
            margin: 0 auto 5px;
            object-fit: contain;
            transform: translateX(2mm);
          }

          .header {
            text-align: center;
            border-bottom: 1px dashed #555;
            padding-bottom: 10px;
          }

          h1 {
            font-size: 17px;
            margin: 9px 0 5px;
            letter-spacing: 1px;
          }

          .bill-info {
            text-align: left;
            margin-top: 9px;
          }

          .bill-info div {
            display: flex;
            justify-content: space-between;
            gap: 5px;
          }

          .muted { color: #666; font-size: 10px; }

          .details {
            padding: 9px 0;
            border-bottom: 1px dashed #888;
            line-height: 1.7;
            overflow-wrap: anywhere;
          }

          h2 {
            font-size: 12px;
            margin: 12px 0 5px;
          }

          table {
            width: 100%;
            border-collapse: collapse;
            table-layout: auto;
            font-size: 10px;
          }

          th, td {
            padding: 5px 2px;
            border-bottom: 1px dotted #bbb;
            text-align: left;
            vertical-align: top;
          }

          th { border-bottom: 1px solid #555; }

          td small {
            display: block;
            color: #666;
            font-size: 9px;
          }

          .amount {
            text-align: right;
            white-space: nowrap;
          }

          .summary {
            margin-top: 10px;
            padding-top: 5px;
            border-top: 1px dashed #888;
          }

          .summary div {
            display: flex;
            justify-content: space-between;
            gap: 8px;
            padding: 3px 0;
          }

          .balance {
            border-top: 1px solid #333;
            margin-top: 5px;
            padding-top: 7px !important;
            font-weight: bold;
            font-size: 13px;
          }

          .footer {
            margin-top: 16px;
            padding-top: 9px;
            border-top: 1px dashed #888;
            text-align: center;
            font-size: 11px;
          }

          .phone {
            font-size: 13px;
            font-weight: bold;
            margin-top: 3px;
          }

          @media print {
            body { width: 72mm; padding: 0; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <img class="shop-logo" src="${escapeHtml(logoUrl)}" alt="ON MOBILE" />

          <h1>CUSTOMER BILL</h1>

          <div class="bill-info">
            <div><span>Bill No:</span><strong>${escapeHtml(bill.billNumber)}</strong></div>
            <div><span>Bill Date:</span><span>${escapeHtml(formatDateOnly(bill.createdAt))}</span></div>
          </div>
        </div>

        <div class="details">
          <strong>Customer Details</strong><br />
          Customer: ${escapeHtml(bill.customerName)}
          ${
            bill.customerPhone
              ? `<br />Phone: ${escapeHtml(bill.customerPhone)}`
              : ""
          }
        </div>

        <h2>Purchased Items</h2>
        <table>
          <thead>
            <tr>
              <th>Product</th>
              <th>Qty</th>
              <th class="amount">Total</th>
            </tr>
          </thead>
          <tbody>${itemsHtml}</tbody>
        </table>


        <div class="summary">
          <div>
            <span>Subtotal</span>
            <strong>${escapeHtml(formatCurrency(bill.subtotal))}</strong>
          </div>

          <div>
            <span>Total</span>
            <strong>${escapeHtml(formatCurrency(bill.totalAmount))}</strong>
          </div>
          <div>
            <span>Paid Amount</span>
            <strong>${escapeHtml(formatCurrency(bill.paidAmount))}</strong>
          </div>
          ${
            printedPaymentMethods
              ? `<div>
                   <span>Payment Method</span>
                   <strong>${escapeHtml(printedPaymentMethods)}</strong>
                 </div>`
              : ""
          }
          ${
            bill.discountAmount > 0
              ? `<div class="balance">
                   <span>Discount</span>
                   <strong>${escapeHtml(formatCurrency(bill.discountAmount))}</strong>
                 </div>`
              : ""
          }
          ${
            bill.balanceDue > 0
              ? `<div class="${bill.discountAmount > 0 ? "" : "balance"}">
                   <span>Balance Due</span>
                   <strong>${escapeHtml(formatCurrency(bill.balanceDue))}</strong>
                 </div>`
              : ""
          }
          ${
            totalChange > 0
              ? `<div>
                   <span>Total Change</span>
                   <strong>${escapeHtml(formatCurrency(totalChange))}</strong>
                 </div>`
              : ""
          }
        </div>

        <div class="footer">
          <strong>Thank You!</strong>
          <div>Dissnayaka welda sala, 49 post, arawaththa mahiyanganaya</div>
          <div class="phone">077 253 1368</div>
        </div>
      </body>
    </html>
  `);

  printWindow.document.close();

  const printLogo = printWindow.document.querySelector<HTMLImageElement>(".shop-logo");

  const startPrint = async () => {
    if (printLogo && !printLogo.complete) {
      await new Promise<void>((resolve) => {
        const finish = () => resolve();
        printLogo.addEventListener("load", finish, { once: true });
        printLogo.addEventListener("error", finish, { once: true });
        printWindow.setTimeout(finish, 3000);
      });
    }

    if (printLogo?.complete && printLogo.naturalWidth > 0) {
      try {
        await printLogo.decode();
      } catch {
        // Continue printing even if the logo cannot be decoded.
      }
    }

    printWindow.focus();
    printWindow.print();
  };

  void startPrint();
}
export default function CustomerBillingManagement({
  isOwner,
  onBillingWorkChange,
  onBillingOperationChange,
}: {
  isOwner: boolean;
  onBillingWorkChange: (active: boolean) => void;
  onBillingOperationChange: (active: boolean) => void;
}) {
const [products, setProducts] = useState<ProductRecord[]>([]);
const [bills, setBills] = useState<CustomerBillRecord[]>([]);
const [cart, setCart] = useState<CartItem[]>([]);
const cartRef = useRef<CartItem[]>([]);

const [productPhotos, setProductPhotos] = useState<
  Record<string, string>
>({});
const [productSearch, setProductSearch] = useState("");
const [barcodeInput, setBarcodeInput] = useState("");
const [selectedCategory, setSelectedCategory] = useState("All");

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [selectedProductId, setSelectedProductId] = useState("");
  const [selectedQuantity, setSelectedQuantity] = useState("1");
  const [discountAmount, setDiscountAmount] = useState("0");
  const [employeeDiscountAmount, setEmployeeDiscountAmount] = useState("0");
  const [initialPayment, setInitialPayment] = useState("0");
  const [paymentMethod, setPaymentMethod] =
    useState<CustomerPaymentMethod>("CASH");

  const [paymentBill, setPaymentBill] =
    useState<CustomerBillRecord | null>(null);
      const [selectedHistoryBill, setSelectedHistoryBill] =
    useState<CustomerBillRecord | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [additionalPaymentMethod, setAdditionalPaymentMethod] =
    useState<CustomerPaymentMethod>("CASH");

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingBillId, setDeletingBillId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [summaryPreset, setSummaryPreset] = useState<
    "TODAY" | "LAST_7_DAYS" | "THIS_MONTH" | "CUSTOM"
  >("TODAY");
  const [summaryStartDate, setSummaryStartDate] = useState(getLocalDateString());
  const [summaryEndDate, setSummaryEndDate] = useState(getLocalDateString());
  const [customerSummary, setCustomerSummary] =
    useState<CustomerBillSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState("");

  const hasUnsavedBillingWork =
    showCreateForm ||
    paymentBill !== null ||
    saving ||
    deletingBillId !== null;

  useEffect(() => {
    if (!hasUnsavedBillingWork) return;

    function preventUnsavedExit(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }

    window.addEventListener(
      "beforeunload",
      preventUnsavedExit
    );

    return () => {
      window.removeEventListener(
        "beforeunload",
        preventUnsavedExit
      );
    };
  }, [hasUnsavedBillingWork]);

  useEffect(() => {
    onBillingWorkChange(hasUnsavedBillingWork);
  }, [hasUnsavedBillingWork, onBillingWorkChange]);

  useEffect(() => {
    return () => {
      onBillingWorkChange(false);
    };
  }, [onBillingWorkChange]);

  async function loadData() {
    try {
      setLoading(true);
      setError("");

      const api = window.desktop;

      if (!api?.products || !api.customerBills) {
        throw new Error("Desktop application is not available.");
      }

      const [productRecords, billResult] = await Promise.all([
        api.products.list(),
        api.customerBills.list(),
      ]);

      if (!billResult.success) {
        throw new Error(billResult.message || "Could not load customer bills.");
      }

      setProducts(productRecords);
setBills(billResult.bills);

const photoEntries = await Promise.all(
  productRecords.map(async (product) => {
    try {
      const photo = await api.products.getPhoto(product.id);
      return [product.id, photo] as const;
    } catch {
      return [product.id, null] as const;
    }
  })
);

setProductPhotos(
  Object.fromEntries(
    photoEntries.filter(
      (entry): entry is readonly [string, string] =>
        entry[1] !== null
    )
  )
);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load billing data."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadData();
  }, []);
  async function loadCustomerSummary(startDate: string, endDate: string) {
    if (!isOwner) return;

    try {
      setSummaryLoading(true);
      setSummaryError("");

      const api = window.desktop;

      if (!api?.customerBills?.summary) {
        throw new Error("Customer Billing summary is not available.");
      }

      const result = await api.customerBills.summary(startDate, endDate);

      if (!result.success || !result.summary) {
        throw new Error(result.message || "Could not load customer summary.");
      }

      setCustomerSummary(result.summary);
    } catch (err) {
      setSummaryError(
        err instanceof Error ? err.message : "Could not load customer summary."
      );
      setCustomerSummary(null);
    } finally {
      setSummaryLoading(false);
    }
  }

  useEffect(() => {
    if (!isOwner) return;

    void loadCustomerSummary(summaryStartDate, summaryEndDate);
  }, [isOwner, summaryStartDate, summaryEndDate]);

  function changeSummaryPreset(
    preset: "TODAY" | "LAST_7_DAYS" | "THIS_MONTH" | "CUSTOM"
  ) {
    setSummaryPreset(preset);

    if (preset === "CUSTOM") return;

    const today = new Date();
    const endDate = getLocalDateString(today);
    let startDate = endDate;

    if (preset === "LAST_7_DAYS") {
      const firstDay = new Date(
        today.getFullYear(),
        today.getMonth(),
        today.getDate() - 6
      );
      startDate = getLocalDateString(firstDay);
    } else if (preset === "THIS_MONTH") {
      startDate = getLocalDateString(
        new Date(today.getFullYear(), today.getMonth(), 1)
      );
    }

    setSummaryStartDate(startDate);
    setSummaryEndDate(endDate);
  }
const productCategories = useMemo(() => {
  const categories = products
    .map((product) => product.category?.trim())
    .filter((category): category is string => Boolean(category));

  return ["All", ...Array.from(new Set(categories)).sort()];
}, [products]);

const filteredProducts = useMemo(() => {
  const search = productSearch.trim().toLowerCase();

  return products.filter((product) => {
    if (product.stockQuantity <= 0) return false;

    const matchesCategory =
      selectedCategory === "All" ||
      product.category?.trim() === selectedCategory;

    const searchableText = [
      product.name,
      product.productCode,
      product.brand,
      product.model,
      product.category,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    const matchesSearch =
      !search || searchableText.includes(search);

    return matchesCategory && matchesSearch;
  });
}, [products, productSearch, selectedCategory]);
  const cartDetails = useMemo(() => {
    return cart
      .map((cartItem) => {
        const product = products.find(
          (item) => item.id === cartItem.productId
        );

        if (!product) return null;

        return {
          ...cartItem,
          product,
          lineTotal: product.sellingPrice * cartItem.quantity,
        };
      })
      .filter(
        (
          item
        ): item is CartItem & {
          product: ProductRecord;
          lineTotal: number;
        } => item !== null
      );
  }, [cart, products]);

  const subtotal = cartDetails.reduce(
    (total, item) => total + item.lineTotal,
    0
  );

  const discount = isOwner
    ? Number(discountAmount || 0)
    : Number(employeeDiscountAmount || 0);
  const initialPaid = Number(initialPayment || 0);
  const totalAmount = subtotal - discount;

  const filteredBills = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return bills;

    return bills.filter((bill) =>
      [
        bill.billNumber,
        bill.customerName,
        bill.customerPhone,
      ].some((value) => value.toLowerCase().includes(query))
    );
  }, [bills, search]);

  function resetCreateForm() {
    setCustomerName("");
    setCustomerPhone("");
    cartRef.current = [];
setCart([]);
    setSelectedProductId("");
    setSelectedQuantity("1");
    setDiscountAmount("0");
    setEmployeeDiscountAmount("0");
    setInitialPayment("0");
    setPaymentMethod("CASH");
    setShowCreateForm(false);
  }

  function addProductToCart(
  productId: string = selectedProductId,
  requestedQuantity?: number
) {
    setError("");
    setMessage("");

   const product = products.find(
  (item) => item.id === productId
);

    const quantity = requestedQuantity ?? Number(selectedQuantity);

    if (!product) {
      setError("Please select a product.");
      return;
    }

    if (
      !Number.isSafeInteger(quantity) ||
      quantity <= 0
    ) {
      setError("Please enter a valid product quantity.");
      return;
    }

    const existingQuantity =
  cartRef.current.find((item) => item.productId === product.id)?.quantity || 0;

    if (existingQuantity + quantity > product.stockQuantity) {
      setError(`Only ${product.stockQuantity} units are available for ${product.name}.`);
      return;
    }

  const existing = cartRef.current.find(
  (item) => item.productId === product.id
);

const updatedCart = existing
  ? cartRef.current.map((item) =>
      item.productId === product.id
        ? { ...item, quantity: item.quantity + quantity }
        : item
    )
  : [...cartRef.current, { productId: product.id, quantity }];

cartRef.current = updatedCart;
setCart(updatedCart);

    setSelectedProductId("");
    setSelectedQuantity("1");
  }
function handleBarcodeScan(value: string) {
  const barcode = value.trim();

  if (!barcode) return;

  setError("");
  setMessage("");

  const product = products.find(
    (item) => item.barcode === barcode
  );

  if (!product) {
    setError(`Barcode not found: ${barcode}`);
    setBarcodeInput("");
    return;
  }

  addProductToCart(product.id, 1);
  setBarcodeInput("");
}
  function updateCartQuantity(productId: string, value: string) {
    const quantity = Number(value);
    const product = products.find((item) => item.id === productId);

    if (!product || !Number.isSafeInteger(quantity) || quantity <= 0) {
      return;
    }

    if (quantity > product.stockQuantity) {
      setError(`Only ${product.stockQuantity} units are available.`);
      return;
    }

    setError("");

   const updatedCart = cartRef.current.map((item) =>
  item.productId === productId ? { ...item, quantity } : item
);

cartRef.current = updatedCart;
setCart(updatedCart);
  }

  async function handleCreateBill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");

    if (!customerName.trim()) {
      setError("Please enter the customer name.");
      return;
    }

    if (cart.length === 0) {
      setError("Please add at least one product.");
      return;
    }

    if (
      isOwner &&
      (!Number.isFinite(discount) ||
        discount < 0 ||
        discount >= subtotal)
    ) {
      setError("Please enter a valid discount amount.");
      return;
    }

    if (
      !isOwner &&
      ![0, 200, 300, 400, 500].includes(discount)
    ) {
      setError("Please select a valid employee discount.");
      return;
    }

    if (
      !Number.isFinite(initialPaid) ||
      initialPaid < 0 ||
      (paymentMethod !== "CASH" && initialPaid > totalAmount)
    ) {
      setError("Initial payment cannot exceed the bill total.");
      return;
    }

    if (totalAmount <= 0) {
      setError("Bill total must be greater than zero.");
      return;
    }

    if (initialPaid > 0 && !paymentMethod) {
      setError("Please select a payment method.");
      return;
    }

    const api = window.desktop?.customerBills;

    if (!api) {
      setError("Customer Billing API is not available.");
      return;
    }

    try {
      onBillingOperationChange(true);
      setSaving(true);

      const result = await api.create({
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        items: cart.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
        discountAmount: discount,
        initialPayment: initialPaid,
        ...(initialPaid > 0 ? { paymentMethod } : {}),
      });

      if (!result.success || !result.bill) {
        setError(result.message || "Could not create customer bill.");
        return;
      }

      const createdBill = result.bill;

      resetCreateForm();
      setMessage("Customer bill created successfully.");

      await loadData();

      printCustomerBill(createdBill);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create customer bill."
      );
    } finally {
      setSaving(false);
      onBillingOperationChange(false);
    }
  }

  function openPaymentForm(bill: CustomerBillRecord) {
    if (bill.balanceDue <= 0) return;

    setPaymentBill(bill);
    setPaymentAmount(String(bill.balanceDue));
    setAdditionalPaymentMethod("CASH");
    setError("");
    setMessage("");
  }

  async function handleAddPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!paymentBill) return;

    const amount = Number(paymentAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Please enter a valid payment amount.");
      return;
    }

    if (additionalPaymentMethod !== "CASH" && amount > paymentBill.balanceDue) {
      setError("Payment cannot exceed the remaining balance.");
      return;
    }

    const api = window.desktop?.customerBills;

    if (!api) {
      setError("Customer Billing API is not available.");
      return;
    }

    try {
      onBillingOperationChange(true);
      setSaving(true);
      setError("");

      const result = await api.addPayment(
        paymentBill.id,
        amount,
        additionalPaymentMethod
      );

      if (!result.success) {
        setError(result.message || "Could not record payment.");
        return;
      }

      setPaymentBill(null);
      setPaymentAmount("");
      setMessage("Payment recorded successfully.");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not record payment."
      );
    } finally {
      setSaving(false);
      onBillingOperationChange(false);
    }
  }

  // CUSTOMER BILL CANCELLATION - OWNER ONLY

  async function handleCancelBill(bill: CustomerBillRecord) {
    if (!isOwner) return;

    const confirmed = window.confirm(
  `Cancel customer bill ${bill.billNumber}?\n\nThis bill will be marked as cancelled and hidden from normal billing lists. Payment history and bill items will be preserved, stock will be restored, and this bill number will not be reused.`
);

    if (!confirmed) return;

    const api = window.desktop?.customerBills;

    if (!api) {
      setError("Customer Billing API is not available.");
      return;
    }

    try {
      onBillingOperationChange(true);
      setDeletingBillId(bill.id);
      setError("");
      setMessage("");

      const result = await api.delete(bill.id);

      if (!result.success) {
        setError(result.message || "Could not cancel customer bill.");
        return;
      }

      setMessage(result.message || "Customer bill cancelled successfully.");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not cancel customer bill."
      );
    } finally {
      setDeletingBillId(null);
      onBillingOperationChange(false);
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
      {isOwner && (
        <div className="panel" style={{ marginBottom: 18 }}>
          <div className="panel-heading">
            <div>
              <h4>Customer Billing Sales Summary</h4>
              <p>Owner-only customer billing performance overview.</p>
            </div>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 16 }}>
            {([
              ["TODAY", "Today"],
              ["LAST_7_DAYS", "Last 7 Days"],
              ["THIS_MONTH", "This Month"],
              ["CUSTOM", "Custom Date"],
            ] as const).map(([preset, label]) => (
              <button
                key={preset}
                type="button"
                className={summaryPreset === preset ? "primary-button" : "secondary-button"}
                onClick={() => changeSummaryPreset(preset)}
              >
                {label}
              </button>
            ))}
          </div>

          {summaryPreset === "CUSTOM" && (
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 14 }}>
              <div style={{ flex: 1, minWidth: 160 }}>
                <label style={labelStyle}>Start Date</label>
                <input
                  type="date"
                  value={summaryStartDate}
                  max={summaryEndDate}
                  style={inputStyle}
                  onChange={(event) => setSummaryStartDate(event.target.value)}
                />
              </div>
              <div style={{ flex: 1, minWidth: 160 }}>
                <label style={labelStyle}>End Date</label>
                <input
                  type="date"
                  value={summaryEndDate}
                  min={summaryStartDate}
                  max={getLocalDateString()}
                  style={inputStyle}
                  onChange={(event) => setSummaryEndDate(event.target.value)}
                />
              </div>
            </div>
          )}

          <p style={{ marginTop: 12, fontSize: 12, color: "#64748b" }}>
            Period: {summaryStartDate} to {summaryEndDate}
          </p>

          {summaryLoading ? (
            <p style={{ marginTop: 18, color: "#64748b", fontSize: 13 }}>
              Loading customer summary...
            </p>
          ) : summaryError ? (
            <p style={{ marginTop: 18, color: "#dc2626", fontSize: 13 }}>
              {summaryError}
            </p>
          ) : customerSummary ? (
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
                    label: "Customer Sales",
                    value: formatCurrency(customerSummary.totalSales),
                    color: "#2563eb",
                  },
                  {
                    label: "Collected Amount",
                    value: formatCurrency(customerSummary.collectedAmount),
                    color: "#059669",
                  },
                  {
                    label: "Outstanding Balance",
                    value: formatCurrency(customerSummary.outstandingBalance),
                    color: "#d97706",
                  },
                  {
                    label: "Total Customer Bills",
                    value: customerSummary.totalBills.toLocaleString("en-LK"),
                    color: "#475569",
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    style={{
                      border: "1px solid #e2e8f0",
                      borderRadius: 9,
                      padding: 16,
                      background: "#fff",
                    }}
                  >
                    <p style={{ fontSize: 12, color: "#64748b", marginBottom: 8 }}>
                      {item.label}
                    </p>
                    <p style={{ fontSize: 20, fontWeight: 700, color: item.color }}>
                      {item.value}
                    </p>
                  </div>
                ))}
              </div>

              <p style={{ marginTop: 14, fontSize: 11, lineHeight: 1.7, color: "#64748b" }}>
                Customer Sales, Outstanding Balance and Total Customer Bills are based on bill creation dates.
                Collected Amount is based on payment received dates, including payments for older bills.
              </p>
            </>
          ) : null}
        </div>
      )}
      <div className="panel" style={{ marginBottom: 18 }}>
        <div
          className="panel-heading"
          style={{ alignItems: "center", flexWrap: "wrap" }}
        >
          <div>
            <h4>Customer Billing</h4>
            <p>Create customer bills, receive payments and print receipts.</p>
          </div>

          <button
            type="button"
            className="primary-button"
            onClick={() => {
              setShowCreateForm(true);
              setError("");
              setMessage("");
            }}
          >
            <Plus size={15} />
            Create New Bill
          </button>
        </div>

        <div
          style={{
            display: "flex",
            gap: 10,
            marginTop: 18,
            flexWrap: "wrap",
          }}
        >
          <div className="search-box" style={{ flex: 1, minWidth: 200 }}>
            <Search size={16} />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search bill number, customer or phone..."
            />
          </div>

          <button
            type="button"
            className="primary-button"
            onClick={() => void loadData()}
            disabled={loading}
          >
            <RefreshCw size={14} />
            Refresh
          </button>
        </div>
      </div>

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

      {showCreateForm && (
        <div className="panel" style={{ marginBottom: 18 }}>
          <div
            className="panel-heading"
            style={{ alignItems: "center", marginBottom: 18 }}
          >
            <div>
              <h4>Create Customer Bill</h4>
              <p>Add products and enter customer payment details.</p>
            </div>

            <button
              type="button"
              onClick={resetCreateForm}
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

          <form onSubmit={handleCreateBill}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: 15,
              }}
            >
              <label>
                <span style={labelStyle}>Customer Name *</span>
                <input
                  style={inputStyle}
                  value={customerName}
                  onChange={(event) => setCustomerName(event.target.value)}
                  placeholder="Enter customer name"
                  maxLength={150}
                  required
                />
              </label>

              <label>
                <span style={labelStyle}>Customer Phone</span>
                <input
                  style={inputStyle}
                  value={customerPhone}
                  onChange={(event) => setCustomerPhone(event.target.value)}
                  placeholder="Enter phone number"
                  maxLength={30}
                />
              </label>
            </div>

            <div
              style={{
                marginTop: 22,
                paddingTop: 18,
                borderTop: "1px solid #e8edf3",
              }}
            >
              <h4 style={{ margin: "0 0 13px", fontSize: 14 }}>
                Add Products
              </h4>

              <div
  style={{
    display: "flex",
    flexDirection: "column",
    gap: 14,
  }}
>
  <label>
  <span style={labelStyle}>Scan Product Barcode</span>
  <input
    style={inputStyle}
    value={barcodeInput}
    onChange={(event) => setBarcodeInput(event.target.value)}
    onKeyDown={(event) => {
      if (event.key === "Enter") {
        event.preventDefault();
        handleBarcodeScan(barcodeInput);
      }
    }}
    placeholder="Scan barcode here and press Enter..."
    autoComplete="off"
  />
</label>
  <label>
    <span style={labelStyle}>Search Products</span>
    <input
      style={inputStyle}
      value={productSearch}
      onChange={(event) => setProductSearch(event.target.value)}
      placeholder="Search by name, code, brand or model..."
    />
  </label>

  <div
    style={{
      display: "flex",
      flexWrap: "wrap",
      gap: 8,
    }}
  >
    {productCategories.map((category) => (
      <button
        key={category}
        type="button"
        onClick={() => setSelectedCategory(category)}
        style={{
          padding: "7px 13px",
          borderRadius: 20,
          border: selectedCategory === category
            ? "1px solid #2563eb"
            : "1px solid #dbe2ea",
          background: selectedCategory === category
            ? "#eff6ff"
            : "#ffffff",
          color: selectedCategory === category
            ? "#2563eb"
            : "#475569",
          fontSize: 12,
          fontWeight: 600,
          cursor: "pointer",
        }}
      >
        {category}
      </button>
    ))}
  </div>

  <label style={{ maxWidth: 140 }}>
    <span style={labelStyle}>Quantity to Add</span>
    <input
      style={inputStyle}
      type="number"
      min="1"
      step="1"
      value={selectedQuantity}
      onChange={(event) => setSelectedQuantity(event.target.value)}
    />
  </label>

  {filteredProducts.length === 0 ? (
    <div
      style={{
        padding: 24,
        textAlign: "center",
        color: "#718096",
        background: "#f8fafc",
        borderRadius: 8,
        fontSize: 13,
      }}
    >
      No matching products found.
    </div>
  ) : (
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "repeat(auto-fill, minmax(155px, 1fr))",
        gap: 12,
      }}
    >
      {filteredProducts.map((product) => (
        <div
          key={product.id}
          style={{
            border: "1px solid #e2e8f0",
            borderRadius: 10,
            overflow: "hidden",
            background: "#ffffff",
          }}
        >
          {productPhotos[product.id] ? (
            <img
              src={productPhotos[product.id]}
              alt={product.name}
              style={{
                width: "100%",
                height: 115,
                objectFit: "contain",
                background: "#f8fafc",
                padding: 8,
              }}
            />
          ) : (
            <div
              style={{
                height: 115,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "#f8fafc",
                color: "#94a3b8",
                fontSize: 12,
              }}
            >
              No Photo
            </div>
          )}

          <div style={{ padding: 10 }}>
            <strong style={{ fontSize: 12, display: "block" }}>
              {product.name}
            </strong>

            <div style={{ fontSize: 10, color: "#64748b", marginTop: 4 }}>
              {product.productCode}
            </div>

            {(product.brand || product.model) && (
              <div style={{ fontSize: 10, color: "#64748b", marginTop: 3 }}>
                {[product.brand, product.model].filter(Boolean).join(" ")}
              </div>
            )}

            <div
              style={{
                fontSize: 12,
                fontWeight: 700,
                marginTop: 7,
                color: "#0f172a",
              }}
            >
              Rs. {product.sellingPrice.toLocaleString()}
            </div>

            <div
              style={{
                fontSize: 10,
                color: "#64748b",
                marginTop: 3,
              }}
            >
              Stock: {product.stockQuantity}
            </div>

            <button
              type="button"
              className="primary-button"
              onClick={() => addProductToCart(product.id)}
              style={{
                width: "100%",
                marginTop: 10,
                justifyContent: "center",
                padding: "8px 5px",
                fontSize: 11,
              }}
            >
              <Plus size={13} />
              Add to Bill
            </button>
          </div>
        </div>
      ))}
    </div>
  )}
</div>
            </div>

            <div style={{ marginTop: 18 }}>
              {cartDetails.length === 0 ? (
                <div
                  style={{
                    padding: 25,
                    textAlign: "center",
                    color: "#718096",
                    background: "#f8fafc",
                    borderRadius: 8,
                    fontSize: 13,
                  }}
                >
                  No products added to this bill yet.
                </div>
              ) : (
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Product</th>
                        <th>Unit Price</th>
                        <th style={{ width: 110 }}>Quantity</th>
                        <th>Total</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cartDetails.map((item) => (
                        <tr key={item.productId}>
                          <td>
                            <strong>{item.product.name}</strong>
                            <div style={{ color: "#8792a2", fontSize: 11 }}>
                              {item.product.productCode}
                            </div>
                          </td>
                          <td>{formatCurrency(item.product.sellingPrice)}</td>
                          <td>
                            <input
                              style={{ ...inputStyle, minHeight: 34 }}
                              type="number"
                              min="1"
                              max={item.product.stockQuantity}
                              value={item.quantity}
                              onChange={(event) =>
                                updateCartQuantity(
                                  item.productId,
                                  event.target.value
                                )
                              }
                            />
                          </td>
                          <td style={{ fontWeight: 650 }}>
                            {formatCurrency(item.lineTotal)}
                          </td>
                          <td>
                            <button
                              type="button"
 onClick={() => {
  const updatedCart = cartRef.current.filter(
    (cartItem) => cartItem.productId !== item.productId
  );

  cartRef.current = updatedCart;
  setCart(updatedCart);
}}
                              title="Remove item"
                              style={{
                                border: "1px solid #dce2ea",
                                background: "#fff",
                                borderRadius: 7,
                                padding: 7,
                                color: "#b42318",
                              }}
                            >
                              <X size={14} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: 15,
                marginTop: 22,
                paddingTop: 18,
                borderTop: "1px solid #e8edf3",
              }}
            >
              {isOwner && (
                <label>
                  <span style={labelStyle}>Discount Amount (LKR)</span>
                  <input
                    style={inputStyle}
                    type="number"
                    min="0"
                    max={Math.max(0, subtotal - 0.01)}
                    step="0.01"
                    value={discountAmount}
                    onChange={(event) =>
                      setDiscountAmount(event.target.value)
                    }
                  />
                </label>
              )}

              {!isOwner && (
                <label>
                  <span style={labelStyle}>Employee Discount (LKR)</span>
                  <select
                    style={inputStyle}
                    value={employeeDiscountAmount}
                    onChange={(event) =>
                      setEmployeeDiscountAmount(event.target.value)
                    }
                  >
                    <option value="0">No Discount (LKR 0)</option>
                    <option value="200">LKR 200</option>
                    <option value="300">LKR 300</option>
                    <option value="400">LKR 400</option>
                    <option value="500">LKR 500</option>
                  </select>
                </label>
              )}

              <label>
                <span style={labelStyle}>Initial Payment (LKR)</span>
                <input
                  style={inputStyle}
                  type="number"
                  min="0"
                  max={paymentMethod === "CASH" ? undefined : Math.max(0, totalAmount)}
                  step="0.01"
                  value={initialPayment}
                  onChange={(event) => setInitialPayment(event.target.value)}
                />
              </label>

              <label>
                <span style={labelStyle}>Payment Method</span>
                <select
                  style={inputStyle}
                  value={paymentMethod}
                  onChange={(event) =>
                    setPaymentMethod(
                      event.target.value as CustomerPaymentMethod
                    )
                  }
                  disabled={initialPaid <= 0}
                >
                  {Object.entries(paymentLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div
              style={{
                marginTop: 20,
                marginLeft: "auto",
                maxWidth: 340,
                padding: 15,
                borderRadius: 8,
                background: "#f8fafc",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: 9,
                  fontSize: 13,
                }}
              >
                <span>Subtotal</span>
                <strong>{formatCurrency(subtotal)}</strong>
              </div>

              {discount > 0 && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginBottom: 9,
                    fontSize: 13,
                  }}
                >
                  <span>Discount</span>
                  <strong>{formatCurrency(discount)}</strong>
                </div>
              )}

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: 9,
                  fontSize: 15,
                  fontWeight: 750,
                }}
              >
                <span>Total</span>
                <strong>{formatCurrency(totalAmount)}</strong>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: 9,
                  fontSize: 13,
                }}
              >
                <span>Initial Payment</span>
                <strong>{formatCurrency(initialPaid)}</strong>
              </div>

              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  borderTop: "1px solid #dce2ea",
                  paddingTop: 10,
                  fontSize: 14,
                  fontWeight: 750,
                }}
              >
                <span>Balance Due</span>
                <strong>{formatCurrency(totalAmount - initialPaid)}</strong>
              </div>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: 9,
                marginTop: 20,
                flexWrap: "wrap",
              }}
            >
              <button
                type="button"
                onClick={resetCreateForm}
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
                disabled={saving || cart.length === 0}
              >
                {saving ? "Creating..." : "Create Bill & Print"}
              </button>
            </div>
          </form>
        </div>
      )}

      {paymentBill && (
        <div className="panel" style={{ marginBottom: 18 }}>
          <div
            className="panel-heading"
            style={{ alignItems: "center", marginBottom: 18 }}
          >
            <div>
              <h4>Receive Customer Payment</h4>
              <p>
                {paymentBill.billNumber} - {paymentBill.customerName}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setPaymentBill(null)}
              aria-label="Close payment form"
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

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
              gap: 12,
              marginBottom: 18,
            }}
          >
            <div>
              <span style={labelStyle}>Bill Total</span>
              <strong>{formatCurrency(paymentBill.totalAmount)}</strong>
            </div>
            <div>
              <span style={labelStyle}>Already Paid</span>
              <strong>{formatCurrency(paymentBill.paidAmount)}</strong>
            </div>
            <div>
              <span style={labelStyle}>Remaining Balance</span>
              <strong style={{ color: "#b54708" }}>
                {formatCurrency(paymentBill.balanceDue)}
              </strong>
            </div>
          </div>

          <form onSubmit={handleAddPayment}>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: 15,
              }}
            >
              <label>
                <span style={labelStyle}>Payment Amount (LKR)</span>
                <input
                  style={inputStyle}
                  type="number"
                  min="0.01"
                  max={additionalPaymentMethod === "CASH" ? undefined : paymentBill.balanceDue}
                  step="0.01"
                  value={paymentAmount}
                  onChange={(event) => setPaymentAmount(event.target.value)}
                  required
                />
              </label>

              <label>
                <span style={labelStyle}>Payment Method</span>
                <select
                  style={inputStyle}
                  value={additionalPaymentMethod}
                  onChange={(event) =>
                    setAdditionalPaymentMethod(
                      event.target.value as CustomerPaymentMethod
                    )
                  }
                >
                  {Object.entries(paymentLabels).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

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
                onClick={() => setPaymentBill(null)}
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
                <CreditCard size={14} />
                {saving ? "Recording..." : "Record Payment"}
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
            <h4>Customer Bills</h4>
            <p>{filteredBills.length} bills found</p>
          </div>

          <div style={{ color: "#718096", fontSize: 12 }}>
            <History size={15} style={{ verticalAlign: "middle" }} />{" "}
            {bills.length} Total
          </div>
        </div>

        {loading ? (
          <p style={{ padding: 25, textAlign: "center", color: "#718096" }}>
            Loading customer bills...
          </p>
        ) : filteredBills.length === 0 ? (
          <div style={{ padding: 35, textAlign: "center", color: "#718096" }}>
            <ShoppingCart size={30} style={{ margin: "0 auto 10px" }} />
            <p style={{ margin: 0, fontSize: 13 }}>
              {search
                ? "No matching customer bills found."
                : "No customer bills have been created yet."}
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
               <tr>
  <th>Bill Number</th>
  <th>Customer</th>
  <th>Date</th>
  <th>Time</th>
  <th>Discount</th>
  <th>Total</th>
  <th>Paid</th>
  <th>Amount Received</th>
  <th>Change Given</th>
  <th>Balance</th>
  <th>Status</th>
  <th>Actions</th>
</tr>
              </thead>

              <tbody>
                {filteredBills.map((bill) => (
                  <tr key={bill.id}>
                    <td style={{ fontWeight: 650, whiteSpace: "nowrap" }}>
                      {bill.billNumber}
                    </td>

                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {bill.customerName}
                      </div>
                      {bill.customerPhone && (
                        <div style={{ color: "#8792a2", fontSize: 11 }}>
                          {bill.customerPhone}
                        </div>
                      )}
                    </td>

                    <td style={{ whiteSpace: "nowrap", fontSize: 12 }}>
                      {formatDateOnly(bill.createdAt)}
                    </td>
                    <td style={{ whiteSpace: "nowrap", fontSize: 12 }}>
                      {formatTime(bill.createdAt)}
                    </td>

                    <td style={{ whiteSpace: "nowrap" }}>
    {formatCurrency(bill.discountAmount)}
  </td>

                    <td style={{ whiteSpace: "nowrap" }}>
                      {formatCurrency(bill.totalAmount)}
                    </td>

                    <td style={{ whiteSpace: "nowrap" }}>
                      {formatCurrency(bill.paidAmount)}
                    </td>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {formatCurrency(bill.payments.reduce((total, payment) => total + payment.receivedAmount, 0))}
                    </td>

                    <td style={{ whiteSpace: "nowrap" }}>
                      {formatCurrency(bill.payments.reduce((total, payment) => total + payment.changeAmount, 0))}
                    </td>

                    <td
                      style={{
                        whiteSpace: "nowrap",
                        fontWeight: 650,
                        color: bill.balanceDue > 0 ? "#b54708" : "#167044",
                      }}
                    >
                      {formatCurrency(bill.balanceDue)}
                    </td>

                    <td>
                      <span
                        style={{
                          display: "inline-block",
                          padding: "5px 8px",
                          borderRadius: 6,
                          background:
                            bill.paymentStatus === "PAID"
                              ? "#ecfdf3"
                              : bill.paymentStatus === "PARTIALLY_PAID"
                                ? "#fff7e6"
                                : "#fff1f1",
                          color:
                            bill.paymentStatus === "PAID"
                              ? "#167044"
                              : bill.paymentStatus === "PARTIALLY_PAID"
                                ? "#b54708"
                                : "#b42318",
                          fontSize: 11,
                          fontWeight: 650,
                          whiteSpace: "nowrap",
                        }}
                      >
                        {paymentStatusLabels[bill.paymentStatus]}
                      </span>
                    </td>

                    <td>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 7,
                        }}
                      >
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => setSelectedHistoryBill(bill)}
                            title="View payment history"
                            aria-label={`View payments for ${bill.billNumber}`}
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
                            <History size={14} />
                          </button>
                        )}

                        {bill.balanceDue > 0 && (
                          <button
                            type="button"
                            onClick={() => openPaymentForm(bill)}
                            title="Receive payment"
                            aria-label={`Receive payment for ${bill.billNumber}`}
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
                            <CreditCard size={14} />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => printCustomerBill(bill)}
                          title="Print customer bill"
                          aria-label={`Print ${bill.billNumber}`}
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
                          <Printer size={14} />
                        </button>

                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => void handleCancelBill(bill)}
                            disabled={deletingBillId === bill.id}
                            title="Cancel customer bill"
                            aria-label={`Cancel ${bill.billNumber}`}
                            style={{
                              display: "inline-flex",
                              alignItems: "center",
                              justifyContent: "center",
                              width: 32,
                              height: 32,
                              border: "1px solid #f3c7c7",
                              borderRadius: 7,
                              background: "#fff",
                              color: "#b42318",
                              cursor:
                                deletingBillId === bill.id
                                  ? "not-allowed"
                                  : "pointer",
                              opacity:
                                deletingBillId === bill.id ? 0.5 : 1,
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
          {isOwner && selectedHistoryBill && (
        <div className="panel" style={{ marginTop: 18 }}>
          <div
            className="panel-heading"
            style={{ alignItems: "center", marginBottom: 15 }}
          >
            <div>
              <h4>Payment History - {selectedHistoryBill.billNumber}</h4>
              <p>{selectedHistoryBill.customerName}</p>
            </div>

            <button
              type="button"
              onClick={() => setSelectedHistoryBill(null)}
              aria-label="Close payment history"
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

          <div
            style={{
              display: "flex",
              gap: 18,
              flexWrap: "wrap",
              marginBottom: 16,
              fontSize: 12,
            }}
          >
            <div>
              <div style={{ color: "#8792a2" }}>Total Charge</div>
              <strong>
                {formatCurrency(selectedHistoryBill.totalAmount)}
              </strong>
            </div>

            <div>
              <div style={{ color: "#8792a2" }}>Paid</div>
              <strong style={{ color: "#167044" }}>
                {formatCurrency(selectedHistoryBill.paidAmount)}
              </strong>
            </div>

            <div>
              <div style={{ color: "#8792a2" }}>Balance Due</div>
              <strong style={{ color: "#b54708" }}>
                {formatCurrency(selectedHistoryBill.balanceDue)}
              </strong>
            </div>

            {isOwner && (
              <>
                <div>
                  <div style={{ color: "#8792a2" }}>Owner Payments</div>
                  <strong>
                    {formatCurrency(
                      selectedHistoryBill.payments
                        .filter(
                          (payment) => payment.receivedByRole === "OWNER"
                        )
                        .reduce((total, payment) => total + payment.amount, 0)
                    )}
                  </strong>
                </div>

                <div>
                  <div style={{ color: "#8792a2" }}>Employee Payments</div>
                  <strong>
                    {formatCurrency(
                      selectedHistoryBill.payments
                        .filter(
                          (payment) => payment.receivedByRole === "EMPLOYEE"
                        )
                        .reduce((total, payment) => total + payment.amount, 0)
                    )}
                  </strong>
                </div>
              </>
            )}
          </div>

          {selectedHistoryBill.payments.length === 0 ? (
            <p style={{ color: "#718096", fontSize: 13 }}>
              No payments recorded for this bill.
            </p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Payment Method</th>
                    <th>Received By</th>
                    <th>Applied</th>
                    <th>Received</th>
                    <th>Change</th>
                  </tr>
                </thead>

                <tbody>
                  {selectedHistoryBill.payments.map((payment) => (
                    <tr key={payment.id}>
                      <td>{formatDate(payment.createdAt)}</td>
                      <td>{paymentLabels[payment.paymentMethod]}</td>
                      <td>
                        <div>
                          {payment.receivedByUsername ||
                            payment.receivedByUserId}
                        </div>
                        {payment.receivedByRole && (
                          <small style={{ color: "#8792a2" }}>
                            {payment.receivedByRole === "OWNER"
                              ? "Owner"
                              : "Employee"}
                          </small>
                        )}
                      </td>
                      <td style={{ fontWeight: 650, whiteSpace: "nowrap" }}>
                        {formatCurrency(payment.amount)}
                      </td>
                      <td>{formatCurrency(payment.receivedAmount)}</td>
                      <td>{formatCurrency(payment.changeAmount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

    </div>
  );
}
