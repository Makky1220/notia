export interface BuiltinTemplate {
  name: string;
  filename: string;
  content: string;
}

/** 組込みテンプレート一覧 */
export const BUILTIN_TEMPLATES: BuiltinTemplate[] = [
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

/** 名前で組込みテンプレートを検索する */
export function getBuiltinTemplate(
  filename: string,
): BuiltinTemplate | undefined {
  return BUILTIN_TEMPLATES.find((t) => t.filename === filename);
}
