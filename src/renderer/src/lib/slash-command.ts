import {
  type CompletionContext,
  type CompletionResult,
} from '@codemirror/autocomplete';

import { filterSlashCommands } from './markdown-commands-registry';

const SLASH_QUERY = /\/[A-Za-z0-9_\s-]*$/;

export const slashCommandCompletionSource = (
  context: CompletionContext,
): CompletionResult | null => {
  const word = context.matchBefore(SLASH_QUERY);
  if (!word) return null;

  const query = word.text.slice(1);
  const matched = filterSlashCommands(query);

  if (matched.length === 0) return null;

  return {
    from: word.from,
    options: matched.map((option) => ({
      label: option.name,
      detail: option.description,
      apply: () => {
        const view = context.view;
        if (!view) return;
        const { state } = view;
        const from = word.from;
        const to = state.selection.main.head;
        view.dispatch({
          changes: { from, to, insert: '' },
        });
        option.command(view);
      },
      type: 'text',
    })),
    filter: false,
  };
};
