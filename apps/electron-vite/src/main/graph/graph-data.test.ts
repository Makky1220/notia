import { describe, expect, it } from 'vite-plus/test';

import { buildGraph, type GraphSourceNote } from './graph-data';

function note(
  override: Partial<GraphSourceNote> & Pick<GraphSourceNote, 'id' | 'title'>,
): GraphSourceNote {
  return {
    folderId: null,
    updatedAt: 0,
    relPath: null,
    content: '',
    ...override,
  };
}

describe('buildGraph', () => {
  it('returns empty nodes and edges for an empty input', () => {
    expect(buildGraph([])).toEqual({ nodes: [], edges: [] });
  });

  it('creates one node per note in input order', () => {
    const notes = [
      note({ id: 'b', title: 'B', folderId: 'f1', updatedAt: 2 }),
      note({
        id: 'a',
        title: 'A',
        folderId: null,
        updatedAt: 1,
        relPath: 'a.md',
      }),
    ];

    const { nodes } = buildGraph(notes);

    expect(nodes).toEqual([
      { id: 'b', title: 'B', folderId: 'f1', updatedAt: 2, degree: 0 },
      { id: 'a', title: 'A', folderId: null, updatedAt: 1, degree: 0 },
    ]);
  });

  it('links two notes via a plain [[B]] target', () => {
    const notes = [
      note({ id: 'a', title: 'A', content: 'see [[B]]' }),
      note({ id: 'b', title: 'B' }),
    ];

    const { nodes, edges } = buildGraph(notes);

    expect(edges).toEqual([{ source: 'a', target: 'b' }]);
    expect(nodes.map((n) => n.degree)).toEqual([1, 1]);
  });

  it('matches titles case-insensitively', () => {
    const notes = [
      note({ id: 'a', title: 'A', content: '[[b]]' }),
      note({ id: 'b', title: 'B' }),
    ];

    expect(buildGraph(notes).edges).toEqual([{ source: 'a', target: 'b' }]);
  });

  it('prefers a relative-path match over a title match', () => {
    const notes = [
      note({ id: 'src', title: 'Source', content: '[[target]]' }),
      note({ id: 'path', title: 'Some Other', relPath: 'target.md' }),
      note({ id: 'title', title: 'target', relPath: 'elsewhere.md' }),
    ];

    expect(buildGraph(notes).edges).toEqual([
      { source: 'src', target: 'path' },
    ]);
  });

  it('resolves [[folder/note]] via the relative path', () => {
    const notes = [
      note({ id: 'src', title: 'Source', content: '[[folder/note]]' }),
      note({ id: 'target', title: 'Note', relPath: 'folder/note.md' }),
      note({ id: 'decoy', title: 'folder/note' }),
    ];

    expect(buildGraph(notes).edges).toEqual([
      { source: 'src', target: 'target' },
    ]);
  });

  it('resolves [[note.md]] via the relative path, stripping .md case-insensitively', () => {
    const notes = [
      note({ id: 'src', title: 'Source', content: '[[note.md]]' }),
      note({ id: 'target', title: 'Other', relPath: 'Note.MD' }),
    ];

    expect(buildGraph(notes).edges).toEqual([
      { source: 'src', target: 'target' },
    ]);
  });

  it('breaks same-title ties by ascending relPath, then ascending id', () => {
    const byPath = buildGraph([
      note({ id: 'src', title: 'Source', content: '[[Dup]]' }),
      note({ id: 'z', title: 'Dup', relPath: 'b/dup.md' }),
      note({ id: 'y', title: 'Dup', relPath: 'a/dup.md' }),
    ]);
    expect(byPath.edges).toEqual([{ source: 'src', target: 'y' }]);

    const byId = buildGraph([
      note({ id: 'src', title: 'Source', content: '[[Dup]]' }),
      note({ id: 'z', title: 'Dup' }),
      note({ id: 'y', title: 'Dup' }),
    ]);
    expect(byId.edges).toEqual([{ source: 'src', target: 'y' }]);
  });

  it('drops unresolved targets without creating ghost nodes', () => {
    const notes = [
      note({ id: 'a', title: 'A', content: '[[missing]]' }),
      note({ id: 'b', title: 'B' }),
    ];

    const { nodes, edges } = buildGraph(notes);

    expect(edges).toEqual([]);
    expect(nodes.map((n) => n.id)).toEqual(['a', 'b']);
    expect(nodes.map((n) => n.degree)).toEqual([0, 0]);
  });

  it('drops a link to a note absent from the input (soft-deleted)', () => {
    const notes = [note({ id: 'a', title: 'A', content: '[[Deleted]]' })];

    expect(buildGraph(notes).edges).toEqual([]);
  });

  it('drops self links', () => {
    const notes = [note({ id: 'a', title: 'A', content: '[[A]]' })];

    const { nodes, edges } = buildGraph(notes);

    expect(edges).toEqual([]);
    expect(nodes[0].degree).toBe(0);
  });

  it('collapses duplicate links between the same pair to one edge', () => {
    const notes = [
      note({
        id: 'a',
        title: 'A',
        content: '[[B]] [[B|label]] [[B#section]] ![[B]]',
      }),
      note({ id: 'b', title: 'B' }),
    ];

    const { nodes, edges } = buildGraph(notes);

    expect(edges).toEqual([{ source: 'a', target: 'b' }]);
    expect(nodes.map((n) => n.degree)).toEqual([1, 1]);
  });

  it('emits each unordered pair once even when linked from both sides', () => {
    const notes = [
      note({ id: 'a', title: 'A', content: '[[B]]' }),
      note({ id: 'b', title: 'B', content: '[[A]]' }),
    ];

    expect(buildGraph(notes).edges).toEqual([{ source: 'a', target: 'b' }]);
  });

  it('keeps an isolated node with degree 0 when it has no links', () => {
    const notes = [
      note({ id: 'a', title: 'A' }),
      note({ id: 'b', title: 'B', content: 'plain text with no links' }),
    ];

    const { nodes, edges } = buildGraph(notes);

    expect(edges).toEqual([]);
    expect(nodes.map((n) => n.degree)).toEqual([0, 0]);
  });

  it('counts unique incident edges in degree', () => {
    const notes = [
      note({ id: 'a', title: 'A', content: '[[B]] [[C]]' }),
      note({ id: 'b', title: 'B', content: '[[A]]' }),
      note({ id: 'c', title: 'C', content: '[[A]]' }),
    ];

    const { nodes, edges } = buildGraph(notes);

    expect(edges).toEqual([
      { source: 'a', target: 'b' },
      { source: 'a', target: 'c' },
    ]);
    expect(nodes.map((n) => n.degree)).toEqual([2, 1, 1]);
  });

  it('ignores links inside code fences (reuses wikilink behavior)', () => {
    const notes = [
      note({
        id: 'a',
        title: 'A',
        content: ['before [[B]]', '```', '[[B]]', '```'].join('\n'),
      }),
      note({ id: 'b', title: 'B' }),
    ];

    const { edges } = buildGraph(notes);

    expect(edges).toEqual([{ source: 'a', target: 'b' }]);
  });

  it('resolves a link to a Japanese-titled note', () => {
    const notes = [
      note({ id: 'src', title: 'Source', content: '[[日本語ノート]]' }),
      note({ id: 'jp', title: '日本語ノート' }),
    ];

    const { nodes, edges } = buildGraph(notes);

    expect(edges).toEqual([{ source: 'src', target: 'jp' }]);
    expect(nodes.map((n) => n.degree)).toEqual([1, 1]);
  });

  it('resolves a link to an emoji-titled note', () => {
    const notes = [
      note({ id: 'src', title: 'Source', content: '[[メモ😀]]' }),
      note({ id: 'memo', title: 'メモ😀' }),
    ];

    const { edges } = buildGraph(notes);

    expect(edges).toEqual([{ source: 'src', target: 'memo' }]);
  });

  it('resolves a link through a relative path in a Japanese folder', () => {
    const notes = [
      note({ id: 'src', title: 'Source', content: '[[企画/方針]]' }),
      note({ id: 'plan', title: '方針', relPath: '企画/方針.md' }),
    ];

    const { edges } = buildGraph(notes);

    expect(edges).toEqual([{ source: 'src', target: 'plan' }]);
  });

  it('handles a very long body without throwing', () => {
    const notes = [
      note({
        id: 'src',
        title: 'Source',
        content: `${'x'.repeat(200_000)}\n[[Target]]`,
      }),
      note({ id: 'target', title: 'Target' }),
    ];

    const { edges } = buildGraph(notes);

    expect(edges).toEqual([{ source: 'src', target: 'target' }]);
  });

  it('handles an empty title without crashing', () => {
    const notes = [
      note({ id: 'a', title: 'A', content: '[[whatever]]' }),
      note({ id: 'b', title: '' }),
    ];

    const { nodes, edges } = buildGraph(notes);

    expect(edges).toEqual([]);
    expect(nodes.map((n) => n.title)).toEqual(['A', '']);
  });
});
