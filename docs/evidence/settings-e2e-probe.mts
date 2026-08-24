import assert from 'node:assert';
import * as fs from 'node:fs/promises';
import { _electron } from 'playwright';

const base = '/tmp/settings-e2e';
const xdg = `${base}/xdg`;
const settingsPath = `${xdg}/note-app/settings.json`;
await fs.rm(base, { recursive: true, force: true });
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
  const app = await _electron.launch(opts());
  const win = await app.firstWindow();
  await waitForFile(settingsPath);
  // profile-localStorage is isolated by --user-data-dir; populate legacy keys,
  // drop the bootstrap-written file so the NEXT launch takes the seed path
  await win.evaluate(() => {
    localStorage.setItem('note-app-folder', '/tmp/legacy-notes');
    localStorage.setItem('note-app-theme', 'nord');
    localStorage.setItem('note-app-plugins', JSON.stringify(['some-plugin']));
    localStorage.setItem(
      'note-app-fonts',
      JSON.stringify({ ui: 'Hiragino Sans', editor: 'Menlo', size: 18 }),
    );
  });
  await app.close();
  await fs.rm(`${settingsPath}`);
}

{
  const app = await _electron.launch(opts());
  const win = await app.firstWindow();
  await win.waitForFunction(
    () => window.api !== undefined && window.api.readSettings !== undefined,
  );
  // bootstrap writes the seeded file asynchronously; wait until it lands
  await waitForFile(settingsPath);
  const seeded = await win.evaluate(() => window.api.readSettings());
  assert.strictEqual(seeded.notesFolder, '/tmp/legacy-notes');
  assert.strictEqual(seeded.themeId, 'nord');
  assert.deepStrictEqual(seeded.disabledPlugins, ['some-plugin']);
  assert.strictEqual(seeded.fontSettings.ui, 'Hiragino Sans');
  assert.strictEqual(seeded.fontSettings.editor, 'Menlo');
  assert.strictEqual(seeded.fontSettings.size, 18);
  const leftovers = await win.evaluate(() => [
    localStorage.getItem('note-app-folder'),
    localStorage.getItem('note-app-theme'),
    localStorage.getItem('note-app-plugins'),
    localStorage.getItem('note-app-fonts'),
  ]);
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
