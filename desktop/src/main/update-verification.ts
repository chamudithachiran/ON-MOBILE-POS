import {
  createHash,
  createPublicKey,
  verify,
  timingSafeEqual,
} from "node:crypto";

import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { basename } from "node:path";

import {
  UPDATE_PUBLIC_KEY,
  UPDATE_KEY_FINGERPRINT,
} from "./update-public-key";

export type SignedUpdateManifest = {
  schemaVersion: 1;
  appId: string;
  version: string;
  fileName: string;
  size: number;
  sha512: string;
};

const APP_ID = "com.onmobile.pos";

const MAX_MANIFEST_SIZE = 16384;

export function verifyUpdateManifest(
  manifestBytes: Buffer,
  signature: Buffer,
  expectedVersion: string
): SignedUpdateManifest {
  if (
    manifestBytes.length === 0 ||
    manifestBytes.length > MAX_MANIFEST_SIZE
  ) {
    throw new Error("Invalid update manifest size.");
  }

  if (signature.length !== 64) {
    throw new Error("Invalid update signature size.");
  }

  const publicKey = createPublicKey(UPDATE_PUBLIC_KEY);

  if (publicKey.asymmetricKeyType !== "ed25519") {
    throw new Error("Invalid update verification key.");
  }

  const fingerprint = createHash("sha256")
    .update(publicKey.export({
      type: "spki",
      format: "der",
    }))
    .digest("hex");

  if (fingerprint !== UPDATE_KEY_FINGERPRINT) {
    throw new Error("Update key fingerprint mismatch.");
  }

  if (!verify(null, manifestBytes, publicKey, signature)) {
    throw new Error("Update signature verification failed.");
  }

  const manifest = JSON.parse(
    manifestBytes.toString("utf8")
  ) as SignedUpdateManifest;

  if (
    !manifest ||
    typeof manifest !== "object" ||
    manifest.schemaVersion !== 1 ||
    manifest.appId !== APP_ID
  ) {
    throw new Error("Invalid update manifest.");
  }

  if (
    typeof manifest.version !== "string" ||
    !/^\d+\.\d+\.\d+$/.test(manifest.version) ||
    manifest.version !== expectedVersion
  ) {
    throw new Error("Update version mismatch.");
  }

  const expectedFileName =
    `ON-Mobile-POS-Setup-${manifest.version}.exe`;

  if (manifest.fileName !== expectedFileName) {
    throw new Error("Invalid installer filename.");
  }

  if (
    !Number.isSafeInteger(manifest.size) ||
    manifest.size <= 0 ||
    manifest.size > 2147483648
  ) {
    throw new Error("Invalid installer size.");
  }

  if (
    typeof manifest.sha512 !== "string" ||
    !/^[a-f0-9]{128}$/.test(manifest.sha512)
  ) {
    throw new Error("Invalid installer checksum.");
  }

  return manifest;
}

export async function verifyUpdateInstaller(
  installerPath: string,
  manifest: SignedUpdateManifest
): Promise<void> {
  if (basename(installerPath) !== manifest.fileName) {
    throw new Error("Downloaded installer filename mismatch.");
  }

  const info = await stat(installerPath);

  if (!info.isFile() || info.size !== manifest.size) {
    throw new Error("Downloaded installer size mismatch.");
  }

  const hash = createHash("sha512");

  for await (const chunk of createReadStream(installerPath)) {
    hash.update(chunk);
  }

  const actualHash = hash.digest();
  const expectedHash = Buffer.from(manifest.sha512, "hex");

  if (
    actualHash.length !== expectedHash.length ||
    !timingSafeEqual(actualHash, expectedHash)
  ) {
    throw new Error("Installer integrity verification failed.");
  }
}