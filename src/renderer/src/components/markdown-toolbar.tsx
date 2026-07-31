import {
  Bold,
  Italic,
  Strikethrough,
  List,
  ListOrdered,
  Link,
  Image,
  Code,
  Quote,
} from 'lucide-react';
import { type EditorView } from '@codemirror/view';

interface Props {
  editorView: EditorView | undefined;
}

interface ToolbarButton {
  icon: React.ElementType;
  tooltip: string;
  before: string;
  after: string;
  placeholder?: string;
}

const basicTools: ToolbarButton[] = [
  {
    icon: Bold,
    tooltip: 'Bold',
    before: '**',
    after: '**',
    placeholder: 'bold text',
  },
  {
    icon: Italic,
    tooltip: 'Italic',
    before: '*',
    after: '*',
    placeholder: 'italic text',
  },
  {
    icon: Strikethrough,
    tooltip: 'Strikethrough',
    before: '~~',
    after: '~~',
    placeholder: 'strikethrough',
  },
];

const listTools: ToolbarButton[] = [
  {
    icon: List,
    tooltip: 'Bullet list',
    before: '- ',
    after: '',
    placeholder: 'list item',
  },
  {
    icon: ListOrdered,
    tooltip: 'Ordered list',
    before: '1. ',
    after: '',
    placeholder: 'list item',
  },
];

const insertTools: ToolbarButton[] = [
  {
    icon: Link,
    tooltip: 'Insert link',
    before: '[',
    after: '](url)',
    placeholder: 'link text',
  },
  {
    icon: Image,
    tooltip: 'Insert image',
    before: '![',
    after: '](url)',
    placeholder: 'alt text',
  },
  {
    icon: Code,
    tooltip: 'Code block',
    before: '```\n',
    after: '\n```',
    placeholder: 'code',
  },
  {
    icon: Quote,
    tooltip: 'Blockquote',
    before: '> ',
    after: '',
    placeholder: 'quote',
  },
];

const Separator = () => (
  <div className="mx-1 h-4 w-px bg-app-hover-strong" />
);

const ToolbarButtonComponent = ({
  icon: Icon,
  tooltip,
  onClick,
}: Omit<ToolbarButton, 'before' | 'after' | 'placeholder'> & {
  onClick: () => void;
}) => (
  <button
    onClick={onClick}
    className="flex h-7 w-7 items-center justify-center rounded text-app-text-muted transition-colors hover:bg-app-hover-strong hover:text-app-text-secondary"
    title={tooltip}
  >
    <Icon size={15} />
  </button>
);

const MarkdownToolBar = ({ editorView }: Props) => {
  const insertMarkdown = (
    before: string,
    after: string,
    placeholder?: string,
  ) => {
    if (!editorView) return;

    const { state } = editorView;
    const { from, to } = state.selection.main;
    const selectedText = state.sliceDoc(from, to);

    const text = selectedText || placeholder || '';
    const insert = before + text + after;

    editorView.dispatch({
      changes: { from, to, insert },
      selection: {
        anchor: selectedText ? from + insert.length : from + before.length,
        head: selectedText ? from + insert.length : from + before.length,
      },
    });

    editorView.focus();
  };

  return (
    <div className="flex shrink-0 items-center gap-0.5 border-b border-app-border bg-app-surface-hover px-4 py-1.5">
      {basicTools.map((tool) => (
        <ToolbarButtonComponent
          key={tool.tooltip}
          {...tool}
          onClick={() =>
            insertMarkdown(tool.before, tool.after, tool.placeholder)
          }
        />
      ))}

      <Separator />

      {listTools.map((tool) => (
        <ToolbarButtonComponent
          key={tool.tooltip}
          {...tool}
          onClick={() =>
            insertMarkdown(tool.before, tool.after, tool.placeholder)
          }
        />
      ))}

      <Separator />

      {insertTools.map((tool) => (
        <ToolbarButtonComponent
          key={tool.tooltip}
          {...tool}
          onClick={() =>
            insertMarkdown(tool.before, tool.after, tool.placeholder)
          }
        />
      ))}
    </div>
  );
};

export default MarkdownToolBar;
