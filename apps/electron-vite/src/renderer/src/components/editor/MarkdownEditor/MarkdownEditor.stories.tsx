import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent, waitFor } from 'storybook/test';
import { useState } from 'react';
import type { ComponentProps } from 'react';
import { type Note } from '#preload/index.d';

import { MarkdownEditor } from './MarkdownEditor';
import { mockTags } from '../../__fixtures__/mock-data';

const meta = {
  title: 'Components/editor/MarkdownEditor',
  component: MarkdownEditor,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    (Story) => (
      <div className="h-screen">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof MarkdownEditor>;

export default meta;

type Story = StoryObj<typeof meta>;

const baseArgs = {
  onContentChange: fn(),
  onSave: fn(),
  onRename: fn(),
  onViewModeChange: fn(),
};

const mockActiveNote: Note = {
  id: 'note-1',
  title: 'Test Note',
  folderId: null,
  content: '# Test Note\n\nThis is a test note.',
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

const mockContent = '# Test Note\n\nThis is a test note.';

export const SplitView: Story = {
  args: {
    ...baseArgs,
    activeNote: mockActiveNote,
    content: mockContent,
    viewMode: 'split',
  },
};

export const EditorOnly: Story = {
  args: {
    ...baseArgs,
    activeNote: mockActiveNote,
    content: mockContent,
    viewMode: 'editor',
  },
};

export const PreviewOnly: Story = {
  args: {
    ...baseArgs,
    activeNote: mockActiveNote,
    content: mockContent,
    viewMode: 'preview',
  },
};

export const NoNoteSelected: Story = {
  args: {
    ...baseArgs,
    activeNote: null,
    content: '',
    viewMode: 'split',
  },
};

export const DropImage: Story = {
  args: {
    ...baseArgs,
    activeNote: mockActiveNote,
    content: mockContent,
    viewMode: 'editor',
    onAttachImage: fn().mockResolvedValue({
      relPath: 'assets/dropped.png',
      linked: false,
    }),
    getPathForFile: () => '',
    onImageError: fn(),
  },
  // Storybook restores mocks before each story by default, which would wipe
  // the `mockResolvedValue` set above. Re-apply it inside the play function.
  parameters: {
    test: { restoreMocks: false },
  },
  play: async ({ canvasElement, args }) => {
    const attachImage = args.onAttachImage as unknown as ReturnType<typeof fn>;
    attachImage.mockResolvedValue({
      relPath: 'assets/dropped.png',
      linked: false,
    });

    const content = await waitFor(async () => {
      const element = canvasElement.querySelector<HTMLElement>('.cm-content');
      await expect(element).not.toBeNull();
      return element as HTMLElement;
    });

    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(
      new File(['x'], 'dropped.png', { type: 'image/png' }),
    );

    content.dispatchEvent(
      new DragEvent('drop', {
        dataTransfer,
        clientX: 20,
        clientY: 20,
        bubbles: true,
        cancelable: true,
      }),
    );

    await waitFor(async () => {
      await expect(content.textContent).toContain(
        '![dropped](assets/dropped.png)',
      );
    });
    await expect(args.onAttachImage).toHaveBeenCalledTimes(1);
  },
};

export const WithTags: Story = {
  args: {
    ...baseArgs,
    activeNote: mockActiveNote,
    content: mockContent,
    viewMode: 'editor',
    noteTags: mockTags.slice(0, 2),
    allTags: mockTags,
    onAddTag: fn(),
    onRemoveTag: fn(),
  },
  play: async ({ canvas, args }) => {
    await expect(canvas.getByText('urgent')).toBeTruthy();
    const input = canvas.getByRole('combobox', { name: 'Add tag' });
    await userEvent.type(input, 'new-tag{enter}');
    await expect(args.onAddTag).toHaveBeenCalledWith('new-tag');
    await expect(input).toHaveValue('');
    // 追加後もフォーカスは残り、未付与タグの候補が再表示される
    await expect(canvas.getByRole('option', { name: 'Work' })).toBeTruthy();
  },
};

export const WithTagsAllAssigned: Story = {
  args: {
    ...baseArgs,
    activeNote: mockActiveNote,
    content: mockContent,
    viewMode: 'editor',
    noteTags: mockTags,
    allTags: mockTags,
    onAddTag: fn(),
    onRemoveTag: fn(),
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('日本語')).toBeTruthy();
    // 全タグ付与済みでも新規タグを入力できる ghost 入力欄は残る
    await expect(
      canvas.getByRole('combobox', { name: 'Add tag' }),
    ).toBeTruthy();
  },
};

export const UntaggedTagInput: Story = {
  args: {
    ...baseArgs,
    activeNote: mockActiveNote,
    content: mockContent,
    viewMode: 'editor',
    noteTags: [],
    allTags: mockTags,
    onAddTag: fn(),
    onRemoveTag: fn(),
  },
  play: async ({ canvas, args }) => {
    const input = canvas.getByRole('combobox', { name: 'Add tag' });
    await userEvent.click(input);
    await userEvent.click(canvas.getByRole('option', { name: 'urgent' }));
    await expect(args.onAddTag).toHaveBeenCalledWith('urgent');
  },
};

export const TagKeyboardSelection: Story = {
  args: {
    ...baseArgs,
    activeNote: mockActiveNote,
    content: mockContent,
    viewMode: 'editor',
    noteTags: [],
    allTags: mockTags,
    onAddTag: fn(),
    onRemoveTag: fn(),
  },
  play: async ({ canvas, args }) => {
    const input = canvas.getByRole('combobox', { name: 'Add tag' });
    await userEvent.click(input);
    await expect(input).toHaveAttribute('aria-expanded', 'true');
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{Enter}');
    await expect(args.onAddTag).toHaveBeenCalledWith('recipe');
    await expect(input).toHaveValue('');
  },
};

export const TagImeEnterIgnored: Story = {
  args: {
    ...baseArgs,
    activeNote: mockActiveNote,
    content: mockContent,
    viewMode: 'editor',
    noteTags: [],
    allTags: mockTags,
    onAddTag: fn(),
    onRemoveTag: fn(),
  },
  play: async ({ canvas, args }) => {
    const input = canvas.getByRole('combobox', { name: 'Add tag' });
    await userEvent.type(input, 'new-tag');
    input.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Enter',
        code: 'Enter',
        bubbles: true,
        cancelable: true,
        isComposing: true,
      }),
    );
    await expect(args.onAddTag).not.toHaveBeenCalled();
    await expect(input).toHaveValue('new-tag');
  },
};

