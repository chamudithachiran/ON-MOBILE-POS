"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import {
  Receipt,
  Search,
  RefreshCw,
  Plus,
  X,
  CreditCard,
  Printer,
  History,
  Wrench,
  Trash2,
} from "lucide-react";

type RepairRecord = {
  id: string;
  customerName: string;
  customerPhone: string;
  device: string;
  issue: string;
  status:
    | "RECEIVED"
    | "REPAIRING"
    | "WAITING FOR PARTS"
    | "COMPLETED";
  createdAt: string;
  updatedAt: string;
};
type RepairCartItem = {
  productId: string;
  quantity: number;
};
type ReplacementPartCartItem = {
  productName: string;
  unitPrice: number;
};

const statusLabels: Record<RepairRecord["status"], string> = {
  RECEIVED: "Received",
  REPAIRING: "Repairing",
  "WAITING FOR PARTS": "Waiting for Parts",
  COMPLETED: "Completed",
};

const paymentLabels: Record<PaymentMethod, string> = {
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

const emptyBillForm = {
  repairId: "",
  customerName: "",
  customerPhone: "",
  device: "",
  issue: "",
  repairCharge: "0",
  totalAmount: "",
  discountAmount: "0",
  initialPayment: "0",
  paymentMethod: "CASH" as PaymentMethod,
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

function printRepairBill(bill: RepairBillRecord, isOwner: boolean) {
  const printWindow = window.open("", "_blank", "width=420,height=800");

  if (!printWindow) {
    alert("Please allow pop-ups to print the repair bill.");
    return;
  }


  const logoUrl = new URL("/on-mobile-logo.webp", window.location.href).href;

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

          .phone {
            font-size: 13px;
            font-weight: bold;
            margin-top: 3px;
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

          .terms {
            margin-top: 14px;
            padding-top: 8px;
            border-top: 1px dashed #888;
            font-size: 10px;
            line-height: 1.4;
          }

          .terms ol {
            margin: 5px 0 0;
            padding-left: 18px;
          }

          .terms li {
            margin-bottom: 3px;
          }

          .footer {
            margin-top: 16px;
            padding-top: 9px;
            border-top: 1px dashed #888;
            text-align: center;
            font-size: 11px;
          }

          @media print {
            body { width: 72mm; padding: 0; }
          }
        </style>
      </head>
      <body>
        <div class="header">
          <img class="shop-logo" src="${escapeHtml(logoUrl)}" alt="ON MOBILE" />

          <h1>REPAIR BILL</h1>

          <div class="bill-info">
            <div><span>Bill No:</span><strong>${escapeHtml(bill.billNumber)}</strong></div>
            <div><span>Bill Date:</span><span>${escapeHtml(formatDate(bill.createdAt))}</span></div>
          </div>
        </div>

        <div class="details">
          <strong>Repair Details</strong><br />
          Customer: ${escapeHtml(bill.customerName)}<br />
          Issue: ${escapeHtml(bill.issue)}<br />
        </div>



        <div class="summary">


          <div>
            <span>Gross Total</span>
            <strong>${escapeHtml(formatCurrency(bill.grossTotal))}</strong>
          </div>

          <div>
            <span>Final Total</span>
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


        <div class="terms">
          <strong>WARRANTY &amp; TERMS</strong>
          <ol>
            <li>Replaced parts carry a 30-day warranty, unless otherwise stated.</li>
            <li>Warranty covers manufacturing defects only.</li>
            <li>Physical damage, liquid damage and misuse are not covered.</li>
            <li>Unauthorized repairs or tampering will void the warranty.</li>
            <li>Please keep this bill for warranty claims.</li>
            <li>Customer is responsible for backing up personal data before repair.</li>
          </ol>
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

  void (async () => {
    try {
      const logo = printWindow.document.querySelector<HTMLImageElement>(".shop-logo");

      if (!logo) {
        throw new Error("Bill logo not found.");
      }

      await logo.decode();

      if (!logo.complete || logo.naturalWidth === 0) {
        throw new Error("Bill logo failed to load.");
      }

      if (printWindow.closed) return;

      printWindow.focus();
      printWindow.print();
    } catch {
      if (!printWindow.closed) {
        printWindow.close();
      }

      alert("Unable to load the bill logo. Please try printing again.");
    }
  })();
}
export default function RepairBillingManagement({
  isOwner,
  onBillingWorkChange,
  onBillingOperationChange,
}: {
  isOwner: boolean;
  onBillingWorkChange: (active: boolean) => void;
  onBillingOperationChange: (active: boolean) => void;
}) {
  const [repairs, setRepairs] = useState<RepairRecord[]>([]);
  const [bills, setBills] = useState<RepairBillRecord[]>([]);
const [products, setProducts] = useState<ProductRecord[]>([]);
const [repairProducts, setRepairProducts] = useState<RepairProductBillingRecord[]>([]);
const [repairProductCategories, setRepairProductCategories] = useState<RepairProductCategoryRecord[]>([]);
const [repairProductCategoryFilter, setRepairProductCategoryFilter] = useState("");
const [repairProductSearch, setRepairProductSearch] = useState("");
const [repairProductsCart, setRepairProductsCart] = useState<{ productId: string; quantity: number }[]>([]);
const [selectedRepairProductId, setSelectedRepairProductId] = useState("");
const [barcodeInput, setBarcodeInput] = useState("");
const [selectedProductId, setSelectedProductId] = useState("");
const [repairCart, setRepairCart] = useState<RepairCartItem[]>([]);
const [partsCart, setPartsCart] = useState<ReplacementPartCartItem[]>([]);
const [externalPartName, setExternalPartName] = useState("");
const [externalPartSellingPrice, setExternalPartSellingPrice] = useState("");const repairCartRef = useRef<RepairCartItem[]>([]);

  const [form, setForm] = useState(emptyBillForm);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentMethod>("CASH");

  const [selectedBill, setSelectedBill] =
    useState<RepairBillRecord | null>(null);

  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [deletingBillId, setDeletingBillId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showPaymentForm, setShowPaymentForm] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [summaryPreset, setSummaryPreset] = useState<
    "TODAY" | "LAST_7_DAYS" | "THIS_MONTH" | "CUSTOM"
  >("TODAY");
  const [summaryStartDate, setSummaryStartDate] = useState(getLocalDateString());
  const [summaryEndDate, setSummaryEndDate] = useState(getLocalDateString());
  const [repairSummary, setRepairSummary] =
    useState<RepairBillSummary | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState("");

  const hasUnsavedBillingWork =
    showCreateForm ||
    showPaymentForm ||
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

      if (!api?.repairBills) {
        throw new Error("Desktop application is not available.");
      }

      const [repairRecords, billResult, productRecords, repairProductRecords, repairCategoryRecords] = await Promise.all([
        api.repairBills.availableRepairs(),
        api.repairBills.list(),
        api.products.list(),
        api.repairProducts.billingList(),
        api.repairProductCategories.list(),
      ]);

      if (!billResult.success) {
        throw new Error(
          billResult.message || "Could not load repair bills."
        );
      }

      setRepairs(repairRecords);
      setBills(billResult.bills);
      setProducts(productRecords);
      setRepairProducts(repairProductRecords);
      setRepairProductCategories(repairCategoryRecords);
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

const filteredRepairProducts = useMemo(() => {
  const query = repairProductSearch.trim().toLowerCase();

  return repairProducts.filter((product) => {
    const matchesCategory =
      !repairProductCategoryFilter ||
      product.categoryId === repairProductCategoryFilter;

    const matchesSearch =
      !query ||
      product.partName.toLowerCase().includes(query) ||
      product.brandModel.toLowerCase().includes(query) ||
      product.productCode.toLowerCase().includes(query);

    return matchesCategory && matchesSearch;
  });
}, [repairProducts, repairProductCategoryFilter, repairProductSearch]);

useEffect(() => {
  if (
    selectedRepairProductId &&
    !filteredRepairProducts.some(
      (product) => product.id === selectedRepairProductId
    )
  ) {
    setSelectedRepairProductId("");
  }
}, [filteredRepairProducts, selectedRepairProductId]);

  async function loadRepairSummary(startDate: string, endDate: string) {
    if (!isOwner) return;

    try {
      setSummaryLoading(true);
      setSummaryError("");

      const api = window.desktop;

      if (!api?.repairBills?.summary) {
        throw new Error("Repair Billing summary is not available.");
      }

      const result = await api.repairBills.summary(startDate, endDate);

      if (!result.success || !result.summary) {
        throw new Error(result.message || "Could not load repair summary.");
      }

      setRepairSummary(result.summary);
    } catch (err) {
      setSummaryError(
        err instanceof Error ? err.message : "Could not load repair summary."
      );
      setRepairSummary(null);
    } finally {
      setSummaryLoading(false);
    }
  }

  useEffect(() => {
    if (!isOwner) return;

    void loadRepairSummary(summaryStartDate, summaryEndDate);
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
  const billedRepairIds = useMemo(
    () => new Set(bills.map((bill) => bill.repairId)),
    [bills]
  );

  const availableRepairs = useMemo(
    () => repairs.filter((repair) => !billedRepairIds.has(repair.id)),
    [repairs, billedRepairIds]
  );

  const selectedRepair = useMemo(
    () => repairs.find((repair) => repair.id === form.repairId),
    [repairs, form.repairId]
  );
  const repairProductSubtotal = useMemo(
    () =>
      repairCart.reduce((total, item) => {
        const product = products.find(
          (p) => p.id === item.productId
        );

        return total + (product ? product.sellingPrice * item.quantity : 0);
      }, 0),
    [repairCart, products]
  );
  const repairProductsSubtotal = useMemo(
    () =>
      repairProductsCart.reduce((total, item) => {
        const product = repairProducts.find((p) => p.id === item.productId);
        return total + (product ? product.sellingPrice * item.quantity : 0);
      }, 0),
    [repairProductsCart, repairProducts]
  );
    const replacementPartsSubtotal = useMemo(
    () =>
      partsCart.reduce((total, part) => total + part.unitPrice, 0),
    [partsCart]
  );
  const filteredBills = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return bills;

    return bills.filter((bill) =>
      [
        bill.billNumber,
        bill.repairId,
        bill.customerName,
        bill.customerPhone,
        bill.device,
        bill.issue,
        paymentStatusLabels[bill.paymentStatus],
      ].some((value) => (value ?? "").toLowerCase().includes(query))
    );
  }, [bills, search]);

  function closeCreateForm() {
    setShowCreateForm(false);
    repairCartRef.current = [];
setRepairCart([]);
setPartsCart([]);
setRepairProductsCart([]);
setExternalPartName("");
setExternalPartSellingPrice("");
setBarcodeInput("");
setSelectedProductId("");
    setForm(emptyBillForm);
  }

  function openCreateForm() {
    setForm(emptyBillForm);
    repairCartRef.current = [];
setRepairCart([]);
setPartsCart([]);
setRepairProductsCart([]);
setExternalPartName("");
setExternalPartSellingPrice("");
setBarcodeInput("");
setSelectedProductId("");
    setError("");
    setMessage("");
    setShowCreateForm(true);
    setShowPaymentForm(false);
  }
  function addProductToRepairCart(
    productId: string,
    quantity: number = 1
  ) {
    setError("");
    setMessage("");

    const product = products.find(
      (item) => item.id === productId
    );

    if (!product) {
      setError("Please select a valid product.");
      return;
    }

    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      setError("Please enter a valid product quantity.");
      return;
    }

  const existingQuantity =
  repairCartRef.current.find(
    (item) => item.productId === product.id
  )?.quantity || 0;

    if (existingQuantity + quantity > product.stockQuantity) {
      setError(
        `Only ${product.stockQuantity} units are available for ${product.name}.`
      );
      return;
    }

    const existing = repairCartRef.current.find(
  (item) => item.productId === product.id
);

const updatedCart = existing
  ? repairCartRef.current.map((item) =>
      item.productId === product.id
        ? { ...item, quantity: item.quantity + quantity }
        : item
    )
  : [...repairCartRef.current, { productId: product.id, quantity }];

repairCartRef.current = updatedCart;
setRepairCart(updatedCart);
  }
  function handleRepairBarcodeScan(value: string) {
  const barcode = value.trim();

  if (!barcode) return;

  const product = products.find(
    (item) => item.barcode === barcode
  );

  if (!product) {
    setError(`Barcode not found: ${barcode}`);
    setBarcodeInput("");
    return;
  }

  addProductToRepairCart(product.id, 1);
  setBarcodeInput("");
  setSelectedProductId("");
}

  function addRepairProductToCart(productId: string) {
    setError("");
    setMessage("");

    const product = repairProducts.find((item) => item.id === productId);

    if (!product) {
      setError("Repair Product not found.");
      return;
    }

    const currentItem = repairProductsCart.find(
      (item) => item.productId === productId
    );
    const currentQuantity = currentItem?.quantity ?? 0;

    if (product.stockQuantity <= currentQuantity) {
      setError(`Insufficient stock for ${product.partName}. Available: ${product.stockQuantity}`);
      return;
    }

    setRepairProductsCart((current) => {
      const existing = current.find((item) => item.productId === productId);

      return existing
        ? current.map((item) =>
            item.productId === productId
              ? { ...item, quantity: item.quantity + 1 }
              : item
          )
        : [...current, { productId, quantity: 1 }];
    });
  }
  function addReplacementPartToCart() {
    setError("");
    setMessage("");

    const productName = externalPartName.trim();
    const unitPrice = Number(externalPartSellingPrice);

    if (!productName || productName.length > 150) {
      setError("Please enter a valid replacement item name.");
      return;
    }

    if (
      !Number.isFinite(unitPrice) ||
      unitPrice < 0 ||
      unitPrice > 1000000000
    ) {
      setError("Please enter a valid replacement item price.");
      return;
    }

    setPartsCart((current) => [
      ...current,
      { productName, unitPrice },
    ]);

    setExternalPartName("");
    setExternalPartSellingPrice("");
  }
  async function handleCreateBill(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const repairCharge = Number(form.repairCharge);
    const discountAmount = Number(form.discountAmount);
    const grossTotal =
  repairCharge +
  repairProductSubtotal +
  repairProductsSubtotal +
  replacementPartsSubtotal;
    const discountedTotal = grossTotal - discountAmount;
    const initialPayment = Number(form.initialPayment);
    if (form.repairId && !selectedRepair) {
      setError("Selected repair record was not found.");
      return;
    }

    if (
      !selectedRepair &&
      [form.customerName, form.issue]
        .some((value) => !value.trim())
    ) {
      setError("Please enter customer name and issue.");
      return;
    }
    if (
      !Number.isFinite(repairCharge) ||
      repairCharge < 0 ||
      repairCharge > 1000000000 ||
      !Number.isFinite(grossTotal) ||
      grossTotal <= 0 ||
      !Number.isFinite(initialPayment) ||
      initialPayment < 0 ||
      !Number.isFinite(discountAmount) ||
      discountAmount < 0 ||
      (!isOwner && ![0, 200, 300, 400, 500].includes(discountAmount)) ||
      discountAmount >= grossTotal
    ) {
      setError("Please enter valid bill and advance amounts.");
      return;
    }

    if (form.paymentMethod !== "CASH" && initialPayment > discountedTotal) {
      setError("Advance payment cannot exceed the total charge.");
      return;
    }

    const api = window.desktop?.repairBills;

    if (!api) {
      setError("Desktop application is not available.");
      return;
    }

    try {
      onBillingOperationChange(true);
      setSaving(true);
      setError("");
      setMessage("");

           const result = await api.create({
        repairId: form.repairId || null,
        repairCharge,
        customerName: selectedRepair?.customerName ?? form.customerName.trim(),
        customerPhone: selectedRepair?.customerPhone ?? "",
        device: selectedRepair?.device ?? "",
        issue: selectedRepair?.issue ?? form.issue.trim(),
        items: repairCart.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
        })),
        parts: [
          ...partsCart,
          ...repairProductsCart.map((item) => {
            const product = repairProducts.find((p) => p.id === item.productId);
            return {
              productName: product?.partName ?? "",
              unitPrice: product?.sellingPrice ?? 0,
              repairProductId: item.productId,
              quantity: item.quantity,
            };
          }),
        ],
        discountAmount,
        initialPayment,
        paymentMethod: form.paymentMethod,
      });

      if (!result.success) {
        setError(result.message || "Could not create repair bill.");
        return;
      }

      closeCreateForm();
      setMessage("Repair bill created successfully.");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create repair bill."
      );
    } finally {
      setSaving(false);
      onBillingOperationChange(false);
    }
  }


  function openPaymentForm(bill: RepairBillRecord) {
    setSelectedBill(bill);
    setPaymentAmount("");
    setPaymentMethod("CASH");
    setError("");
    setMessage("");
    setShowPaymentForm(true);
    setShowCreateForm(false);
  }

  function closePaymentForm() {
    setShowPaymentForm(false);
    setSelectedBill(null);
    setPaymentAmount("");
  }

  async function handleAddPayment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!selectedBill) return;

    const amount = Number(paymentAmount);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Please enter a valid payment amount.");
      return;
    }

    if (paymentMethod !== "CASH" && amount > selectedBill.balanceDue) {
      setError("Payment cannot exceed the remaining balance.");
      return;
    }

    const api = window.desktop?.repairBills;

    if (!api) {
      setError("Desktop application is not available.");
      return;
    }

    try {
      onBillingOperationChange(true);
      setSaving(true);
      setError("");
      setMessage("");

      const result = await api.addPayment(
        selectedBill.id,
        amount,
        paymentMethod
      );

      if (!result.success) {
        setError(result.message || "Could not record payment.");
        return;
      }

      closePaymentForm();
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

      async function handleCancelBill(bill: RepairBillRecord) {
    // Frontend protection: only Owner can cancel.
    if (!isOwner || deletingBillId) return;

    const confirmed = window.confirm(
      `Cancel repair bill ${bill.billNumber}?\n\n` +
        `This bill will be marked as cancelled and hidden from normal billing lists.\n` +
        `Payment history and repair records will be preserved. This bill number will not be reused.\n\n` +
        `This action cannot be undone.`
    );

    if (!confirmed) return;

    const api = window.desktop?.repairBills;

    if (!api) {
      setError("Desktop application is not available.");
      return;
    }

    try {
      onBillingOperationChange(true);
      setDeletingBillId(bill.id);
      setError("");
      setMessage("");

      const result = await api.delete(bill.id);

      if (!result.success) {
        setError(result.message || "Could not cancel repair bill.");
        return;
      }

      // Close payment history if the deleted bill is currently selected.
      if (selectedBill?.id === bill.id) {
        setSelectedBill(null);
      }

      setMessage("Repair bill cancelled successfully. Payment history was preserved.");

      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not cancel repair bill."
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
              <h4>Repair Billing Sales Summary</h4>
              <p>Owner-only repair billing performance overview.</p>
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
              Loading repair summary...
            </p>
          ) : summaryError ? (
            <p style={{ marginTop: 18, color: "#dc2626", fontSize: 13 }}>
              {summaryError}
            </p>
          ) : repairSummary ? (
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
                    label: "Repair Sales",
                    value: formatCurrency(repairSummary.totalSales),
                    color: "#2563eb",
                  },
                  {
                    label: "Collected Amount",
                    value: formatCurrency(repairSummary.collectedAmount),
                    color: "#059669",
                  },
                  {
                    label: "Outstanding Balance",
                    value: formatCurrency(repairSummary.outstandingBalance),
                    color: "#d97706",
                  },
                  {
                    label: "Total Repair Bills",
                    value: repairSummary.totalBills.toLocaleString("en-LK"),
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
                Repair Sales, Outstanding Balance and Total Repair Bills are based on bill creation dates.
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
            <h4>Repair Billing</h4>
            <p>Create repair bills, record payments and track balances.</p>
          </div>

          <button
            type="button"
            className="primary-button"
            onClick={openCreateForm}

          >
            <Plus size={15} />
            Create Repair Bill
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
              placeholder="Search bill, customer, phone or device..."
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
              <h4>Create Repair Bill</h4>
              <p>Enter customer details or link an existing repair.</p>
            </div>

            <button
              type="button"
              onClick={closeCreateForm}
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
              <label style={{ gridColumn: "1 / -1" }}>
                <span style={labelStyle}>Link Existing Repair (Optional)</span>
                <select
                  style={inputStyle}
                  value={form.repairId}
                  onChange={(event) =>
                    setForm({ ...form, repairId: event.target.value })
                  }
                >
                  <option value="">New Repair Bill - No linked repair</option>
                  {availableRepairs.map((repair) => (
                    <option key={repair.id} value={repair.id}>
                      {repair.id} - {repair.customerName} - {repair.device}
                    </option>
                  ))}
                </select>
              </label>

              {!form.repairId && (
                <>
                  <label>
                    <span style={labelStyle}>Customer Name *</span>
                    <input
                      style={inputStyle}
                      value={form.customerName}
                      onChange={(event) =>
                        setForm({ ...form, customerName: event.target.value })
                      }
                      required
                    />
                  </label>





                  <label>
                    <span style={labelStyle}>Issue *</span>
                    <input
                      style={inputStyle}
                      value={form.issue}
                      onChange={(event) =>
                        setForm({ ...form, issue: event.target.value })
                      }
                      required
                    />
                  </label>
                </>
              )}

              {selectedRepair && (
                <>
                  <div
                    style={{
                      gridColumn: "1 / -1",
                      padding: 14,
                      borderRadius: 8,
                      background: "#f6f8fb",
                      border: "1px solid #e5eaf0",
                    }}
                  >
                    <div
                      style={{
                        fontSize: 12,
                        fontWeight: 700,
                        color: "#536174",
                        marginBottom: 10,
                      }}
                    >
                      REPAIR DETAILS
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns:
                          "repeat(auto-fit, minmax(180px, 1fr))",
                        gap: 12,
                        fontSize: 12,
                      }}
                    >
                      <div>
                        <div style={{ color: "#8792a2" }}>Customer</div>
                        <strong>{selectedRepair.customerName}</strong>
                      </div>

                      <div>
                        <div style={{ color: "#8792a2" }}>Phone</div>
                        <strong>{selectedRepair.customerPhone}</strong>
                      </div>

                      <div>
                        <div style={{ color: "#8792a2" }}>Device</div>
                        <strong>{selectedRepair.device}</strong>
                      </div>

                      <div>
                        <div style={{ color: "#8792a2" }}>Repair Status</div>
                        <strong>{statusLabels[selectedRepair.status]}</strong>
                      </div>

                      <div style={{ gridColumn: "1 / -1" }}>
                        <div style={{ color: "#8792a2" }}>Issue</div>
                        <strong>{selectedRepair.issue}</strong>
                      </div>
                    </div>
                  </div>
                </>
              )}
<div style={{ gridColumn: "1 / -1" }}>
  <h4 style={{ marginBottom: 12 }}>Spare Parts / Accessories</h4>

  <label>
    <span style={labelStyle}>Scan Product Barcode</span>
    <input
      style={inputStyle}
      value={barcodeInput}
      onChange={(event) => setBarcodeInput(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          handleRepairBarcodeScan(barcodeInput);
        }
      }}
      placeholder="Scan barcode and press Enter..."
      autoComplete="off"
    />
  </label>

  <div style={{ display: "flex", gap: 10, marginTop: 12 }}>
    <select
      style={{ ...inputStyle, flex: 1 }}
      value={selectedProductId}
      onChange={(event) => setSelectedProductId(event.target.value)}
    >
      <option value="">Select a product</option>
      {products
        .filter((product) => product.stockQuantity > 0)
        .map((product) => (
          <option key={product.id} value={product.id}>
            {product.productCode} - {product.name} - {formatCurrency(product.sellingPrice)}
          </option>
        ))}
    </select>

    <button
      type="button"
      className="primary-button"
      disabled={!selectedProductId}
      onClick={() => {
        addProductToRepairCart(selectedProductId, 1);
        setSelectedProductId("");
      }}
    >
      <Plus size={15} />
      Add
    </button>
  </div>
