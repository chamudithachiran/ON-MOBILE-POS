
import { randomUUID } from "node:crypto";
import { getDatabase } from "./database";

export type RepairStatus =
  | "RECEIVED"
  | "REPAIRING"
  | "WAITING FOR PARTS"
  | "COMPLETED";

export type RepairPaymentMethod =
  | "CASH"
  | "CARD"
  | "BANK_TRANSFER"
  | "OTHER";

export type RepairInput = {
  customerName: string;
  customerPhone: string;
  device: string;
  issue: string;
  estimatedCost: number;
};

export type RepairAdvancePaymentInput = {
  amount: number;
  paymentMethod: RepairPaymentMethod;
};

export type RepairAdvancePaymentRecord = {
  id: string;
  repairId: string;
  amount: number;
  paymentMethod: RepairPaymentMethod;
  receivedByUserId: string;
  createdAt: string;
};

export type RepairRecord = {
  id: string;
  customerName: string;
  customerPhone: string;
  device: string;
  issue: string;
  estimatedCost: number;
  status: RepairStatus;
  createdAt: string;
  updatedAt: string;
};

type RepairRow = {
  id: string;
  customer_name: string;
  customer_phone: string;
  device: string;
  issue: string;
  estimated_cost: number;
  status: RepairStatus;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
};

type RepairAdvancePaymentRow = {
  id: string;
  repair_id: string;
  amount: number;
  payment_method: RepairPaymentMethod;
  received_by_user_id: string;
  created_at: string;
};

