import { syntaxTree } from '@codemirror/language';
import {
  type EditorState,
  RangeSetBuilder,
  Compartment,
  type Extension,
} from '@codemirror/state';
import {
  Decoration,
  type DecorationSet,
  EditorView,
  ViewPlugin,
  type ViewUpdate,
  WidgetType,
} from '@codemirror/view';

/**
 * ライブプレビュー: カーソル・選択のない行のマークダウン記法を隠し、
 * その場で整形表示する CodeMirror 拡張。
 *
 * - 見出し・強調・リンクは `markdownHighlighting` のタグで既に装飾済みなので、
 *   ここでは記法マーカー（`#`, `**`, `[ ](…)` 等）を隠すだけでよい。
 * - 打ち消し線とインラインコードはタグによる装飾がないため、内容にクラスを付ける。
 * - カーソル・選択のある行は生の記法をそのまま表示する（Obsidian と同じ挙動）。
 * - 画像・数式・テーブルは現状アセット配信機構がないため対象外。
 */

const INLINE_CODE_CLASS = 'cm-live-inline-code';
const STRIKE_CLASS = 'cm-live-strike';

/** 装飾 1 件。`from` 昇順に並べ替えてから RangeSetBuilder に渡す。 */
interface MarkdownDecoration {
  from: number;
  to: number;
  decoration: Decoration;
}

/** 循環 import を避けるため、必要な範囲で SyntaxNode を構造的に扱う。 */
interface MarkdownNode {
  name: string;
  from: number;
  to: number;
  firstChild: MarkdownNode | null;
  nextSibling: MarkdownNode | null;
  parent: MarkdownNode | null;
}

interface MarkdownNodeRef {
  name: string;
  from: number;
  to: number;
  node: MarkdownNode;
}

/** カーソル行を隠さずに見せるための、`•` 置換ウィジェット。 */
class BulletWidget extends WidgetType {
  eq(): boolean {
    return true;
  }
  toDOM(): HTMLElement {
    const span = document.createElement('span');
    span.className = 'cm-live-bullet';
    span.textContent = '•';
    return span;
  }
  ignoreEvent(): boolean {
    return true;
  }
}

/** タスク行チェックボックス。クリックで `[ ]`/`[x]` をトグルする。 */
class TaskCheckboxWidget extends WidgetType {
  constructor(
    readonly checked: boolean,
    readonly from: number,
    readonly to: number,
  ) {
    super();
  }

  eq(other: TaskCheckboxWidget): boolean {
    return (
      other.checked === this.checked &&
      other.from === this.from &&
      other.to === this.to
    );
  }

  toDOM(view: EditorView): HTMLElement {
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = this.checked;
    input.className = 'cm-live-task-checkbox';
    input.setAttribute(
      'aria-label',
      this.checked ? 'Mark task incomplete' : 'Mark task complete',
    );
    // クリックでカーソルが動くと行がアクティブ化してウィジェットが消えるため、
    // mousedown を潰してフォーカス移動を防ぐ。
    input.addEventListener('mousedown', (event) => event.preventDefault());
    input.addEventListener('click', (event) => {
      event.preventDefault();
      view.dispatch({
        changes: {
          from: this.from,
          to: this.to,
          insert: this.checked ? '[ ]' : '[x]',
        },
      });
    });
    return input;
  }

  ignoreEvent(): boolean {
    return false;
  }
}

/** 選択範囲に含まれる行番号の集合。 */
function collectActiveLines(state: EditorState): Set<number> {
  const lines = new Set<number>();
  const doc = state.doc;
  for (const range of state.selection.ranges) {
    const from = Math.min(range.from, doc.length);
    const to = Math.min(range.to, doc.length);
    const start = doc.lineAt(from).number;
    const end = doc.lineAt(to).number;
    for (let line = start; line <= end; line++) lines.add(line);
  }
  return lines;
}

/** `[from, to)` のいずれかの行がカーソル行なら true。 */
function isRangeActive(
  state: EditorState,
  from: number,
  to: number,
  activeLines: Set<number>,
): boolean {
  const doc = state.doc;
  const start = doc.lineAt(from).number;
  const end = doc.lineAt(Math.max(from, to - 1)).number;
  for (let line = start; line <= end; line++) {
    if (activeLines.has(line)) return true;
  }
  return false;
}

/** マーカー直後の半角スペースを巻き込んで隠す（`# ` / `> ` の余白対策）。 */
function extendTrailingSpace(state: EditorState, to: number): number {
  let end = to;
  while (
    end < state.doc.length &&
    state.doc.sliceString(end, end + 1) === ' '
  ) {
    end++;
  }
  return end;
}

function childrenNamed(node: MarkdownNode, name: string): MarkdownNode[] {
  const result: MarkdownNode[] = [];
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (child.name === name) result.push(child);
  }
  return result;
}

function hasChildNamed(node: MarkdownNode | null, name: string): boolean {
  if (!node) return false;
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (child.name === name) return true;
  }
  return false;
}

function push(
  out: MarkdownDecoration[],
  from: number,
  to: number,
  decoration: Decoration,
): void {
  if (from >= to) return;
  out.push({ from, to, decoration });
}

/** 記法マーカーを隠す 1 件を追加する（アクティブ行では何もしない）。 */
function pushHide(
  out: MarkdownDecoration[],
  state: EditorState,
  activeLines: Set<number>,
  from: number,
  to: number,
): void {
  if (isRangeActive(state, from, to, activeLines)) return;
  push(out, from, to, Decoration.replace({}));
}

