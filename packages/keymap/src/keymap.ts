/**
 * Combo-string utilities for the shared keymap.
 *
 * Pure functions with no DOM/Node/package dependencies so they run in the
 * main process, preload, and renderer alike.
 *
 * Combo strings are canonicalized as `mod+ctrl+alt+shift+key` (fixed modifier
 * order, then the key). `mod` resolves to Cmd on macOS and Ctrl elsewhere.
 */

import { DEFAULT_KEYMAPS, KEYMAP_ACTIONS } from './keymap-catalog.ts';

export interface Combo {
  mod: boolean;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  key: string;
}

export interface KeyEventLike {
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  /**
   * Optional `KeyboardEvent.code`. When provided, matching becomes
   * layout-independent: e.g. `Digit7` resolves to `7` even though the event
   * key of a shifted digit is `&` on US layouts.
   */
  code?: string;
}

type ModifierName = 'mod' | 'ctrl' | 'alt' | 'shift';

/** Case-insensitive modifier aliases (map avoids prototype-key lookups). */
const MODIFIER_ALIASES = new Map<string, ModifierName>([
  ['mod', 'mod'],
  ['cmd', 'mod'],
  ['meta', 'mod'],
  ['ctrl', 'ctrl'],
  ['control', 'ctrl'],
  ['alt', 'alt'],
  ['option', 'alt'],
  ['shift', 'shift'],
]);

/** Allowed named keys (lowercase canonical spelling; no aliases like `esc`). */
const NAMED_KEYS: ReadonlySet<string> = new Set([
  'enter',
  'tab',
  'escape',
  'backspace',
  'delete',
  'space',
  'arrowup',
  'arrowdown',
  'arrowleft',
  'arrowright',
  'home',
  'end',
  'pageup',
  'pagedown',
  'insert',
  ...Array.from({ length: 12 }, (_, index) => `f${index + 1}`),
]);

/** `KeyboardEvent.code` → combo key for punctuation codes. */
const CODE_PUNCTUATION = new Map<string, string>([
  ['Backslash', '\\'],
  ['Comma', ','],
  ['Period', '.'],
  ['Slash', '/'],
  ['Semicolon', ';'],
  ['Quote', "'"],
  ['BracketLeft', '['],
  ['BracketRight', ']'],
  ['Backquote', '`'],
  ['Minus', '-'],
  ['Equal', '='],
]);

function isPunctuationKey(key: string): boolean {
  // ASCII punctuation ranges: !- / :-@ [-` {-~.
  // `+` is excluded because it is the combo token delimiter, and whitespace
  // is excluded because the space bar is spelled with the named `space` key.
  if (key === '+' || /\s/.test(key)) return false;
  const code = key.charCodeAt(0);
  return (
    (code >= 0x21 && code <= 0x2f) ||
    (code >= 0x3a && code <= 0x40) ||
    (code >= 0x5b && code <= 0x60) ||
    (code >= 0x7b && code <= 0x7e)
  );
}

function isValidKey(key: string): boolean {
  if (key.length === 1) {
    return /[a-z0-9]/i.test(key) || isPunctuationKey(key);
  }
  return NAMED_KEYS.has(key.toLowerCase());
}

/**
 * Parse a combo string into its structure.
 *
 * Splits on `+`: the last token is the key, preceding tokens are modifiers.
 * Modifier aliases are case-insensitive: `mod|cmd|meta` → mod,
 * `ctrl|control` → ctrl, `alt|option` → alt, `shift` → shift. An unknown
 * modifier, empty input, or invalid key returns null. Modifier-less combos
 * such as `f5` or `enter` are valid by design.
 */
export function parseCombo(input: string | null | undefined): Combo | null {
  if (typeof input !== 'string') return null;

  const tokens = input.split('+').map((token) => token.trim());
  const key = tokens[tokens.length - 1];
  if (!key || !isValidKey(key)) return null;

  const combo: Combo = {
    mod: false,
    ctrl: false,
    alt: false,
    shift: false,
    key,
  };

  for (const modifierToken of tokens.slice(0, -1)) {
    const modifier = MODIFIER_ALIASES.get(modifierToken.toLowerCase());
    if (!modifier) return null;
    combo[modifier] = true;
  }

  return combo;
}

