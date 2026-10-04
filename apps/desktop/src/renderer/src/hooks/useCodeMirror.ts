import { autocompletion } from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import {
  bracketMatching,
  indentOnInput,
  syntaxHighlighting,
} from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { EditorState } from '@codemirror/state';
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { useEffect, useRef, useState } from 'react';

import {
  codeEditorTheme,
  editorHighlightStyle,
} from '#renderer/components/editor/editor-theme';
import { emojiCompletionSource } from '#renderer/lib/emoji-completion';
import { slashCommandCompletionSource } from '#renderer/lib/slash-command';

interface Props {
  initialDoc: string;
  onChange?: (state: EditorState) => void;
}

const useCodeMirror = (props: Props) => {
  const editor = useRef<HTMLDivElement | null>(null);
  const [container, setContainer] = useState<HTMLDivElement>();
  const [view, setView] = useState<EditorView>();
  const onChangeRef = useRef<((state: EditorState) => void) | undefined>(
    props.onChange,
  );
  const suppressOnChangeRef = useRef(false);

  useEffect(() => {
    onChangeRef.current = props.onChange;
  }, [props.onChange]);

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
          autocompletion({ override: [slashCommandCompletionSource] }),
          codeEditorTheme,
          EditorView.lineWrapping,
          EditorView.updateListener.of((update) => {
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

      setView(viewCurrent);
    }
  }, [view, container, props.initialDoc]);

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

  return {
    editor,
    view,
  };
};

export default useCodeMirror;
