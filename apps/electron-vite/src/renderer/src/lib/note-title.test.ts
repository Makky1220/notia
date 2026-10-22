import { describe, expect, it } from 'vite-plus/test';

import { displayNoteTitle, UNTITLED_LABEL } from './note-title';

describe('displayNoteTitle', () => {
  it('falls back to Untitled for an empty title', () => {
    expect(displayNoteTitle('')).toBe(UNTITLED_LABEL);
  });

  it('falls back to Untitled for a whitespace-only title', () => {
    expect(displayNoteTitle('   ')).toBe(UNTITLED_LABEL);
  });

  it('falls back to Untitled for a missing title', () => {
    expect(displayNoteTitle(null)).toBe(UNTITLED_LABEL);
    expect(displayNoteTitle(undefined)).toBe(UNTITLED_LABEL);
  });

  it('returns the title as-is when it has visible characters', () => {
    expect(displayNoteTitle('memo')).toBe('memo');
  });

  it('trims surrounding whitespace of a non-empty title', () => {
    // 保存時はすでに trim 済みだが、防御的に表示側でも揃える
    expect(displayNoteTitle(' memo ')).toBe('memo');
  });
});
