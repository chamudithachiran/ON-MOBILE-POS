let maintenanceLocked = false;
let activeOperations = 0;

export function getMaintenanceState() {
  return {
    locked: maintenanceLocked,
    activeOperations,
  };
}

export async function runProtectedOperation<T>(
  operation: () => T | Promise<T>
): Promise<T> {
  if (maintenanceLocked) {
    throw new Error(
      "Software update maintenance is in progress."
    );
  }

  activeOperations++;

  try {
    return await operation();
  } finally {
    activeOperations--;
  }
}

export function acquireUpdateMaintenanceLock(): () => void {
  if (maintenanceLocked) {
    throw new Error(
      "Update maintenance is already in progress."
    );
  }

  if (activeOperations !== 0) {
    throw new Error(
      "Please complete active POS operations before updating."
    );
  }

  maintenanceLocked = true;

  let released = false;

  return () => {
    if (released) return;

    released = true;
    maintenanceLocked = false;
  };
}