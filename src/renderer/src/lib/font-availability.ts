const PROBE_TEXT = 'mmmmmmmmmmlli';
const GENERIC_BASES = ['monospace', 'sans-serif', 'serif'] as const;

const GENERIC_FAMILIES = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  '-apple-system',
  'blinkmacsystemfont',
]);

const availabilityCache = new Map<string, boolean>();

function probeFamily(family: string): boolean {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  return GENERIC_BASES.some((base) => {
    try {
      ctx.font = `16px ${base}`;
      const baseWidth = ctx.measureText(PROBE_TEXT).width;
      ctx.font = `16px "${family.replace(/["\\]/g, '\\$&')}", ${base}`;
      const width = ctx.measureText(PROBE_TEXT).width;
      return Math.abs(width - baseWidth) > 0.1;
    } catch {
      return false;
    }
  });
}

export function isFontFamilyAvailable(family: string): boolean {
  const name = family.trim();
  if (!name || GENERIC_FAMILIES.has(name.toLowerCase())) return true;
  const key = name.toLowerCase();
  let available = availabilityCache.get(key);
  if (available === undefined) {
    available = probeFamily(name);
    availabilityCache.set(key, available);
  }
  return available;
}

export function findMissingFontFamilies(stack: string): string[] {
  if (!stack.trim()) return [];
  const families = stack
    .split(',')
    .map((part) => part.trim().replace(/^["']+|["']+$/g, ''))
    .filter(Boolean);
  return [...new Set(families)].filter(
    (family) => !isFontFamilyAvailable(family),
  );
}
