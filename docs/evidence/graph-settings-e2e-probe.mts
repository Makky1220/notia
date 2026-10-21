/**
 * グラフ設定の E2E 証跡プローブ（Electron 実アプリを Playwright で駆動）。
 *
 * 目的（spec の AC に対応）:
 *   - AC1 設定モーダルの "Graph" セクション表示と既定値（0.60 / 2.0）
 *   - AC2 スライダー変更 → 開いているグラフへ即時反映（位置保持・アニメーション）
 *         → DB 保存
 *   - AC3 中心引力を大きくすると平衡半径が小さくなる
 *   - AC4 保存済みの graph 設定が再起動後の初期配置へ反映される
 *   - AC5 範囲外の DB 値は clamp される
 *   - AC6 graph の部分更新で兄弟フィールドが既定値へ戻らない
 *   - AC7 "Reset to defaults" で両パラメータが既定値へ戻る
 *
 * 前提: `pnpm run build` 済み（out/main/index.js があること）。
 * 実行: `node --experimental-strip-types docs/evidence/graph-settings-e2e-probe.mts`
 *       （ts の strip が使える Node 22+ が必要）
 */
import assert from 'node:assert';
import * as fs from 'node:fs/promises';
import { DatabaseSync } from 'node:sqlite';
import { _electron, type ElectronApplication, type Page } from 'playwright';

const BASE = '/tmp/graph-settings-e2e';
const VAULT = `${BASE}/vault`;

interface NodePoint {
  id: string;
  x: number;
  y: number;
}

interface GraphEdge {
  source: string;
  target: string;
}

interface GraphSettingsValue {
  linkDistance: number;
  gravity: number;
}

interface Layout {
  points: NodePoint[];
  cx: number;
  cy: number;
  edges: GraphEdge[];
}

const NOTES = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    file: 'Alpha.md',
    body: 'Alpha links to [[Beta]] and [[Gamma]].',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    file: 'Beta.md',
    body: 'Beta links to [[Gamma]].',
  },
  {
    id: '33333333-3333-4333-8333-333333333333',
    file: 'Gamma.md',
    body: 'Gamma is a leaf note.',
  },
];

const waitFor = async (ms: number): Promise<void> => {
  await new Promise((r) => setTimeout(r, ms));
};

const launch = (userDataDir: string): Promise<ElectronApplication> =>
  _electron.launch({
    args: ['out/main/index.js', `--user-data-dir=${userDataDir}`],
    cwd: process.cwd(),
    env: { ...process.env } as Record<string, string>,
  });

/** notes.db が生成されるまで待つ。 */
const waitForDb = async (userDataDir: string): Promise<string> => {
  const dbPath = `${userDataDir}/notes.db`;
  for (let i = 0; i < 200; i++) {
    try {
      await fs.stat(dbPath);
      return dbPath;
    } catch {
      await waitFor(100);
    }
  }
  throw new Error(`db not created: ${dbPath}`);
};

/** settings 行（user_id = 'local'）の JSON を書き換える。 */
const seedSettings = (dbPath: string, data: Record<string, unknown>): void => {
  const db = new DatabaseSync(dbPath);
  const row = db
    .prepare('SELECT user_id FROM settings WHERE user_id = ?')
    .get('local');
  if (row) {
    db.prepare('UPDATE settings SET data = ? WHERE user_id = ?').run(
      JSON.stringify(data),
      'local',
    );
  } else {
    db.prepare(
      'INSERT INTO settings (user_id, data, updated_at) VALUES (?, ?, ?)',
    ).run('local', JSON.stringify(data), Date.now());
  }
  db.close();
};

/** settings 行（user_id = 'local'）の JSON を直接読む（保存の証跡）。 */
const readSettingsRow = (dbPath: string): Record<string, unknown> => {
  const db = new DatabaseSync(dbPath);
  const row = db
    .prepare('SELECT data FROM settings WHERE user_id = ?')
    .get('local') as { data: string } | undefined;
  db.close();
  return row ? (JSON.parse(row.data) as Record<string, unknown>) : {};
};

const readGraphSettings = async (page: Page): Promise<GraphSettingsValue> =>
  page.evaluate(() =>
    (
      window as unknown as {
        api: {
          readSettings(): Promise<{ graph: GraphSettingsValue }>;
        };
      }
    ).api
      .readSettings()
      .then((s) => ({
        linkDistance: s.graph.linkDistance,
        gravity: s.graph.gravity,
      })),
  );

const readEdges = async (page: Page): Promise<GraphEdge[]> =>
  page.evaluate(() =>
    (
      window as unknown as {
        api: { getGraph(): Promise<{ edges: GraphEdge[] }> };
      }
    ).api
      .getGraph()
      .then((g) => g.edges),
  );

