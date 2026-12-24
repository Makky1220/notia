import type { Locale } from '#shared/locale';

type Dictionary = Record<string, unknown>;

/**
 * 簡易 i18n ユーティリティ。
 * ドット区切りのキーで辞書から翻訳文を取得する。キーが見つからない場合は
 * キー自体をフォールバックとして返す。
 */
export function createTranslator(locale: Locale, dict: Dictionary) {
  const resolve = (
    key: string,
    values?: Record<string, string | number>,
  ): string => {
    let cursor: unknown = dict;
    for (const segment of key.split('.')) {
      if (
        typeof cursor !== 'object' ||
        cursor === null ||
        !(segment in cursor)
      ) {
        return key;
      }
      cursor = (cursor as Record<string, unknown>)[segment];
    }
    let text = typeof cursor === 'string' ? cursor : key;
    if (values) {
      for (const [k, v] of Object.entries(values)) {
        text = text.replace(new RegExp(`{{${k}}}`, 'g'), String(v));
      }
    }
    return text;
  };

  return { t: resolve, locale };
}
