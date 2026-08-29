import { autocompletion } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import {
  bracketMatching,
  indentOnInput,
  syntaxHighlighting,
} from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import {
  type Extension,
  EditorState,
  Prec,
  StateEffect,
} from '@codemirror/state';
import {
  type PluginValue,
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  ViewPlugin,
} from '@codemirror/view';
import { getCM, vim } from '@replit/codemirror-vim';
import { type MutableRefObject, useEffect, useRef, useState } from 'react';

import {
  codeEditorTheme,
  editorHighlightStyle,
} from '@/components/editor/editor-theme';
import { emojiCompletionSource } from '@/lib/emoji-completion';
import { markdownKeymapExtension } from '@/lib/markdown-format';

interface Props {
  initialDoc: string;
  vimEnabled?: boolean;
  onChange?: (state: EditorState) => void;
}

function setVimModeAttr(view: EditorView, mode: string) {
  view.dom.setAttribute('data-vim-mode', mode);
}

function getVimState(view: EditorView): { insertMode?: boolean } | null {
  const cm = getCM(view);
  return (cm as any)?.state?.vim ?? null;
}

const vimColonInterceptor = EditorView.domEventHandlers({
  keydown: (event, view) => {
    const vim = getVimState(view);
    if (!vim || vim.insertMode) return false;
    if (event.key === ':') {
      event.preventDefault();
      event.stopPropagation();
      return true;
    }
    return false;
  },
});

class VimModeTracker implements PluginValue {
  private cm: ReturnType<typeof getCM>;
  private handleModeChange: (e: { mode: string }) => void;

  constructor(private view: EditorView) {
    this.cm = getCM(view);
    this.handleModeChange = (e) => setVimModeAttr(this.view, e.mode);
    if (this.cm) {
      setVimModeAttr(this.view, 'normal');
      this.cm.on('vim-mode-change', this.handleModeChange);
    }
  }

  destroy() {
    this.cm?.off('vim-mode-change', this.handleModeChange);
  }
}

const vimModeTracker = ViewPlugin.fromClass(VimModeTracker);

const vimCursorTheme = Prec.highest(
  EditorView.theme({
    '&[data-vim-mode="normal"] .cm-vimCursorLayer .cm-fat-cursor': {
      background: 'var(--app-warning)',
    },
    '&[data-vim-mode="visual"] .cm-vimCursorLayer .cm-fat-cursor': {
      background: 'var(--app-success)',
    },
    '&[data-vim-mode="replace"] .cm-vimCursorLayer .cm-fat-cursor': {
      background: 'var(--app-info)',
    },
  }),
);

function buildExtensions(
  vimEnabled: boolean,
  onChangeRef: MutableRefObject<((state: EditorState) => void) | undefined>,
  suppressOnChangeRef: MutableRefObject<boolean>,
): Extension[] {
  const base = [
    markdownKeymapExtension,
    keymap.of([...defaultKeymap, ...historyKeymap]),
    lineNumbers(),
    highlightActiveLineGutter(),
    history(),
    indentOnInput(),
    bracketMatching(),
    highlightActiveLine(),
    syntaxHighlighting(editorHighlightStyle),
    markdown({
      base: markdownLanguage,
      codeLanguages: languages,
      addKeymap: true,
    }),
    autocompletion({ override: [emojiCompletionSource] }),
    codeEditorTheme,
    EditorView.lineWrapping,
    EditorView.updateListener.of((update) => {
      if (update.changes && !suppressOnChangeRef.current) {
        const onChange = onChangeRef.current;
        if (onChange) onChange(update.state);
      }
    }),
  ];

  if (!vimEnabled) return base;

  return [
    vimColonInterceptor,
    vim(),
    vimModeTracker,
    vimCursorTheme,
    drawSelection(),
    ...base,
  ];
}

const useCodeMirror = (props: Props) => {
  const editor = useRef<HTMLDivElement | null>(null);
  const [container, setContainer] = useState<HTMLDivElement>();
  const [view, setView] = useState<EditorView>();
  const onChangeRef = useRef<((state: EditorState) => void) | undefined>(
    props.onChange,
  );
  const suppressOnChangeRef = useRef(false);
  const vimEnabledRef = useRef(!!props.vimEnabled);

  useEffect(() => {
    onChangeRef.current = props.onChange;
  }, [props.onChange]);

  useEffect(() => {
    vimEnabledRef.current = !!props.vimEnabled;
  }, [props.vimEnabled]);

  useEffect(() => {
    if (editor.current) {
      setContainer(editor.current);
    }
  }, [setContainer]);

  useEffect(() => {
    if (!view && container) {
      const startState = EditorState.create({
        doc: props.initialDoc,
        extensions: buildExtensions(
          vimEnabledRef.current,
          onChangeRef,
          suppressOnChangeRef,
        ),
      });
      const viewCurrent = new EditorView({
        state: startState,
        parent: container,
      });

      setView(viewCurrent);
    }
  }, [view, container, props.initialDoc, props.vimEnabled]);

  useEffect(() => {
    if (view && props.initialDoc !== view.state.doc.toString()) {
      suppressOnChangeRef.current = true;
      view.dispatch({
        changes: {
          from: 0,
          to: view.state.doc.length,
          insert: props.initialDoc,
        },
      });
      suppressOnChangeRef.current = false;
    }
  }, [props.initialDoc, view]);

  useEffect(() => {
    if (!view) return;
    view.dispatch({
      effects: StateEffect.reconfigure.of(
        buildExtensions(
          vimEnabledRef.current,
          onChangeRef,
          suppressOnChangeRef,
        ),
      ),
    });
  }, [props.vimEnabled, view]);

  return {
    editor,
    view,
  };
};

export default useCodeMirror;
