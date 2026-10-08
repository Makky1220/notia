# Phase 1: 同期の安定化とゴミ箱・復元

- Status: Draft
- Owner: Big Pickle (opencode)
- Date: 2026-10-08
- Related request: 「このプロジェクトに追加すべき機能を考えて」→ Phase 1 = 技術負債解消 → ゴミ箱・復元
- Related issue: N/A
- Type: feat
- Branch: feat/phase1-trash-restore-sync-fixes

## Objective

Phase 1 として次の 3 つを一体で実装する。

1. **同期の取りこぼし解消**（`docs/tech-debt/2026-09-26-note-tags.md` の「`changes` の `LIMIT 1000` の pull 窓」）
2. **孤児 `note_tags` の解消**（同文書の「`note_tags` の孤児行」）
3. **ゴミ箱・復元・完全削除**（誤削除から取り返せる UX + サーバーまでの完全削除）

ゴミ箱は既存の `deleted_at` トombstone を UI と同期の両面で活用する。完全削除は同期契約に `purged_at` マーカーを追加し、全端末・サーバーに「消えた」を伝搬させる。汎用の変更ログ (`changes`) ベースの同期スキームを保持したまま、既存の LWW 収束性を崩さないことが設計上の最重要制約。

## Scope

1. サイドバーに 4 つ目の `trash` タブを追加（file / calendar / tags に並ぶ）。
   - ゴミ箱一覧 = `deleted_at IS NOT NULL AND purged_at IS NULL` のノート（タイトル・削除日時を表示）
   - 復元（restore）: `deleted_at` を NULL に戻し `enqueueChange` → 同期で全端末に復元が伝搬
   - 完全削除（purge）: `purged_at = now` を立て `enqueueChange` → 一覧から即消失、他の端末・サーバーも同期で消える
   - ゴミ箱を空にする（purge all）: 一覧の全ノートを purge
   - 自動削除: `deleted_at` から retention 期間（既定 30 日）を過ぎたノートを起動時 / 定期に自動 purge
2. 同期契約 `@note-app/sync-contract` に `purged_at?: number | null` を追加（5 entity すべて）。
3. サーバー（Cloudflare Workers / Turso）:
   - push で `purged_at` 付き行を受信 → 保存（行を物理削除しない）
   - 定時バッチ（`scheduled` cron）で retention 期間を過ぎた purged 行を物理削除しストレージを解放
   - 復活防止: 物理削除後も「この id は purged」の記録を保持し、古い端末からの再 push を拒否
4. デスクトップ同期:
   - `pullInternal` を **クライアント側ループ**（`changes.length === 1000` の間、`since` を `nextSeq` で再取得）に変更
   - `pushInternal` の `META_SERVER_SEQ` への `Math.max(nextSeq, serverSeq)` 適用を廃止（push はカーソルを進めない）
   - `applyRemoteRow` で `purged_at != null` の行をローカルから物理削除（note と紐づく note_tags）
5. 孤児 `note_tags`:
   - purge 時にそのノートの `note_tags` 行もまとめて purged / 削除
   - 同期適用時に「紐づく note が purged / 存在しない」`note_tags` を掃除する軽量スイープ

## Non-goals

- フォルダ単位のゴミ箱・復元。フォルダ削除は既存の再帰トombstone 化のまま。フォルダに含まれていたノートのみゴミ箱に現れる。
- ゴミ箱内での編集・プレビュー（復元 / 完全削除のみの操作 UI）。
- バージョン履歴 / 差分 UI / 文書レベルの同期取り消し（既存 Non-goals を尊重）。
- E2EE・暗号化（既存 Non-goals を尊重）。purged 行のサーバー残留は retention 後の物理削除で対応。
- サーバー保存容量の即時解放（マーカー方式のため。物理削除はバッチによる遅延解放）。
- pull サーバー側の `limit` パラメータ化（クライアントループ方式を選択済み）。

## Assumptions

- ゴミ箱 retention は既定 30 日。`settings` DB の JSON（同期される）に `trash.retentionDays` があれば上書きできる設計にする。なければ既定値。
- `purged_at` は「`deleted_at` と同時または以後」にのみ立てる。purged かつ deleted でない状態は不正とする（UI・サーバーとも）。
- push をサーバーが物理削除しない間は、purged 行はサーバーテーブルに残るが UI・同期対象からは見えない。
- デスクトップ DB の migration は既存の `SCHEMA_VERSION` + `MIGRATIONS[]` 方式（`PRAGMA user_version`）に従い、v4 で `notes.purged_at` / `note_tags.purged_at` を `ALTER TABLE ADD COLUMN` で追加する。
- Cloudflare Workers の `scheduled` ハンドラを利用可能（wrangler.toml に cron triggers を追加）。

