
import { getDatabase } from "./database";

type CombinedProfit = {
  amount: number;
  missingCostItemCount: number;
};

function getCombinedProfit(
  startDate: string,
  endDate: string
): CombinedProfit {
  const db = getDatabase();

  const customer = db.prepare(`
    SELECT
      COALESCE(SUM(
        CASE
          WHEN i.cost_price_at_sale IS NOT NULL THEN
            CASE
              WHEN b.subtotal > 0 THEN
                i.line_total -
                (i.line_total * b.discount_amount / b.subtotal)
              ELSE i.line_total
            END - (i.quantity * i.cost_price_at_sale)
          ELSE 0
        END
      ), 0) AS profit,
      COUNT(
        CASE WHEN i.cost_price_at_sale IS NULL THEN 1 END
      ) AS missingCostItemCount
    FROM customer_bills b
    INNER JOIN customer_bill_items i ON i.bill_id = b.id
    WHERE b.deleted_at IS NULL
      AND date(b.created_at, 'localtime')
          BETWEEN @startDate AND @endDate
  `).get({ startDate, endDate }) as {
    profit: number;
    missingCostItemCount: number;
  };

  const repair = db.prepare(`
    SELECT COALESCE(SUM(
      b.total_amount -
      COALESCE((
        SELECT SUM(i.quantity * i.cost_price_at_sale)
        FROM repair_bill_items i
        WHERE i.bill_id = b.id
      ), 0) -
      COALESCE((
        SELECT SUM(p.quantity * p.cost_price_at_sale)
        FROM repair_bill_parts p
        WHERE p.bill_id = b.id
      ), 0)
    ), 0) AS profit
    FROM repair_bills b
    WHERE b.deleted_at IS NULL
      AND date(b.created_at, 'localtime')
          BETWEEN @startDate AND @endDate
  `).get({ startDate, endDate }) as {
    profit: number;
  };

  return {
    amount: Number(customer.profit) + Number(repair.profit),
    missingCostItemCount: Number(customer.missingCostItemCount),
  };
}

export type DashboardSummary = {
  todayProfit: number;
  todayProfitMissingCostItemCount: number;
  todaySales: number;
  monthlySales: number;  activeRepairs: number;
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
    createdAt: string;
  }[];
};

export type DailySalesPayment = {
  id: string;
  source: "CUSTOMER_BILLING" | "REPAIR_BILLING" | "REPAIR_ADVANCE";
  reference: string;
  customerName: string;
  device: string;
  amount: number;
  paymentMethod: string;
  receivedBy: string;
  createdAt: string;
};

export type DailySalesReport = {
  totalReceived: number;
  customerBilling: number;
  repairBilling: number;
  repairAdvances: number;
  payments: DailySalesPayment[];
};

