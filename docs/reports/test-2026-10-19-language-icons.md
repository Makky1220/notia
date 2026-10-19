# Test report: 言語アイコンを simple-icons ロゴに置き換え（背景チップ・ラベルなし）

- Date: 2026-10-19
- Plan: `docs/plans/active/2026-10-14-code-block-language-support.md`
- Tester: big-pickle（opencode）
- Scope: `origin/main...HEAD`
- Evidence: `docs/evidence/test-2026-10-19-language-icons.log`

## Test execution

| Suite / Command                            | Tests | Passed | Failed | Skipped | Duration |
| ------------------------------------------ | ----- | ------ | ------ | ------- | -------- |
| `pnpm run test`（unit）                    | 371   | 371    | 0      | 0       | ~3.9s    |
| `pnpm exec vitest run --project storybook` | 117   | 117    | 0      | 0       | ~5.4s    |
| `pnpm run lint`                            | —     | RC=0   | —      | —       | —        |
| `pnpm run typecheck`                       | —     | RC=0   | —      | —       | —        |
| `pnpm run format:check`                    | —     | RC=0   | —      | —       | —        |

合計 **488 tests / 488 passed / 0 failed**。

## Coverage highlights for this change

- `language-icons.test.ts`（24 tests 相当の内訳）: マップ31件が既知 id のみ、`title` / `path` が
  simple-icons の実データと一致、意図的なフォールバック7件（`java` `csharp` `shell` `sql`
  `ini` `diff` `text`）、共有ロゴは `scss`/`sass` と `typescript`/`tsx` のみ
- `code-language.test.ts`: 未知言語フォールバック、`color` プロパティが無いこと
  （チップ廃止の契約）、alias 大文字小文字解決
- Storybook: `LanguageBadge.stories.tsx` の `AllLanguages`（ロゴ + モノグラム混在）、
  `CodeBlock.stories.tsx` の `LanguageIcon` / `MonogramFallback`

## Failure analysis

- 失敗なし。前回（2026-10-14 時点 393 tests）からの増減は、チップ前提の
  `badgeTextColor` テスト6件削除と、`color` なし契約テスト1件追加によるもの。
- `latest` タグ由来の `vitest` 5.0.5 / `playwright` 1.64.1 への lockfile 更新を含むが、
  全スイート通過。

## Verdict

- **PASS**
