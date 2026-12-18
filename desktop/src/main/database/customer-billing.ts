
import { randomUUID } from "node:crypto";
import { getDatabase } from "./database";

export type CustomerPaymentMethod =
  | "CASH"
  | "CARD"
  | "BANK_TRANSFER"
  | "OTHER";

export type CustomerBillInput = {
  customerName: string;
  customerPhone: string;
  items: {
    productId: string;
    quantity: number;
  }[];
  discountAmount: number;
  initialPayment: number;
  paymentMethod?: CustomerPaymentMethod;
};

export type CustomerBillItem = {
  id: string;
  productId: string;
  productCode: string;
  productName: string;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
};

export type CustomerBillPayment = {
  id: string;
  amount: number;
  receivedAmount: number;
  changeAmount: number;
  paymentMethod: CustomerPaymentMethod;
  receivedByUserId: string;
  createdAt: string;
};

export type CustomerBillRecord = {
  id: string;
  billNumber: string;
  customerName: string;
  customerPhone: string;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  paidAmount: number;
  balanceDue: number;
  paymentStatus: "UNPAID" | "PARTIALLY_PAID" | "PAID";
  createdByUserId: string;
  createdAt: string;
  updatedAt: string;
  items: CustomerBillItem[];
  payments: CustomerBillPayment[];
};

type BillRow = {
  id: string;
  bill_number: string;
  customer_name: string;
  customer_phone: string;
  subtotal: number;
  discount_amount: number;
  total_amount: number;
  created_by_user_id: string;
  created_at: string;
  updated_at: string;
  paid_amount: number;
  deleted_at: string | null;
};

type ItemRow = {
  id: string;
  product_id: string;
  product_code: string;
  product_name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
};

type PaymentRow = {
  id: string;
  amount: number;
  received_amount: number;
  change_amount: number;
  payment_method: CustomerPaymentMethod;
  received_by_user_id: string;
  received_by_username: string | null;
  received_by_role: "OWNER" | "EMPLOYEE" | null;
  created_at: string;
};

type ProductSaleRow = {
  id: string;
  product_code: string;
  name: string;
  selling_price: number;
  cost_price: number;
  stock_quantity: number;
};

function validateAmount(amount: number, fieldName: string) {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error(`Invalid ${fieldName}.`);
  }
}

function isValidPaymentMethod(
  method: string
): method is CustomerPaymentMethod {
  return ["CASH", "CARD", "BANK_TRANSFER", "OTHER"].includes(method);
}

function getBillRow(billId: string): BillRow | undefined {
  return getDatabase()
    .prepare(`
      SELECT
        b.*,
        COALESCE(
          (
            SELECT SUM(p.amount)
            FROM customer_bill_payments p
            WHERE p.bill_id = b.id
          ),
          0
        ) AS paid_amount
      FROM customer_bills b
      WHERE b.id = ?
    `)
    .get(billId) as BillRow | undefined;
}

function getBillItems(billId: string): CustomerBillItem[] {
  const rows = getDatabase()
    .prepare(`
      SELECT *
      FROM customer_bill_items
      WHERE bill_id = ?
      ORDER BY rowid ASC
    `)
    .all(billId) as ItemRow[];

  return rows.map((row) => ({
    id: row.id,
    productId: row.product_id,
    productCode: row.product_code,
    productName: row.product_name,
    unitPrice: row.unit_price,
    quantity: row.quantity,
    lineTotal: row.line_total,
  }));
}

