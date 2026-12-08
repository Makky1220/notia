import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import { migrateLegacyUserData } from './user-data-migration';

let root: string;

function makeLegacyDir(name: string, contents = 'legacy'): string {
  const dir = join(root, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'notes.db'), contents);
  writeFileSync(join(dir, 'notes.db-wal'), `${contents}-wal`);
  writeFileSync(join(dir, 'notes.db-shm'), `${contents}-shm`);
  return dir;
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'notia-user-data-'));
});

afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('migrateLegacyUserData', () => {
  it('copies the legacy database and WAL files into the new directory', () => {
    const legacyDir = makeLegacyDir('legacy', 'migrated');
    const userDataDir = join(root, 'Notia');

    const result = migrateLegacyUserData({
      userDataDir,
      legacyDirs: [join(root, 'missing'), legacyDir],
    });

    expect(result).toBe(legacyDir);
    expect(readFileSync(join(userDataDir, 'notes.db'), 'utf8')).toBe(
      'migrated',
    );
    expect(readFileSync(join(userDataDir, 'notes.db-wal'), 'utf8')).toBe(
      'migrated-wal',
    );
    expect(readFileSync(join(userDataDir, 'notes.db-shm'), 'utf8')).toBe(
      'migrated-shm',
    );
  });

  it('does not overwrite an existing database', () => {
    makeLegacyDir('legacy', 'old');
    const userDataDir = join(root, 'Notia');
    mkdirSync(userDataDir);
    writeFileSync(join(userDataDir, 'notes.db'), 'current');

    const result = migrateLegacyUserData({
      userDataDir,
      legacyDirs: [join(root, 'legacy')],
    });

    expect(result).toBeNull();
    expect(readFileSync(join(userDataDir, 'notes.db'), 'utf8')).toBe('current');
  });

  it('does nothing when no legacy database exists', () => {
    const userDataDir = join(root, 'Notia');

    const result = migrateLegacyUserData({
      userDataDir,
      legacyDirs: [join(root, 'missing')],
    });

    expect(result).toBeNull();
    expect(existsSync(userDataDir)).toBe(false);
  });

  it('only copies files that exist alongside the legacy database', () => {
    const legacyDir = join(root, 'legacy');
    mkdirSync(legacyDir, { recursive: true });
    writeFileSync(join(legacyDir, 'notes.db'), 'only-db');
    const userDataDir = join(root, 'Notia');

    migrateLegacyUserData({ userDataDir, legacyDirs: [legacyDir] });

    expect(existsSync(join(userDataDir, 'notes.db'))).toBe(true);
    expect(existsSync(join(userDataDir, 'notes.db-wal'))).toBe(false);
  });
});
