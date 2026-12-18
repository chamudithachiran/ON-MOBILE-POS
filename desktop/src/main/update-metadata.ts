import type { UpdateInfo } from "electron-updater";

import type {
  SignedUpdateManifest,
} from "./update-verification";

function parseStableVersion(version: string): bigint[] {
  if (
    typeof version !== "string" ||
    version.length > 64 ||
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/.test(version)
  ) {
    throw new Error("Invalid stable application version.");
  }

  return version.split(".").map(part => BigInt(part));
}

export function assertNewerUpdateVersion(
  currentVersion: string,
  candidateVersion: string
): void {
  const current = parseStableVersion(currentVersion);
  const candidate = parseStableVersion(candidateVersion);

  for (let i = 0; i < 3; i++) {
    if (candidate[i] > current[i]) {
      return;
    }

    if (candidate[i] < current[i]) {
      throw new Error("Update downgrade rejected.");
    }
  }

  throw new Error("Update version must be newer.");
}

export function validateUpdateMetadata(
  info: UpdateInfo,
  manifest: SignedUpdateManifest,
  currentVersion: string
): void {
  assertNewerUpdateVersion(
    currentVersion,
    manifest.version
  );

  if (info.version !== manifest.version) {
    throw new Error("Release metadata version mismatch.");
  }

  if (
    !Array.isArray(info.files) ||
    info.files.length !== 1
  ) {
    throw new Error("Unexpected release file configuration.");
  }

  const file = info.files[0];

  if (
    !file ||
    file.url !== manifest.fileName ||
    info.path !== manifest.fileName
  ) {
    throw new Error("Untrusted installer filename or URL.");
  }

  const expectedChecksum = Buffer.from(
    manifest.sha512,
    "hex"
  ).toString("base64");

  if (
    file.sha512 !== expectedChecksum ||
    info.sha512 !== expectedChecksum
  ) {
    throw new Error("Release metadata checksum mismatch.");
  }

  if (file.size !== manifest.size) {
    throw new Error("Release metadata size mismatch.");
  }

  if (
    "packages" in info &&
    info.packages != null
  ) {
    throw new Error("Web installer packages are prohibited.");
  }
}