## Affected areas

| 領域              | ファイル                                                                                 | 変更内容                                                                                   |
| ----------------- | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| 契約              | `packages/sync-contract/src/sync-types.ts`                                               | 5 entity row に `purged_at?: number \| null` 追加                                          |
| デスクトップ DB   | `apps/desktop/src/main/db/schema.ts`                                                     | `SCHEMA_VERSION` 4、`notes.purged_at` / `note_tags.purged_at` の migration                 |
| デスクトップ repo | `apps/desktop/src/main/db/repositories.ts`                                               | `listTrashedNotes` / `restoreNote` / `purgeNote` / `purgeAllTrashed` / retention sweep     |
| デスクトップ sync | `apps/desktop/src/main/sync/sync-engine.ts`                                              | pull ループ化、push のカーソル飛ばし廃止                                                   |
| デスクトップ sync | `apps/desktop/src/main/sync/sync-store.ts`                                               | `rowSnapshot` の purged_at 反映、`applyRemoteRow` の purged 物理削除、孤児 note_tags sweep |
| IPC               | `apps/desktop/src/main/index.ts`                                                         | `trash:list` / `trash:restore` / `trash:purge` ハンドラ                                    |
| preload           | `apps/desktop/src/preload/index.ts` と `index.d.ts`                                      | `listTrashedNotes` / `restoreNote` / `purgeNote`                                           |
| UI                | `apps/desktop/src/renderer/src/App.tsx`、`components/layout/NoteSidebar/NoteSidebar.tsx` | `sidebarTab: 'trash'` 追加、trash 一覧・復元・完全削除・空にする                           |
| UI（新）          | `apps/desktop/src/renderer/src/components/layout/TrashList/`                             | ゴミ箱一覧コンポーネント + stories                                                         |
| settings          | `apps/desktop/src/main/db/repositories.ts`（settings 周り）                              | `trash.retentionDays` の読取・既定                                                         |
| サーバー schema   | `apps/backend/src/schema.ts`・`apps/backend/src/db/schema.ts`                            | `notes.purged_at` / `note_tags.purged_at` カラム（既存 DB への `ALTER TABLE` も含む）      |
| サーバー sync     | `apps/backend/src/sync.ts`                                                               | purged 行の保存、purge ledger による再 push 拒否                                           |
| サーバー cron     | `apps/backend/src/index.ts`・`wrangler.toml`                                             | `scheduled` ハンドラ + cron triggers、retention 経過 purged 行の物理削除                   |
| テスト            | 両 DB の test suite / sync test / schema drift test                                      | 新機能回帰                                                                                 |

## Design decisions

### Critical fork 1: 完全削除のサーバー扱い — 「マーカー + 定期物理削除」（ユーザー選択済み）

- 候補: (a) ローカルのみ / (b) サーバー物理削除 + ledger / (c) マーカー + 定期物理削除 / (d) マーカーのみ
- **決定: (c)**。`purged_at` マーカーで全端末・サーバーに「消えた」を即時伝搬し、retention 経過後にサーバーの `scheduled` バッチで行を物理削除してストレージも解放する。
- rationale: 即時性（全端末から消える）と最終的なストレージ解放を両立。LWW 収束性を壊さないためにサーバーは行を保持し続け、物理削除は「purge ledger で id を忘れない」設計に限定。即時物理削除（選択肢 b）は古い端末の再 push による復活 issue が大きく、バッチ方式なら復活防止 ledger も小さく済む。

### Critical fork 2: pull 窓の解決 — 「クライアントでループ」（ユーザー選択済み）

- **決定**: `pullInternal` で `changes.length === 1000` の間 `since` を進めて再取得するループにする。サーバーの `limit` は変えない。
- 加えて、**取りこぼしの実因**である `pushInternal` の `META_SERVER_SEQ = Math.max(nextSeq, data.serverSeq)` を廃止する。push はカーソルを一切進めない（push 直後の自分の変更は次回 pull で LWW 再適用＝冪等）。
- rationale: pull ループだけでは「pull と push の間に他端末が書いた変更」を push 側の `serverSeq` で飛ばす事象を防げない。カーソルを進めるのは pull のみに一元化するのが最も安全で単純。

