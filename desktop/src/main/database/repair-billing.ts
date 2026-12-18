
import { randomUUID } from "node:crypto";
import { getDatabase } from "./database";

export type PaymentMethod =
  | "CASH"
  | "CARD"
  | "BANK_TRANSFER"
  | "OTHER";


export type RepairBillItemInput = {
  productId: string;
  quantity: number;
};

export type RepairBillItemRecord = {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
};

export type RepairBillPartInput = {
  productName?: string;
  unitPrice?: number;
  repairProductId?: string;
  quantity?: number;
};

export type RepairBillPartRecord = {
  id: string;
  partType: "STOCK" | "EXTERNAL";
  productId: string | null;
  repairProductId?: string | null;
  productCode: string;
  productName: string;
  costPrice?: number;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
};

export type RepairBillInput = {
  repairId?: string | null;
  repairCharge: number;
  customerName: string;
  customerPhone: string;
  device: string;
  issue: string;
  items: RepairBillItemInput[];
  parts: RepairBillPartInput[];
  discountAmount: number;
  initialPayment: number;
  paymentMethod?: PaymentMethod;
};

export type RepairBillPayment = {
  id: string;
  amount: number;
  receivedAmount: number;
  changeAmount: number;
  paymentMethod: PaymentMethod;
  receivedByUserId: string;
  createdAt: string;
};

export type RepairBillRecord = {
  id: string;
  billNumber: string;
  repairId: string | null;
  repairCharge: number;
  grossTotal: number;
  totalAmount: number;
  discountAmount: number;
  items: RepairBillItemRecord[];
  parts: RepairBillPartRecord[];
  paidAmount: number;
  balanceDue: number;
  paymentStatus: "UNPAID" | "PARTIALLY_PAID" | "PAID";
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
  customerName: string;
  customerPhone: string;
  device: string;
  issue: string;
  repairStatus:
    | "RECEIVED"
    | "REPAIRING"
    | "WAITING FOR PARTS"
    | "COMPLETED" | null;
  payments: RepairBillPayment[];
};

type BillRow = {
  id: string;
  bill_number: string;
  repair_id: string | null;
  repair_charge: number;
  total_amount: number;
  discount_amount: number;
  created_by_user_id: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  customer_name: string;
  customer_phone: string;
  device: string;
  issue: string;
  repair_status: RepairBillRecord["repairStatus"];
  paid_amount: number;
};


type PaymentRow = {
  id: string;
  amount: number;
  received_amount: number;
  change_amount: number;
  payment_method: PaymentMethod;
  received_by_user_id: string;
  received_by_username: string | null;
  received_by_role: "OWNER" | "EMPLOYEE" | null;
  created_at: string;
};

function validateAmount(amount: number, fieldName: string) {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error(`Invalid ${fieldName}.`);
  }
}

// Owner can see all payments.
// Employee can see only payments received by themselves.
function getPayments(
  billId: string,
  userId: string,
  isOwner: boolean
): RepairBillPayment[] {
  const rows = isOwner
    ? (getDatabase()
        .prepare(`
          SELECT
            p.*,
            u.username AS received_by_username,
            u.role AS received_by_role
          FROM repair_bill_payments p
          LEFT JOIN users u
            ON u.id = p.received_by_user_id
          WHERE p.bill_id = ?
          ORDER BY p.created_at ASC
        `)
        .all(billId) as PaymentRow[])
    : (getDatabase()
        .prepare(`
          SELECT
            p.*,
            u.username AS received_by_username,
            u.role AS received_by_role
          FROM repair_bill_payments p
          LEFT JOIN users u
            ON u.id = p.received_by_user_id
          WHERE p.bill_id = ?
            AND p.received_by_user_id = ?
          ORDER BY p.created_at ASC
        `)
        .all(billId, userId) as PaymentRow[]);

  return rows.map((row) => ({
    id: row.id,
    amount: row.amount,
    receivedAmount: row.received_amount,
    changeAmount: row.change_amount,
    paymentMethod: row.payment_method,
    receivedByUserId: row.received_by_user_id,
    receivedByUsername: row.received_by_username,
    receivedByRole: row.received_by_role,
    createdAt: row.created_at,
  }));
}


