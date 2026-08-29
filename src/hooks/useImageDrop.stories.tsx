import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';

import { parseDragDropEvent } from './useImageDrop';

const meta = {
  title: 'Lib/useImageDrop-parseDragDropEvent',
  parameters: {
    layout: 'center',
  },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

export const ParseDragDropEventPayload: Story = {
  render: () => <div>parseDragDropEvent helpers</div>,
  play: async () => {
    const drop = parseDragDropEvent({
      event: 'tauri://drag-drop',
      id: 1,
      payload: {
        type: 'drop',
        paths: ['/vault/pic.png'],
        position: { x: 10, y: 20 },
      },
    });
    expect(drop?.type).toBe('drop');
    expect(drop?.paths).toEqual(['/vault/pic.png']);

    const enter = parseDragDropEvent({
      event: 'tauri://drag-enter',
      id: 2,
      payload: {
        type: 'enter',
        paths: [],
        position: { x: 0, y: 0 },
      },
    });
    expect(enter?.type).toBe('enter');
    expect(enter?.paths).toEqual([]);

    const leave = parseDragDropEvent({
      event: 'tauri://drag-leave',
      id: 3,
      payload: { type: 'leave' },
    });
    expect(leave?.type).toBe('leave');

    expect(parseDragDropEvent(null)).toBeNull();
    expect(parseDragDropEvent('nope')).toBeNull();
    expect(parseDragDropEvent({ payload: 42 })).toBeNull();

    const directDrop = parseDragDropEvent({
      type: 'drop',
      paths: ['/vault/pic.png'],
    });
    expect(directDrop?.type).toBe('drop');
    expect(directDrop?.paths).toEqual(['/vault/pic.png']);
  },
};