
import {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  type IpcMainInvokeEvent,
} from "electron";
import { join, extname } from "node:path";
import {
  mkdir,
  copyFile,
  stat,
  unlink,
  readFile,
} from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import {
  startProductionServer,
  stopProductionServer,
} from "./production-server";
import { getDashboardSummary, getDailySalesReport, getSalesAnalysisReport, SalesAnalysisGranularity } from "./database/dashboard";

import { initializeDatabase, closeDatabase } from "./database/database";
import {
  initializeAutoUpdater,
  getUpdateState,
  checkForAppUpdates,
  downloadAppUpdate,
  installAppUpdate,
} from "./auto-updater";
import {
  runProtectedOperation,
  getMaintenanceState,
} from "./update-maintenance";

import {
  createInitialOwner,
  isOwnerSetupRequired,
  verifyLogin,
  updateOwnerCredentials,
  createEmployee,
  listEmployees,
  setEmployeeActive,
  resetEmployeePassword,
} from "./auth";

import {
  createRepair,
  listRepairs,
  updateRepair,
  addRepairAdvancePayment,
  listRepairAdvancePayments,
  deleteRepair,
  type RepairInput,
  type RepairStatus,
  type RepairAdvancePaymentInput,
  type RepairPaymentMethod,
} from "./database/repairs";

import {
  listProducts,
  createProduct,
  updateProduct,
  updateProductStock,
  deleteProduct,
  updateProductPhotoPath,
  getProductPhotoPath,
  type ProductInput,
} from "./database/products";

import {
  listRepairProducts,
  createRepairProduct,
  updateRepairProduct,
  updateRepairProductStock,
  deleteRepairProduct,
  type RepairProductInput,
} from "./database/repair-products";

import {
  listRepairProductCategories,
  createRepairProductCategory,
  updateRepairProductCategory,
} from "./database/repair-product-categories";

import {
  createRepairBill,
  listRepairBills,
  addRepairBillPayment,
  deleteRepairBill,
  getRepairBillSummary,
  type RepairBillInput,
  type PaymentMethod,
  type RepairBillSummary,
} from "./database/repair-billing";

import {
  createCustomerBill,
  listCustomerBills,
  addCustomerBillPayment,
  deleteCustomerBill,
  getProductSalesSummary,
  getCustomerBillSummary,
  type CustomerBillInput,
  type CustomerBillSummary,
} from "./database/customer-billing";
import { getRepairProductSalesSummary } from "./database/repair-product-summary";
const existingUserDataPath = join(app.getPath("appData"), "desktop");

mkdirSync(existingUserDataPath, { recursive: true });

app.setPath("userData", existingUserDataPath);
let mainWindow: BrowserWindow | null = null;

let updateApprovalPending = false;
let updateShutdownAuthorized = false;

let rendererBillingSafety: {
  ownerId: string;
  webContentsId: number;
  blocked: boolean;
  confirmedAt: number;
  consumed: boolean;
} | null = null;

const hasSingleInstanceLock =
  app.requestSingleInstanceLock();

if (!hasSingleInstanceLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!mainWindow || mainWindow.isDestroyed()) {
      return;
    }

    if (mainWindow.isMinimized()) {
      mainWindow.restore();
    }

    mainWindow.show();
    mainWindow.focus();
  });
}

function notifyDashboardUpdated() {
  for (const window of BrowserWindow.getAllWindows()) {
    if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
      window.webContents.send("dashboard:updated");
    }
  }
}

let currentUser: {
  id: string;
  username: string;
  role: "OWNER" | "EMPLOYEE";
} | null = null;

const DEV_URL =
  process.env.NEXT_DEV_SERVER_URL || "http://localhost:3000";

let APP_URL = DEV_URL;

function isTrustedUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    const expected = new URL(APP_URL);

    return (
      parsed.origin === expected.origin &&
      parsed.pathname === expected.pathname
    );
  } catch {
    return false;
  }
}

function assertTrustedWindow(event: IpcMainInvokeEvent) {
  if (
    !mainWindow ||
    event.sender !== mainWindow.webContents ||
    !isTrustedUrl(event.senderFrame?.url ?? "")
  ) {
    throw new Error("Unauthorized IPC request.");
  }
}

// DATABASE-VERIFIED AUTHENTICATION

function assertAuthenticated(event: IpcMainInvokeEvent) {
  assertTrustedWindow(event);

  if (!currentUser) {
    throw new Error("Please log in to continue.");
  }

  if (currentUser.role !== "OWNER" && currentUser.role !== "EMPLOYEE") {
    resetRendererBillingSafety();
    currentUser = null;
    throw new Error("Invalid account permissions.");
  }
}

function assertOwner(event: IpcMainInvokeEvent) {
  assertAuthenticated(event);

  if (currentUser?.role !== "OWNER") {
    throw new Error("Owner access required.");
  }
}

// REPAIR VALIDATION

function isValidRepairInput(
  value: unknown
): value is RepairInput {
  if (!value || typeof value !== "object") {
    return false;
  }

  const input = value as Record<string, unknown>;

  return (
    typeof input.customerName === "string" &&
    input.customerName.trim().length > 0 &&
    input.customerName.trim().length <= 150 &&
    typeof input.customerPhone === "string" &&
    input.customerPhone.trim().length <= 30 &&
    typeof input.device === "string" &&
    input.device.trim().length > 0 &&
    input.device.trim().length <= 150 &&
    typeof input.issue === "string" &&
    input.issue.trim().length > 0 &&
    input.issue.trim().length <= 1000
  );
}

function isValidRepairStatus(
  value: unknown
): value is RepairStatus {
  return (
    value === "RECEIVED" ||
    value === "REPAIRING" ||
    value === "WAITING FOR PARTS" ||
    value === "COMPLETED"
  );
}

// PRODUCT VALIDATION


function isValidProductInput(
  value: unknown
): value is ProductInput {
  if (!value || typeof value !== "object") {
    return false;
  }

  const input = value as Record<string, unknown>;

  return (
    typeof input.name === "string" &&
    input.name.trim().length > 0 &&
    input.name.trim().length <= 150 &&
    typeof input.description === "string" &&
    input.description.length <= 1000 &&
    typeof input.costPrice === "number" &&
    Number.isFinite(input.costPrice) &&
    input.costPrice >= 0 &&
    input.costPrice <= 1000000000 &&
    typeof input.sellingPrice === "number" &&
    Number.isFinite(input.sellingPrice) &&
    input.sellingPrice >= 0 &&
    input.sellingPrice <= 1000000000 &&
    input.sellingPrice >= input.costPrice &&
    typeof input.stockQuantity === "number" &&
    Number.isInteger(input.stockQuantity) &&
    input.stockQuantity >= 0 &&
    input.stockQuantity <= 1000000000 &&
    (input.category === undefined ||
      (typeof input.category === "string" && input.category.length <= 100)) &&
    (input.brand === undefined ||
      (typeof input.brand === "string" && input.brand.length <= 100)) &&
        (input.model === undefined ||
      (typeof input.model === "string" && input.model.length <= 150)) &&
        (input.barcode === undefined ||
      (typeof input.barcode === "string" &&
        input.barcode.trim().length <= 100)) &&
    input.photoPath === undefined
  );
}


