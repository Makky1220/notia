# Walkthrough: phase1 trash/restore/sync-fixes

- Date: 2026-10-08
- Plan: `docs/plans/active/2026-10-08-phase1-trash-restore-sync-fixes.md`
- Author: Big Pickle (opencode)

## What changed

1. **契約（sync-contract）**: 全 entity row 型（note / note_tag / folder / tag / settings）に `purged_at?: number | null` を追加。処理は note / note_tag のみ（他は将来用の optional 予約）。
2. **デスクトップ DB（v4 migration + repositories）**: `notes` / `note_tags` に `purged_at` カラムを `ALTER TABLE ADD COLUMN`（`ensureColumn` による PRAGMA 先行の idempotent 化）。ゴミ箱一覧 / 復元 / 完全削除（purge）/ 空にする / `sweepExpiredTrash`（始動時 trash→purge）。
3. **クライアント同期**: pull ループ（`LIMIT 1000` 窓を since を進めて再取得、上限 100 ページ、`nextSeq <= since` で異常打ち切り）。push から `META_SERVER_SEQ` 更新を廃止（カーソル不変）。purged 行は `applyRemoteRow` がローカルから物理削除。`sweepOrphanNoteTags` で孤児 note_tags を掃除。
4. **IPC / preload**: `trash:*` / `purge:*` 系チャンネル + 型付けされた preload API + ストーリー用の mock bridge。
5. **ゴミ箱 UI**: サイドバー 4 つ目の trash タブ。一覧（タイトル + 削除日時）、復元、完全削除、空にする（purge 系は `window.confirm`）。Storybook story 追加。
6. **バックエンド**: `purged` ledger 表（PK 3 列）+ LWW purged 優先（purged×purged は単調）+ ledger ガード（非 purged 再 push silent skip）。`sweepPurgedRows`（`scheduled` cron 毎日 03:00 UTC）がユーザー別 retention（既定 30 日、settings `trash.retentionDays` で上書き、小数は丸め）で物理削除 + 孤児 note_tags 掃除。物理削除後も ledger は残す。

## Key files to read first

- `packages/sync-contract/src/sync-types.ts` — `purged_at` 契約
- `apps/desktop/src/main/db/schema.ts` + `repositories.ts` — v4 migration と trash 操作
- `apps/desktop/src/main/sync/sync-store.ts` + `sync-engine.ts` — pull ループ、purged 物理削除、孤児 sweep、push カーソル不変
- `apps/desktop/src/main/index.ts` + `preload/index.ts` — IPC 配線と起動時 sweep
- `apps/backend/src/sync.ts` — `lwwOursWins`（purged 優先・単調）/ `pushChanges`（ledger ガード）/ `sweepPurgedRows` / `retentionForUser`
- `apps/backend/src/schema.ts` + `db/schema.ts` — DDL（`purged` 表）と drizzle ビュー（drift テストの真実源）
- `apps/backend/src/index.ts` + `wrangler.toml` — `scheduled` ハンドラ / cron

## Main control flow

**purge のライフサイクル（3 層の復活防止）**

1. ユーザーがゴミ箱で「完全削除」→ `purgeNote` が `purged_at = now` を立て（`deleted_at IS NOT NULL AND purged_at IS NULL` のみ）、全 `note_tags` も purged 化、outbox に enqueue。
2. push → サーバー `pushChanges`: `upsert` + `upsertPurged`（ledger）+ changes 追記。LWW は purged 優先（既存 purged × 非 purged incoming = 拒否 / incoming purged = 受領 / purged×purged = `purged_at` 単調で受領）。
3. pull → 他端末 `applyRemoteRow` が purged 行を受け取り物理削除（note + note_tags）。
4. サーバー `sweepPurgedRows`（日次 cron）が retention 経過行を物理削除。ledger は残す → 物理削除後の古い端末の「復活」再 push も拒否。

**pull ループ（取りこぼし解消）**

- `pull?since=` を 1 ページ 1000 件ずつ取得。窓が満杯なら `since = nextSeq` で再取得（最大 100 ページ）。`nextSeq <= since` はカーソル不動の異常として打ち切り。成功時にのみ `META_SERVER_SEQ` 更新 → 途中失敗は次回 pull が LWW 冪等に再適用。

**push カーソル不変**

- push 成功で outbox を全消しし、`META_SERVER_SEQ` は進めない。自分の変更は次の pull で補完（重複適用は LWW 冪等）。

## Risky code paths

- **`lwwOursWins`（`sync.ts:53-63`）**: purged 優先ルールの分岐。既存 purged × 非 purged = 常に拒否、既存 purged × purged は `incomingPurged >= existingPurged` のときのみ受領、非 purged × purged = 常に受領。
- **`pushChanges`**（無トランザクション）: `upsert` と `upsertPurged` と changes 追記が個別コミット。transient 失敗はクライアント retry で自己修復するが、極めて稀に ledger 欠落の窓が残り得る（cycle 2 cross-review の WORTH_CONSIDERING、PR Known gaps 参照）。
- **`applyRemoteRow` の purged 物理削除**（`sync-store.ts`）: 参照先 note が消えるため、`note_tags` も同時削除。孤児 sweep（`sweepOrphanNoteTags`）は「`purged_at IS NULL` な note に属さない link」を条件に、クライアント / サーバー同一セマンティクス。
- **v4 migration**（`ensureColumn`）: `PRAGMA table_info` でカラム存在を確認してから `ALTER TABLE ADD COLUMN`。drift テスト（DDL vs drizzle ビュー）が乖離を検知。
- **`sweepPurgedRows`**（`sync.ts`）: ユーザー別に settings から retention を読み（不正値 / 小数は丸め / 無ければ 30 日）、purged 行 + 孤児 note_tags を物理削除。ユーザー数を `SELECT DISTINCT user_id` で走査（個人規模では問題なし）。

## What a human reviewer should pay special attention to

- **purge の意思決定経路**: `purgeNote` / `restoreNote` の WHERE 条件（`deleted_at` / `purged_at` の組み合わせ）が全操作で一貫しているか。
- **LWW purged 優先のエッジ**: 復元（非 purged・新 updated_at）が既存 purged に常に負けること。purged×purged の単調性。
- **pull ループの打ち切り**: `MAX_PULL_PAGES` と `nextSeq <= since` の両ガード。
- **note_tags の孤児化防止**: purge 時点 / pull 適用時点 / サーバー sweep の 3 箇所の掃除条件が揃っているか。
- **ストーリーの新規 story** がなぜ全部 pass し、`Header.stories.tsx` の 3 失敗が既知 baseline なのか（preload bridge stub 欠如）。

## Known limitations

- backend に HTTP/auth 統合テストハーネスが無く、purge の wire ラウンドトリップは DB レベル契約テスト（`sync.db.test.ts`）で担保（tech-debt: `docs/tech-debt/2026-10-08-backend-http-sync-test-harness.md`）
- `pushChanges` の無トランザクション実行（transient 失敗時の極僅かな ledger 欠落窓）— cycle 2 cross-review の WORTH_CONSIDERING
- サーバー `changes` テーブルは pull 用ログとして design-inherent に無尽蔵（cursor 追跡型 pruning は将来課題）
- 実 Turso への migration 適用 / `scheduled` cron の実 dispatch はデプロイ後に確認必要
- `format:check` は baseline 5 件（`useCodeMirror.ts` + slash-command PR の旧 docs）が pre-existing failure（本 PR 起因ではない）
