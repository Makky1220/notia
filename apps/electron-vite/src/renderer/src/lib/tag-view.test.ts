import { describe, expect, it } from 'vite-plus/test';

import type { NoteMeta, SearchResult } from '#preload/index.d';
import type { TagSummary } from '#shared/tag-meta';

import {
  filterTags,
  intersectTagNotes,
  reorderTagIds,
  sortTags,
} from './tag-view';

function tag(overrides: Partial<TagSummary> & { id: string }): TagSummary {
  return {
    id: overrides.id,
    name: overrides.name ?? overrides.id.slice('tag:'.length),
    createdAt: 0,
    updatedAt: 0,
    noteCount: overrides.noteCount ?? 0,
    lastUsedAt: overrides.lastUsedAt ?? null,
    color: overrides.color ?? null,
    order: overrides.order ?? 0,
  };
}

function note(id: string, title = id): NoteMeta {
  return { id, title, folderId: null, updatedAt: 0 };
}

describe('filterTags', () => {
  it('returns every tag for an empty query', () => {
    const tags = [tag({ id: 'tag:a' }), tag({ id: 'tag:b' })];
    expect(filterTags(tags, '   ', [])).toHaveLength(2);
  });

  it('matches names case-insensitively', () => {
    const tags = [
      tag({ id: 'tag:work', name: 'Work' }),
      tag({ id: 'tag:recipe', name: 'recipe' }),
    ];
    expect(filterTags(tags, 'WOR', []).map((entry) => entry.id)).toEqual([
      'tag:work',
    ]);
  });

  it('keeps selected tags visible even when they do not match', () => {
    const tags = [
      tag({ id: 'tag:work', name: 'Work' }),
      tag({ id: 'tag:recipe', name: 'recipe' }),
    ];
    expect(
      filterTags(tags, 'rec', ['tag:work']).map((entry) => entry.id),
    ).toEqual(['tag:work', 'tag:recipe']);
  });
});

describe('sortTags', () => {
  const tags = [
    tag({ id: 'tag:a', name: 'Beta', noteCount: 1, lastUsedAt: 10, order: 2 }),
    tag({ id: 'tag:b', name: 'alpha', noteCount: 3, lastUsedAt: 5, order: 0 }),
    tag({
      id: 'tag:c',
      name: 'Gamma',
      noteCount: 0,
      lastUsedAt: null,
      order: 1,
    }),
  ];

  it('uses registry order for manual', () => {
    expect(sortTags(tags, 'manual').map((entry) => entry.id)).toEqual([
      'tag:b',
      'tag:c',
      'tag:a',
    ]);
  });

  it('sorts by name, note count and recent use', () => {
    expect(sortTags(tags, 'name').map((entry) => entry.id)).toEqual([
      'tag:b',
      'tag:a',
      'tag:c',
    ]);
    expect(sortTags(tags, 'notes').map((entry) => entry.id)).toEqual([
      'tag:b',
      'tag:a',
      'tag:c',
    ]);
    expect(sortTags(tags, 'recent').map((entry) => entry.id)).toEqual([
      'tag:a',
      'tag:b',
      'tag:c',
    ]);
  });

  it('does not mutate the input', () => {
    const before = tags.map((entry) => entry.id);
    sortTags(tags, 'name');
    expect(tags.map((entry) => entry.id)).toEqual(before);
  });
});

describe('intersectTagNotes', () => {
  it('keeps only notes present in the search results and adds snippets', () => {
    const results: SearchResult[] = [
      { id: 'b', title: 'beta', folderId: null, snippet: 'hit <mark>b</mark>' },
    ];
    expect(intersectTagNotes([note('a'), note('b')], results)).toEqual([
      {
        ...note('b'),
        snippet: 'hit <mark>b</mark>',
      },
    ]);
  });

  it('returns nothing when there is no overlap', () => {
    expect(intersectTagNotes([note('a')], [])).toEqual([]);
  });
});

describe('reorderTagIds', () => {
  it('moves a dragged id to the target position', () => {
    expect(reorderTagIds(['a', 'b', 'c'], 'c', 'a')).toEqual(['c', 'a', 'b']);
    expect(reorderTagIds(['a', 'b', 'c'], 'a', 'c')).toEqual(['b', 'c', 'a']);
  });

  it('is a no-op for unknown or identical ids', () => {
    expect(reorderTagIds(['a', 'b'], 'a', 'a')).toEqual(['a', 'b']);
    expect(reorderTagIds(['a', 'b'], 'x', 'a')).toEqual(['a', 'b']);
  });
});