### Critical fork 3: ゴミ箱 UI — 「新しい trash タブ」（ユーザー選択済み）

- `sidebarTab` の union に `'trash'` を追加し、file / calendar / tags に並ぶ 4 つ目のタブとして実装する。

### その他の設計判断

- **purged は note と note_tags のみに対応**。folder / tag / settings には列を追加しない（ゴミ箱スコープ外。settings は常に最新 1 行で削除時は `DELETED` ハンドリング済み）。契約型には全 entity に `purged_at` を付けるが、サーバー・クライアントの列・処理は note / note_tags のみ。
  - ただし将来の拡張を見据え、契約型は全 entity 同じ扱いにする。
- **復活防止 ledger** = サーバーの `purged(entity, entity_id, purged_at)` テーブル（purge 時に upsert、再 push はこの ledger を参照して拒否 or スキップ）。物理削除後も ledger 行は残す。
- **purged 行のローカル版**: purge 後の行はローカルにも残すが `purged_at` を立て、一覧・同期対象からは弾く（`trash:list` の WHERE で除外）。これにより「ゴミ箱を空にする」後の pull 再適用でも復活しない。完全なローカル物理削除は retention sweep で行う。

## Acceptance criteria

- [ ] `changes` が 1000 件を超えるバックログを、複数回の pull で欠落なく適用できる（12xx 件 → 2 回の pull で全適用）。
- [ ] push が `META_SERVER_SEQ` を進めない（push 前後でカーソル不変。次回 pull で補完される）。
- [ ] `trash:list` が「削除済みかつ purged でない」ノートだけを返す。
- [ ] 復元で `deleted_at` が NULL になり、通常一覧に戻り、同期で他の端末にも復元が伝搬する。
- [ ] 完全削除で `purged_at` が立ち、ゴミ箱一覧から消え、同期で他端末にも「消えた」が伝搬する。
- [ ] サーバーで purged 行を受信・保存でき、retention 経過後に `scheduled` バッチで物理削除される。purged 済み id への古い端末の再 push は拒否される。
- [ ] purge したノートの `note_tags` が孤児化しない（同時に purged / 削除される）。既存の孤児行も掃除できる。
- [ ] retention 既定 30 日、`trash.retentionDays` 設定があればその値が優先される。
- [ ] ゴミ箱タブの一覧・復元・完全削除・空にする操作が UI からできる（story で確認）。
- [ ] `pnpm run lint` / `pnpm run typecheck` / `pnpm test` / `pnpm run format:check` がすべて green（storybook project の既知失敗 3 件を除き）。

## Implementation outline

1. **契約**: `sync-types.ts` に `purged_at?: number | null` を追加。全 entity の row 型・`SyncEntityRow` union を更新。sync-contract の型テストがあれば更新。
2. **デスクトップ DB schema**: `SCHEMA_VERSION = 4` に上げ、`notes` / `note_tags` に `purged_at INTEGER` を足す migration を追加。`schema.test.ts` の v4 再構築テストを更新。
3. **repo 層**: `listTrashedNotes` / `restoreNote` / `purgeNote` / `purgeAllTrashed` / `sweepExpiredTrash(retentionDays)` を実装。`restoreNote` と `purgeNote` は `enqueueChange` 後に呼び出し元（IPC）が `notifyLocalChange()`。purge は `note_tags` もまとめて処理。
4. **sync-store**: `rowSnapshot` に `purged_at` を含める。`applyRemoteRow` で `purged_at != null` なら物理削除する分岐を追加（`DELETE FROM notes`、紐づく `note_tags` も）。孤児 note_tags スイープを `applyChanges` の後 or 一定間隔で実行。
5. **sync-engine**: `pullInternal` をループ化。`pushInternal` から `META_SERVER_SEQ` 更新を除去（`data.serverSeq` は無視）。ループ上限（例: 100 ページ）を設け誤動作を防ぐ。
6. **IPC / preload**: `trash:list` / `trash:restore` / `trash:purge` を追加し、preload API + `index.d.ts` に公開。purge 系は確認ダイアログを UI 側で出す前提。
7. **UI**: `App.tsx` の `sidebarTab` に `'trash'` を追加し、`TrashList` コンポーネント（一覧・削除日時・復元・完全削除・空にするボタン）を実装。空状態 `Empty trash` 表示。`NoteSidebar` にタブボタン追加。
8. **サーバー schema**: `notes` / `note_tags` に `purged_at` を追加。既存 Turso DB にも効くよう `ALTER TABLE ... ADD COLUMN` を idempotent に（列存在チェック付き）追加。`db/schema.ts`（drizzle）と `schema.ts` の drift を一致させ、`schema.drift.test.ts` を更新。
9. **サーバー sync**: push で `purged_at` 付き行を保存 + `purged` ledger を upsert。`find` した行が purged / ledger に該当する id への再 push は拒否（またはスキップ）。LWW 判定を purged では「purged 優先」に。
10. **サーバー cron**: `scheduled` ハンドラで retention 経過した purged 行を物理削除。`wrangler.toml` に cron triggers 追加。local / test では単体テストでバッチ関数を直接検証。
11. **設定**: レンダラー / main で `trash.retentionDays` を読めるようにする（sweep は main プロセス実行）。なければ 30 既定。
12. **テスト**（下記 Test plan に沿って）を追加し、verify / smoke を実施。

