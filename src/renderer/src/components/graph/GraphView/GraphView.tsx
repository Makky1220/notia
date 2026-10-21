import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GraphData } from '#preload/index.d';
import {
  DEFAULT_GRAPH_SETTINGS,
  type GraphSettings,
} from '#shared/graph-settings';

import { displayNoteTitle } from '../../../lib/note-title';
import {
  createLayoutState,
  isSettled,
  reheatLayout,
  screenToWorld,
  stepLayout,
  worldToScreen,
  type LayoutEdge,
  type LayoutState,
  type Viewport,
} from '../../../lib/graph-layout';

export interface GraphViewProps {
  data: GraphData;
  onOpenNote: (id: string) => void;
  /** 初期レイアウト seed（テストで固定するため）。既定 1。 */
  seed?: number;
  /** レイアウトの力学パラメータ。未指定なら既定値を使う。 */
  settings?: GraphSettings;
}

/** ズーム倍率の下限 / 上限。 */
const MIN_SCALE = 0.1;
const MAX_SCALE = 8;

/** 画面座標系でのノード半径（px）。 */
const NODE_RADIUS = 6;

/** クリックとドラッグを区別する移動量のしきい値（px）。 */
const DRAG_THRESHOLD = 4;

/** キャンバスに文字が無い環境でも使えるフォールバック色。 */
const FALLBACK = {
  borderStrong: '#48484a',
  border: '#3a3a3c',
  accent: '#0a84ff',
  textSecondary: '#a1a1a6',
  textPrimary: '#f5f5f7',
  base: '#252528',
} as const;

interface GraphColors {
  edge: string;
  edgeActive: string;
  edgeDim: string;
  nodeFill: string;
  nodeFillActive: string;
  nodeFillDim: string;
  nodeStroke: string;
  label: string;
  labelActive: string;
}

/** `--app-*` が未定義でも破綻しないよう、初回描画に使う既定色。 */
const FALLBACK_COLORS: GraphColors = {
  edge: FALLBACK.borderStrong,
  edgeActive: FALLBACK.accent,
  edgeDim: FALLBACK.border,
  nodeFill: FALLBACK.textSecondary,
  nodeFillActive: FALLBACK.accent,
  nodeFillDim: FALLBACK.borderStrong,
  nodeStroke: FALLBACK.base,
  label: FALLBACK.textSecondary,
  labelActive: FALLBACK.textPrimary,
};

/** `--app-*` トークンを要素から解決する（未定義ならフォールバック）。 */
function resolveColors(element: HTMLElement): GraphColors {
  const style = getComputedStyle(element);
  const read = (name: string, fallback: string): string =>
    style.getPropertyValue(name).trim() || fallback;
  return {
    edge: read('--app-border-strong', FALLBACK.borderStrong),
    edgeActive: read('--app-accent', FALLBACK.accent),
    edgeDim: read('--app-border', FALLBACK.border),
    nodeFill: read('--app-text-secondary', FALLBACK.textSecondary),
    nodeFillActive: read('--app-accent', FALLBACK.accent),
    nodeFillDim: read('--app-border-strong', FALLBACK.borderStrong),
    nodeStroke: read('--app-base', FALLBACK.base),
    label: read('--app-text-secondary', FALLBACK.textSecondary),
    labelActive: read('--app-text-primary', FALLBACK.textPrimary),
  };
}

/**
 * `[[ウィキリンク]]` から構築されたノートグラフを canvas に描画するビュー。
 *
 * - 力指向レイアウトは `graph-layout` の純関数に委譲し、収束すると RAF を止める。
 * - ホイールでズーム / 背景ドラッグでパン / ノードドラッグで移動 / ホバーで隣接ハイライト。
 * - ノードごとに透明な `<button>` をオーバーレイし、クリック・ホバーを DOM で検証可能にする
 *   （canvas のピクセルは検査できないため、テストの seam として機能する）。
 */
