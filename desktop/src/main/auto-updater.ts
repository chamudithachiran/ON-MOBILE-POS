import { app } from "electron";
import { autoUpdater } from "electron-updater";

import {
  fetchVerifiedUpdateManifest,
} from "./update-manifest-client";

import {
  assertNewerUpdateVersion,
  validateUpdateMetadata,
} from "./update-metadata";

import {
  verifyUpdateInstaller,
  type SignedUpdateManifest,
} from "./update-verification";

import { isAbsolute } from "node:path";

import {
  prepareUpdateInstallation,
} from "./update-installation";

import {
  launchVerifiedInstaller,
} from "./update-launcher";

export type UpdateStatus =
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

export type UpdateState = {
  status: UpdateStatus;
  currentVersion: string;
  latestVersion: string | null;
  message: string;
  downloadProgress: number;
};

let initialized = false;

let installationInProgress = false;

let checkPromise: Promise<UpdateState> | null = null;

let verifiedManifest: SignedUpdateManifest | null = null;

let downloadPromise: Promise<UpdateState> | null = null;

let verifiedInstallerPath: string | null = null;

let state: UpdateState = {
  status: "idle",
  currentVersion: app.getVersion(),
  latestVersion: null,
  message: "Ready to check for updates.",
  downloadProgress: 0,
};

function updateState(
  changes: Partial<UpdateState>
): void {
  state = { ...state, ...changes };
}

export function getUpdateState(): UpdateState {
  return { ...state };
}

export function initializeAutoUpdater(): void {
  if (initialized) return;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowPrerelease = false;
  autoUpdater.allowDowngrade = false;
  autoUpdater.disableWebInstaller = true;
  autoUpdater.disableDifferentialDownload = true;

  initialized = true;

  if (!app.isPackaged || process.platform !== "win32") {
    updateState({
      status: "disabled",
      message: "Updates are available in the installed Windows application only.",
    });

    return;
  }

  autoUpdater.on("download-progress", (progress) => {
    if (
      state.status !== "downloading" ||
      !Number.isFinite(progress.percent)
    ) {
      return;
    }

    updateState({
      downloadProgress: Math.min(
        100,
        Math.max(0, progress.percent)
      ),
    });
  });

  autoUpdater.on("error", (error) => {
    console.error("Auto-update error:", error);
  });
}

async function performSecureUpdateCheck(): Promise<UpdateState> {
  verifiedManifest = null;
  verifiedInstallerPath = null;

  updateState({ downloadProgress: 0 });

  updateState({
    status: "checking",
    latestVersion: null,
    message: "Checking for secure software updates...",
  });

  try {
    const result = await autoUpdater.checkForUpdates();

    if (!result) {
      throw new Error("Update service unavailable.");
    }

    if (!result.isUpdateAvailable) {
      updateState({
        status: "not-available",
        latestVersion: null,
        message: "No newer update is available.",
      });

      return getUpdateState();
    }

    const version = result.updateInfo.version;

    assertNewerUpdateVersion(
      app.getVersion(),
      version
    );

    updateState({
      message: "Verifying update authenticity...",
    });

    const manifest =
      await fetchVerifiedUpdateManifest(version);

    validateUpdateMetadata(
      result.updateInfo,
      manifest,
      app.getVersion()
    );

    verifiedManifest = manifest;

    updateState({
      status: "available",
      latestVersion: manifest.version,
      message: "A verified software update is available.",
    });
  } catch (error) {
    verifiedManifest = null;

    console.error("Secure update check failed:", error);

    updateState({
      status: "error",
      latestVersion: null,
      message: "Unable to verify the software update. Please try again later.",
    });
  }

  return getUpdateState();
}

export async function checkForAppUpdates(): Promise<UpdateState> {
  initializeAutoUpdater();

  if (!app.isPackaged || process.platform !== "win32") {
    return getUpdateState();
  }

  if (
    installationInProgress ||
    downloadPromise ||
    state.status === "downloaded"
  ) {
    return getUpdateState();
  }

  if (checkPromise) {
    return checkPromise;
  }

  checkPromise = performSecureUpdateCheck().finally(() => {
    checkPromise = null;
  });

  return checkPromise;
}

