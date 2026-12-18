import {
  acquireUpdateMaintenanceLock,
} from "./update-maintenance";

import {
  createUpdateDatabaseBackup,
  type UpdateBackupResult,
} from "./update-backup";

import {
  verifyUpdateInstaller,
  type SignedUpdateManifest,
} from "./update-verification";

export type PreparedUpdateInstallation = {
  backup: UpdateBackupResult;
  releaseMaintenance: () => void;
};

export async function prepareUpdateInstallation(
  installerPath: string,
  manifest: SignedUpdateManifest,
  assertSafeToInstall: () => void
): Promise<PreparedUpdateInstallation> {
  assertSafeToInstall();

  const releaseMaintenance =
    acquireUpdateMaintenanceLock();

  try {
    assertSafeToInstall();

    await verifyUpdateInstaller(
      installerPath,
      manifest
    );

    assertSafeToInstall();

    const backup =
      await createUpdateDatabaseBackup();

    assertSafeToInstall();

    await verifyUpdateInstaller(
      installerPath,
      manifest
    );

    assertSafeToInstall();

    return {
      backup,
      releaseMaintenance,
    };
  } catch (error) {
    releaseMaintenance();

    throw error;
  }
}