/**
 * Canonicalize a combo string: modifiers in fixed order (mod, ctrl, alt,
 * shift) joined with `+`, then the lowercased key. Named keys keep the
 * canonical spelling from the allowed list (`ESCAPE` → `escape`; `esc` is
 * not a valid alias). Punctuation is preserved as-is. Returns null for
 * unparseable input.
 */
export function normalizeCombo(
  input: string | null | undefined,
): string | null {
  const combo = parseCombo(input);
  if (!combo) return null;

  const tokens: string[] = [];
  if (combo.mod) tokens.push('mod');
  if (combo.ctrl) tokens.push('ctrl');
  if (combo.alt) tokens.push('alt');
  if (combo.shift) tokens.push('shift');
  tokens.push(combo.key.toLowerCase());
  return tokens.join('+');
}

function displayKey(key: string): string {
  return /^[a-z]$/i.test(key) ? key.toUpperCase() : key;
}

/**
 * Render a combo for humans. Defaults to macOS glyphs (`⌘⌃⌥⇧` concatenated
 * in modifier order, then the key — e.g. `⌘⇧F`); pass `{ mac: false }` for
 * `Cmd`/`Ctrl`/`Alt`/`Shift` joined with `+` (e.g. `Ctrl+Shift+F`). Letters
 * are uppercased for display; other keys stay as written. Invalid input is
 * returned unchanged.
 */
export function formatCombo(combo: string, opts?: { mac?: boolean }): string {
  const parsed = parseCombo(combo);
  if (!parsed) return combo;

  const mac = opts?.mac ?? true;
  const key = displayKey(parsed.key);

  if (mac) {
    let result = '';
    if (parsed.mod) result += '⌘';
    if (parsed.ctrl) result += '⌃';
    if (parsed.alt) result += '⌥';
    if (parsed.shift) result += '⇧';
    return result + key;
  }

  const parts: string[] = [];
  if (parsed.mod) parts.push('Cmd');
  if (parsed.ctrl) parts.push('Ctrl');
  if (parsed.alt) parts.push('Alt');
  if (parsed.shift) parts.push('Shift');
  parts.push(key);
  return parts.join('+');
}

function physicalKeyCandidates(code: string): string[] {
  if (/^Key[A-Z]$/.test(code)) return [code.slice(3).toLowerCase()];
  if (/^Digit[0-9]$/.test(code)) return [code.slice(5)];
  if (/^Numpad[0-9]$/.test(code)) return [code.slice(6)];

  const candidates: string[] = [];
  const punctuation = CODE_PUNCTUATION.get(code);
  if (punctuation) candidates.push(punctuation);
  // Named codes (`Escape`, `ArrowUp`, `Space`, `F5`, ...) lowercase cleanly
  // into the combo vocabulary.
  candidates.push(code.toLowerCase());
  return candidates;
}

function eventKeyCandidates(e: KeyEventLike): string[] {
  const candidates: string[] = [];

  if (typeof e.key === 'string') {
    // Real KeyboardEvents spell named keys `Enter`, `ArrowUp`, ... and use a
    // literal `" "` for the space bar — canonicalize to the combo vocabulary.
    const key = e.key === ' ' || e.key === 'Spacebar' ? 'space' : e.key;
    candidates.push(key.toLowerCase());
  }

  if (typeof e.code === 'string') {
    candidates.push(...physicalKeyCandidates(e.code));
  }

  return candidates;
}

/**
 * Match a keyboard event against a combo string; unparsable combos never
 * match.
 *
 * `mod` resolves to `metaKey` on macOS and `ctrlKey` elsewhere; ctrl, alt,
 * and shift must match the event exactly (extra modifiers do not match).
 * Letter keys compare case-insensitively; named/punctuation keys compare
 * against the canonical combo vocabulary (`enter`, `arrowup`, `space`, ...).
 * When `e.code` is provided, matching also considers the physical key, which
 * makes shifted digits (event key `&` for combo `mod+shift+7`) work.
 */
