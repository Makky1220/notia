export type PluginType = 'theme';

export type ThemeAppearance = 'dark' | 'light';

export interface ThemePreview {
  bg: string;
  surface: string;
  text: string;
  accent: string;
}

/** package.json の plugin フィールド(アプリ固有メタデータ) */
export interface ThemePluginMeta {
  type: 'theme';
  id: string;
  appearance: ThemeAppearance;
  preview: ThemePreview;
}

/**
 * 各プラグインが持つ package.json の形式。
 * JSON import ではリテラル型が string へ wideningされるため、
 * 入力は緩い型で受け取り toThemePlugin 内で検証・絞り込みを行う。
 */
export interface PluginPackageJson {
  name: string;
  displayName?: string;
  version: string;
  description?: string;
  author?: string | { name: string };
  plugin: {
    type: string;
    id: string;
    appearance: string;
    preview?: Partial<ThemePreview>;
  };
}

export interface ThemePluginManifest {
  id: string;
  name: string;
  packageName: string;
  version: string;
  description: string;
  author: string;
  type: 'theme';
  builtin: boolean;
  appearance: ThemeAppearance;
  preview: ThemePreview;
}

export interface ThemePlugin {
  manifest: ThemePluginManifest;
  /** CSS カスタムプロパティ('--app-window' 等)の定義 */
  variables: Record<string, string>;
}

export interface PluginPack<T extends ThemePlugin = ThemePlugin> {
  id: string;
  themes: T[];
}

const PACKAGE_NAME_PATTERN = /^theme-[a-z0-9-]+$/;

function normalizeAuthor(author: PluginPackageJson['author']): string {
  if (typeof author === 'string') return author;
  return author?.name ?? '';
}

/**
 * package.json とテーマ変数から ThemePlugin を生成する。
 * 必須フィールドが欠けている場合は登録時に即座に失敗させる。
 */
export function toThemePlugin(
  pkg: PluginPackageJson,
  variables: Record<string, string>,
): ThemePlugin {
  if (!PACKAGE_NAME_PATTERN.test(pkg.name)) {
    throw new Error(
      `[plugin] invalid package name "${pkg.name}" (expected "theme-*")`,
    );
  }
  if (!pkg.plugin || pkg.plugin.type !== 'theme') {
    throw new Error(`[plugin] ${pkg.name}: plugin.type must be "theme"`);
  }
  if (!pkg.plugin.id) {
    throw new Error(`[plugin] ${pkg.name}: plugin.id is required`);
  }
  const appearance = pkg.plugin.appearance as ThemeAppearance;
  if (appearance !== 'dark' && appearance !== 'light') {
    throw new Error(
      `[plugin] ${pkg.name}: plugin.appearance must be "dark" or "light"`,
    );
  }
  for (const key of ['bg', 'surface', 'text', 'accent'] as const) {
    if (!pkg.plugin.preview?.[key]) {
      throw new Error(
        `[plugin] ${pkg.name}: plugin.preview.${key} is required`,
      );
    }
  }

  return {
    manifest: {
      id: pkg.plugin.id,
      name: pkg.displayName ?? pkg.plugin.id,
      packageName: pkg.name,
      version: pkg.version,
      description: pkg.description ?? '',
      author: normalizeAuthor(pkg.author),
      type: 'theme',
      builtin: true,
      appearance,
      preview: pkg.plugin.preview as ThemePreview,
    },
    variables,
  };
}
