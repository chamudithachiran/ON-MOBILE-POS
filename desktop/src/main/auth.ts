
import {
  randomBytes,
  randomUUID,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { getDatabase } from "./database/database";

const OWNER_USERNAME = "admin";
const KEY_LENGTH = 64;

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, KEY_LENGTH).toString("hex");
  return `scrypt:${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  try {
    const [algorithm, salt, original] = stored.split(":");
    if (algorithm !== "scrypt" || !salt || !original) return false;

    const expected = Buffer.from(original, "hex");
    const supplied = scryptSync(password, salt, KEY_LENGTH);

    return expected.length === supplied.length &&
      timingSafeEqual(expected, supplied);
  } catch {
    return false;
  }
}

export function isOwnerSetupRequired(): boolean {
  const result = getDatabase()
    .prepare("SELECT COUNT(*) AS count FROM users")
    .get() as { count: number };

  return result.count === 0;
}

export function createInitialOwner(password: string) {
  if (!isOwnerSetupRequired()) {
    return { success: false, message: "Owner already exists." };
  }

  if (password.length < 10 || password.length > 256) {
    return { success: false, message: "Password must contain 10–256 characters." };
  }

  getDatabase().prepare(`
    INSERT INTO users (id, username, password_hash, role)
    VALUES (?, ?, ?, 'OWNER')
  `).run(randomUUID(), OWNER_USERNAME, hashPassword(password));

  return { success: true, message: "Owner account created." };
}

export function verifyLogin(username: string, password: string) {
  const user = getDatabase().prepare(`
    SELECT id, username, password_hash, is_active, role
    FROM users WHERE username = ? LIMIT 1
  `).get(username.trim()) as {
    id: string;
    username: string;
    password_hash: string;
    is_active: number;
    role: "OWNER" | "EMPLOYEE";
  } | undefined;

  if (!user || user.is_active !== 1 ||
      !verifyPassword(password, user.password_hash)) {
    return { success: false, message: "Invalid username or password." };
  }

  getDatabase().prepare(`
    UPDATE users
    SET last_login_at = CURRENT_TIMESTAMP,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(user.id);

  return {
    success: true,
    message: "Login successful.",
    user: { id: user.id, username: user.username, role: user.role },
  };
}
export function updateOwnerCredentials(
  ownerId: string,
  username: string,
  password: string
) {
  const cleanUsername = username.trim();

  if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(cleanUsername)) {
    return {
      success: false,
      message: "Username must be 3–30 valid characters.",
    };
  }

  if (password.length < 10 || password.length > 256) {
    return {
      success: false,
      message: "Password must contain 10–256 characters.",
    };
  }

  const database = getDatabase();

  const owner = database.prepare(`
    SELECT id, username, is_active
    FROM users
    WHERE id = ? AND role = 'OWNER'
  `).get(ownerId) as {
    id: string;
    username: string;
    is_active: number;
  } | undefined;

  if (!owner || owner.is_active !== 1) {
    return {
      success: false,
      message: "Active Owner account not found.",
    };
  }

  try {
    const result = database.prepare(`
      UPDATE users
      SET username = ?,
          password_hash = ?,
          updated_at = CURRENT_TIMESTAMP
      WHERE id = ? AND role = 'OWNER'
    `).run(
      cleanUsername,
      hashPassword(password),
      ownerId
    );

    if (result.changes !== 1) {
      return {
        success: false,
        message: "Owner account update failed.",
      };
    }

    return {
      success: true,
      message: "Owner credentials updated successfully.",
      user: {
        id: owner.id,
        username: cleanUsername,
        role: "OWNER" as const,
      },
    };
  } catch {
    return {
      success: false,
      message: "Username already exists.",
    };
  }
}
export function createEmployee(
  username: string,
  password: string
) {
  const cleanUsername = username.trim();

  if (!/^[a-zA-Z0-9_.-]{3,30}$/.test(cleanUsername)) {
    return { success: false, message: "Username must be 3–30 valid characters." };
  }

  if (password.length < 10 || password.length > 256) {
    return { success: false, message: "Password must contain 10–256 characters." };
  }

  try {
    getDatabase().prepare(`
      INSERT INTO users (id, username, password_hash, role)
      VALUES (?, ?, ?, 'EMPLOYEE')
    `).run(randomUUID(), cleanUsername, hashPassword(password));

    return { success: true, message: "Employee account created." };
  } catch {
    return { success: false, message: "Username already exists." };
  }
}

export function listEmployees() {
  return getDatabase().prepare(`
    SELECT id, username, is_active, created_at, last_login_at
    FROM users WHERE role = 'EMPLOYEE'
    ORDER BY created_at DESC
  `).all();
}

export function setEmployeeActive(id: string, active: boolean) {
  const result = getDatabase().prepare(`
    UPDATE users
    SET is_active = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND role = 'EMPLOYEE'
  `).run(active ? 1 : 0, id);

  return {
    success: result.changes > 0,
    message: result.changes > 0 ? "Employee updated." : "Employee not found.",
  };
}

export function resetEmployeePassword(id: string, password: string) {
  if (password.length < 10 || password.length > 256) {
    return { success: false, message: "Password must contain 10–256 characters." };
  }

  const result = getDatabase().prepare(`
    UPDATE users
    SET password_hash = ?, updated_at = CURRENT_TIMESTAMP
    WHERE id = ? AND role = 'EMPLOYEE'
  `).run(hashPassword(password), id);

  return {
    success: result.changes > 0,
    message: result.changes > 0 ? "Password reset successfully." : "Employee not found.",
  };
}
