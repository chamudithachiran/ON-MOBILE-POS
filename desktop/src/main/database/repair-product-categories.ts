import { randomUUID } from "node:crypto";
import { getDatabase } from "./database";

export type RepairProductCategoryRecord = {
  id: string;
  name: string;
};

function validateCategoryName(name: string): string {
  if (typeof name !== "string") {
    throw new Error("Invalid category name.");
  }

  const normalized = name.trim().replace(/\s+/g, " ");

  if (normalized.length < 1 || normalized.length > 100) {
    throw new Error("Category name must contain 1 to 100 characters.");
  }

  return normalized;
}

export function listRepairProductCategories(): RepairProductCategoryRecord[] {
  return getDatabase().prepare(`
    SELECT id, name
    FROM repair_product_categories
    ORDER BY
      CASE WHEN id = 'uncategorized' THEN 0 ELSE 1 END,
      name COLLATE NOCASE ASC
  `).all() as RepairProductCategoryRecord[];
}

export function createRepairProductCategory(
  name: string
): RepairProductCategoryRecord {
  const db = getDatabase();
  const normalized = validateCategoryName(name);

  return db.transaction(() => {
    const existing = db.prepare(`
      SELECT id
      FROM repair_product_categories
      WHERE name = ? COLLATE NOCASE
    `).get(normalized);

    if (existing) {
      throw new Error("Category name already exists.");
    }

    const id = randomUUID();

    db.prepare(`
      INSERT INTO repair_product_categories (id, name)
      VALUES (?, ?)
    `).run(id, normalized);

    return { id, name: normalized };
  })();
}

export function updateRepairProductCategory(
  id: string,
  name: string
): RepairProductCategoryRecord {
  if (typeof id !== "string" || !id.trim()) {
    throw new Error("Invalid category ID.");
  }

  if (id === "uncategorized") {
    throw new Error("The default category cannot be renamed.");
  }

  const db = getDatabase();
  const normalized = validateCategoryName(name);

  return db.transaction(() => {
    const existing = db.prepare(`
      SELECT id
      FROM repair_product_categories
      WHERE name = ? COLLATE NOCASE
        AND id != ?
    `).get(normalized, id);

    if (existing) {
      throw new Error("Category name already exists.");
    }

    const result = db.prepare(`
      UPDATE repair_product_categories
      SET name = ?, updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(normalized, id);

    if (result.changes !== 1) {
      throw new Error("Category not found.");
    }

    return { id, name: normalized };
  })();
}