export const TagEscapeClears: Story = {
  args: {
    ...baseArgs,
    activeNote: mockActiveNote,
    content: mockContent,
    viewMode: 'editor',
    noteTags: [],
    allTags: mockTags,
    onAddTag: fn(),
    onRemoveTag: fn(),
  },
  play: async ({ canvas, args }) => {
    const input = canvas.getByRole('combobox', { name: 'Add tag' });
    await userEvent.type(input, 'draft');
    await expect(canvas.queryByRole('option', { name: 'urgent' })).toBeNull();
    await userEvent.keyboard('{Escape}');
    await expect(input).toHaveValue('');
    await expect(args.onAddTag).not.toHaveBeenCalled();
    // Esc 後もフォーカスが残るため、候補が再表示される
    await expect(canvas.getByRole('option', { name: 'urgent' })).toBeTruthy();
  },
};

const untitledNote: Note = {
  id: 'note-untitled',
  title: '',
  folderId: null,
  content: '',
  createdAt: Date.now(),
  updatedAt: Date.now(),
};

/** 「新規ノート作成 → タイトル入力欄へフォーカス」の連番 prop を実際に動かす。 */
const StatefulCreateNote = (args: ComponentProps<typeof MarkdownEditor>) => {
  const [titleFocusRequest, setTitleFocusRequest] = useState(0);
  return (
    <div className="flex h-full flex-col">
      <button
        type="button"
        className="m-2 self-start border border-app-border px-2 py-1 text-sm"
        onClick={() => setTitleFocusRequest((n) => n + 1)}
      >
        Create note
      </button>
      <div className="min-h-0 flex-1">
        <MarkdownEditor {...args} titleFocusRequest={titleFocusRequest} />
      </div>
    </div>
  );
};

export const FocusesTitleOnCreate: Story = {
  args: {
    ...baseArgs,
    activeNote: untitledNote,
    content: '',
    viewMode: 'editor',
  },
  render: (args) => <StatefulCreateNote {...args} />,
  play: async ({ canvas }) => {
    const titleInput = canvas.getByPlaceholderText(
      'Note title',
    ) as HTMLInputElement;
    // 時点ではまだフォーカスされていない
    await expect(document.activeElement).not.toBe(titleInput);

    await userEvent.click(canvas.getByRole('button', { name: 'Create note' }));

    await expect(document.activeElement).toBe(titleInput);
  },
};

export const TitlesUntitledNoteAfterCreate: Story = {
  args: {
    ...baseArgs,
    activeNote: untitledNote,
    content: '',
    viewMode: 'editor',
    onRename: fn(),
  },
  render: (args) => <StatefulCreateNote {...args} />,
  play: async ({ canvas, args }) => {
    const titleInput = canvas.getByPlaceholderText(
      'Note title',
    ) as HTMLInputElement;

    await userEvent.click(canvas.getByRole('button', { name: 'Create note' }));
    await expect(document.activeElement).toBe(titleInput);

    // 無題のままだからプレースホルダ（＝空タイトル）が残っている
    await expect(titleInput.value).toBe('');

    // Enter は blur のみという既存挙動を維持している
    await userEvent.type(titleInput, 'Shopping list{Enter}');
    await expect(args.onRename).toHaveBeenCalledWith(
      'note-untitled',
      'Shopping list',
    );

    // 入力を消して blur しても rename はしない（無題のまま）
    await userEvent.clear(titleInput);
    await userEvent.tab();
    await expect(args.onRename).toHaveBeenCalledTimes(1);
  },
};
