# Self-review report: 言語アイコンを simple-icons ロゴに置き換え（背景チップ・ラベルなし）

- Date: 2026-10-19
- Plan: `docs/plans/active/2026-10-14-code-block-language-support.md`
- Reviewer: big-pickle（opencode、メインコンテキスト inline fallback）
- Scope: `origin/main...HEAD`（24 files / +505 −246、うち約250行は既存 oxfmt ドリフトの整形）

## Evidence reviewed

- `git diff origin/main...HEAD`（`package.json`, `pnpm-lock.yaml`, `README.md`, 計画 doc,
  `LanguageBadge.tsx`, `CodeBlock.stories.tsx`, `LanguageBadge.stories.tsx`,
  `language-icons.ts` / `.test.ts`, `code-language.ts` / `.test.ts`）
- ビルド出力 CSS（Tailwind の arbitrary value が `color: color-mix(in srgb, …)` を
  `@supports` 付きで正しく出ることを grep で確認）
- Playwright 実描画チェック（3 テーマ × 38 = 114 件）と 9 テーマ分のコントラスト数値計算
- `docs/evidence/verify-2026-10-19-090949.log`, `docs/evidence/test-2026-10-19-language-icons.log`

## Findings

| Severity | Area      | Finding                                                                                                                                                                | Evidence                                    | Status                                                                                                                 |
| -------- | --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| MEDIUM   | UX / a11y | 言語名ラベルを廃止した後、ロゴには `<title>` ツールチップがあるがモノグラム側（Java / C# / Shell / SQL / INI / Diff / 未知言語）には無く、言語名が視覚的に確認できない | `LanguageBadge.tsx`（自己レビュー中に発見） | **修正済み**: モノグラムの span に `title={language.label}` を追加。実描画チェックで21件すべてのツールチップ有無を検証 |
| LOW      | docs      | コメントがチップ前提の語彙（"monogram badge"）のまま                                                                                                                   | `language-icons.ts:38`                      | **修正済み**: "monogram text" に更新                                                                                   |
| LOW      | a11y      | アクセブルネームの与え方が不統一（ロゴ = svg `<title>`、モノグラム = `sr-only` テキスト）                                                                              | `LanguageBadge.tsx`                         | 許容。svg は `<title>`、テキストは `sr-only` がそれぞれの正規表現                                                      |
| INFO     | deps      | `latest` タグの `vitest` 5.0.4→5.0.5 / `playwright` 1.64.0→1.64.1 が lockfile で再解決                                                                                 | `pnpm-lock.yaml`                            | 全テスト通過。タグ由来の自動更新で害なし                                                                               |
| INFO     | theming   | `color-mix` 非対応環境では `@supports` ガードにより色指定が無効化され、継承テキスト色にフォールバック                                                                  | ビルド出力 CSS                              | 許容（最低限もとの `text-app-text-primary` 相当に見える）                                                              |
| INFO     | security  | ロゴパスは simple-icons の静的データを `d` 属性に流すのみ。生 HTML 注入なし、`dangerouslySetInnerHTML` なし、秘密情報なし                                              | `LanguageBadge.tsx`                         | 対応不要                                                                                                               |

## Checks performed

- デバッグ残骸（`console.log` / `TODO` / コメントアウト）なし
- 未使用シンボルなし（チップ前提の `LANGUAGE_BADGE_COLOR` / `badgeTextColor` / `contrastAgainstWhite` は削除済み）
- 言語ごとの `color` データは `code-language.ts` から完全に削除（残存数 0 をスクリプトで確認）
- バンドル差分 +48KB（simple-icons は devDependencies、必要な31アイコンのみ tree-shake され 15372→15420KB）
- Conventional Commits を7件すべて遵守（`scripts/commit-msg-guard.sh` 経由で毎回検証）

## Verdict

- CRITICAL / HIGH の指摘なし。MEDIUM 1件は自己レビュー中に検出し修正済み（追跡不要）
- Merge: 可