// REPAIR PRODUCT VALIDATION

function isValidRepairProductInput(
  value: unknown
): value is RepairProductInput {
  if (!value || typeof value !== "object") {
    return false;
  }

  const input = value as Record<string, unknown>;

  return (
    typeof input.categoryId === "string" &&
    input.categoryId.trim().length > 0 &&
    input.categoryId.length <= 50 &&
    typeof input.partName === "string" &&
    input.partName.trim().length > 0 &&
    input.partName.trim().length <= 150 &&
    typeof input.brandModel === "string" &&
    input.brandModel.length <= 150 &&
    typeof input.costPrice === "number" &&
    Number.isFinite(input.costPrice) &&
    input.costPrice >= 0 &&
    input.costPrice <= 1000000000 &&
    typeof input.sellingPrice === "number" &&
    Number.isFinite(input.sellingPrice) &&
    input.sellingPrice >= input.costPrice &&
    input.sellingPrice <= 1000000000 &&
    typeof input.stockQuantity === "number" &&
    Number.isSafeInteger(input.stockQuantity) &&
    input.stockQuantity >= 0 &&
    input.stockQuantity <= 1000000000
  );
}
// PAYMENT VALIDATION

function isValidPaymentMethod(
  value: unknown
): value is PaymentMethod {
  return (
    value === "CASH" ||
    value === "CARD" ||
    value === "BANK_TRANSFER" ||
    value === "OTHER"
  );
}

function isValidRepairPaymentMethod(
  value: unknown
): value is RepairPaymentMethod {
  return (
    value === "CASH" ||
    value === "CARD" ||
    value === "BANK_TRANSFER" ||
    value === "OTHER"
  );
}

function isValidRepairAdvancePayment(
  value: unknown
): value is RepairAdvancePaymentInput {
  if (!value || typeof value !== "object") {
    return false;
  }

  const input = value as Record<string, unknown>;

  return (
    typeof input.amount === "number" &&
    Number.isFinite(input.amount) &&
    input.amount > 0 &&
    input.amount <= 1000000000 &&
    isValidRepairPaymentMethod(input.paymentMethod)
  );
}

// REPAIR BILL VALIDATION


function isValidRepairBillInput(
  value: unknown,
  isOwner: boolean
): value is RepairBillInput {
  if (!value || typeof value !== "object") {
    return false;
  }

  const input = value as Record<string, unknown>;

  if (
    (
      input.repairId !== undefined &&
      input.repairId !== null &&
      (
        typeof input.repairId !== "string" ||
        !input.repairId.trim() ||
        input.repairId.length > 50
      )
    ) ||
    typeof input.repairCharge !== "number" ||
    !Number.isFinite(input.repairCharge) ||
    input.repairCharge < 0 ||
    input.repairCharge > 1000000000 ||
    typeof input.customerName !== "string" ||
    typeof input.customerPhone !== "string" ||
    typeof input.device !== "string" ||
    typeof input.issue !== "string" ||
    (
      input.repairId == null &&
      (
        !input.customerName.trim() ||
        !input.issue.trim()
      )
    ) ||
    !Array.isArray(input.items) ||
    !Array.isArray(input.parts) ||
    input.parts.length > 100 ||
    typeof input.initialPayment !== "number" ||
    !Number.isFinite(input.initialPayment) ||
    input.initialPayment < 0 ||
    input.initialPayment > 1000000000 ||
    typeof input.discountAmount !== "number" ||
    !Number.isFinite(input.discountAmount) ||
    input.discountAmount < 0 ||
    input.discountAmount > 1000000000
  ) {
    return false;
  }



  for (const item of input.items) {
    if (!item || typeof item !== "object") {
      return false;
    }

    const productItem = item as Record<string, unknown>;

    if (
      typeof productItem.productId !== "string" ||
      productItem.productId.trim().length === 0 ||
      productItem.productId.length > 50 ||
      typeof productItem.quantity !== "number" ||
      !Number.isSafeInteger(productItem.quantity) ||
      productItem.quantity <= 0
    ) {
      return false;
    }
  }

  for (const part of input.parts) {
    if (!part || typeof part !== "object") {
      return false;
    }

    const replacementPart = part as Record<string, unknown>;

    if (
      typeof replacementPart.productName !== "string" ||
      replacementPart.productName.trim().length === 0 ||
      replacementPart.productName.trim().length > 150 ||
      typeof replacementPart.unitPrice !== "number" ||
      !Number.isFinite(replacementPart.unitPrice) ||
      replacementPart.unitPrice < 0 ||
      replacementPart.unitPrice > 1000000000
    ) {
      return false;
    }
  }

  for (const part of input.parts) {
    const replacementPart = part as Record<string, unknown>;

    if (replacementPart.repairProductId !== undefined) {
      if (
        typeof replacementPart.repairProductId !== "string" ||
        replacementPart.repairProductId.trim().length === 0 ||
        replacementPart.repairProductId.length > 50 ||
        typeof replacementPart.quantity !== "number" ||
        !Number.isSafeInteger(replacementPart.quantity) ||
        replacementPart.quantity <= 0
      ) {
        return false;
      }
    } else if (replacementPart.quantity !== undefined) {
      return false;
    }
  }

  if (
    input.initialPayment > 0 &&
    !isValidPaymentMethod(input.paymentMethod)
  ) {
    return false;
  }

  if (
    input.initialPayment === 0 &&
    input.paymentMethod !== undefined &&
    !isValidPaymentMethod(input.paymentMethod)
  ) {
    return false;
  }

  return true;
}

// CUSTOMER BILL VALIDATION

