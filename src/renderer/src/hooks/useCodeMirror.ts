import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import {
  bracketMatching,
  HighlightStyle,
  indentOnInput,
  syntaxHighlighting,
} from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { EditorState } from '@codemirror/state';
import { oneDark } from '@codemirror/theme-one-dark';
import {
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { useEffect, useRef, useState } from 'react';

interface Props {
  initialDoc: string;
  onChange?: (state: EditorState) => void;
}

const useCodeMirror = (props: Props) => {
  const editor = useRef<HTMLDivElement | null>(null);
  const [container, setContainer] = useState<HTMLDivElement>();
  const [view, setView] = useState<EditorView>();
  const { onChange } = props;

  const highlightStyle = HighlightStyle.define([
    {
      tag: tags.heading1,
      fontSize: '2em',
      fontWeight: '600',
    },
    {
      tag: tags.heading2,
      fontSize: '1.5em',
      fontWeight: '600',
    },
    {
      tag: tags.heading3,
      fontSize: '1.25em',
      fontWeight: '600',
    },
    {
      tag: tags.heading4,
      fontSize: '1em',
      fontWeight: '600',
    },
    { tag: tags.strong, fontWeight: '700' },
    { tag: tags.emphasis, fontStyle: 'italic' },
    { tag: tags.url, textDecoration: 'underline' },
    { tag: tags.strikethrough, textDecoration: 'line-through' },
  ]);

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
          syntaxHighlighting(highlightStyle),
          markdown({
            base: markdownLanguage,
            codeLanguages: languages,
            addKeymap: true,
          }),
          oneDark,
          EditorView.lineWrapping,
          EditorView.theme({
            '.cm-scroller': {
              '&::-webkit-scrollbar': {
                width: '8px',
              },
              '&::-webkit-scrollbar-track': {
                background: 'transparent',
              },
              '&::-webkit-scrollbar-thumb': {
                background: 'rgba(136, 136, 136, 0.5)',
                borderRadius: '4px',
                transition:
                  'background 300ms cubic-bezier(0.25, 0.46, 0.45, 0.94)',
              },
              '&:hover::-webkit-scrollbar-thumb': {
                background: 'rgba(136, 136, 136, 0.7)',
              },
              '&.scrolling::-webkit-scrollbar-thumb': {
                background: 'rgba(136, 136, 136, 0.7)',
              },
            },
          }),
          EditorView.updateListener.of((update) => {
            if (update.changes) {
              onChange && onChange(update.state);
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
  }, [view, container, props.initialDoc, onChange, highlightStyle]);

  useEffect(() => {
    if (view && props.initialDoc !== view.state.doc.toString()) {
      view.dispatch({
        changes: {
          from: 0,
          to: view.state.doc.length,
          insert: props.initialDoc,
        },
      });
    }
  }, [props.initialDoc, view]);

  return {
    editor,
    view,
  };
};

export default useCodeMirror;
