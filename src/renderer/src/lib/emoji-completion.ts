import type {
  CompletionContext,
  CompletionResult,
} from '@codemirror/autocomplete';
import { gemoji } from 'gemoji';

export interface EmojiCompletionOption {
  name: string;
  emoji: string;
}

export const buildEmojiOptions = (): EmojiCompletionOption[] =>
  gemoji.flatMap((entry) =>
    entry.names.map((name) => ({ name, emoji: entry.emoji })),
  );

const EMOJI_OPTIONS: EmojiCompletionOption[] = buildEmojiOptions();

const SHORTCODE_QUERY = /:[A-Za-z0-9_+-]*$/;
const SHORTCODE_TAIL = /^:?[A-Za-z0-9_+-]*$/;

export const filterEmojiOptions = (query: string): EmojiCompletionOption[] => {
  const normalized = query.toLowerCase();
  if (!normalized) return EMOJI_OPTIONS;
  return EMOJI_OPTIONS.filter((option) =>
    option.name.toLowerCase().includes(normalized),
  ).sort((a, b) => {
    const aName = a.name.toLowerCase();
    const bName = b.name.toLowerCase();
    const prefixDiff =
      Number(bName.startsWith(normalized)) -
      Number(aName.startsWith(normalized));
    if (prefixDiff !== 0) return prefixDiff;
    if (a.name.length !== b.name.length) return a.name.length - b.name.length;
    return aName.localeCompare(bName);
  });
};

export const emojiCompletionSource = (
  context: CompletionContext,
): CompletionResult | null => {
  const word = context.matchBefore(SHORTCODE_QUERY);
  if (!word) return null;

  const matched = filterEmojiOptions(word.text.slice(1));
  if (matched.length === 0) return null;

  return {
    from: word.from,
    options: matched.map((option) => ({
      label: `${option.emoji} :${option.name}:`,
      apply: `:${option.name}:`,
      type: 'text',
    })),
    validFor: SHORTCODE_TAIL,
    filter: false,
  };
};