function isValidCustomerBillInput(
  value: unknown
): value is CustomerBillInput {
  if (!value || typeof value !== "object") {
    return false;
  }

  const input = value as Record<string, unknown>;

  if (
    typeof input.customerName !== "string" ||
    input.customerName.trim().length === 0 ||
    input.customerName.trim().length > 150 ||
    typeof input.customerPhone !== "string" ||
    input.customerPhone.trim().length > 30 ||
    !Array.isArray(input.items) ||
    input.items.length === 0 ||
    input.items.length > 100 ||
    typeof input.discountAmount !== "number" ||
    !Number.isFinite(input.discountAmount) ||
    input.discountAmount < 0 ||
    typeof input.initialPayment !== "number" ||
    !Number.isFinite(input.initialPayment) ||
    input.initialPayment < 0
  ) {
    return false;
  }

  for (const item of input.items) {
    if (
      !item ||
      typeof item !== "object" ||
      typeof item.productId !== "string" ||
      item.productId.trim().length === 0 ||
      item.productId.length > 50 ||
      typeof item.quantity !== "number" ||
      !Number.isSafeInteger(item.quantity) ||
      item.quantity <= 0
    ) {
      return false;
    }
  }

  if (
    input.initialPayment > 0 &&
    !isValidPaymentMethod(input.paymentMethod)
  ) {
    return false;
  }

  if (
    input.initialPayment === 0 &&
    input.paymentMethod !== undefined &&
    !isValidPaymentMethod(input.paymentMethod)
  ) {
    return false;
  }

  return true;
}

// REGISTER IPC HANDLERS

function resetRendererBillingSafety(): void {
  rendererBillingSafety = null;
}

function assertSafeUpdateSession(
  event: IpcMainInvokeEvent,
  ownerId: string
): void {
  assertOwner(event);

  if (
    !rendererBillingSafety ||
    rendererBillingSafety.ownerId !== ownerId ||
    rendererBillingSafety.webContentsId !== event.sender.id ||
    rendererBillingSafety.blocked
  ) {
    throw new Error(
      "Please complete all billing work before installing updates."
    );
  }

  if (currentUser?.id !== ownerId) {
    throw new Error("Owner session has changed.");
  }

  if (
    !mainWindow ||
    mainWindow.isDestroyed() ||
    mainWindow.webContents.isDestroyed()
  ) {
    throw new Error("Main application window is unavailable.");
  }

  if (BrowserWindow.getAllWindows().length !== 1) {
    throw new Error(
      "Please close all printing and additional windows before updating."
    );
  }

  if (getMaintenanceState().activeOperations !== 0) {
    throw new Error(
      "Please complete active POS operations before updating."
    );
  }
}

function registerUpdateHandlers() {
  ipcMain.handle(
    "updates:billing-safety",
    (event, blocked: unknown) => {
      assertOwner(event);

      if (typeof blocked !== "boolean") {
        throw new Error("Invalid billing safety status.");
      }

      if (event.senderFrame !== event.sender.mainFrame) {
        throw new Error("Main application frame required.");
      }

      if (updateApprovalPending || getMaintenanceState().locked) {
        if (blocked) {
          resetRendererBillingSafety();
        }

        return false;
      }

      rendererBillingSafety = {
        ownerId: currentUser!.id,
        webContentsId: event.sender.id,
        blocked,
        confirmedAt: performance.now(),
        consumed: false,
      };

      return true;
    }
  );

  ipcMain.handle(
    "updates:install",
    async (event, expectedVersion: unknown) => {
      assertOwner(event);

      if (
        typeof expectedVersion !== "string" ||
        expectedVersion.length > 64 ||
        !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(expectedVersion)
      ) {
        throw new Error("Invalid update version.");
      }

      if (
        updateApprovalPending ||
        getMaintenanceState().locked
      ) {
        throw new Error("An update operation is already in progress.");
      }

      const update = getUpdateState();

      if (
        update.status !== "downloaded" ||
        update.latestVersion !== expectedVersion
      ) {
        throw new Error("No matching verified update is ready.");
      }

      const ownerId = currentUser!.id;

      assertSafeUpdateSession(event, ownerId);

      const safety = rendererBillingSafety;

      if (
        !safety ||
        safety.consumed ||
        performance.now() - safety.confirmedAt > 5000
      ) {
        throw new Error(
          "A fresh billing safety confirmation is required. " +
          "Please try installing the update again."
        );
      }

      safety.consumed = true;

      const approvedOwnerSession = currentUser;

      const assertApprovedInstallationSession = (): void => {
        assertSafeUpdateSession(event, ownerId);

        if (
          currentUser !== approvedOwnerSession ||
          rendererBillingSafety !== safety ||
          !safety.consumed ||
          event.senderFrame !== event.sender.mainFrame
        ) {
          throw new Error(
            "Installation safety confirmation is no longer valid."
          );
        }
      };

      assertApprovedInstallationSession();

      const window = mainWindow!;

      updateApprovalPending = true;

      try {
        const approval = await dialog.showMessageBox(
          window,
          {
            type: "question",
            title: "ON Mobile POS Software Update",
            message: `Install version ${expectedVersion}?`,
            detail:
              "Complete and save all bills and other work before continuing.\n\n" +
              "The application will create a verified database and product photos backup before launching the installer.\n\n" +
              "ON Mobile POS will close after the installer starts.",
            buttons: [
              "Install & Restart",
              "Cancel",
            ],
            defaultId: 1,
            cancelId: 1,
            noLink: true,
          }
        );

        if (approval.response !== 0) {
          return getUpdateState();
        }

        assertApprovedInstallationSession();

        window.setEnabled(false);

        assertApprovedInstallationSession();

        return await installAppUpdate(
          expectedVersion,
          () => {
            assertApprovedInstallationSession();
          },
          () => {
            updateShutdownAuthorized = true;
            app.quit();
          }
        );
      } finally {
        updateApprovalPending = false;

        if (
          !updateShutdownAuthorized &&
          !getMaintenanceState().locked &&
          !window.isDestroyed()
        ) {
          window.setEnabled(true);
        }
      }
    }
  );

  ipcMain.handle("updates:status", (event) => {
    assertOwner(event);
    return getUpdateState();
  });

  ipcMain.handle("updates:check", async (event) => {
    assertOwner(event);
    return checkForAppUpdates();
  });

  ipcMain.handle(
    "updates:download",
    async (event, expectedVersion: unknown) => {
      assertOwner(event);

      if (
        typeof expectedVersion !== "string" ||
        expectedVersion.length > 64 ||
        !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(expectedVersion)
      ) {
        throw new Error("Invalid update version.");
      }

      return downloadAppUpdate(expectedVersion);
    }
  );
}

