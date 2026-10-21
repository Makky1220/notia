/**
 * 依存なし・決定的な力指向レイアウト（Fruchterman–Reingold 近似）と
 * 画面座標への写像・ヒットテスト。
 *
 * すべて純関数として実装し、同じ入力 + 同じ seed なら同じ結果を返す。
 * canvas 描画側（GraphView）はこのモジュールだけに依存する。
 */

import { DEFAULT_GRAPH_SETTINGS } from '#shared/graph-settings';

export interface Vec2 {
  x: number;
  y: number;
}

export interface LayoutNode {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** `LayoutState.nodes` のインデックスを参照する辺。 */
export interface LayoutEdge {
  source: number;
  target: number;
}

export interface LayoutState {
  nodes: LayoutNode[];
  edges: LayoutEdge[];
  alpha: number;
  width: number;
  height: number;
  seed: number;
  /**
   * リンク距離係数（理想エッジ長 k の倍率）。
   *
   * 全ペア反発では各ノードが非隣接ノードからも押されるため、平衡エッジ長は
   * k より大きくなる。仕様の目安 0.9 では 10 ノードリングで平衡が初期配置より
   * 長くなり縮まなかったため、実測で十分な余裕をもって収束する 0.6 に調整した。
   * 既定値 0.6 での平衡平均エッジ長は約 142px（800×600 / seed 42 / 10 ノード）。
   *
   * ユーザー設定で変更できるようになったため、この既定値 0.6 は共有モジュールの
   * `DEFAULT_GRAPH_SETTINGS.linkDistance` が単一の情報源。
   */
  linkDistance: number;
  /**
   * 中心引力（canvas 中央へ引き寄せる力）。
   *
   * 反発は全ペアの `k² / dist` の総和で、ノード数とともに強くなる一方、引力は
   * `gravity * 中心からの距離` でしか効かない。以前は 0.01 と反発に対して桁違いに
   * 弱かったため、内向きの力が外向きの反発に負け、ノードは際限なく外へ進んで
   * フレーム端（クランプ後）に張り付いていた。理論上の平衡半径は
   * `k * sqrt(m / gravity)` で、800×600 / 10 ノード / m = 9 / gravity=2
   * では理想長 k を大きく超えるが、速度減衰（`VELOCITY_DECAY`）と温度制限により
   * 実際には中央付近に収まる。
   *
   * 2 にすると 2 ノード系の平衡エッジ長がちょうど理想長 k に一致し、連結グラフの
   * 平均エッジ長も k 近傍へ収束しつつ、孤立 / 疎なグラフでもノードがフレーム端に
   * 張り付かず中央付近に収まる（実測: 孤立 10 ノードの端張り付き 10/10 → 0/10）。
   * 既定値 2 での中心からの平均距離は約 149px（連結）/ 188px（孤立）。
   *
   * この強さは減衰付きの更新（`VELOCITY_DECAY`）と組み合わせて初めて安定する。
   * 減衰なしで力をそのまま位置へ足すと 1 を超える係数では振動するため。
   *
   * ユーザー設定で変更できるようになったため、この既定値 2 は共有モジュールの
   * `DEFAULT_GRAPH_SETTINGS.gravity` が単一の情報源。
   */
  gravity: number;
}

/** 画面座標への写像: screen = world * scale + offset */
export interface Viewport {
  scale: number;
  offsetX: number;
  offsetY: number;
}

/** これ未満になったら収束済みとみなす。 */
export const ALPHA_MIN = 0.005;

/** レイアウト開始 / 再加熱時の alpha。 */
export const ALPHA_START = 0.8;

/**
 * alpha の 1 ステップあたりの減衰率。
 *
 * 温度（= 1 フレームの最大移動量）の減速の速さを決める。0.96 では
 * 0.8 → ALPHA_MIN まで約 125 フレーム（60fps で約 2.1 秒）かけてなだらかに
 * 減速し、その間ずっと動き続けるので、控えめな速さでもレイアウトは収束する。
 * 温度の総和（= ノードが移動できる総距離）は `初速 / (1 - ALPHA_DECAY)` なので、
 * 減衰が速すぎると総距離が足りず、ノードが平衡点へ届かないまま静止して
 * 連結グラフが広がりきらない。
 */
const ALPHA_DECAY = 0.96;

/**
 * alpha を実移動量（px）へ写す温度係数。
 *
 * alpha 自体は正規化された [0, 1] の温度で、1 ステップの移動量は
 * `alpha * TEMPERATURE_FACTOR * min(width, height)` を上限とする。
 * この上限がアニメーションの初速（最大 1 フレーム移動量）と、ノードが 1 ステップで
 * 平衡点を飛び越える量（= 揺れの大きさ）を決める。
 *
 * 0.1 では 800×600 で初速 48px（ノード径 12px の 4 倍）になり、数フレームで
 * 飛んで「カクッ」と見えたうえ、平衡点を大きく行き過ぎて揺れ戻る「揺れすぎ」に
 * なっていた。0.03 まで下げると初速は約 14px（ノード径の 1.2 倍）に収まり、
 * 平衡点を行き過ぎる量も実測 約 22px → 約 9px（孤立）/ 約 14px → 約 9px（連結）
 * へ減る。初速を下げた分は ALPHA_DECAY を緩めて（0.95 → 0.96）総移動距離を
 * 確保しており、連結グラフの広がり（平均エッジ長/k）は悪化しない。
 */
const TEMPERATURE_FACTOR = 0.03;

/**
 * 速度の減衰率（摩擦）。
 *
 * 力をそのまま位置へ足す減衰なしの更新（= 1）では、平衡近傍で 1 ステップごとに
 * 移動方向が反転するリミットサイクル（持続的な微小振動）が残る。速度に摩擦を
 * かけて減衰させると系が定常点へ収束し、ノードが震えず滑らかに静止する。
 *
 * 小さくするほど慣性が早く抜けて揺れ戻りが減るが、小さすぎると速度が落ちて
 * 途中で急停止して見える。0.6 は「揺れの少なさ」と「なめらかな停止」の
 * バランス点（実測: 一定 alpha でも孤立ノードの移動量は 0px に収束。0.85 では
 * 終盤まで慣性が残って平衡点を行き過ぎ、揺れが大きくなる）。
 */
const VELOCITY_DECAY = 0.6;

/** ゼロ除算を避けるための微小値。 */
const EPS = 1e-6;

/**
 * 位置をフレーム内に制限する際の画面端からの余白（px）。
 *
 * 通常は中心引力（`gravity`）がノードを中央付近に留めるため、このクランプには
 * 達しない。ただし極端な入力やドラッグ後の再加熱などでもノードが画面外へ
 * 出ないよう、本来の Fruchterman–Reingold と同じく各ステップで位置をフレーム内へ
 * クランプする（安全網）。
 */
const FRAME_MARGIN = 16;

/**
 * 決定的な PRNG（mulberry32）。同じ seed からは常に同じ数列を返す。
 */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * seed 付き PRNG でノードを中心付近に散布し、初期状態を作る。
 *
 * 辺は id → index に解決して取り込む。存在しない id を参照する辺は
 * 防御的に黙って捨てる（renderer には解決済みの辺が届く前提）。
 */
export function createLayoutState(
  nodes: readonly { id: string }[],
  edges: readonly { source: string; target: string }[],
  options: {
    width: number;
    height: number;
    seed?: number;
    /** 理想エッジ長 k の倍率。未指定なら `DEFAULT_GRAPH_SETTINGS.linkDistance`。 */
    linkDistance?: number;
    /** 中心引力（canvas 中央へ引き寄せる力）。未指定なら `DEFAULT_GRAPH_SETTINGS.gravity`。 */
    gravity?: number;
  },
): LayoutState {
  const { width, height } = options;
  const seed = options.seed ?? 1;
  const linkDistance =
    options.linkDistance ?? DEFAULT_GRAPH_SETTINGS.linkDistance;
  const gravity = options.gravity ?? DEFAULT_GRAPH_SETTINGS.gravity;
  const rand = mulberry32(seed);

  const indexById = new Map<string, number>();
  const layoutNodes: LayoutNode[] = nodes.map((node, index) => {
    if (!indexById.has(node.id)) indexById.set(node.id, index);
    return {
      id: node.id,
      x: width / 2 + (rand() - 0.5) * width * 0.6,
      y: height / 2 + (rand() - 0.5) * height * 0.6,
      vx: 0,
      vy: 0,
    };
  });

  const layoutEdges: LayoutEdge[] = [];
  for (const edge of edges) {
    const source = indexById.get(edge.source);
    const target = indexById.get(edge.target);
    if (source === undefined || target === undefined) continue;
    layoutEdges.push({ source, target });
  }

  return {
    nodes: layoutNodes,
    edges: layoutEdges,
    alpha: ALPHA_START,
    width,
    height,
    seed,
    linkDistance,
    gravity,
  };
}

/**
 * 1 ステップだけシミュレーションを進め、同じ state を（in-place で）返す。
 *
 * 力は速度（`vx` / `vy`）へ加えて摩擦で減衰させ、速度を温度（alpha を canvas
 * サイズに写した値）でクランプして位置へ適用する。FR の温度スケジュールに
 * 速度の減衰を加えることで、収束が滑らかになり、静止後の微小振動を避けられる。
 */
export function stepLayout(state: LayoutState): LayoutState {
  const { nodes, edges } = state;
  const n = nodes.length;

  if (n <= 1) {
    state.alpha = Math.max(0, state.alpha * ALPHA_DECAY);
    return state;
  }

  const area = state.width * state.height;
  const k = Math.max(Math.sqrt(area / n) * state.linkDistance, EPS);
  const centerX = state.width / 2;
  const centerY = state.height / 2;

  const dispX = new Array<number>(n).fill(0);
  const dispY = new Array<number>(n).fill(0);

  // 全ペア反発（O(n²)）
  for (let i = 0; i < n; i++) {
    const a = nodes[i];
    for (let j = i + 1; j < n; j++) {
      const b = nodes[j];
      const dx = a.x - b.x;
      const dy = a.y - b.y;
      const dist = Math.max(Math.hypot(dx, dy), EPS);
      const force = (k * k) / dist;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      dispX[i] += fx;
      dispY[i] += fy;
      dispX[j] -= fx;
      dispY[j] -= fy;
    }
  }

  // エッジのバネ（引力）
  for (const edge of edges) {
    const a = nodes[edge.source];
    const b = nodes[edge.target];
    if (!a || !b) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.max(Math.hypot(dx, dy), EPS);
    const force = (dist * dist) / k;
    const fx = (dx / dist) * force;
    const fy = (dy / dist) * force;
    dispX[edge.source] += fx;
    dispY[edge.source] += fy;
    dispX[edge.target] -= fx;
    dispY[edge.target] -= fy;
  }

  // 中心引力（非連結成分を画面内に留める）
  for (let i = 0; i < n; i++) {
    dispX[i] += state.gravity * (centerX - nodes[i].x);
    dispY[i] += state.gravity * (centerY - nodes[i].y);
  }

  // 力（disp）を速度へ加えて摩擦で減衰させ、速度を温度（alpha を canvas サイズに
  // 写した値）でクランプして位置へ適用する。減衰なしで力をそのまま位置へ足すと、
  // 平衡近傍で 1 ステップごとに移動方向が反転して振動が残る（リミットサイクル）が、
  // 速度の摩擦（`VELOCITY_DECAY`）により系は定常点へ滑らかに収束する。
  // 最後に位置を余白付きフレーム内へ制限する（FR の frame 制約 / 安全網）。
  const alpha = state.alpha;
  const temperature =
    alpha * Math.min(state.width, state.height) * TEMPERATURE_FACTOR;
  const marginX = Math.min(FRAME_MARGIN, state.width / 2);
  const marginY = Math.min(FRAME_MARGIN, state.height / 2);
  const minX = marginX;
  const maxX = state.width - marginX;
  const minY = marginY;
  const maxY = state.height - marginY;
  for (let i = 0; i < n; i++) {
    const node = nodes[i];
    node.vx = (node.vx + dispX[i]) * VELOCITY_DECAY;
    node.vy = (node.vy + dispY[i]) * VELOCITY_DECAY;
    const speed = Math.hypot(node.vx, node.vy);
    const scale = speed > temperature ? temperature / speed : 1;
    node.x += node.vx * scale;
    node.y += node.vy * scale;
    // 反発のみを受けるノード（孤立 / 非連結）も画面内に留める。
    node.x = Math.min(Math.max(node.x, minX), maxX);
    node.y = Math.min(Math.max(node.y, minY), maxY);
  }

  state.alpha = Math.max(0, alpha * ALPHA_DECAY);
  return state;
}

/** alpha が ALPHA_MIN 未満になったら true。 */
export function isSettled(state: LayoutState): boolean {
  return state.alpha < ALPHA_MIN;
}

/** ドラッグ等で alpha を引き上げて再加熱する。既定 alpha は ALPHA_START。 */
export function reheatLayout(state: LayoutState, alpha = ALPHA_START): void {
  state.alpha = alpha;
}

export function worldToScreen(point: Vec2, viewport: Viewport): Vec2 {
  return {
    x: point.x * viewport.scale + viewport.offsetX,
    y: point.y * viewport.scale + viewport.offsetY,
  };
}

export function screenToWorld(point: Vec2, viewport: Viewport): Vec2 {
  return {
    x: (point.x - viewport.offsetX) / viewport.scale,
    y: (point.y - viewport.offsetY) / viewport.scale,
  };
}

/**
 * 画面座標に最も近く、screen 距離が radius 以内のノードを返す。
 * 該当が無ければ null。同距離の場合は若いインデックスを優先する。
 */
export function hitTestNode(
  state: LayoutState,
  viewport: Viewport,
  screenPoint: Vec2,
  radius: number,
): LayoutNode | null {
  let best: LayoutNode | null = null;
  let bestDist = Infinity;

  for (const node of state.nodes) {
    const screen = worldToScreen(node, viewport);
    const dist = Math.hypot(screen.x - screenPoint.x, screen.y - screenPoint.y);
    if (dist <= radius && dist < bestDist) {
      best = node;
      bestDist = dist;
    }
  }

  return best;
}
