import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vite-plus/test';

import {
  EXCLUDED_DIRS,
  dailyRelPath,
  deleteVaultFile,
  fileNameFromTitle,
  moveVaultFile,
  readVaultFile,
  resolveWithinVault,
  sanitizeFileName,
  scanVault,
  titleFromFileName,
  uniqueRelPath,
  writeVaultFile,
  type VaultFileError,
  type VaultFileRead,
} from './vault-store';

let root: string;

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'vault-store-'));
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

async function putFile(rel: string, content: string): Promise<void> {
  const abs = path.join(root, rel);
  await fs.mkdir(path.dirname(abs), { recursive: true });
  await fs.writeFile(abs, content, 'utf-8');
}

function expectOkRead(result: VaultFileRead | VaultFileError): VaultFileRead {
  if (!result.ok) {
    throw new Error(`expected read to succeed, got: ${result.reason}`);
  }
  return result;
}

describe('EXCLUDED_DIRS', () => {
  it('lists the directories that are never scanned', () => {
    expect([...EXCLUDED_DIRS].sort()).toEqual([
      '.DS_Store',
      '.git',
      'node_modules',
    ]);
  });
});

describe('sanitizeFileName', () => {
  it('replaces characters that are invalid in filenames', () => {
    expect(sanitizeFileName('a/b:c*d?e"f<g>h|i')).toBe('a-b-c-d-e-f-g-h-i');
  });

  it('falls back to untitled for empty or whitespace titles', () => {
    expect(sanitizeFileName('')).toBe('untitled');
    expect(sanitizeFileName('   ')).toBe('untitled');
    expect(sanitizeFileName('\t\n')).toBe('untitled');
  });

  it('keeps Japanese titles, replacing only invalid characters', () => {
    expect(sanitizeFileName('会議メモ')).toBe('会議メモ');
    expect(sanitizeFileName('週次レビュー/メモ')).toBe('週次レビュー-メモ');
  });

  it('does not truncate long titles', () => {
    const long = 'x'.repeat(300);
    expect(sanitizeFileName(long)).toBe(long);
  });
});

describe('fileNameFromTitle / titleFromFileName', () => {
  it('appends .md to the sanitized title', () => {
    expect(fileNameFromTitle('My Note')).toBe('My Note.md');
    expect(fileNameFromTitle('a:b')).toBe('a-b.md');
    expect(fileNameFromTitle('   ')).toBe('untitled.md');
  });

  it('strips a trailing .md of any case', () => {
    expect(titleFromFileName('My Note.md')).toBe('My Note');
    expect(titleFromFileName('NOTE.MD')).toBe('NOTE');
    expect(titleFromFileName('no-extension')).toBe('no-extension');
  });
});

describe('dailyRelPath', () => {
  it('maps a date to daily/YYYY-MM-DD.md', () => {
    expect(dailyRelPath(new Date(2026, 9, 9))).toBe('daily/2026-10-09.md');
  });

  it('zero-pads month and day', () => {
    expect(dailyRelPath(new Date(2026, 0, 5))).toBe('daily/2026-01-05.md');
  });
});

describe('resolveWithinVault', () => {
  it('resolves relative paths inside the vault', () => {
    expect(resolveWithinVault(root, 'a/b.md')).toBe(path.join(root, 'a/b.md'));
  });

  it('rejects traversal segments', () => {
    expect(() => resolveWithinVault(root, '../x.md')).toThrow(
      /must not contain/,
    );
    expect(() => resolveWithinVault(root, 'sub/../../x.md')).toThrow(
      /must not contain/,
    );
  });

  it('rejects absolute paths', () => {
    expect(() => resolveWithinVault(root, '/etc/passwd')).toThrow(/relative/);
    expect(() => resolveWithinVault(root, path.join(root, 'x.md'))).toThrow(
      /relative/,
    );
  });

  it('rejects an empty path', () => {
    expect(() => resolveWithinVault(root, '')).toThrow(/empty/);
  });
});

describe('uniqueRelPath', () => {
  it('returns <dir>/<title>.md when the name is free', () => {
    expect(uniqueRelPath('projects', 'Ideas', [])).toBe('projects/Ideas.md');
    expect(uniqueRelPath('', 'Ideas', [])).toBe('Ideas.md');
    expect(uniqueRelPath('.', 'Ideas', [])).toBe('Ideas.md');
  });

  it('appends a counter on case-insensitive collisions', () => {
    expect(uniqueRelPath('', 'Note', ['note.md'])).toBe('Note (2).md');
    expect(uniqueRelPath('daily', 'Note', ['daily/note.md'])).toBe(
      'daily/Note (2).md',
    );
  });

  it('keeps counting past existing numbered variants', () => {
    expect(
      uniqueRelPath('dir', 'Note', ['dir/note.md', 'dir/Note (2).md']),
    ).toBe('dir/Note (3).md');
  });

  it('sanitizes the title before comparing', () => {
    expect(uniqueRelPath('', 'a/b', [])).toBe('a-b.md');
  });
});

