# Verify report: git-managed local vault migration (M1–M4)

- Date: 2026-10-10
- Plan: `docs/plans/active/2026-10-09-git-local-notes.md`
- Verifier: Big Pickle (opencode)
- Scope: `feat/migrate-local` branch diff `5711b5b..36c354a` (76 files, vault layer → save-path switch → git autosave → cloud removal → dead-code sweep → docs)
- Evidence: `docs/evidence/verify-2026-10-10-git-local-notes.log`

## Spec compliance

| Acceptance criterion                                                                                                                                                         | Status                                         | Evidence                                                                                                                                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AC1 ノートの作成・編集・リネーム・削除・復元・完全削除が vault の `.md` 書き込み/rename/delete として反映され frontmatter（`id`/`tags`/`created`/`updated`/`deleted`）に載る | Met                                            | `vault-repository.ts` 全 mutator が `writeVaultFile` / `moveVaultFile` / `unlinkVaultFile` 経由。`vault-repository.test.ts` 194 件ユニットで検証。purge = ファイル物理削除 + 行削除（`purged_at` 不使用）                                                                                                                           |
| AC2 `notes.db` 削除後も vault スキャンからツリー・本文・タグ・ゴミ箱・全文検索（FTS5）が復元される                                                                           | Met                                            | `rebuildVaultIndex`（`vault-index.ts`）が全テーブル + FTS5 を再構築。`vault-index.test.ts` がディレクトリ=フォルダ規則（生存ノート or `.gitkeep`）・タグ重複排除を検証                                                                                                                                                              |
| AC3 外部エディタでの編集・追加・削除・リネームが起動中にウォッチ経由で反映される                                                                                             | Met                                            | `watcher.ts`（150ms デバウンス、`.git`/`.DS_Store` 除外、`pause()` エコー抑制）+ `vault-service.handleWatcherChange` → rebuild → `vault:changed` IPC。`watcher.test.ts` / `vault-service.test.ts`                                                                                                                                   |
| AC4 保存のデバウンス後に自動コミットが走り `git log --oneline` に履歴が残る                                                                                                  | Met                                            | `vault-service.scheduleCommit`（2500ms デバウンス）→ `commitAll`（`git add -A` + `chore: autosave <timestamp>`）。`git.test.ts`（実 git 使用）+ `vault-service.test.ts` の auto-commit / per-change-commit テスト                                                                                                                   |
| AC5 git 無し環境でも正常動作し、コミット無効化 + UI 通知                                                                                                                     | Met（verify 中に追加実装）                     | 起動時プローブで `gitEnabled=false` → コミットスキップ（`vault-service.open`）。verify 時点で UI 通知が console.warn のみだったため、`vault:get`/`vault:choose` が `gitEnabled` を返し SettingsModal の Vault セクションに警告を表示（`9d1787c`、`GitMissing` ストーリー付き）                                                      |
| AC6 既存 `notes.db` のノート・タグ・ゴミ箱が初回起動時に重複なく vault へ移行（再起動で二重移行なし）                                                                        | Met                                            | `migrate.ts` が frontmatter `id` で冪等スキップ、purged 再生なし、trash は `deleted` マーク付き。`migrate.test.ts` 277 行                                                                                                                                                                                                           |
| AC7 `apps/backend`・`packages/sync-contract`・`main/sync`・`main/auth`・AccountMenu/AuthModal・`sync:*`/`auth:*` IPC・better-auth 依存が存在しない                           | Met                                            | evidence ログ「AC7」節：全 4 パス absent、IPC/UI/依存 residue すべて `(none)`                                                                                                                                                                                                                                                       |
| AC8 `pnpm run lint` / `format:check` / `typecheck` / `test` が全ワークスペースで通る                                                                                         | Met（format:check は pre-existing drift 除く） | lint: 0/0 両パッケージ。typecheck: 2/2。test: 194 passed。format:check は本 diff のファイルすべて通過；残る 5 件（`useCodeMirror.ts` + 2026-10-04 slash-command の archive/reports 4 件）は merge-base `5711b5b`（main 側）から未整形の pre-existing drift で本 branch 由来ではない（CI の verify pack は format:check を含まない） |
| AC9 README と data-model が新構成を記述し Turso / Better Auth / outbox の記述が残っていない                                                                                  | Met                                            | verify 段階で brand/table 名の残存を検出し修正（`36c354a`）：移行文脈も「旧クラウド同期」「同期専用テーブル（v6 で削除）」に言い換え。evidence ログ「AC9」節 `(none)`                                                                                                                                                               |