function registerProtectedHandler(
  channel: string,
  listener: Parameters<typeof ipcMain.handle>[1]
): void {
  ipcMain.handle(channel, (event, ...args) => {
    if (updateApprovalPending || updateShutdownAuthorized) {
      throw new Error(
        "Software update approval or installation is in progress. " +
        "Please wait until the update operation is completed."
      );
    }

    return runProtectedOperation(
      () => listener(event, ...args)
    );
  });
}

function registerAuthHandlers() {
  registerProtectedHandler("auth:setup-required", (event) => {
    assertTrustedWindow(event);
    return isOwnerSetupRequired();
  });

  registerProtectedHandler("auth:create-owner", (event, password: unknown) => {
    assertTrustedWindow(event);

    if (currentUser) {
      return {
        success: false,
        message: "Please log out before setting up an account.",
      };
    }

    if (
      typeof password !== "string" ||
      password.length < 10 ||
      password.length > 256
    ) {
      return {
        success: false,
        message: "Invalid password.",
      };
    }

    return createInitialOwner(password);
  });

  registerProtectedHandler(
    "auth:login",
    (
      event,
      username: unknown,
      password: unknown,
      expectedRole: unknown
    ) => {
      assertTrustedWindow(event);

      if (
        typeof username !== "string" ||
        typeof password !== "string" ||
        (expectedRole !== "OWNER" &&
          expectedRole !== "EMPLOYEE") ||
        username.length > 100 ||
        password.length > 256
      ) {
        return {
          success: false,
          message: "Invalid username or password.",
        };
      }

      const result = verifyLogin(username, password);

      if (!result.success || !result.user) {
        return result;
      }

      if (result.user.role !== expectedRole) {
        return {
          success: false,
          message: "Please select the correct login type.",
        };
      }

      resetRendererBillingSafety();
      currentUser = result.user;

      return result;
    }
  );

  registerProtectedHandler(
    "auth:update-owner-credentials",
    (event, username: unknown, password: unknown) => {
      assertOwner(event);

      if (!currentUser || currentUser.role !== "OWNER") {
        throw new Error("Owner access required.");
      }

      if (
        typeof username !== "string" ||
        typeof password !== "string" ||
        username.length > 100 ||
        password.length < 10 ||
        password.length > 256
      ) {
        return {
          success: false,
          message: "Invalid username or password.",
        };
      }

      const result = updateOwnerCredentials(
        currentUser.id,
        username,
        password
      );

      if (result.success && result.user) {
        resetRendererBillingSafety();
        currentUser = result.user;
      }

      return result;
    }
  );

  registerProtectedHandler("auth:logout", (event) => {
    assertTrustedWindow(event);

    resetRendererBillingSafety();
    currentUser = null;

    return {
      success: true,
      message: "Logged out successfully.",
    };
  });

  registerProtectedHandler("auth:is-authenticated", (event) => {
    assertTrustedWindow(event);

    if (!currentUser) {
      return false;
    }

    try {
      assertAuthenticated(event);
      return true;
    } catch {
      return false;
    }
  });

  registerProtectedHandler("auth:current-user", (event) => {
    assertTrustedWindow(event);

    if (!currentUser) {
      return null;
    }

    try {
      assertAuthenticated(event);

      return currentUser
        ? {
            id: currentUser.id,
            username: currentUser.username,
            role: currentUser.role,
          }
        : null;
    } catch {
      return null;
    }
  });

  // EMPLOYEE MANAGEMENT - OWNER ONLY

  registerProtectedHandler(
    "employees:create",
    (event, username: unknown, password: unknown) => {
      assertOwner(event);

      if (
        typeof username !== "string" ||
        typeof password !== "string"
      ) {
        return {
          success: false,
          message: "Invalid employee details.",
        };
      }

      return createEmployee(username, password);
    }
  );

  registerProtectedHandler("employees:list", (event) => {
    assertOwner(event);
    return listEmployees();
  });

  registerProtectedHandler(
    "employees:set-active",
    (event, id: unknown, active: unknown) => {
      assertOwner(event);

      if (
        typeof id !== "string" ||
        typeof active !== "boolean"
      ) {
        return {
          success: false,
          message: "Invalid employee details.",
        };
      }

      return setEmployeeActive(id, active);
    }
  );

  registerProtectedHandler(
    "employees:reset-password",
    (event, id: unknown, password: unknown) => {
      assertOwner(event);

      if (
        typeof id !== "string" ||
        typeof password !== "string"
      ) {
        return {
          success: false,
          message: "Invalid password details.",
        };
      }

      return resetEmployeePassword(id, password);
    }
  );

  // REPAIR MANAGEMENT - OWNER ONLY

  registerProtectedHandler(
    "repairs:list",
    (event) => {
      assertOwner(event);
      return listRepairs();
    }
  );

  registerProtectedHandler(
    "repairs:create",
    (event, input: unknown, advancePayment?: unknown) => {
      assertOwner(event);

      if (!isValidRepairInput(input)) {
        return {
          success: false,
          message: "Please enter valid repair details.",
        };
      }

      if (
        advancePayment !== undefined &&
        !isValidRepairAdvancePayment(advancePayment)
      ) {
        return {
          success: false,
          message: "Please enter valid advance payment details.",
        };
      }

      try {
        const repair = createRepair(
          input,
          advancePayment as RepairAdvancePaymentInput | undefined,
          currentUser!.id
        );

        notifyDashboardUpdated();

        return {
          success: true,
          repair,
          message: "Repair record created successfully.",
        };
      } catch (error) {
        console.error("Create repair error:", error);

        return {
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Could not save repair record.",
        };
      }
    }
  );

  registerProtectedHandler(
    "repairs:update",
    (
      event,
      id: unknown,
      input: unknown,
      status: unknown
    ) => {
      assertOwner(event);

      if (
        typeof id !== "string" ||
        id.length > 50 ||
        !isValidRepairInput(input) ||
        !isValidRepairStatus(status)
      ) {
        return {
          success: false,
          message: "Please enter valid repair details.",
        };
      }

      try {
        const repair = updateRepair(id, input, status);

        notifyDashboardUpdated();

        return {
          success: true,
          repair,
        };
      } catch (error) {
        console.error("Update repair error:", error);

        return {
          success: false,
          message: "Could not update repair record.",
        };
      }
    }
  );

  // REPAIR DELETE - OWNER ONLY

  registerProtectedHandler(
    "repairs:delete",
    (event, repairId: unknown) => {
      assertOwner(event);

      if (
        typeof repairId !== "string" ||
        repairId.trim().length === 0 ||
        repairId.length > 50
      ) {
        return {
          success: false,
          message: "Invalid repair ID.",
        };
      }

      try {
        if (!currentUser?.id) {
          throw new Error("Authenticated owner not found.");
        }

        deleteRepair(
          repairId.trim(),
          currentUser.id
        );

        notifyDashboardUpdated();

        return {
          success: true,
          message: "Repair deleted successfully.",
        };
      } catch (error) {
        console.error("Delete repair error:", error);

        return {
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Could not delete repair.",
        };
      }
    }
  );

  // REPAIR ADVANCE PAYMENT HISTORY - OWNER ONLY

  registerProtectedHandler(
    "repairs:advance-payments:list",
    (event, repairId: unknown) => {
      assertOwner(event);

      if (
        typeof repairId !== "string" ||
        repairId.trim().length === 0 ||
        repairId.length > 50
      ) {
        return {
          success: false,
          message: "Invalid repair ID.",
          payments: [],
        };
      }

      try {
        return {
          success: true,
          payments: listRepairAdvancePayments(repairId),
        };
      } catch (error) {
        console.error("List repair advance payments error:", error);

        return {
          success: false,
          message: "Could not load advance payment history.",
          payments: [],
        };
      }
    }
  );

  // ADD REPAIR ADVANCE PAYMENT - OWNER ONLY

  registerProtectedHandler(
    "repairs:advance-payments:add",
    (event, repairId: unknown, payment: unknown) => {
      assertOwner(event);

      if (
        typeof repairId !== "string" ||
        repairId.trim().length === 0 ||
        repairId.length > 50 ||
        !isValidRepairAdvancePayment(payment)
      ) {
        return {
          success: false,
          message: "Please enter valid advance payment details.",
        };
      }

      try {
        const record = addRepairAdvancePayment(
          repairId,
          payment,
          currentUser!.id
        );

        notifyDashboardUpdated();

        return {
          success: true,
          payment: record,
          message: "Advance payment recorded successfully.",
        };
      } catch (error) {
        console.error("Add repair advance payment error:", error);

        return {
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Could not record advance payment.",
        };
      }
    }
  );

  // REPAIR BILLING

  registerProtectedHandler("repair-bills:available-repairs", (event) => {
    assertAuthenticated(event);

    return listRepairs()
      .map((repair) => ({
        id: repair.id,
        customerName: repair.customerName,
        customerPhone: repair.customerPhone,
        device: repair.device,
        issue: repair.issue,
        status: repair.status,
        createdAt: repair.createdAt,
        updatedAt: repair.updatedAt,
      }));
  });

  registerProtectedHandler("repair-bills:list", (event) => {
    assertAuthenticated(event);

    try {
      const isOwner = currentUser!.role === "OWNER";

      return {
        success: true,
        bills: listRepairBills(currentUser!.id, isOwner),
      };
    } catch (error) {
      console.error("List repair bills error:", error);

      return {
        success: false,
        message: "Could not load repair bills.",
        bills: [],
      };
    }
  });
  // REPAIR BILLING SUMMARY - OWNER ONLY

  registerProtectedHandler(
    "repair-bills:summary",
    (event, startDate: unknown, endDate: unknown) => {
      assertOwner(event);

      if (
        typeof startDate !== "string" ||
        typeof endDate !== "string" ||
        startDate.length > 10 ||
        endDate.length > 10
      ) {
        return {
          success: false,
          message: "Please select a valid summary date range.",
        };
      }

      try {
        const summary = getRepairBillSummary(startDate, endDate);

        return {
          success: true,
          summary,
        };
      } catch (error) {
        console.error("Repair bill summary error:", error);

        return {
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Could not load repair billing summary.",
        };
      }
    }
  );

  registerProtectedHandler(
  "repair-bills:create",
  (event, input: unknown) => {
    assertAuthenticated(event);

    // Determine whether the current user is the owner.
    const isOwner = currentUser!.role === "OWNER";

    if (!isValidRepairBillInput(input, isOwner)) {
      return {
        success: false,
        message: "Please enter valid repair bill details.",
      };
    }

    try {
      // Do not declare const isOwner again here.

      const bill = createRepairBill(
        input,
        currentUser!.id,
        isOwner
      );

      notifyDashboardUpdated();

      return {
        success: true,
        bill,
        message: "Repair bill created successfully.",
      };
    } catch (error) {
      console.error("Create repair bill error:", error);

      return {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Could not create repair bill.",
      };
    }
  }
);

  registerProtectedHandler(
    "repair-bills:add-payment",
    (
      event,
      billId: unknown,
      amount: unknown,
      paymentMethod: unknown
    ) => {
      assertAuthenticated(event);

      if (
        typeof billId !== "string" ||
        billId.trim().length === 0 ||
        billId.length > 50 ||
        typeof amount !== "number" ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        amount > 1000000000 ||
        !isValidPaymentMethod(paymentMethod)
      ) {
        return {
          success: false,
          message: "Please enter valid payment details.",
        };
      }

      try {
        const isOwner = currentUser!.role === "OWNER";

        const bill = addRepairBillPayment(
          billId,
          amount,
          paymentMethod,
          currentUser!.id,
          isOwner
        );

        notifyDashboardUpdated();

        return {
          success: true,
          bill,
          message: "Payment recorded successfully.",
        };
      } catch (error) {
        console.error("Add repair bill payment error:", error);

        return {
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Could not record payment.",
        };
      }
    }
  );

  // REPAIR BILL DELETE - OWNER ONLY

  registerProtectedHandler(
    "repair-bills:delete",
    (event, billId: unknown) => {
      // Employees are blocked here, even if they call IPC directly.
      assertOwner(event);

      if (
        typeof billId !== "string" ||
        billId.trim().length === 0 ||
        billId.length > 50
      ) {
        return {
          success: false,
          message: "Invalid repair bill ID.",
        };
      }

      try {
        if (!currentUser?.id) {
          throw new Error("Authenticated owner not found.");
        }

        deleteRepairBill(
          billId.trim(),
          currentUser.id
        );

        notifyDashboardUpdated();

        return {
          success: true,
          message: "Repair bill deleted successfully.",
        };
      } catch (error) {
        console.error("Delete repair bill error:", error);

        return {
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Could not delete repair bill.",
        };
      }
    }
  );

  // CUSTOMER BILLING SUMMARY - OWNER ONLY

  registerProtectedHandler(
    "customer-bills:summary",
    (event, startDate: unknown, endDate: unknown) => {
      assertOwner(event);

      if (
        typeof startDate !== "string" ||
        typeof endDate !== "string" ||
        startDate.length > 10 ||
        endDate.length > 10
      ) {
        return {
          success: false,
          message: "Please select a valid summary date range.",
        };
      }

      try {
        const summary = getCustomerBillSummary(startDate, endDate);

        return {
          success: true,
          summary,
        };
      } catch (error) {
        console.error("Customer bill summary error:", error);

        return {
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Could not load customer billing summary.",
        };
      }
    }
  );
  // CUSTOMER BILLING

  registerProtectedHandler("customer-bills:list", (event) => {
    assertAuthenticated(event);

    try {
      const isOwner = currentUser!.role === "OWNER";

      return {
        success: true,
        bills: listCustomerBills(currentUser!.id, isOwner),
      };
    } catch (error) {
      console.error("List customer bills error:", error);

      return {
        success: false,
        message: "Could not load customer bills.",
        bills: [],
      };
    }
  });

  registerProtectedHandler(
    "customer-bills:create",
    (event, input: unknown) => {
      assertAuthenticated(event);

      if (!isValidCustomerBillInput(input)) {
        return {
          success: false,
          message: "Please enter valid customer bill details.",
        };
      }

      try {
        const isOwner = currentUser!.role === "OWNER";

        const bill = createCustomerBill(
          input,
          currentUser!.id,
          isOwner
        );

        notifyDashboardUpdated();

        return {
          success: true,
          bill,
          message: "Customer bill created successfully.",
        };
      } catch (error) {
        console.error("Create customer bill error:", error);

        return {
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Could not create customer bill.",
        };
      }
    }
  );

  registerProtectedHandler(
    "customer-bills:add-payment",
    (
      event,
      billId: unknown,
      amount: unknown,
      paymentMethod: unknown
    ) => {
      assertAuthenticated(event);

      if (
        typeof billId !== "string" ||
        billId.trim().length === 0 ||
        billId.length > 100 ||
        typeof amount !== "number" ||
        !Number.isFinite(amount) ||
        amount <= 0 ||
        !isValidPaymentMethod(paymentMethod)
      ) {
        return {
          success: false,
          message: "Please enter valid payment details.",
        };
      }

      try {
        const isOwner = currentUser!.role === "OWNER";

        const bill = addCustomerBillPayment(
          billId,
          amount,
          paymentMethod,
          currentUser!.id,
          isOwner
        );

        notifyDashboardUpdated();

        return {
          success: true,
          bill,
          message: "Payment recorded successfully.",
        };
      } catch (error) {
        console.error("Add customer bill payment error:", error);

        return {
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Could not record payment.",
        };
      }
    }
  );

  // OWNER DASHBOARD - OWNER ONLY

  registerProtectedHandler("dashboard:summary", (event) => {
    assertOwner(event);
    return getDashboardSummary();
  });

  registerProtectedHandler("dashboard:daily-sales-report", (event) => {
    assertOwner(event);
    return getDailySalesReport();
  });

  registerProtectedHandler(
    "dashboard:sales-analysis",
    (event, startDate: string, endDate: string, granularity: SalesAnalysisGranularity) => {
      assertOwner(event);
      return getSalesAnalysisReport(startDate, endDate, granularity);
    }
  );

  // CUSTOMER BILL DELETE - OWNER ONLY

  registerProtectedHandler(
    "customer-bills:delete",
    (event, billId: unknown) => {
      // Employees are blocked here, even if they call IPC directly.
      assertOwner(event);

      if (
        typeof billId !== "string" ||
        billId.trim().length === 0 ||
        billId.length > 100
      ) {
        return {
          success: false,
          message: "Invalid customer bill ID.",
        };
      }

      try {
        if (!currentUser?.id) {
          throw new Error("Authenticated owner not found.");
        }

        deleteCustomerBill(
          billId.trim(),
          currentUser.id
        );

        notifyDashboardUpdated();

        return {
          success: true,
          message: "Customer bill deleted successfully.",
        };
      } catch (error) {
        console.error("Delete customer bill error:", error);

        return {
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Could not delete customer bill.",
        };
      }
    }
  );

  // PRODUCTS / INVENTORY

  registerProtectedHandler(
    "products:summary",
    (event, filters: unknown) => {
      assertOwner(event);

      if (
        !filters ||
        typeof filters !== "object" ||
        !("startDate" in filters) ||
        !("endDate" in filters) ||
        typeof filters.startDate !== "string" ||
        typeof filters.endDate !== "string"
      ) {
        throw new Error("Invalid product summary date range.");
      }

      return getProductSalesSummary(
        filters.startDate,
        filters.endDate
      );
    }
  );

  // Owner-only Repair Product Sales & Stock Summary.
  registerProtectedHandler(
    "repair-products:summary",
    (event, filters: unknown) => {
      assertOwner(event);

      if (
        !filters ||
        typeof filters !== "object" ||
        !("startDate" in filters) ||
        !("endDate" in filters) ||
        !("categoryId" in filters) ||
        typeof filters.startDate !== "string" ||
        typeof filters.endDate !== "string" ||
        typeof filters.categoryId !== "string" ||
        filters.startDate.length !== 10 ||
        filters.endDate.length !== 10 ||
        filters.categoryId.length > 50
      ) {
        throw new Error("Invalid repair product summary filters.");
      }

      return getRepairProductSalesSummary(
        filters.startDate,
        filters.endDate,
        filters.categoryId
      );
    }
  );

  registerProtectedHandler("products:list", (event, search: unknown) => {
    assertAuthenticated(event);

    if (
      search !== undefined &&
      (typeof search !== "string" || search.length > 150)
    ) {
      return [];
    }

    const products = listProducts(
      typeof search === "string" ? search : ""
    );

    if (currentUser?.role === "OWNER") {
      return products;
    }

    return products.map((product) => {
      const { costPrice, ...safeProduct } = product;
      void costPrice;
      return safeProduct;
    });
  });

  registerProtectedHandler(
    "products:create",
    (event, input: unknown) => {
      assertOwner(event);

      if (!isValidProductInput(input)) {
        return {
          success: false,
          message: "Please enter valid product details.",
        };
      }

      try {
        const product = createProduct(input);

        notifyDashboardUpdated();

        return {
          success: true,
          product,
          message: "Product added successfully.",
        };
      } catch (error) {
        console.error("Create product error:", error);

        return {
          success: false,
          message: "Could not save product.",
        };
      }
    }
  );

  registerProtectedHandler(
    "products:update",
    (event, id: unknown, input: unknown) => {
      assertOwner(event);

      if (
        typeof id !== "string" ||
        id.length > 50 ||
        !isValidProductInput(input)
      ) {
        return {
          success: false,
          message: "Please enter valid product details.",
        };
      }

      try {
        const product = updateProduct(id, input);

        notifyDashboardUpdated();

        return {
          success: true,
          product,
          message: "Product updated successfully.",
        };
      } catch (error) {
        console.error("Update product error:", error);

        return {
          success: false,
          message: "Could not update product.",
        };
      }
    }
  );

  registerProtectedHandler(
    "products:update-stock",
    (event, id: unknown, quantity: unknown) => {
      assertOwner(event);

      if (
        typeof id !== "string" ||
        id.length > 50 ||
        typeof quantity !== "number" ||
        !Number.isInteger(quantity) ||
        quantity < 0 ||
        quantity > 1000000000
      ) {
        return {
          success: false,
          message: "Please enter a valid stock quantity.",
        };
      }

      try {
        const product = updateProductStock(id, quantity);

        notifyDashboardUpdated();

        return {
          success: true,
          product,
          message: "Stock quantity updated successfully.",
        };
      } catch (error) {
        console.error("Update product stock error:", error);

        return {
          success: false,
          message: "Could not update stock quantity.",
        };
      }
    }
  );
}

