import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, userEvent } from 'storybook/test';

import { TagList } from './TagList';
import { mockTags } from '../../__fixtures__/mock-data';

const meta = {
  title: 'Components/layout/TagList',
  component: TagList,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
  },
  decorators: [
    (Story) => (
      <div className="w-64 bg-app-sidebar text-app-text-primary">
        <Story />
      </div>
    ),
  ],
} satisfies Meta<typeof TagList>;

export default meta;

type Story = StoryObj<typeof meta>;

const baseArgs = {
  tags: mockTags,
  selectedTagIds: [],
  sortMode: 'manual' as const,
  filterMode: 'any' as const,
  untaggedCount: 2,
  isUntaggedView: false,
  onToggleTag: fn(),
  onCreateTag: fn(),
  onRenameTag: fn(),
  onDeleteTag: fn(),
  onSetTagColor: fn(),
  onReorderTags: fn(),
  onSortModeChange: fn(),
  onFilterModeChange: fn(),
  onShowUntagged: fn(),
  onClearSelection: fn(),
};

export const Default: Story = {
  args: {
    ...baseArgs,
  },
};

export const WithSelection: Story = {
  args: {
    ...baseArgs,
    selectedTagIds: ['tag:urgent', 'tag:work'],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('2 selected')).toBeTruthy();
  },
};

export const Empty: Story = {
  args: {
    ...baseArgs,
    tags: [],
  },
  play: async ({ canvas }) => {
    await expect(canvas.getByText('No tags yet')).toBeTruthy();
  },
};

export const ToggleTag: Story = {
  args: {
    ...baseArgs,
  },
  play: async ({ canvas, args }) => {
    await userEvent.click(canvas.getByText('urgent'));
    await expect(args.onToggleTag).toHaveBeenCalledWith('tag:urgent');
  },
};

export const CreateTag: Story = {
  args: {
    ...baseArgs,
  },
  play: async ({ canvas, args }) => {
    const input = canvas.getByRole('textbox', { name: 'New tag name' });
    await userEvent.type(input, 'idea{Enter}');
    await expect(args.onCreateTag).toHaveBeenCalledWith('idea');
    await expect(input).toHaveValue('');
  },
};

export const CreateTagIgnoresBlank: Story = {
  args: {
    ...baseArgs,
  },
  play: async ({ canvas, args }) => {
    const input = canvas.getByRole('textbox', { name: 'New tag name' });
    await userEvent.type(input, '   {Enter}');
    await expect(args.onCreateTag).not.toHaveBeenCalled();
  },
};

export const RenameTag: Story = {
  args: {
    ...baseArgs,
  },
  play: async ({ canvas, args }) => {
    await userEvent.pointer({
      target: canvas.getByText('recipe'),
      keys: '[MouseRight]',
    });
    await userEvent.click(canvas.getByText('Rename'));
    const input = canvas.getByRole('textbox', { name: 'Rename tag recipe' });
    await userEvent.clear(input);
    await userEvent.type(input, 'cooking{Enter}');
    await expect(args.onRenameTag).toHaveBeenCalledWith(
      'tag:recipe',
      'cooking',
    );
  },
};

export const DeleteTag: Story = {
  args: {
    ...baseArgs,
  },
  play: async ({ canvas, args }) => {
    await userEvent.pointer({
      target: canvas.getByText('Work'),
      keys: '[MouseRight]',
    });
    await userEvent.click(canvas.getByText('Delete'));
    await expect(args.onDeleteTag).toHaveBeenCalledWith('tag:work');
  },
};

export const ClearSelection: Story = {
  args: {
    ...baseArgs,
    selectedTagIds: ['tag:urgent'],
  },
  play: async ({ canvas, args }) => {
    await userEvent.click(
      canvas.getByRole('button', { name: 'Clear tag selection' }),
    );
    await expect(args.onClearSelection).toHaveBeenCalled();
  },
};

export const FilterTagsByName: Story = {
  args: {
    ...baseArgs,
  },
  play: async ({ canvas }) => {
    const input = canvas.getByRole('textbox', { name: 'Filter tags' });
    await userEvent.type(input, 'rec');
    await expect(canvas.getByText('recipe')).toBeTruthy();
    await expect(canvas.queryByText('Work')).toBeNull();
  },
};

export const SwitchToAllMode: Story = {
  args: {
    ...baseArgs,
    selectedTagIds: ['tag:urgent', 'tag:work'],
  },
  play: async ({ canvas, args }) => {
    await userEvent.click(canvas.getByRole('button', { name: 'All' }));
    await expect(args.onFilterModeChange).toHaveBeenCalledWith('all');
  },
};

export const ChangeSortMode: Story = {
  args: {
    ...baseArgs,
  },
  play: async ({ canvas, args }) => {
    await userEvent.selectOptions(
      canvas.getByRole('combobox', { name: 'Sort tags' }),
      'notes',
    );
    await expect(args.onSortModeChange).toHaveBeenCalledWith('notes');
  },
};

export const SetTagColor: Story = {
  args: {
    ...baseArgs,
  },
  play: async ({ canvas, args }) => {
    await userEvent.pointer({
      target: canvas.getByText('recipe'),
      keys: '[MouseRight]',
    });
    await userEvent.click(canvas.getByText('Change color…'));
    await userEvent.click(
      canvas.getByRole('button', { name: 'Set color Teal' }),
    );
    await expect(args.onSetTagColor).toHaveBeenCalledWith(
      'tag:recipe',
      'recipe',
      'teal',
    );
  },
};

export const ShowUntagged: Story = {
  args: {
    ...baseArgs,
  },
  play: async ({ canvas, args }) => {
    await userEvent.click(canvas.getByText('Untagged'));
    await expect(args.onShowUntagged).toHaveBeenCalled();
  },
};