/** グラフビューのノード位置を画面座標で読む（id つき）。 */
const readNodePositions = async (page: Page): Promise<NodePoint[]> =>
  page.evaluate(() => {
    const buttons = Array.from(
      document.querySelectorAll<HTMLElement>('button[data-node-id]'),
    );
    const points: { id: string; x: number; y: number }[] = [];
    for (const button of buttons) {
      const matched = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(
        button.style.transform,
      );
      if (matched) {
        points.push({
          id: button.dataset.nodeId ?? '',
          x: Number(matched[1]),
          y: Number(matched[2]),
        });
      }
    }
    return points;
  });

/** 固定フレーム数だけ待つ（unit test は 300 ステップ同期実行、実アプリは 60fps なので同等）。 */
const waitForSettledFrames = async (
  page: Page,
  frames = 400,
): Promise<NodePoint[]> => {
  for (let i = 0; i < frames; i++) {
    await waitFor(16); // ~60fps
  }
  const points = await readNodePositions(page);
  if (points.length === 0) {
    throw new Error('no nodes found after settling');
  }
  return points;
};

/** 全ペア距離の平均。 */
const meanPairwiseDistance = (points: NodePoint[]): number => {
  let total = 0;
  let count = 0;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      total += Math.hypot(
        points[i]!.x - points[j]!.x,
        points[i]!.y - points[j]!.y,
      );
      count++;
    }
  }
  return count === 0 ? 0 : total / count;
};

/** 中心からの平均距離。 */
const meanDistanceFrom = (
  points: NodePoint[],
  cx: number,
  cy: number,
): number => {
  if (points.length === 0) return 0;
  const total = points.reduce(
    (sum, p) => sum + Math.hypot(p.x - cx, p.y - cy),
    0,
  );
  return total / points.length;
};

/** 辺（リンク）長の平均。 */
const meanEdgeLength = (points: NodePoint[], edges: GraphEdge[]): number => {
  const byId = new Map(points.map((p) => [p.id, p]));
  const lengths: number[] = [];
  for (const edge of edges) {
    const a = byId.get(edge.source);
    const b = byId.get(edge.target);
    if (!a || !b) continue;
    lengths.push(Math.hypot(a.x - b.x, a.y - b.y));
  }
  if (lengths.length === 0) return 0;
  return lengths.reduce((sum, v) => sum + v, 0) / lengths.length;
};

/** グラフビューへ切り替え、固定フレーム数待ってレイアウトを取得。 */
const captureGraphLayout = async (page: Page): Promise<Layout> => {
  const pressed = await page.getAttribute(
    'button[aria-label="Graph view"]',
    'aria-pressed',
  );
  if (pressed !== 'true') {
    await page.click('button[aria-label="Graph view"]');
  }
  await page.waitForSelector('button[data-node-id]', { timeout: 15000 });
  await waitForSettledFrames(page, 400);
  const points = await readNodePositions(page);
  const edges = await readEdges(page);
  const box = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  });
  assert.ok(box, 'canvas not found');
  return { points, cx: box.width / 2, cy: box.height / 2, edges };
};

/**
 * 画面内でフレームごとのノード位置を記録する（位置保持の検証用）。
 *
 * `window.__probe.frames` に各 animation frame のノード座標が入る。
 */
const startPositionRecorder = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    const w = window as unknown as {
      __probe?: {
        base: { id: string; x: number; y: number }[];
        frames: { id: string; x: number; y: number }[][];
      };
    };
    const read = (): { id: string; x: number; y: number }[] => {
      const out: { id: string; x: number; y: number }[] = [];
      for (const b of Array.from(
        document.querySelectorAll<HTMLElement>('button[data-node-id]'),
      )) {
        const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(
          b.style.transform,
        );
        if (m) {
          out.push({
            id: b.dataset.nodeId ?? '',
            x: Number(m[1]),
            y: Number(m[2]),
          });
        }
      }
      return out;
    };
    w.__probe = { base: read(), frames: [] };
    const tick = (): void => {
      const probe = w.__probe;
      if (!probe) return;
      probe.frames.push(read());
      if (probe.frames.length < 300) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
};

interface RecorderResult {
  frames: number;
  /** 隣接フレーム間の最大移動量（1 ノードあたり）。 */
  maxPerFrame: number;
  /** 記録開始位置からの最大移動量。 */
  maxFromBase: number;
  /** 記録開始位置から 100ms 時点の最大移動量。 */
  maxFromBaseEarly: number;
}

