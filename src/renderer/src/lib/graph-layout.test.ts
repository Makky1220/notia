import { describe, expect, it } from 'vitest';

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

    expect(meanEdgeLength(state)).toBeLessThan(initial);
  });
});

describe('frame containment', () => {
  // 全ペア反発は非連結 / 疎なグラフで中心引力に勝つため、位置をフレーム内に
  // クランプしないとノードが画面外へ飛ぶ（回帰の実測: 孤立 10 ノードで
  // 中心から約 1188px、全ノードがキャンバス外）。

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
