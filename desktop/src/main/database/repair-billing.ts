
import { randomUUID } from "node:crypto";
import { getDatabase } from "./database";

export type PaymentMethod =
  | "CASH"
  | "CARD"
  | "BANK_TRANSFER"
  | "OTHER";

export type RepairBillInput = {
  repairId: string;
  totalAmount: number;
  initialPayment: number;
  paymentMethod?: PaymentMethod;
};

export type RepairBillPayment = {
  id: string;
  amount: number;
  paymentMethod: PaymentMethod;
  receivedByUserId: string;
  createdAt: string;
};

export type RepairBillRecord = {
  id: string;
  billNumber: string;
  repairId: string;
  totalAmount: number;
  discountAmount: number;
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
    | "COMPLETED";
  payments: RepairBillPayment[];
};

type BillRow = {
  id: string;
  bill_number: string;
  repair_id: string;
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
  // This amount includes every payment, including payments
  // received by other employees.
  const paidAmount = Number(row.paid_amount || 0);
  const balanceDue = Math.max(0, row.total_amount - paidAmount);

  let paymentStatus: RepairBillRecord["paymentStatus"] = "UNPAID";

  if (paidAmount > 0 && balanceDue > 0) {
    paymentStatus = "PARTIALLY_PAID";
  } else if (balanceDue <= 0) {
    paymentStatus = "PAID";
  }

  return {
    id: row.id,
    billNumber: row.bill_number,
    repairId: row.repair_id,
    totalAmount: row.total_amount,
    discountAmount: isOwner ? row.discount_amount : 0,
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

function getBillRow(billId: string): BillRow | undefined {
  return getDatabase()
    .prepare(`
      SELECT
        b.*,
        r.customer_name,
        r.customer_phone,
        r.device,
        r.issue,
        r.status AS repair_status,
        COALESCE(
          (
            SELECT SUM(p.amount)
            FROM repair_bill_payments p
            WHERE p.bill_id = b.id
          ),
          0
        ) AS paid_amount
      FROM repair_bills b
      INNER JOIN repairs r ON r.id = b.repair_id
      WHERE b.id = ?
    `)
    .get(billId) as BillRow | undefined;
}

// Owner can view all active repair bills.
// Employee can view only active bills created by themselves.
export function listRepairBills(
  userId: string,
  isOwner: boolean
): RepairBillRecord[] {
  const query = `
    SELECT
      b.*,
      r.customer_name,
      r.customer_phone,
      r.device,
      r.issue,
      r.status AS repair_status,
      COALESCE(
        (
          SELECT SUM(p.amount)
          FROM repair_bill_payments p
          WHERE p.bill_id = b.id
        ),
        0
      ) AS paid_amount
    FROM repair_bills b
    INNER JOIN repairs r ON r.id = b.repair_id
    WHERE b.deleted_at IS NULL
    ${isOwner ? "" : "AND b.created_by_user_id = ?"}
    ORDER BY b.created_at DESC
  `;

  const statement = getDatabase().prepare(query);

  const rows = (
    isOwner
      ? statement.all()
      : statement.all(userId)
  ) as BillRow[];

  return rows.map((row) => mapBill(row, userId, isOwner));
}

export function createRepairBill(
  input: RepairBillInput,
  userId: string,
  isOwner: boolean
): RepairBillRecord {
  validateAmount(input.totalAmount, "total amount");
  validateAmount(input.initialPayment, "initial payment");

  if (input.totalAmount <= 0) {
    throw new Error("Bill total must be greater than zero.");
  }

  const employeeAutoDiscount =
    !isOwner &&
    input.initialPayment > 0 &&
    input.totalAmount > 200
      ? 200
      : 0;

  const discountAmount = employeeAutoDiscount;
  const totalAmount = input.totalAmount - discountAmount;

  if (input.initialPayment > totalAmount) {
    throw new Error("Advance payment cannot exceed the bill total.");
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
    const repair = db
      .prepare("SELECT id, status FROM repairs WHERE id = ?")
      .get(input.repairId) as { id: string; status: string } | undefined;

    if (!repair) {
      throw new Error("Repair record not found.");
    }

    if (repair.status !== "COMPLETED") {
      throw new Error("Only completed repairs can be billed.");
    }

    const existingBill = db
      .prepare("SELECT id FROM repair_bills WHERE repair_id = ?")
      .get(input.repairId);

    if (existingBill) {
      throw new Error("A bill already exists for this repair.");
    }

    const billId = randomUUID();
    const billNumber = `RB-${Date.now()}`;

    db.prepare(`
      INSERT INTO repair_bills (
        id,
        bill_number,
        repair_id,
        total_amount,
        discount_amount,
        created_by_user_id
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(
      billId,
      billNumber,
      input.repairId,
      totalAmount,
      discountAmount,
      userId
    );

    if (input.initialPayment > 0) {
      db.prepare(`
        INSERT INTO repair_bill_payments (
          id,
          bill_id,
          amount,
          payment_method,
          received_by_user_id
        )
        VALUES (?, ?, ?, ?, ?)
      `).run(
        randomUUID(),
        billId,
        input.initialPayment,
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

// Employee can receive payments only for their own bills.
// Owner can receive payments for any active bill.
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

    if (!isOwner && bill.created_by_user_id !== userId) {
      throw new Error(
        "You can only receive payments for your own bills."
      );
    }

    let currentTotal = bill.total_amount;

    const paymentCount = db.prepare(`
      SELECT COUNT(*) AS payment_count
      FROM repair_bill_payments
      WHERE bill_id = ?
    `).get(billId) as { payment_count: number };

    if (
      !isOwner &&
      paymentCount.payment_count === 0 &&
      bill.total_amount > 200
    ) {
      db.prepare(`
        UPDATE repair_bills
        SET
          discount_amount = discount_amount + 200,
          total_amount = total_amount - 200,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(billId);

      currentTotal -= 200;
    }

    const balance = currentTotal - bill.paid_amount;

    if (balance <= 0) {
      throw new Error("This repair bill is already fully paid.");
    }

    if (amount > balance) {
      throw new Error("Payment cannot exceed the remaining balance.");
    }

    db.prepare(`
      INSERT INTO repair_bill_payments (
        id,
        bill_id,
        amount,
        payment_method,
        received_by_user_id
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(
      randomUUID(),
      billId,
      amount,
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
  });

  deleteBillTransaction();
}



