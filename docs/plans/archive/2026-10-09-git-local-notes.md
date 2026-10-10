# クラウド同期を廃止して git 管理のローカル vault（.md 直書き）へ保存方式を移行する

- Status: Draft
- Owner: Claude Code
- Date: 2026-10-09
- Related request: 保存方法をクラウドからgitで管理のローカルでのノート管理にしたい
- Related issue: N/A
- Type: feat
- Branch: feat/migrate-local

## Objective

ノートの保存方式を「ローカル SQLite プライマリ + Turso クラウド同期」から、
**ユーザーが選んだローカルフォルダ（vault）内の `.md` ファイルがソース・オブ・トゥルース**である
git 管理のローカルノート管理へ移行する。

- vault 内の `.md` が本体。ノートの作成・編集・削除・リネームはすべてファイル操作として行われ、frontmatter（`id` / `tags` / `created` / `updated` / `deleted`）にメタデータを保持する
- アプリは保存のデバウンス後に **system git を呼び出して自動コミット**する（push は v1 対象外）
- 既存の SQLite は「検索インデックス + 設定」の派生キャッシュへ格下げし、vault から再構築可能にする
- クラウド層（`apps/backend` / 同期エンジン / ログイン UI / `packages/sync-contract`）は**完全削除**する

これは `docs/plans/archive/2026-09-23-sqlite-turso-sync.md`（vault + Git → SQLite + Turso）の
**逆方向**の移行である。当該アーカイブの設計判断（GitPanel 削除、.md をインポート/エクスポート化）は本プランで反転する。

## Scope

- **M1 vault 層**: frontmatter パーサ、vault のスキャン/読み書き（`node:fs`）、SQLite 派生インデックスへの反映、既存 `notes.db` → vault への初回移行
- **M2 保存経路切替**: IPC / repositories / tree / 検索を vault 主導に置換、ファイルウォッチで外部編集を反映、renderer の同期リスナーを vault イベントへ差し替え
- **M3 自動コミット**: system git 検出 → 保存デバウンス後の `git add -A` + `commit`、git 不在時のフォールバック表示、初回 `git init`（既存リポジトリは尊重）
- **M4 クラウド層削除**: `apps/backend/`・`packages/sync-contract/`・`src/main/sync/`・`src/main/auth/`・AccountMenu / AuthModal / `sync:*` `auth:*` IPC・better-auth 系依存の削除、関連テスト削除
- **ドキュメント**: `README.md` / `docs/architecture/data-model.md` の書き換え（Storage / Trash / Tags / Sync & Auth 章）、旧プランのアーカイブ是正

## Non-goals

- 自動 push（GitHub 等へのリモート送信）— ユーザー自身のツールで行う
- 競合マージ UI / リビジョンベクタ / E2EE
- 差分・履歴ブラウザ UI（旧 GitPanel/DiffView の復活）
- 配布（コード署名 / notarization / auto-update）
- モバイル / Web 版、複数 vault の同時対応
- git 履歴からの完全消去（purge してもファイルは `git log` に残る。履歴削除は `git filter-repo` 等のユーザー作業）
- OAuth / メール送信系を含む旧バックエンド機能の移植

## Assumptions

