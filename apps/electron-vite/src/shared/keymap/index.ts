export {
  type Combo,
  type KeyEventLike,
  parseCombo,
  formatCombo,
  normalizeCombo,
  matchesCombo,
  resolveKeymap,
  comboFromEvent,
} from './keymap.ts';

export {
  KEYMAP_ACTIONS,
  KEYMAP_ACTION_IDS,
  DEFAULT_KEYMAPS,
  type KeymapAction,
  type KeymapScope,
} from './keymap-catalog.ts';
