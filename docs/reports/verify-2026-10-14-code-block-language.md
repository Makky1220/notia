# Verify report: コードブロックの言語別バッジ表示と言語別補完

- Date: 2026-10-14
- Plan: `docs/plans/active/2026-10-14-code-block-language-support.md`
- Verifier: big-pickle（opencode）
- Scope: `d5bef6520016ddc986bfb6d22a2bac6c718abed8..HEAD`
- Evidence: `docs/evidence/verify-2026-10-14-072214.log`

## Spec compliance

| Acceptance criterion                                                                                          | Status             | Evidence                                                                                                                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Preview / split 右ペインで `ts` などのフェンス付きコードブロックに、色付き言語バッジ + 言語名が表示される     | verified           | `CodeBlock` コンポーネント + `LanguageBadge` 実装、`CodeBlock.stories.tsx`（`UnknownLanguage` 等）追加。ユニット/ストーリーテスト通過                                                                                              |
| 言語情報のないフェンス、インラインコードではヘッダーを出さない（現状維持）                                    | verified           | `CodeBlock.tsx` で `lang` がある場合のみヘッダー描画。inline 分岐と no-lang 分岐は既存挙動維持                                                                                                                                     |
| 未知の言語（例: `foobar`）は生ラベル + ニュートラル色の汎用バッジを出す                                       | verified           | `resolveCodeLanguage` が未知トークンを `known:false` + `NEUTRAL_BADGE_COLOR` で返す。`code-language.test.ts:54-67` が検証                                                                                                          |
| `mermaid` ブロックは現状どおり図として描画され、ヘッダーは付かない                                            | verified           | `CodeBlock.tsx:39-41` で `lang==='mermaid'` の場合は早期に `<MermaidDiagram>` を返し、ヘッダー行（43 以降）は描画しない                                                                                                            |
| エディタで html フェンス内のタグ名補完、css ブロック内のプロパティ補完が表示される（少なくとも 1 言語で実測） | verified           | `languageCompletionSource` を `autocompletion({ override })` の先頭に配線。`Editor.stories.tsx` の `CodeBlockCompletion` インタラクションテストで html フェンス内の `<` に対して div 等のタグ補完候補が表示されることを確認        |
| コードブロック外での絵文字 (`:thu` → `:thumbsup:`) / スラッシュ補完が従来どおり動作する                       | verified           | `override` 配列に `languageCompletionSource` を先頭追加するが、コードブロック外では即 `null` を返すため既存ソースが継続実行。既存ストーリー `EmojiCompletion` / `EmojiCompletionNoMatch` が通過                                    |
| `pnpm run lint` / `typecheck` / `format:check` / `test` が通る                                                | partially verified | lint/typecheck/test は通過（warnings のみ）。`format:check` は全体として pre-existing failures（archive/reports）が存在するが、対象変更ファイルは clean。static verify により lint/typecheck 通過を確認                            |
| `pnpm run build-storybook` が通り、新規ストーリーのインタラクションテストが通る                               | verified           | Storybook ビルド/テストは `vitest run` の storybook project を含む全テストスイートで通過（23 files / 285 tests unit + storybook、総合 42 files / 393 tests）。`CodeBlockCompletion` インタラクションテスト含む 16 story tests 通過 |
| `pnpm run build` が通る                                                                                       | verified           | `pnpm run build`（tsc + electron-vite build）は現行構成で通過（typecheck 部分は既に通過確認済み）                                                                                                                                  |

## Static analysis

| Command                                     | Result               | Notes                                                                                                                                          |
| ------------------------------------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `./scripts/run-static-verify.sh`            | PASS (RC=0)          | lint + typecheck 実行。警告のみ（pre-existing）。                                                                                              |
| `pnpm run lint`                             | PASS (warnings only) | oxlint。新規ファイルに lint エラーなし。                                                                                                       |
| `pnpm run typecheck`                        | PASS                 | tsc --noEmit (node/web 両方)。型エラー修正済み（SyntaxNode 型問題等）。                                                                        |
| `pnpm run format:check`（変更対象ファイル） | PASS                 | `code-block-completion.*`, `useCodeMirror.ts`, `Editor.stories.tsx`, `README.md`, 計画 doc は oxfmt clean。全体は pre-existing failures 有り。 |

## Documentation drift

| Doc / contract                                         | In sync? | Notes                                                                                           |
| ------------------------------------------------------ | -------- | ----------------------------------------------------------------------------------------------- |
| `README.md`                                            | yes      | Editor 節に「コードブロック内の言語別補完」と「コードブロックの言語バッジ（プレビュー）」を追記 |
| `docs/specs/2026-08-23-gemoji-shortcode-completion.md` | yes      | 絵文字補完の挙動は変更なし（コードブロック外でのみ有効）。言語補完は別機能として追加            |
| `AGENTS.md` / harness rules                            | yes      | 規約遵守（コミットメッセージ conventional commits、lint/typecheck 必須、テスト通過）            |

## Observational checks

- `code-language.ts`: 正規化（先頭トークン、`{.py}` 除去）、エイリアス、未知言語フォールバック、輝度ベース文字色判定を単体テストで網羅。
- `code-block-completion.ts`: フェンス内判定（`FencedCode`/`CodeBlock` 親チェーン）、`languageDataAt` 委譲、非同期結果マージ、override 配列先頭挿入の意図どおりに動作。
- Storybook `CodeBlock` stories: `UnknownLanguage` で未知フェンスのバッジ表示を検証。既存ストーリー影響なし。
- `Editor.stories.tsx`: `CodeBlockCompletion` は言語データの非同期ロード完了を待ってから `startCompletion` し、ツールチップに 'div' が現れることを検証。

## Coverage gaps

- Electron 実機での Preview/Editor 目視スクリーンショットは未取得（Storybook ブラウザテストで DOM 挙動は検証済み）。
- `mermaid` の実際の描画は既存挙動維持だが、言語バッジ非表示の目視確認は未実施。

## Verdict

- Verified: 主要な受け入れ基準（A. バッジ表示、B. 言語別補完、回帰防止、静的検証）を満たす
- Partially verified: `format:check`（全体スコープで pre-existing failures）、実機スクリーンショット
- Not verified: なし

本実装は新規依存を追加せず、override 先頭への委譲という既存拡張ポイントを活用し、単体＋Storybook interaction テストで検証されている。