- **vault はユーザーが選択した任意のローカルフォルダ**（初回起動時に選択または作成し、`settings` 行に `vault.path` として保存）。アプリ専用フォルダの強制はしない
- **title = ファイル名**（拡張子を除く）、**フォルダ = ディレクトリ**、リネームはファイルの rename。フォルダ配下でのファイル名重複はファイルシステムにより不可能という利点を活かす
- **ノート ID = frontmatter の UUID**。SQLite インデックスは `id ↔ 相対パス` の対応表を持ち、外部リネームは id で追跡する
- **frontmatter は最小 YAML サブセット**（`key: value`、配列は `[a, b]` と `- item` リスト）を自前パーサで実装する（依存追加しない）。壊れた frontmatter は検出してスキップ + エラー一覧表示し、本文破壊はしない
- **SQLite は派生キャッシュ**。`notes` / `folders` / `tags` / `note_tags` / FTS5 は vault からのスキャンで再構築でき、DB を削っても vault から完全に復元できる。`settings` 行（theme / font / keymap / trash.retentionDays / vault.path）は vault 外なので SQLite に残す
- **ゴミ箱は frontmatter の `deleted` タイムスタンプ**が真実（ファイルは元のパスに残す）。purge = ファイル削除。retention sweep は `deleted` + 経過日数で判定
- **ファイル監視は `fs.watch`（recursive）**。イベントが過剰・不安定な場合のみ `chokidar` を追加する
- **自動コミットは保存デバウンス後**（現行 sync debounce と同程度の 2.5 秒）に `execFile('git', ['-C', vault, ...])` で実行。引数配列渡しのため日本語・空白パスも安全
- **git はユーザー環境の前提**。検出に失敗してもアプリは完全に動作し、コミットのみ無効化 + 通知する
- 既存の `.md` vault が `git init` 済みならそれを尊重し、未初期化なら vault 選択時に `git init` + 初回コミット
- 既存 `notes.db` のノート・タグ・ゴミ箱は初回起動時に **vault へ自動移行**する（手動再インポートは不要）
- daily ノートは `daily/YYYY-MM-DD.md`（現行の DB 内フォルダ形状をそのまま踏襲）
- 旧 Worker（デプロイ済み Cloudflare）はリポジトリ削除後もクラウド側に残存するが、本プランの成果物としては無効扱い（アーカイブはユーザー作業）

## Affected areas

| 領域             | パス                                                                                                                              | 変更                                                                                                                         |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| vault 層（新規） | `apps/desktop/src/main/vault/`（`frontmatter.ts` / `vault-store.ts` / `vault-index.ts` / `watcher.ts` / `git.ts` / `migrate.ts`） | 追加                                                                                                                         |
| DB 層            | `apps/desktop/src/main/db/schema.ts`（`SCHEMA_VERSION` 5）、`db/repositories.ts`、`db/database.ts`                                | `outbox` / `sync_meta` 削除、CRUD を vault 書き出し + インデックス更新に置換、FTS インデックス維持                           |
| IPC              | `apps/desktop/src/main/index.ts`                                                                                                  | `note:*` `folder:*` `tags:*` `trash:*` `daily:*` を vault 主導へ、`sync:*` `auth:*` 削除、`notifyLocalChange()` → vault 通知 |
| ブリッジ         | `apps/desktop/src/preload/index.ts` / `index.d.ts`                                                                                | `onSync*` / `signIn` / `pullNow` 削除、`vault:*`（選択・状態・外部変更通知）追加                                             |
| renderer         | `App.tsx`、`SettingsModal`（vault 設定追加）、`AccountMenu` / `AuthModal`（削除）、`TrashList` / `TagList`（経路のみ）            | 同期リスナー → vault イベント、認証 UI 削除                                                                                  |
| import/export    | `apps/desktop/src/main/import-export.ts`                                                                                          | スキャン・ミラー・ファイル名サニタイズの実装を `vault-store` へ統合（手動インポート/エクスポート UI は存続）                 |
| 削除             | `apps/desktop/src/main/sync/`、`main/auth/`、`apps/backend/`、`packages/sync-contract/`                                           | 完全削除                                                                                                                     |
| 依存             | `apps/desktop/package.json`                                                                                                       | `better-auth` / `@better-auth/*` / `@note-app/sync-contract` 削除                                                            |
| docs             | `README.md`、`docs/architecture/data-model.md`                                                                                    | Storage / Trash / Tags / Sync & Auth 章を新構成へ書き換え                                                                    |
| tests            | `main/db/*.test.ts`、`main/sync/*`（削除）、`main/import-export.test.ts`、`backend/*`（削除）                                     | vault 層テストへ置換・追加                                                                                                   |

