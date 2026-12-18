import { randomUUID } from "node:crypto";
import { getDatabase } from "./database";

export type RepairProductInput = {
  categoryId: string;
  partName: string;
  brandModel: string;
  costPrice: number;
  sellingPrice: number;
  stockQuantity: number;
};

export type RepairProductRecord = {
  id: string;
  productCode: string;
  categoryId: string;
  partName: string;
  brandModel: string;
  costPrice: number;
  sellingPrice: number;
  stockQuantity: number;
  createdAt: string;
  updatedAt: string;
};

type RepairProductRow = {
  id: string;
  product_code: string;
  category_id: string | null;
  part_name: string;
  brand_model: string;
  cost_price: number;
  selling_price: number;
  stock_quantity: number;
  created_at: string;
  updated_at: string;
};

function mapRepairProduct(row: RepairProductRow): RepairProductRecord {
  return {
    id: row.id,
    productCode: row.product_code,
    categoryId: row.category_id ?? "uncategorized",
    partName: row.part_name,
    brandModel: row.brand_model,
    costPrice: row.cost_price,
    sellingPrice: row.selling_price,
    stockQuantity: row.stock_quantity,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function validateCategoryId(categoryId: string): string {
  if (typeof categoryId !== "string" || !categoryId.trim()) {
    throw new Error("Please select a repair product category.");
  }

  const id = categoryId.trim();

  const category = getDatabase().prepare(`
    SELECT id
    FROM repair_product_categories
    WHERE id = ?
  `).get(id);

  if (!category) {
    throw new Error("Repair product category not found.");
  }

  return id;
}

export function listRepairProducts(search = ""): RepairProductRecord[] {
  const db = getDatabase();
  const query = search.trim();

  const rows = query
    ? db.prepare(`
        SELECT *
        FROM repair_products
        WHERE deleted_at IS NULL
          AND (
            part_name LIKE ?
            OR brand_model LIKE ?
            OR product_code LIKE ?
          )
        ORDER BY created_at DESC
      `).all(`%${query}%`, `%${query}%`, `%${query}%`) as RepairProductRow[]
    : db.prepare(`
        SELECT *
        FROM repair_products
        WHERE deleted_at IS NULL
        ORDER BY created_at DESC
      `).all() as RepairProductRow[];

  return rows.map(mapRepairProduct);
}

export function createRepairProduct(
  input: RepairProductInput
): RepairProductRecord {
  const db = getDatabase();
  const id = randomUUID();

  const nextNumber = db.prepare(`
    SELECT COUNT(*) AS total FROM repair_products
  `).get() as { total: number };

  const productCode = `RPR-${String(nextNumber.total + 1).padStart(5, "0")}`;

  db.prepare(`
    INSERT INTO repair_products (
      id, product_code, category_id, part_name, brand_model,
      cost_price, selling_price, stock_quantity
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    productCode,
    validateCategoryId(input.categoryId),
    input.partName.trim(),
    input.brandModel.trim(),
    input.costPrice,
    input.sellingPrice,
    input.stockQuantity
  );

  const row = db.prepare(`
    SELECT * FROM repair_products
    WHERE id = ? AND deleted_at IS NULL
  `).get(id) as RepairProductRow;

  return mapRepairProduct(row);
}

export function updateRepairProduct(
  id: string,
  input: RepairProductInput
): RepairProductRecord {
  const db = getDatabase();

  const result = db.prepare(`
    UPDATE repair_products
    SET
      category_id = ?,
      part_name = ?,
      brand_model = ?,
      cost_price = ?,
      selling_price = ?,
      stock_quantity = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND deleted_at IS NULL
  `).run(
    validateCategoryId(input.categoryId),
    input.partName.trim(),
    input.brandModel.trim(),
    input.costPrice,
    input.sellingPrice,
    input.stockQuantity,
    id
  );

  if (result.changes === 0) {
    throw new Error("Repair product not found.");
  }

  const row = db.prepare(`
    SELECT * FROM repair_products
    WHERE id = ? AND deleted_at IS NULL
  `).get(id) as RepairProductRow;

  return mapRepairProduct(row);
}

export function updateRepairProductStock(
  id: string,
  stockQuantity: number
): RepairProductRecord {
  const db = getDatabase();

  const result = db.prepare(`
    UPDATE repair_products
    SET stock_quantity = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND deleted_at IS NULL
  `).run(stockQuantity, id);

  if (result.changes === 0) {
    throw new Error("Repair product not found.");
  }

  const row = db.prepare(`
    SELECT * FROM repair_products
    WHERE id = ? AND deleted_at IS NULL
  `).get(id) as RepairProductRow;

  return mapRepairProduct(row);
}

export function deleteRepairProduct(
  productId: string,
  deletedByUserId: string
): void {
  if (!productId.trim() || !deletedByUserId.trim()) {
    throw new Error("Invalid repair product details.");
  }

  const db = getDatabase();

  const result = db.prepare(`
    UPDATE repair_products
    SET
      deleted_at = CURRENT_TIMESTAMP,
      deleted_by_user_id = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND deleted_at IS NULL
  `).run(deletedByUserId, productId);

  if (result.changes === 0) {
    throw new Error("Repair product not found or already deleted.");
  }
}