function decorateNode(
  ref: MarkdownNodeRef,
  state: EditorState,
  activeLines: Set<number>,
  out: MarkdownDecoration[],
): void {
  const node = ref.node;
  const { from, to } = ref;

  switch (ref.name) {
    case 'HeaderMark':
    case 'QuoteMark': {
      pushHide(out, state, activeLines, from, extendTrailingSpace(state, to));
      return;
    }

    case 'EmphasisMark': {
      pushHide(out, state, activeLines, from, to);
      return;
    }

    case 'ListMark': {
      const item = node.parent;
      const list = item?.parent ?? null;
      // 番号付きリストは番号をそのまま見せる。
      if (list?.name === 'OrderedList') return;
      // タスク項目は `-` を消してチェックボックスだけ残す。
      if (hasChildNamed(item, 'Task')) {
        pushHide(out, state, activeLines, from, to);
        return;
      }
      if (isRangeActive(state, from, to, activeLines)) return;
      push(out, from, to, Decoration.replace({ widget: new BulletWidget() }));
      return;
    }

    case 'TaskMarker': {
      if (isRangeActive(state, from, to, activeLines)) return;
      const checked = /\[[xX]\]/.test(state.sliceDoc(from, to));
      push(
        out,
        from,
        to,
        Decoration.replace({
          widget: new TaskCheckboxWidget(checked, from, to),
        }),
      );
      return;
    }

    case 'InlineCode': {
      const marks = childrenNamed(node, 'CodeMark');
      if (marks.length >= 2) {
        push(
          out,
          marks[0].to,
          marks[marks.length - 1].from,
          Decoration.mark({ class: INLINE_CODE_CLASS }),
        );
      }
      if (!isRangeActive(state, from, to, activeLines)) {
        for (const mark of marks) {
          push(out, mark.from, mark.to, Decoration.replace({}));
        }
      }
      return;
    }

    case 'Strikethrough': {
      const marks = childrenNamed(node, 'StrikethroughMark');
      if (marks.length >= 2) {
        push(
          out,
          marks[0].to,
          marks[marks.length - 1].from,
          Decoration.mark({ class: STRIKE_CLASS }),
        );
      }
      if (!isRangeActive(state, from, to, activeLines)) {
        for (const mark of marks) {
          push(out, mark.from, mark.to, Decoration.replace({}));
        }
      }
      return;
    }

    case 'Link': {
      const marks = childrenNamed(node, 'LinkMark');
      const labelFrom = marks.length >= 2 ? marks[0].to : from;
      const labelTo = marks.length >= 2 ? marks[1].from : to;
      push(out, labelFrom, labelTo, Decoration.mark({ class: 'cm-live-link' }));
      // URL / タイトルも隠す（リンクテキストだけを見せる）。
      const hidden: MarkdownNode[] = [];
      for (let child = node.firstChild; child; child = child.nextSibling) {
        if (
          child.name === 'LinkMark' ||
          child.name === 'URL' ||
          child.name === 'LinkTitle'
        ) {
          hidden.push(child);
        }
      }
      if (!isRangeActive(state, from, to, activeLines)) {
        for (const child of hidden) {
          push(out, child.from, child.to, Decoration.replace({}));
        }
      }
      return;
    }

    default:
      return;
  }
}

/**
 * 可視範囲 `ranges` に対するライブプレビュー装飾を構築する。
 * 純粋関数としてエクスポートし、テストから直接検証できるようにする。
 */
export function buildLivePreviewDecorations(
  state: EditorState,
  ranges: readonly { from: number; to: number }[],
): DecorationSet {
  const out: MarkdownDecoration[] = [];
  const activeLines = collectActiveLines(state);
  const tree = syntaxTree(state);
  const seen = new Set<string>();

  for (const range of ranges) {
    tree.iterate({
      from: range.from,
      to: range.to,
      enter: (ref) => {
        const key = `${ref.from}:${ref.to}:${ref.name}`;
        if (seen.has(key)) return;
        seen.add(key);
        decorateNode(ref, state, activeLines, out);
      },
    });
  }

  out.sort((a, b) => a.from - b.from || a.to - b.to);

  const builder = new RangeSetBuilder<Decoration>();
  for (const { from, to, decoration } of out) {
    builder.add(from, to, decoration);
  }
  return builder.finish();
}

class LivePreviewPlugin {
  decorations: DecorationSet;

  constructor(view: EditorView) {
    this.decorations = buildLivePreviewDecorations(
      view.state,
      view.visibleRanges,
    );
  }

  update(update: ViewUpdate): void {
    if (
      update.docChanged ||
      update.selectionSet ||
      update.viewportChanged ||
      update.focusChanged
    ) {
      this.decorations = buildLivePreviewDecorations(
        update.state,
        update.view.visibleRanges,
      );
    }
  }
}

/** 有効化するライブプレビュー拡張本体。 */
export const livePreviewExtension: Extension = ViewPlugin.fromClass(
  LivePreviewPlugin,
  {
    decorations: (plugin) => plugin.decorations,
  },
);

/**
 * 実行時にライブプレビューを有効/無効化するための compartment。
 * 無効時は `[]` を reconfigure する。
 */
export const livePreviewCompartment = new Compartment();

/** 拡張を有効/無効いずれかで compartment に収める。 */
export function livePreviewExtensionFor(enabled: boolean): Extension {
  return livePreviewCompartment.of(enabled ? livePreviewExtension : []);
}
