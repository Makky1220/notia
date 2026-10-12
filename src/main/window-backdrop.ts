/**
 * ウィンドウ背景材質（macOS vibrancy / Windows acrylic）の純ロジック。
 *
 * Electron の `vibrancy` は macOS 専用、`backgroundMaterial` は Windows 11 22H2+
 * 専用。Linux を含むそれ以外のプラットフォームではどちらも no-op になる。
 * ここでは electron に依存せず、プラットフォームと有効/無効から設定値を導出する。
 */

/** macOS の vibrancy 種別。`under-window` はウィンドウ背後をぼかす（behind-window blur）。 */
export type VibrancyType = 'under-window';

export const VIBRANCY_TYPE: VibrancyType = 'under-window';

/**
 * 透過時にウィンドウ/WebContents の背景へ設定する完全透明色。
 * 背後は native 材質（vibrancy / acrylic）が描画する。
 *
 * Electron は `backgroundColor` オプションを渡すとそれを WebContents 背景へ
 * そのまま流用し、渡さない場合のみ透過ウィンドウ向けに透明化する
 * （`electron_api_browser_window.cc`）。実行時トグルでは構築時の option を
 * 変更できないため、この色を明示的に設定して WebContents 背景を透過させる。
 */
export const TRANSPARENT_BACKGROUND = '#00000000';

/**
 * 透過オフ時のフォールバック背景色。初回描画の白フラッシュを防ぐため
 * 既定ダークテーマのウィンドウ色に合わせる。
 */
export const FALLBACK_BACKGROUND = '#1e1e1e';

export type BackgroundMaterial =
  | 'auto'
  | 'none'
  | 'mica'
  | 'acrylic'
  | 'tabbed';

export interface WindowBackdrop {
  /** macOS: vibrancy 種別。null で無効。 */
  vibrancy: VibrancyType | null;
  /** Windows: システム背景材質。 */
  backgroundMaterial: BackgroundMaterial;
  /** macOS: 非フォーカス時も材質を有効に保つ。 */
  visualEffectState: 'active';
  /** このプラットフォームが背景材質に対応するか。 */
  supported: boolean;
}

/** `BrowserWindow` のうち背景材質の適用に必要な最小サーフェス。 */
export interface BackdropTarget {
  setVibrancy(type: string | null): void;
  setBackgroundMaterial(material: BackgroundMaterial): void;
  setBackgroundColor(color: string): void;
}

/** プラットフォームと有効/無効から背景材質の設定を導出する。 */
export function backdropForPlatform(
  platform: NodeJS.Platform,
  enabled: boolean,
): WindowBackdrop {
  if (platform === 'darwin') {
    return {
      vibrancy: enabled ? VIBRANCY_TYPE : null,
      backgroundMaterial: 'none',
      visualEffectState: 'active',
      supported: true,
    };
  }
  if (platform === 'win32') {
    return {
      vibrancy: null,
      backgroundMaterial: enabled ? 'acrylic' : 'none',
      visualEffectState: 'active',
      supported: true,
    };
  }
  return {
    vibrancy: null,
    backgroundMaterial: 'none',
    visualEffectState: 'active',
    supported: false,
  };
}

/** 既存ウィンドウへ背景材質を適用する（実行時トグル用）。 */
export function applyWindowBackdrop(
  win: BackdropTarget,
  platform: NodeJS.Platform,
  enabled: boolean,
): void {
  const backdrop = backdropForPlatform(platform, enabled);
  if (!backdrop.supported) return;
  if (platform === 'darwin') {
    win.setVibrancy(backdrop.vibrancy);
  } else {
    win.setBackgroundMaterial(backdrop.backgroundMaterial);
  }
  // Electron は構築時の `backgroundColor` 有無でしか WebContents 背景を自動設定
  // しないため、実行時トグルではウィンドウ背景も明示的に揃える。
  win.setBackgroundColor(
    enabled ? TRANSPARENT_BACKGROUND : FALLBACK_BACKGROUND,
  );
}
