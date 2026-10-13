# `vault-service.test.ts` の fs watcher テストが並列実行時に flaky

- Date: 2026-10-13
- Source: docs/reports/self-review-2026-10-13-live-preview.md
- Related plan: docs/plans/active/2026-10-13-live-preview.md

## What

`src/main/vault/vault-service.test.ts > createVaultService > ignores .git writes` は
`vi.waitFor` でファイルシステムウォッチャの通知を待つが、`run-verify.sh` のフル並列実行
（unit プロジェクト全体）時に稀にタイムアウトする。

観測ログ:

- `docs/evidence/verify-2026-10-13-105614.log`
  - `× ignores .git writes 12037ms`
  - `AssertionError: expected [] to include 'real.md'`
- 同テストは単体実行（`vitest run --project unit src/main/vault/vault-service.test.ts`）では
  3/3 pass。ライブプレビュー変更とは無関係（`git diff` に `src/main/vault/` を含まない）。

## Impact

- フルスイート実行時に稀に赤くなり、CI 失敗の誤検知につながる（再実行で green）。
- 本変更の verify でも 1 回だけ赤くなり、再実行で pass した。

## Why deferred

インラインライブプレビュー機能のスコープ外であり、既存テストのタイミング依存。
self-review では INFO と分類。

## Trigger to pay down

次に vault watcher / `vault-service` テストを改修するとき。

## Suggested fix

- `waitOptions` のタイムアウトを延ばす、またはテスト専用に並列度を下げる。
- chokidar/`fs.watch` のイベントを `vi.waitFor` に依存せず、watcher の初回スキャン完了
  シグナルを待つ決定的な待機に置き換える。
