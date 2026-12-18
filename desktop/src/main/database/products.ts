
import { randomUUID } from "node:crypto";
import { getDatabase } from "./database";


export type ProductInput = {
  name: string;
  description: string;
  costPrice: number;
  sellingPrice: number;
  stockQuantity: number;
  category?: string;
  brand?: string;
  model?: string;
  barcode?: string;
  photoPath?: string | null;
};

export type ProductRecord = {
  id: string;
  productCode: string;
  barcode: string;
  name: string;
  description: string;
  costPrice: number;
  sellingPrice: number;
  stockQuantity: number;
  category: string | null;
  brand: string | null;
  model: string | null;
  photoPath: string | null;
  createdAt: string;
  updatedAt: string;
};

type ProductRow = {
  id: string;
  product_code: string;
  barcode: string | null;
  name: string;
  description: string;
  cost_price: number;
  selling_price: number;
  stock_quantity: number;
  category: string | null;
  brand: string | null;
  model: string | null;
  photo_path: string | null;
  created_at: string;
  updated_at: string;
};


function mapProduct(row: ProductRow): ProductRecord {
  return {
    id: row.id,
    productCode: row.product_code,
    barcode: row.barcode ?? "",
    name: row.name,
    description: row.description,
    costPrice: row.cost_price,
    sellingPrice: row.selling_price,
    stockQuantity: row.stock_quantity,
    category: row.category,
    brand: row.brand,
    model: row.model,
    photoPath: row.photo_path,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}



export function listProducts(search = ""): ProductRecord[] {
  const db = getDatabase();
  const query = search.trim();

  const rows = query
    ? db.prepare(`
        SELECT *
        FROM products
        WHERE deleted_at IS NULL
          AND (
            name LIKE ?
            OR product_code LIKE ?
            OR description LIKE ?
            OR category LIKE ?
            OR brand LIKE ?
            OR model LIKE ?
            OR barcode LIKE ?
          )
        ORDER BY created_at DESC
      `).all(
        `%${query}%`,
        `%${query}%`,
        `%${query}%`,
        `%${query}%`,
        `%${query}%`,
        `%${query}%`,
        `%${query}%`
      ) as ProductRow[]
    : db.prepare(`
        SELECT *
        FROM products
        WHERE deleted_at IS NULL
        ORDER BY created_at DESC
      `).all() as ProductRow[];

  return rows.map(mapProduct);
}



export function createProduct(input: ProductInput): ProductRecord {
  const db = getDatabase();

  const id = randomUUID();

  // Count all records, including soft-deleted products,
  // to avoid reusing an existing product code.
  const nextNumber = db.prepare(`
    SELECT COUNT(*) AS total FROM products
  `).get() as { total: number };

  const productCode = `PRD-${String(nextNumber.total + 1).padStart(5, "0")}`;

  const requestedBarcode = input.barcode?.trim();

  const findBarcode = db.prepare(`
    SELECT 1
    FROM products
    WHERE barcode = ?
      AND deleted_at IS NULL
  `);

  let barcode: string;

  if (requestedBarcode) {
    const existingBarcode = findBarcode.get(requestedBarcode);

    if (existingBarcode) {
      throw new Error("This barcode is already assigned to another product.");
    }

    barcode = requestedBarcode;
  } else {
    let barcodeNumber = nextNumber.total + 1;

    do {
      barcode = `200${String(barcodeNumber).padStart(9, "0")}`;
      barcodeNumber++;
    } while (findBarcode.get(barcode));
  }


  db.prepare(`
    INSERT INTO products (
      id,
      product_code,
      barcode,
      name,
      description,
      cost_price,
      selling_price,
      stock_quantity,
      category,
      brand,
      model,
      photo_path
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(

    id,
    productCode,
    barcode,
    input.name.trim(),
    input.description.trim(),
    input.costPrice,
    input.sellingPrice,
    input.stockQuantity,
    input.category?.trim() || null,
    input.brand?.trim() || null,
    input.model?.trim() || null,
    input.photoPath ?? null
  );

  const row = db.prepare(`
    SELECT *
    FROM products
    WHERE id = ?
      AND deleted_at IS NULL
  `).get(id) as ProductRow;

  return mapProduct(row);
}



export function updateProduct(
  id: string,
  input: ProductInput
): ProductRecord {
  const db = getDatabase();

  const hasCategory = Object.prototype.hasOwnProperty.call(input, "category");
  const hasBrand = Object.prototype.hasOwnProperty.call(input, "brand");
  const hasModel = Object.prototype.hasOwnProperty.call(input, "model");
  const hasPhotoPath = Object.prototype.hasOwnProperty.call(input, "photoPath");
  const hasBarcode = Object.prototype.hasOwnProperty.call(input, "barcode");

  const barcode = input.barcode?.trim();

  if (hasBarcode && !barcode) {
    throw new Error("Barcode is required.");
  }

  if (hasBarcode && barcode) {
    const existingBarcode = db.prepare(`
      SELECT 1
      FROM products
      WHERE barcode = ?
        AND deleted_at IS NULL
        AND id <> ?
    `).get(barcode, id);

    if (existingBarcode) {
      throw new Error("This barcode is already assigned to another product.");
    }
  }

  const result = db.prepare(`
    UPDATE products
    SET
      name = ?,
      description = ?,
      cost_price = ?,
      selling_price = ?,
      stock_quantity = ?,
      barcode = CASE WHEN ? THEN ? ELSE barcode END,
      category = CASE WHEN ? THEN ? ELSE category END,
      brand = CASE WHEN ? THEN ? ELSE brand END,
      model = CASE WHEN ? THEN ? ELSE model END,
      photo_path = CASE WHEN ? THEN ? ELSE photo_path END,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
      AND deleted_at IS NULL
  `).run(
    input.name.trim(),
    input.description.trim(),
    input.costPrice,
    input.sellingPrice,
    input.stockQuantity,
    hasBarcode ? 1 : 0,
    barcode || null,
    hasCategory ? 1 : 0,
    input.category?.trim() || null,
    hasBrand ? 1 : 0,
    input.brand?.trim() || null,
    hasModel ? 1 : 0,
    input.model?.trim() || null,
    hasPhotoPath ? 1 : 0,
    input.photoPath ?? null,
    id
  );

  if (result.changes === 0) {
    throw new Error("Product not found.");
  }

  const row = db.prepare(`
    SELECT *
    FROM products
    WHERE id = ?
      AND deleted_at IS NULL
  `).get(id) as ProductRow;

  return mapProduct(row);
}


export function updateProductStock(
  id: string,
  stockQuantity: number
): ProductRecord {
  const db = getDatabase();

  const result = db.prepare(`
    UPDATE products
    SET
      stock_quantity = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
      AND deleted_at IS NULL
  `).run(stockQuantity, id);

  if (result.changes === 0) {
    throw new Error("Product not found.");
  }

  const row = db.prepare(`
    SELECT *
    FROM products
    WHERE id = ?
      AND deleted_at IS NULL
  `).get(id) as ProductRow;

  return mapProduct(row);
}

/**
 * Soft delete a product.
 * Keeps existing bill items, payments and stock history intact.
 */
export function deleteProduct(
  productId: string,
  deletedByUserId: string
): void {
  const db = getDatabase();

  if (!productId.trim()) {
    throw new Error("Invalid product ID.");
  }

  if (!deletedByUserId.trim()) {
    throw new Error("Invalid user ID.");
  }

  const result = db.prepare(`
    UPDATE products
    SET
      deleted_at = CURRENT_TIMESTAMP,
      deleted_by_user_id = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
      AND deleted_at IS NULL
  `).run(deletedByUserId, productId);

  if (result.changes === 0) {
    throw new Error("Product not found or already deleted.");
  }
}


/**
 * Update the locally stored photo path for an active product.
 */
export function updateProductPhotoPath(
  productId: string,
  photoPath: string
): void {
  const db = getDatabase();

  if (!productId.trim() || !photoPath.trim()) {
    throw new Error("Invalid product photo details.");
  }

  const result = db.prepare(`
    UPDATE products
    SET
      photo_path = ?,
      updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
      AND deleted_at IS NULL
  `).run(photoPath, productId);

  if (result.changes === 0) {
    throw new Error("Product not found.");
  }
}

/**
 * Get the stored photo path of an active product.
 */
export function getProductPhotoPath(
  productId: string
): string | null {
  const db = getDatabase();

  const row = db.prepare(`
    SELECT photo_path
    FROM products
    WHERE id = ?
      AND deleted_at IS NULL
  `).get(productId) as { photo_path: string | null } | undefined;

  return row?.photo_path ?? null;
}

