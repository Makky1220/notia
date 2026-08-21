import {
  Bold,
  Code,
  Columns2,
  Eye,
  Italic,
  Link,
  List,
  ListOrdered,
  Quote,
  Image,
  Strikethrough,
} from 'lucide-react';
import { type EditorView } from '@codemirror/view';
import { type ViewMode } from '#preload/index.d';

import { Button } from './ui/Button';

interface Props {
  editorView: EditorView | undefined;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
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

const Separator = () => <div className="mx-1 h-4 w-px bg-app-hover-strong" />;

const ToolbarButtonComponent = ({
  icon: Icon,
  tooltip,
  onClick,
}: Omit<ToolbarButton, 'before' | 'after' | 'placeholder'> & {
  onClick: () => void;
}) => (
  <Button variant="icon" size="sm" onClick={onClick} title={tooltip}>
    <Icon size={15} />
  </Button>
);

const MarkdownToolBar = ({ editorView, viewMode, onViewModeChange }: Props) => {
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

  const viewButtonClass = (active: boolean) =>
    active ? 'bg-app-info/20 text-app-info' : '';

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

      <div className="ml-auto flex items-center gap-0.5">
        <Separator />
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onViewModeChange('editor')}
          className={viewButtonClass(viewMode === 'editor')}
          title="Editor view"
        >
          <Code size={15} />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onViewModeChange('split')}
          className={viewButtonClass(viewMode === 'split')}
          title="Split view"
        >
          <Columns2 size={15} />
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onViewModeChange('preview')}
          className={viewButtonClass(viewMode === 'preview')}
          title="Preview view"
        >
          <Eye size={15} />
        </Button>
      </div>
    </div>
  );
};

export default MarkdownToolBar;