export function getDailySalesReport(): DailySalesReport {
  const db = getDatabase();

  const payments = db.prepare(`
    SELECT
      p.id AS id,
      'CUSTOMER_BILLING' AS source,
      b.bill_number AS reference,
      b.customer_name AS customerName,
      '' AS device,
      p.amount AS amount,
      p.payment_method AS paymentMethod,
      u.username AS receivedBy,
      p.created_at AS createdAt
    FROM customer_bill_payments p
    INNER JOIN customer_bills b ON b.id = p.bill_id
    INNER JOIN users u ON u.id = p.received_by_user_id
    WHERE b.deleted_at IS NULL
      AND date(p.created_at, 'localtime') = date('now', 'localtime')

    UNION ALL

    SELECT
      p.id AS id,
      'REPAIR_BILLING' AS source,
      b.bill_number AS reference,
      COALESCE(NULLIF(b.customer_name, ''), r.customer_name, '') AS customerName,
      COALESCE(NULLIF(b.device, ''), r.device, '') AS device,
      p.amount AS amount,
      p.payment_method AS paymentMethod,
      u.username AS receivedBy,
      p.created_at AS createdAt
    FROM repair_bill_payments p
    INNER JOIN repair_bills b ON b.id = p.bill_id
    LEFT JOIN repairs r ON r.id = b.repair_id
    INNER JOIN users u ON u.id = p.received_by_user_id
    WHERE b.deleted_at IS NULL
      AND date(p.created_at, 'localtime') = date('now', 'localtime')

    UNION ALL

    SELECT
      p.id AS id,
      'REPAIR_ADVANCE' AS source,
      'Repair Advance' AS reference,
      r.customer_name AS customerName,
      r.device AS device,
      p.amount AS amount,
      p.payment_method AS paymentMethod,
      u.username AS receivedBy,
      p.created_at AS createdAt
    FROM repair_advance_payments p
    INNER JOIN repairs r ON r.id = p.repair_id
    INNER JOIN users u ON u.id = p.received_by_user_id
    WHERE date(p.created_at, 'localtime') = date('now', 'localtime')

    ORDER BY createdAt DESC, id DESC
  `).all() as DailySalesPayment[];

  const totals = payments.reduce(
    (result, payment) => {
      result.totalReceived += Number(payment.amount);

      if (payment.source === "CUSTOMER_BILLING") {
        result.customerBilling += Number(payment.amount);
      } else if (payment.source === "REPAIR_BILLING") {
        result.repairBilling += Number(payment.amount);
      } else {
        result.repairAdvances += Number(payment.amount);
      }

      return result;
    },
    {
      totalReceived: 0,
      customerBilling: 0,
      repairBilling: 0,
      repairAdvances: 0,
    }
  );

  return {
    ...totals,
    payments,
  };
}
export function getDashboardSummary(): DashboardSummary {
  const todayDate = getDatabase()
    .prepare("SELECT date('now', 'localtime') AS today")
    .get() as { today: string };

  const profit = getCombinedProfit(todayDate.today, todayDate.today);

  const todayProfitData = {
    todayProfit: profit.amount,
    todayProfitMissingCostItemCount: profit.missingCostItemCount,
  };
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


  // MONTHLY SALES - actual payments received during current month.
  const monthlySales = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) AS total
    FROM (
      SELECT p.amount
      FROM customer_bill_payments p
      INNER JOIN customer_bills b ON b.id = p.bill_id
      WHERE b.deleted_at IS NULL
        AND date(p.created_at, 'localtime') >= date('now', 'localtime', 'start of month')
        AND date(p.created_at, 'localtime') < date('now', 'localtime', 'start of month', '+1 month')

      UNION ALL

      SELECT p.amount
      FROM repair_bill_payments p
      INNER JOIN repair_bills b ON b.id = p.bill_id
      WHERE b.deleted_at IS NULL
        AND date(p.created_at, 'localtime') >= date('now', 'localtime', 'start of month')
        AND date(p.created_at, 'localtime') < date('now', 'localtime', 'start of month', '+1 month')

      UNION ALL

      SELECT amount
      FROM repair_advance_payments
      WHERE date(created_at, 'localtime') >= date('now', 'localtime', 'start of month')
        AND date(created_at, 'localtime') < date('now', 'localtime', 'start of month', '+1 month')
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
      created_at AS createdAt
    FROM repairs
    WHERE deleted_at IS NULL
    ORDER BY created_at DESC
    LIMIT 10
  `).all() as DashboardSummary["recentRepairs"];

  return {
    ...todayProfitData,
    todaySales: Number(sales.total ?? 0),
    monthlySales: Number(monthlySales.total ?? 0),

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

export type SalesAnalysisGranularity = "DAILY" | "WEEKLY" | "MONTHLY";

export type SalesAnalysisReport = {
  allProfit: number;
  allProfitMissingCostItemCount: number;
  startDate: string;
  endDate: string;
  granularity: SalesAnalysisGranularity;
  totalReceived: number;
  todaySales: number;
  monthlySales: number;
  customerBilling: number;
  repairBilling: number;
  repairAdvances: number;
  trend: { date: string; label: string; amount: number }[];
  paymentMethods: { method: string; amount: number }[];
  payments: DailySalesPayment[];
};

export function getSalesAnalysisReport(
  startDate: string,
  endDate: string,
  granularity: SalesAnalysisGranularity
): SalesAnalysisReport {
  const db = getDatabase();

  const isValidDate = (value: string) =>
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(`${value}T00:00:00Z`)) &&
    new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value;

  if (!isValidDate(startDate) || !isValidDate(endDate) || startDate > endDate) {
    throw new Error("Invalid sales analysis date range.");
  }

  if (!["DAILY", "WEEKLY", "MONTHLY"].includes(granularity)) {
    throw new Error("Invalid sales analysis grouping.");
  }

  const payments = db.prepare(`
    SELECT
      p.id AS id,
      'CUSTOMER_BILLING' AS source,
      b.bill_number AS reference,
      b.customer_name AS customerName,
      '' AS device,
      p.amount AS amount,
      p.payment_method AS paymentMethod,
      u.username AS receivedBy,
      p.created_at AS createdAt
    FROM customer_bill_payments p
    INNER JOIN customer_bills b ON b.id = p.bill_id
    INNER JOIN users u ON u.id = p.received_by_user_id
    WHERE b.deleted_at IS NULL
      AND date(p.created_at, 'localtime') BETWEEN @startDate AND @endDate

    UNION ALL

    SELECT
      p.id AS id,
      'REPAIR_BILLING' AS source,
      b.bill_number AS reference,
      COALESCE(NULLIF(b.customer_name, ''), r.customer_name, '') AS customerName,
      COALESCE(NULLIF(b.device, ''), r.device, '') AS device,
      p.amount AS amount,
      p.payment_method AS paymentMethod,
      u.username AS receivedBy,
      p.created_at AS createdAt
    FROM repair_bill_payments p
    INNER JOIN repair_bills b ON b.id = p.bill_id
    LEFT JOIN repairs r ON r.id = b.repair_id
    INNER JOIN users u ON u.id = p.received_by_user_id
    WHERE b.deleted_at IS NULL
      AND date(p.created_at, 'localtime') BETWEEN @startDate AND @endDate

    UNION ALL

    SELECT
      p.id AS id,
      'REPAIR_ADVANCE' AS source,
      'Repair Advance' AS reference,
      r.customer_name AS customerName,
      r.device AS device,
      p.amount AS amount,
      p.payment_method AS paymentMethod,
      u.username AS receivedBy,
      p.created_at AS createdAt
    FROM repair_advance_payments p
    INNER JOIN repairs r ON r.id = p.repair_id
    INNER JOIN users u ON u.id = p.received_by_user_id
    WHERE date(p.created_at, 'localtime') BETWEEN @startDate AND @endDate

    ORDER BY createdAt DESC, id DESC
  `).all({ startDate, endDate }) as DailySalesPayment[];

  const totals = payments.reduce(
    (result, payment) => {
      const amount = Number(payment.amount ?? 0);
      result.totalReceived += amount;

      if (payment.source === "CUSTOMER_BILLING") {
        result.customerBilling += amount;
      } else if (payment.source === "REPAIR_BILLING") {
        result.repairBilling += amount;
      } else {
        result.repairAdvances += amount;
      }

      return result;
    },
    {
      totalReceived: 0,
      customerBilling: 0,
      repairBilling: 0,
      repairAdvances: 0,
    }
  );

  const today = db.prepare(`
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

      SELECT p.amount
      FROM repair_advance_payments p
      WHERE date(p.created_at, 'localtime') = date('now', 'localtime')
    )
  `).get() as { total: number };

  const month = db.prepare(`
    SELECT COALESCE(SUM(amount), 0) AS total
    FROM (
      SELECT p.amount
      FROM customer_bill_payments p
      INNER JOIN customer_bills b ON b.id = p.bill_id
      WHERE b.deleted_at IS NULL
        AND date(p.created_at, 'localtime') >= date('now', 'localtime', 'start of month')
        AND date(p.created_at, 'localtime') < date('now', 'localtime', 'start of month', '+1 month')

      UNION ALL

      SELECT p.amount
      FROM repair_bill_payments p
      INNER JOIN repair_bills b ON b.id = p.bill_id
      WHERE b.deleted_at IS NULL
        AND date(p.created_at, 'localtime') >= date('now', 'localtime', 'start of month')
        AND date(p.created_at, 'localtime') < date('now', 'localtime', 'start of month', '+1 month')

      UNION ALL

      SELECT p.amount
      FROM repair_advance_payments p
      WHERE date(p.created_at, 'localtime') >= date('now', 'localtime', 'start of month')
        AND date(p.created_at, 'localtime') < date('now', 'localtime', 'start of month', '+1 month')
    )
  `).get() as { total: number };

  const combinedProfit = getCombinedProfit(startDate, endDate);

  const buckets = new Map<string, number>();

  for (const payment of payments) {
    const date = payment.createdAt.slice(0, 10);
    let key = date;

    if (granularity === "WEEKLY") {
      const parsed = new Date(`${date}T00:00:00Z`);
      const day = (parsed.getUTCDay() + 6) % 7;
      parsed.setUTCDate(parsed.getUTCDate() - day);
      key = parsed.toISOString().slice(0, 10);
    } else if (granularity === "MONTHLY") {
      key = date.slice(0, 7);
    }

    buckets.set(key, (buckets.get(key) ?? 0) + Number(payment.amount ?? 0));
  }

  const trend = Array.from(buckets.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, amount]) => ({
      date,
      label: date,
      amount,
    }));

  const methodTotals = new Map<string, number>();

  for (const payment of payments) {
    const method = payment.paymentMethod || "Other";
    methodTotals.set(
      method,
      (methodTotals.get(method) ?? 0) + Number(payment.amount ?? 0)
    );
  }

  const paymentMethods = Array.from(methodTotals.entries())
    .map(([method, amount]) => ({ method, amount }))
    .sort((a, b) => b.amount - a.amount);

  return {
    startDate,
    endDate,
    granularity,
    ...totals,
    allProfit: combinedProfit.amount,
    allProfitMissingCostItemCount: combinedProfit.missingCostItemCount,
    todaySales: Number(today.total ?? 0),
    monthlySales: Number(month.total ?? 0),
    trend,
    paymentMethods,
    payments,
  };
}

