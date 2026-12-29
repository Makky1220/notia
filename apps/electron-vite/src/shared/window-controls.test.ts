import { describe, expect, it } from 'vite-plus/test';

import { supportsCustomWindowControls } from './window-controls';

describe('supportsCustomWindowControls', () => {
  it('is enabled on Windows and Linux only', () => {
    expect(supportsCustomWindowControls('win32')).toBe(true);
    expect(supportsCustomWindowControls('linux')).toBe(true);
    expect(supportsCustomWindowControls('darwin')).toBe(false);
  });
});
