import { normalizeCombo } from '#shared/keymap';
import { KEYMAP_ACTION_IDS } from '#shared/keymap';
import {
  DEFAULT_GRAPH_SETTINGS,
  clampGraphSettings,
  type GraphSettings,
} from '#shared/graph-settings';
import { type Locale, DEFAULT_LOCALE, isSupportedLocale } from '#shared/locale';

export type { GraphSettings };

export interface FontSettings {
  ui: string;
  editor: string;
  size: number;
}

export interface TrashSettings {
  /** ゴミ箱 retention（日）。`deleted_at` からこの日数を超えたら自動 purge。 */
  retentionDays: number;
}

export interface VaultSettings {
  /** 選択済み vault フォルダのパス。未選択なら `null`。 */
  path: string | null;
}

export interface AppearanceSettings {
  /**
   * ウィンドウ材質（macOS は vibrancy / Windows は acrylic）を有効化する。
   * Linux など非対応プラットフォームでは no-op。
   */
  transparentBackground: boolean;
}

export interface EditorSettings {
  /**
   * 編集中その場でマークダウンを整形表示するライブプレビューを有効化する。
   * 既定は `false`（オプトイン）。
   */
  livePreview: boolean;
  /** Vim キーバインドモードを有効化する。既定は `false`。 */
  vimMode: boolean;
}

export interface AppSettings {
  /** UI 言語。'ja' または 'en'。 */
  locale: Locale;
  themeId: string;
  disabledPlugins: string[];
  fontSettings: FontSettings;
  /** Keymap overrides: action id → canonical combo (defaults are not stored). */
  keymap: Record<string, string>;
  trash: TrashSettings;
  vault: VaultSettings;
  appearance: AppearanceSettings;
  editor: EditorSettings;
  graph: GraphSettings;
}

export const MIN_FONT_SIZE = 6;
export const MAX_FONT_SIZE = 120;
export const DEFAULT_TRASH_RETENTION_DAYS = 30;

export const DEFAULT_SETTINGS: AppSettings = {
  locale: DEFAULT_LOCALE,
  themeId: 'default-dark',
  disabledPlugins: [],
  fontSettings: {
    ui: 'system-ui',
    editor: 'SF Mono',
    size: 14,
  },
  keymap: {},
  trash: {
    retentionDays: DEFAULT_TRASH_RETENTION_DAYS,
  },
  vault: {
    path: null,
  },
  appearance: {
    transparentBackground: false,
  },
  editor: {
    livePreview: false,
    vimMode: false,
  },
  graph: { ...DEFAULT_GRAPH_SETTINGS },
};

function sanitizeFontName(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.trim() ? value.trim() : fallback;
}

function sanitizeSize(value: unknown): number {
  const size = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(size)) return DEFAULT_SETTINGS.fontSettings.size;
  return Math.min(MAX_FONT_SIZE, Math.max(MIN_FONT_SIZE, Math.round(size)));
}

function mergeFontSettings(value: unknown): FontSettings {
  const raw =
    typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : {};
  return {
    ui: sanitizeFontName(raw.ui, DEFAULT_SETTINGS.fontSettings.ui),
    editor: sanitizeFontName(raw.editor, DEFAULT_SETTINGS.fontSettings.editor),
    size: sanitizeSize(raw.size),
  };
}

function mergeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function mergeKeymap(value: unknown): Record<string, string> {
  if (typeof value !== 'object' || value === null) return {};
  const result: Record<string, string> = {};
  for (const [actionId, raw] of Object.entries(
    value as Record<string, unknown>,
  )) {
    if (!KEYMAP_ACTION_IDS.has(actionId)) continue;
    if (typeof raw !== 'string') continue;
    const canonical = normalizeCombo(raw);
    if (canonical === null) continue;
    result[actionId] = canonical;
  }
  return result;
}

function sanitizeRetentionDays(value: unknown): number {
  const days = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(days) || days <= 0) {
    return DEFAULT_TRASH_RETENTION_DAYS;
  }
  return Math.round(days);
}

function mergeTrashSettings(value: unknown): TrashSettings {
  const raw =
    typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : {};
  return { retentionDays: sanitizeRetentionDays(raw.retentionDays) };
}

function mergeVaultSettings(value: unknown): VaultSettings {
  const raw =
    typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : {};
  const path = raw.path;
  return {
    path: typeof path === 'string' && path.trim() ? path.trim() : null,
  };
}

function mergeAppearanceSettings(value: unknown): AppearanceSettings {
  const raw =
    typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : {};
  return { transparentBackground: raw.transparentBackground === true };
}

function mergeEditorSettings(value: unknown): EditorSettings {
  const raw =
    typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : {};
  return {
    livePreview: raw.livePreview === true,
    vimMode: raw.vimMode === true,
  };
}

export function mergeSettings(value: unknown): AppSettings {
  const raw =
    typeof value === 'object' && value !== null
      ? (value as Record<string, unknown>)
      : {};
  return {
    locale: isSupportedLocale(raw.locale)
      ? raw.locale
      : DEFAULT_SETTINGS.locale,
    themeId:
      typeof raw.themeId === 'string' ? raw.themeId : DEFAULT_SETTINGS.themeId,
    disabledPlugins: mergeStringArray(raw.disabledPlugins),
    fontSettings: mergeFontSettings(raw.fontSettings),
    keymap: mergeKeymap(raw.keymap),
    trash: mergeTrashSettings(raw.trash),
    vault: mergeVaultSettings(raw.vault),
    appearance: mergeAppearanceSettings(raw.appearance),
    editor: mergeEditorSettings(raw.editor),
    graph: clampGraphSettings(raw.graph),
  };
}
