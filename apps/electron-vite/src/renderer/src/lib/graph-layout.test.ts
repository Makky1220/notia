import { describe, expect, it } from 'vite-plus/test';

import { DEFAULT_GRAPH_SETTINGS } from '#shared/graph-settings';
import {
  ALPHA_MIN,
  ALPHA_START,
  createLayoutState,
  hitTestNode,
  isSettled,
  reheatLayout,
  screenToWorld,
  stepLayout,
  worldToScreen,
  type LayoutState,
} from './graph-layout';

interface GraphFixture {
  nodes: { id: string }[];
  edges: { source: string; target: string }[];
}

/** リング + 数本のコードを持つ連結グラフ（10 ノード）。 */
function connectedGraph(): GraphFixture {
  const count = 10;
  const nodes = Array.from({ length: count }, (_, i) => ({ id: `n${i}` }));
  const edges: { source: string; target: string }[] = [];
  for (let i = 0; i < count; i++) {
    edges.push({ source: `n${i}`, target: `n${(i + 1) % count}` });
  }
  edges.push({ source: 'n0', target: 'n5' });
  edges.push({ source: 'n2', target: 'n7' });
  return { nodes, edges };
}

function meanEdgeLength(state: LayoutState): number {
  if (state.edges.length === 0) return 0;
  let total = 0;
  for (const edge of state.edges) {
    const a = state.nodes[edge.source];
    const b = state.nodes[edge.target];
    total += Math.hypot(a.x - b.x, a.y - b.y);
  }
  return total / state.edges.length;
}

function coordinates(state: LayoutState): { x: number; y: number }[] {
  return state.nodes.map((node) => ({ x: node.x, y: node.y }));
}

/** レイアウトの外接矩形のサイズ。端に張り付くと canvas いっぱいに近づく。 */
function boundingBox(state: LayoutState): { width: number; height: number } {
  const xs = state.nodes.map((node) => node.x);
  const ys = state.nodes.map((node) => node.y);
  return {
    width: Math.max(...xs) - Math.min(...xs),
    height: Math.max(...ys) - Math.min(...ys),
  };
}

/** 最小のノード間距離。重なり・潰れの検出に使う。 */
function minPairwiseDistance(state: LayoutState): number {
  let min = Number.POSITIVE_INFINITY;
  for (let i = 0; i < state.nodes.length; i++) {
    for (let j = i + 1; j < state.nodes.length; j++) {
      const a = state.nodes[i];
      const b = state.nodes[j];
      min = Math.min(min, Math.hypot(a.x - b.x, a.y - b.y));
    }
  }
  return min;
}

/** 全ノードがキャンバス（+ 微小な許容）内に収まっていることを検証する。 */
function expectAllInFrame(
  state: LayoutState,
  width: number,
  height: number,
): void {
  for (const node of state.nodes) {
    expect(node.x).toBeGreaterThanOrEqual(0);
    expect(node.x).toBeLessThanOrEqual(width);
    expect(node.y).toBeGreaterThanOrEqual(0);
    expect(node.y).toBeLessThanOrEqual(height);
  }
}

const OPTIONS = { width: 800, height: 600 };

describe('createLayoutState', () => {
  it('drops edges whose endpoint ids are unknown', () => {
    const state = createLayoutState(
      [{ id: 'a' }, { id: 'b' }],
      [
        { source: 'a', target: 'b' },
        { source: 'a', target: 'missing' },
        { source: 'ghost', target: 'b' },
      ],
      OPTIONS,
    );

    expect(state.edges).toEqual([{ source: 0, target: 1 }]);
  });

  it('starts at ALPHA_START with zero velocity', () => {
    const state = createLayoutState([{ id: 'a' }], [], OPTIONS);
    expect(state.alpha).toBe(ALPHA_START);
    expect(state.nodes[0].vx).toBe(0);
    expect(state.nodes[0].vy).toBe(0);
  });

  it('produces identical positions for the same seed', () => {
    const graph = connectedGraph();
    const a = createLayoutState(graph.nodes, graph.edges, {
      ...OPTIONS,
      seed: 7,
    });
    const b = createLayoutState(graph.nodes, graph.edges, {
      ...OPTIONS,
      seed: 7,
    });
    expect(coordinates(a)).toEqual(coordinates(b));
  });
});