function mapBill(
  row: BillRow,
  userId: string,
  isOwner: boolean
): RepairBillRecord {
  const paidAmount = Number(row.paid_amount || 0);
  const balanceDue = Math.max(0, row.total_amount - paidAmount);

  let paymentStatus: RepairBillRecord["paymentStatus"] = "UNPAID";

  if (paidAmount > 0 && balanceDue > 0) {
    paymentStatus = "PARTIALLY_PAID";
  } else if (balanceDue <= 0) {
    paymentStatus = "PAID";
  }

 const items = getRepairBillItems(row.id);
const parts = getRepairBillParts(row.id, isOwner);

const repairCharge = Number(row.repair_charge || 0);

const itemsSubtotal = items.reduce(
  (total, item) => total + item.lineTotal,
  0
);

const partsSubtotal = parts.reduce(
  (total, part) => total + part.lineTotal,
  0
);

  return {
    id: row.id,
    billNumber: row.bill_number,
    repairId: row.repair_id,
    repairCharge,
    grossTotal: repairCharge + itemsSubtotal + partsSubtotal,
    totalAmount: row.total_amount,
    discountAmount:
      isOwner || row.created_by_user_id === userId
        ? row.discount_amount
        : 0,
    items,
    parts,
    paidAmount,
    balanceDue,
    paymentStatus,
    createdByUserId: row.created_by_user_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    device: row.device,
    issue: row.issue,
    repairStatus: row.repair_status,
    payments: getPayments(row.id, userId, isOwner),
  };
}



function getRepairBillItems(
  billId: string
): RepairBillItemRecord[] {
  return getDatabase()
    .prepare(`
      SELECT
        id,
        product_id,
        product_code,
        product_name,
        unit_price,
        quantity,
        line_total
      FROM repair_bill_items
      WHERE bill_id = ?
      ORDER BY created_at ASC
    `)
    .all(billId)
    .map((row) => {
      const item = row as {
        id: string;
        product_id: string;
        product_code: string;
        product_name: string;
        unit_price: number;
        quantity: number;
        line_total: number;
      };

      return {
        id: item.id,
        productId: item.product_id,
        productCode: item.product_code,
        productName: item.product_name,
        unitPrice: item.unit_price,
        quantity: item.quantity,
        lineTotal: item.line_total,
      };
    });
}
function getRepairBillParts(
  billId: string,
  isOwner: boolean
): RepairBillPartRecord[] {
  const rows = getDatabase()
    .prepare(`
      SELECT
        id,
        part_type,
        product_id,
        repair_product_id,
        product_code,
        product_name,
        cost_price_at_sale,
        unit_price,
        quantity,
        line_total
      FROM repair_bill_parts
      WHERE bill_id = ?
      ORDER BY created_at ASC
    `)
    .all(billId) as {
      id: string;
      part_type: "STOCK" | "EXTERNAL";
      product_id: string | null;
      repair_product_id: string | null;
      product_code: string;
      product_name: string;
      cost_price_at_sale: number;
      unit_price: number;
      quantity: number;
      line_total: number;
    }[];

  return rows.map((part) => ({
    id: part.id,
    partType: part.part_type,
    productId: part.product_id,
    repairProductId: part.repair_product_id,
    productCode: part.product_code,
    productName: part.product_name,
    ...(isOwner
      ? { costPrice: part.cost_price_at_sale }
      : {}),
    unitPrice: part.unit_price,
    quantity: part.quantity,
    lineTotal: part.line_total,
  }));
}

function getBillRow(billId: string): BillRow | undefined {
  return getDatabase()
    .prepare(`
      SELECT
        b.id,
        b.bill_number,
        b.repair_id,
        b.repair_charge,
        b.total_amount,
        b.discount_amount,
        b.created_by_user_id,
        b.created_at,
        b.updated_at,
        b.deleted_at,
        COALESCE(NULLIF(b.customer_name, ''), r.customer_name, '') AS customer_name,
        COALESCE(NULLIF(b.customer_phone, ''), r.customer_phone, '') AS customer_phone,
        COALESCE(NULLIF(b.device, ''), r.device, '') AS device,
        COALESCE(NULLIF(b.issue, ''), r.issue, '') AS issue,
        COALESCE(r.status, b.repair_status) AS repair_status,
        COALESCE(
          (
            SELECT SUM(p.amount)
            FROM repair_bill_payments p
            WHERE p.bill_id = b.id
          ),
          0
        ) AS paid_amount
      FROM repair_bills b
      LEFT JOIN repairs r ON r.id = b.repair_id
      WHERE b.id = ?
    `)
    .get(billId) as BillRow | undefined;
}


