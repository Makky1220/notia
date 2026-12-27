# Test report: タグ入力・サイドバーTagsパネル・タグ整理

- Date: 2026-12-27
- Branch: `feat/tag-input-and-sidebar-panel`
- Commit: `276706e`
- Evidence:
  - `docs/evidence/verify-2026-12-27-tag-input-and-sidebar-panel.log`
  - `docs/evidence/storybook-2026-12-27-tag-input-and-sidebar-panel.log`

## Unit tests

```
pnpm run test:desktop
Test Files  43 passed (43)
     Tests  592 passed (592)
```

追加・更新した主なテスト:

- `src/main/vault/vault-repository.test.ts`
  - 未使用タグがタグ編集で DB・登録簿から削除される
  - 他のノートで使われているタグは保持し、孤児だけ削除する
  - purge で最後のノートが消えたタグを削除する
  - 再構築で未使用の登録簿エントリを削除する
- `src/main/vault/tag-meta.test.ts`
  - `pruneTagRegistry`
  - 登録簿と DB の合成で未使用エントリを除外する

## Storybook interaction tests

```
vp test run --project storybook TagList NoteSidebar MarkdownEditor
Test Files  3 passed (3)
     Tests  39 passed (39)
```

- TagList: タグ追加入力・Create tag ボタン・Untagged 行が存在しないこと、タグ選択・改名・削除・色・ソート
- NoteSidebar: 折り畳み Tags パネル（既定折り畳み・展開・選択・空状態）、タグフィルタ一覧、タブ
- MarkdownEditor: ghost タグ入力（Enter 付与・新規作成・候補表示・Esc クリア・IME ガード・plus アイコンなし）

## Test gaps

- Electron 実ウィンドウでの目視確認は未実施（Storybook と単体テストでカバー）。

## Verdict

Pass。
