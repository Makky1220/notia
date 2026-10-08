# Tech debt: backend HTTP sync test harness (2026-10-08)

Source plan: `docs/plans/active/2026-10-08-phase1-trash-restore-sync-fixes.md` (branch `feat/phase1-trash-restore-sync-fixes`)

| Debt item                                                                                                                                    | Impact                                                                                                                      | Why deferred                                                                                                    | Trigger to pay down                                                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| backend に HTTP/auth 統合テストハーネスが無く、sync ルータの HTTP ラウンドトリップ（status code・Cookie 認証・エラー応答）を自動検証できない | push/pull の wire 契約が DB レベル契約テスト（`sync.db.test.ts`）では拾えない。`sync.test.ts` は `lwwOursWins` の unit のみ | 既存ハーネスが無く新設コストが高い。purged ラウンドトリップは DB レベル契約テストを真実源として本 PR で担保した | 認証まわりを触る時、または E2E 基盤導入時に Hono `app.request` + フェイク Auth でハーネスを新設 |

## Notes

- plan の Test plan は「backend `sync.test.ts`（HTTP 経由）で purged 行の pull / push ラウンドトリップ」を挙げていたが、
  `pushChanges` / `pullChanges` は HTTP 層の直下で呼ばれる契約関数であり、DB レベル実 SQL テストで同じ経路を検証している。
- self-review report: `docs/reports/self-review-2026-10-08-phase1-trash-restore-sync-fixes.md`
