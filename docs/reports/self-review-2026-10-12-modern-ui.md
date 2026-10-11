# Self-review report: macOS ネイティブ風 UI モダン化

- Date: 2026-10-12
- Plan: `docs/plans/active/2026-10-12-modern-ui.md`
- Reviewer: Big Pickle (opencode, メインコンテキスト)
- Scope: `feat/modern-ui` の `main..HEAD`（WIP 修復 + 配色 + レイアウト + エディタ/プレビュー + README）
- Evidence: `docs/evidence/verify-2026-10-11-224402.log`（untracked）

## Evidence reviewed

- `git diff main...HEAD`（21 files / +400 −151）
- 主要: `src/renderer/src/index.css`（`@theme` / `@layer base` 復元とトークン刷新）、
  `plugins/theme-defaults/default-{dark,light}/`、`App.tsx`（sidebar 幅 state）、
  `layout/NoteSidebar/NoteSidebar.tsx`（リサイズ）、`layout/Header/Header.tsx`（タブ）、
  `ui/Button/Button.tsx`、`ui/ContextMenu/`、`settings/SettingsModal/`、
  `editor/editor-theme.ts`、`styles/preview.css`、`src/main/index.ts`

## Findings

| Severity | Area  | Finding                                                                                                    | Evidence            | Recommendation                   |
| -------- | ----- | ---------------------------------------------------------------------------------------------------------- | ------------------- | -------------------------------- |
| MEDIUM   | a11y  | `Button` の `focus-visible:ring-offset-2` にオフセット色が未指定で、Tailwind v4 既定の白いリング隙間が出る | 差分 / 自己レビュー | 修正済み（offest を撤去）        |
| LOW      | style | `Button` の focus/disabled クラスが variant と size で重複し、リング色が size 側で上書きされる             | 差分                | 修正済み（base に集約）          |
| LOW      | theme | 同梱の他テーマ（nord 等）は新トークン未定義だが、`:root` の `var()` フォールバックで破綻しないことを確認   | index.css / runtime | 追跡不要                         |
| LOW      | misc  | `format:check` は 2026-10-04 slash-command 系 docs 等の既存 drift で赤。本レンジのファイルは整形済み       | `oxfmt --check`     | 追跡任意（既存 debt、CI 対象外） |

## Positive notes

- 破壊の根因（`@theme` 削除で `*-app-*` ユーティリティが未生成）を特定し、WIP を捨てずに修復。生成 CSS で復旧を確認。
- 新トークンは既存トークンの `var()` 参照に留め、トークン契約と他テーマ互換を維持。
- サイドバー幅はセッション state のみで、設定モデル/IPC に手を入れていない（要件どおり）。
- 変更は UI 層に閉じ、テスト 237 件が変更なしで通過。

## Coverage gaps

- Electron 実機での目視確認（テーマ切替・ライト/ダーク・トラフィックライト位置・リサイズ操作感）は未実施。コードと Storybook ビルドでの確認に留まる。
- Storybook interaction test（`--project storybook`）はブラウザを要するため未実行。
- Windows / Linux での実機確認は未実施（CSS のみで完結する想定）。

## Recommendation

- Merge: 可（CRITICAL / HIGH なし、MEDIUM は修正済み）
- Follow-ups (任意): 実機での目視確認、`docs/plans/active/2026-09-29-untitled-note-title-focus.md` の扱い整理。