describe('stepLayout', () => {
  it('is deterministic for the same seed and step count', () => {
    const graph = connectedGraph();
    const a = createLayoutState(graph.nodes, graph.edges, {
      ...OPTIONS,
      seed: 42,
    });
    const b = createLayoutState(graph.nodes, graph.edges, {
      ...OPTIONS,
      seed: 42,
    });

    for (let i = 0; i < 50; i++) {
      stepLayout(a);
      stepLayout(b);
    }

    expect(coordinates(a)).toEqual(coordinates(b));
  });

  it('produces different layouts for different seeds', () => {
    const graph = connectedGraph();
    const a = createLayoutState(graph.nodes, graph.edges, {
      ...OPTIONS,
      seed: 1,
    });
    const b = createLayoutState(graph.nodes, graph.edges, {
      ...OPTIONS,
      seed: 2,
    });

    const same = coordinates(a).every(
      (p, i) => p.x === coordinates(b)[i].x && p.y === coordinates(b)[i].y,
    );
    expect(same).toBe(false);
  });

  it('keeps coordinates finite for an empty graph', () => {
    const state = createLayoutState([], [], OPTIONS);
    for (let i = 0; i < 100; i++) stepLayout(state);
    expect(state.nodes).toHaveLength(0);
  });

  it('keeps coordinates finite for a single node', () => {
    const state = createLayoutState([{ id: 'only' }], [], OPTIONS);
    for (let i = 0; i < 600; i++) stepLayout(state);
    expect(Number.isFinite(state.nodes[0].x)).toBe(true);
    expect(Number.isFinite(state.nodes[0].y)).toBe(true);
  });

  it('keeps coordinates finite for a disconnected graph', () => {
    const state = createLayoutState(
      [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
      [
        { source: 'a', target: 'b' },
        { source: 'c', target: 'd' },
      ],
      OPTIONS,
    );
    for (let i = 0; i < 600; i++) stepLayout(state);
    for (const node of state.nodes) {
      expect(Number.isFinite(node.x)).toBe(true);
      expect(Number.isFinite(node.y)).toBe(true);
    }
  });

  it('keeps coordinates finite for a connected graph', () => {
    const graph = connectedGraph();
    const state = createLayoutState(graph.nodes, graph.edges, {
      ...OPTIONS,
      seed: 42,
    });
    for (let i = 0; i < 600; i++) stepLayout(state);
    for (const node of state.nodes) {
      expect(Number.isFinite(node.x)).toBe(true);
      expect(Number.isFinite(node.y)).toBe(true);
    }
  });

  it('shrinks the mean edge length toward the ideal distance', () => {
    const graph = connectedGraph();
    const state = createLayoutState(graph.nodes, graph.edges, {
      ...OPTIONS,
      seed: 42,
    });
    const initial = meanEdgeLength(state);

    for (let i = 0; i < 300; i++) stepLayout(state);

    // 中心引力を強めたことで、初期配置から明確に縮んで平衡へ収束する
    // （実測: 236.8 → 137.7、理想エッジ長 k = 131.5）。
    expect(meanEdgeLength(state)).toBeLessThan(initial);
    expect(meanEdgeLength(state)).toBeLessThan(initial * 0.7);
  });
});

describe('frame containment', () => {
  // クランプは画面外への飛散を防ぐ安全網。以前は中心引力が弱く、これが唯一の
  // 抑制手段だった（回帰の実測: クランプなしだと孤立 10 ノードが中心から約
  // 1188px まで飛び、全ノードがキャンバス外）。現在は中心引力が主たる抑制で、
  // クランプは最終防衛線として残す。

  it('keeps isolated nodes (no edges) inside the canvas', () => {
    const nodes = Array.from({ length: 10 }, (_, i) => ({ id: `n${i}` }));
    const state = createLayoutState(nodes, [], { ...OPTIONS, seed: 42 });

    for (let i = 0; i < 400; i++) stepLayout(state);

    expectAllInFrame(state, OPTIONS.width, OPTIONS.height);
  });

  it('keeps a sparse graph (few edges, many nodes) inside the canvas', () => {
    const nodes = Array.from({ length: 12 }, (_, i) => ({ id: `n${i}` }));
    const state = createLayoutState(
      nodes,
      [
        { source: 'n0', target: 'n1' },
        { source: 'n2', target: 'n3' },
      ],
      { ...OPTIONS, seed: 42 },
    );

    for (let i = 0; i < 400; i++) stepLayout(state);

    expectAllInFrame(state, OPTIONS.width, OPTIONS.height);
  });

  it('keeps a connected graph inside the canvas', () => {
    const graph = connectedGraph();
    const state = createLayoutState(graph.nodes, graph.edges, {
      ...OPTIONS,
      seed: 42,
    });

    for (let i = 0; i < 400; i++) stepLayout(state);

    expectAllInFrame(state, OPTIONS.width, OPTIONS.height);
  });

  it('handles a canvas smaller than twice the frame margin', () => {
    const state = createLayoutState(
      [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
      [],
      { width: 10, height: 8, seed: 42 },
    );

    for (let i = 0; i < 400; i++) stepLayout(state);

    for (const node of state.nodes) {
      expect(Number.isFinite(node.x)).toBe(true);
      expect(Number.isFinite(node.y)).toBe(true);
    }
    expectAllInFrame(state, 10, 8);
  });
});

describe('interior layout (centering)', () => {
  // 中心引力（GRAVITY）が弱いと、外向きの全ペア反発に負けてノードがフレーム端
  // （クランプ境界）に張り付く。GRAVITY を強めた現在は端に張り付かず中央付近に
  // 収まることを固定する。しきい値は実測（isolated / sparse で bbox ≤ 74%、
  // connected で bbox ≥ 43%、minPair ≥ 92）に十分な余裕をもたせている。

  /** ノード半径は 6px なので、20px 以上あれば視覚的に重ならない。 */
  const MIN_PAIR_DISTANCE = 20;

  function buildGraph(fixture: GraphFixture, seed: number): LayoutState {
    const state = createLayoutState(fixture.nodes, fixture.edges, {
      ...OPTIONS,
      seed,
    });
    for (let i = 0; i < 400; i++) stepLayout(state);
    return state;
  }

  function expectInterior(state: LayoutState): void {
    const box = boundingBox(state);
    // 端に張り付くと外接矩形が canvas いっぱい（≒ 768x568）になる。
    expect(box.width).toBeLessThan(OPTIONS.width * 0.85);
    expect(box.height).toBeLessThan(OPTIONS.height * 0.85);
    // 逆に中心引力が効きすぎて潰れていないこと。
    expect(box.width).toBeGreaterThan(OPTIONS.width * 0.25);
    expect(box.height).toBeGreaterThan(OPTIONS.height * 0.25);
    expect(minPairwiseDistance(state)).toBeGreaterThan(MIN_PAIR_DISTANCE);
  }

  it('keeps isolated nodes (no edges) away from the frame edges', () => {
    const fixture: GraphFixture = {
      nodes: Array.from({ length: 10 }, (_, i) => ({ id: `n${i}` })),
      edges: [],
    };
    expectInterior(buildGraph(fixture, 42));
  });

  it('keeps a sparse graph away from the frame edges', () => {
    const fixture: GraphFixture = {
      nodes: Array.from({ length: 12 }, (_, i) => ({ id: `n${i}` })),
      edges: [
        { source: 'n0', target: 'n1' },
        { source: 'n2', target: 'n3' },
      ],
    };
    expectInterior(buildGraph(fixture, 42));
  });

  it('keeps a connected graph interior instead of stretching edge-to-edge', () => {
    expectInterior(buildGraph(connectedGraph(), 42));
  });

  it('centers the layout near the middle of the canvas', () => {
    const fixtures: GraphFixture[] = [
      {
        nodes: Array.from({ length: 10 }, (_, i) => ({ id: `n${i}` })),
        edges: [],
      },
      connectedGraph(),
    ];

    for (const fixture of fixtures) {
      const state = buildGraph(fixture, 42);
      const cx =
        state.nodes.reduce((sum, node) => sum + node.x, 0) / state.nodes.length;
      const cy =
        state.nodes.reduce((sum, node) => sum + node.y, 0) / state.nodes.length;
      // 中心引力は canvas 中心へ向かう線形バネなので、重心はほぼ中心に一致する。
      expect(Math.abs(cx - OPTIONS.width / 2)).toBeLessThan(
        OPTIONS.width * 0.1,
      );
      expect(Math.abs(cy - OPTIONS.height / 2)).toBeLessThan(
        OPTIONS.height * 0.1,
      );
    }
  });
});

describe('smooth settling (damping)', () => {
  // 力をそのまま位置へ足す減衰なしの更新では、平衡近傍で移動方向が 1 ステップごとに
  // 反転し続ける（リミットサイクル = 見た目の振動 / 「挙動不審」）。速度に摩擦を
  // かける（VELOCITY_DECAY）ことで系は滑らかに収束する。
  //
  // 滑らかさ = |p[i]-p[i-2]| / (|p[i]-p[i-1]| + |p[i-1]-p[i-2]|)。
  // 同方向へ進む（滑らか）なら ≈ 1、振動なら ≈ 0 になる。実測: 減衰なしでは
  // 孤立 / 連結いずれも ≈ 0.1、減衰ありでは孤立 ≈ 0.87 / 連結 ≈ 0.49。

  /** レイアウトを収束まで進め、軌跡の滑らかさ（中央値）を返す。 */
  function smoothness(state: LayoutState): number {
    const tracks: { x: number; y: number }[][] = state.nodes.map(() => []);
    while (!isSettled(state)) {
      stepLayout(state);
      state.nodes.forEach((node, i) => {
        tracks[i].push({ x: node.x, y: node.y });
      });
    }

    const ratios: number[] = [];
    for (const track of tracks) {
      for (let i = 2; i < track.length; i++) {
        const d1 = Math.hypot(
          track[i].x - track[i - 1].x,
          track[i].y - track[i - 1].y,
        );
        const d0 = Math.hypot(
          track[i - 1].x - track[i - 2].x,
          track[i - 1].y - track[i - 2].y,
        );
        const net = Math.hypot(
          track[i].x - track[i - 2].x,
          track[i].y - track[i - 2].y,
        );
        if (d1 + d0 > 1) ratios.push(net / (d1 + d0));
      }
    }
    ratios.sort((a, b) => a - b);
    return ratios[Math.floor(ratios.length / 2)];
  }

  it('settles smoothly without residual vibration (isolated nodes)', () => {
    const nodes = Array.from({ length: 10 }, (_, i) => ({ id: `n${i}` }));
    const state = createLayoutState(nodes, [], { ...OPTIONS, seed: 42 });
    expect(smoothness(state)).toBeGreaterThan(0.6);
  });

  it('settles smoothly without residual vibration (connected graph)', () => {
    const graph = connectedGraph();
    const state = createLayoutState(graph.nodes, graph.edges, {
      ...OPTIONS,
      seed: 42,
    });
    expect(smoothness(state)).toBeGreaterThan(0.35);
  });

  /** アニメーション中の 1 フレーム最大移動量（= 初速の指標）。 */
  function maxStepPerFrame(state: LayoutState): number {
    let maxStep = 0;
    while (!isSettled(state)) {
      const before = coordinates(state);
      stepLayout(state);
      const after = coordinates(state);
      for (let i = 0; i < before.length; i++) {
        maxStep = Math.max(
          maxStep,
          Math.hypot(after[i].x - before[i].x, after[i].y - before[i].y),
        );
      }
    }
    return maxStep;
  }

  /**
   * 「揺れ」の指標。各ノードが最終位置から 5px 以内に入ったあと、再び離れた
   * 最大距離（px）。大きいほど平衡点を行き過ぎて揺れ戻っている。
   */
  function overshoot(state: LayoutState): number {
    const tracks: { x: number; y: number }[][] = state.nodes.map(() => []);
    while (!isSettled(state)) {
      stepLayout(state);
      state.nodes.forEach((node, i) => {
        tracks[i].push({ x: node.x, y: node.y });
      });
    }

    let total = 0;
    for (const track of tracks) {
      const final = track[track.length - 1];
      const entered = track.findIndex(
        (point) => Math.hypot(point.x - final.x, point.y - final.y) <= 5,
      );
      if (entered < 0) continue;
      let max = 0;
      for (let i = entered; i < track.length; i++) {
        max = Math.max(
          max,
          Math.hypot(track[i].x - final.x, track[i].y - final.y),
        );
      }
      total += max;
    }
    return total / tracks.length;
  }

  it('starts gently so nodes glide instead of jumping', () => {
    // 初速は alpha * TEMPERATURE_FACTOR * min(w, h) = 0.8 * 0.03 * 600 ≒ 14px。
    // ノード径 12px と同程度に抑え、数フレームで飛んで「カクッ」と見えるのを防ぐ。
    const fixtures: GraphFixture[] = [
      {
        nodes: Array.from({ length: 10 }, (_, i) => ({ id: `n${i}` })),
        edges: [],
      },
      connectedGraph(),
    ];
    for (const fixture of fixtures) {
      const state = createLayoutState(fixture.nodes, fixture.edges, {
        ...OPTIONS,
        seed: 42,
      });
      expect(maxStepPerFrame(state)).toBeLessThan(16);
    }
  });

  it('keeps swaying modest so nodes do not overshoot their rest position', () => {
    // TEMPERATURE_FACTOR が大きいと平衡点を大きく行き過ぎて揺れ戻る
    // （「揺れすぎ」）。以前の 0.1 では孤立 / 連結いずれも 20px 前後の
    // 行き過ぎが出ていた。複数 seed の平均で評価する。
    const fixtures: GraphFixture[] = [
      {
        nodes: Array.from({ length: 10 }, (_, i) => ({ id: `n${i}` })),
        edges: [],
      },
      connectedGraph(),
    ];
    const seeds = [1, 7, 42, 3, 11];
    for (const fixture of fixtures) {
      let total = 0;
      for (const seed of seeds) {
        const state = createLayoutState(fixture.nodes, fixture.edges, {
          ...OPTIONS,
          seed,
        });
        total += overshoot(state);
      }
      expect(total / seeds.length).toBeLessThan(12);
    }
  });
});

describe('alpha lifecycle', () => {
  it('decays monotonically and settles after enough steps', () => {
    const graph = connectedGraph();
    const state = createLayoutState(graph.nodes, graph.edges, {
      ...OPTIONS,
      seed: 42,
    });

    let previous = state.alpha;
    for (let i = 0; i < 300; i++) {
      stepLayout(state);
      expect(state.alpha).toBeLessThanOrEqual(previous);
      previous = state.alpha;
    }

    expect(isSettled(state)).toBe(true);
  });

  it('reheatLayout raises alpha above ALPHA_MIN', () => {
    const graph = connectedGraph();
    const state = createLayoutState(graph.nodes, graph.edges, {
      ...OPTIONS,
      seed: 42,
    });
    for (let i = 0; i < 300; i++) stepLayout(state);
    expect(isSettled(state)).toBe(true);

    reheatLayout(state);
    expect(state.alpha).toBe(ALPHA_START);
    expect(state.alpha).toBeGreaterThan(ALPHA_MIN);

    reheatLayout(state, 0.3);
    expect(state.alpha).toBe(0.3);
  });
});

describe('viewport transforms', () => {
  const viewport = { scale: 1.5, offsetX: 40, offsetY: -25 };

  it('round-trips world -> screen -> world', () => {
    const world = { x: 123.5, y: -42.25 };
    const roundTripped = screenToWorld(
      worldToScreen(world, viewport),
      viewport,
    );
    expect(roundTripped.x).toBeCloseTo(world.x, 10);
    expect(roundTripped.y).toBeCloseTo(world.y, 10);
  });

  it('maps with screen = world * scale + offset', () => {
    expect(worldToScreen({ x: 2, y: 4 }, viewport)).toEqual({ x: 43, y: -19 });
  });
});

describe('hitTestNode', () => {
  it('returns the nearest node within the radius', () => {
    const state = createLayoutState(
      [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
      [],
      OPTIONS,
    );
    state.nodes[0].x = 0;
    state.nodes[0].y = 0;
    state.nodes[1].x = 100;
    state.nodes[1].y = 0;
    state.nodes[2].x = 10;
    state.nodes[2].y = 0;

    const viewport = { scale: 1, offsetX: 0, offsetY: 0 };
    const hit = hitTestNode(state, viewport, { x: 12, y: 2 }, 20);
    expect(hit?.id).toBe('c');
  });

  it('accounts for the viewport transform', () => {
    const state = createLayoutState([{ id: 'a' }], [], OPTIONS);
    state.nodes[0].x = 10;
    state.nodes[0].y = 10;
    const viewport = { scale: 2, offsetX: 5, offsetY: 5 };

    // world (10,10) -> screen (25,25)
    expect(hitTestNode(state, viewport, { x: 25, y: 25 }, 1)?.id).toBe('a');
  });

  it('returns null when nothing is within the radius', () => {
    const state = createLayoutState([{ id: 'a' }], [], OPTIONS);
    state.nodes[0].x = 0;
    state.nodes[0].y = 0;
    const viewport = { scale: 1, offsetX: 0, offsetY: 0 };
    expect(hitTestNode(state, viewport, { x: 500, y: 500 }, 10)).toBeNull();
  });
});

describe('layout parameters (linkDistance / gravity)', () => {
  // 力学パラメータはモジュール定数ではなく LayoutState から読む（ユーザー設定で
  // 差し替えられる）。既定値は共有モジュールの DEFAULT_GRAPH_SETTINGS（0.6 / 2）で、
  // 従来のモジュール定数 K_FACTOR / GRAVITY と同一なので既定の挙動は変わらない。

  /** パラメータの影響を測るためのステップ数（既存の回帰テストと同じ 300）。 */
  const SETTLE_STEPS = 300;

  /** ノード群の canvas 中心からの平均距離。 */
  function meanCenterDistance(state: LayoutState): number {
    const cx = state.width / 2;
    const cy = state.height / 2;
    const total = state.nodes.reduce(
      (sum, node) => sum + Math.hypot(node.x - cx, node.y - cy),
      0,
    );
    return total / state.nodes.length;
  }

  /** パラメータを指定して一定回数だけシミュレーションを進める。 */
  function settle(
    fixture: GraphFixture,
    options: { linkDistance?: number; gravity?: number },
  ): LayoutState {
    const state = createLayoutState(fixture.nodes, fixture.edges, {
      ...OPTIONS,
      seed: 42,
      ...options,
    });
    for (let i = 0; i < SETTLE_STEPS; i++) stepLayout(state);
    return state;
  }

  /** 孤立ノードだけのグラフ（中心引力の効きを素直に観測できる）。 */
  function isolatedGraph(): GraphFixture {
    return {
      nodes: Array.from({ length: 10 }, (_, i) => ({ id: `n${i}` })),
      edges: [],
    };
  }

  it('stores the given linkDistance and gravity on the state', () => {
    const state = createLayoutState([{ id: 'a' }], [], {
      ...OPTIONS,
      linkDistance: 1.25,
      gravity: 3.5,
    });

    expect(state.linkDistance).toBe(1.25);
    expect(state.gravity).toBe(3.5);
  });

  it('falls back to the shared defaults when the parameters are omitted', () => {
    const state = createLayoutState([{ id: 'a' }], [], OPTIONS);

    expect(state.linkDistance).toBe(DEFAULT_GRAPH_SETTINGS.linkDistance);
    expect(state.gravity).toBe(DEFAULT_GRAPH_SETTINGS.gravity);
  });

  it('lays out identically with omitted and explicit default parameters', () => {
    const graph = connectedGraph();
    const implicit = createLayoutState(graph.nodes, graph.edges, {
      ...OPTIONS,
      seed: 42,
    });
    const explicit = createLayoutState(graph.nodes, graph.edges, {
      ...OPTIONS,
      seed: 42,
      linkDistance: DEFAULT_GRAPH_SETTINGS.linkDistance,
      gravity: DEFAULT_GRAPH_SETTINGS.gravity,
    });

    for (let i = 0; i < SETTLE_STEPS; i++) {
      stepLayout(implicit);
      stepLayout(explicit);
    }

    expect(coordinates(implicit)).toEqual(coordinates(explicit));
  });

  it('stretches the edges when linkDistance is larger', () => {
    const graph = connectedGraph();
    const tight = settle(graph, { linkDistance: 0.3 });
    const loose = settle(graph, { linkDistance: 1.5 });

    // 実測: linkDistance 0.3 → 平均辺長 68.8px、1.5 → 396.8px（≒ 5.8 倍）。
    expect(meanEdgeLength(loose)).toBeGreaterThan(meanEdgeLength(tight) * 1.3);
  });

  it('pulls nodes toward the canvas centre when gravity is larger', () => {
    const fixtures: GraphFixture[] = [connectedGraph(), isolatedGraph()];

    for (const fixture of fixtures) {
      const weak = settle(fixture, { gravity: 0.5 });
      const strong = settle(fixture, { gravity: 8 });

      // 実測: 中心からの平均距離は連結で 185.6px → 89.4px、孤立で 366.3px → 94.0px。
      expect(meanCenterDistance(strong)).toBeLessThan(
        meanCenterDistance(weak) * 0.7,
      );
    }
  });
});