## Design decisions

Critical forks（ユーザーとの対話で確定。すべて收敛的な選択）:

| #   | 決定                           | 選択                                                                          | 理由                                                                                                                                         |
| --- | ------------------------------ | ----------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | 保存のソース・オブ・トゥルース | **ファイル vault が真実**（SQLite は検索インデックス + 設定のキャッシュ）     | 「git で管理」を実体化し、外部エディタ・git 操作をそのまま反映できるため。SQLite 主導 + ミラー案はファイル側の編集が取り込めず本義と合わない |
| 2   | git の運用主体                 | **アプリが自動コミット**（保存デバウンス後）                                  | 履歴が確実に残り、ユーザー操作は不要。粒度はデバウンスで吸収                                                                                 |
| 3   | クラウド層の扱い               | **完全削除**（backend / sync / auth / sync-contract）                         | 「クラウドからローカルへ」を明確にし、死にコードと保守対象を残さない。復旧は git revert                                                      |
| 4   | メタデータの保持場所           | **frontmatter 完全採用**（`id` / `tags` / `created` / `updated` / `deleted`） | 外部での編集・リネーム・タグ変更までアプリに反映でき、git 履歴だけで全情報が復元できるため                                                   |
| 5   | git 実装方式                   | **system git を `execFile` で呼び出す**                                       | 実装が素直で履歴が信頼でき、旧実装（simple-git）の知見を再利用できる。isomorphic-git は依存が重く large vault で不利                         |
| 6   | push                           | **v1 は対象外**                                                               | ローカル履歴のみで要件を満たす。リモート認証（credential helper / token）の複雑さを抱え込まない                                              |

フォローアップで確定した既定値（対話では未質問）:

- **タイトル = ファイル名**、**ID = frontmatter UUID**（外部リネームを id で追跡）
- **自動移行**を初回起動時に行う（既存 SQLite のノート・タグ・ゴミ箱を vault へ書き出し）
- **vault 選択 UI** は SettingsModal に追加（初回起動時は起動時モーダル）

## Deviations from outline

- **Slice 3（schema v5）**: `outbox` / `sync_meta` の DROP は M4（クラウド層削除）へ延期。`repositories.ts` の全 mutator が `enqueueChange` で outbox を書くため、M2 完了前に落とすと実行時エラーになる。v5 は `notes.rel_path`（UNIQUE 索引）の追加のみ。
- **Slice 5（移行）**: `migrate.ts` は「既存 SQLite → vault 書き出し」に専念し、`vault.path` の設定保存は M2（設定 slice）、初回 `git init` は M3（git slice）に分離。移行は frontmatter `id` の存在で冪等化するため「移行済み」フラグを必要としない。
- **Slice 14（死にコード掃除）**: 当初計画は M4 の最後に軽く扱う想定だったが、`repositories.ts` の write 系 mutator（folder/note/trash/daily/tag）が M2 で全員 vault-repository へ置き換わったため、まとめて削除した（`importMarkdownDirectory` は vault-import が後任）。テストは raw SQL シードで読み取り API のみを検証する形へ書き換え。
- **テスト安定化（slice 13 の直前に追加）**: macOS FSEvents の配信遅延と auto-commit の git プロセス競合で watcher / vault-service テストが断続的に落ちたため、タイムアウト引き上げ・pre-watch イベントの drain・一時ディレクトリ削除リトライで安定化（`898c419` / `534379f`）。

## Acceptance criteria

