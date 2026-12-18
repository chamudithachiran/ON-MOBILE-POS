import { getDatabase } from "./database";

export type RepairProductSalesSummary = {
  currentStockCostValue: number;
  currentStockSellingValue: number;
  totalProducts: number;
  totalStockQuantity: number;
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
  if (
    typeof value !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value)
  ) {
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

export function getRepairProductSalesSummary(
  startDate: string,
  endDate: string,
  categoryId: string = ""
): RepairProductSalesSummary {
  if (
    !isValidSummaryDate(startDate) ||
    !isValidSummaryDate(endDate) ||
    startDate > endDate
  ) {
    throw new Error("Invalid summary date range.");
  }

  if (
    typeof categoryId !== "string" ||
    categoryId.length > 50
  ) {
    throw new Error("Invalid category filter.");
  }

  const db = getDatabase();
  const selectedCategory = categoryId.trim();

  if (
    selectedCategory &&
    !db.prepare(`
      SELECT id
      FROM repair_product_categories
      WHERE id = ?
    `).get(selectedCategory)
  ) {
    throw new Error("Category not found.");
  }

  const stock = db.prepare(`
    SELECT
      COALESCE(SUM(cost_price * stock_quantity), 0)
        AS current_stock_cost_value,
      COALESCE(SUM(selling_price * stock_quantity), 0)
        AS current_stock_selling_value,
      COUNT(*) AS total_products,
      COALESCE(SUM(stock_quantity), 0)
        AS total_stock_quantity
    FROM repair_products
    WHERE deleted_at IS NULL
      AND (
        @categoryId = ''
        OR COALESCE(category_id, 'uncategorized') = @categoryId
      )
  `).get({
    categoryId: selectedCategory
  }) as {
    current_stock_cost_value: number;
    current_stock_selling_value: number;
    total_products: number;
    total_stock_quantity: number;
  };

  const sales = db.prepare(`
    WITH selected_bills AS (
      SELECT
        id,
        discount_amount,
        total_amount + discount_amount AS gross_total
      FROM repair_bills
      WHERE deleted_at IS NULL
        AND date(created_at, 'localtime') >= @startDate
        AND date(created_at, 'localtime') <= @endDate
    ),
    sale_lines AS (
      SELECT
        p.quantity,
        p.cost_price_at_sale,
        CASE
          WHEN b.gross_total > 0 THEN
            p.line_total -
            (p.line_total * b.discount_amount / b.gross_total)
          ELSE p.line_total
        END AS net_line_revenue
      FROM selected_bills b
      INNER JOIN repair_bill_parts p
        ON p.bill_id = b.id
      INNER JOIN repair_products rp
        ON rp.id = p.repair_product_id
      WHERE p.repair_product_id IS NOT NULL
        AND (
          @categoryId = ''
          OR COALESCE(rp.category_id, 'uncategorized') = @categoryId
        )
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
  `).get({
    startDate,
    endDate,
    categoryId: selectedCategory
  }) as {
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
    currentStockSellingValue: stock.current_stock_selling_value,
    totalProducts: stock.total_products,
    totalStockQuantity: stock.total_stock_quantity,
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