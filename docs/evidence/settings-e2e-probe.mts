import assert from 'node:assert';
import * as fs from 'node:fs/promises';
import { _electron } from 'playwright';

interface AppSettingsShape {
  version: number;
  notesFolder: string;
  themeId: string;
  disabledPlugins: string[];
  fontSettings: { ui: string; editor: string; size: number };
}

const base = '/tmp/settings-e2e';
const xdg = `${base}/xdg`;
const settingsPath = `${xdg}/note-app/settings.json`;
const legacyNotesDir = `${base}/legacy-notes`;
await fs.rm(base, { recursive: true, force: true });
await fs.mkdir(legacyNotesDir, { recursive: true });
const waitForFile = async (path: string): Promise<void> => {
  for (let i = 0; i < 100; i++) {
    try {
      await fs.stat(path);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  throw new Error(`file not created: ${path}`);
};

const opts = () => ({
  args: ['out/main/index.js', `--user-data-dir=${base}/udata`],
  cwd: process.cwd(),
  env: { ...process.env, XDG_CONFIG_HOME: xdg } as Record<string, string>,
});

// --- Phase 1 (AC3): legacy localStorage seed on first run with missing file ---
{
  // Single-session seed test: populate legacy keys, remove the file, reload.
  // Avoids cross-launch localStorage flush timing (LevelDB) entirely.
  const app = await _electron.launch(opts());
  const win = await app.firstWindow();
  await waitForFile(settingsPath);
  await win.evaluate((dir) => {
    localStorage.setItem('note-app-folder', dir);
    localStorage.setItem('note-app-theme', 'nord');
    localStorage.setItem('note-app-plugins', JSON.stringify(['some-plugin']));
    localStorage.setItem(
      'note-app-fonts',
      JSON.stringify({ ui: 'Hiragino Sans', editor: 'Menlo', size: 18 }),
    );
  }, legacyNotesDir);
  await fs.rm(settingsPath);
  // NOTE: the app clears a persisted notesFolder that no longer exists on disk
  // (pre-existing behavior), so the legacy seed must point to a real directory.
  await win.reload();
  // bootstrap re-runs on mount: file absent -> seeds from localStorage -> clears keys
  let seededDisk: Record<string, unknown> | undefined;
  for (let i = 0; i < 100; i++) {
    try {
      const parsed = JSON.parse(
        await fs.readFile(settingsPath, 'utf-8'),
      ) as Record<string, unknown>;
      if ((parsed as { notesFolder?: string }).notesFolder === legacyNotesDir) {
        seededDisk = parsed;
        break;
      }
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.ok(seededDisk, 'seeded settings.json not written');
  const seeded = (await win.evaluate(() =>
    window.api.readSettings(),
  )) as AppSettingsShape;
  assert.strictEqual(seeded.notesFolder, legacyNotesDir);
  assert.strictEqual(seeded.themeId, 'nord');
  assert.deepStrictEqual(seeded.disabledPlugins, ['some-plugin']);
  assert.strictEqual(seeded.fontSettings.ui, 'Hiragino Sans');
  assert.strictEqual(seeded.fontSettings.editor, 'Menlo');
  assert.strictEqual(seeded.fontSettings.size, 18);
  let leftovers: (string | null)[] = ['x'];
  for (let i = 0; i < 100 && leftovers.some((v) => v !== null); i++) {
    leftovers = await win.evaluate(() => [
      localStorage.getItem('note-app-folder'),
      localStorage.getItem('note-app-theme'),
      localStorage.getItem('note-app-plugins'),
      localStorage.getItem('note-app-fonts'),
    ]);
    await new Promise((r) => setTimeout(r, 50));
  }
  assert.deepStrictEqual(leftovers, [null, null, null, null]);
  await app.close();
  console.log('PHASE1 seed-migration PASSED');
}

// --- Phase 2 (AC1/AC2): IPC write persists and survives restart ---
{
  let app = await _electron.launch(opts());
  let win = await app.firstWindow();
  const updated = await win.evaluate(() =>
    window.api.updateSettings({
      themeId: 'kanagawa-dragon',
      fontSettings: { ui: 'A', editor: 'B', size: 999 },
    }),
  );
  assert.strictEqual(updated.themeId, 'kanagawa-dragon');
  assert.strictEqual(updated.fontSettings.size, 120);
  await app.close();

  app = await _electron.launch(opts());
  win = await app.firstWindow();
  const restored = await win.evaluate(() => window.api.readSettings());
  assert.strictEqual(restored.themeId, 'kanagawa-dragon');
  assert.strictEqual(restored.fontSettings.size, 120);
  assert.strictEqual(restored.fontSettings.ui, 'A');
  await app.close();
  console.log('PHASE2 ipc-persist+restart PASSED');
}

// --- Phase 3 (AC5): corrupt json -> .bak recovery with defaults ---
{
  await fs.writeFile(settingsPath, '{broken', 'utf-8');
  const app = await _electron.launch(opts());
  const win = await app.firstWindow();
  await win.waitForFunction(() => window.api?.readSettings !== undefined);
  // recovery (.bak rename + default rewrite) happens during bootstrap
  for (let i = 0; i < 100; i++) {
    try {
      const bak = await fs.readFile(`${settingsPath}.bak`, 'utf-8');
      const onDisk = JSON.parse(await fs.readFile(settingsPath, 'utf-8'));
      if (bak === '{broken' && onDisk.version === 1) break;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 100));
    if (i === 99) throw new Error('corrupt-file recovery did not settle');
  }
  const recovered = await win.evaluate(() => window.api.updateSettings({}));
  assert.strictEqual(recovered.version, 1);
  await app.close();
  console.log('PHASE3 corrupt-recovery PASSED');
}

console.log('ALL ELECTRON E2E PROBES PASSED');
