import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const DB_FILES = ['notes.db', 'notes.db-wal', 'notes.db-shm'] as const;

export interface MigrateLegacyUserDataOptions {
  /** The userData directory the app will use from now on. */
  userDataDir: string;
  /** Candidate legacy directories, ordered by preference. */
  legacyDirs: readonly string[];
  fileExists?: (path: string) => boolean;
  copyFile?: (source: string, destination: string) => void;
  makeDir?: (path: string) => void;
}

/**
 * Copy the legacy SQLite database into the new userData directory.
 *
 * Settings (including the vault path) live in `notes.db`, so moving the app
 * name would otherwise make existing users lose their configuration. The copy
 * is one-way and never overwrites an existing database.
 *
 * @returns The legacy directory that was migrated, or null when nothing was copied.
 */
export function migrateLegacyUserData({
  userDataDir,
  legacyDirs,
  fileExists = existsSync,
  copyFile = copyFileSync,
  makeDir = (path) => mkdirSync(path, { recursive: true }),
}: MigrateLegacyUserDataOptions): string | null {
  if (fileExists(join(userDataDir, 'notes.db'))) return null;

  const legacyDir = legacyDirs.find((dir) => fileExists(join(dir, 'notes.db')));
  if (!legacyDir) return null;

  makeDir(userDataDir);
  for (const file of DB_FILES) {
    const source = join(legacyDir, file);
    if (fileExists(source)) {
      copyFile(source, join(userDataDir, file));
    }
  }
  return legacyDir;
}
