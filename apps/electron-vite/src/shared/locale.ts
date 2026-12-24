export type Locale = 'ja' | 'en';

export const DEFAULT_LOCALE: Locale = 'en';

export const SUPPORTED_LOCALES: Locale[] = ['ja', 'en'];

export function isSupportedLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (value === 'ja' || value === 'en');
}