function getBillPayments(
  billId: string,
  userId: string,
  isOwner: boolean
): CustomerBillPayment[] {
  const rows = isOwner
    ? (getDatabase()
        .prepare(`
          SELECT
            p.*,
            u.username AS received_by_username,
            u.role AS received_by_role
          FROM customer_bill_payments p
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
          FROM customer_bill_payments p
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
): CustomerBillRecord {
  const paidAmount = Number(row.paid_amount || 0);
  const balanceDue = Math.max(0, row.total_amount - paidAmount);

  let paymentStatus: CustomerBillRecord["paymentStatus"] = "UNPAID";

  if (paidAmount > 0 && balanceDue > 0) {
    paymentStatus = "PARTIALLY_PAID";
  } else if (balanceDue <= 0) {
    paymentStatus = "PAID";
  }

  return {
    id: row.id,
    billNumber: row.bill_number,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    subtotal: row.subtotal,
    discountAmount: isOwner || row.created_by_user_id === userId ? row.discount_amount : 0,
    totalAmount: row.total_amount,
    paidAmount,
    balanceDue,
    paymentStatus,
    createdByUserId: row.created_by_user_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    items: getBillItems(row.id),
    payments: getBillPayments(row.id, userId, isOwner),
  };
}

export function listCustomerBills(
  userId: string,
  isOwner: boolean
): CustomerBillRecord[] {
  const rows = isOwner
    ? getDatabase()
        .prepare(`
          SELECT
            b.*,
            COALESCE(
              (
                SELECT SUM(p.amount)
                FROM customer_bill_payments p
                WHERE p.bill_id = b.id
              ),
              0
            ) AS paid_amount
          FROM customer_bills b
          WHERE b.deleted_at IS NULL
          ORDER BY b.created_at DESC
        `)
        .all() as BillRow[]
    : getDatabase()
        .prepare(`
          SELECT
            b.*,
            COALESCE(
              (
                SELECT SUM(p.amount)
                FROM customer_bill_payments p
                WHERE p.bill_id = b.id
              ),
              0
            ) AS paid_amount
          FROM customer_bills b
          WHERE b.created_by_user_id = ?
            AND b.deleted_at IS NULL
          ORDER BY b.created_at DESC
        `)
        .all(userId) as BillRow[];

  return rows.map((row) => mapBill(row, userId, isOwner));
}

export function createCustomerBill(
  input: CustomerBillInput,
  userId: string,
  isOwner: boolean
): CustomerBillRecord {
  const customerName = input.customerName?.trim();
  const customerPhone = input.customerPhone?.trim() ?? "";

  if (!customerName || customerName.length > 150) {
    throw new Error("Please enter a valid customer name.");
  }

  if (customerPhone.length > 30) {
    throw new Error("Customer phone number is too long.");
  }

  validateAmount(input.discountAmount, "discount amount");
  validateAmount(input.initialPayment, "initial payment");

  if (
    !isOwner &&
    ![0, 200, 300, 400, 500].includes(input.discountAmount)
  ) {
    throw new Error("Please select a valid employee discount.");
  }

  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error("Please add at least one product.");
  }

  if (
    input.initialPayment > 0 &&
    !isValidPaymentMethod(input.paymentMethod ?? "")
  ) {
    throw new Error("Please select a valid payment method.");
  }

  // Combine duplicate product entries before processing.
  const quantities = new Map<string, number>();

  for (const item of input.items) {
    if (
      typeof item.productId !== "string" ||
      !item.productId.trim() ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity <= 0
    ) {
      throw new Error("Invalid product or quantity.");
    }

    const nextQuantity =
      (quantities.get(item.productId) ?? 0) + item.quantity;

    if (!Number.isSafeInteger(nextQuantity)) {
      throw new Error("Invalid total product quantity.");
    }

    quantities.set(item.productId, nextQuantity);
  }

  const db = getDatabase();

  const createTransaction = db.transaction(() => {
    const billItems: {
      product: ProductSaleRow;
      quantity: number;
      lineTotal: number;
    }[] = [];

    let subtotal = 0;

    for (const [productId, quantity] of quantities) {
      const product = db
        .prepare(`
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
        `)
        .get(productId) as ProductSaleRow | undefined;

      if (!product) {
        throw new Error("A selected product could not be found.");
      }

      if (product.stock_quantity < quantity) {
        throw new Error(
          `Insufficient stock for ${product.name}. Available: ${product.stock_quantity}.`
        );
      }

      const lineTotal = product.selling_price * quantity;

      if (!Number.isFinite(lineTotal)) {
        throw new Error("Invalid product total.");
      }

      subtotal += lineTotal;

      billItems.push({
        product,
        quantity,
        lineTotal,
      });
    }

    if (!Number.isFinite(subtotal) || subtotal <= 0) {
      throw new Error("Bill subtotal must be greater than zero.");
    }

    if (input.discountAmount > subtotal) {
      throw new Error("Discount cannot exceed the subtotal.");
    }

    const finalDiscountAmount = input.discountAmount;

    const totalAmount = subtotal - finalDiscountAmount;

    if (!Number.isFinite(totalAmount) || totalAmount <= 0) {
      throw new Error("Bill total must be greater than zero.");
    }

    if (
      input.paymentMethod !== "CASH" &&
      input.initialPayment > totalAmount
    ) {
      throw new Error("Initial payment cannot exceed the bill total.");
    }

    const sequence = db
      .prepare(`
        SELECT next_number
        FROM bill_number_sequences
        WHERE bill_type = 'CUSTOMER'
      `)
      .get() as { next_number: number } | undefined;

    if (!sequence || !Number.isSafeInteger(sequence.next_number) || sequence.next_number < 1) {
      throw new Error("Customer bill number sequence is not initialized correctly.");
    }

    const sequenceUpdate = db.prepare(`
      UPDATE bill_number_sequences
      SET next_number = next_number + 1
      WHERE bill_type = 'CUSTOMER'
        AND next_number = ?
    `).run(sequence.next_number);

    if (sequenceUpdate.changes !== 1) {
      throw new Error("Could not allocate the next customer bill number.");
    }

    const billId = randomUUID();
    const billNumber = `CB-${String(sequence.next_number).padStart(4, "0")}`;

    db.prepare(`
      INSERT INTO customer_bills (
        id,
        bill_number,
        customer_name,
        customer_phone,
        subtotal,
        discount_amount,
        total_amount,
        created_by_user_id
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      billId,
      billNumber,
      customerName,
      customerPhone,
      subtotal,
      finalDiscountAmount,
      totalAmount,
      userId
    );

    const insertItem = db.prepare(`
      INSERT INTO customer_bill_items (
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

    const decrementStock = db.prepare(`
      UPDATE products
      SET
        stock_quantity = stock_quantity - ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND stock_quantity >= ?
    `);

    for (const item of billItems) {
      insertItem.run(
        randomUUID(),
        billId,
        item.product.id,
        item.product.product_code,
        item.product.name,
        item.product.selling_price,
        item.quantity,
        item.lineTotal,
        item.product.cost_price
      );

      const stockResult = decrementStock.run(
        item.quantity,
        item.product.id,
        item.quantity
      );

      if (stockResult.changes !== 1) {
        throw new Error(
          `Stock changed while processing ${item.product.name}. Please try again.`
        );
      }
    }

    if (input.initialPayment > 0) {
      const receivedAmount = input.initialPayment;
      const appliedAmount =
        input.paymentMethod === "CASH"
          ? Math.min(receivedAmount, totalAmount)
          : receivedAmount;
      const changeAmount = Math.max(0, receivedAmount - appliedAmount);

      db.prepare(`
        INSERT INTO customer_bill_payments (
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

  const billId = createTransaction.immediate();
  const row = getBillRow(billId);

  if (!row) {
    throw new Error("Could not retrieve the created customer bill.");
  }

  return mapBill(row, userId, isOwner);
}

export function addCustomerBillPayment(
  billId: string,
  amount: number,
  paymentMethod: CustomerPaymentMethod,
  userId: string,
  isOwner: boolean
): CustomerBillRecord {
  validateAmount(amount, "payment amount");

  if (amount <= 0) {
    throw new Error("Payment amount must be greater than zero.");
  }

  if (!isValidPaymentMethod(paymentMethod)) {
    throw new Error("Invalid payment method.");
  }

  const db = getDatabase();

  const addPaymentTransaction = db.transaction(() => {
    const bill = getBillRow(billId);

    if (!bill) {
      throw new Error("Customer bill not found.");
    }

    if (bill.deleted_at) {
      throw new Error(
        "This bill has been deleted and cannot receive payments."
      );
    }

    if (!isOwner && bill.created_by_user_id !== userId) {
      throw new Error("You can only receive payments for your own bills.");
    }

    const balance = bill.total_amount - bill.paid_amount;

    if (balance <= 0) {
      throw new Error("This bill has already been fully paid.");
    }

    if (
      paymentMethod !== "CASH" &&
      amount > balance + 0.000001
    ) {
      throw new Error("Payment cannot exceed the remaining balance.");
    }

    const appliedAmount =
      paymentMethod === "CASH" ? Math.min(amount, balance) : amount;
    const changeAmount = Math.max(0, amount - appliedAmount);

    db.prepare(`
      INSERT INTO customer_bill_payments (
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
      UPDATE customer_bills
      SET updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(billId);
  });

  addPaymentTransaction();

  const row = getBillRow(billId);

  if (!row) {
    throw new Error("Could not retrieve the updated customer bill.");
  }

  return mapBill(row, userId, isOwner);
}

export function deleteCustomerBill(
  billId: string,
  deletedByUserId: string
): void {
  if (typeof billId !== "string" || !billId.trim()) {
    throw new Error("Invalid customer bill ID.");
  }

  if (
    typeof deletedByUserId !== "string" ||
    !deletedByUserId.trim()
  ) {
    throw new Error("Invalid user ID.");
  }

  const db = getDatabase();

  const deleteTransaction = db.transaction(() => {
    // Verify that the bill exists and has not already been deleted.
    const bill = db
      .prepare(`
        SELECT id, deleted_at
        FROM customer_bills
        WHERE id = ?
      `)
      .get(billId) as
      | { id: string; deleted_at: string | null }
      | undefined;

    if (!bill) {
      throw new Error("Customer bill not found.");
    }

    if (bill.deleted_at) {
      throw new Error("This bill has already been deleted.");
    }

    // Preserve payment history and bill items.
    // Restore purchased quantities exactly once.
    const items = db
      .prepare(`
        SELECT product_id, quantity
        FROM customer_bill_items
        WHERE bill_id = ?
      `)
      .all(billId) as {
        product_id: string;
        quantity: number;
      }[];

    const quantities = new Map<string, number>();

    for (const item of items) {
      if (
        !Number.isSafeInteger(item.quantity) ||
        item.quantity <= 0
      ) {
        throw new Error("Invalid bill item quantity.");
      }

      const nextQuantity =
        (quantities.get(item.product_id) ?? 0) + item.quantity;

      if (!Number.isSafeInteger(nextQuantity)) {
        throw new Error("Invalid total product quantity.");
      }

      quantities.set(item.product_id, nextQuantity);
    }

    const restoreStock = db.prepare(`
      UPDATE products
      SET
        stock_quantity = stock_quantity + ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `);

    for (const [productId, quantity] of quantities) {
      const result = restoreStock.run(quantity, productId);

      if (result.changes !== 1) {
        throw new Error(
          "Could not restore product stock. The bill was not deleted."
        );
      }
    }

    // Soft-delete the bill. Payment and item records remain intact.
    const result = db
      .prepare(`
        UPDATE customer_bills
        SET
          deleted_at = CURRENT_TIMESTAMP,
          deleted_by_user_id = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND deleted_at IS NULL
      `)
      .run(deletedByUserId, billId);

    if (result.changes !== 1) {
      throw new Error("Could not delete the customer bill.");
    }
  });

  deleteTransaction.immediate();
}

// Product sales summary for the Owner Products page.
export type ProductSalesSummary = {
  currentStockCostValue: number;
  soldProductsCost: number;
  soldProductsSellingValue: number;
  grossProfit: number;
  unavailableCostSalesValue: number;
  unavailableCostItemCount: number;
  knownCostItemCount: number;
  totalSoldItemCount: number;
  costDataComplete: boolean;
};

function isValidSummaryDate(value: string): boolean {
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

export function getProductSalesSummary(
  startDate: string,
  endDate: string
): ProductSalesSummary {
  if (
    !isValidSummaryDate(startDate) ||
    !isValidSummaryDate(endDate) ||
    startDate > endDate
  ) {
    throw new Error("Invalid summary date range.");
  }

  const db = getDatabase();

  const stock = db.prepare(`
    SELECT COALESCE(
      SUM(cost_price * stock_quantity),
      0
    ) AS current_stock_cost_value
    FROM products
    WHERE deleted_at IS NULL
  `).get() as {
    current_stock_cost_value: number;
  };

  const sales = db.prepare(`
    WITH sale_lines AS (
      SELECT
        i.quantity,
        i.cost_price_at_sale,
        CASE
          WHEN b.subtotal > 0 THEN
            i.line_total -
            (i.line_total * b.discount_amount / b.subtotal)
          ELSE i.line_total
        END AS net_line_revenue
      FROM customer_bills b
      INNER JOIN customer_bill_items i
        ON i.bill_id = b.id
      WHERE b.deleted_at IS NULL
        AND date(b.created_at, 'localtime') >= ?
        AND date(b.created_at, 'localtime') <= ?
    )
    SELECT
      COALESCE(SUM(net_line_revenue), 0)
        AS sold_products_selling_value,

      COALESCE(SUM(
        CASE
          WHEN cost_price_at_sale IS NOT NULL
          THEN quantity * cost_price_at_sale
          ELSE 0
        END
      ), 0) AS sold_products_cost,

      COALESCE(SUM(
        CASE
          WHEN cost_price_at_sale IS NOT NULL
          THEN net_line_revenue -
               (quantity * cost_price_at_sale)
          ELSE 0
        END
      ), 0) AS gross_profit,

      COALESCE(SUM(
        CASE
          WHEN cost_price_at_sale IS NULL
          THEN net_line_revenue
          ELSE 0
        END
      ), 0) AS unavailable_cost_sales_value,

      COUNT(
        CASE WHEN cost_price_at_sale IS NULL THEN 1 END
      ) AS unavailable_cost_item_count,

      COUNT(
        CASE WHEN cost_price_at_sale IS NOT NULL THEN 1 END
      ) AS known_cost_item_count,

      COUNT(*) AS total_sold_item_count

    FROM sale_lines
  `).get(startDate, endDate) as {
    sold_products_selling_value: number;
    sold_products_cost: number;
    gross_profit: number;
    unavailable_cost_sales_value: number;
    unavailable_cost_item_count: number;
    known_cost_item_count: number;
    total_sold_item_count: number;
  };

  return {
    currentStockCostValue: stock.current_stock_cost_value,
    soldProductsCost: sales.sold_products_cost,
    soldProductsSellingValue: sales.sold_products_selling_value,
    grossProfit: sales.gross_profit,
    unavailableCostSalesValue: sales.unavailable_cost_sales_value,
    unavailableCostItemCount: sales.unavailable_cost_item_count,
    knownCostItemCount: sales.known_cost_item_count,
    totalSoldItemCount: sales.total_sold_item_count,
    costDataComplete: sales.unavailable_cost_item_count === 0,
  };
}
export type CustomerBillSummary = {
  totalBills: number;
  totalSales: number;
  collectedAmount: number;
  outstandingBalance: number;
};

export function getCustomerBillSummary(
  startDate: string,
  endDate: string
): CustomerBillSummary {
  if (
    !isValidSummaryDate(startDate) ||
    !isValidSummaryDate(endDate) ||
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
        b.total_amount - COALESCE(
          (
            SELECT SUM(p.amount)
            FROM customer_bill_payments p
            WHERE p.bill_id = b.id
          ),
          0
        )
      ), 0) AS outstanding_balance
    FROM customer_bills b
    WHERE b.deleted_at IS NULL
      AND date(b.created_at, 'localtime') >= ?
      AND date(b.created_at, 'localtime') <= ?
  `).get(startDate, endDate) as {
    total_bills: number;
    total_sales: number;
    outstanding_balance: number;
  };

  const payments = db.prepare(`
    SELECT
      COALESCE(SUM(p.amount), 0) AS collected_amount
    FROM customer_bill_payments p
    INNER JOIN customer_bills b
      ON b.id = p.bill_id
    WHERE b.deleted_at IS NULL
      AND date(p.created_at, 'localtime') >= ?
      AND date(p.created_at, 'localtime') <= ?
  `).get(startDate, endDate) as {
    collected_amount: number;
  };

  return {
    totalBills: bills.total_bills,
    totalSales: bills.total_sales,
    collectedAmount: payments.collected_amount,
    outstandingBalance: bills.outstanding_balance,
  };
}