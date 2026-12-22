export type OsThemeId = 'default-dark' | 'default-light';

/** OSの外観モードに応じたデフォルトテーマIDを返す。 */
export function getOsThemeId(): OsThemeId {
  if (typeof window === 'undefined' || typeof window.matchMedia === 'undefined') {
    return 'default-dark';
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches
    ? 'default-dark'
    : 'default-light';
}

/** OSの外観モード変更を監視する。 */
export function observeOsTheme(
  onChange: (themeId: OsThemeId) => void,
): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia === 'undefined') {
    return () => {};
  }
  const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const handler = () => onChange(getOsThemeId());
  mediaQuery.addEventListener('change', handler);
  return () => mediaQuery.removeEventListener('change', handler);
}