const readPositionRecorder = async (page: Page): Promise<RecorderResult> =>
  page.evaluate(() => {
    const w = window as unknown as {
      __probe?: {
        base: { id: string; x: number; y: number }[];
        frames: { id: string; x: number; y: number }[][];
      };
    };
    const probe = w.__probe;
    if (!probe) throw new Error('recorder not started');
    const base = new Map(probe.base.map((p) => [p.id, p]));
    const dist = (
      a: { x: number; y: number },
      b: { x: number; y: number },
    ): number => Math.hypot(a.x - b.x, a.y - b.y);
    let maxPerFrame = 0;
    let maxFromBase = 0;
    for (let i = 0; i < probe.frames.length; i++) {
      const frame = probe.frames[i]!;
      const prev = i > 0 ? probe.frames[i - 1]! : undefined;
      for (const p of frame) {
        const b = base.get(p.id);
        if (b) maxFromBase = Math.max(maxFromBase, dist(p, b));
        if (prev) {
          const q = prev.find((x) => x.id === p.id);
          if (q) maxPerFrame = Math.max(maxPerFrame, dist(p, q));
        }
      }
    }
    // 早期（先頭 6 フレーム ≒ 100ms）の最大移動量
    let maxFromBaseEarly = 0;
    for (const frame of probe.frames.slice(0, 6)) {
      for (const p of frame) {
        const b = base.get(p.id);
        if (b) maxFromBaseEarly = Math.max(maxFromBaseEarly, dist(p, b));
      }
    }
    return {
      frames: probe.frames.length,
      maxPerFrame,
      maxFromBase,
      maxFromBaseEarly,
    };
  });

interface ScenarioResult {
  settings: GraphSettingsValue;
  layout: Layout;
}

/**
 * DB に graph 設定を seed して起動し、設定値とレイアウトを取得する。
 *
 * `graphSection` が null のときは `graph` セクション自体を書かない（既定値）。
 */
const runSeededScenario = async (
  label: string,
  graphSection: Record<string, unknown> | null,
): Promise<ScenarioResult> => {
  const userDataDir = `${BASE}/ud-${label}`;
  let app = await launch(userDataDir);
  await waitForDb(userDataDir);
  await app.close();

  const dbPath = `${userDataDir}/notes.db`;
  seedSettings(dbPath, {
    vault: { path: VAULT },
    ...(graphSection ? { graph: graphSection } : {}),
  });

  app = await launch(userDataDir);
  const page = await app.firstWindow();
  await page.waitForFunction(
    () => (window as unknown as { api?: unknown }).api !== undefined,
  );
  const settings = await readGraphSettings(page);
  const layout = await captureGraphLayout(page);
  await app.close();
  return { settings, layout };
};

const summarise = (label: string, result: ScenarioResult): void => {
  const { points, cx, cy, edges } = result.layout;
  console.log(
    `[${label}] settings=${JSON.stringify(result.settings)} ` +
      `nodes=${points.length} edges=${edges.length} ` +
      `meanEdge=${meanEdgeLength(points, edges).toFixed(1)} ` +
      `meanPairwise=${meanPairwiseDistance(points).toFixed(1)} ` +
      `meanFromCentre=${meanDistanceFrom(points, cx, cy).toFixed(1)}`,
  );
};

// ---------------------------------------------------------------------------
// 0. 事前準備
// ---------------------------------------------------------------------------

await fs.rm(BASE, { recursive: true, force: true });
await fs.mkdir(VAULT, { recursive: true });
for (const note of NOTES) {
  await fs.writeFile(
    `${VAULT}/${note.file}`,
    `---\nid: ${note.id}\ncreated: 1728000000000\nupdated: 1728000000100\n---\n${note.body}\n`,
    'utf8',
  );
}
console.log('vault seeded at', VAULT);

// ---------------------------------------------------------------------------
// 1. 既定値（AC1 / AC8 の基準線）
// ---------------------------------------------------------------------------

const defaultRun = await runSeededScenario('default', null);
summarise('default', defaultRun);
assert.deepStrictEqual(defaultRun.settings, { linkDistance: 0.6, gravity: 2 });
assert.strictEqual(defaultRun.layout.points.length, 3);
assert.ok(defaultRun.layout.edges.length >= 2, 'expected linked notes');
console.log(
  'PASS AC: default graph settings = { linkDistance: 0.6, gravity: 2 }',
);

const defaultEdgeLength = meanEdgeLength(
  defaultRun.layout.points,
  defaultRun.layout.edges,
);
const defaultCentre = meanDistanceFrom(
  defaultRun.layout.points,
  defaultRun.layout.cx,
  defaultRun.layout.cy,
);