export function matchesCombo(
  e: KeyEventLike,
  combo: string,
  platform: 'mac' | 'other',
): boolean {
  const parsed = parseCombo(combo);
  if (!parsed || !e) return false;

  const isMac = platform === 'mac';
  const needMeta = parsed.mod && isMac;
  const needCtrl = parsed.ctrl || (parsed.mod && !isMac);

  if ((e.metaKey === true) !== needMeta) return false;
  if ((e.ctrlKey === true) !== needCtrl) return false;
  if ((e.altKey === true) !== parsed.alt) return false;
  if ((e.shiftKey === true) !== parsed.shift) return false;

  const target = parsed.key.toLowerCase();
  return eventKeyCandidates(e).some((candidate) => candidate === target);
}

/**
 * Build the effective keymap (id → combo) by overlaying valid overrides on
 * `DEFAULT_KEYMAPS`. Unknown action ids and unparseable overrides fall back
 * to the default. Inputs are never mutated.
 */
export function resolveKeymap(
  overrides: Record<string, string>,
): Record<string, string> {
  const source: Record<string, string> =
    typeof overrides === 'object' && overrides !== null ? overrides : {};

  const resolved: Record<string, string> = {};
  for (const action of KEYMAP_ACTIONS) {
    const override = source[action.id];
    resolved[action.id] =
      typeof override === 'string' && normalizeCombo(override) !== null
        ? override
        : DEFAULT_KEYMAPS[action.id];
  }
  return resolved;
}

/** `event.key` values that only represent a modifier; recording ignores them. */
const PURE_MODIFIER_KEYS: ReadonlySet<string> = new Set([
  'shift',
  'control',
  'alt',
  'meta',
  'os',
  'capslock',
  'altgraph',
  'fn',
  'fnlock',
  'printscreen',
  'scrolllock',
  'numlock',
]);

/**
 * Derive the single canonical key token to bind from a keydown event.
 * Prefers the layout-independent physical `e.code` (via the shared
 * `physicalKeyCandidates` mapping), falling back to `e.key`
 * (`' '`/`'Spacebar'` → `space`, letters lowercased, otherwise the literal
 * single character). Returns null when no valid combo key can be derived.
 */
function preferredEventKey(e: KeyEventLike): string | null {
  if (typeof e.code === 'string') {
    for (const candidate of physicalKeyCandidates(e.code)) {
      if (isValidKey(candidate)) return candidate;
    }
  }
  if (typeof e.key === 'string') {
    const key = e.key === ' ' || e.key === 'Spacebar' ? 'space' : e.key;
    const candidate = key.toLowerCase();
    if (isValidKey(candidate)) return candidate;
  }
  return null;
}

/**
 * Convert a keydown event into a canonical combo string (see
 * `normalizeCombo`), or `null` when no bindable combo should be produced:
 * the event is a pure modifier press (recording waits for the real key),
 * Meta is pressed on `other` (unsupported for binding), or no valid key
 * token can be derived.
 *
 * Modifier mapping: on `mac` `metaKey → mod`, `ctrlKey → ctrl`,
 * `altKey → alt`, `shiftKey → shift`. On `other` `ctrlKey → mod`,
 * `altKey → alt`, `shiftKey → shift`.
 */
export function comboFromEvent(
  e: KeyEventLike,
  platform: 'mac' | 'other',
): string | null {
  if (!e) return null;
  if (
    typeof e.key === 'string' &&
    PURE_MODIFIER_KEYS.has(e.key.toLowerCase())
  ) {
    return null;
  }

  const isMac = platform === 'mac';
  if (!isMac && e.metaKey === true) return null;

  const tokens: string[] = [];
  if (isMac ? e.metaKey === true : e.ctrlKey === true) tokens.push('mod');
  if (isMac && e.ctrlKey === true) tokens.push('ctrl');
  if (e.altKey === true) tokens.push('alt');
  if (e.shiftKey === true) tokens.push('shift');

  const key = preferredEventKey(e);
  if (!key) return null;
  tokens.push(key);

  return normalizeCombo(tokens.join('+'));
}
