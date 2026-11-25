import type { Meta, StoryObj } from '@storybook/react-vite';

import { CommandPalette, type Command } from './CommandPalette';

const commands: Command[] = [
  {
    id: 'app.new-note',
    label: 'New blank note',
    description: 'Create a new empty note',
    keybinding: '',
  },
  {
    id: 'app.new-note-from-template',
    label: 'New note from template',
    description: 'Create a note from a template',
    keybinding: 'mod+n',
  },
  {
    id: 'app.save-note',
    label: 'Save note',
    description: 'Save the currently open note',
    keybinding: 'mod+s',
  },
  {
    id: 'app.search-notes',
    label: 'Search notes',
    description: 'Search notes in the vault',
    keybinding: 'mod+f',
  },
  {
    id: 'app.toggle-sidebar',
    label: 'Toggle sidebar',
    description: 'Show or hide the sidebar',
    keybinding: 'mod+\\',
  },
  {
    id: 'app.open-settings',
    label: 'Open settings',
    description: 'Open the settings modal',
    keybinding: 'mod+,',
  },
  {
    id: 'app.view-editor',
    label: 'Editor view',
    description: 'Switch to editor view',
    keybinding: 'mod+1',
  },
  {
    id: 'app.view-split',
    label: 'Split view',
    description: 'Switch to split view',
    keybinding: 'mod+2',
  },
  {
    id: 'app.view-preview',
    label: 'Preview view',
    description: 'Switch to preview view',
    keybinding: 'mod+3',
  },
];

const meta = {
  title: 'Components/ui/CommandPalette',
  component: CommandPalette,
  tags: ['autodocs'],
  args: {
    isOpen: true,
    commands,
    onClose: () => {},
    onSelect: () => {},
  },
} satisfies Meta<typeof CommandPalette>;

export default meta;

type Story = StoryObj<typeof meta>;

export const Default: Story = {};

export const Empty: Story = {
  args: {
    commands: [],
  },
};

export const WithFilter: Story = {
  args: {
    commands,
  },
  // The filter input is controlled internally; this story shows the full list.
};
