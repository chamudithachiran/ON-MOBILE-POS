
import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("desktop", {
  isElectron: true,
  appName: "ON Mobile POS",

  // APPLICATION UPDATES - OWNER ONLY
  updates: {
    setBillingSafety: (blocked: boolean) =>
      ipcRenderer.invoke("updates:billing-safety", blocked),

    status: () =>
      ipcRenderer.invoke("updates:status"),

    check: () =>
      ipcRenderer.invoke("updates:check"),

    download: (expectedVersion: string) =>
      ipcRenderer.invoke("updates:download", expectedVersion),

    install: (expectedVersion: string) =>
      ipcRenderer.invoke("updates:install", expectedVersion),
  },

  // AUTHENTICATION
  auth: {
    isSetupRequired: () =>
      ipcRenderer.invoke("auth:setup-required"),

    createOwner: (password: string) =>
      ipcRenderer.invoke("auth:create-owner", password),

    login: (
      username: string,
      password: string,
      role: "OWNER" | "EMPLOYEE"
    ) =>
      ipcRenderer.invoke(
        "auth:login",
        username,
        password,
        role
      ),

    logout: () =>
      ipcRenderer.invoke("auth:logout"),

    isAuthenticated: () =>
      ipcRenderer.invoke("auth:is-authenticated"),
    updateOwnerCredentials: (
      username: string,
      password: string
    ) =>
      ipcRenderer.invoke(
        "auth:update-owner-credentials",
        username,
        password
      ),
    currentUser: () =>
      ipcRenderer.invoke("auth:current-user"),
  },

  // EMPLOYEE MANAGEMENT
  employees: {
    create: (username: string, password: string) =>
      ipcRenderer.invoke(
        "employees:create",
        username,
        password
      ),

    list: () =>
      ipcRenderer.invoke("employees:list"),

    setActive: (id: string, active: boolean) =>
      ipcRenderer.invoke(
        "employees:set-active",
        id,
        active
      ),

    resetPassword: (id: string, password: string) =>
      ipcRenderer.invoke(
        "employees:reset-password",
        id,
        password
      ),
  },

  // REPAIR MANAGEMENT
  repairs: {
    list: () =>
      ipcRenderer.invoke("repairs:list"),

    create: (
      input: {
        customerName: string;
        customerPhone: string;
        device: string;
        issue: string;
      },
      advancePayment?: {
        amount: number;
        paymentMethod:
          | "CASH"
          | "CARD"
          | "BANK_TRANSFER"
          | "OTHER";
      }
    ) =>
      ipcRenderer.invoke(
        "repairs:create",
        input,
        advancePayment
      ),

    update: (
      id: string,
      input: {
        customerName: string;
        customerPhone: string;
        device: string;
        issue: string;
      },
      status:
        | "RECEIVED"
        | "REPAIRING"
        | "WAITING FOR PARTS"
        | "COMPLETED"
    ) =>
      ipcRenderer.invoke(
        "repairs:update",
        id,
        input,
        status
      ),

    // OWNER-ONLY DELETE
    delete: (repairId: string) =>
      ipcRenderer.invoke("repairs:delete", repairId),

    listAdvancePayments: (repairId: string) =>
      ipcRenderer.invoke(
        "repairs:advance-payments:list",
        repairId
      ),

    addAdvancePayment: (
      repairId: string,
      payment: {
        amount: number;
        paymentMethod:
          | "CASH"
          | "CARD"
          | "BANK_TRANSFER"
          | "OTHER";
      }
    ) =>
      ipcRenderer.invoke(
        "repairs:advance-payments:add",
        repairId,
        payment
      ),
  },

  // REPAIR BILLING
  repairBills: {
    availableRepairs: () =>
      ipcRenderer.invoke("repair-bills:available-repairs"),

    list: () =>
      ipcRenderer.invoke("repair-bills:list"),


    create: (input: {
      repairId?: string | null;
      repairCharge: number;
      customerName: string;
      customerPhone: string;
      device: string;
      issue: string;
      items: {
        productId: string;
        quantity: number;
      }[];
      parts: {
        productName: string;
        unitPrice: number;
        repairProductId?: string;
        quantity?: number;
      }[];
      discountAmount: number;
      initialPayment: number;
      paymentMethod?:
        | "CASH"
        | "CARD"
        | "BANK_TRANSFER"
        | "OTHER";
    }) =>
      ipcRenderer.invoke("repair-bills:create", input),


    addPayment: (
      billId: string,
      amount: number,
      paymentMethod:
        | "CASH"
        | "CARD"
        | "BANK_TRANSFER"
        | "OTHER"
    ) =>
      ipcRenderer.invoke(
        "repair-bills:add-payment",
        billId,
        amount,
        paymentMethod
      ),

    // OWNER-ONLY SUMMARY (IPC authorization is enforced in main.ts)
    summary: (startDate: string, endDate: string) =>
      ipcRenderer.invoke("repair-bills:summary", startDate, endDate),

    // OWNER-ONLY DELETE (IPC authorization is enforced in main.ts)
    delete: (billId: string) =>
      ipcRenderer.invoke("repair-bills:delete", billId),
  },

  // CUSTOMER BILLING
  customerBills: {
    list: () => ipcRenderer.invoke("customer-bills:list"),

    summary: (startDate: string, endDate: string) =>
      ipcRenderer.invoke("customer-bills:summary", startDate, endDate),

    create: (input: {
      customerName: string;
      customerPhone: string;
      items: {
        productId: string;
        quantity: number;
      }[];
      discountAmount: number;
      initialPayment: number;
      paymentMethod?: "CASH" | "CARD" | "BANK_TRANSFER" | "OTHER";
    }) => ipcRenderer.invoke("customer-bills:create", input),

    addPayment: (
      billId: string,
      amount: number,
      paymentMethod: "CASH" | "CARD" | "BANK_TRANSFER" | "OTHER"
    ) =>
      ipcRenderer.invoke(
        "customer-bills:add-payment",
        billId,
        amount,
        paymentMethod
      ),

    delete: (billId: string) =>
      ipcRenderer.invoke("customer-bills:delete", billId),
  },

  // OWNER DASHBOARD
dashboard: {
  summary: () =>
    ipcRenderer.invoke("dashboard:summary"),

  dailySalesReport: () =>
    ipcRenderer.invoke("dashboard:daily-sales-report"),

  salesAnalysis: (startDate: string, endDate: string, granularity: "DAILY" | "WEEKLY" | "MONTHLY") =>
    ipcRenderer.invoke("dashboard:sales-analysis", startDate, endDate, granularity),

  onUpdated: (callback: () => void) => {
    const listener = () => callback();

    ipcRenderer.on("dashboard:updated", listener);

    return () => {
      ipcRenderer.removeListener("dashboard:updated", listener);
    };
  },
},

  // PRODUCTS / INVENTORY
  products: {
    list: (search?: string) =>
      ipcRenderer.invoke("products:list", search),

    create: (input: {
      name: string;
      description: string;
      costPrice: number;
      sellingPrice: number;
      stockQuantity: number;
      barcode?: string;
    }) =>
      ipcRenderer.invoke("products:create", input),

    update: (
      id: string,
      input: {
        name: string;
        description: string;
        costPrice: number;
        sellingPrice: number;
        stockQuantity: number;
        barcode?: string;
      }
    ) =>
      ipcRenderer.invoke("products:update", id, input),

    updateStock: (id: string, quantity: number) =>
      ipcRenderer.invoke(
        "products:update-stock",
        id,
        quantity
      ),
          // OWNER-ONLY DELETE
    delete: (productId: string) =>
      ipcRenderer.invoke("products:delete", productId),

    // PRODUCT PHOTO
    uploadPhoto: (productId: string) =>
      ipcRenderer.invoke("products:upload-photo", productId),

    summary: (filters: {
      startDate: string;
      endDate: string;
    }) =>
      ipcRenderer.invoke("products:summary", filters),

    getPhoto: (productId: string) =>
      ipcRenderer.invoke("products:get-photo", productId),
  },

  // REPAIR PRODUCTS: BILLING ACCESS AND OWNER-ONLY INVENTORY MANAGEMENT
  repairProductCategories: {
    list: () =>
      ipcRenderer.invoke("repair-product-categories:list"),

    create: (name: string) =>
      ipcRenderer.invoke("repair-product-categories:create", name),

    update: (id: string, name: string) =>
      ipcRenderer.invoke("repair-product-categories:update", id, name),
  },

  repairProducts: {
    summary: (filters: {
      startDate: string;
      endDate: string;
      categoryId: string;
    }) =>
      ipcRenderer.invoke("repair-products:summary", filters),


    billingList: () =>
      ipcRenderer.invoke("repair-products:billing-list"),

    list: (search?: string) =>
      ipcRenderer.invoke("repair-products:list", search),

    create: (input: {
      categoryId: string;
      partName: string;
      brandModel: string;
      costPrice: number;
      sellingPrice: number;
      stockQuantity: number;
    }) =>
      ipcRenderer.invoke("repair-products:create", input),

    update: (
      id: string,
      input: {
        categoryId: string;
        partName: string;
        brandModel: string;
        costPrice: number;
        sellingPrice: number;
        stockQuantity: number;
      }
    ) =>
      ipcRenderer.invoke("repair-products:update", id, input),

    updateStock: (id: string, quantity: number) =>
      ipcRenderer.invoke("repair-products:update-stock", id, quantity),

    delete: (productId: string) =>
      ipcRenderer.invoke("repair-products:delete", productId),
  },
});