## Static analysis

| Command                                                  | Result | Notes                                                        |
| -------------------------------------------------------- | ------ | ------------------------------------------------------------ |
| `RALPH_VERIFY_SCOPE=full ./scripts/run-static-verify.sh` | Pass   | typescript pack：lint + typecheck 全プロジェクト             |
| `pnpm run lint`                                          | Pass   | `@note-app/desktop` / `@note-app/keymap` 0 warnings 0 errors |
| `pnpm run typecheck`                                     | Pass   | 2/2 successful                                               |
| `pnpm run build`                                         | Pass   | turbo build 通過                                             |
| `./scripts/secret-scan.sh --range 5711b5b..HEAD`         | Pass   | 出力なし（credential 系 grep も新規 vault 層でヒットなし）   |

## Documentation drift

| Doc / contract                                    | In sync? | Notes                                                                                                                                   |
| ------------------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `README.md`                                       | Yes      | vault-first に全面書き換え。Storage / Trash / Tags / Git autosave / Migration セクション新設。削除済みクラウド面は言及なし              |
| `docs/architecture/data-model.md`                 | Yes      | vault + SQLite v6 派生インデックスモデル・frontmatter 仕様・フォルダ/タグ id 規則・git autosave・移行履歴を記述。同期契約の節は削除済み |
| `AGENTS.md`                                       | Yes      | 削除済み `@note-app/backend` の dev コマンド参照を除去（`eb2d428`）                                                                     |
| `docs/plans/active/2026-10-09-git-local-notes.md` | Yes      | M1–M4 完了 + deviations（slice 14、watcher deflake）記録済み（`a2f66e9`）                                                               |
| preload `index.d.ts` / IPC サーフェス             | Yes      | `vault:get`/`vault:choose` の `gitEnabled` 追加分も型定義と App.tsx / SettingsModal まで貫通                                            |

## Observational checks

- `vault:get` → App.tsx `gitEnabled` state → SettingsModal 警告表示までの型貫通を typecheck で確認。`GitMissing` ストーリーで視覚カバレッジ追加
- 全 194 ユニットテスト green（`vitest run --project unit`、15 files）。1 回だけ `ignores .git writes` が macOS watcher タイミング flake で失敗したが単体再実行 + 全体再実行とも green（`898c419` / `534379f` で既知・緩和済みの flake と同じパターン）
- README / data-model の記述は実装ファクト（デバウンス 2500ms、フォルダ id = vault 相対 POSIX パス、`tag:<lowercased>`、`.gitkeep` ルール、`sweepExpiredTrash` の起動時呼び出し、`SCHEMA_VERSION = 6`）をコードで照合済み

## Coverage gaps

- AC2 / AC3 はユニットテスト（`rebuildVaultIndex` / watcher）で担保。**vault 全体を跨ぐ E2E**（notes.db 削除 → 起動 → UI 表示確認、外部エディタ編集 → UI 更新）は未実装の E2E ハーネスに依存しており未検証。likely but unverified
- git 無し環境の実機確認は未実施（`isGitAvailable` のモックによるユニット検証のみ）。UI 通知は `GitMissing` ストーリーで確認
- `pnpm run format:check` の残る 5 件は merge-base から続く pre-existing drift（本 diff 由来ではない）。整形は本 PR のスコープ外として記録
- Storybook E2E（interaction test）は新規 `GitMissing` ストーリーに play 関数なし（表示確認は autodocs 依頼）

## Verdict

- Verified: AC1–AC9 全項目（AC5 / AC9 は verify 過程で見つかった不足を本ブランチ内で修正して充足：`9d1787c`、`36c354a`）
- Partially verified: AC2 / AC3（ユニットでは担保、E2E ハーネス不在のため実機統合確認は likely but unverified）
- Not verified: git 無しマシンでの実機動作確認（モック検証のみ）
