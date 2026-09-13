# Tech debt: settings.json store (2026-08-25)

| Debt item                                                                                                   | Impact                                                                      | Why deferred                                                        | Trigger to pay down                                               |
| ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------- |
| `src/main/settings.ts` の merge/load/save と IPC (`read-settings` / `update-settings`) の自動テストが未整備 | 回帰は手元 E2E プローブ(docs/evidence/settings-e2e-probe.mts)でのみ検知可能 | package.json に `test` script がなくランナー未接続(2026-08-23 参照) | `test` script 追加時に vitest node プロジェクトで純関部を unit 化 |

> 解決: 2026-09-13 の `fix/settings-sync-errors` で `src/main/settings.test.ts` を追加し、vitest の
> include を `src/main/**/*.test.ts` に拡大。concurrent 書き込み・破損ファイル復旧・tmp 残骸なしを
> unit 化した(report: docs/plans/active/2026-09-13-fix-settings-sync.md)。
| シード専用モジュール `src/renderer/src/lib/legacy-settings.ts` が旧 localStorage キー名を保持               | 旧キー名がソース内に残存(受入基準の唯一の例外)                              | localStorage はレンダラーからしか読めないため                       | 数バージョン後の破壊的変更で同モジュールごと削除                  |
| テーマID `default-dark` が main 側 DEFAULT_SETTINGS と renderer plugins/registry.ts に二重定義              | 片方だけ変更すると初期テーマが不整合                                        | 共有型エイリアス(#shared 等)の新設をスコープ外とした                | 設定スキーマ v2 または shared エイリアス導入時                    |

Source report: docs/plans/active/2026-08-25-settings-json.md(実装: feat/settings-json)
