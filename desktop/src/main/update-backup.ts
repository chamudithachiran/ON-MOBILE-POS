import { app } from "electron";
import Database from "better-sqlite3";

import {
  mkdir,
  mkdtemp,
  stat,
  rm,
} from "node:fs/promises";

import { join } from "node:path";

import { getDatabase } from "./database/database";

import {
  backupProductPhotos,
} from "./update-photo-backup";

export type UpdateBackupResult = {
  databasePath: string;
  backupDirectory: string;
  size: number;
  createdAt: string;
  schemaVersion: number;
  photoCount: number;
  photoBytes: number;
};

export async function createUpdateDatabaseBackup():
  Promise<UpdateBackupResult> {

  const source = getDatabase();

  if (!source.open || source.inTransaction) {
    throw new Error("Database is not ready for update backup.");
  }

  const backupRoot = join(
    app.getPath("userData"),
    "update-backups"
  );

  await mkdir(backupRoot, { recursive: true });

  const createdAt = new Date().toISOString();

  const timestamp = createdAt.replace(/[:.]/g, "-");

  const backupDirectory = await mkdtemp(
    join(backupRoot, `before-update-${timestamp}-`)
  );

  const databasePath = join(
    backupDirectory,
    "mobix-repair-pos.sqlite"
  );

  try {
    const metadata = await source.backup(databasePath);

    if (
      metadata.remainingPages !== 0 ||
      metadata.totalPages <= 0
    ) {
      throw new Error("Database backup is incomplete.");
    }

    const file = await stat(databasePath);

    if (!file.isFile() || file.size <= 0) {
      throw new Error("Database backup file is invalid.");
    }

    const backup = new Database(databasePath, {
      readonly: true,
      fileMustExist: true,
    });

    let schemaVersion = 0;
    let referencedPhotos: string[] = [];

    try {
      const integrity = backup.pragma(
        "integrity_check"
      ) as Array<{ integrity_check: string }>;

      if (
        integrity.length !== 1 ||
        integrity[0].integrity_check !== "ok"
      ) {
        throw new Error("Backup integrity check failed.");
      }

      const foreignKeyErrors = backup.pragma(
        "foreign_key_check"
      ) as unknown[];

      if (foreignKeyErrors.length !== 0) {
        throw new Error("Backup foreign key check failed.");
      }

      const migration = backup.prepare(`
        SELECT MAX(version) AS version
        FROM schema_migrations
      `).get() as { version: number | null };

      if (
        typeof migration.version !== "number" ||
        !Number.isSafeInteger(migration.version) ||
        migration.version <= 0
      ) {
        throw new Error("Backup schema version is invalid.");
      }

      schemaVersion = migration.version;

      const photos = backup.prepare(`
        SELECT DISTINCT photo_path
        FROM products
        WHERE photo_path IS NOT NULL
          AND TRIM(photo_path) <> ''
      `).all() as Array<{ photo_path: string }>;

      referencedPhotos = photos.map(
        (photo) => photo.photo_path
      );
    } finally {
      backup.close();
    }

    const photoBackup = await backupProductPhotos(
      backupDirectory,
      referencedPhotos
    );

    return {
      databasePath,
      backupDirectory,
      size: file.size,
      createdAt,
      schemaVersion,
      photoCount: photoBackup.photoCount,
      photoBytes: photoBackup.photoBytes,
    };
  } catch (error) {
    try {
      await rm(backupDirectory, {
        recursive: true,
        force: true,
      });
    } catch (cleanupError) {
      console.error(
        "Failed to clean incomplete update backup:",
        cleanupError
      );
    }

    throw error;
  }
}