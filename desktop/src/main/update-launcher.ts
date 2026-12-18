import { spawn } from "node:child_process";
import { basename, dirname, isAbsolute } from "node:path";

import {
  verifyUpdateInstaller,
  type SignedUpdateManifest,
} from "./update-verification";

export async function launchVerifiedInstaller(
  installerPath: string,
  manifest: SignedUpdateManifest,
  assertSafeToLaunch: () => void
): Promise<number> {
  if (process.platform !== "win32") {
    throw new Error(
      "Update installation is supported on Windows only."
    );
  }

  if (
    !isAbsolute(installerPath) ||
    basename(installerPath) !== manifest.fileName
  ) {
    throw new Error("Invalid installer path.");
  }

  assertSafeToLaunch();

  await verifyUpdateInstaller(
    installerPath,
    manifest
  );

  assertSafeToLaunch();

  return new Promise<number>((resolve, reject) => {
    const child = spawn(
      installerPath,
      ["--updated", "--force-run", "/currentuser"],
      {
        cwd: dirname(installerPath),
        detached: true,
        stdio: "ignore",
        shell: false,
        windowsHide: false,
      }
    );

    child.once("error", (error) => {
      reject(error);
    });

    child.once("spawn", () => {
      const pid = child.pid;

      if (!pid || !Number.isSafeInteger(pid)) {
        reject(
          new Error("Installer process ID unavailable.")
        );
        return;
      }

      child.unref();

      resolve(pid);
    });
  });
}