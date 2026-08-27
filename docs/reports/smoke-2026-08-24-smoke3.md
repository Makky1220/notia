# Smoke Report: qa 座席 smoke3 ゲート実行

- Date: 2026-08-24
- Seat: smoke3 (role: qa, org: note-app, team: ralph-note-app)
- Scope: smoke test

## 実行コマンドと結果

| Gate                             | 結果          | Mode   | Scope               | 実行チェック数 |
| -------------------------------- | ------------- | ------ | ------------------- | -------------- |
| `./scripts/run-static-verify.sh` | pass (exit 0) | static | changed (docs_only) | 0              |
| `./scripts/run-test.sh`          | pass (exit 0) | test   | changed (docs_only) | 0              |

## 詳細

両ゲートとも `RALPH_VERIFY_SCOPE=changed`(既定値)で実行され、
`scripts/detect-changed-languages.sh` が `docs_only` を返したため、
言語パックが 1 件も選択・実行されませんでした。

- スクリプト出力: `==> Language scope: changed (docs_only)` /
  `==> Language packs selected: none`
- 根拠: ワーキングツリーの差分が `docs/reports/smoke1.md` / `smoke2.md`
  の untracked レポートのみ(docs 配下)のため。ゲートの仕様通りの
  挙動であり、異常ではない。

## Root cause

失敗なし。ただし「pass」は**チェック 0 件実行による trivial pass** です。

## 所見 (スコープ外の観察として lead へ報告)

- 実質的な検証が必要な場合は
  `RALPH_VERIFY_SCOPE=full ./scripts/run-static-verify.sh` /
  `RALPH_VERIFY_SCOPE=full ./scripts/run-test.sh` のフル実行が可能。
  本座席の指示は既定コマンド実行のため、フル実行は未実施。

## Evidence

- `docs/evidence/verify-2026-08-24-112522.log` (static)
- `docs/evidence/verify-2026-08-24-112525.log` (test)

## Verdict

PASS(ただし実行チェック数 0 の trivial pass)