// PRODUCTS DELETE - OWNER ONLY

registerProtectedHandler(
  "products:delete",
  (event, productId: unknown) => {
    // Employees are blocked even if they call IPC directly.
    assertOwner(event);

    if (
      typeof productId !== "string" ||
      productId.trim().length === 0 ||
      productId.length > 50
    ) {
      return {
        success: false,
        message: "Invalid product ID.",
      };
    }

    try {
      if (!currentUser?.id) {
        throw new Error("Authenticated owner not found.");
      }

      deleteProduct(
        productId.trim(),
        currentUser.id
      );

      notifyDashboardUpdated();

      return {
        success: true,
        message: "Product deleted successfully.",
      };
    } catch (error) {
      console.error("Delete product error:", error);

      return {
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Could not delete product.",
      };
    }
  }
);

registerProtectedHandler("repair-product-categories:list", (event) => {
  assertAuthenticated(event);
  return listRepairProductCategories();
});

registerProtectedHandler("repair-product-categories:create", (event, name: unknown) => {
  assertOwner(event);

  if (typeof name !== "string" || name.length > 100) {
    return {
      success: false,
      message: "Please enter a valid category name.",
    };
  }

  try {
    const category = createRepairProductCategory(name);

    return {
      success: true,
      category,
      message: "Category added successfully.",
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error
        ? error.message
        : "Could not create category.",
    };
  }
});

