# Self-review: タグ入力・サイドバーTagsパネル・タグ整理

- Date: 2026-12-27
- Branch: `feat/tag-input-and-sidebar-panel`
- Commit: `276706e` refactor(tags): remove untagged filter from tag list
- Diff: 14 files, +459 / -384

## Scope of review

- `src/main/vault/tag-meta.ts`, `tag-meta.test.ts`
- `src/main/vault/vault-repository.ts`, `vault-repository.test.ts`, `vault-index.ts`
- `src/renderer/src/App.tsx`
- `MarkdownEditor`（ghost タグ入力・候補・IME ガード）
- `NoteSidebar`（file タブ下部の折り畳み Tags パネル）
- `TagList`（タグ追加UIと Untagged 行の削除）
- stories / README

## Checklist

| Item | Result |
| --- | --- |
| 命名が周辺コードと整合している | OK |
| デッドコード・不要 prop・古いコメントが残っていない | OK（未タグ表示の state / props / story を整理） |
| null / undefined 安全性 | OK（IME 中 Enter 無視、候補なし時の分岐、registry 欠損耐性） |
| エラーハンドリング | OK（createTag / setNoteTags の IPC 失敗を status 表示） |
| セキュリティ | OK（新規の外部入力・パス操作なし） |
| 意図しない変更がない | OK（README と関連テストのみ） |
| ドキュメント更新 | OK（README の Tags / Storage を新仕様に更新） |
| アクセシビリティ | OK（`aria-label="Add tag"`、`aria-controls`、ボタン role） |

## Findings

### Critical

なし。

### Major

なし。

### Minor

1. `createTag` はエディタ入力から即座に `setNoteTags` で付与される前提で DB 行と登録簿を作る。付与 IPC が失敗した場合、未使用タグは次回のタグ編集・purge・vault 再構築まで残る。
2. ゴミ箱内のノートにのみ付いているタグは `note_tags` リンクを持つため「使用中」として残る。復元時にタグがそのまま戻ることを優先した挙動。
3. 収束したタグ一覧の空状態メッセージは英語のみ（既存 UI に合わせた）。

## Verdict

CRITICAL / MAJOR なし。MINOR は意図した設計の範囲。マージ可。
