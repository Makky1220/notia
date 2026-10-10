# Cross-review triage report: git-managed local vault migration (M1–M4)

- Date: 2026-10-10
- Plan: `docs/plans/active/2026-10-09-git-local-notes.md`
- Base branch: main
- Driver: opencode
- Reviewer: opencode (nemotron-3-ultra-free subprocess)
- Triager: OpenCode (main context)
- Self-review cross-ref: yes (`docs/reports/self-review-2026-10-10-git-local-notes.md`)
- Cycle: 1/2
- Total reviewer findings: 18
- After triage: ACTION_REQUIRED=0, WORTH_CONSIDERING=4, DISMISSED=14

## Triage context

- Active plan: `docs/plans/active/2026-10-09-git-local-notes.md`
- Self-review report: `docs/reports/self-review-2026-10-10-git-local-notes.md`（LOW 2 件を self-review 段階で修正済み = `9bacb6a`）
- Verify report: `docs/reports/verify-2026-10-10-git-local-notes.md`（AC1–AC9 全充足）
- Implementation context summary: vault = ソース・オブ・トゥルース、SQLite = 派生インデックス。アプリ自身の書き込みは vault-repository がインデックス行を同期的に更新するため watcher は外部変更のみを報告する。`rebuildVaultIndex` は単一トランザクション（BEGIN 128 / COMMIT 186）。`resolveWithinVault` が全 fs 操作の単一ゲート。`Dirent` は symlink を辿らない。#1 / #2 は self-review 段階（`9bacb6a`）で修正済みで、レビュアーは修正前のコードを参照している。

## ACTION_REQUIRED

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |
| —   | （なし）         | —                | —                |

## WORTH_CONSIDERING

| #   | Reviewer finding                                                                                                  | Triage rationale                                                                                                                                                                                        | Affected file(s)          |
| --- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------- |
| 3   | `saveNoteContent` が外部編集を上書きし得る（ユーザーがアプリと外部エディタで同時編集した場合の last-writer-wins） | 実際のエッジ。ただし「アクティブタブ以外は `vault:changed` で再読込して衝突面を最小化する」防御があり、mtime 衝突検出 UI は v1 スコープ外。エディタ製品の標準的トレードオフ                             | `vault-repository.ts:147` |
| 4   | auto-commit の失敗（hook 拒否・disk full）が console.error のみで UI に通知されない                               | AC5（git 未検出の UI 通知）は充足（`9d1787c`）。プラン M3 の記述「失敗はログ + 状態通知」の「状態通知」部分は runtime コミット失敗には未適用。ただしデバウンス再試行があり持続的失敗は git ツールで可視 | `vault-service.ts:109`    |
| 9   | `open()` に mutex がなく、`vault:choose` の連打で migration / rebuild が並行実行され得る                          | 実は migration は frontmatter id で冪等、rebuild は単一トランザクションで SQLite が直列化するため実害は限定的。それでも安価な mutex で硬くできる                                                        | `vault-service.ts:177`    |
| 14  | `uniqueRelPath` が Unicode 正規化（NFC/NFD）をしなく、macOS（APFS は正規化非依存）で同一ファイル衝突が起き得る    | 実在する macOS エッジ（`café` NFC と NFD が別文字列だが同一ファイル）。修正は taken 比較時の `.normalize('NFC')` 追加で安価                                                                             | `vault-store.ts:269`      |

## DISMISSED

| #   | Reviewer finding                                               | Dismissal reason                                                                                                                                                         | Category           |
| --- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| 1   | `vault:choose` が open() 成功前に path を保存                  | `9bacb6a` で修正済み。現在の index.ts:188-189 は open → storeSettings 順。レビュアーの推奨コードがそのまま現状                                                           | already-addressed  |
| 2   | `daily:get-or-create` の日付バリデーション欠如                 | `9bacb6a` で修正済み。index.ts:159-161 に `/^\d{4}-\d{2}-\d{2}$/` チェックあり                                                                                           | already-addressed  |
| 5   | フォルダ rename が EXDEV（マウントポイント跨ぎ）で失敗         | rename は vault ルート内の相対パス間（`resolveWithinVault` が両方を root 内に束縛）。同一 root 内で別 FS になるのは vault 内 bind mount のみで奇妙                       | context-aware-safe |
| 6   | `deleteFolder` が .gitkeep を DB コミット前に削除              | DB txn が失敗しても frontmatter の trash 書き込みは済んでおり、再スキャン後の収束先（フォルダ消滅 + ノート trash）はユーザーの要求状態そのもの。不整合は一時的           | context-aware-safe |
| 7   | タグ rename マージで created_at が失われる                     | レビューアー自身が「not user-visible」と判断。挙動への影響なし                                                                                                           | out-of-scope       |
| 8   | watcher `pause()` が保留イベントを破棄し import が反映されない | アプリ自身の書き込みは vault-repository がインデックス行を同期更新するため watcher イベント不要。pause は外部変更検出のエコー抑制であり、イベント破棄は設計どおり        | false-positive     |
| 10  | case-insensitive FS で移行が重複行を生む                       | `uniqueRelPath` の lowercase 集合がまさにその緩和策。2 番目のノートは `note (2).md` という別ファイルになる。「同じファイルを指す 2 行」は発生しない                      | false-positive     |
| 11  | `purgeNote` が空フォルダの .gitkeep を残し続ける               | 空フォルダは .gitkeep で永続化する**デザインどおり**（plan 設計ピン）。フォルダ削除 UI（deleteFolder）が .gitkeep を削除する手段として存在                               | false-positive     |
| 12  | fallback identity commit 失敗時に古い HEAD を返す              | fallback の `runGit` は try/catch の外側で throw し、rev-parse に到達しない。誤 hash 返却経路は存在しない                                                                | false-positive     |
| 13  | `vault:changed` が rebuild 完了前に発火                        | `activeRebuild.then(() => onChanged(...))` — rebuild 完了後に発火する。rebuild 失敗を握る挙動はドキュメント化された意図（fs transient error を main クラッシュさせない） | false-positive     |
| 15  | symlink ディレクトリが vault 外を走査し得る                    | `readdir(withFileTypes)` の Dirent は symlink に対して `isDirectory()=false, isSymbolicLink()=true` を返すため walkVault は symlink を辿らない                           | false-positive     |
| 16  | `writeVaultFile` の一時ファイル名衝突（randomUUID）            | UUIDv4 衝突確率は ~2^-122。実用上無視できる理論的懸念                                                                                                                    | false-positive     |
| 17  | vault 移動時に復元 UI がない                                   | 起動時 open() 失敗は catch され getRoot() が null → renderer が初回起動オーバーレイ（「Choose a vault folder」）を表示 → 再選択で復元可能                                | false-positive     |
| 18  | v4 DB（rel_path なし）からの移行が未検証                       | レビューアー自身の分析で「folder_id 系譜を辿って works」「migrate.test.ts でテスト済み」と結論                                                                           | false-positive     |

Categories: false-positive, already-addressed, style-preference, out-of-scope, context-aware-safe
