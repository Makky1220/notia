import {
  completeFromList,
  type Completion,
  type CompletionContext,
  type CompletionResult,
  type CompletionSource,
} from '@codemirror/autocomplete';
import {
  LanguageDescription,
  syntaxTree,
  type LanguageSupport,
} from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { EditorState } from '@codemirror/state';

import { resolveCodeLanguage } from './code-language';

type SyntaxNodeLike = ReturnType<ReturnType<typeof syntaxTree>['resolveInner']>;

export interface FencedCodePosition {
  /** Fence info string (language token + attributes), or null when omitted. */
  info: string | null;
}

/**
 * Find the fenced / indented code block that contains `pos`.
 * Returns null when the position is not inside a code block.
 */
export function fencedCodeAt(
  state: EditorState,
  pos: number,
): FencedCodePosition | null {
  let node: SyntaxNodeLike | null = syntaxTree(state).resolveInner(pos, -1);
  for (; node; node = node.parent) {
    if (node.name === 'FencedCode') {
      const info = node.node.getChild('CodeInfo');
      return { info: info ? state.sliceDoc(info.from, info.to) : null };
    }
    if (node.name === 'CodeBlock') return { info: null };
  }
  return null;
}

export function isInsideFencedCode(state: EditorState, pos: number): boolean {
  return fencedCodeAt(state, pos) !== null;
}

/** Return the fence info string (e.g. "python" / "ts title=...") or null. */
export function fencedCodeInfoAt(
  state: EditorState,
  pos: number,
): string | null {
  return fencedCodeAt(state, pos)?.info ?? null;
}

const listSourceCache = new WeakMap<readonly unknown[], CompletionSource>();

/**
 * CodeMirror allows the `autocomplete` language data to be either a source
 * function or an array of completion options (used by legacy stream modes).
 */
function asCompletionSource(entry: unknown): CompletionSource | null {
  if (typeof entry === 'function') return entry as CompletionSource;
  if (Array.isArray(entry)) {
    const list = entry as readonly (string | Completion)[];
    const cached = listSourceCache.get(list);
    if (cached) return cached;
    const source = completeFromList(list);
    listSourceCache.set(list, source);
    return source;
  }
  return null;
}

function collectLanguageSources(
  state: EditorState,
  pos: number,
): CompletionSource[] {
  const data = state.languageDataAt<unknown>('autocomplete', pos);
  const sources: CompletionSource[] = [];
  for (const entry of data) {
    const source = asCompletionSource(entry);
    if (source) sources.push(source);
  }
  return sources;
}

function isPromise(value: unknown): value is Promise<CompletionResult | null> {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as Promise<unknown>).then === 'function'
  );
}

function mergeResults(
  results: readonly (CompletionResult | null)[],
): CompletionResult | null {
  const present = results.filter(
    (result): result is CompletionResult =>
      result != null && result.options.length > 0,
  );
  if (present.length === 0) return null;
  if (present.length === 1) return present[0];

  const from = Math.min(...present.map((result) => result.from));
  const canFilter = present.every(
    (result) => result.from === from && result.filter !== false,
  );
  return {
    from,
    options: present.flatMap((result) => result.options),
    // Multiple sources usually share a `from`, in which case the picker can
    // still filter by the typed word. Disable filtering only when sources
    // disagree on the replacement range or explicitly opt out.
    ...(canFilter ? {} : { filter: false }),
  };
}

function runSources(
  context: CompletionContext,
  sources: readonly CompletionSource[],
): CompletionResult | null | Promise<CompletionResult | null> {
  if (sources.length === 0) return null;

  const immediate: (CompletionResult | null)[] = [];
  const pending: Promise<CompletionResult | null>[] = [];
  for (const source of sources) {
    const result = source(context);
    if (isPromise(result)) {
      pending.push(result);
    } else {
      immediate.push(result);
    }
  }

  if (pending.length === 0) return mergeResults(immediate);
  return Promise.all(pending).then((resolved) =>
    mergeResults([...immediate, ...resolved]),
  );
}

const descriptionCache = new Map<string, LanguageDescription | null>();
const sourceCache = new Map<string, Promise<CompletionSource[]>>();

function findLanguageDescription(
  languageId: string,
): LanguageDescription | null {
  if (languageId === 'text') return null;
  if (descriptionCache.has(languageId)) {
    return descriptionCache.get(languageId) ?? null;
  }
  const description = LanguageDescription.matchLanguageName(
    languages,
    languageId,
    false,
  );
  descriptionCache.set(languageId, description);
  return description;
}

function loadLanguageSources(
  description: LanguageDescription,
): Promise<CompletionSource[]> {
  const cached = sourceCache.get(description.name);
  if (cached) return cached;

  const pending = description
    .load()
    .then((support: LanguageSupport) => {
      // A probe state lets us read only the sources owned by this language
      // without registering its extensions in the real editor state.
      const probe = EditorState.create({ doc: '', extensions: [support] });
      return collectLanguageSources(probe, 0);
    })
    .catch(() => {
      sourceCache.delete(description.name);
      return [];
    });

  sourceCache.set(description.name, pending);
  return pending;
}

function sourcesForLanguageId(
  languageId: string,
): CompletionSource[] | Promise<CompletionSource[]> {
  const description = findLanguageDescription(languageId);
  if (!description) return [];
  return loadLanguageSources(description);
}

function fenceLanguageCompletionSource(
  context: CompletionContext,
  fence: FencedCodePosition,
): CompletionResult | null | Promise<CompletionResult | null> {
  const language = resolveCodeLanguage(fence.info);
  if (!language) return null;
  const sources = sourcesForLanguageId(language.id);
  if (Array.isArray(sources)) return runSources(context, sources);
  return sources.then((resolved) => runSources(context, resolved));
}

/**
 * Start loading completions for every fenced language in the document.
 * This makes the first completion invocation fast and also makes the
 * markdown parser pick up the nested language support without waiting for
 * the user to trigger autocomplete first.
 */
export function preloadFenceLanguageSupports(state: EditorState): void {
  const seen = new Set<string>();
  syntaxTree(state).iterate({
    enter(node) {
      if (node.name !== 'FencedCode') return;
      const info = node.node.getChild('CodeInfo');
      if (!info) return;

      const language = resolveCodeLanguage(state.sliceDoc(info.from, info.to));
      if (!language || seen.has(language.id)) return;
      seen.add(language.id);
      void sourcesForLanguageId(language.id);
    },
  });
}

export const languageCompletionSource: CompletionSource = (context) => {
  const fence = fencedCodeAt(context.state, context.pos);
  if (!fence) return null;

  // Sources registered for the active nested language (HTML/JS/CSS are
  // registered by the markdown setup) take precedence so those languages do
  // not get duplicate sources. Markdown also registers an HTML tag source
  // that returns null inside fences, so an empty result must fall back to
  // loading the fence language's own sources.
  const existing = collectLanguageSources(context.state, context.pos);
  const existingResult =
    existing.length > 0 ? runSources(context, existing) : null;

  if (isPromise(existingResult)) {
    return existingResult.then((result) =>
      result && result.options.length > 0
        ? result
        : fenceLanguageCompletionSource(context, fence),
    );
  }
  if (existingResult && existingResult.options.length > 0)
    return existingResult;
  return fenceLanguageCompletionSource(context, fence);
};
