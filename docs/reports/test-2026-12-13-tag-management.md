# Test report: タグ管理機能

- Date: 2026-12-13
- Branch: `feat/tag-management`
- Commit: `f7bb5a2`
- Unit evidence: `docs/evidence/verify-2026-12-13-tag-management.log`
- Storybook evidence: `docs/evidence/storybook-2026-12-13-tag-management.log`

## Unit tests

```
pnpm run test:desktop
Test Files  40 passed (40)
     Tests  555 passed (555)
```

新規テスト:

- `src/main/vault/tag-meta.test.ts`（18 ケース）
  - 登録簿の欠落 / 破損 / 無効エントリ / 重複 id
  - 登録・改名・マージ・削除・色・並び順
  - 並行 write の直列化、書き込み省略
  - DB 件数との合成順（登録簿順 → DB のみ名前順）
  - `listTagSummaries` の DB ∪ 登録簿
- `src/renderer/src/lib/tag-view.test.ts`（4 describe / 12 ケース）
  - 名前フィルタ（選択タグ保持）
  - Manual / Name / Notes / Recent ソート
  - 検索結果との交差と snippet
  - DnD 並べ替え
- `src/main/db/repositories.test.ts`
  - AND/OR 絞り込み、件数・最終使用、未タグ抽出
- `src/main/vault/vault-repository.test.ts`
  - 登録簿への永続化、0 件タグ維持、改名/マージ/削除の同期
- `src/main/vault/vault-service.test.ts`
  - `.notia` 書き込みで再構築されず通知のみ

## Storybook interaction tests (changed components)

```
vp test run --project storybook TagList NoteSidebar MarkdownEditor
Test Files  3 passed (3)
     Tests  41 passed (41)
```

- TagList: 既定表示、選択、空、作成、改名、削除、名前フィルタ、Any/All、ソート変更、色変更、Untagged
- NoteSidebar: タグタブ、選択、タグ/未タグ結果、All バッジ、空状態、操作
- MarkdownEditor: 既存ストーリー（タグチップの色ドット含む）

## Build

```
pnpm -C apps/electron-vite run build
✓ built
```

## Known pre-existing failures (out of scope)

フル Storybook 実行では `SettingsModal` / `KeymapSettings` の 9 ケースが失敗するが、
`git stash -u` で変更前の HEAD でも同一に失敗することを確認済み。今回の変更とは無関係。

## Verdict

Pass。
