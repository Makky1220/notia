/**
 * Shared keymap action catalog.
 *
 * Consumed by the main process (settings sanitization) and the renderer
 * (settings UI, dispatchers) via `#shared/keymap`. Contains no runtime
 * imports so it stays bundle-agnostic.
 */

export type KeymapScope = 'app' | 'editor';

export interface KeymapAction {
  /** Stable identifier persisted as the key of `settings.json` overrides. */
  id: string;
  /** Human-readable label shown in the Keybindings settings UI. */
  label: string;
  /** Whether the action is dispatched app-wide or by the editor. */
  scope: KeymapScope;
  /** Default combo string in canonical form (see `#shared/keymap`). */
  defaultCombo: string;
}

export const KEYMAP_ACTIONS: KeymapAction[] = [
  // scope: 'app'
  {
    id: 'app.command-palette',
    label: 'Command palette',
    scope: 'app',
    defaultCombo: 'mod+p',
  },
  {
    id: 'app.search-notes',
    label: 'Search notes',
    scope: 'app',
    defaultCombo: 'mod+f',
  },
  {
    id: 'app.new-note',
    label: 'New blank note',
    scope: 'app',
    defaultCombo: '',
  },
  {
    id: 'app.new-note-from-template',
    label: 'New note from template',
    scope: 'app',
    defaultCombo: 'mod+n',
  },
  {
    id: 'app.save-note',
    label: 'Save note',
    scope: 'app',
    defaultCombo: 'mod+s',
  },
  {
    id: 'app.toggle-sidebar',
    label: 'Toggle sidebar',
    scope: 'app',
    defaultCombo: 'mod+\\',
  },
  {
    id: 'app.open-settings',
    label: 'Open settings',
    scope: 'app',
    defaultCombo: 'mod+,',
  },
  {
    id: 'app.view-editor',
    label: 'Editor view',
    scope: 'app',
    defaultCombo: 'mod+1',
  },
  {
    id: 'app.view-split',
    label: 'Split view',
    scope: 'app',
    defaultCombo: 'mod+2',
  },
  {
    id: 'app.view-preview',
    label: 'Preview view',
    scope: 'app',
    defaultCombo: 'mod+3',
  },
  // scope: 'editor'
  { id: 'editor.bold', label: 'Bold', scope: 'editor', defaultCombo: 'mod+b' },
  {
    id: 'editor.italic',
    label: 'Italic',
    scope: 'editor',
    defaultCombo: 'mod+i',
  },
  {
    id: 'editor.strikethrough',
    label: 'Strikethrough',
    scope: 'editor',
    defaultCombo: 'mod+shift+x',
  },
  {
    id: 'editor.bullet-list',
    label: 'Bullet list',
    scope: 'editor',
    defaultCombo: 'mod+shift+8',
  },
  {
    id: 'editor.ordered-list',
    label: 'Ordered list',
    scope: 'editor',
    defaultCombo: 'mod+shift+7',
  },
  {
    id: 'editor.code-block',
    label: 'Code block',
    scope: 'editor',
    defaultCombo: 'mod+shift+k',
  },
  {
    id: 'editor.blockquote',
    label: 'Blockquote',
    scope: 'editor',
    defaultCombo: 'mod+shift+q',
  },
  {
    id: 'editor.insert-link',
    label: 'Insert link',
    scope: 'editor',
    defaultCombo: 'mod+k',
  },
  {
    id: 'editor.insert-image',
    label: 'Insert image',
    scope: 'editor',
    defaultCombo: 'mod+shift+i',
  },
];

/** Default combo per action id (`KEYMAP_ACTIONS` order). */
export const DEFAULT_KEYMAPS: Record<string, string> = Object.fromEntries(
  KEYMAP_ACTIONS.map((action) => [action.id, action.defaultCombo] as const),
);

/** Known action ids for override validation. */
export const KEYMAP_ACTION_IDS: ReadonlySet<string> = new Set(
  KEYMAP_ACTIONS.map((action) => action.id),
);
