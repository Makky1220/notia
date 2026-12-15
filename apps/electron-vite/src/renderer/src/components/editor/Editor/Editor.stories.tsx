import type { Meta, StoryObj } from '@storybook/react-vite';
import {
  completionStatus,
  startCompletion,
  CompletionContext,
} from '@codemirror/autocomplete';
import type { CompletionResult } from '@codemirror/autocomplete';
import type { EditorView } from '@codemirror/view';
import { expect, fn, waitFor, within } from 'storybook/test';
import { userEvent } from 'vite-plus/test/browser';

import { languageCompletionSource } from '#renderer/lib/code-block-completion';

import { Editor } from './Editor';

const meta = {
  title: 'Components/editor/Editor',
  component: Editor,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    (Story) => (
      <div className="h-screen bg-app-bg">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof Editor>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    initialDoc:
      '# Hello Editor\n\nThis is a **CodeMirror** markdown editor.\n\n- item one\n- item two\n',
    onChange: fn(),
    onViewReady: fn(),
  },
};

export const EmptyDocument: Story = {
  args: {
    initialDoc: '',
    onChange: fn(),
  },
};

export const VimVisualSelection: Story = {
  args: {
    initialDoc: 'hello world\n',
    onChange: fn(),
    onViewReady: fn(),
    vimMode: true,
  },
  play: async ({ canvasElement, args }) => {
    const content = within(canvasElement).getByRole('textbox');
    await userEvent.click(content);

    const view = (args.onViewReady as any).mock.calls[0][0] as EditorView;
    // ビジュアルモード相当の非空選択を張る。Vim モード中はネイティブの
    // ::selection が透明化されるため、drawSelection のレイヤーに
    // ハイライトが描画されることを確認する。
    view.dispatch({ selection: { anchor: 0, head: 2 } });
    view.focus();

    await expect(
      canvasElement.querySelector('.cm-scroller.cm-vimMode'),
    ).not.toBeNull();
    await waitFor(async () => {
      const selection = canvasElement.querySelector(
        '.cm-selectionLayer .cm-selectionBackground',
      ) as HTMLElement | null;
      await expect(selection).not.toBeNull();
      await expect(selection!.getBoundingClientRect().width).toBeGreaterThan(0);
    });
  },
};

export const VimNormalModeEnter: Story = {
  args: {
    initialDoc: '- item one\n- item two\n',
    onChange: fn(),
    onViewReady: fn(),
    vimMode: true,
  },
  play: async ({ canvasElement, args }) => {
    const content = within(canvasElement).getByRole('textbox');
    await userEvent.click(content);

    const view = (args.onViewReady as any).mock.calls[0][0] as EditorView;
    // リスト項目の内側にカーソルを置く。Vim より keymap が先に動くと、
    // markdown の insertNewlineContinueMarkup がリストを分割してしまう。
    view.dispatch({ selection: { anchor: 3 } });
    view.focus();

    const before = view.state.doc.toString();
    await userEvent.keyboard('{Enter}');
    await expect(view.state.doc.toString()).toBe(before);
  },
};

export const TabIndent: Story = {
  args: {
    initialDoc: 'intro\n\n- item one\n- item two\n',
    onChange: fn(),
    onViewReady: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const content = within(canvasElement).getByRole('textbox');
    await userEvent.click(content);

    const view = (args.onViewReady as any).mock.calls[0][0] as EditorView;
    const text = view.state.doc.toString();
    const bullet = text.indexOf('- item two');

    // カーソルが行の途中でも、その行全体が 2 スペースインデントされる。
    view.dispatch({ selection: { anchor: bullet } });
    view.focus();
    await userEvent.keyboard('{Tab}');
    await expect(view.state.doc.toString()).toContain('\n  - item two\n');

    // Shift+Tab で 1 段戻る。
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    await expect(view.state.doc.toString()).toContain('\n- item two\n');

    // 複数行選択は選択行すべてがインデントされる。
    const first = view.state.doc.toString().indexOf('- item one');
    view.dispatch({
      selection: {
        anchor: first,
        head: view.state.doc.lineAt(bullet).to,
      },
    });
    await userEvent.keyboard('{Tab}');
    await expect(view.state.doc.toString()).toContain(
      '  - item one\n  - item two\n',
    );
  },
};

export const EmojiCompletion: Story = {
  args: {
    initialDoc: '',
    onChange: fn(),
    onViewReady: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    const content = canvas.getByRole('textbox');

    await userEvent.click(content);
    await userEvent.type(content, ':thu');

    await waitFor(async () => {
      await expect(
        canvasElement.querySelector('.cm-tooltip-autocomplete'),
      ).not.toBeNull();
    });
    await waitFor(async () => {
      await expect(
        canvasElement.querySelector('.cm-tooltip-autocomplete')?.textContent,
      ).toContain('thumbsup');
    });

    const view = (args.onViewReady as any).mock.calls[0][0] as EditorView;
    await expect({ status: completionStatus(view.state) }).toEqual({
      status: 'active',
    });

    // acceptCompletion rejects Enter within interactionDelay (default 75ms)
    // of the last tooltip update, so wait it out before confirming.
    await new Promise((resolve) => setTimeout(resolve, 150));
    await userEvent.keyboard('{Enter}');

    await waitFor(async () => {
      await expect(canvasElement.textContent).toContain(':thumbsup:');
    });
    await expect(args.onChange).toHaveBeenCalled();
  },
};

