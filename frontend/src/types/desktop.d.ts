
export {};

declare global {
  type PaymentMethod =
    | "CASH"
    | "CARD"
    | "BANK_TRANSFER"
    | "OTHER";

  type RepairPaymentStatus =
    | "UNPAID"
    | "PARTIALLY_PAID"
    | "PAID";

  type CustomerPaymentMethod =
    | "CASH"
    | "CARD"
    | "BANK_TRANSFER"
    | "OTHER";

  type DashboardRepairStatus =
    | "RECEIVED"
    | "REPAIRING"
    | "WAITING FOR PARTS"
    | "COMPLETED";

 
  type DailySalesPayment = {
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

  type DailySalesReport = {
    totalReceived: number;
    customerBilling: number;
    repairBilling: number;
    repairAdvances: number;
    payments: DailySalesPayment[];
  };

  type SalesAnalysisGranularity = "DAILY" | "WEEKLY" | "MONTHLY";

  type SalesAnalysisReport = {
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
  interface DashboardSummary {
    todayProfit: number;
    todayProfitMissingCostItemCount: number;
    todaySales: number;
  monthlySales: number;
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
      barcode?: string;
    }[];

    recentRepairs: {
      id: string;
      customerName: string;
      device: string;
      issue: string;
      status: DashboardRepairStatus;
      createdAt: string;
    }[];
  }


  interface CustomerBillItem {
    id: string;
    productId: string;
    productCode: string;
    barcode: string;
    productName: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }

  interface CustomerBillPayment {
  id: string;
  amount: number;
  receivedAmount: number;
  changeAmount: number;
  paymentMethod: CustomerPaymentMethod;
  receivedByUserId: string;
  receivedByUsername: string | null;
  receivedByRole: "OWNER" | "EMPLOYEE" | null;
  createdAt: string;
}

  interface CustomerBillRecord {
    id: string;
    billNumber: string;
    customerName: string;
    customerPhone: string;
    subtotal: number;
    discountAmount: number;
    totalAmount: number;
    paidAmount: number;
    balanceDue: number;
    paymentStatus: RepairPaymentStatus;
    createdByUserId: string;
    createdAt: string;
    updatedAt: string;
    items: CustomerBillItem[];
    payments: CustomerBillPayment[];
  }

  interface CustomerBillInput {
    customerName: string;
    customerPhone: string;
    items: {
      productId: string;
      quantity: number;
    }[];
    discountAmount: number;
    initialPayment: number;
    paymentMethod?: CustomerPaymentMethod;
  }

 interface RepairBillPayment {
  id: string;
  amount: number;
  receivedAmount: number;
  changeAmount: number;
  paymentMethod: PaymentMethod;
  receivedByUserId: string;
  receivedByUsername: string | null;
  receivedByRole: "OWNER" | "EMPLOYEE" | null;
  createdAt: string;
}
interface RepairBillItem {
    id: string;
    productId: string;
    productCode: string;
    productName: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }

  interface RepairBillPart {
    id: string;
    partType: "STOCK" | "EXTERNAL";
    productId: string | null;
    repairProductId?: string | null;
    productCode: string;
    productName: string;
    costPrice?: number;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }

  interface RepairBillRecord {
    id: string;
    billNumber: string;
    repairId: string | null;
    repairCharge: number;
    grossTotal: number;
    totalAmount: number;
    discountAmount: number;
    items: RepairBillItem[];
    parts: RepairBillPart[];
    paidAmount: number;
    balanceDue: number;
    paymentStatus: RepairPaymentStatus;
    createdByUserId: string;
    createdAt: string;
    updatedAt: string;
    customerName: string;
    customerPhone: string;
    device: string;
    issue: string;
    repairStatus: DashboardRepairStatus | null;
    payments: RepairBillPayment[];
  }

  interface RepairBillInput {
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
    paymentMethod?: PaymentMethod;
  }

  interface RepairBillSummary {
    totalBills: number;
    totalSales: number;
    collectedAmount: number;
    outstandingBalance: number;
    partsCost: number;
    totalCost: number;
    profit: number;
  }
  interface CustomerBillSummary {
    totalBills: number;
    totalSales: number;
    collectedAmount: number;
    outstandingBalance: number;
  }
  type AppUpdateStatus =
    | "idle"
    | "checking"
    | "available"
    | "downloading"
    | "verifying"
    | "downloaded"
    | "preparing-installation"
    | "installing"
    | "not-available"
    | "error"
    | "disabled";

  type AppUpdateState = {
    status: AppUpdateStatus;
    currentVersion: string;
    latestVersion: string | null;
    message: string;
    downloadProgress: number;
  };

  interface Window {
    desktop?: {
      isElectron: boolean;
      appName: string;

      updates: {
        setBillingSafety: (blocked: boolean) => Promise<boolean>;
        status: () => Promise<AppUpdateState>;
        check: () => Promise<AppUpdateState>;
        download: (expectedVersion: string) => Promise<AppUpdateState>;
        install: (expectedVersion: string) => Promise<AppUpdateState>;
      };

      auth: {
        isSetupRequired: () => Promise<boolean>;

        createOwner: (password: string) => Promise<{
          success: boolean;
          message: string;
        }>;

        login: (
          username: string,
          password: string,
          role: "OWNER" | "EMPLOYEE"
        ) => Promise<{
          success: boolean;
          message: string;
          user?: {
            id: string;
            username: string;
            role: "OWNER" | "EMPLOYEE";
          };
        }>;

        logout: () => Promise<{
          success: boolean;
          message: string;
        }>;

        isAuthenticated: () => Promise<boolean>;
        updateOwnerCredentials: (
          username: string,
          password: string
        ) => Promise<{
          success: boolean;
          message: string;
          user?: {
            id: string;
            username: string;
            role: "OWNER";
          };
        }>;
        currentUser: () => Promise<{
          id: string;
          username: string;
          role: "OWNER" | "EMPLOYEE";
        } | null>;
      };

      employees: {
        create: (
          username: string,
          password: string
        ) => Promise<{
          success: boolean;
          message: string;
        }>;

        list: () => Promise<
          {
            id: string;
            username: string;
            is_active: number;
            created_at: string;
            last_login_at: string | null;
          }[]
        >;

        setActive: (
          id: string,
          active: boolean
        ) => Promise<{
          success: boolean;
          message: string;
        }>;

        resetPassword: (
          id: string,
          password: string
        ) => Promise<{
          success: boolean;
          message: string;
        }>;
      };

      repairs: {
        list: () => Promise<{
          id: string;
          customerName: string;
          customerPhone: string;
          device: string;
          issue: string;
          status: DashboardRepairStatus;
          createdAt: string;
          updatedAt: string;
        }[]>;

        create: (input: {
          customerName: string;
          customerPhone: string;
          device: string;
          issue: string;
        }) => Promise<{
          success: boolean;
          message: string;
          repair?: {
            id: string;
            customerName: string;
            customerPhone: string;
            device: string;
            issue: string;
            status: DashboardRepairStatus;
            createdAt: string;
            updatedAt: string;
          };
        }>;

        update: (
          id: string,
          input: {
            customerName: string;
            customerPhone: string;
            device: string;
            issue: string;
          },
          status: DashboardRepairStatus
        ) => Promise<{
          success: boolean;
          message: string;
          repair?: {
            id: string;
            customerName: string;
            customerPhone: string;
            device: string;
            issue: string;
            status: DashboardRepairStatus;
            createdAt: string;
            updatedAt: string;
          };
        }>;
                delete: (repairId: string) => Promise<{
          success: boolean;
          message: string;
        }>;

       

      };

      // OWNER DASHBOARD
dashboard: {
  summary: () => Promise<DashboardSummary>;
  dailySalesReport: () => Promise<DailySalesReport>;
  salesAnalysis: (startDate: string, endDate: string, granularity: SalesAnalysisGranularity) => Promise<SalesAnalysisReport>;
  onUpdated: (callback: () => void) => () => void;
};

      // REPAIR BILLING
      repairBills: {
        availableRepairs: () => Promise<{
          id: string;
          customerName: string;
          customerPhone: string;
          device: string;
          issue: string;
          status: DashboardRepairStatus;
          createdAt: string;
          updatedAt: string;
        }[]>;

        list: () => Promise<{
          success: boolean;
          message?: string;
          bills: RepairBillRecord[];
        }>;

        summary: (
          startDate: string,
          endDate: string
        ) => Promise<{
          success: boolean;
          message?: string;
          summary?: RepairBillSummary;
        }>;

        create: (input: RepairBillInput) => Promise<{
          success: boolean;
          message: string;
          bill?: RepairBillRecord;
        }>;

        addPayment: (
          billId: string,
          amount: number,
          paymentMethod: PaymentMethod
        ) => Promise<{
          success: boolean;
          message: string;
          bill?: RepairBillRecord;
        }>;
                delete: (billId: string) => Promise<{
          success: boolean;
          message: string;
        }>;
              };
              // PRODUCTS / INVENTORY
      products: {
        list: (search?: string) => Promise<ProductRecord[]>;

        create: (input: ProductInput) => Promise<{
          success: boolean;
          message: string;
          product?: ProductRecord;
        }>;

        update: (id: string, input: ProductInput) => Promise<{
          success: boolean;
          message: string;
          product?: ProductRecord;
        }>;

        updateStock: (id: string, quantity: number) => Promise<{
          success: boolean;
          message: string;
          product?: ProductRecord;
        }>;

        delete: (productId: string) => Promise<{
          success: boolean;
          message: string;
        }>;

        uploadPhoto: (productId: string) => Promise<{
          success: boolean;
          message: string;
        }>;

        summary: (filters: ProductSummaryFilters) =>
          Promise<ProductSalesSummary>;

        getPhoto: (productId: string) => Promise<string | null>;
      };

      repairProductCategories: {
        list: () => Promise<RepairProductCategoryRecord[]>;
        create: (name: string) => Promise<{
          success: boolean;
          message: string;
          category?: RepairProductCategoryRecord;
        }>;
        update: (id: string, name: string) => Promise<{
          success: boolean;
          message: string;
          category?: RepairProductCategoryRecord;
        }>;
      };

      repairProducts: {
        summary: (filters: {
          startDate: string;
          endDate: string;
          categoryId: string;
        }) => Promise<RepairProductSalesSummary>;
        billingList: () => Promise<RepairProductBillingRecord[]>;
        list: (search?: string) => Promise<RepairProductRecord[]>;
        create: (input: RepairProductInput) => Promise<{
          success: boolean;
          message: string;
          product?: RepairProductRecord;
        }>;
        update: (id: string, input: RepairProductInput) => Promise<{
          success: boolean;
          message: string;
          product?: RepairProductRecord;
        }>;
        updateStock: (id: string, quantity: number) => Promise<{
          success: boolean;
          message: string;
          product?: RepairProductRecord;
        }>;
        delete: (productId: string) => Promise<{
          success: boolean;
          message: string;
        }>;
      };

      // CUSTOMER BILLING
customerBills: {
  list: () => Promise<{
    success: boolean;
    message?: string;
    bills: CustomerBillRecord[];
  }>;
  summary: (startDate: string, endDate: string) => Promise<{
    success: boolean;
    message?: string;
    summary?: CustomerBillSummary;
  }>;

  create: (input: CustomerBillInput) => Promise<{
    success: boolean;
    message: string;
    bill?: CustomerBillRecord;
  }>;

  addPayment: (
    billId: string,
    amount: number,
    paymentMethod: CustomerPaymentMethod
  ) => Promise<{
    success: boolean;
    message: string;
    bill?: CustomerBillRecord;
  }>;

  delete: (billId: string) => Promise<{
    success: boolean;
    message: string;
  }>;
};

    };
  }

    interface ProductSummaryFilters {
      startDate: string;
      endDate: string;
    }

    interface ProductSalesSummary {
      currentStockCostValue: number;
      soldProductsCost: number;
      soldProductsSellingValue: number;
      grossProfit: number;
      unavailableCostSalesValue: number;
      unavailableCostItemCount: number;
      knownCostItemCount: number;
      totalSoldItemCount: number;
      costDataComplete: boolean;
    }

    interface ProductInput {
    name: string;
    description: string;
    costPrice: number;
    sellingPrice: number;
    stockQuantity: number;
    barcode?: string;
    category?: string;
    brand?: string;
    model?: string;
  }

      interface ProductRecord {
    id: string;
    productCode: string;
    barcode: string;
    name: string;
    description: string;

    // Owner response includes this field.
    // Employee response does not include this field.
    costPrice?: number;

    sellingPrice: number;
    stockQuantity: number;

    category: string | null;
    brand: string | null;
    model: string | null;
    photoPath: string | null;

    createdAt: string;
updatedAt: string;
  }

  interface RepairProductCategoryRecord {
    id: string;
    name: string;
  }

  interface RepairProductInput {
    categoryId: string;
    partName: string;
    brandModel: string;
    costPrice: number;
    sellingPrice: number;
    stockQuantity: number;
  }

  interface RepairProductBillingRecord {
    categoryId: string;
    id: string;
    productCode: string;
    partName: string;
    brandModel: string;
    sellingPrice: number;
    stockQuantity: number;
  }

  interface RepairProductSalesSummary {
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
  }

  interface RepairProductRecord extends RepairProductInput {
    id: string;
    productCode: string;
    createdAt: string;
    updatedAt: string;
  }
}
