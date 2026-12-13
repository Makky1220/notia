/**
 * Tag presentation metadata shared by the main and renderer processes.
 *
 * Tags themselves live in each note's frontmatter `tags:` array. The optional
 * `.notia/tags.json` registry adds what frontmatter cannot carry: a preset
 * colour and the manual display order. Keys (not hex values) are stored on
 * disk so the renderer owns the actual palette and themes stay swappable.
 */

export const TAG_COLOR_PRESETS = [
  { key: 'red', label: 'Red', hex: '#ef4444' },
  { key: 'orange', label: 'Orange', hex: '#f97316' },
  { key: 'amber', label: 'Amber', hex: '#eab308' },
  { key: 'green', label: 'Green', hex: '#22c55e' },
  { key: 'teal', label: 'Teal', hex: '#14b8a6' },
  { key: 'blue', label: 'Blue', hex: '#3b82f6' },
  { key: 'violet', label: 'Violet', hex: '#8b5cf6' },
  { key: 'pink', label: 'Pink', hex: '#ec4899' },
  { key: 'gray', label: 'Gray', hex: '#6b7280' },
] as const;

export type TagColor = (typeof TAG_COLOR_PRESETS)[number]['key'];

export const TAG_COLOR_KEYS: readonly TagColor[] = TAG_COLOR_PRESETS.map(
  (preset) => preset.key,
);

/** Whether `value` is one of the preset colour keys. */
export function isTagColor(value: unknown): value is TagColor {
  return (
    typeof value === 'string' &&
    (TAG_COLOR_KEYS as readonly string[]).includes(value)
  );
}

/** CSS colour for a preset key, or `null` when the tag has no colour. */
export function tagColorHex(color: TagColor | null | undefined): string | null {
  if (color === null || color === undefined) return null;
  const preset = TAG_COLOR_PRESETS.find((candidate) => candidate.key === color);
  return preset?.hex ?? null;
}

/** Tag list semantics: notes carrying any (`any`) or every (`all`) tag. */
export type TagFilterMode = 'any' | 'all';

export function isTagFilterMode(value: unknown): value is TagFilterMode {
  return value === 'any' || value === 'all';
}

export const TAG_REGISTRY_VERSION = 1;

/** One entry of `.notia/tags.json`. `color` is a preset key or `null`. */
export interface TagRegistryEntry {
  id: string;
  name: string;
  color: TagColor | null;
}

/** Parsed `.notia/tags.json`. Array order is the manual display order. */
export interface TagRegistryFile {
  version: number;
  tags: TagRegistryEntry[];
}

export function emptyTagRegistry(): TagRegistryFile {
  return { version: TAG_REGISTRY_VERSION, tags: [] };
}

/** Canonical `tag:<lowercased name>` id, or `null` for a non-tag id. */
export function normalizeTagId(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed.toLowerCase().startsWith('tag:')) return null;
  const name = trimmed.slice('tag:'.length).trim().toLowerCase();
  return name === '' ? null : `tag:${name}`;
}

/**
 * Tolerantly parse an unknown JSON value into a registry. Invalid entries are
 * dropped instead of throwing: a hand-edited or partially corrupt registry
 * must never stop the app from starting. The first entry for an id wins.
 */
export function parseTagRegistry(raw: unknown): TagRegistryFile {
  if (typeof raw !== 'object' || raw === null) return emptyTagRegistry();
  const tagsRaw = (raw as { tags?: unknown }).tags;
  if (!Array.isArray(tagsRaw)) return emptyTagRegistry();

  const seen = new Set<string>();
  const tags: TagRegistryEntry[] = [];
  for (const value of tagsRaw) {
    if (typeof value !== 'object' || value === null) continue;
    const record = value as Record<string, unknown>;
    const id = typeof record.id === 'string' ? normalizeTagId(record.id) : null;
    if (id === null || seen.has(id)) continue;
    const rawName = typeof record.name === 'string' ? record.name.trim() : '';
    const name = rawName === '' ? id.slice('tag:'.length) : rawName;
    seen.add(id);
    tags.push({
      id,
      name,
      color: isTagColor(record.color) ? record.color : null,
    });
  }
  return { version: TAG_REGISTRY_VERSION, tags };
}

/** A tag with the metadata the sidebar needs (counts, colour, manual order). */
export interface TagSummary {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  noteCount: number;
  lastUsedAt: number | null;
  color: TagColor | null;
  /** Position in the manual order returned by `tags:list`. */
  order: number;
}
