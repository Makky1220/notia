# Smoke Report: qa 座席 smoke1 ゲート実行

- Date: 2026-08-24
- Seat: smoke1 (role: qa, org: note-app, team: ralph-note-app)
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
- 根拠: ワーキングツリーの変更が docs 配下の未追跡ファイル 2 件のみ
  (`?? docs/reports/smoke-2026-08-24-smoke1.md` /
  `?? docs/reports/smoke-2026-08-24-smoke2.md`)で、コード変更がないため。
- 備考: 本レポートは同一座席による再実行(初回 evidence 11:13 UTC →
  再実行 11:15 UTC)の結果で更新済み。判定は `docs_only` で不変。
  挙動はいずれもゲートの仕様通り。

## Root cause

失敗なし。ただし「pass」は**チェック 0 件実行による trivial pass** です。
changed スコープ既定の下では docs のみの変更では言語検証が走らない、という
決定論的な仕様通りの挙動であり、異常ではありません。

## 所見 (スコープ外の観察として lead へ報告)

- 変更が docs のみの場合も実質的な検証を行いたい場合、
  `RALPH_VERIFY_SCOPE=full ./scripts/run-test.sh` のフル実行が可能。
  本座席の指示は上記 2 コマンドの実行のため、フル実行は未実施。
- 他座席の成果物と思われる未追跡ファイル
  `docs/reports/smoke-2026-08-24-smoke2.md` がワーキングツリーに残存中。
  コミット要否は lead の判断事項。

## メッセージング経路の所見 (BLOCKED 相当)

RESULT を agmsg チーム `ralph-note-app` 経由で lead へ送信しようとしたが、
配達の検証ができない:

| 手順 | コマンド                                             | 結果                                                                                                                                                       |
| ---- | ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1    | `team.sh ralph-note-app`                             | `Team not found`                                                                                                                                           |
| 2    | `team-list.sh --json --scope all`                    | 一覧に `ralph-note-app` なし (類似: `ralph-note-app-ai` のみ)                                                                                              |
| 3    | `send.sh ralph-note-app smoke1 lead ... --force`     | `Sent to lead in team ralph-note-app` (exit 0)                                                                                                             |
| 4    | `team.sh ralph-note-app` (再確認)                    | `Team not found`                                                                                                                                           |
| 5    | `history.sh ralph-note-app`                          | `No message history.`                                                                                                                                      |
| 6    | `history.sh ralph-note-app` (再実行座席による再確認) | RESULT 形式のメッセージ 1 件を表示 (`2026-08-24T11:15:28Z` smoke1 → lead, TASK_ID: t-smoke1)。手順 3 の `--force` 送信が DB に書き込んだ孤児レコードと推定 |
| 7    | `send.sh ... --force` なし                           | `Error: team 'ralph-note-app' has no registered agents — cannot send as from 'smoke1'` (exit 1)                                                            |

- Root cause(推定ではなく manifest からの決定論的事実):
  `.harness/state/org/manifest.jsonl` によれば org `note-app` の smoke1 /
  smoke2 座席はいずれも agmsg 参加ステップ以前に `herdr: timed out`
  でスポーン失敗しており、`agmsg_lead_joined` イベントが一度も記録されて
  いない。したがって受信側 lead が存在しないまま `--force` 送信のみが
  exit 0 を返した状態で、メッセージの着地点を確認できない。
- 補足: 手順 7 の通り、検証をバイパスしない正規の送信は確定的に拒否される
  (登録エージェントなし)。typed protocol 上 valid な RESULT でも着地点が
  存在しないため、本座席からの追加送信は行わない(重複孤児レコードの
  混入防止)。
- 影響: ゲート結果自体は pass だが、レポート契約上の「lead への RESULT
  返信」は**配達未検証**。本レポートファイルを代替のエビデンスとする。

## Evidence

- 再実行 (11:15 UTC): `docs/evidence/verify-2026-08-24-111527.log` (static) /
  `docs/evidence/verify-2026-08-24-111530.log` (test)
- 初回実行 (11:13 UTC): `docs/evidence/verify-2026-08-24-111340.log` (static) /
  `docs/evidence/verify-2026-08-24-111344.log` (test)
- スポーン失敗の記録: `.harness/state/org/manifest.jsonl`
  (`spawn_failed` @ 10:58:45Z smoke1 / @ 11:04:54Z smoke2)

## Verdict

PASS(ただし実行チェック数 0 の trivial pass)/ メッセージング経路は
配達未検証のため lead 宛 RESULT の代替配達をユーザ経由で要請
