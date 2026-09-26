# Tech debt: settings.json store (2026-08-25)

| Debt item                                                                                                   | Impact                                                                      | Why deferred                                                        | Trigger to pay down                                               |
| ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `src/main/settings.ts` の merge/load/save と IPC (`read-settings` / `update-settings`) の自動テストが未整備 | 回帰は手元 E2E プローブ(docs/evidence/settings-e2e-probe.mts)でのみ検知可能 | package.json に `test` script がなくランナー未接続(2026-08-23 参照) | `test` script 追加時に vitest node プロジェクトで純関部を unit 化 |
| シード専用モジュール `src/renderer/src/lib/legacy-settings.ts` が旧 localStorage キー名を保持               | 旧キー名がソース内に残存(受入基準の唯一の例外)                              | localStorage はレンダラーからしか読めないため                       | 数バージョン後の破壊的変更で同モジュールごと削除                  |
| テーマID `default-dark` が main 側 DEFAULT_SETTINGS と renderer plugins/registry.ts に二重定義              | 片方だけ変更すると初期テーマが不整合                                        | 共有型エイリアス(#shared 等)の新設をスコープ外とした                | 設定スキーマ v2 または shared エイリアス導入時                    |

Source report: docs/plans/active/2026-08-25-settings-json.md(実装: feat/settings-json)

Update (2026-09-22, feat/keymap-customization): 最初の行の trigger は**部分解消**。
vitest に `unit` プロジェクト（node 環境、`src/**/*.test.ts`、`#shared/#renderer/#preload`
エイリアス）を追加し、`src/shared/keymap*.test.ts` / `markdown-commands.test.ts` を unit 化。
ただし `src/main/settings.ts` の merge/load/save 自体（`mergeSettings`/`mergeKeymap`）の
ユニットカバレッジと package.json の `test` script 接続は引き続き未実施。

Update (2026-09-26, feat/note-tags): 上の「`test` script 接続は未実施」は**解消**。
S1 で `package.json` に `test: vitest run --project unit --project backend` を追加し、CI
（`run-verify.sh`）も unit + backend を実行するようになった（119 tests green）。
残る未実施項目は `src/main/settings.ts` の `mergeSettings` / `mergeKeymap` のユニットカバレッジ
（`src/main/settings.test.ts` は未作成）。この 2 関数は純粋関数なので、
`scripts/run-verify.sh` が緑のままでも関数のロジック変更は CI で捕捉されない。
