# Self-review report: 単一パッケージ化リファクタと cross-review 指摘対応

- Date: 2026-10-11
- Plan: N/A（オペレーター主導のアドホック作業。`docs/plans/active/` に本件の plan なし）
- Reviewer: Big Pickle (opencode, メインコンテキスト)
- Scope: `refactor/single-package` の `main..HEAD`（`c4f548d` 単一パッケージ化 + `26957ea` cross-review 対応 + `32a0f7c` 再レビューレポート）
- Evidence: `docs/evidence/verify-2026-10-11-single-package.log`

## Evidence reviewed

- `git diff main...HEAD`（モノレポ廃止、`apps/desktop/*` → リポジトリ直下、`packages/keymap` → `src/shared/keymap`）
- 変更ファイル: `package.json`, `electron-builder.yml`, `electron.vite.config.ts`, `vitest.config.ts`,
  `.storybook/main.ts`, `tsconfig.node.json`, `tsconfig.web.json`, `scripts/detect-changed-languages.sh`,
  `packs/languages/typescript/verify.sh`, `src/shared/**`, `docs/**`, `README.md`, `AGENTS.md`
- 削除: `pnpm-workspace.yaml`, `turbo.json`, `apps/backend/`, `packages/sync-contract/`, `backend/`
- レポート: `docs/reports/cross-review-2026-10-11-single-package.md`,
  `docs/reports/cross-review-rereview-2026-10-11-single-package.md`

## Findings

| Severity   | Area | Finding                                                                                                                        | Evidence       | Recommendation                                                     |
| ---------- | ---- | ------------------------------------------------------------------------------------------------------------------------------ | -------------- | ------------------------------------------------------------------ |
| —          | —    | CRITICAL / HIGH なし                                                                                                           | 差分レビュー   | —                                                                  |
| LOW (任意) | test | `src/shared/alias-wiring.test.ts:20-24` は `toContain('#shared')` の存在確認のみ。「解決先が `src/shared` か」までは検証しない | 再レビュー L-a | 追跡任意。`#shared/keymap` の解決スモークへ強化余地                |
| LOW (任意) | docs | `package.json` の `pnpm.onlyBuiltDependencies` の根拠コメント（旧 `pnpm-workspace.yaml`）は未復元                              | 再レビュー L-b | 追跡任意。理由は `docs/research/approach-comparison.md` に記録済み |

## Positive notes

- 命名・構成は既存の `#renderer` / `#preload` エイリアス規約と整合。境界（main / preload / renderer / shared）は明確。
- `src` の実ロジック変更は import 置換とコメントのみ。挙動変更を持ち込んでいない。
- デッドコード（`workerd`、`turbo` 依存、廃止 backend）を残さず、ハーネス側 (`verify.sh` / `detect-changed-languages.sh`) も単一パッケージ前提に揃えた。
- レビュー往復で、同梱範囲・root 判定・エイリアス配線の 3 点にテスト/計測可能な根拠（asar 走査・一時ツリー・unit テスト）を付けた。

## Coverage gaps

- 本変更はハーネス/ビルド構成が中心で、アプリ実行時挙動に踏み込む変更はない。Electron 実機起動の手動確認は未実施。
- Storybook の interaction test（`--project storybook`）は本レンジで再実行していない（差分に story 変更なし）。
- `format:check` は 5 件の pre-existing drift（2026-10-04 slash-command 系 4 件 + `useCodeMirror.ts`）で赤のまま。本レンジ由来ではなく、CI の verify pack は `format:check` を含まない。

## Recommendation

- Merge: 可（cross-review 再レビューで HIGH 0 / MEDIUM 0、レビュアー推奨「対応不要でマージ可」）
- Follow-ups: L-a（配線テスト強化）と L-b（pnpm 設定の根拠コメント）は任意。必要なら別途。