// Owner and Employee can view all active repair bills.
export function listRepairBills(
  userId: string,
  isOwner: boolean
): RepairBillRecord[] {
  const query = `
    SELECT
      b.id,
        b.bill_number,
        b.repair_id,
        b.repair_charge,
        b.total_amount,
        b.discount_amount,
        b.created_by_user_id,
        b.created_at,
        b.updated_at,
        b.deleted_at,
        COALESCE(NULLIF(b.customer_name, ''), r.customer_name, '') AS customer_name,
        COALESCE(NULLIF(b.customer_phone, ''), r.customer_phone, '') AS customer_phone,
        COALESCE(NULLIF(b.device, ''), r.device, '') AS device,
        COALESCE(NULLIF(b.issue, ''), r.issue, '') AS issue,
        COALESCE(r.status, b.repair_status) AS repair_status,
      COALESCE(
        (
          SELECT SUM(p.amount)
          FROM repair_bill_payments p
          WHERE p.bill_id = b.id
        ),
        0
      ) AS paid_amount
    FROM repair_bills b
    LEFT JOIN repairs r ON r.id = b.repair_id
    WHERE b.deleted_at IS NULL
    ORDER BY b.created_at DESC
  `;

  const statement = getDatabase().prepare(query);
  const rows = statement.all() as BillRow[];

  return rows.map((row) => mapBill(row, userId, isOwner));
}