export const EmojiCompletionNoMatch: Story = {
  args: {
    initialDoc: '',
    onChange: fn(),
  },
  play: async ({ canvasElement }) => {
    const content = within(canvasElement).getByRole('textbox');

    await userEvent.click(content);
    await userEvent.type(content, ':qqq');

    await new Promise((resolve) => setTimeout(resolve, 400));
    await expect(
      canvasElement.querySelector('.cm-tooltip-autocomplete'),
    ).toBeNull();
  },
};

export const CodeBlockCompletion: Story = {
  args: {
    initialDoc: '```python\npri\n```\n',
    onChange: fn(),
    onViewReady: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const view = (args.onViewReady as any).mock.calls[0][0] as EditorView;
    const pos = view.state.doc.toString().indexOf('pri') + 3;
    view.dispatch({ selection: { anchor: pos } });
    view.focus();

    // ネスト言語のオートコンプリートはビューが言語を非同期ロードして
    // パースし直した後に有効になる。実際に候補が返るまで待つ。
    await waitFor(
      async () => {
        const result = languageCompletionSource(
          new CompletionContext(view.state, pos, true),
        );
        const resolved = (
          result && typeof (result as any).then === 'function'
            ? await result
            : result
        ) as CompletionResult | null;
        await expect(resolved?.options?.length ?? 0).toBeGreaterThan(0);
      },
      { timeout: 5000 },
    );

    startCompletion(view);
    await waitFor(
      async () => {
        await expect(
          canvasElement.querySelector('.cm-tooltip-autocomplete'),
        ).not.toBeNull();
      },
      { timeout: 5000 },
    );
    await waitFor(async () => {
      await expect(
        canvasElement.querySelector('.cm-tooltip-autocomplete')?.textContent,
      ).toContain('print');
    });
  },
};

export const CodeBlockKeywordCompletion: Story = {
  args: {
    initialDoc: '```java\npub\n```\n',
    onChange: fn(),
    onViewReady: fn(),
  },
  play: async ({ canvasElement, args }) => {
    const view = (args.onViewReady as any).mock.calls[0][0] as EditorView;
    const pos = view.state.doc.toString().indexOf('pub') + 3;
    view.dispatch({ selection: { anchor: pos } });
    view.focus();

    startCompletion(view);
    await waitFor(
      async () => {
        await expect(
          canvasElement.querySelector('.cm-tooltip-autocomplete'),
        ).not.toBeNull();
      },
      { timeout: 5000 },
    );
    await waitFor(async () => {
      await expect(
        canvasElement.querySelector('.cm-tooltip-autocomplete')?.textContent,
      ).toContain('public');
    });
  },
};

export const LivePreview: Story = {
  args: {
    // カーソルは先頭行（plain text）に置き、見出し/インラインコードの行を
    // 非アクティブにして記法が隠れる状態を確認する。
    initialDoc: 'Some text\n\n# Title\n\n`code`\n',
    onChange: fn(),
    onViewReady: fn(),
    livePreview: true,
  },
  play: async ({ canvasElement }) => {
    await waitFor(async () => {
      await expect(
        canvasElement.querySelector('.cm-live-inline-code'),
      ).not.toBeNull();
    });

    const content = canvasElement.querySelector('.cm-content') as HTMLElement;
    // 見出しマーカー `#` とバッククォートが隠れ、本文だけが残る。
    await expect(content.textContent).toContain('Title');
    await expect(content.textContent).not.toContain('#');
    await expect(content.textContent).not.toContain('`');
  },
};

export const LivePreviewTaskCheckbox: Story = {
  args: {
    // カーソルは先頭行。タスク行は非アクティブなのでチェックボックスが出る。
    initialDoc: 'intro\n\n- [ ] todo\n',
    onChange: fn(),
    onViewReady: fn(),
    livePreview: true,
  },
  play: async ({ canvasElement, args }) => {
    await waitFor(async () => {
      await expect(
        canvasElement.querySelector('.cm-live-task-checkbox'),
      ).not.toBeNull();
    });

    const checkbox = canvasElement.querySelector(
      '.cm-live-task-checkbox',
    ) as HTMLInputElement;
    await expect(checkbox.checked).toBe(false);

    await userEvent.click(checkbox);

    // `[ ]` → `[x]` に置換され、チェック済みウィジェットで再描画される。
    await waitFor(async () => {
      await expect(
        (
          canvasElement.querySelector(
            '.cm-live-task-checkbox',
          ) as HTMLInputElement
        ).checked,
      ).toBe(true);
    });
    await expect((args.onChange as any).mock.calls.at(-1)[0]).toContain('[x]');
  },
};

export const TransparentGutter: Story = {
  args: {
    initialDoc: '# Hello Editor\n\n- item one\n- item two\n',
    onChange: fn(),
  },
  play: async ({ canvasElement }) => {
    // 透過時、行番号ガターが自前の背景を塗ると .cm-editor の半透明背景と
    // 二重合成され、行番号の帯だけ不透明に見える。ガターは透明のままにして
    // エディタ本文と同じ 1 層だけを見せる。
    document.documentElement.dataset.transparent = 'true';
    try {
      await waitFor(async () => {
        await expect(canvasElement.querySelector('.cm-gutters')).not.toBeNull();
      });

      const gutter = canvasElement.querySelector('.cm-gutters') as HTMLElement;
      const editor = canvasElement.querySelector('.cm-editor') as HTMLElement;

      await expect(getComputedStyle(gutter).backgroundColor).toBe(
        'rgba(0, 0, 0, 0)',
      );
      // ガターの背後にはエディタ本体の半透明背景がある（穴ではない）
      await expect(getComputedStyle(editor).backgroundColor).not.toBe(
        'rgba(0, 0, 0, 0)',
      );
    } finally {
      delete document.documentElement.dataset.transparent;
    }
  },
};