async function performVerifiedDownload(
  manifest: SignedUpdateManifest
): Promise<UpdateState> {
  verifiedInstallerPath = null;

  updateState({
    status: "downloading",
    downloadProgress: 0,
    message: "Downloading verified software update...",
  });

  try {
    const files = await autoUpdater.downloadUpdate();

    if (
      !Array.isArray(files) ||
      files.length !== 1 ||
      typeof files[0] !== "string" ||
      !isAbsolute(files[0])
    ) {
      throw new Error("Unexpected downloaded installer path.");
    }

    updateState({
      status: "verifying",
      downloadProgress: 100,
      message: "Verifying downloaded installer integrity...",
    });

    await verifyUpdateInstaller(
      files[0],
      manifest
    );

    verifiedInstallerPath = files[0];

    updateState({
      status: "downloaded",
      latestVersion: manifest.version,
      downloadProgress: 100,
      message: "Update downloaded and verified. Ready for installation approval.",
    });
  } catch (error) {
    verifiedInstallerPath = null;
    verifiedManifest = null;

    console.error("Secure update download failed:", error);

    updateState({
      status: "error",
      latestVersion: null,
      downloadProgress: 0,
      message: "Update download or security verification failed. Please check for updates again.",
    });
  }

  return getUpdateState();
}

export async function downloadAppUpdate(
  expectedVersion: string
): Promise<UpdateState> {
  initializeAutoUpdater();

  if (!app.isPackaged || process.platform !== "win32") {
    throw new Error("Software updates are disabled.");
  }

  if (
    !verifiedManifest ||
    verifiedManifest.version !== expectedVersion
  ) {
    throw new Error("No matching verified update is available.");
  }

  if (downloadPromise) {
    return downloadPromise;
  }

  if (checkPromise || state.status !== "available") {
    throw new Error("Update is not ready for download.");
  }

  downloadPromise = performVerifiedDownload(
    verifiedManifest
  ).finally(() => {
    downloadPromise = null;
  });

  return downloadPromise;
}

export async function installAppUpdate(
  expectedVersion: string,
  assertSafeToInstall: () => void,
  onInstallerLaunched: () => void
): Promise<UpdateState> {
  initializeAutoUpdater();

  if (!app.isPackaged || process.platform !== "win32") {
    throw new Error("Software updates are disabled.");
  }

  if (
    installationInProgress ||
    checkPromise ||
    downloadPromise ||
    state.status !== "downloaded" ||
    !verifiedManifest ||
    !verifiedInstallerPath ||
    verifiedManifest.version !== expectedVersion
  ) {
    throw new Error("No matching verified installer is ready.");
  }

  const manifest = verifiedManifest;
  const installerPath = verifiedInstallerPath;

  assertNewerUpdateVersion(
    app.getVersion(),
    manifest.version
  );

  assertSafeToInstall();

  installationInProgress = true;

  let releaseMaintenance: (() => void) | null = null;
  let installerLaunched = false;

  try {
    updateState({
      status: "preparing-installation",
      message: "Preparing update and creating database backup...",
    });

    const prepared = await prepareUpdateInstallation(
      installerPath,
      manifest,
      assertSafeToInstall
    );

    releaseMaintenance = prepared.releaseMaintenance;

    updateState({
      status: "installing",
      message: "Verifying and launching the update installer...",
    });

    const installerPid = await launchVerifiedInstaller(
      installerPath,
      manifest,
      assertSafeToInstall
    );

    installerLaunched = true;

    console.info(
      "Verified update installer launched:",
      installerPid
    );

    updateState({
      message: "Update installer launched. Preparing application shutdown.",
    });

    onInstallerLaunched();

    return getUpdateState();
  } catch (error) {
    console.error("Update installation failed:", error);

    if (installerLaunched) {
      updateState({
        status: "installing",
        message: "Installer launched, but application shutdown requires attention.",
      });

      return getUpdateState();
    }

    releaseMaintenance?.();

    installationInProgress = false;
    verifiedManifest = null;
    verifiedInstallerPath = null;

    updateState({
      status: "error",
      latestVersion: null,
      downloadProgress: 0,
      message: "Installation preparation or launch failed. Please check for updates again.",
    });

    return getUpdateState();
  }
}