registerProtectedHandler("repair-product-categories:update", (event, id: unknown, name: unknown) => {
  assertOwner(event);

  if (
    typeof id !== "string" ||
    id.trim().length === 0 ||
    id.length > 50 ||
    typeof name !== "string" ||
    name.length > 100
  ) {
    return {
      success: false,
      message: "Please enter valid category details.",
    };
  }

  try {
    const category = updateRepairProductCategory(id.trim(), name);

    return {
      success: true,
      category,
      message: "Category updated successfully.",
    };
  } catch (error) {
    return {
      success: false,
      message: error instanceof Error
        ? error.message
        : "Could not update category.",
    };
  }
});

registerProtectedHandler("repair-products:billing-list", (event) => {
  assertAuthenticated(event);

  return listRepairProducts("").map((product) => ({
    id: product.id,
    productCode: product.productCode,
    categoryId: product.categoryId,
    partName: product.partName,
    brandModel: product.brandModel,
    sellingPrice: product.sellingPrice,
    stockQuantity: product.stockQuantity,
  }));
});

registerProtectedHandler("repair-products:list", (event, search: unknown) => {
  assertOwner(event);

  if (
    search !== undefined &&
    (typeof search !== "string" || search.length > 150)
  ) {
    return [];
  }

  return listRepairProducts(typeof search === "string" ? search : "");
});

