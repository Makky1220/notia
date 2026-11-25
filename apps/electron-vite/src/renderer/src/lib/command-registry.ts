import { KEYMAP_ACTIONS } from '#shared/keymap';

export interface CommandDefinition {
  id: string;
  label: string;
  description?: string;
  keybinding?: string;
}

/** コマンドパレットに表示するコマンド一覧の表示順。 */
export const COMMAND_DISPLAY_ORDER = [
  'app.new-note',
  'app.save-note',
  'app.search-notes',
  'app.toggle-sidebar',
  'app.open-settings',
  'app.view-editor',
  'app.view-split',
  'app.view-preview',
] as const;

const commandDescriptions: Record<string, string> = {
  // `app.new-note` opens the template selector, same as the keymap action
  // `app.new-note`. "Blank note" is the first option in that selector, so it
  // still covers creating an empty note.
  'app.new-note': 'Open template selector to create a new note',
  'app.save-note': 'Save the currently open note',
  'app.search-notes': 'Search notes in the vault',
  'app.toggle-sidebar': 'Show or hide the sidebar',
  'app.open-settings': 'Open the settings modal',
  'app.view-editor': 'Switch to editor view',
  'app.view-split': 'Switch to split view',
  'app.view-preview': 'Switch to preview view',
};

/** keymap カタログと実効ショートカットからコマンドレジストリを構築する。
 *  表示順は `COMMAND_DISPLAY_ORDER` に従う。カタログに存在しない id は
 *  スキップする（`byId.get(id)!` のガードをテストで担保するため）。 */
export function buildCommandRegistry(
  effectiveKeymap: Record<string, string>,
): CommandDefinition[] {
  const byId = new Map(
    KEYMAP_ACTIONS.map((action) => [action.id, action] as const),
  );
  return COMMAND_DISPLAY_ORDER.map<CommandDefinition | null>((id) => {
    const action = byId.get(id);
    if (!action) return null;
    return {
      id: action.id,
      label: action.label,
      description: commandDescriptions[id],
      keybinding: effectiveKeymap[id] || undefined,
    };
  }).filter((def): def is CommandDefinition => def !== null);
}