</div>
{repairCart.length > 0 && (
  <div
    style={{
      gridColumn: "1 / -1",
      padding: 14,
      border: "1px solid #e5eaf0",
      borderRadius: 8,
    }}
  >
    <h4 style={{ marginBottom: 12 }}>Selected Product Items</h4>

    {repairCart.map((item) => {
      const product = products.find(
        (p) => p.id === item.productId
      );

      if (!product) return null;

      return (
        <div
          key={item.productId}
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            padding: "10px 0",
            borderBottom: "1px solid #e5eaf0",
          }}
        >
          <div>
            <strong>{product.name}</strong>
            <div style={{ fontSize: 12, color: "#8792a2" }}>
              {formatCurrency(product.sellingPrice)} Ãƒâ€” {item.quantity}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <strong>
              {formatCurrency(product.sellingPrice * item.quantity)}
            </strong>

            <button
              type="button"
             onClick={() => {
  const updatedCart = repairCartRef.current.filter(
    (cartItem) => cartItem.productId !== item.productId
  );

  repairCartRef.current = updatedCart;
  setRepairCart(updatedCart);
}}
              style={{
                border: "none",
                background: "transparent",
                color: "#dc2626",
                cursor: "pointer",
              }}
              aria-label={`Remove ${product.name}`}
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
      );
    })}
  </div>
)}
              <div
                style={{
                  gridColumn: "1 / -1",
                  padding: 14,
                  border: "1px solid #dbe3ec",
                  borderRadius: 8,
                }}
              >
                <div
                    style={{
                      gridColumn: "1 / -1",
                      padding: 14,
                      border: "1px solid #dbe3ec",
                      borderRadius: 8,
                      marginBottom: 14,
                    }}
                  >
                    <h4 style={{ marginBottom: 12 }}>Repair Products Inventory</h4>

                    <label>
                      <span style={labelStyle}>Repair Product Category</span>
                      <select
                        style={inputStyle}
                        value={repairProductCategoryFilter}
                        onChange={(event) => {
                          setRepairProductCategoryFilter(event.target.value);
                          setSelectedRepairProductId("");
                        }}
                      >
                        <option value="">All Categories</option>
                        {repairProductCategories.map((category) => (
                          <option key={category.id} value={category.id}>
                            {category.name}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label>
                      <span style={labelStyle}>Search Repair Product</span>
                      <input
                        type="search"
                        style={inputStyle}
                        value={repairProductSearch}
                        placeholder="Search part name, brand/model or code..."
                        onChange={(event) => {
                          setRepairProductSearch(event.target.value);
                          setSelectedRepairProductId("");
                        }}
                      />
                    </label>

                    <label>
                      <span style={labelStyle}>Select Repair Product</span>
                      <select
                        style={inputStyle}
                        value={selectedRepairProductId}
                        onChange={(event) => setSelectedRepairProductId(event.target.value)}
                      >
                        <option value="">
                          {filteredRepairProducts.length === 0
                            ? "No matching repair products"
                            : "Select a Repair Product"}
                        </option>
                        {filteredRepairProducts.map((product) => (
                          <option key={product.id} value={product.id}>
                            {product.partName} - {product.brandModel} | Stock: {product.stockQuantity}
                          </option>
                        ))}
                      </select>
                    </label>

                    {selectedRepairProductId && (() => {
                      const selectedProduct = repairProducts.find(
                        (product) => product.id === selectedRepairProductId
                      );
                      const selectedCartItem = repairProductsCart.find(
                        (item) => item.productId === selectedRepairProductId
                      );
                      return selectedProduct ? (
                        <div style={{ marginTop: 10 }}>
                          <div>
                            Selling Price: <strong>{formatCurrency(selectedProduct.sellingPrice)}</strong>
                          </div>
                          <div>
                            Available Stock: <strong>{selectedProduct.stockQuantity}</strong>
                          </div>
                          <button
                            type="button"
                            className="primary-button"
                            style={{ marginTop: 10 }}
                            disabled={selectedProduct.stockQuantity <= (selectedCartItem?.quantity ?? 0)}
                            onClick={() => addRepairProductToCart(selectedProduct.id)}
                          >
                            <Plus size={15} />
                            Add Repair Product
                          </button>
                          {selectedProduct.stockQuantity <= (selectedCartItem?.quantity ?? 0) && (
                            <p style={{ color: "#dc2626", marginTop: 8 }}>
                              Insufficient stock available.
                            </p>
                          )}
                        </div>
                      ) : null;
                    })()}

                    {repairProducts.length === 0 && (
                      <p style={{ marginTop: 10, color: "#8792a2" }}>
                        No Repair Products available. Add products from Repair Products Management.
                      </p>
                    )}

                    {repairProductsCart.length > 0 && (
                      <div style={{ marginTop: 16 }}>
                        <h4 style={{ marginBottom: 10 }}>Selected Repair Products</h4>
                        {repairProductsCart.map((item) => {
                          const product = repairProducts.find((p) => p.id === item.productId);
                          if (!product) return null;
                          return (
                            <div
                              key={item.productId}
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                gap: 10,
                                padding: "10px 0",
                                borderBottom: "1px solid #e5eaf0",
                              }}
                            >
                              <div>
                                <strong>{product.partName}</strong>
                                <div style={{ fontSize: 12, color: "#8792a2" }}>
                                  {formatCurrency(product.sellingPrice)} × {item.quantity}
                                </div>
                              </div>
                              <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                                <strong>{formatCurrency(product.sellingPrice * item.quantity)}</strong>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setRepairProductsCart((current) =>
                                      current.filter((cartItem) => cartItem.productId !== item.productId)
                                    )
                                  }
                                  style={{
                                    border: "none",
                                    background: "transparent",
                                    color: "#dc2626",
                                    cursor: "pointer",
                                  }}
                                  aria-label={`Remove ${product.partName}`}
                                >
                                  <Trash2 size={16} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            marginTop: 12,
                          }}
                        >
                          <strong>Repair Products Subtotal</strong>
                          <strong>{formatCurrency(repairProductsSubtotal)}</strong>
                        </div>
                      </div>
                    )}
                  </div>
              </div>
              <div
                style={{
                  gridColumn: "1 / -1",
                  padding: 14,
                  border: "1px solid #dbe3ec",
                  borderRadius: 8,
                }}
              >                <h4 style={{ marginBottom: 12 }}>
                  Replacement Items
                </h4>

                <label>
                  <span style={labelStyle}>Item Name</span>
                  <input
                    style={inputStyle}
                    value={externalPartName}
                    onChange={(event) =>
                      setExternalPartName(event.target.value)
                    }
                    maxLength={150}
                    placeholder="Enter item name"
                  />
                </label>

                <label>
                  <span style={labelStyle}>Selling Price (LKR)</span>
                  <input
                    style={inputStyle}
                    type="number"
                    min="0"
                    step="0.01"
                    value={externalPartSellingPrice}
                    onChange={(event) =>
                      setExternalPartSellingPrice(event.target.value)
                    }
                    placeholder="Enter selling price"
                  />
                </label>

                <button
                  type="button"
                  className="primary-button"
                  style={{ marginTop: 12 }}
                  onClick={addReplacementPartToCart}
                >
                  <Plus size={15} />
                  Add Replacement Item
                </button>

                {partsCart.length > 0 && (
                  <div style={{ marginTop: 16 }}>
                    <h4 style={{ marginBottom: 10 }}>
                      Selected Replacement Items
                    </h4>

                    {partsCart.map((part, index) => (
                      <div
                        key={`replacement-${index}`}
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 10,
                          padding: "10px 0",
                          borderBottom: "1px solid #e5eaf0",
                        }}
                      >
                        <strong>{part.productName}</strong>

                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 12,
                          }}
                        >
                          <strong>{formatCurrency(part.unitPrice)}</strong>

                          <button
                            type="button"
                            onClick={() =>
                              setPartsCart((current) =>
                                current.filter((_, i) => i !== index)
                              )
                            }
                            style={{
                              border: "none",
                              background: "transparent",
                              color: "#dc2626",
                              cursor: "pointer",
                            }}
                            aria-label={`Remove ${part.productName}`}
                          >
                            <Trash2 size={16} />
                          </button>
                        </div>
                      </div>
                    ))}

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginTop: 12,
                      }}
                    >
                      <strong>Replacement Items Subtotal</strong>
                      <strong>
                        {formatCurrency(replacementPartsSubtotal)}
                      </strong>
                    </div>
                  </div>
                )}
              </div>

                          <label>
                <span style={labelStyle}>
                  Repair Charge (LKR)
                </span>
                <input
                  style={inputStyle}
                  type="number"
                  min="0"
                  max="1000000000"
                  step="0.01"
                  value={form.repairCharge}
                  onChange={(event) =>
                    setForm({ ...form, repairCharge: event.target.value })
                  }
                  placeholder="Enter repair charge"
                  required
                />
              </label>




              {isOwner ? (
                <label>
                  <span style={labelStyle}>Owner Discount (LKR)</span>
                  <input
                    style={inputStyle}
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.discountAmount}
                    onChange={(event) =>
                      setForm({ ...form, discountAmount: event.target.value })
                    }
                    placeholder="Enter discount amount"
                  />
                </label>
              ) : (
                <label>
                  <span style={labelStyle}>Employee Discount (LKR)</span>
                  <select
                    style={inputStyle}
                    value={form.discountAmount}
                    onChange={(event) =>
                      setForm({ ...form, discountAmount: event.target.value })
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

                <span style={labelStyle}>Advance Payment (LKR)</span>
                <input
                  style={inputStyle}
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.initialPayment}
                  onChange={(event) =>
                    setForm({ ...form, initialPayment: event.target.value })
                  }
                />
              </label>

              {Number(form.initialPayment) > 0 && (
                <label>
                  <span style={labelStyle}>Payment Method</span>
                  <select
                    style={inputStyle}
                    value={form.paymentMethod}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        paymentMethod: event.target.value as PaymentMethod,
                      })
                    }
                  >
                    {Object.entries(paymentLabels).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {(
                Number(form.repairCharge) + repairProductSubtotal + repairProductsSubtotal + replacementPartsSubtotal
              ) > 0 &&
                Number(form.initialPayment) >= 0 && (
                  <div
                    style={{
                      gridColumn: "1 / -1",
                      padding: 13,
                      borderRadius: 8,
                      background: "#f6f8fb",
                      fontSize: 13,
                    }}
                  >
                                        {partsCart.length > 0 && (
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          gap: 10,
                          marginBottom: 10,
                        }}
                      >
                        <span>Replacement Parts Subtotal</span>
                        <strong>
                          {formatCurrency(replacementPartsSubtotal)}
                        </strong>
                      </div>
                    )}
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 10,
                      }}
                    >
                      <span>Remaining Balance</span>
                      <strong>
                        {formatCurrency(
                          Math.max(
                            0,
                            Number(form.repairCharge) + repairProductSubtotal + repairProductsSubtotal + replacementPartsSubtotal -
                            Number(form.discountAmount) -
                            Number(form.initialPayment)
                          )
                        )}
                      </strong>
                    </div>
                  </div>
                             )}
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
                onClick={closeCreateForm}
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
                {saving ? "Creating..." : "Create Bill"}
              </button>
            </div>
          </form>
        </div>
      )}

      {showPaymentForm && selectedBill && (
        <div className="panel" style={{ marginBottom: 18 }}>
          <div
            className="panel-heading"
            style={{ alignItems: "center", marginBottom: 18 }}
          >
            <div>
              <h4>Record Payment</h4>
              <p>
                {selectedBill.billNumber} - {selectedBill.customerName}
              </p>
            </div>

            <button
              type="button"
              onClick={closePaymentForm}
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
              padding: 13,
              marginBottom: 16,
              borderRadius: 8,
              background: "#f6f8fb",
              fontSize: 13,
            }}
          >
            {selectedBill.discountAmount > 0 && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 10,
                  marginBottom: 7,
                }}
              >
                <span>Discount</span>
                <strong>{formatCurrency(selectedBill.discountAmount)}</strong>
              </div>
            )}
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
              }}
            >
              <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
                marginBottom: 7,
              }}
            >
              <span>Labour / Repair Service Charge</span>
              <strong>{formatCurrency(selectedBill.repairCharge)}</strong>
            </div>

            {selectedBill.items.length > 0 && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  gap: 10,
                  marginBottom: 7,
                }}
              >
                <span>Product Items Subtotal</span>
                <strong>
                  {formatCurrency(
                    selectedBill.items.reduce(
                      (total, item) => total + item.lineTotal,
                      0
                    )
                  )}
                </strong>
              </div>
            )}

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
                marginBottom: 7,
              }}
            >
              <span>Gross Total</span>
              <strong>{formatCurrency(selectedBill.grossTotal)}</strong>
            </div>
              <span>Final Total</span>
              <strong>{formatCurrency(selectedBill.totalAmount)}</strong>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
                marginTop: 7,
              }}
            >
              <span>Already Paid</span>
              <strong>{formatCurrency(selectedBill.paidAmount)}</strong>
            </div>

            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 10,
                marginTop: 7,
                color: "#b54708",
              }}
            >
              <strong>Remaining Balance</strong>
              <strong>{formatCurrency(selectedBill.balanceDue)}</strong>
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
                <span style={labelStyle}>Payment Amount (LKR) *</span>
                <input
                  style={inputStyle}
                  type="number"
                  min="0.01"
                  max={paymentMethod === "CASH" ? undefined : selectedBill.balanceDue}
                  step="0.01"
                  value={paymentAmount}
                  onChange={(event) =>
                    setPaymentAmount(event.target.value)
                  }
                  placeholder="Enter payment amount"
                  required
                />
              </label>

              <label>
                <span style={labelStyle}>Payment Method *</span>
                <select
                  style={inputStyle}
                  value={paymentMethod}
                  onChange={(event) =>
                    setPaymentMethod(event.target.value as PaymentMethod)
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
                onClick={closePaymentForm}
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
                {saving ? "Saving..." : "Record Payment"}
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
            <h4>All Repair Bills</h4>
            <p>{filteredBills.length} repair bills found</p>
          </div>

          <div style={{ color: "#718096", fontSize: 12 }}>
            <Receipt size={15} style={{ verticalAlign: "middle" }} />{" "}
            {bills.length} Total
          </div>
        </div>

        {loading ? (
          <p style={{ padding: 25, textAlign: "center", color: "#718096" }}>
            Loading repair bills...
          </p>
        ) : filteredBills.length === 0 ? (
          <div style={{ padding: 35, textAlign: "center", color: "#718096" }}>
            <Wrench size={30} style={{ margin: "0 auto 10px" }} />
            <p style={{ margin: 0, fontSize: 13 }}>
              {search
                ? "No matching repair bills found."
                : "No repair bills yet. Create a bill for an existing repair."}
            </p>
          </div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Bill Number</th>
                  <th>Customer / Device</th>
                  <th>Date</th>
                  <th>Discount</th>
                  <th>Repair Status</th>
                  <th>Total Charge</th>
                  <th>Paid</th>
                  <th>Amount Received</th>
                  <th>Change Given</th>
                  <th>Balance</th>
                  <th>Payment Status</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>
                {filteredBills.map((bill) => (
                  <tr key={bill.id}>
                    <td style={{ fontWeight: 650, whiteSpace: "nowrap" }}>
                      {bill.billNumber}
                      <div style={{ color: "#8792a2", fontSize: 11 }}>
                        {bill.repairId}
                      </div>
                    </td>

                    <td>
                      <div style={{ fontWeight: 600 }}>
                        {bill.customerName}
                      </div>
                      <div style={{ color: "#8792a2", fontSize: 11 }}>
                        {bill.customerPhone} Ã‚Â· {bill.device}
                      </div>
                    </td>

                    <td style={{ whiteSpace: "nowrap", fontSize: 12 }}>
                      {formatDate(bill.createdAt)}
                    </td>

                    <td style={{ whiteSpace: "nowrap" }}>
                      {formatCurrency(bill.discountAmount)}
                    </td>

                    <td>{bill.repairStatus ? statusLabels[bill.repairStatus] : "Standalone"}</td>

                    <td style={{ whiteSpace: "nowrap" }}>
                      {formatCurrency(bill.totalAmount)}
                    </td>

                    <td style={{ whiteSpace: "nowrap", color: "#167044" }}>
                      {formatCurrency(bill.paidAmount)}
                    </td>

                    <td style={{ whiteSpace: "nowrap" }}>
                      {formatCurrency(bill.payments.reduce((total, payment) => total + payment.receivedAmount, 0))}
                    </td>

                    <td style={{ whiteSpace: "nowrap" }}>
                      {formatCurrency(bill.payments.reduce((total, payment) => total + payment.changeAmount, 0))}
                    </td>


                    <td style={{ whiteSpace: "nowrap", color: "#b54708" }}>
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
                                ? "#fff7e8"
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
                          gap: 6,
                        }}
                      >
                        {bill.balanceDue > 0 && (
                          <button
                            type="button"
                            onClick={() => openPaymentForm(bill)}
                            title="Record payment"
                            aria-label={`Record payment for ${bill.billNumber}`}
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

                                                {isOwner && (
                          <button
                            type="button"
                            onClick={() => setSelectedBill(bill)}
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

                        <button
                          type="button"
                          onClick={() => printRepairBill(bill, isOwner)}
                          title="Print bill"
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
                            disabled={deletingBillId !== null}
                            title="Cancel repair bill"
                            aria-label={`Cancel ${bill.billNumber}`}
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
                              opacity:
                                deletingBillId === bill.id ? 0.5 : 1,
                              cursor:
                                deletingBillId !== null
                                  ? "not-allowed"
                                  : "pointer",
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

            {isOwner && selectedBill && !showPaymentForm && (
        <div
          className="panel"
          style={{ marginTop: 18 }}
        >
          <div
            className="panel-heading"
            style={{ alignItems: "center", marginBottom: 15 }}
          >
            <div>
              <h4>Payment History - {selectedBill.billNumber}</h4>
              <p>
                {selectedBill.customerName} Ã‚Â· {selectedBill.device}
              </p>
            </div>

            <button
              type="button"
              onClick={() => setSelectedBill(null)}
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
              <div style={{ color: "#8792a2" }}>Labour / Repair Service Charge</div>
              <strong>{formatCurrency(selectedBill.repairCharge)}</strong>
            </div>

            {selectedBill.items.length > 0 && (
              <div>
                <div style={{ color: "#8792a2" }}>Product Items Subtotal</div>
                <strong>
                  {formatCurrency(
                    selectedBill.items.reduce(
                      (total, item) => total + item.lineTotal,
                      0
                    )
                  )}
                </strong>
              </div>
            )}
            {selectedBill.parts.length > 0 && (
              <div>
                <div style={{ color: "#8792a2" }}>
                  Replacement Parts Subtotal
                </div>
                <strong>
                  {formatCurrency(
                    selectedBill.parts.reduce(
                      (total, part) => total + part.lineTotal,
                      0
                    )
                  )}
                </strong>
              </div>
            )}
            <div>
              <div style={{ color: "#8792a2" }}>Gross Total</div>
              <strong>{formatCurrency(selectedBill.grossTotal)}</strong>
            </div>

            {selectedBill.discountAmount > 0 && (
              <div>
                <div style={{ color: "#8792a2" }}>Discount</div>
                <strong>{formatCurrency(selectedBill.discountAmount)}</strong>
              </div>
            )}

            <div>
              <div style={{ color: "#8792a2" }}>Final Total</div>
              <strong>{formatCurrency(selectedBill.totalAmount)}</strong>
            </div>

            <div>
              <div style={{ color: "#8792a2" }}>Paid</div>
              <strong style={{ color: "#167044" }}>
                {formatCurrency(selectedBill.paidAmount)}
              </strong>
            </div>

            <div>
              <div style={{ color: "#8792a2" }}>Balance Due</div>
              <strong style={{ color: "#b54708" }}>
                {formatCurrency(selectedBill.balanceDue)}
              </strong>
            </div>

            {isOwner && (
              <>
                <div>
                  <div style={{ color: "#8792a2" }}>Owner Payments</div>
                  <strong>
                    {formatCurrency(
                      selectedBill.payments
                        .filter((payment) => payment.receivedByRole === "OWNER")
                        .reduce((total, payment) => total + payment.amount, 0)
                    )}
                  </strong>
                </div>

                <div>
                  <div style={{ color: "#8792a2" }}>Employee Payments</div>
                  <strong>
                    {formatCurrency(
                      selectedBill.payments
                        .filter((payment) => payment.receivedByRole === "EMPLOYEE")
                        .reduce((total, payment) => total + payment.amount, 0)
                    )}
                  </strong>
                </div>
              </>
            )}
          </div>

          {selectedBill.payments.length === 0 ? (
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
                  {selectedBill.payments.map((payment) => (
                    <tr key={payment.id}>
                      <td>{formatDate(payment.createdAt)}</td>
                      <td>{paymentLabels[payment.paymentMethod]}</td>
                                            <td>
                        <div>{payment.receivedByUsername || payment.receivedByUserId}</div>
                        {payment.receivedByRole && (
                          <small style={{ color: "#8792a2" }}>
                            {payment.receivedByRole === "OWNER" ? "Owner" : "Employee"}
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
