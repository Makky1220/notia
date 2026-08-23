# Walkthrough: gemoji shortcode completion

- Date: 2026-08-23
- PR: https://github.com/Makky1220/note-app-desktop/pull/1
- Diff size: 86 files, +1164 / -446(うち機能コードは約 +175 行、残りは harness 採用コミット 90469e2 の oxlint/oxfmt 適用とドキュメント)

## Review guide

大きい diff に見えるが実質は 3 種類:

1. **機能本体(要レビュー)** — コミット `3d69b38` `56198b3` `8c40d21` `14e5478`
   - `src/renderer/src/lib/emoji-completion.ts`(新規 58 行): 補完候補構築・フィルタ・ランキング
   - `src/renderer/src/hooks/useCodeMirror.ts`(+3): autocompletion 配線
   - `src/renderer/src/components/editor/editor-theme.ts`(+22): tooltip テーマ
   - `src/renderer/src/components/editor/Preview.tsx`(2 行移動): remarkGemoji を sanitize 前へ
   - `Editor.stories.tsx` / `Preview.stories.tsx`: E2E play テスト 3 本
   - `package.json` / `pnpm-lock.yaml`: 依存明示化

2. **フォーマット専用(読み飛ばし可)** — コミット `b6942cb`: ralph ハーネス採用時の未整形ファイル 73 件へ oxfmt 適行。差分は空白/クォート/カンマのみ。

3. **ドキュメント** — spec・plan・reports(`5b65d39` `f901804` `174d69f` `1e3a53a` `2cd0b5e` `6565bf8`)。

## Key decisions

| Decision                                      | Rationale                                                                                                  |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| remarkGemoji を rehypeSanitize の前に配置     | unified 慣例(mdast 内で変換)。副作用としてインラインコード内ショートコードがリテラル保持に変わる(仕様通り) |
| `autocompletion({ override })` で単一ソース化 | spec 決定「補完は gemoji のみ」                                                                            |
| 候補ランキング: 前方一致→短さ→辞書順          | `:thu` → `:thumbsup:` が既定選択になることをテストで保証                                                   |
| テストは vitest/browser 実入力                | storybook/test シムでは CM6 ポップアップが制御不能なため                                                   |

## Evidence

- Storybook vitest: 62/62 passed
- run-static-verify.sh: exit 0(lint/format/tsc/build)
