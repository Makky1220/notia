# Verify report: 言語アイコンを simple-icons ロゴに置き換え（背景チップ・ラベルなし）

- Date: 2026-10-19
- Plan: `docs/plans/active/2026-10-14-code-block-language-support.md`
- Verifier: big-pickle（opencode）
- Scope: `origin/main...HEAD`
- Evidence: `docs/evidence/verify-2026-10-19-090949.log`（直近）、`verify-2026-10-18-111947.log` / `verify-2026-10-18-223117.log` / `verify-2026-10-18-224150.log`（過程）

## Spec compliance（今回の3要件 + 継続要件）

| Acceptance criterion                                                    | Status   | Evidence                                                                                                                                                                                                                             |
| ----------------------------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| プレビューコードブロックの言語名ラベルを消す                            | verified | `LanguageBadge.tsx` はロゴ / モノグラムしか描画しない。実描画チェックでロゴ93件すべて `visibleText == 0` を確認（言語名は `<title>` / `sr-only` のみ）                                                                               |
| アイコンの背景（チップ）を消す                                          | verified | 実描画114件すべて `background-color: rgba(0, 0, 0, 0)`。ソースに `backgroundColor` 指定なし。言語ごとの `color` データも `code-language.ts` から削除済み（残存0件）                                                                  |
| アイコンの色を変える（テーマテキスト色に追従、さらに暗め）              | verified | ロゴは `color-mix(in srgb, var(--app-text-primary) 80%, #000)`。実測: ダーク `#f5f5f7`→`#c4c4c6`、ライト `#1d1d1f`→`#171719`。ビルド出力CSSに `color: color-mix(...)` が `@supports` 付きで存在                                      |
| ロゴのない言語はモノグラムでフォールバック                              | verified | 31ロゴ + 7モノグラム（`java` `csharp` `shell` `sql` `ini` `diff` `text`）を実描画で確認。未知言語も同挙動                                                                                                                            |
| 言語名は支援技術・ツールチップで利用可能                                | verified | ロゴは `<title>`、モノグラムは `title` 属性 + `sr-only`。114件すべてで存在をチェック、欠落0                                                                                                                                          |
| `mermaid` は図として描画、言語指定なし / インラインコードにヘッダーなし | verified | `CodeBlock.tsx` は未変更（既存挙動維持）。既存ストーリーテスト通過                                                                                                                                                                   |
| 同梱9テーマでコントラスト確保                                           | verified | ロゴ（非テキスト・3:1基準）最悪 **3.24:1**（solarized-dark）。モノグラム（テキスト・4.5:1基準）は `text-app-text-primary` のまま最悪 **4.86:1**。実描画ではダーク 8.78:1 / ライト 16.82:1 / light 15.20:1、モノグラム 13.74〜14.04:1 |
| `pnpm run lint` / `typecheck` / `format:check` / `test` が通る          | verified | 4コマンドすべて RC=0（`test` は 371/371）                                                                                                                                                                                            |
| `pnpm run build` / `pnpm run build-storybook` が通る                    | verified | 両方 RC=0。`out/renderer` 15420KB（simple-icons 追加前比 +48KB）                                                                                                                                                                     |

## Static analysis

| Command                                    | Result      | Notes                                             |
| ------------------------------------------ | ----------- | ------------------------------------------------- |
| `./scripts/run-verify.sh`                  | PASS (RC=0) | `docs/evidence/verify-2026-10-19-090949.log`      |
| `pnpm run lint`                            | PASS        | oxlint、警告もなし                                |
| `pnpm run typecheck`                       | PASS        | tsc --noEmit                                      |
| `pnpm run format:check`                    | PASS        | oxfmt clean（既存ドリフトは別コミットで整形済み） |
| `pnpm exec vitest run --project storybook` | PASS        | 21 files / 117 tests                              |
| `pnpm run build`                           | PASS        | electron-vite build                               |
| `pnpm run build-storybook`                 | PASS        | —                                                 |

## Rendered verification（Playwright, 3 テーマ × 38 = 114 件）

| Theme         | Kind     | Glyph     | On        | Contrast |
| ------------- | -------- | --------- | --------- | -------- |
| default-dark  | logo     | `#c4c4c6` | `#252528` | 8.78:1   |
| default-dark  | monogram | `#f5f5f7` | `#252528` | 14.04:1  |
| default-light | logo     | `#171719` | `#f6f8fa` | 16.82:1  |
| default-light | monogram | `#1d1d1f` | `#f6f8fa` | 15.81:1  |
| light         | logo     | `#18212f` | `#f6f8fa` | 15.20:1  |
| light         | monogram | `#1e293b` | `#f6f8fa` | 13.74:1  |

検査項目: 背景なし / 見出しラベルなし / ロゴ bbox ≥8×8 / svg 16×16 / `<title>` とツールチップの有無 / コントラスト。**problems: none**。

## Verdict

- **PASS**（承認可）。未検証は Electron アプリ本体での目視のみ（Storybook と実描画チェックで代替）。