// ---------------------------------------------------------------------------
// 2. linkDistance を大きくすると辺が伸びる（AC2）
// ---------------------------------------------------------------------------

const linkRun = await runSeededScenario('link', {
  linkDistance: 1.5,
  gravity: 2,
});
summarise('link', linkRun);
assert.deepStrictEqual(linkRun.settings, { linkDistance: 1.5, gravity: 2 });
const linkEdgeLength = meanEdgeLength(
  linkRun.layout.points,
  linkRun.layout.edges,
);
assert.ok(
  linkEdgeLength > defaultEdgeLength * 1.3,
  `expected linkDistance 1.5 edge length > 1.3x default (${linkEdgeLength} vs ${defaultEdgeLength})`,
);
console.log(
  `PASS AC2: linkDistance 1.5 -> mean edge length ${linkEdgeLength.toFixed(1)}px ` +
    `(default ${defaultEdgeLength.toFixed(1)}px, x${(linkEdgeLength / defaultEdgeLength).toFixed(2)})`,
);

// ---------------------------------------------------------------------------
// 3. gravity を大きくすると中心へ寄る（AC3）
// ---------------------------------------------------------------------------

const gravityRun = await runSeededScenario('gravity', {
  linkDistance: 0.6,
  gravity: 8,
});
summarise('gravity', gravityRun);
assert.deepStrictEqual(gravityRun.settings, { linkDistance: 0.6, gravity: 8 });
const gravityCentre = meanDistanceFrom(
  gravityRun.layout.points,
  gravityRun.layout.cx,
  gravityRun.layout.cy,
);
assert.ok(
  gravityCentre < defaultCentre * 0.9,
  `expected gravity 8 centre distance < 0.9x default (${gravityCentre} vs ${defaultCentre})`,
);
console.log(
  `PASS AC3: gravity 8 -> mean distance from centre ${gravityCentre.toFixed(1)}px ` +
    `(default ${defaultCentre.toFixed(1)}px, x${(gravityCentre / defaultCentre).toFixed(2)})`,
);

// ---------------------------------------------------------------------------
// 4. 範囲外の DB 値は clamp される（AC5）
// ---------------------------------------------------------------------------

const clampRun = await runSeededScenario('clamp', {
  linkDistance: 99,
  gravity: 5,
});
summarise('clamp', clampRun);
assert.deepStrictEqual(clampRun.settings, { linkDistance: 2, gravity: 5 });
console.log('PASS AC5: out-of-range linkDistance 99 -> clamped to 2.0');

// ---------------------------------------------------------------------------
// 5. graph の部分更新で兄弟フィールドが既定値へ戻らない（AC6）
// ---------------------------------------------------------------------------

{
  const userDataDir = `${BASE}/ud-partial`;
  let app = await launch(userDataDir);
  await waitForDb(userDataDir);
  await app.close();
  const dbPath = `${userDataDir}/notes.db`;
  seedSettings(dbPath, { vault: { path: VAULT } });

  app = await launch(userDataDir);
  const page = await app.firstWindow();
  await page.waitForFunction(
    () => (window as unknown as { api?: unknown }).api !== undefined,
  );

  // 先に linkDistance を非既定値へ保存する
  await page.evaluate(() =>
    (
      window as unknown as {
        api: {
          updateSettings(partial: Record<string, unknown>): Promise<unknown>;
        };
      }
    ).api.updateSettings({ graph: { linkDistance: 1.2, gravity: 2 } }),
  );
  const afterFirst = await readGraphSettings(page);
  assert.deepStrictEqual(afterFirst, { linkDistance: 1.2, gravity: 2 });

  // gravity だけを更新する（linkDistance は保存済みの値を保つはず）
  await page.evaluate(() =>
    (
      window as unknown as {
        api: {
          updateSettings(partial: Record<string, unknown>): Promise<unknown>;
        };
      }
    ).api.updateSettings({ graph: { gravity: 5 } }),
  );
  const afterPartial = await readGraphSettings(page);
  assert.deepStrictEqual(afterPartial, { linkDistance: 1.2, gravity: 5 });
  console.log(
    'PASS AC6: settings:set { graph: { gravity: 5 } } keeps linkDistance = 1.2',
  );
  await app.close();
}

// ---------------------------------------------------------------------------
// 6. 設定モーダル: 表示・変更・保存・再起動・リセット（AC1 / AC2 / AC4 / AC7）
// ---------------------------------------------------------------------------

