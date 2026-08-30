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
import { type ViewMode } from '@/lib/types';
import {
  MARKDOWN_KEYS,
  prefixSelection,
  shortcutLabel,
  wrapSelection,
} from '@/lib/markdown-format';

import { Button } from '../../ui/Button';

interface Props {
  editorView: EditorView | undefined;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}

type ToolbarButton =
  | {
      icon: React.ElementType;
      tooltip: string;
      kind: 'wrap';
      before: string;
      after: string;
      placeholder?: string;
    }
  | {
      icon: React.ElementType;
      tooltip: string;
      kind: 'prefix';
      marker: string;
      placeholder?: string;
    };

const basicTools: ToolbarButton[] = [
  {
    icon: Bold,
    kind: 'wrap',
    before: '**',
    after: '**',
    placeholder: 'bold text',
    tooltip: `Bold (${shortcutLabel(MARKDOWN_KEYS.bold)})`,
  },
  {
    icon: Italic,
    kind: 'wrap',
    before: '*',
    after: '*',
    placeholder: 'italic text',
    tooltip: `Italic (${shortcutLabel(MARKDOWN_KEYS.italic)})`,
  },
  {
    icon: Strikethrough,
    kind: 'wrap',
    before: '~~',
    after: '~~',
    placeholder: 'strikethrough',
    tooltip: `Strikethrough (${shortcutLabel(MARKDOWN_KEYS.strikethrough)})`,
  },
];

const listTools: ToolbarButton[] = [
  {
    icon: List,
    kind: 'prefix',
    marker: '- ',
    placeholder: 'list item',
    tooltip: `Bullet list (${shortcutLabel(MARKDOWN_KEYS.bulletList)})`,
  },
  {
    icon: ListOrdered,
    kind: 'prefix',
    marker: '1. ',
    placeholder: 'list item',
    tooltip: `Ordered list (${shortcutLabel(MARKDOWN_KEYS.orderedList)})`,
  },
];

const insertTools: ToolbarButton[] = [
  {
    icon: Link,
    kind: 'wrap',
    before: '[',
    after: '](url)',
    placeholder: 'link text',
    tooltip: `Insert link (${shortcutLabel(MARKDOWN_KEYS.link)})`,
  },
  {
    icon: Image,
    kind: 'wrap',
    before: '![',
    after: '](url)',
    placeholder: 'alt text',
    tooltip: `Insert image (${shortcutLabel(MARKDOWN_KEYS.image)})`,
  },
  {
    icon: Code,
    kind: 'wrap',
    before: '```\n',
    after: '\n```',
    placeholder: 'code',
    tooltip: `Code block (${shortcutLabel(MARKDOWN_KEYS.codeBlock)})`,
  },
  {
    icon: Quote,
    kind: 'prefix',
    marker: '> ',
    placeholder: 'quote',
    tooltip: `Blockquote (${shortcutLabel(MARKDOWN_KEYS.blockquote)})`,
  },
];

const Separator = () => <div className="mx-1 h-4 w-px bg-app-hover-strong" />;

const ToolbarButtonComponent = ({
  icon: Icon,
  tooltip,
  onClick,
}: Omit<
  ToolbarButton,
  'kind' | 'before' | 'after' | 'marker' | 'placeholder'
> & {
  onClick: () => void;
}) => (
  <Button variant="icon" size="sm" onClick={onClick} title={tooltip}>
    <Icon size={15} />
  </Button>
);

export const MarkdownToolbar = ({
  editorView,
  viewMode,
  onViewModeChange,
}: Props) => {
  const runAction = (tool: ToolbarButton) => {
    if (!editorView) return;
    if (tool.kind === 'wrap') {
      wrapSelection(editorView, tool.before, tool.after, tool.placeholder);
    } else {
      prefixSelection(editorView, tool.marker, tool.placeholder);
    }
  };

  const viewButtonClass = (active: boolean) =>
    active ? 'bg-app-info/20 text-app-info' : '';

  return (
    <div className="flex shrink-0 items-center gap-0.5 border-b border-app-border bg-app-surface-hover px-4 py-1.5">
      {basicTools.map((tool) => (
        <ToolbarButtonComponent
          key={tool.tooltip}
          {...tool}
          onClick={() => runAction(tool)}
        />
      ))}

      <Separator />

      {listTools.map((tool) => (
        <ToolbarButtonComponent
          key={tool.tooltip}
          {...tool}
          onClick={() => runAction(tool)}
        />
      ))}

      <Separator />

      {insertTools.map((tool) => (
        <ToolbarButtonComponent
          key={tool.tooltip}
          {...tool}
          onClick={() => runAction(tool)}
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