registerProtectedHandler("repair-products:create", (event, input: unknown) => {
  assertOwner(event);

  if (!isValidRepairProductInput(input)) {
    return {
      success: false,
      message: "Please enter valid repair product details.",
    };
  }

  try {
    const product = createRepairProduct(input);
    notifyDashboardUpdated();

    return {
      success: true,
      product,
      message: "Repair product added successfully.",
    };
  } catch (error) {
    console.error("Create repair product error:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Could not save repair product.",
    };
  }
});

registerProtectedHandler("repair-products:update", (event, id: unknown, input: unknown) => {
  assertOwner(event);

  if (
    typeof id !== "string" ||
    id.trim().length === 0 ||
    id.length > 50 ||
    !isValidRepairProductInput(input)
  ) {
    return {
      success: false,
      message: "Please enter valid repair product details.",
    };
  }

  try {
    const product = updateRepairProduct(id.trim(), input);
    notifyDashboardUpdated();

    return {
      success: true,
      product,
      message: "Repair product updated successfully.",
    };
  } catch (error) {
    console.error("Update repair product error:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Could not update repair product.",
    };
  }
});

registerProtectedHandler("repair-products:update-stock", (event, id: unknown, quantity: unknown) => {
  assertOwner(event);

  if (
    typeof id !== "string" ||
    id.trim().length === 0 ||
    id.length > 50 ||
    typeof quantity !== "number" ||
    !Number.isSafeInteger(quantity) ||
    quantity < 0 ||
    quantity > 1000000000
  ) {
    return {
      success: false,
      message: "Please enter a valid stock quantity.",
    };
  }

  try {
    const product = updateRepairProductStock(id.trim(), quantity);
    notifyDashboardUpdated();

    return {
      success: true,
      product,
      message: "Repair product stock updated successfully.",
    };
  } catch (error) {
    console.error("Update repair product stock error:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Could not update repair product stock.",
    };
  }
});