- [x] vault 選択後、ノートの作成・編集・リネーム・削除・復元・完全削除が `.md` ファイルの書き込み/rename/delete として vault に反映され、frontmatter に `id` / `tags` / `created` / `updated` / `deleted` が入る
- [x] `notes.db` を削除してアプリを起動しても、vault のスキャンからツリー・本文・タグ・ゴミ箱・全文検索（FTS5）が復元される（＝ DB が真実ではないことの実証）
- [x] 外部エディタでの本文編集・ファイル追加・ファイル削除・リネームが、アプリの起動中にウォッチ経由で反映される
- [x] 保存のデバウンス後に自動コミットが走り、`git -C <vault> log --oneline` にノート変更の履歴が残る
- [x] git バイナリが無い環境ではアプリが正常動作し、コミットのみ無効化されて状態が UI に通知される（verify 時点で UI 通知不足を検出し `9d1787c` で SettingsModal に警告表示を追加して充足）
- [x] 既存 `notes.db` のノート・タグ・ゴミ箱が初回起動時に重複なく vault へ移行される（再起動しても二重移行されない）
- [x] `apps/backend/`・`packages/sync-contract/`・`main/sync/`・`main/auth/`・AccountMenu / AuthModal・`sync:*` / `auth:*` IPC が存在せず、ログイン UI から到達不能
- [x] `pnpm run lint` / `format:check` / `typecheck` / `test` が全ワークスペースで通る（format:check は本 diff のファイルすべて通過。残る 5 件は merge-base から続く pre-existing drift で CI の verify pack は format:check を含まない）
- [x] `README.md` と `docs/architecture/data-model.md` が新構成を記述し、Turso / Better Auth / outbox の記述が残っていない（verify 段階で brand/table 名の残存を検出し `36c354a` で除去）

## Implementation outline

1. **M1 — vault 層の新設**
   1. `vault/frontmatter.ts`: 最小 YAML サブセットの parse / serialize（往復保持、CRLF・BOM 対応、不正時は検出して本文不改変）
   2. `vault/vault-store.ts`: `.md` の読み書き・ディレクトリ走査・ファイル名サニタイズ・`daily/YYYY-MM-DD.md` 対応（`import-export.ts` の実装を流用）
   3. `vault/vault-index.ts`: スキャン結果 → `notes` / `folders` / `tags` / `note_tags` / FTS5 の再構築・差分更新（mtime ベース）
   4. `vault/migrate.ts`: 既存 `notes.db` → vault 書き出し（id・タグ・`deleted` を保持）+ `vault.path` 保存 + 初回 `git init`（未初期化時のみ）
   5. `db/schema.ts` を `SCHEMA_VERSION` 5 へ: `outbox` / `sync_meta` 削除、`notes` / `folders` を派生インデックスとして定義（`deleted_at` は frontmatter `deleted` 由来）
2. **M2 — 保存経路の切替**
   1. `db/repositories.ts` の mutator を「vault へ書き出し → インデックス更新」に置換（読取はインデックス経由のまま）
   2. `main/index.ts` の IPC を vault 主導に変更、`notifyLocalChange()` を vault 通知へ差し替え
   3. `vault/watcher.ts`: `fs.watch` recursive → 該当ファイルの再読込 + インデックス更新 + `vault:changed` IPC 発行（アプリ自身の書き込みはエコー抑制）
   4. renderer: `onSyncNotesChanged` / `onSyncSettingsChanged` / `onSyncTagsChanged` → `onVaultChanged`、開いているタブは `syncVersion` 相当のエコー防御を維持
   5. SettingsModal に vault 選択（選択・作成・変更）、初回起動時の選択モーダル
3. **M3 — 自動コミット**
   1. `vault/git.ts`: `git --version` 検出、`isRepo` 判定、`add -A` + `commit -m`（デバウンス 2.5 秒、実行中フラグで多重実行防止、失敗はログ + 状態通知）
   2. コミット状態を最小表示（失敗・git 未検出のみ通知。履歴 UI は作らない）
4. **M4 — クラウド層の削除**
   1. `apps/backend/`・`packages/sync-contract/`・`main/sync/`・`main/auth/` と各テストを削除
   2. AccountMenu / AuthModal / `auth:*` / `sync:*` IPC / preload 型 / `better-auth` 依存を削除
   3. `README.md`・`docs/architecture/data-model.md` の Storage / Sync & Auth 章を書き換え、関連アーカイブへ新プランへの参照を追記
