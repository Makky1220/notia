# Walkthrough: タグ管理機能

- Date: 2026-12-13
- Branch: `feat/tag-management`
- Commit: `f7bb5a2`
- Diff: 22 files, +2232 / -244

## 1. データモデル

タグは従来どおり各ノートの frontmatter `tags: [...]` が真実で、SQLite の
`tags` / `note_tags` は派生インデックス。本 PR はそこに vault 内の小さな
登録簿 `.notia/tags.json` を追加する。

```json
{
  "version": 1,
  "tags": [
    { "id": "tag:work", "name": "Work", "color": "blue" },
    { "id": "tag:idea", "name": "idea", "color": null }
  ]
}
```

- 配列順 = 手動表示順
- `color` はプリセットキーのみ。hex は renderer が描画時に解決
- 0 件タグは登録簿に残る
- 壊れた JSON・未知色・重複 id は読み込み時に捨てる（起動は継続）
- 書き込みは temp → rename。vault ルート単位の Promise キューで直列化

## 2. バックエンド

| ファイル                             | 役割                                                                                   |
| ------------------------------------ | -------------------------------------------------------------------------------------- |
| `src/shared/tag-meta.ts`             | 色プリセット / `TagColor` / `TagFilterMode` / 登録簿型 / 寛容パーサ / `TagSummary`     |
| `src/main/vault/tag-meta.ts`         | 登録簿 read/write、キュー、登録・改名・マージ・削除・色・並び順、DB ∪ 登録簿の合成     |
| `src/main/db/repositories.ts`        | `listTagsWithCounts` / `listNotesByTag(mode)` / `listUntaggedNotes`                    |
| `src/main/vault/vault-repository.ts` | create / rename / delete / setNoteTags を登録簿と同期                                  |
| `src/main/vault/vault-service.ts`    | `.notia/` 変更ではインデックス再構築をスキップ                                         |
| `src/main/index.ts`                  | `tags:set-color` / `tags:reorder` / `tags:list-untagged` / mode 付き `tags:list-notes` |

主なフロー:

1. `tags:list` → `readTagRegistry` と `listTagsWithCounts` を並行取得し、
   登録簿順 → DB のみ名前順で `TagSummary[]` を返す。
2. 色変更 / 並び替え → 登録簿を更新し、更新後の一覧を返す（再取得不要）。
3. `setNoteTags` → frontmatter と index を更新後、変更前と変更後のタグを登録簿へ登録。
4. `renameTag` → DB 行があればノート frontmatter を書き換え。既存名への改名は
   マージし、残る側の色と位置を優先。
5. `deleteTag` → DB 行とリンクを削除し、登録簿エントリも削除。

## 3. レンダラー

| ファイル                           | 役割                                                              |
| ---------------------------------- | ----------------------------------------------------------------- |
| `src/renderer/src/lib/tag-view.ts` | `filterTags` / `sortTags` / `intersectTagNotes` / `reorderTagIds` |
| `App.tsx`                          | タグ・選択・AND/OR・ソート・Untagged の state と IPC 呼び出し     |
| `TagList.tsx`                      | 検索、件数、ソート、Any/All、Untagged、右クリックメニュー、DnD    |
| `NoteSidebar.tsx`                  | タグ / 未タグ結果一覧、検索スニペット、All バッジ                 |
| `MarkdownEditor.tsx`               | ノートのタグチップに色ドット                                      |

検索併用の流れ:

```
selectedTagIds + tagFilterMode
  → window.api.listNotesByTag(ids, mode)     // OR / AND
  → searchResults (FTS5)                      // 既存検索
  → intersectTagNotes(notes, results)         // id で交差 + snippet
  → NoteSidebar の tagViewNotes
```

## 4. 破壊的変更・移行

- なし。`.notia/tags.json` は省略可能で、無い場合は従来どおり DB のタグのみ表示。
- preload API は `listTags` の戻り値が `TagSummary[]` に変わり、
  `listNotesByTag` に mode 引数が増える。renderer は同時に更新済み。

## 5. テスト

- 単体: 555 tests / 40 files
- 変更コンポーネントの Storybook interaction: 41 tests / 3 files
- 証跡: `docs/evidence/verify-2026-12-13-tag-management.log`,
  `docs/evidence/storybook-2026-12-13-tag-management.log`

## 6. レビュー観点

- 登録簿の破損耐性（`parseTagRegistry`）
- 0 件タグの維持と削除の境界
- AND クエリの `HAVING COUNT(DISTINCT ...)` が正しいこと
- `.notia/` 変更時に再構築しない一方、`vault:changed` は通知すること
