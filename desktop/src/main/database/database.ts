
import Database from "better-sqlite3";
import { app } from "electron";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

let database: Database.Database | null = null;

export function initializeDatabase(): Database.Database {
  if (database) return database;

  const databaseDirectory = join(app.getPath("userData"), "database");
  mkdirSync(databaseDirectory, { recursive: true });

  const databasePath = join(databaseDirectory, "mobix-repair-pos.sqlite");
  database = new Database(databasePath);

  database.pragma("journal_mode = WAL");
  database.pragma("foreign_keys = ON");
  database.pragma("busy_timeout = 5000");

  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1)),
      role TEXT NOT NULL DEFAULT 'OWNER'
        CHECK (role IN ('OWNER', 'EMPLOYEE')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      last_login_at TEXT
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS sync_queue (
      id TEXT PRIMARY KEY,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      operation TEXT NOT NULL
        CHECK (operation IN ('CREATE', 'UPDATE', 'DELETE')),
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'SYNCING', 'SYNCED', 'FAILED', 'CONFLICT')),
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      synced_at TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_sync_queue_status
    ON sync_queue(status, created_at);
  `);

  // Upgrade existing databases without deleting user data.
  const userColumns = database
    .prepare("PRAGMA table_info(users)")
    .all() as { name: string }[];

  if (!userColumns.some((column) => column.name === "role")) {
    database.exec(`
      ALTER TABLE users
      ADD COLUMN role TEXT NOT NULL DEFAULT 'OWNER'
      CHECK (role IN ('OWNER', 'EMPLOYEE'));
    `);
  }

  // Migration 3: Repair Management.
  database.exec(`
    CREATE TABLE IF NOT EXISTS repairs (
      id TEXT PRIMARY KEY,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL,
      device TEXT NOT NULL,
      issue TEXT NOT NULL,
      estimated_cost REAL NOT NULL DEFAULT 0
        CHECK (estimated_cost >= 0),
      status TEXT NOT NULL DEFAULT 'RECEIVED'
        CHECK (
          status IN (
            'RECEIVED',
            'REPAIRING',
            'WAITING FOR PARTS',
            'COMPLETED'
          )
        ),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_repairs_created_at
    ON repairs(created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_repairs_status
    ON repairs(status);

    INSERT OR IGNORE INTO schema_migrations (version)
    VALUES (3);
  `);
  // Migration 4: Products / Inventory.
  database.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      product_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      cost_price REAL NOT NULL DEFAULT 0
        CHECK (cost_price >= 0),
      selling_price REAL NOT NULL DEFAULT 0
        CHECK (selling_price >= 0),
      stock_quantity INTEGER NOT NULL DEFAULT 0
        CHECK (stock_quantity >= 0),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_products_name
    ON products(name);

    CREATE INDEX IF NOT EXISTS idx_products_code
    ON products(product_code);

    INSERT OR IGNORE INTO schema_migrations (version)
    VALUES (4);
  `);

    // Migration 4: Products / Inventory.
  database.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY,
      product_code TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      cost_price REAL NOT NULL DEFAULT 0
        CHECK (cost_price >= 0),
      selling_price REAL NOT NULL DEFAULT 0
        CHECK (selling_price >= 0),
      stock_quantity INTEGER NOT NULL DEFAULT 0
        CHECK (stock_quantity >= 0),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_products_name
    ON products(name);

    CREATE INDEX IF NOT EXISTS idx_products_code
    ON products(product_code);

    INSERT OR IGNORE INTO schema_migrations (version)
    VALUES (4);
  `);

    // Migration 5: Repair Billing.
  database.exec(`
    CREATE TABLE IF NOT EXISTS repair_bills (
      id TEXT PRIMARY KEY,
      bill_number TEXT NOT NULL UNIQUE,
      repair_id TEXT NOT NULL UNIQUE
        REFERENCES repairs(id) ON DELETE RESTRICT,
      total_amount REAL NOT NULL
        CHECK (total_amount > 0),
      created_by_user_id TEXT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS repair_bill_payments (
      id TEXT PRIMARY KEY,
      bill_id TEXT NOT NULL
        REFERENCES repair_bills(id) ON DELETE RESTRICT,
      amount REAL NOT NULL
        CHECK (amount > 0),
      payment_method TEXT NOT NULL
        CHECK (
          payment_method IN (
            'CASH',
            'CARD',
            'BANK_TRANSFER',
            'OTHER'
          )
        ),
      received_by_user_id TEXT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_repair_bills_created_at
    ON repair_bills(created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_repair_bill_payments_bill_id
    ON repair_bill_payments(bill_id);

    INSERT OR IGNORE INTO schema_migrations (version)
    VALUES (5);
  `);

    // Migration 6: Customer Billing.
  database.exec(`
    CREATE TABLE IF NOT EXISTS customer_bills (
      id TEXT PRIMARY KEY,
      bill_number TEXT NOT NULL UNIQUE,
      customer_name TEXT NOT NULL,
      customer_phone TEXT NOT NULL DEFAULT '',
      subtotal REAL NOT NULL CHECK (subtotal >= 0),
      discount_amount REAL NOT NULL DEFAULT 0
        CHECK (discount_amount >= 0),
      total_amount REAL NOT NULL CHECK (total_amount > 0),
      created_by_user_id TEXT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS customer_bill_items (
      id TEXT PRIMARY KEY,
      bill_id TEXT NOT NULL
        REFERENCES customer_bills(id) ON DELETE CASCADE,
      product_id TEXT NOT NULL
        REFERENCES products(id) ON DELETE RESTRICT,
      product_code TEXT NOT NULL,
      product_name TEXT NOT NULL,
      unit_price REAL NOT NULL CHECK (unit_price >= 0),
      quantity INTEGER NOT NULL CHECK (quantity > 0),
      line_total REAL NOT NULL CHECK (line_total >= 0)
    );

    CREATE INDEX IF NOT EXISTS idx_customer_bills_created_at
    ON customer_bills(created_at DESC);

    CREATE INDEX IF NOT EXISTS idx_customer_bills_created_by
    ON customer_bills(created_by_user_id);

    CREATE INDEX IF NOT EXISTS idx_customer_bill_items_bill
    ON customer_bill_items(bill_id);

    CREATE TABLE IF NOT EXISTS customer_bill_payments (
      id TEXT PRIMARY KEY,
      bill_id TEXT NOT NULL
        REFERENCES customer_bills(id) ON DELETE RESTRICT,
      amount REAL NOT NULL CHECK (amount > 0),
      payment_method TEXT NOT NULL
        CHECK (
          payment_method IN (
            'CASH',
            'CARD',
            'BANK_TRANSFER',
            'OTHER'
          )
        ),
      received_by_user_id TEXT NOT NULL
        REFERENCES users(id) ON DELETE RESTRICT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_customer_bill_payments_bill
    ON customer_bill_payments(bill_id);

    CREATE INDEX IF NOT EXISTS idx_customer_bill_payments_receiver
    ON customer_bill_payments(received_by_user_id);

    INSERT OR IGNORE INTO schema_migrations (version)
    VALUES (6);
  `);

    // Migration 7: Repair Intake Advance Payments.
  const migration7 = database.transaction(() => {
    database!.exec(`
      CREATE TABLE IF NOT EXISTS repair_advance_payments (
        id TEXT PRIMARY KEY,
        repair_id TEXT NOT NULL
          REFERENCES repairs(id) ON DELETE RESTRICT,
        amount REAL NOT NULL CHECK (amount > 0),
        payment_method TEXT NOT NULL
          CHECK (
            payment_method IN (
              'CASH',
              'CARD',
              'BANK_TRANSFER',
              'OTHER'
            )
          ),
        received_by_user_id TEXT NOT NULL
          REFERENCES users(id) ON DELETE RESTRICT,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      CREATE INDEX IF NOT EXISTS idx_repair_advance_payments_repair
      ON repair_advance_payments(repair_id, created_at);

      CREATE INDEX IF NOT EXISTS idx_repair_advance_payments_receiver
      ON repair_advance_payments(received_by_user_id);
    `);

    database!.prepare(`
      INSERT OR IGNORE INTO schema_migrations (version)
      VALUES (7)
    `).run();
  });

  migration7();

    // Migration 8: Customer Bill Soft Delete.
  const migration8 = database.transaction(() => {
    const columns = database!
      .prepare("PRAGMA table_info(customer_bills)")
      .all() as { name: string }[];

    if (!columns.some((column) => column.name === "deleted_at")) {
      database!.exec(`
        ALTER TABLE customer_bills
        ADD COLUMN deleted_at TEXT;
      `);
    }

    if (
      !columns.some((column) => column.name === "deleted_by_user_id")
    ) {
      database!.exec(`
        ALTER TABLE customer_bills
        ADD COLUMN deleted_by_user_id TEXT
        REFERENCES users(id) ON DELETE RESTRICT;
      `);
    }

    database!.prepare(`
      INSERT OR IGNORE INTO schema_migrations (version)
      VALUES (8)
    `).run();
  });

  migration8();

    // Migration 9: Repair Bill Soft Delete.
  const migration9 = database.transaction(() => {
    const columns = database!
      .prepare("PRAGMA table_info(repair_bills)")
      .all() as { name: string }[];

    if (!columns.some((column) => column.name === "deleted_at")) {
      database!.exec(`
        ALTER TABLE repair_bills
        ADD COLUMN deleted_at TEXT;
      `);
    }

    if (
      !columns.some((column) => column.name === "deleted_by_user_id")
    ) {
      database!.exec(`
        ALTER TABLE repair_bills
        ADD COLUMN deleted_by_user_id TEXT
        REFERENCES users(id) ON DELETE RESTRICT;
      `);
    }

    database!.prepare(`
      INSERT OR IGNORE INTO schema_migrations (version)
      VALUES (9)
    `).run();
  });

  migration9();


  // Migration 10: Repair Management Soft Delete.
  const migration10 = database.transaction(() => {
    const columns = database!
      .prepare("PRAGMA table_info(repairs)")
      .all() as { name: string }[];

    if (!columns.some((column) => column.name === "deleted_at")) {
      database!.exec(`
        ALTER TABLE repairs
        ADD COLUMN deleted_at TEXT;
      `);
    }

    if (
      !columns.some((column) => column.name === "deleted_by_user_id")
    ) {
      database!.exec(`
        ALTER TABLE repairs
        ADD COLUMN deleted_by_user_id TEXT
        REFERENCES users(id) ON DELETE RESTRICT;
      `);
    }

    database!.exec(`
      CREATE INDEX IF NOT EXISTS idx_repairs_deleted_at
      ON repairs(deleted_at);
    `);

    database!.prepare(`
      INSERT OR IGNORE INTO schema_migrations (version)
      VALUES (10)
    `).run();
  });

  migration10();

    // Migration 11: Products Soft Delete.
  const migration11 = database.transaction(() => {
    const columns = database!
      .prepare("PRAGMA table_info(products)")
      .all() as { name: string }[];

    if (!columns.some((column) => column.name === "deleted_at")) {
      database!.exec(`
        ALTER TABLE products
        ADD COLUMN deleted_at TEXT;
      `);
    }

    if (
      !columns.some((column) => column.name === "deleted_by_user_id")
    ) {
      database!.exec(`
        ALTER TABLE products
        ADD COLUMN deleted_by_user_id TEXT
        REFERENCES users(id) ON DELETE RESTRICT;
      `);
    }

    database!.exec(`
      CREATE INDEX IF NOT EXISTS idx_products_deleted_at
      ON products(deleted_at);
    `);

    database!.prepare(`
      INSERT OR IGNORE INTO schema_migrations (version)
      VALUES (11)
    `).run();
  });

  migration11();
  // Migration 12: Repair Bill Discount.
  const migration12 = database.transaction(() => {
    const columns = database!
      .prepare("PRAGMA table_info(repair_bills)")
      .all() as { name: string }[];

    if (!columns.some((column) => column.name === "discount_amount")) {
      database!.exec(`
        ALTER TABLE repair_bills
        ADD COLUMN discount_amount REAL NOT NULL DEFAULT 0;
      `);
    }

    database!.prepare(`
      INSERT OR IGNORE INTO schema_migrations (version)
      VALUES (12)
    `).run();
  });

  migration12();



  // Migration 13: Product Photo Catalog Metadata.
  const migration13 = database.transaction(() => {
    const columns = database!
      .prepare("PRAGMA table_info(products)")
      .all() as { name: string }[];

    if (!columns.some((column) => column.name === "category")) {
      database!.exec(`
        ALTER TABLE products
        ADD COLUMN category TEXT;
      `);
    }

    if (!columns.some((column) => column.name === "brand")) {
      database!.exec(`
        ALTER TABLE products
        ADD COLUMN brand TEXT;
      `);
    }

    if (!columns.some((column) => column.name === "model")) {
      database!.exec(`
        ALTER TABLE products
        ADD COLUMN model TEXT;
      `);
    }

    if (!columns.some((column) => column.name === "photo_path")) {
      database!.exec(`
        ALTER TABLE products
        ADD COLUMN photo_path TEXT;
      `);
    }

    database!.prepare(`
      INSERT OR IGNORE INTO schema_migrations (version)
      VALUES (13)
    `).run();
  });

  migration13();
  // Migration 14: Save Product Cost At Sale.
  const migration14 = database.transaction(() => {
    const columns = database!
      .prepare("PRAGMA table_info(customer_bill_items)")
      .all() as { name: string }[];

    if (!columns.some((column) => column.name === "cost_price_at_sale")) {
      database!.exec(`
        ALTER TABLE customer_bill_items
        ADD COLUMN cost_price_at_sale REAL;
      `);
    }

    database!.prepare(`
      INSERT OR IGNORE INTO schema_migrations (version)
      VALUES (14)
    `).run();
  });

  migration14();



  // Migration 15: Add Unique Product Barcodes.
  const migration15 = database.transaction(() => {
    const columns = database!
      .prepare("PRAGMA table_info(products)")
      .all() as { name: string }[];

    if (!columns.some((column) => column.name === "barcode")) {
      database!.exec(`
        ALTER TABLE products
        ADD COLUMN barcode TEXT
      `);
    }

    // Normalize existing barcode values.
    database!.exec(`
      UPDATE products
      SET barcode = TRIM(barcode)
      WHERE barcode IS NOT NULL
    `);

    // Stop migration if existing barcodes contain duplicates.
    const duplicates = database!
      .prepare(`
        SELECT barcode
        FROM products
        WHERE barcode IS NOT NULL
          AND barcode <> ''
        GROUP BY barcode
        HAVING COUNT(*) > 1
      `)
      .all() as { barcode: string }[];

    if (duplicates.length > 0) {
      throw new Error(
        "Migration 15 stopped: Duplicate product barcodes found. Please resolve them before continuing."
      );
    }

    const products = database!
      .prepare("SELECT id, barcode FROM products ORDER BY product_code")
      .all() as { id: string; barcode: string | null }[];

    // Keep all existing barcode numbers reserved.
    const usedBarcodes = new Set(
      products
        .map((product) => product.barcode)
        .filter((barcode): barcode is string => Boolean(barcode))
    );

    const updateBarcode = database!.prepare(`
      UPDATE products
      SET barcode = ?
      WHERE id = ?
    `);

    let nextNumber = 1;

    products.forEach((product) => {
      if (product.barcode) return;

      let barcode = "";

      do {
        barcode = `200${String(nextNumber).padStart(9, "0")}`;
        nextNumber++;
      } while (usedBarcodes.has(barcode));

      updateBarcode.run(barcode, product.id);
      usedBarcodes.add(barcode);
    });

    // Enforce barcode uniqueness.
    database!.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_products_barcode
      ON products(barcode)
    `);

    database!
      .prepare(`
        INSERT OR IGNORE INTO schema_migrations (version)
        VALUES (15)
      `)
      .run();
  });

  const migration15Applied = database
    .prepare("SELECT 1 FROM schema_migrations WHERE version = 15")
    .get();

  if (!migration15Applied) {
    migration15();
  }

    // Migration 16: Repair Bill Product Items.
  const migration16 = database.transaction(() => {
    const repairBillColumns = database!
      .prepare("PRAGMA table_info(repair_bills)")
      .all() as { name: string }[];

    const repairChargeColumnAdded = !repairBillColumns.some(
      (column) => column.name === "repair_charge"
    );

    if (repairChargeColumnAdded) {
      database!.exec(`
        ALTER TABLE repair_bills
        ADD COLUMN repair_charge REAL NOT NULL DEFAULT 0
      `);

      // Restore the original repair charge for existing bills.
      // Existing total_amount already contains the discounted final total.
      database!.exec(`
        UPDATE repair_bills
        SET repair_charge = total_amount + discount_amount
      `);
    }

    database!.exec(`
      CREATE TABLE IF NOT EXISTS repair_bill_items (
        id TEXT PRIMARY KEY,
        bill_id TEXT NOT NULL,
        product_id TEXT NOT NULL,
        product_code TEXT NOT NULL,
        product_name TEXT NOT NULL,
        unit_price REAL NOT NULL,
        quantity INTEGER NOT NULL,
        line_total REAL NOT NULL,
        cost_price_at_sale REAL NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

        FOREIGN KEY (bill_id)
          REFERENCES repair_bills(id)
          ON DELETE CASCADE,

        FOREIGN KEY (product_id)
          REFERENCES products(id)
          ON DELETE RESTRICT,

        CHECK (quantity > 0),
        CHECK (unit_price >= 0),
        CHECK (line_total >= 0),
        CHECK (cost_price_at_sale >= 0)
      );

      CREATE INDEX IF NOT EXISTS idx_repair_bill_items_bill_id
      ON repair_bill_items(bill_id);
    `);

    database!
      .prepare(`
        INSERT OR IGNORE INTO schema_migrations (version)
        VALUES (16)
      `)
      .run();
  });

  const migration16Applied = database
    .prepare("SELECT 1 FROM schema_migrations WHERE version = 16")
    .get();

  if (!migration16Applied) {
    migration16();
  }

  // Migration 17: Repair Bill Replacement Parts.
  const migration17 = database.transaction(() => {
    database!.exec(`
      CREATE TABLE IF NOT EXISTS repair_bill_parts (
        id TEXT PRIMARY KEY,
        bill_id TEXT NOT NULL,
        part_type TEXT NOT NULL,
        product_id TEXT,
        product_code TEXT NOT NULL DEFAULT '',
        product_name TEXT NOT NULL,
        cost_price_at_sale REAL NOT NULL DEFAULT 0,
        unit_price REAL NOT NULL,
        quantity INTEGER NOT NULL,
        line_total REAL NOT NULL,
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

        FOREIGN KEY (bill_id)
          REFERENCES repair_bills(id)
          ON DELETE CASCADE,

        FOREIGN KEY (product_id)
          REFERENCES products(id)
          ON DELETE RESTRICT,

        CHECK (part_type IN ('STOCK', 'EXTERNAL')),
        CHECK (
          (part_type = 'STOCK' AND product_id IS NOT NULL)
          OR
          (part_type = 'EXTERNAL' AND product_id IS NULL)
        ),
        CHECK (cost_price_at_sale >= 0),
        CHECK (unit_price >= 0),
        CHECK (quantity > 0),
        CHECK (line_total >= 0)
      );

      CREATE INDEX IF NOT EXISTS idx_repair_bill_parts_bill_id
      ON repair_bill_parts(bill_id);
    `);

    database!
      .prepare(`
        INSERT OR IGNORE INTO schema_migrations (version)
        VALUES (17)
      `)
      .run();
  });

  const migration17Applied = database
    .prepare("SELECT 1 FROM schema_migrations WHERE version = 17")
    .get();

  if (!migration17Applied) {
    migration17();
  }
  // Migration 18: Sequential Repair Bill Numbers.
  const migration18 = database.transaction(() => {
    const bills = database!
      .prepare(`
        SELECT id
        FROM repair_bills
        ORDER BY created_at ASC, id ASC
      `)
      .all() as { id: string }[];

    const setTemporaryNumber = database!.prepare(`
      UPDATE repair_bills
      SET bill_number = ?
      WHERE id = ?
    `);

    const setSequentialNumber = database!.prepare(`
      UPDATE repair_bills
      SET bill_number = ?
      WHERE id = ?
    `);

    for (const bill of bills) {
      setTemporaryNumber.run(`__RB_TMP__${bill.id}`, bill.id);
    }

    bills.forEach((bill, index) => {
      const billNumber = `RB-${String(index + 1).padStart(4, "0")}`;
      setSequentialNumber.run(billNumber, bill.id);
    });

    database!
      .prepare(`
        INSERT OR IGNORE INTO schema_migrations (version)
        VALUES (18)
      `)
      .run();
  });

  const migration18Applied = database
    .prepare("SELECT 1 FROM schema_migrations WHERE version = 18")
    .get();

  if (!migration18Applied) {
    migration18();
  }

  // Migration 19: Store Received Amount and Change for Payments.
  const migration19 = database.transaction(() => {
    const addPaymentColumns = (
      table: "customer_bill_payments" | "repair_bill_payments"
    ) => {
      const columns = database!
        .prepare(`PRAGMA table_info(${table})`)
        .all() as { name: string }[];

      if (!columns.some((column) => column.name === "received_amount")) {
        database!.exec(`
          ALTER TABLE ${table}
          ADD COLUMN received_amount REAL NOT NULL DEFAULT 0
        `);

        database!.exec(`
          UPDATE ${table}
          SET received_amount = amount
        `);
      }

      if (!columns.some((column) => column.name === "change_amount")) {
        database!.exec(`
          ALTER TABLE ${table}
          ADD COLUMN change_amount REAL NOT NULL DEFAULT 0
        `);
      }
    };

    addPaymentColumns("customer_bill_payments");
    addPaymentColumns("repair_bill_payments");

    database!
      .prepare(`
        INSERT OR IGNORE INTO schema_migrations (version)
        VALUES (19)
      `)
      .run();
  });

  const migration19Applied = database
    .prepare("SELECT 1 FROM schema_migrations WHERE version = 19")
    .get();

  if (!migration19Applied) {
    migration19();
  }

  // Migration 20: Initialize sequential Customer Bill numbers.
  const migration20 = database.transaction(() => {
    database!.exec(`
      CREATE TABLE IF NOT EXISTS bill_number_sequences (
        bill_type TEXT PRIMARY KEY,
        next_number INTEGER NOT NULL CHECK (next_number > 0)
      );
    `);

    database!
      .prepare(`
        INSERT OR IGNORE INTO bill_number_sequences (
          bill_type,
          next_number
        )
        SELECT
          'CUSTOMER',
          COALESCE(
            MAX(CAST(SUBSTR(bill_number, 4) AS INTEGER)),
            0
          ) + 1
        FROM customer_bills
        WHERE bill_number GLOB 'CB-[0-9]*'
          AND SUBSTR(bill_number, 4) NOT GLOB '*[^0-9]*'
      `)
      .run();

    database!
      .prepare(`
        INSERT OR IGNORE INTO schema_migrations (version)
        VALUES (20)
      `)
      .run();
  });

  const migration20Applied = database
    .prepare("SELECT 1 FROM schema_migrations WHERE version = 20")
    .get();

  if (!migration20Applied) {
    migration20();
  }

  // Migration 21: Allow barcode reuse after product soft deletion.
  const migration21 = database.transaction(() => {
    database!.exec(`
      DROP INDEX IF EXISTS idx_products_barcode;

      CREATE UNIQUE INDEX idx_products_barcode
      ON products(barcode)
      WHERE barcode IS NOT NULL
        AND barcode <> ''
        AND deleted_at IS NULL;
    `);

    database!
      .prepare(`
        INSERT OR IGNORE INTO schema_migrations (version)
        VALUES (21)
      `)
      .run();
  });

  const migration21Applied = database
    .prepare("SELECT 1 FROM schema_migrations WHERE version = 21")
    .get();

  if (!migration21Applied) {
    migration21();
  }

  // Migration 22: Separate Repair Products inventory and technician labour cost.
  const migration22 = database.transaction(() => {
    database!.exec(`
      CREATE TABLE IF NOT EXISTS repair_products (
        id TEXT PRIMARY KEY,
        product_code TEXT NOT NULL UNIQUE,
        part_name TEXT NOT NULL,
        brand_model TEXT NOT NULL DEFAULT '',
        cost_price REAL NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
        selling_price REAL NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
        stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
        created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        deleted_at TEXT,
        deleted_by_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT
      );

      CREATE INDEX IF NOT EXISTS idx_repair_products_deleted_at
      ON repair_products(deleted_at);
    `);

    const partColumns = database!
      .prepare("PRAGMA table_info(repair_bill_parts)")
      .all() as { name: string }[];

    if (!partColumns.some((column) => column.name === "repair_product_id")) {
      database!.exec(`
        ALTER TABLE repair_bill_parts
        ADD COLUMN repair_product_id TEXT
        REFERENCES repair_products(id) ON DELETE RESTRICT;
      `);
    }

    const billColumns = database!
      .prepare("PRAGMA table_info(repair_bills)")
      .all() as { name: string }[];

    if (!billColumns.some((column) => column.name === "technician_labour_cost")) {
      database!.exec(`
        ALTER TABLE repair_bills
        ADD COLUMN technician_labour_cost REAL NOT NULL DEFAULT 0
        CHECK (technician_labour_cost >= 0);
      `);
    }

    database!.prepare(`
      INSERT OR IGNORE INTO schema_migrations (version)
      VALUES (22)
    `).run();
  });

  const migration22Applied = database
    .prepare("SELECT 1 FROM schema_migrations WHERE version = 22")
    .get();

  if (!migration22Applied) {
    migration22();
  }

  // Migration 23: Allow independent repair billing and preserve bill snapshots.
  const migration23Applied = database
    .prepare("SELECT 1 FROM schema_migrations WHERE version = 23")
    .get();

  if (!migration23Applied) {
    const foreignKeysWereEnabled =
      database.pragma("foreign_keys", { simple: true }) === 1;

    database.pragma("foreign_keys = OFF");

    try {
      const migration23 = database.transaction(() => {
        const countRows = (table: string): number =>
          (database!.prepare(`SELECT COUNT(*) AS count FROM ${table}`).get() as {
            count: number;
          }).count;

        const beforeCounts = {
          bills: countRows("repair_bills"),
          items: countRows("repair_bill_items"),
          parts: countRows("repair_bill_parts"),
          payments: countRows("repair_bill_payments"),
        };

        database!.exec(`
          CREATE TABLE repair_bills_new (
            id TEXT PRIMARY KEY,
            bill_number TEXT NOT NULL UNIQUE,
            repair_id TEXT
              REFERENCES repairs(id) ON DELETE RESTRICT,
            total_amount REAL NOT NULL CHECK (total_amount > 0),
            created_by_user_id TEXT NOT NULL
              REFERENCES users(id) ON DELETE RESTRICT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            deleted_at TEXT,
            deleted_by_user_id TEXT
              REFERENCES users(id) ON DELETE RESTRICT,
            discount_amount REAL NOT NULL DEFAULT 0,
            repair_charge REAL NOT NULL DEFAULT 0,
            technician_labour_cost REAL NOT NULL DEFAULT 0
              CHECK (technician_labour_cost >= 0),
            customer_name TEXT NOT NULL DEFAULT '',
            customer_phone TEXT NOT NULL DEFAULT '',
            device TEXT NOT NULL DEFAULT '',
            issue TEXT NOT NULL DEFAULT '',
            repair_status TEXT
          );

          INSERT INTO repair_bills_new (
            id,
            bill_number,
            repair_id,
            total_amount,
            created_by_user_id,
            created_at,
            updated_at,
            deleted_at,
            deleted_by_user_id,
            discount_amount,
            repair_charge,
            technician_labour_cost,
            customer_name,
            customer_phone,
            device,
            issue,
            repair_status
          )
          SELECT
            b.id,
            b.bill_number,
            b.repair_id,
            b.total_amount,
            b.created_by_user_id,
            b.created_at,
            b.updated_at,
            b.deleted_at,
            b.deleted_by_user_id,
            b.discount_amount,
            b.repair_charge,
            b.technician_labour_cost,
            COALESCE(r.customer_name, ''),
            COALESCE(r.customer_phone, ''),
            COALESCE(r.device, ''),
            COALESCE(r.issue, ''),
            r.status
          FROM repair_bills b
          LEFT JOIN repairs r ON r.id = b.repair_id;

          DROP TABLE repair_bills;

          ALTER TABLE repair_bills_new RENAME TO repair_bills;

          CREATE INDEX idx_repair_bills_created_at
            ON repair_bills(created_at DESC);
        `);

        const afterCounts = {
          bills: countRows("repair_bills"),
          items: countRows("repair_bill_items"),
          parts: countRows("repair_bill_parts"),
          payments: countRows("repair_bill_payments"),
        };

        if (JSON.stringify(beforeCounts) !== JSON.stringify(afterCounts)) {
          throw new Error(
            "Migration 23 stopped: existing bill or child record counts changed."
          );
        }

        const missingSnapshots = countRows(`
          (SELECT id FROM repair_bills
           WHERE customer_name = ''
              OR customer_phone = ''
              OR device = ''
              OR issue = '')
        `);

        if (missingSnapshots !== 0) {
          throw new Error(
            "Migration 23 stopped: some existing bills have incomplete snapshots."
          );
        }

        const foreignKeyErrors = database!.pragma("foreign_key_check") as unknown[];

        if (foreignKeyErrors.length !== 0) {
          throw new Error(
            "Migration 23 stopped: foreign key validation failed."
          );
        }

        database!.prepare(`
          INSERT INTO schema_migrations (version)
          VALUES (23)
        `).run();
      });

      migration23();
    } finally {
      database.pragma(
        foreignKeysWereEnabled ? "foreign_keys = ON" : "foreign_keys = OFF"
      );
    }


  }
  // Migration 24: Dynamic Repair Product Categories.
  const migration24Applied = database
    .prepare("SELECT 1 FROM schema_migrations WHERE version = 24")
    .get();

  if (!migration24Applied) {
    const migration24 = database.transaction(() => {
      database!.exec(`
        CREATE TABLE IF NOT EXISTS repair_product_categories (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL UNIQUE COLLATE NOCASE
            CHECK (length(trim(name)) BETWEEN 1 AND 100),
          created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        INSERT INTO repair_product_categories (id, name)
        VALUES ('uncategorized', 'Uncategorized');
      `);

      const columns = database!
        .prepare("PRAGMA table_info(repair_products)")
        .all() as { name: string }[];

      if (!columns.some((column) => column.name === "category_id")) {
        database!.exec(`
          ALTER TABLE repair_products
          ADD COLUMN category_id TEXT
          REFERENCES repair_product_categories(id)
          ON DELETE RESTRICT;
        `);
      }

      database!.exec(`
        UPDATE repair_products
        SET category_id = 'uncategorized'
        WHERE category_id IS NULL;

        CREATE INDEX IF NOT EXISTS idx_repair_products_category_id
        ON repair_products(category_id);
      `);

      const violations = database!
        .prepare("PRAGMA foreign_key_check")
        .all() as unknown[];

      if (violations.length > 0) {
        throw new Error("Migration 24 foreign key validation failed.");
      }

      database!.prepare(`
        INSERT INTO schema_migrations (version)
        VALUES (24)
      `).run();
    });

    migration24();
  }

  database.exec(`
    INSERT OR IGNORE INTO schema_migrations (version)
    VALUES (1);

    INSERT OR IGNORE INTO schema_migrations (version)
    VALUES (2);
  `);

  console.log("MOBIX REPAIR POS database initialized");
  console.log("Database location:", databasePath);

  return database;
}

export function getDatabase(): Database.Database {
  if (!database) {
    throw new Error("Database has not been initialized.");
  }

  return database;
}

export function closeDatabase(): void {
  if (database) {
    database.close();
    database = null;
  }
}