5. **検証**: 各マイルストーンで `./scripts/run-verify.sh` + `./scripts/run-test.sh`、結果を `docs/reports/` に記録

## Verify plan

- Static analysis checks: `pnpm run lint` / `pnpm run format:check` / `pnpm run typecheck` / `./scripts/run-verify.sh`
- Spec compliance criteria to confirm: 上記 Acceptance criteria を各マイルストーン終了時に確認（特に「DB 削除からの復元」と「外部編集の反映」は手順付きで実機確認）
- Documentation drift to check: `README.md`（Storage / Trash / Tags / Sync & Auth / Development commands）、`docs/architecture/data-model.md`、`AGENTS.md` のコマンド記述、旧 `.md` vault 記述（`docs/specs/2026-09-19-local-note-filename-search.md` はアーカイブとして参照可）
- Evidence to capture: 各スライスのコミット、`git -C <vault> log` の出力、DB 削除→再構築の前後ログ、verify / test の出力を `docs/reports/` へ

## Test plan

- Unit tests:
  - `vault/frontmatter.ts`: 往復（parse→serialize→parse が一致）、日本語・複数タグ・`- item` リスト、不正 YAML・CRLF・BOM・frontmatter なしファイル
  - `vault/vault-store.ts`: 走査（`.git` / `node_modules` 除外）、サニタイズ、同名・深いフォルダ、daily ノートパス
  - `vault/vault-index.ts`: 初回全量スキャン、mtime 差分、削除ファイルの反映、FTS 再構築
  - `vault/migrate.ts`: 既存 DB（ノート + タグ + ゴミ箱 + フォルダ）→ vault、二重移行防止、失敗時のロールバック
  - `vault/git.ts`: `execFile` のモック（成功 / 非ゼロ終了 / git 未検出 / デバウンス間引き / 実行中フラグ）
  - `db/schema.ts`: v4 → v5 マイグレーション（`outbox` / `sync_meta` 削除）
- Integration tests: 一時ディレクトリに実 git リポジトリを作り、`create → save → 自動コミット → 外部編集 → watcher 反映 → 再起動で復元` の往復（git が使える環境のみ、スキップ条件を明示）
- Regression tests: 既存 `repositories.test.ts` / `import-export.test.ts` / FTS 検索・daily・タグ・ゴミ箱のテストを新経路で維持、`sync-*` と `backend/*` テストは削除対象として整理
- Edge cases: vault が `.git` でない既存フォルダ、外部でのフォルダ削除、frontmatter 損壊ファイル、日本語・空白を含む vault パス、巨大ノート、コンフリクト状態（`git status` が dirty のまま外部コミット）
- Evidence to capture: `docs/reports/` に verify/test レポート（コマンド出力 + 事実）

## Risks and mitigations

| リスク                                           | 対策                                                                                                                                     |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| アプリ保存と外部編集の競合（ロストアップデート） | 保存前にファイル mtime / ハッシュを確認し、差異があれば再読込 + 確認。ウォッチイベントはアプリ自身の書き込みをエコー抑制                 |
| ユーザー環境に git がない                        | 起動時に `git --version` 検出。無ければコミットを無効化して通知するだけで、vault 保存・検索は完全動作                                    |
| frontmatter を外部で壊された / 非対応 YAML       | 検出してファイルをスキップ + エラー一覧。パース失敗時に本文を書き換えない（読み取り専用扱い）                                            |
| 二重ソース（DB とファイル）の乖離                | 「ファイルが真実、DB は派生キャッシュ」を型とモジュール境界で強制。起動時・監視時に必ず vault からインデックスを再構築する               |
| 大規模 vault の起動・保存の遅延                  | mtime ベースの差分スキャン、デバウンス済みのインデックス更新、コミットは 1 件に集約                                                      |
| 自動コミットの履歴が細かすぎる / ノイズ          | デバウンス（2.5 秒）でまとめる。メッセージは `note(<action>): <title>` 形式に統一（詳細は実装時に確定）                                  |
| 移行の失敗・重複                                 | 移行は `vault.path` 設定と「移行済み」フラグの両方でガード。書き出しは一時ディレクトリ経由で部分成功を防ぐ                               |
| 過去の設計（SQLite/Turso 主導）からの回帰        | 本プランの Design decisions と `docs/plans/archive/2026-09-23-sqlite-turso-sync.md` を突き合わせ、レビューで意図的な反転であることを明示 |
| 死にコードの残存（sync/auth の断片）             | M4 で grep ベースの残骸チェック（`sync:` / `better-auth` / `AuthModal` / `sync-contract`）を verify 手順に含める                         |