registerProtectedHandler("repair-products:delete", (event, productId: unknown) => {
  assertOwner(event);

  if (
    typeof productId !== "string" ||
    productId.trim().length === 0 ||
    productId.length > 50
  ) {
    return {
      success: false,
      message: "Invalid repair product ID.",
    };
  }

  try {
    if (!currentUser?.id) {
      throw new Error("Authenticated owner not found.");
    }

    deleteRepairProduct(productId.trim(), currentUser.id);
    notifyDashboardUpdated();

    return {
      success: true,
      message: "Repair product deleted successfully.",
    };
  } catch (error) {
    console.error("Delete repair product error:", error);
    return {
      success: false,
      message: error instanceof Error ? error.message : "Could not delete repair product.",
    };
  }
});
registerProtectedHandler("products:upload-photo", async (event, productId: unknown) => {
  assertOwner(event);

  if (
    typeof productId !== "string" ||
    productId.trim().length === 0 ||
    productId.length > 50
  ) {
    return {
      success: false,
      message: "Invalid product ID.",
    };
  }

  let copiedPhotoPath: string | null = null;

  try {
    const existingPhoto = getProductPhotoPath(productId.trim());

    if (existingPhoto === null && !listProducts().some(
      (product) => product.id === productId.trim()
    )) {
      throw new Error("Product not found.");
    }

    const result = await dialog.showOpenDialog(mainWindow!, {
      title: "Select Product Photo",
      properties: ["openFile"],
      filters: [
        {
          name: "Product Images",
          extensions: ["jpg", "jpeg", "png", "webp"],
        },
      ],
    });

    if (result.canceled || result.filePaths.length === 0) {
      return {
        success: false,
        message: "Photo selection cancelled.",
      };
    }

    const sourcePath = result.filePaths[0];
    const extension = extname(sourcePath).toLowerCase();

    if (![".jpg", ".jpeg", ".png", ".webp"].includes(extension)) {
      throw new Error("Only JPG, PNG and WEBP images are allowed.");
    }

    const fileInfo = await stat(sourcePath);

    if (!fileInfo.isFile() || fileInfo.size > 5 * 1024 * 1024) {
      throw new Error("Image must be a file smaller than 5 MB.");
    }

    const imageBuffer = await readFile(sourcePath);

    const isJpeg =
      imageBuffer.length >= 3 &&
      imageBuffer[0] === 0xff &&
      imageBuffer[1] === 0xd8 &&
      imageBuffer[2] === 0xff;

    const isPng =
      imageBuffer.length >= 8 &&
      imageBuffer.subarray(0, 8).equals(
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
      );

    const isWebp =
      imageBuffer.length >= 12 &&
      imageBuffer.toString("ascii", 0, 4) === "RIFF" &&
      imageBuffer.toString("ascii", 8, 12) === "WEBP";

    if (
      !(
        ([".jpg", ".jpeg"].includes(extension) && isJpeg) ||
        (extension === ".png" && isPng) ||
        (extension === ".webp" && isWebp)
      )
    ) {
      throw new Error("The selected file is not a valid image.");
    }

    const photoDirectory = join(app.getPath("userData"), "product-photos");

    await mkdir(photoDirectory, { recursive: true });

    const fileName = `${randomUUID()}${extension}`;
    copiedPhotoPath = join(photoDirectory, fileName);

    await copyFile(sourcePath, copiedPhotoPath);

    updateProductPhotoPath(productId.trim(), fileName);

    notifyDashboardUpdated();

    return {
      success: true,
      message: "Product photo uploaded successfully.",
    };
  } catch (error) {
    if (copiedPhotoPath) {
      await unlink(copiedPhotoPath).catch(() => undefined);
    }

    console.error("Product photo upload error:", error);

    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Could not upload product photo.",
    };
  }
});

registerProtectedHandler("products:get-photo", (event, productId: unknown) => {
  assertAuthenticated(event);

  if (
    typeof productId !== "string" ||
    productId.trim().length === 0 ||
    productId.length > 50
  ) {
    throw new Error("Invalid product ID.");
  }

  const fileName = getProductPhotoPath(productId.trim());

  if (!fileName) {
    return null;
  }

  // Only allow UUID-based image filenames created by the main process.
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$/i.test(
      fileName
    )
  ) {
    throw new Error("Invalid stored product photo.");
  }

  const photoPath = join(
    app.getPath("userData"),
    "product-photos",
    fileName
  );

  const extension = extname(fileName).toLowerCase();

  const mimeType =
    extension === ".png"
      ? "image/png"
      : extension === ".webp"
        ? "image/webp"
        : "image/jpeg";

  return readFile(photoPath).then((buffer) => {
    if (buffer.length === 0 || buffer.length > 5 * 1024 * 1024) {
      throw new Error("Invalid product photo size.");
    }

    return `data:${mimeType};base64,${buffer.toString("base64")}`;
  });
});

// WINDOW

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
height: 900,
minWidth: 900,
minHeight: 700,
    title: "ON Mobile POS",
    backgroundColor: "#f8fafc",

    webPreferences: {
      preload: join(__dirname, "../preload/preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.on("close", (event) => {
    if (
      !updateShutdownAuthorized &&
      (
        updateApprovalPending ||
        getMaintenanceState().locked
      )
    ) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.on(
    "will-prevent-unload",
    (event) => {
      if (updateShutdownAuthorized) {
        event.preventDefault();
      }
    }
  );

  mainWindow.webContents.setWindowOpenHandler((details) => {
    if (
      updateApprovalPending ||
      getMaintenanceState().locked
    ) {
      return { action: "deny" };
    }

    if (details.url === "about:blank") {
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          width: 800,
          height: 700,
          autoHideMenuBar: true,
          webPreferences: {
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true,
          },
        },
      };
    }

    return { action: "deny" };
  });

  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (
      updateApprovalPending ||
      getMaintenanceState().locked ||
      !isTrustedUrl(url)
    ) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.on(
    "did-start-navigation",
    (_event, _url, isInPlace, isMainFrame) => {
      if (isMainFrame && !isInPlace) {
        resetRendererBillingSafety();
      }
    }
  );

  mainWindow.webContents.on(
    "render-process-gone",
    () => {
      resetRendererBillingSafety();
    }
  );

  resetRendererBillingSafety();

  mainWindow.loadURL(APP_URL);

  mainWindow.on("closed", () => {
    mainWindow = null;
    resetRendererBillingSafety();
    currentUser = null;
  });
}

app.whenReady().then(async () => {
  if (!hasSingleInstanceLock) {
    return;
  }
  try {
    if (app.isPackaged) {
      APP_URL = await startProductionServer();
    }

    initializeDatabase();
    registerAuthHandlers();
    initializeAutoUpdater();
    registerUpdateHandlers();
    createWindow();

    app.on("activate", () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : String(error);

    dialog.showErrorBox(
      "ON Mobile POS Startup Error",
      `The application could not start.\n\n${message}`
    );

    app.quit();
  }
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", (event) => {
  if (
    !updateShutdownAuthorized &&
    (
      updateApprovalPending ||
      getMaintenanceState().locked
    )
  ) {
    event.preventDefault();
    return;
  }

  resetRendererBillingSafety();
  currentUser = null;

  if (updateShutdownAuthorized) {
    try {
      closeDatabase();
    } catch (error) {
      console.error(
        "Database close during update shutdown failed:",
        error
      );
    }
  }

  stopProductionServer();
});