describe('scanVault', () => {
  it('returns sorted relative paths across nested folders', async () => {
    await putFile('a.md', 'a');
    await putFile('b/deep/deeper.md', 'x');
    await putFile('b/nested.md', 'y');
    await putFile('c.md', 'z');

    expect(await scanVault(root)).toEqual([
      'a.md',
      'b/deep/deeper.md',
      'b/nested.md',
      'c.md',
    ]);
  });

  it('skips excluded dirs, dot-dirs, dotfiles and non-md files', async () => {
    await putFile('.git/hooks/pre-commit.md', 'x');
    await putFile('node_modules/pkg/dep.md', 'x');
    await putFile('.obsidian/workspace.md', 'x');
    await putFile('.hidden.md', 'x');
    await putFile('.DS_Store', 'x');
    await putFile('readme.txt', 'x');
    await putFile('image.png', 'x');
    await putFile('real.md', 'x');
    await putFile('Upper.MD', 'x');

    expect(await scanVault(root)).toEqual(['Upper.MD', 'real.md']);
  });

  it('scans an empty vault as []', async () => {
    expect(await scanVault(root)).toEqual([]);
  });

  it('scans a missing vault as []', async () => {
    expect(await scanVault(path.join(root, 'does-not-exist'))).toEqual([]);
  });
});

describe('readVaultFile', () => {
  it('reads a file with frontmatter', async () => {
    await putFile(
      'note.md',
      '---\nid: n1\ntags: [work, 企画]\n---\nbody text\n',
    );

    const read = expectOkRead(await readVaultFile(root, 'note.md'));
    expect(read.present).toBe(true);
    expect(read.data).toEqual({ id: 'n1', tags: ['work', '企画'] });
    expect(read.body).toBe('body text\n');
    expect(read.mtimeMs).toBeGreaterThan(0);
  });

  it('reads a file without frontmatter', async () => {
    await putFile('plain.md', '# Title\n\nHello\n');

    const read = expectOkRead(await readVaultFile(root, 'plain.md'));
    expect(read.present).toBe(false);
    expect(read.data).toEqual({});
    expect(read.body).toBe('# Title\n\nHello\n');
  });

  it('strips a leading BOM', async () => {
    await putFile('bom.md', '\uFEFF---\nid: n1\n---\nbody');

    const read = expectOkRead(await readVaultFile(root, 'bom.md'));
    expect(read.data).toEqual({ id: 'n1' });
    expect(read.body).toBe('body');
  });

  it('reports a missing file without throwing', async () => {
    const result = await readVaultFile(root, 'gone.md');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toMatch(/not found/);
    }
  });

  it('reports malformed frontmatter and leaves the file byte-identical', async () => {
    const content = '---\nnot a valid line\n---\nbody\n';
    await putFile('broken.md', content);
    const before = await fs.readFile(path.join(root, 'broken.md'));

    const result = await readVaultFile(root, 'broken.md');

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason).toMatch(/malformed/);
    }
    const after = await fs.readFile(path.join(root, 'broken.md'));
    expect(after.equals(before)).toBe(true);
  });
});

describe('writeVaultFile', () => {
  it('round-trips data and body through write then read', async () => {
    const data = { id: 'n1', tags: ['a'], created: 1, updated: 2 };
    await writeVaultFile(root, 'notes/hello.md', data, 'body text\n');

    const read = expectOkRead(await readVaultFile(root, 'notes/hello.md'));
    expect(read.present).toBe(true);
    expect(read.data).toEqual(data);
    expect(read.body).toBe('body text\n');

    const raw = await fs.readFile(path.join(root, 'notes/hello.md'), 'utf-8');
    expect(raw.startsWith('\uFEFF')).toBe(false);
    expect(raw).toBe(
      '---\nid: n1\ntags: [a]\ncreated: 1\nupdated: 2\n---\nbody text\n',
    );
  });

  it('creates parent directories and leaves no temp files', async () => {
    await writeVaultFile(root, 'deep/new/note.md', { id: 'n1' }, 'hi');

    expect(await scanVault(root)).toEqual(['deep/new/note.md']);
  });

  it('overwrites an existing file', async () => {
    await writeVaultFile(root, 'note.md', { id: 'old' }, 'old body');
    await writeVaultFile(root, 'note.md', { id: 'new' }, 'new body');

    const read = expectOkRead(await readVaultFile(root, 'note.md'));
    expect(read.data).toEqual({ id: 'new' });
    expect(read.body).toBe('new body');
  });

  it('refuses to write outside the vault', async () => {
    await expect(writeVaultFile(root, '../evil.md', {}, '')).rejects.toThrow(
      /must not contain|escapes/,
    );
  });
});

describe('moveVaultFile', () => {
  it('moves a file into a newly created directory', async () => {
    await writeVaultFile(root, 'a.md', { id: 'n1' }, 'content');

    await moveVaultFile(root, 'a.md', 'folder/sub/b.md');

    expect(await scanVault(root)).toEqual(['folder/sub/b.md']);
    const read = expectOkRead(await readVaultFile(root, 'folder/sub/b.md'));
    expect(read.data).toEqual({ id: 'n1' });
    expect(read.body).toBe('content');
    await expect(readVaultFile(root, 'a.md')).resolves.toMatchObject({
      ok: false,
    });
  });

  it('refuses to move outside the vault', async () => {
    await writeVaultFile(root, 'a.md', { id: 'n1' }, 'content');

    await expect(moveVaultFile(root, 'a.md', '../escape.md')).rejects.toThrow(
      /must not contain|escapes/,
    );
  });
});

describe('deleteVaultFile', () => {
  it('deletes an existing file', async () => {
    await writeVaultFile(root, 'note.md', { id: 'n1' }, 'x');

    await deleteVaultFile(root, 'note.md');

    expect(await scanVault(root)).toEqual([]);
  });

  it('treats an already-missing file as success', async () => {
    await expect(deleteVaultFile(root, 'missing.md')).resolves.toBeUndefined();
  });
});
