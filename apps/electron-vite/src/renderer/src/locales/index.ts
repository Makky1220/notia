import type { Locale } from '#shared/locale';
import { en } from './en';
import { ja } from './ja';

export const LOCALES: Record<Locale, Record<string, unknown>> = {
  en,
  ja,
};

export function getDictionary(locale: Locale): Record<string, unknown> {
  return LOCALES[locale] ?? LOCALES.en;
}
