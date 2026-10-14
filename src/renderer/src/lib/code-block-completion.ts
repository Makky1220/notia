import type {
  CompletionContext,
  CompletionResult,
  CompletionSource,
} from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import type { EditorState } from '@codemirror/state';

type SyntaxNodeLike = ReturnType<ReturnType<typeof syntaxTree>['resolveInner']>;

const FENCED_CODE_NODES = new Set(['FencedCode', 'CodeBlock']);

export function isInsideFencedCode(state: EditorState, pos: number): boolean {
  const tree = syntaxTree(state);
  let node: SyntaxNodeLike | null = tree.resolveInner(pos, -1);
  for (; node; node = node.parent) {
    if (FENCED_CODE_NODES.has(node.name)) return true;
  }
  return false;
}

function collectLanguageSources(
  state: EditorState,
  pos: number,
): CompletionSource[] {
  const data = state.languageDataAt<CompletionSource | CompletionSource[]>(
    'autocomplete',
    pos,
  );
  const sources: CompletionSource[] = [];
  for (const entry of data) {
    if (Array.isArray(entry)) {
      sources.push(...entry);
    } else if (typeof entry === 'function') {
      sources.push(entry);
    }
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
    (result): result is CompletionResult => result != null,
  );
  if (present.length === 0) return null;
  if (present.length === 1) return present[0];
  return {
    from: Math.min(...present.map((result) => result.from)),
    options: present.flatMap((result) => result.options),
    filter: false,
  };
}

export function delegateLanguageCompletion(
  context: CompletionContext,
): CompletionResult | null | Promise<CompletionResult | null> {
  const sources = collectLanguageSources(context.state, context.pos);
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

export const languageCompletionSource: CompletionSource = (context) => {
  if (!isInsideFencedCode(context.state, context.pos)) return null;
  return delegateLanguageCompletion(context);
};
