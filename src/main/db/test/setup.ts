import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { vi } from 'vitest';

let dbRoot: string | null = null;
let fileRoot: string | null = null;

vi.mock('electron', () => ({
  app: {
    getPath: (name: string): string => {
      if (name === 'userData') {
        dbRoot ??= mkdtempSync(join(tmpdir(), 'napp-ud-'));
        return dbRoot;
      }
      return (fileRoot ??= mkdtempSync(join(tmpdir(), 'napp-arrow-')));
    },
    isPackaged: false,
    getName: () => 'note-app-desktop',
    getVersion: () => '1.0.0-t',
  },
}));

export function freshDbUrl(): string {
  dbRoot ??= mkdtempSync(join(tmpdir(), 'napp-ud-'));
  return `file:${join(dbRoot, `t-${process.pid}-${Math.random().toString(36).slice(2)}.db`)}`;
}