## Verify plan

- Static analysis checks: `pnpm run lint`、`pnpm run typecheck`、`pnpm run format:check`
- Spec compliance criteria to confirm: Acceptance criteria 全項目
- Documentation drift to check:
  - `README.md`（機能一覧・Non-goals にゴミ箱・完全削除を追記）
  - `docs/architecture/data-model.md`（`purged_at` とゴミ箱のデータフロー、既知の制約に「purged 行は retention 後に物理削除」）
  - `docs/tech-debt/2026-09-26-note-tags.md`（2 件の debt を解決済みに更新 or 完了報告へ）
  - `packages/sync-contract` の型ドキュメントコメント
- Evidence to capture: `scripts/run-verify.sh` の出力（`docs/evidence/verify-*.log`）、backend / desktop 各 test の出力

## Test plan

- Unit tests:
  - `repositories.test.ts`: `listTrashedNotes` / `restoreNote`（deleted_at → NULL、enqueue される）/ `purgeNote`（purged_at が立つ、note_tags も処理）/ `purgeAllTrashed` / retention sweep（30 日超のみ purge）
  - `sync-store.test.ts`: `rowSnapshot` の purged_at、`applyRemoteRow` の purged 物理削除（note + note_tags）、孤児 note_tags sweep
  - `sync-engine` の pull ループ: 1000 件ちょうど / 1001 件 / 999 件のページングをモックで検証、push でカーソルが動かないこと
  - `schema.test.ts`: v4 マイグレーション（v3 → v4 で `purged_at` 列が付く）
  - backend: `sync.db.test.ts` に purged 行 push → ledger upsert → 再 push 拒否、`sweepPurgedRows` の retention 削除
- Integration tests: backend `sync.test.ts`（HTTP 経由）で purged 行の pull / push ラウンドトリップを追加。desktop 側は既存ハーネスに合わせ repo / sync-store 層中心。
- Regression tests: tag CRUD・フォルダ削除・検索・デイリーが従来通り（既存 suite 全体 green）。storybook project の既知 3 失敗以外 green。
- Edge cases:
  - purge 直後に行がローカルに残る（purged_at 有り）→ `trash:list` に出ない・通常一覧に出ない
  - 1000 件ちょうどで終わる（最終ページが空になるまで回す）
  - ループ時の例外（pull 失敗で中途半端に終わっても nextSeq は最後に適用した位置のまま）
  - retention 設定の不正値（0 以下 / 非数値）→ 既定 30 日
  - ゴミ箱を空にするだけ（他端末からの同期で新しいゴミが届く）→ sweep 対象は `deleted_at` 基準なので安全
  - 他端末で復元 → deleted_at NULL の行が同期で届き、ローカルの purged 行を上書き（LWW の範囲）
- Evidence to capture: `pnpm test`、`pnpm --filter @note-app/desktop exec vitest run --project storybook`、backend test の出力

## Risks and mitigations

