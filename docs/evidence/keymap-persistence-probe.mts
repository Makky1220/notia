import assert from 'node:assert';
import * as fs from 'node:fs/promises';
import { _electron } from 'playwright';

interface AppSettingsShape {
  keymap: Record<string, string>;
  [key: string]: unknown;
}

const base = '/tmp/keymap-e2e';
const xdg = `${base}/xdg`;
const settingsPath = `${xdg}/note-app/settings.json`;
await fs.rm(base, { recursive: true, force: true });

const opts = () => ({
  args: ['out/main/index.js', `--user-data-dir=${base}/udata`],
  cwd: process.cwd(),
  env: { ...process.env, XDG_CONFIG_HOME: xdg } as Record<string, string>,
});

// --- Phase 1: sanitize + canonicalize keymap overrides on save ---
{
  const app = await _electron.launch(opts());
  const win = await app.firstWindow();
  const updated = (await win.evaluate(() =>
    window.api.updateSettings({
      keymap: {
        'app.search-notes': 'meta+F',
        'app.save-note': '???',
        'editor.bold': 'mod+B',
        'bogus.action': 'mod+x',
        'editor.italic': 123,
      },
    }),
  )) as AppSettingsShape;
  assert.deepStrictEqual(updated.keymap, {
    'app.search-notes': 'mod+f',
    'editor.bold': 'mod+b',
  });

  // The raw settings.json on disk stores the same sanitized object.
  const onDisk = JSON.parse(
    await fs.readFile(settingsPath, 'utf-8'),
  ) as AppSettingsShape;
  assert.deepStrictEqual(onDisk.keymap, {
    'app.search-notes': 'mod+f',
    'editor.bold': 'mod+b',
  });
  await app.close();
  console.log('PHASE1 keymap-sanitize+cache PASSED');
}

// --- Phase 2: overrides survive an app restart ---
{
  let app = await _electron.launch(opts());
  let win = await app.firstWindow();
  const restored = (await win.evaluate(() =>
    window.api.readSettings(),
  )) as AppSettingsShape | null;
  assert.deepStrictEqual(restored?.keymap, {
    'app.search-notes': 'mod+f',
    'editor.bold': 'mod+b',
  });
  await app.close();

  app = await _electron.launch(opts());
  win = await app.firstWindow();
  const restoredAgain = (await win.evaluate(() =>
    window.api.readSettings(),
  )) as AppSettingsShape | null;
  assert.deepStrictEqual(restoredAgain?.keymap, {
    'app.search-notes': 'mod+f',
    'editor.bold': 'mod+b',
  });
  await app.close();
  console.log('PHASE2 keymap-restart-restore PASSED');
}

// --- Phase 3: reset-all ({} overrides) deletes entries and persists ---
{
  const app = await _electron.launch(opts());
  const win = await app.firstWindow();
  const withOverride = (await win.evaluate(() =>
    window.api.updateSettings({ keymap: { 'app.search-notes': 'f5' } }),
  )) as AppSettingsShape;
  assert.deepStrictEqual(withOverride.keymap, { 'app.search-notes': 'f5' });

  const reset = (await win.evaluate(() =>
    window.api.updateSettings({ keymap: {} }),
  )) as AppSettingsShape;
  assert.deepStrictEqual(reset.keymap, {});
  await app.close();

  const app2 = await _electron.launch(opts());
  const win2 = await app2.firstWindow();
  const afterRestart = (await win2.evaluate(() =>
    window.api.readSettings(),
  )) as AppSettingsShape | null;
  assert.deepStrictEqual(afterRestart?.keymap, {});
  await app2.close();
  console.log('PHASE3 keymap-reset-all PASSED');
}

console.log('ALL KEYMAP PERSISTENCE PROBES PASSED');