{
  const userDataDir = `${BASE}/ud-modal`;
  let app = await launch(userDataDir);
  await waitForDb(userDataDir);
  await app.close();
  const dbPath = `${userDataDir}/notes.db`;
  seedSettings(dbPath, { vault: { path: VAULT } });

  app = await launch(userDataDir);
  let page = await app.firstWindow();
  await page.waitForFunction(
    () => (window as unknown as { api?: unknown }).api !== undefined,
  );

  // グラフを開いて収束させる（位置保持の比較基準にする）
  const before = await captureGraphLayout(page);
  console.log(
    `[modal] before: nodes=${before.points.length} edges=${before.edges.length} ` +
      `meanEdge=${meanEdgeLength(before.points, before.edges).toFixed(1)}`,
  );

  // --- AC1: モーダルの "Graph" セクション ---
  await page.click('button[title="Settings"]');
  await page.waitForSelector('input[aria-label="Link distance"]', {
    timeout: 15000,
  });
  const sectionText = await page.evaluate(() => {
    const headings = Array.from(document.querySelectorAll('p'));
    return headings.map((p) => p.textContent?.trim() ?? '');
  });
  assert.ok(
    sectionText.includes('Graph'),
    `expected a "Graph" section heading, got ${JSON.stringify(sectionText)}`,
  );

  const readouts = await page.evaluate(() => {
    const read = (label: string): string | null => {
      const input = document.querySelector(`input[aria-label="${label}"]`);
      const card = input?.closest('div.rounded-md');
      return card?.querySelector('span')?.textContent ?? null;
    };
    return {
      linkDistance: read('Link distance'),
      gravity: read('Center gravity'),
    };
  });
  console.log('[modal] readouts =', readouts);
  assert.strictEqual(readouts.linkDistance, '0.60');
  assert.strictEqual(readouts.gravity, '2.0');
  const resetVisible = await page.isVisible(
    'button:has-text("Reset to defaults")',
  );
  assert.ok(resetVisible, '"Reset to defaults" button is not visible');
  console.log('PASS AC1: Graph section shows 0.60 / 2.0 and Reset to defaults');

  // --- AC2: スライダー操作 → 位置を保ったままアニメーション ---
  await startPositionRecorder(page);
  const slider = page.locator('input[aria-label="Link distance"]');
  await slider.focus();
  for (let i = 0; i < 18; i++) await page.keyboard.press('ArrowRight');
  await waitFor(1500); // 再平衡のアニメーション + 300ms デバウンス
  const recorder = await readPositionRecorder(page);
  console.log(
    `[modal] recorder: frames=${recorder.frames} maxPerFrame=${recorder.maxPerFrame.toFixed(1)}px ` +
      `maxFromBase(early)=${recorder.maxFromBaseEarly.toFixed(1)}px maxFromBase=${recorder.maxFromBase.toFixed(1)}px`,
  );
  assert.ok(
    recorder.maxPerFrame <= 40,
    `expected smooth animation (per-frame <= 40px), got ${recorder.maxPerFrame}`,
  );
  assert.ok(
    recorder.maxFromBaseEarly <= 120,
    `expected positions to be preserved early on (<= 120px), got ${recorder.maxFromBaseEarly}`,
  );
  assert.ok(
    recorder.maxFromBase > 5,
    `expected the graph to react to the setting change, got ${recorder.maxFromBase}`,
  );

  // --- 値の変更が DB へ保存される ---
  const saved = await readGraphSettings(page);
  console.log('[modal] after slider =', saved);
  assert.strictEqual(saved.linkDistance, 1.5);
  assert.strictEqual(saved.gravity, 2);

  // --- AC7: "Reset to defaults" ---
  await page.click('button:has-text("Reset to defaults")');
  await waitFor(800);
  const afterReset = await readGraphSettings(page);
  console.log('[modal] after reset =', afterReset);
  assert.deepStrictEqual(afterReset, { linkDistance: 0.6, gravity: 2 });

  // --- AC4: 再起動しても保存値が残る ---
  await app.close();
  const row = readSettingsRow(dbPath);
  console.log('[modal] settings row =', JSON.stringify(row.graph));
  assert.deepStrictEqual(row.graph, { linkDistance: 0.6, gravity: 2 });

  app = await launch(userDataDir);
  page = await app.firstWindow();
  await page.waitForFunction(
    () => (window as unknown as { api?: unknown }).api !== undefined,
  );
  const restored = await readGraphSettings(page);
  console.log('[modal] after restart =', restored);
  assert.deepStrictEqual(restored, { linkDistance: 0.6, gravity: 2 });
  await app.close();
  console.log(
    'PASS AC4/AC7: settings survive a restart and reset restores defaults',
  );
}

console.log('ALL GRAPH SETTINGS E2E PROBES PASSED');
