/**
 * グラフビューの力学パラメータ（リンク距離・中心引力）の単一情報源。
 *
 * main（保存時のサニタイズ）と renderer（レイアウトの既定値・スライダーの
 * min/max/step）が同じ定義を参照し、値・範囲・刻み・既定値を二重管理しない。
 */

/** グラフレイアウトの設定値。 */
export interface GraphSettings {
  /** リンク距離係数（理想エッジ長 k の倍率）。既定 0.6。 */
  linkDistance: number;
  /** 中心引力の強さ（canvas 中央へ引き寄せる力）。既定 2。 */
  gravity: number;
}

/** リンク距離係数の下限。 */
export const MIN_LINK_DISTANCE = 0.1;
/** リンク距離係数の上限。 */
export const MAX_LINK_DISTANCE = 2;
/** リンク距離係数の刻み。 */
export const LINK_DISTANCE_STEP = 0.05;

/** 中心引力の下限。 */
export const MIN_GRAVITY = 0;
/** 中心引力の上限。 */
export const MAX_GRAVITY = 10;
/** 中心引力の刻み。 */
export const GRAVITY_STEP = 0.1;

/** 既存の挙動をそのまま維持する既定値。 */
export const DEFAULT_GRAPH_SETTINGS: GraphSettings = {
  linkDistance: 0.6,
  gravity: 2,
};

/**
 * 数値を範囲へ丸め、刻みへそろえる。
 *
 * `Number(null)` は 0 になるため、null / undefined は「未指定」として
 * 既定値へフォールバックさせる。boolean / 空文字列も非数値として扱い
 * 既定値へフォールバックする（`Number(true)` = 1, `Number('')` = 0 の
 * 暗黙の型変換を防ぐ）。丸め後は `toFixed` で小数点以下 4 桁へ
 * 丸め、`0.6000000000000001` のような浮動小数点ノイズを防ぐ。
 */
function clampNumber(
  value: unknown,
  min: number,
  max: number,
  step: number,
  fallback: number,
): number {
  if (value === null || value === undefined) return fallback;
  if (typeof value === 'boolean' || value === '') return fallback;
  const parsed = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  const clamped = Math.min(max, Math.max(min, parsed));
  const snapped = Math.round(clamped / step) * step;
  return Number(snapped.toFixed(4));
}

/**
 * 壊れた設定値（範囲外・非数値・欠落）を安全な `GraphSettings` へ変換する。
 *
 * オブジェクト以外（null / undefined / 数値など）は空オブジェクトとして扱い、
 * 各フィールドは既定値へフォールバックする。
 */
export function clampGraphSettings(value: unknown): GraphSettings {
  const raw =
    typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : {};
  return {
    linkDistance: clampNumber(
      raw.linkDistance,
      MIN_LINK_DISTANCE,
      MAX_LINK_DISTANCE,
      LINK_DISTANCE_STEP,
      DEFAULT_GRAPH_SETTINGS.linkDistance,
    ),
    gravity: clampNumber(
      raw.gravity,
      MIN_GRAVITY,
      MAX_GRAVITY,
      GRAVITY_STEP,
      DEFAULT_GRAPH_SETTINGS.gravity,
    ),
  };
}
