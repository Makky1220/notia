import type { Locale } from '#shared/locale';

export interface BuiltinTemplate {
  name: string;
  filename: string;
  content: string;
}

/** 日本語版 組込みテンプレート一覧 */
export const BUILTIN_TEMPLATES_JA: BuiltinTemplate[] = [
  {
    name: 'プラン',
    filename: 'plan.md',
    content: `# {{title}}

## 概要

何のプランか、簡潔に記述してください。

## 関連 issue / PR

- 関連 issue: #(番号)
- 関連 PR: (URL)

## 目標（What）

-
-

## 非目標（Not goals）

-

## 設計（How）

### 変更対象ファイル

-

### 設計上の決定事項

| 項目 | 選択肢 | 理由 |
| ---- | ------ | ---- |
|      |        |      |

## 受け入れ基準（Acceptance Criteria）

- [ ]
- [ ]

## 検証方法

- [ ]
- [ ]

## リスクと緩和策

| リスク | 発生確率 | 影響 | 緩和策 |
| ------ | -------- | ---- | ------ |
|        |          |        |        |

## ロールバック手順

-

## スケジュール / 優先度

- 優先度: 高 / 中 / 低
- 着手予定:
- 完了予定:
`,
  },
  {
    name: 'バグ報告',
    filename: 'bug_report.md',
    content: `# {{title}}

## 概要

どのようなバグか、簡潔に説明してください。

## 再現手順

1. '...' を開く
2. '...' をクリックする
3. '...' を入力する
4. エラーが表示される

## 期待される動作

正常に動作する場合、どのような挙動が期待されるかを記述してください。

## 実際の動作

実際に発生した挙動を記述してください。エラーメッセージがある場合は全文を貼り付けてください。

## 環境

- OS: [例: macOS 15, Windows 11]
- アプリバージョン: [例: 0.1.0]

## スクリーンショット / ログ

該当する場合はスクリーンショットやコンソールログを貼り付けてください。

## 補足

追加でわかっていること、関連するコミットや issue などを記述してください。
`,
  },
];

/** 英語版 組込みテンプレート一覧 */
export const BUILTIN_TEMPLATES_EN: BuiltinTemplate[] = [
  {
    name: 'Plan',
    filename: 'plan.md',
    content: `# {{title}}

## Overview

Briefly describe what this plan is about.

## Related issue / PR

- Related issue: #(number)
- Related PR: (URL)

## Goals (What)

-
-

## Non-goals

-

## Design (How)

### Files to change

-

### Design decisions

| Item | Option | Reason |
| ---- | ------ | ---- |
|      |        |      |

## Acceptance Criteria

- [ ]
- [ ]

## Verification

- [ ]
- [ ]

## Risks and Mitigations

| Risk | Likelihood | Impact | Mitigation |
| ---- | ---------- | ------ | ---------- |
|      |            |        |            |

## Rollback

-

## Schedule / Priority

- Priority: High / Medium / Low
- Planned start:
- Planned completion:
`,
  },
  {
    name: 'Bug report',
    filename: 'bug_report.md',
    content: `# {{title}}

## Overview

Briefly describe the bug.

## Steps to reproduce

1. Open '...'
2. Click '...'
3. Enter '...'
4. Error is displayed

## Expected behavior

Describe what you expect to happen.

## Actual behavior

Describe what actually happened. If there is an error message, paste the full text.

## Environment

- OS: [e.g. macOS 15, Windows 11]
- App version: [e.g. 0.1.0]

## Screenshots / Logs

If applicable, paste screenshots or console logs.

## Additional notes

Additional information, related commits or issues.
`,
  },
];

/** 後方互換のための既定エイリアス（日本語） */
export const BUILTIN_TEMPLATES = BUILTIN_TEMPLATES_JA;

/**
 * 指定ロケールの組込みテンプレート一覧を返す。
 */
export function getBuiltinTemplates(locale: Locale): BuiltinTemplate[] {
  return locale === 'ja' ? BUILTIN_TEMPLATES_JA : BUILTIN_TEMPLATES_EN;
}

/**
 * 名前で組込みテンプレートを検索する（ロケール別）。
 */
export function getBuiltinTemplate(
  filename: string,
  locale: Locale,
): BuiltinTemplate | undefined {
  return getBuiltinTemplates(locale).find((t) => t.filename === filename);
}