export const GraphView = ({
  data,
  onOpenNote,
  seed = 1,
  settings = DEFAULT_GRAPH_SETTINGS,
}: GraphViewProps) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>());
  const stateRef = useRef<LayoutState | null>(null);
  const viewportRef = useRef<Viewport>({ scale: 1, offsetX: 0, offsetY: 0 });
  const sizeRef = useRef({ width: 0, height: 0 });
  const colorsRef = useRef<GraphColors>(FALLBACK_COLORS);
  const titlesRef = useRef(new Map<string, string>());
  const hoveredIdRef = useRef<string | null>(null);
  const neighborRef = useRef(new Set<string>());
  const rafRef = useRef<number | null>(null);
  const dirtyRef = useRef(false);
  const panRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startOffsetX: number;
    startOffsetY: number;
  } | null>(null);
  const dragRef = useRef<{
    nodeId: string;
    pointerId: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  const [hoveredId, setHoveredId] = useState<string | null>(null);

  /**
   * 力学パラメータは primitive に分解して使う。
   *
   * settings オブジェクトの同一性ではなく値的变化を effect の依存にすることで、
   * 同じ値を渡す親の再描画ではレイアウトを作り直さない。
   */
  const { linkDistance, gravity } = settings;

  /** ホバー中ノードの隣接集合（両方向）。描画と data 属性の両方で使う。 */
  const neighbors = useMemo(() => {
    const set = new Set<string>();
    if (hoveredId !== null) {
      for (const edge of data.edges) {
        if (edge.source === hoveredId) set.add(edge.target);
        else if (edge.target === hoveredId) set.add(edge.source);
      }
    }
    return set;
  }, [hoveredId, data.edges]);

  /** ノードボタンの画面位置を現在の viewport に同期する。 */
  const syncButtons = useCallback(() => {
    const state = stateRef.current;
    if (!state) return;
    const viewport = viewportRef.current;
    for (const node of state.nodes) {
      const element = buttonRefs.current.get(node.id);
      if (!element) continue;
      const point = worldToScreen(node, viewport);
      element.style.transform = `translate(${point.x}px, ${point.y}px) translate(-50%, -50%)`;
    }
  }, []);

  /** canvas を現在の状態で描画する（CSS ピクセル座標、DPR 対応）。 */
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const state = stateRef.current;
    if (!canvas || !state) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { width, height } = sizeRef.current;
    const dpr = window.devicePixelRatio || 1;
    const targetWidth = Math.max(1, Math.round(width * dpr));
    const targetHeight = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== targetWidth) canvas.width = targetWidth;
    if (canvas.height !== targetHeight) canvas.height = targetHeight;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const viewport = viewportRef.current;
    const colors = colorsRef.current;
    const hovered = hoveredIdRef.current;
    const neighbors = neighborRef.current;
    const titles = titlesRef.current;

    // エッジ（ノードより先に描く）
    for (const edge of state.edges) {
      const source = state.nodes[edge.source];
      const target = state.nodes[edge.target];
      if (!source || !target) continue;
      const from = worldToScreen(source, viewport);
      const to = worldToScreen(target, viewport);
      let color = colors.edge;
      if (hovered !== null) {
        const active = source.id === hovered || target.id === hovered;
        color = active ? colors.edgeActive : colors.edgeDim;
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(from.x, from.y);
      ctx.lineTo(to.x, to.y);
      ctx.stroke();
    }

    // ノード本体とラベル
    ctx.font = '11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const node of state.nodes) {
      const point = worldToScreen(node, viewport);
      const highlighted =
        hovered !== null && (node.id === hovered || neighbors.has(node.id));
      const fill =
        hovered === null
          ? colors.nodeFill
          : highlighted
            ? colors.nodeFillActive
            : colors.nodeFillDim;
      const labelColor =
        node.id === hovered ? colors.labelActive : colors.label;

      ctx.beginPath();
      ctx.arc(point.x, point.y, NODE_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = colors.nodeStroke;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      const title = titles.get(node.id);
      if (title) {
        ctx.fillStyle = labelColor;
        ctx.fillText(title, point.x, point.y + NODE_RADIUS + 3);
      }
    }
  }, []);

  /** 1 フレーム分進めて描画し、収束 + 変更なしならループを止める。 */
  const frame = useCallback(
    function stepFrame() {
      rafRef.current = null;
      const state = stateRef.current;
      if (!state) return;
      dirtyRef.current = false;
      if (!isSettled(state)) stepLayout(state);
      syncButtons();
      draw();
      if (!isSettled(state) || dirtyRef.current) {
        rafRef.current = requestAnimationFrame(stepFrame);
      }
    },
    [draw, syncButtons],
  );

  /** ループを起こし、次のフレームで最低 1 回描画させる。 */
  const kick = useCallback(() => {
    dirtyRef.current = true;
    if (rafRef.current === null) {
      rafRef.current = requestAnimationFrame(frame);
    }
  }, [frame]);

  // データ / 力学パラメータ変更: ノード集合が同じなら位置を保って張り替える。
  useEffect(() => {
    const element = containerRef.current;
    const rect = element?.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect?.width ?? 800));
    const height = Math.max(1, Math.round(rect?.height ?? 600));
    sizeRef.current = { width, height };

    const titles = new Map<string, string>();
    for (const node of data.nodes)
      titles.set(node.id, displayNoteTitle(node.title));
    titlesRef.current = titles;

    if (data.nodes.length === 0) {
      stateRef.current = null;
      kick();
      return;
    }

    const current = stateRef.current;
    const sameNodes =
      current !== null &&
      current.nodes.length === data.nodes.length &&
      current.nodes.every((node, index) => node.id === data.nodes[index]?.id);

    if (!sameNodes || !current) {
      stateRef.current = createLayoutState(data.nodes, data.edges, {
        width,
        height,
        seed,
        linkDistance,
        gravity,
      });
    } else {
      const indexById = new Map<string, number>();
      current.nodes.forEach((node, index) => indexById.set(node.id, index));
      const edges: LayoutEdge[] = [];
      for (const edge of data.edges) {
        const source = indexById.get(edge.source);
        const target = indexById.get(edge.target);
        if (source === undefined || target === undefined) continue;
        edges.push({ source, target });
      }
      current.edges = edges;
      current.width = width;
      current.height = height;
      // 力学パラメータだけが変わった場合もノード位置は保ったまま再加熱し、
      // 新しいパラメータへアニメーションで収束させる。
      current.linkDistance = linkDistance;
      current.gravity = gravity;
      reheatLayout(current);
    }
    kick();
  }, [data, seed, linkDistance, gravity, kick]);

  // ホバー状態と隣接集合を ref に同期し、再描画する。
  useEffect(() => {
    hoveredIdRef.current = hoveredId;
    neighborRef.current = neighbors;
    kick();
  }, [hoveredId, neighbors, kick]);

  // サイズ追従（ResizeObserver）。幅・高さを更新して再描画する。
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      const rect = element.getBoundingClientRect();
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      sizeRef.current = { width, height };
      const state = stateRef.current;
      if (state) {
        state.width = width;
        state.height = height;
      }
      kick();
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [kick]);

  // テーマ変更（data-theme / data-transparent）で色を再解決して再描画する。
  useEffect(() => {
    const element = containerRef.current;
    if (element) colorsRef.current = resolveColors(element);
    const observer = new MutationObserver(() => {
      const container = containerRef.current;
      if (container) colorsRef.current = resolveColors(container);
      kick();
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-transparent'],
    });
    return () => observer.disconnect();
  }, [kick]);

  // ホイールズーム（カーソル中心）。passive: false で preventDefault する。
  useEffect(() => {
    const element = containerRef.current;
    if (!element) return;
    const handler = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const cursor = {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
      };
      const viewport = viewportRef.current;
      const factor = Math.exp(-event.deltaY * 0.0015);
      const scale = Math.min(
        MAX_SCALE,
        Math.max(MIN_SCALE, viewport.scale * factor),
      );
      const world = screenToWorld(cursor, viewport);
      viewportRef.current = {
        scale,
        offsetX: cursor.x - world.x * scale,
        offsetY: cursor.y - world.y * scale,
      };
      kick();
    };
    element.addEventListener('wheel', handler, { passive: false });
    return () => element.removeEventListener('wheel', handler);
  }, [kick]);

  // アンマウント時に RAF を止める。
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  const registerButton = useCallback((element: HTMLButtonElement | null) => {
    if (!element) return;
    const id = element.dataset.nodeId;
    if (!id) return;
    buttonRefs.current.set(id, element);
    return () => {
      buttonRefs.current.delete(id);
    };
  }, []);

  const handleContainerPointerDown = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    if (event.button !== 0) return;
    const viewport = viewportRef.current;
    panRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startOffsetX: viewport.offsetX,
      startOffsetY: viewport.offsetY,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // 合成イベントでは capture できないことがある（テスト環境）
    }
  };

  const handleContainerPointerMove = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    const pan = panRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    const viewport = viewportRef.current;
    viewportRef.current = {
      ...viewport,
      offsetX: pan.startOffsetX + (event.clientX - pan.startX),
      offsetY: pan.startOffsetY + (event.clientY - pan.startY),
    };
    kick();
  };

  const handleContainerPointerUp = (
    event: React.PointerEvent<HTMLDivElement>,
  ) => {
    const pan = panRef.current;
    if (!pan || pan.pointerId !== event.pointerId) return;
    panRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // ignore
    }
  };

  const handleNodePointerDown =
    (nodeId: string) => (event: React.PointerEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      if (event.button !== 0) return;
      dragRef.current = {
        nodeId,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        moved: false,
      };
      try {
        event.currentTarget.setPointerCapture(event.pointerId);
      } catch {
        // ignore
      }
    };

  const handleNodePointerMove =
    (nodeId: string) => (event: React.PointerEvent<HTMLButtonElement>) => {
      const drag = dragRef.current;
      if (!drag || drag.nodeId !== nodeId) return;
      event.stopPropagation();
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (Math.hypot(dx, dy) > DRAG_THRESHOLD) drag.moved = true;

      const container = containerRef.current;
      const state = stateRef.current;
      if (!container || !state) return;
      const rect = container.getBoundingClientRect();
      const world = screenToWorld(
        { x: event.clientX - rect.left, y: event.clientY - rect.top },
        viewportRef.current,
      );
      const node = state.nodes.find((candidate) => candidate.id === nodeId);
      if (!node) return;
      node.x = world.x;
      node.y = world.y;
      node.vx = 0;
      node.vy = 0;
      reheatLayout(state);
      kick();
    };

  /** ドラッグを終了する。キャンセル時はノートを開かない。 */
  const endNodeDrag = (
    nodeId: string,
    event: React.PointerEvent<HTMLButtonElement>,
    open: boolean,
  ) => {
    const drag = dragRef.current;
    if (!drag || drag.nodeId !== nodeId) return;
    event.stopPropagation();
    dragRef.current = null;
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // ignore
    }
    if (open && !drag.moved) onOpenNote(nodeId);
  };

  const handleNodePointerUp =
    (nodeId: string) => (event: React.PointerEvent<HTMLButtonElement>) =>
      endNodeDrag(nodeId, event, true);

  const handleNodePointerCancel =
    (nodeId: string) => (event: React.PointerEvent<HTMLButtonElement>) =>
      endNodeDrag(nodeId, event, false);

  const showEmpty = data.nodes.length === 0;
  const showHint = data.nodes.length > 0 && data.edges.length === 0;

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-app-bg"
      onPointerDown={handleContainerPointerDown}
      onPointerMove={handleContainerPointerMove}
      onPointerUp={handleContainerPointerUp}
      onPointerCancel={handleContainerPointerUp}
    >
      {!showEmpty && (
        <>
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
          <div className="pointer-events-none absolute inset-0">
            {data.nodes.map((node) => {
              const label = displayNoteTitle(node.title);
              const highlighted =
                hoveredId !== null &&
                (node.id === hoveredId || neighbors.has(node.id));
              const dimmed = hoveredId !== null && !highlighted;
              return (
                <button
                  key={node.id}
                  ref={registerButton}
                  type="button"
                  data-node-id={node.id}
                  aria-label={label}
                  title={label}
                  data-highlighted={
                    hoveredId === null ? undefined : String(highlighted)
                  }
                  data-dimmed={hoveredId === null ? undefined : String(dimmed)}
                  className="pointer-events-auto absolute top-0 left-0 h-5 w-5 cursor-grab rounded-full bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-app-accent"
                  onPointerDown={handleNodePointerDown(node.id)}
                  onPointerMove={handleNodePointerMove(node.id)}
                  onPointerUp={handleNodePointerUp(node.id)}
                  onPointerCancel={handleNodePointerCancel(node.id)}
                  onPointerEnter={() => setHoveredId(node.id)}
                  onPointerLeave={() =>
                    setHoveredId((current) =>
                      current === node.id ? null : current,
                    )
                  }
                />
              );
            })}
          </div>
        </>
      )}

      {showEmpty && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-app-text-secondary">
          ノートがありません
        </div>
      )}

      {showHint && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-sm text-app-text-secondary">
          本文に [[ノート名]] を書くとつながります
        </div>
      )}
    </div>
  );
};