| リスク                                                                       | 影響                                    | 緩和                                                                               |
| ---------------------------------------------------------------------------- | --------------------------------------- | ---------------------------------------------------------------------------------- |
| サーバー物理削除後に古い端末が再 push → 復活                                 | 削除したはずのノートが別端末に戻る      | purge ledger を必ず残し、push ハンドラで拒否。ledger は tenure（物理削除後も保持） |
| pull ループが終わらない（バックログ限界なし）                                | 同期が 1 回で終わらない                 | ページ上限（例 100）+ `since` が進まない場合の break ガード                        |
| `META_SERVER_SEQ` 更新廃止で自分の変更を再 pull                              | 無害な重複適用（LWW 冪等）だが帯域増    | 受け入れ。ただし大量 push 後に 1 回余分な pull が走る旨を実装メモに残す            |
| 既存 Turso DB へのカラム追加が `CREATE TABLE IF NOT EXISTS` だけでは効かない | サーバーが purged_at を保存できず誤動作 | 列存在チェック付き `ALTER TABLE` を idempotent に追加し、drift test で担保         |
| storybook project の既知 3 失敗                                              | ゴミ箱 UI の自動検証ができない箇所      | 既存障害と切り分け。新規 story は必ず green にし、障害該当外を明記                 |
| フォルダ内ノートの把握漏れ（フォルダ──トombstone → 中身ノートもトombstone）  | ゴミ箱に意図せぬノートが出る            | フォルダ削除は従来動作のまま。ゴミ箱一覧は note 単位でフィルタするだけ             |

## Rollout or rollback notes

- **デプロイ順序**: クライアント先行。旧 Workers が未知フィールド `purged_at` を返しても `isSyncEntity` / LWW ガードで無害（既存の前方互換設計と同方針）。ただし purged 行を push するのは新クライアントに限定されるため、サーバーを先に置く必要はない。
- サーバーは purged 行の受信を新契約で受けるため、**契約変更と Workers デプロイはペアで**。purge ledger は新テーブルなので既存行と競合しない。
- ロールバック: デスクトップは `SCHEMA_VERSION` 4 の migration を revert するとダウンマイグレーション不要（アプリは旧カラム要求なし。purged_at 列が残っても無害）。サーバーは旧 Worker に戻すだけで OK（purged 行は従来どおりトombstone 扱い）。
- ゴミ箱の復元・完全削除は誤操作の恐れがあるため、purge には確認ダイアログ + 可能なら `command-palette` 的な undo ではなく「復元」で戻せる設計（purge 以外）。

## Open questions

- ゴミ箱 retention を settings で公開するか、Phase 1 は既定 30 日固定にして設定 UI は Phase 2 か（保留。既定実装では `trash.retentionDays` を読むだけで UI 追加しない）。
- ゴミ箱にフォルダを入れる必要が生じるか（現状 Non-goal。ノートのみ）。

## Progress checklist

- [x] Plan reviewed（本ファイル。分岐 3 件はユーザー回答済み）
- [x] Branch created（`/work` 時に task worktree で `feat/phase1-trash-restore`）
- [x] Implementation started
- [x] Slice 1（契約 + デスクトップ schema v4）
- [x] Slice 2（デスクトップ repo 層: trash 操作 + retention sweep + settings）
- [x] Slice 3（sync-store / sync-engine: pull ループ・push カーソル・purged 適用・孤児 sweep）
- [x] Slice 4（IPC / preload: trash ハンドラ + API）
- [x] Slice 5（UI: trash タブ + TrashList + stories）
- [x] Slice 6（サーバー: schema + sync + purge ledger + cron）
- [ ] Review artifact created
- [ ] Verification artifact created
- [ ] Test artifact created
- [ ] PR created

---

## 実装者への引き継ぎメモ（/work 起動時）

- このプランは Plan mode の制約により `/Users/masaki/.opencode/plan/` に置かれている。`/work`（または実装エージェント）は先に `./scripts/ralph-worktree.sh ensure --id plan-phase1-trash-restore ...`（`--branch feat/phase1-trash-restore`）で task worktree を作り、本プ内容を `docs/plans/active/2026-10-08-phase1-trash-restore-sync-fixes.md` として commit してから実装を開始すること。
- 既知の制約: `apps/backend` は Cloudflare Workers（Hono + Turso + drizzle）。`scheduled` ハンドラは Workers の cron で動くが、ローカル検証はバッチ関数を直接 unit テストする。
