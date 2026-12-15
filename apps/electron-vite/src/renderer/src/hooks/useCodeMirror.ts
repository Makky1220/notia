import { autocompletion } from '@codemirror/autocomplete';
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import {
  bracketMatching,
  indentOnInput,
  syntaxHighlighting,
} from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { Compartment, EditorState } from '@codemirror/state';
import {
  EditorView,
  drawSelection,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { useEffect, useRef, useState } from 'react';
import { vim } from '@replit/codemirror-vim';

import {
  codeEditorTheme,
  editorHighlightStyle,
} from '#renderer/components/editor/editor-theme';
import {
  languageCompletionSource,
  preloadFenceLanguageSupports,
} from '#renderer/lib/code-block-completion';
import { codeKeywordCompletionSource } from '#renderer/lib/code-block-keywords';
import { emojiCompletionSource } from '#renderer/lib/emoji-completion';
import { imageFilesFrom } from '#renderer/lib/image-insert';
import {
  livePreviewCompartment,
  livePreviewExtension,
} from '#renderer/lib/live-preview';
import { slashCommandCompletionSource } from '#renderer/lib/slash-command';

const vimCompartment = new Compartment();

interface Props {
  initialDoc: string;
  onChange?: (state: EditorState) => void;
  livePreview?: boolean;
  vimMode?: boolean;
  onDropFiles?: (files: File[], pos: number) => void;
}

const useCodeMirror = (props: Props) => {
  const editor = useRef<HTMLDivElement | null>(null);
  const [container, setContainer] = useState<HTMLDivElement>();
  const [view, setView] = useState<EditorView>();
  const onChangeRef = useRef<((state: EditorState) => void) | undefined>(
    props.onChange,
  );
  const onDropFilesRef = useRef<
    ((files: File[], pos: number) => void) | undefined
  >(props.onDropFiles);
  const suppressOnChangeRef = useRef(false);
  // エディタ生成時の初期値のみ参照する。以後の切替は compartment effect で反映する。
  const initialVimModeRef = useRef(props.vimMode);

  useEffect(() => {
    onChangeRef.current = props.onChange;
  }, [props.onChange]);

  useEffect(() => {
    onDropFilesRef.current = props.onDropFiles;
  }, [props.onDropFiles]);

  useEffect(() => {
    if (editor.current) {
      setContainer(editor.current);
    }
  }, [setContainer]);

  useEffect(() => {
    if (!view && container) {
      const startState = EditorState.create({
        doc: props.initialDoc,
        extensions: [
          // Vim は他の keymap より先に置く。CodeMirror は keydown ハンドラを
          // 拡張順に実行し、先に true を返したものが勝つため、後ろに置くと
          // normal モードの Enter / Backspace が defaultKeymap や markdown の
          // keymap に奪われる（改行挿入・文字削除になる）。
          vimCompartment.of(initialVimModeRef.current ? vim() : []),
          keymap.of([...defaultKeymap, indentWithTab, ...historyKeymap]),
          lineNumbers(),
          highlightActiveLineGutter(),
          history(),
          indentOnInput(),
          bracketMatching(),
          highlightActiveLine(),
          // Vim モードはネイティブの ::selection を透明化するため、
          // ビジュアルモードの選択範囲は drawSelection で描画する。
          drawSelection(),
          syntaxHighlighting(editorHighlightStyle),
          markdown({
            base: markdownLanguage,
            codeLanguages: languages,
            addKeymap: true,
          }),
          autocompletion({
            override: [
              languageCompletionSource,
              codeKeywordCompletionSource,
              emojiCompletionSource,
              slashCommandCompletionSource,
            ],
          }),
          codeEditorTheme,
          livePreviewCompartment.of(
            props.livePreview ? livePreviewExtension : [],
          ),
          EditorView.lineWrapping,
          EditorView.domEventHandlers({
            dragover(event) {
              if (imageFilesFrom(event.dataTransfer).length === 0) return false;
              event.preventDefault();
              if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
              return true;
            },
            drop(event, view) {
              const files = imageFilesFrom(event.dataTransfer);
              if (files.length === 0) return false;
              event.preventDefault();
              const pos =
                view.posAtCoords({ x: event.clientX, y: event.clientY }) ??
                view.state.selection.main.head;
              onDropFilesRef.current?.(files, pos);
              return true;
            },
            paste(event, view) {
              const files = imageFilesFrom(event.clipboardData);
              if (files.length === 0) return false;
              event.preventDefault();
              onDropFilesRef.current?.(files, view.state.selection.main.head);
              return true;
            },
          }),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              preloadFenceLanguageSupports(update.state);
            }
            if (update.changes && !suppressOnChangeRef.current) {
              const onChange = onChangeRef.current;
              if (onChange) onChange(update.state);
            }
          }),
        ],
      });
      const viewCurrent = new EditorView({
        state: startState,
        parent: container,
      });

      preloadFenceLanguageSupports(startState);
      setView(viewCurrent);
    }
  }, [view, container, props.initialDoc, props.livePreview]);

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

  // エディタを再マウントせずにライブプレビューを有効/無効化する。
  useEffect(() => {
    if (!view) return;
    view.dispatch({
      effects: livePreviewCompartment.reconfigure(
        props.livePreview ? livePreviewExtension : [],
      ),
    });
  }, [view, props.livePreview]);

  // エディタを再マウントせずに Vim モードを有効/無効化する。
  useEffect(() => {
    if (!view) return;
    view.dispatch({
      effects: vimCompartment.reconfigure(props.vimMode ? vim() : []),
    });
  }, [view, props.vimMode]);

  return {
    editor,
    view,
  };
};

export default useCodeMirror;