export function createRepairBill(
  input: RepairBillInput,
  userId: string,
  isOwner: boolean
): RepairBillRecord {
  validateAmount(input.discountAmount, "discount amount");
  validateAmount(input.initialPayment, "initial payment");


  if (!Array.isArray(input.items)) {
    throw new Error("Invalid product items.");
  }

  if (!Array.isArray(input.parts) || input.parts.length > 100) {
    throw new Error("Invalid replacement items.");
  }

  for (const part of input.parts) {
    if (!part || typeof part !== "object") {
      throw new Error("Invalid replacement item.");
    }

    if (part.repairProductId !== undefined) {
      if (
        typeof part.repairProductId !== "string" ||
        !part.repairProductId.trim() ||
        part.repairProductId.length > 50 ||
        !Number.isSafeInteger(part.quantity) ||
        (part.quantity ?? 0) <= 0
      ) {
        throw new Error("Invalid repair product or quantity.");
      }
    } else if (
      typeof part.productName !== "string" ||
      !part.productName.trim() ||
      part.productName.trim().length > 150 ||
      typeof part.unitPrice !== "number" ||
      !Number.isFinite(part.unitPrice) ||
      part.unitPrice < 0 ||
      part.unitPrice > 1000000000
    ) {
      throw new Error("Invalid replacement item.");
    }
  }

  if (
    !isOwner &&
    ![0, 200, 300, 400, 500].includes(input.discountAmount)
  ) {
    throw new Error("Please select a valid employee discount.");
  }

  if (
    input.initialPayment > 0 &&
    !["CASH", "CARD", "BANK_TRANSFER", "OTHER"].includes(
      input.paymentMethod ?? ""
    )
  ) {
    throw new Error("Please select a valid payment method.");
  }

  const db = getDatabase();

  const createBillTransaction = db.transaction(() => {
    const repairId = input.repairId ?? null;
    const repairCharge = input.repairCharge;

    validateAmount(repairCharge, "repair charge");

    if (repairCharge > 1000000000) {
      throw new Error("Invalid repair charge.");
    }

    if (
      repairId !== null &&
      (typeof repairId !== "string" || !repairId.trim())
    ) {
      throw new Error("Invalid repair ID.");
    }

    const repair = repairId === null
      ? undefined
      : db.prepare(`
          SELECT id, customer_name, customer_phone,
                 device, issue, status
          FROM repairs
          WHERE id = ?
        `).get(repairId) as {
          id: string;
          customer_name: string;
          customer_phone: string;
          device: string;
          issue: string;
          status: RepairBillRecord["repairStatus"];
        } | undefined;

    if (repairId !== null && !repair) {
      throw new Error("Repair record not found.");
    }

    if (repairId !== null) {
      const existingBill = db
        .prepare("SELECT id FROM repair_bills WHERE repair_id = ?")
        .get(repairId);

      if (existingBill) {
        throw new Error("A bill already exists for this repair.");
      }
    }

    const customerName = repair?.customer_name ?? input.customerName;
    const customerPhone = repair?.customer_phone ?? input.customerPhone;
    const device = repair?.device ?? input.device;
    const issue = repair?.issue ?? input.issue;
    const repairStatus = repair?.status ?? null;

    for (const value of [customerName, issue]) {
      if (typeof value !== "string" || !value.trim()) {
        throw new Error("Please enter customer name and issue.");
      }
    }

    // Combine repeated product IDs safely.
    const quantities = new Map<string, number>();

    for (const item of input.items) {
      if (
        !item ||
        typeof item.productId !== "string" ||
        !item.productId.trim() ||
        !Number.isSafeInteger(item.quantity) ||
        item.quantity <= 0
      ) {
        throw new Error("Invalid product item or quantity.");
      }

      const productId = item.productId.trim();
      const combinedQuantity =
        (quantities.get(productId) || 0) + item.quantity;

      if (!Number.isSafeInteger(combinedQuantity)) {
        throw new Error("Product quantity is too large.");
      }

      quantities.set(productId, combinedQuantity);
    }

    const selectedProducts: {
      productId: string;
      productCode: string;
      productName: string;
      unitPrice: number;
      costPrice: number;
      quantity: number;
    }[] = [];

    let itemsSubtotal = 0;

    const findProduct = db.prepare(`
      SELECT
        id,
        product_code,
        name,
        selling_price,
        cost_price,
        stock_quantity
      FROM products
      WHERE id = ?
        AND deleted_at IS NULL
    `);

    for (const [productId, quantity] of quantities) {
      const product = findProduct.get(productId) as {
        id: string;
        product_code: string;
        name: string;
        selling_price: number;
        cost_price: number;
        stock_quantity: number;
      } | undefined;

      if (!product) {
        throw new Error("A selected product was not found or has been deleted.");
      }

      if (quantity > product.stock_quantity) {
        throw new Error(
          `Only ${product.stock_quantity} units are available for ${product.name}.`
        );
      }

      const lineTotal = product.selling_price * quantity;

      if (!Number.isFinite(lineTotal)) {
        throw new Error("Invalid product line total.");
      }

      itemsSubtotal += lineTotal;

      selectedProducts.push({
        productId: product.id,
        productCode: product.product_code,
        productName: product.name,
        unitPrice: product.selling_price,
        costPrice: product.cost_price,
        quantity,
      });
    }

    const selectedParts: {
      partType: "EXTERNAL";
      productId: null;
      repairProductId: string | null;
      productCode: string;
      productName: string;
      costPrice: number;
      unitPrice: number;
      quantity: number;
    }[] = input.parts.map((part) => {
      if (part.repairProductId) {
        const repairProduct = db.prepare(`
          SELECT id, product_code, part_name, cost_price,
                 selling_price, stock_quantity
          FROM repair_products
          WHERE id = ? AND deleted_at IS NULL
        `).get(part.repairProductId) as {
          id: string;
          product_code: string;
          part_name: string;
          cost_price: number;
          selling_price: number;
          stock_quantity: number;
        } | undefined;

        if (!repairProduct) {
          throw new Error("Repair product not found.");
        }

        const quantity = part.quantity ?? 0;

        if (quantity > repairProduct.stock_quantity) {
          throw new Error(
            `Insufficient stock for ${repairProduct.part_name}. Available: ${repairProduct.stock_quantity}.`
          );
        }

        return {
          partType: "EXTERNAL",
          productId: null,
          repairProductId: repairProduct.id,
          productCode: repairProduct.product_code,
          productName: repairProduct.part_name,
          costPrice: repairProduct.cost_price,
          unitPrice: repairProduct.selling_price,
          quantity,
        };
      }

      return {
        partType: "EXTERNAL",
        productId: null,
        repairProductId: null,
        productCode: "",
        productName: part.productName!.trim(),
        costPrice: 0,
        unitPrice: part.unitPrice!,
        quantity: 1,
      };
    });

    const partsSubtotal = selectedParts.reduce(
      (total, part) => total + part.unitPrice * part.quantity,
      0
    );

    if (!Number.isFinite(partsSubtotal)) {
      throw new Error("Invalid replacement items total.");
    }

    const grossTotal =
  repairCharge + itemsSubtotal + partsSubtotal;

    if (!Number.isFinite(grossTotal) || grossTotal <= 0) {
      throw new Error("Bill total must be greater than zero.");
    }

    const discountAmount = input.discountAmount;

    if (discountAmount >= grossTotal) {
      throw new Error("Discount cannot equal or exceed the bill total.");
    }

    const totalAmount = grossTotal - discountAmount;

    if (
      input.paymentMethod !== "CASH" &&
      input.initialPayment > totalAmount
    ) {
      throw new Error("Advance payment cannot exceed the bill total.");
    }

    const billId = randomUUID();

    const nextBillNumber = (
      db.prepare(`
        SELECT COALESCE(
          MAX(CAST(SUBSTR(bill_number, 4) AS INTEGER)),
          0
        ) + 1 AS next_number
        FROM repair_bills
      `).get() as { next_number: number }
    ).next_number;

    const billNumber = `RB-${String(nextBillNumber).padStart(4, "0")}`;

    db.prepare(`
      INSERT INTO repair_bills (
        id,
        bill_number,
        repair_id,
        repair_charge,
        total_amount,
        discount_amount,
        created_by_user_id,
        customer_name,
        customer_phone,
        device,
        issue,
        repair_status
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      billId,
      billNumber,
      repairId,
      repairCharge,
      totalAmount,
      discountAmount,
      userId,
      customerName.trim(),
      customerPhone.trim(),
      device.trim(),
      issue.trim(),
      repairStatus
    );

    const insertItem = db.prepare(`
      INSERT INTO repair_bill_items (
        id,
        bill_id,
        product_id,
        product_code,
        product_name,
        unit_price,
        quantity,
        line_total,
        cost_price_at_sale
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const insertPart = db.prepare(`
      INSERT INTO repair_bill_parts (
        id,
        bill_id,
        part_type,
        product_id,
        repair_product_id,
        product_code,
        product_name,
        cost_price_at_sale,
        unit_price,
        quantity,
        line_total
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const updateStock = db.prepare(`
      UPDATE products
      SET
        stock_quantity = stock_quantity - ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND deleted_at IS NULL
        AND stock_quantity >= ?
    `);

    for (const item of selectedProducts) {
      const lineTotal = item.unitPrice * item.quantity;

      const stockResult = updateStock.run(
        item.quantity,
        item.productId,
        item.quantity
      );

      if (stockResult.changes !== 1) {
        throw new Error(
          `Insufficient stock for ${item.productName}. Please refresh and try again.`
        );
      }

      insertItem.run(
        randomUUID(),
        billId,
        item.productId,
        item.productCode,
        item.productName,
        item.unitPrice,
        item.quantity,
        lineTotal,
        item.costPrice
      );
    }

    const updateRepairProductStock = db.prepare(`
      UPDATE repair_products
      SET
        stock_quantity = stock_quantity - ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND deleted_at IS NULL
        AND stock_quantity >= ?
    `);

    for (const part of selectedParts) {
      const lineTotal = part.unitPrice * part.quantity;

      if (!Number.isFinite(lineTotal)) {
        throw new Error("Invalid replacement item price.");
      }

      if (part.repairProductId) {
        const stockResult = updateRepairProductStock.run(
          part.quantity,
          part.repairProductId,
          part.quantity
        );

        if (stockResult.changes !== 1) {
          throw new Error(
            `Insufficient stock for ${part.productName}. Please refresh and try again.`
          );
        }
      }

      insertPart.run(
        randomUUID(),
        billId,
        part.partType,
        part.productId,
        part.repairProductId,
        part.productCode,
        part.productName,
        part.costPrice,
        part.unitPrice,
        part.quantity,
        lineTotal
      );
    }

    if (input.initialPayment > 0) {
      const receivedAmount = input.initialPayment;
      const appliedAmount =
        input.paymentMethod === "CASH"
          ? Math.min(receivedAmount, totalAmount)
          : receivedAmount;
      const changeAmount = Math.max(0, receivedAmount - appliedAmount);

      db.prepare(`
        INSERT INTO repair_bill_payments (
          id,
          bill_id,
          amount,
          received_amount,
          change_amount,
          payment_method,
          received_by_user_id
        )
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        randomUUID(),
        billId,
        appliedAmount,
        receivedAmount,
        changeAmount,
        input.paymentMethod,
        userId
      );
    }

    return billId;
  });

  const billId = createBillTransaction();
  const row = getBillRow(billId);

  if (!row) {
    throw new Error("Could not retrieve the created repair bill.");
  }

  return mapBill(row, userId, isOwner);
}


// Owner and Employee can receive payments for any active repair bill.
export function addRepairBillPayment(
  billId: string,
  amount: number,
  paymentMethod: PaymentMethod,
  userId: string,
  isOwner: boolean
): RepairBillRecord {
  validateAmount(amount, "payment amount");

  if (amount <= 0) {
    throw new Error("Payment amount must be greater than zero.");
  }

  if (!["CASH", "CARD", "BANK_TRANSFER", "OTHER"].includes(paymentMethod)) {
    throw new Error("Invalid payment method.");
  }

  const db = getDatabase();

  const addPaymentTransaction = db.transaction(() => {
    const bill = getBillRow(billId);

    if (!bill) {
      throw new Error("Repair bill not found.");
    }

    if (bill.deleted_at !== null) {
      throw new Error("Cannot add payment to a deleted repair bill.");
    }



    const balance = bill.total_amount - bill.paid_amount;

    if (balance <= 0) {
      throw new Error("This repair bill is already fully paid.");
    }

    if (paymentMethod !== "CASH" && amount > balance) {
      throw new Error("Payment cannot exceed the remaining balance.");
    }

    const appliedAmount =
      paymentMethod === "CASH" ? Math.min(amount, balance) : amount;
    const changeAmount = Math.max(0, amount - appliedAmount);

    db.prepare(`
      INSERT INTO repair_bill_payments (
        id,
        bill_id,
        amount,
        received_amount,
        change_amount,
        payment_method,
        received_by_user_id
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(
      randomUUID(),
      billId,
      appliedAmount,
      amount,
      changeAmount,
      paymentMethod,
      userId
    );

    db.prepare(`
      UPDATE repair_bills
      SET updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(billId);
  });

  addPaymentTransaction();

  const row = getBillRow(billId);

  if (!row) {
    throw new Error("Could not retrieve the updated repair bill.");
  }

  return mapBill(row, userId, isOwner);
}

// Owner-only soft delete.
// Payment history and the related repair record are preserved.
export function deleteRepairBill(
  billId: string,
  deletedByUserId: string
): void {
  if (!billId.trim()) {
    throw new Error("Invalid repair bill ID.");
  }

  if (!deletedByUserId.trim()) {
    throw new Error("Invalid user ID.");
  }

  const db = getDatabase();

  const deleteBillTransaction = db.transaction(() => {
    const bill = db
      .prepare(`
        SELECT id, deleted_at
        FROM repair_bills
        WHERE id = ?
      `)
      .get(billId) as
      | { id: string; deleted_at: string | null }
      | undefined;

    if (!bill) {
      throw new Error("Repair bill not found.");
    }

    if (bill.deleted_at !== null) {
      throw new Error("This repair bill has already been deleted.");
    }

    const result = db.prepare(`
      UPDATE repair_bills
      SET
        deleted_at = CURRENT_TIMESTAMP,
        deleted_by_user_id = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND deleted_at IS NULL
    `).run(deletedByUserId, billId);

    if (result.changes !== 1) {
      throw new Error("Could not delete the repair bill.");
    }

    // Restore repair product stock from the deleted bill.
    const repairParts = db.prepare(`
      SELECT
        repair_product_id,
        SUM(quantity) AS quantity
      FROM repair_bill_parts
      WHERE bill_id = ?
        AND repair_product_id IS NOT NULL
      GROUP BY repair_product_id
    `).all(billId) as {
      repair_product_id: string;
      quantity: number;
    }[];

    const restoreRepairProductStock = db.prepare(`
      UPDATE repair_products
      SET
        stock_quantity = stock_quantity + ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);

    for (const part of repairParts) {
      if (!Number.isSafeInteger(part.quantity) || part.quantity <= 0) {
        throw new Error("Invalid repair product restoration quantity.");
      }

      const stockResult = restoreRepairProductStock.run(
        part.quantity,
        part.repair_product_id
      );

      if (stockResult.changes !== 1) {
        throw new Error("Could not restore repair product stock.");
      }
    }
  });

  deleteBillTransaction();
}




// Owner-only Repair Billing sales summary.
export type RepairBillSummary = {
  totalBills: number;
  totalSales: number;
  collectedAmount: number;
  outstandingBalance: number;
  partsCost: number;
  totalCost: number;
  profit: number;
};

function isValidRepairSummaryDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

export function getRepairBillSummary(
  startDate: string,
  endDate: string
): RepairBillSummary {
  if (
    !isValidRepairSummaryDate(startDate) ||
    !isValidRepairSummaryDate(endDate) ||
    startDate > endDate
  ) {
    throw new Error("Invalid summary date range.");
  }

  const db = getDatabase();

  const bills = db.prepare(`
    SELECT
      COUNT(*) AS total_bills,
      COALESCE(SUM(b.total_amount), 0) AS total_sales,
      COALESCE(SUM(
        COALESCE((
          SELECT SUM(i.cost_price_at_sale * i.quantity)
          FROM repair_bill_items i
          WHERE i.bill_id = b.id
        ), 0) +
        COALESCE((
          SELECT SUM(rp.cost_price_at_sale * rp.quantity)
          FROM repair_bill_parts rp
          WHERE rp.bill_id = b.id
        ), 0)
      ), 0) AS parts_cost,
      COALESCE(
        SUM(
          CASE
            WHEN b.total_amount - COALESCE(paid.paid_amount, 0) > 0
            THEN b.total_amount - COALESCE(paid.paid_amount, 0)
            ELSE 0
          END
        ),
        0
      ) AS outstanding_balance
    FROM repair_bills b
    LEFT JOIN (
      SELECT
        bill_id,
        SUM(amount) AS paid_amount
      FROM repair_bill_payments
      GROUP BY bill_id
    ) paid ON paid.bill_id = b.id
    WHERE b.deleted_at IS NULL
      AND date(b.created_at, 'localtime') >= ?
      AND date(b.created_at, 'localtime') <= ?
  `).get(startDate, endDate) as {
    total_bills: number;
    total_sales: number;
    parts_cost: number;
    outstanding_balance: number;
  };

  const payments = db.prepare(`
    SELECT
      COALESCE(SUM(p.amount), 0) AS collected_amount
    FROM repair_bill_payments p
    INNER JOIN repair_bills b
      ON b.id = p.bill_id
    WHERE b.deleted_at IS NULL
      AND date(p.created_at, 'localtime') >= ?
      AND date(p.created_at, 'localtime') <= ?
  `).get(startDate, endDate) as {
    collected_amount: number;
  };

  const partsCost = bills.parts_cost;
  const totalCost = partsCost;

  return {
    totalBills: bills.total_bills,
    totalSales: bills.total_sales,
    collectedAmount: payments.collected_amount,
    outstandingBalance: bills.outstanding_balance,
    partsCost,
    totalCost,
    profit: bills.total_sales - totalCost,
  };
}
