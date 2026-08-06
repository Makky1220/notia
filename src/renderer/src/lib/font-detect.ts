export interface AvailableFonts {
  sans: string[];
  serif: string[];
  mono: string[];
}

export const FONT_CANDIDATES: AvailableFonts = {
  sans: [
    'Inter',
    'IBM Plex Sans',
    'Open Sans',
    'Lato',
    'Montserrat',
    'PT Sans',
    'Source Sans 3',
    'Source Sans Pro',
    'Ubuntu',
    'DejaVu Sans',
    'Liberation Sans',
    'Trebuchet MS',
    'Tahoma',
    'Geneva',
    'Noto Sans',
    'Noto Sans JP',
    'Hiragino Sans',
    'Yu Gothic',
    'Meiryo',
    'BIZ UDGothic',
    'BIZ UDPGothic',
    'M PLUS 1p',
    'M PLUS Rounded 1c',
    'Zen Kaku Gothic New',
    'Kosugi Maru',
    'DotGothic16',
  ],
  serif: [
    'Georgia',
    'Times New Roman',
    'Times',
    'Palatino',
    'Palatino Linotype',
    'Baskerville',
    'Garamond',
    'Hoefler Text',
    'Charter',
    'Iowan Old Style',
    'Source Serif 4',
    'Source Serif Pro',
    'EB Garamond',
    'Crimson Text',
    'Cormorant Garamond',
    'Libre Baskerville',
    'IBM Plex Serif',
    'Noto Serif',
    'Noto Serif JP',
    'Hiragino Mincho ProN',
    'Yu Mincho',
    'BIZ UDMincho Medium',
    'Songti SC',
  ],
  mono: [
    'SF Mono',
    'Menlo',
    'Monaco',
    'Consolas',
    'Courier New',
    'Fira Code',
    'FiraCode Nerd Font',
    'FiraCode Nerd Font Mono',
    'JetBrains Mono',
    'JetBrainsMono Nerd Font',
    'Hack',
    'Source Code Pro',
    'IBM Plex Mono',
    'Cascadia Code',
    'Cascadia Mono',
    'Victor Mono',
    'Iosevka',
    'Iosevka Nerd Font',
    'Mononoki',
    'Fantasque Sans Mono',
    'Inconsolata',
    'Inconsolata Nerd Font Mono',
    'Space Mono',
    'Roboto Mono',
    'Cousine',
    'Ubuntu Mono',
    'DejaVu Sans Mono',
    'Liberation Mono',
    'D2Coding',
  ],
};

const PROBE_TEXT = 'mmmmmmmmmmlli';
const GENERIC_BASES = ['monospace', 'sans-serif', 'serif'] as const;

function fontAvailable(family: string): boolean {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;
  return GENERIC_BASES.some((base) => {
    ctx.font = `16px ${base}`;
    const baseWidth = ctx.measureText(PROBE_TEXT).width;
    ctx.font = `16px "${family}", ${base}`;
    const width = ctx.measureText(PROBE_TEXT).width;
    return Math.abs(width - baseWidth) > 0.1;
  });
}

let cached: AvailableFonts | null = null;

export function detectAvailableFonts(): AvailableFonts {
  if (cached) return cached;
  const pick = (families: string[]): string[] => families.filter(fontAvailable);
  cached = {
    sans: pick(FONT_CANDIDATES.sans),
    serif: pick(FONT_CANDIDATES.serif),
    mono: pick(FONT_CANDIDATES.mono),
  };
  return cached;
}
