import { app } from "electron";
import { createHash } from "node:crypto";
import { constants } from "node:fs";

import {
  mkdir,
  readdir,
  lstat,
  readFile,
  copyFile,
} from "node:fs/promises";

import { join } from "node:path";

export type PhotoBackupResult = {
  photoCount: number;
  photoBytes: number;
};

const PHOTO_NAME_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|jpeg|png|webp)$/i;

const MAX_PHOTO_SIZE = 5 * 1024 * 1024;

export async function backupProductPhotos(
  backupDirectory: string,
  referencedPhotos: string[]
): Promise<PhotoBackupResult> {
  const sourceDirectory = join(
    app.getPath("userData"),
    "product-photos"
  );

  const destinationDirectory = join(
    backupDirectory,
    "product-photos"
  );

  const requiredPhotos = new Set(referencedPhotos);

  for (const name of requiredPhotos) {
    if (
      typeof name !== "string" ||
      !PHOTO_NAME_PATTERN.test(name)
    ) {
      throw new Error("Invalid database photo reference.");
    }
  }

  let entries;

  try {
    const directory = await lstat(sourceDirectory);

    if (
      !directory.isDirectory() ||
      directory.isSymbolicLink()
    ) {
      throw new Error("Invalid product photo directory.");
    }

    entries = await readdir(sourceDirectory, {
      withFileTypes: true,
    });
  } catch (error) {
    if (
      (error as NodeJS.ErrnoException).code === "ENOENT" &&
      requiredPhotos.size === 0
    ) {
      await mkdir(destinationDirectory);

      return {
        photoCount: 0,
        photoBytes: 0,
      };
    }

    throw error;
  }

  const availablePhotos = new Set(
    entries.map((entry) => entry.name)
  );

  for (const name of requiredPhotos) {
    if (!availablePhotos.has(name)) {
      throw new Error(
        "A database-referenced product photo is missing."
      );
    }
  }

  await mkdir(destinationDirectory);

  let photoCount = 0;
  let photoBytes = 0;

  for (const entry of entries) {
    if (!PHOTO_NAME_PATTERN.test(entry.name)) {
      continue;
    }

    if (
      !entry.isFile() ||
      entry.isSymbolicLink()
    ) {
      throw new Error("Unsafe product photo entry.");
    }

    const sourcePath = join(
      sourceDirectory,
      entry.name
    );

    const destinationPath = join(
      destinationDirectory,
      entry.name
    );

    const info = await lstat(sourcePath);

    if (
      !info.isFile() ||
      info.isSymbolicLink() ||
      info.size <= 0 ||
      info.size > MAX_PHOTO_SIZE
    ) {
      throw new Error("Invalid product photo file.");
    }

    const original = await readFile(sourcePath);

    if (original.length !== info.size) {
      throw new Error("Product photo changed during backup.");
    }

    const originalHash = createHash("sha256")
      .update(original)
      .digest("hex");

    await copyFile(
      sourcePath,
      destinationPath,
      constants.COPYFILE_EXCL
    );

    const copied = await readFile(destinationPath);

    const copiedHash = createHash("sha256")
      .update(copied)
      .digest("hex");

    if (
      copied.length !== original.length ||
      copiedHash !== originalHash
    ) {
      throw new Error("Product photo backup verification failed.");
    }

    photoCount++;
    photoBytes += copied.length;
  }

  return {
    photoCount,
    photoBytes,
  };
}