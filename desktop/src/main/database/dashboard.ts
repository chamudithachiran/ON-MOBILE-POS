
import { getDatabase } from "./database";

export type DashboardSummary = {
  todaySales: number;
  activeRepairs: number;
  completedRepairsToday: number;
  pendingPayments: number;

  repairOverview: {
    received: number;
    repairing: number;
    waitingForParts: number;
    completed: number;
    totalActive: number;
  };

  salesTrend: {
    date: string;
    label: string;
    amount: number;
  }[];

  paymentBreakdown: {
    method: string;
    amount: number;
  }[];

  lowStockProducts: {
    id: string;
    name: string;
    productCode: string;
    stockQuantity: number;
  }[];

  recentRepairs: {
    id: string;
    customerName: string;
    device: string;
    issue: string;
    status:
      | "RECEIVED"
      | "REPAIRING"
      | "WAITING FOR PARTS"
      | "COMPLETED";
    estimatedCost: number;
    createdAt: string;
  }[];
};

export function getDashboardSummary(): DashboardSummary {
  const db = getDatabase();

  
  // TODAY'S SALES
  // Exclude payments belonging to soft-deleted customer and repair bills.
  const sales = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) AS total
    FROM (
      SELECT p.amount
      FROM customer_bill_payments p
      INNER JOIN customer_bills b ON b.id = p.bill_id
      WHERE b.deleted_at IS NULL
        AND date(p.created_at, 'localtime') = date('now', 'localtime')

      UNION ALL

      SELECT p.amount
      FROM repair_bill_payments p
      INNER JOIN repair_bills b ON b.id = p.bill_id
      WHERE b.deleted_at IS NULL
        AND date(p.created_at, 'localtime') = date('now', 'localtime')

      UNION ALL

      SELECT amount
      FROM repair_advance_payments
      WHERE date(created_at, 'localtime') = date('now', 'localtime')
    )
  `).get() as { total: number | null };


  // REPAIR STATUS COUNTS
  const repairCounts = db.prepare(`
    SELECT
      COALESCE(SUM(CASE WHEN status = 'RECEIVED' THEN 1 ELSE 0 END), 0) AS received,

      COALESCE(SUM(CASE WHEN status = 'REPAIRING' THEN 1 ELSE 0 END), 0) AS repairing,

      COALESCE(SUM(CASE WHEN status = 'WAITING FOR PARTS' THEN 1 ELSE 0 END), 0) AS waitingForParts,

      COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END), 0) AS completed,

      COALESCE(SUM(
        CASE WHEN status IN (
          'RECEIVED',
          'REPAIRING',
          'WAITING FOR PARTS'
        ) THEN 1 ELSE 0 END
      ), 0) AS totalActive,

      COALESCE(SUM(
        CASE
          WHEN status = 'COMPLETED'
            AND date(updated_at, 'localtime') = date('now', 'localtime')
          THEN 1 ELSE 0
        END
      ), 0) AS completedToday

    FROM repairs
    WHERE deleted_at IS NULL
  `).get() as {
    received: number;
    repairing: number;
    waitingForParts: number;
    completed: number;
    totalActive: number;
    completedToday: number;
  };

  // PENDING PAYMENTS
  const pending = db.prepare(`
    SELECT
      COALESCE((
        SELECT SUM(
          MAX(
            b.total_amount - COALESCE((
              SELECT SUM(p.amount)
              FROM customer_bill_payments p
              WHERE p.bill_id = b.id
            ), 0),
            0
          )
        )
        FROM customer_bills b
        WHERE b.deleted_at IS NULL
      ), 0)
      +
      COALESCE((
        SELECT SUM(
          MAX(
            b.total_amount - COALESCE((
              SELECT SUM(p.amount)
              FROM repair_bill_payments p
              WHERE p.bill_id = b.id
            ), 0),
            0
          )
        )
        FROM repair_bills b
        WHERE b.deleted_at IS NULL
      ), 0) AS total
  `).get() as { total: number | null };

  // SALES TREND - LAST 7 DAYS
  // Exclude payments belonging to soft-deleted customer and repair bills.
  const salesTrendRows = db.prepare(`
    WITH RECURSIVE days(day) AS (
      SELECT date('now', 'localtime', '-6 days')

      UNION ALL

      SELECT date(day, '+1 day')
      FROM days
      WHERE day < date('now', 'localtime')
    ),
    payments AS (
      SELECT
        p.amount,
        date(p.created_at, 'localtime') AS paymentDate
      FROM customer_bill_payments p
      INNER JOIN customer_bills b ON b.id = p.bill_id
      WHERE b.deleted_at IS NULL

      UNION ALL

      SELECT
        p.amount,
        date(p.created_at, 'localtime') AS paymentDate
      FROM repair_bill_payments p
      INNER JOIN repair_bills b ON b.id = p.bill_id
      WHERE b.deleted_at IS NULL

      UNION ALL

      SELECT
        amount,
        date(created_at, 'localtime') AS paymentDate
      FROM repair_advance_payments
    )
    SELECT
      days.day AS date,
      strftime('%d %b', days.day) AS label,
      COALESCE(SUM(payments.amount), 0) AS amount
    FROM days
    LEFT JOIN payments
      ON payments.paymentDate = days.day
    GROUP BY days.day
    ORDER BY days.day ASC
  `).all() as {
    date: string;
    label: string;
    amount: number;
  }[];

  // PAYMENT BREAKDOWN - LAST 7 DAYS
  // Exclude payments belonging to soft-deleted customer and repair bills.
  const paymentBreakdownRows = db.prepare(`
    SELECT
      paymentMethod,
      SUM(amount) AS amount
    FROM (
      SELECT
        p.payment_method AS paymentMethod,
        p.amount,
        date(p.created_at, 'localtime') AS paymentDate
      FROM customer_bill_payments p
      INNER JOIN customer_bills b ON b.id = p.bill_id
      WHERE b.deleted_at IS NULL

      UNION ALL

      SELECT
        p.payment_method AS paymentMethod,
        p.amount,
        date(p.created_at, 'localtime') AS paymentDate
      FROM repair_bill_payments p
      INNER JOIN repair_bills b ON b.id = p.bill_id
      WHERE b.deleted_at IS NULL

      UNION ALL

      SELECT
        payment_method,
        amount,
        date(created_at, 'localtime')
      FROM repair_advance_payments
    )
    WHERE paymentDate >= date('now', 'localtime', '-6 days')
      AND paymentDate <= date('now', 'localtime')
    GROUP BY paymentMethod
    ORDER BY amount DESC
  `).all() as {
    paymentMethod: string;
    amount: number;
  }[];

  // LOW STOCK PRODUCTS
  const lowStockProducts = db.prepare(`
    SELECT
      id,
      name,
      product_code AS productCode,
      stock_quantity AS stockQuantity
    FROM products
    WHERE stock_quantity = 0
      AND deleted_at IS NULL
    ORDER BY name ASC
    LIMIT 10
  `).all() as DashboardSummary["lowStockProducts"];

  // RECENT REPAIRS
  const recentRepairs = db.prepare(`
    SELECT
      id,
      customer_name AS customerName,
      device,
      issue,
      status,
      estimated_cost AS estimatedCost,
      created_at AS createdAt
    FROM repairs
    WHERE deleted_at IS NULL
    ORDER BY created_at DESC
    LIMIT 10
  `).all() as DashboardSummary["recentRepairs"];

  return {
    todaySales: Number(sales.total ?? 0),

    activeRepairs: Number(repairCounts.totalActive ?? 0),

    completedRepairsToday: Number(
      repairCounts.completedToday ?? 0
    ),

    pendingPayments: Number(pending.total ?? 0),

    repairOverview: {
      received: Number(repairCounts.received ?? 0),
      repairing: Number(repairCounts.repairing ?? 0),
      waitingForParts: Number(repairCounts.waitingForParts ?? 0),
      completed: Number(repairCounts.completed ?? 0),
      totalActive: Number(repairCounts.totalActive ?? 0),
    },

    salesTrend: salesTrendRows.map((row) => {
      const [, month, day] = row.date.split("-");

      const monthNames = [
        "Jan", "Feb", "Mar", "Apr", "May", "Jun",
        "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
      ];

      return {
        date: row.date,
        label: `${day} ${monthNames[Number(month) - 1]}`,
        amount: Number(row.amount ?? 0),
      };
    }),

    paymentBreakdown: paymentBreakdownRows.map((row) => ({
      method: row.paymentMethod,
      amount: Number(row.amount ?? 0),
    })),

    lowStockProducts,

    recentRepairs,
  };
}