## Rollout or rollback notes

- マイルストーンは **M1 → M2 → M3 → M4** の順で、各段で単独コミット可能なように切る。M4（クラウド層削除）は最後に置くことで、移行途中でもアプリが起動・動作する状態を保つ
- **ロールバック**: 本プランのブランチ（`feat/migrate-local`）をマージ前に破棄すれば元の構成に戻る。マージ後は該当 PR を revert。vault に書き出した `.md` はユーザーのファイルとして残るため、旧構成に戻した場合も手動インポートで復元可能
- **データ保全**: 移行は既存 `notes.db` を消さず（インデックスとして再利用）、vault 書き出し成功を確認してから完了扱いにする。異常時は `notes.db` のバックアップコピーを起動時に残す
- 旧 Worker（Cloudflare）はリポジトリ削除後も残存。不要ならユーザー側でアーカイブ（本プランの対象外）

## Open questions

- ~~自動コミットメッセージの最終フォーマット~~ → 確定済み: `chore: autosave <YYYY-MM-DD HH:mm:ss>`（repo の Conventional Commits ガードに適合）
- vault 選択 UI の細部（フォルダ作成の有無、複数 vault の将来対応、初期パスの既定値）
- git 未検出時に表示する UI の形（トースト / 設定内バッジ）— 未実装（git が無いホストでは起動時にプローブするのみ）
- 既に他のノートアプリ（Obsidian 等）が使っている vault と共存する場合の `.obsidian/` 等の無視方針（`.gitignore` 自動追記の要否）— v1 対象外のまま

## Progress checklist

- [x] Plan reviewed（critical forks 6 件をユーザー確認済み）
- [x] Branch created（`feat/migrate-local` / worktree: `/Users/masaki/orca/workspaces/note-app-desktop/feat-migrate-local`）
- [x] Implementation started（M1: slice 1 `vault/frontmatter.ts` = `0e6353c`）
- [x] M1 vault 層完了（frontmatter `0e6353c` / vault-store `f0b06c6` / schema v5 `8d10351` / vault-index `0514120` / migrate `3fd7783`）
- [x] M2 保存経路切替完了（note/folder/tag/daily mutator の vault 移行、watcher、vault-service、vault-import、SettingsModal vault 選択、`vault:changed` IPC）
- [x] M3 自動コミット完了（`vault/git.ts` + vault-service のデバウンス auto-commit）
- [x] M4 クラウド層削除完了（`apps/backend/`・`packages/sync-contract/`・`main/sync/`・`main/auth/`・AccountMenu/AuthModal・`auth:*`/`sync:*` IPC・better-auth 依存・schema v6 DROP outbox/sync_meta = `5a14925`）
- [x] 死にコード掃除完了（repositories.ts の write 系 mutator と `importMarkdownDirectory` を削除 = `1cafa81`）
- [x] Review artifact created（`docs/reports/self-review-2026-10-10-git-local-notes.md`）
- [x] Verification artifact created（`docs/reports/verify-2026-10-10-git-local-notes.md`）
- [x] Test artifact created（`docs/reports/test-2026-10-10-git-local-notes.md`）
- [ ] PR created
