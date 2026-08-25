# Test report: settings-json store

- Date: 2026-08-25
- Plan: docs/plans/active/2026-08-25-settings-json.md(Test plan 参照)
- Tester: lead session(inline — tester サブエージェントが本 CLI に存在しないため。既知制約)
- Evidence: docs/evidence/test-2026-08-24-settings-json.log(vitest 生出力)/
  docs/evidence/settings-e2e-probe-2026-08-24.log(E2E プローブ生出力)

## Test execution

| Suite                                        | Command                                                                | Result                                                                                                |
| -------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| ./scripts/run-test.sh                        | run-test.sh                                                            | プロジェクトに `test` script 未定義のため静的検証のみ実施(既知の tech-debt)。代替として以下を直接実行 |
| Storybook vitest(browser, chromium headless) | `pnpm exec vitest run --project storybook`                             | **17 files / 62 tests 全パス(exit 0)**                                                                |
| Electron E2E プローブ(実アプリ 3 起動)       | `node --experimental-strip-types docs/evidence/settings-e2e-probe.mts` | **PHASE1/2/3 全パス(exit 0、2 回連続で再現)**                                                         |

## Category results

- Normal path: passing — IPC ラウンドトリップ・部分更新マージ・再起動復元(PHASE2)、
  localStorage→settings.json シード(PHASE1)
- Error path: passing — 不正 JSON の .bak 退避+デフォルト再作成(PHASE3)、
  無効値のサニタイズ(unit プローブ: 型不一致 themeId/size/配列混在)、
  ファイル不存在時の null 応答
- Regression: passing — SettingsModal.stories 等 62 テストが registry/fonts 変更後も全維持

## Failure analysis

失敗なし。なお開発中に E2E プローブ自体の不安定性を 2 件発見し修正済み:
(1) 起動間の localStorage LevelDB フラッシュ依存 → 同一セッション reload 方式へ変更
(2) 実在しない notesFolder をシードするとアプリが正しく自動クリアするため
実在ディレクトリを使用するよう変更(アプリ挙動は旧実装踏襲であり正常)

## Skipped

なし(main プロセス unit テストはランナー未整備のため「未実施」。tech-debt
2026-08-25-settings-json-store.md に記録済み)

## Gaps

- src/main/settings.ts 純関部(merge/sanitize)の常設 unit テスト未整備
  (今回のプローブは場当たり的実行。test script 接続時に移行すること)

## Verdict

**pass** — PR 作成ゲート満たす。