function mapRepair(row: RepairRow): RepairRecord {
  return {
    id: row.id,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    device: row.device,
    issue: row.issue,
    estimatedCost: row.estimated_cost,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapAdvancePayment(
  row: RepairAdvancePaymentRow
): RepairAdvancePaymentRecord {
  return {
    id: row.id,
    repairId: row.repair_id,
    amount: row.amount,
    paymentMethod: row.payment_method,
    receivedByUserId: row.received_by_user_id,
    createdAt: row.created_at,
  };
}

function validateAdvancePayment(
  payment: RepairAdvancePaymentInput
): void {
  if (!Number.isFinite(payment.amount) || payment.amount <= 0) {
    throw new Error("Advance payment must be greater than zero.");
  }

  if (
    !["CASH", "CARD", "BANK_TRANSFER", "OTHER"].includes(
      payment.paymentMethod
    )
  ) {
    throw new Error("Invalid advance payment method.");
  }
}

export function listRepairs(): RepairRecord[] {
  const rows = getDatabase()
    .prepare(`
      SELECT *
      FROM repairs
      WHERE deleted_at IS NULL
      ORDER BY created_at DESC
    `)
    .all() as RepairRow[];

  return rows.map(mapRepair);
}

/**
 * Owner-authorized IPC must call this function only after
 * verifying the current user is the Owner.
 *
 * Soft deletion preserves repair bills and payment history.
 */
export function deleteRepair(
  repairId: string,
  deletedByUserId: string
): void {
  if (!repairId.trim() || repairId.length > 50) {
    throw new Error("Invalid repair ID.");
  }

  if (!deletedByUserId.trim()) {
    throw new Error("Authenticated owner is required.");
  }

  const result = getDatabase()
    .prepare(`
      UPDATE repairs
      SET
        deleted_at = CURRENT_TIMESTAMP,
        deleted_by_user_id = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND deleted_at IS NULL
    `)
    .run(deletedByUserId, repairId.trim());

  if (result.changes === 0) {
    throw new Error("Repair record not found or already deleted.");
  }
}

/**
 * Creates a repair record and, optionally, its intake advance payment.
 * Both inserts happen in one transaction.
 *
 * Existing calls without advancePayment continue to work.
 */
export function createRepair(
  input: RepairInput,
  advancePayment?: RepairAdvancePaymentInput,
  receivedByUserId?: string
): RepairRecord {
  const db = getDatabase();
  const id = `REP-${randomUUID().slice(0, 8).toUpperCase()}`;

  if (advancePayment) {
    validateAdvancePayment(advancePayment);

    if (!receivedByUserId?.trim()) {
      throw new Error("Payment receiver is required.");
    }
  }

  const createTransaction = db.transaction(() => {
    db.prepare(`
      INSERT INTO repairs (
        id,
        customer_name,
        customer_phone,
        device,
        issue,
        estimated_cost,
        status
      )
      VALUES (?, ?, ?, ?, ?, ?, 'RECEIVED')
    `).run(
      id,
      input.customerName.trim(),
      input.customerPhone.trim(),
      input.device.trim(),
      input.issue.trim(),
      input.estimatedCost
    );

    if (advancePayment && receivedByUserId) {
      db.prepare(`
        INSERT INTO repair_advance_payments (
          id,
          repair_id,
          amount,
          payment_method,
          received_by_user_id
        )
        VALUES (?, ?, ?, ?, ?)
      `).run(
        randomUUID(),
        id,
        advancePayment.amount,
        advancePayment.paymentMethod,
        receivedByUserId
      );
    }

    const row = db.prepare(
      "SELECT * FROM repairs WHERE id = ? AND deleted_at IS NULL"
    ).get(id) as RepairRow | undefined;

    if (!row) {
      throw new Error("Could not create repair record.");
    }

    return mapRepair(row);
  });

  return createTransaction();
}

/**
 * Adds another advance payment to an existing repair.
 * Advance payments cannot be added after the repair is completed.
 */
export function addRepairAdvancePayment(
  repairId: string,
  payment: RepairAdvancePaymentInput,
  receivedByUserId: string
): RepairAdvancePaymentRecord {
  validateAdvancePayment(payment);

  if (!receivedByUserId.trim()) {
    throw new Error("Payment receiver is required.");
  }

  const db = getDatabase();
  const id = randomUUID();

  const addTransaction = db.transaction(() => {
    const repair = db.prepare(`
      SELECT id, status
      FROM repairs
      WHERE id = ?
        AND deleted_at IS NULL
    `).get(repairId) as
      | { id: string; status: RepairStatus }
      | undefined;

    if (!repair) {
      throw new Error("Repair record not found.");
    }

    if (repair.status === "COMPLETED") {
      throw new Error(
        "Cannot add an advance payment after repair completion."
      );
    }

    db.prepare(`
      INSERT INTO repair_advance_payments (
        id,
        repair_id,
        amount,
        payment_method,
        received_by_user_id
      )
      VALUES (?, ?, ?, ?, ?)
    `).run(
      id,
      repairId,
      payment.amount,
      payment.paymentMethod,
      receivedByUserId
    );

    const row = db.prepare(`
      SELECT *
      FROM repair_advance_payments
      WHERE id = ?
    `).get(id) as RepairAdvancePaymentRow | undefined;

    if (!row) {
      throw new Error("Could not save advance payment.");
    }

    return mapAdvancePayment(row);
  });

  return addTransaction();
}

/**
 * Returns the advance payment history for one repair.
 */
export function listRepairAdvancePayments(
  repairId: string
): RepairAdvancePaymentRecord[] {
  const rows = getDatabase()
    .prepare(`
      SELECT *
      FROM repair_advance_payments
      WHERE repair_id = ?
      ORDER BY created_at ASC, rowid ASC
    `)
    .all(repairId) as RepairAdvancePaymentRow[];

  return rows.map(mapAdvancePayment);
}

export function updateRepair(
  id: string,
  input: RepairInput,
  status: RepairStatus
): RepairRecord {
  const result = getDatabase()
    .prepare(`
      UPDATE repairs
      SET
        customer_name = ?,
        customer_phone = ?,
        device = ?,
        issue = ?,
        estimated_cost = ?,
        status = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND deleted_at IS NULL
    `)
    .run(
      input.customerName.trim(),
      input.customerPhone.trim(),
      input.device.trim(),
      input.issue.trim(),
      input.estimatedCost,
      status,
      id
    );

  if (result.changes === 0) {
    throw new Error("Repair record not found.");
  }

  const row = getDatabase()
    .prepare("SELECT * FROM repairs WHERE id = ? AND deleted_at IS NULL")
    .get(id) as RepairRow | undefined;

  if (!row) {
    throw new Error("Could not retrieve updated repair.");
  }

  return mapRepair(row);
}
