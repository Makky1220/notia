# Verify: タグ入力・サイドバーTagsパネル・タグ整理

- Date: 2026-12-27
- Branch: `feat/tag-input-and-sidebar-panel`
- Commit: `276706e`
- Raw evidence: `docs/evidence/verify-2026-12-27-tag-input-and-sidebar-panel.log`, `docs/evidence/storybook-2026-12-27-tag-input-and-sidebar-panel.log`

## Acceptance criteria

| # | Requirement | Implementation | Result |
| --- | --- | --- | --- |
| 1 | エディタのタグセレクト＋追加ボタンを常設 ghost 入力に置換 | `MarkdownEditor.tsx` の `Add tag…` 入力 | Pass |
| 2 | Enter で既存タグ（大小無視）付与、未知名は作成して付与 | `createTag` → `applyNoteTagIds` | Pass |
| 3 | 入力中は未付与の既存タグを候補表示 | 候補 listbox / Arrow・Enter・Esc・クリック | Pass |
| 4 | IME 変換中の Enter を無視、Esc でクリア | `isComposing` ガード、Escape ハンドラ | Pass |
| 5 | plus アイコンを付けない | `Plus` アイコン削除 | Pass |
| 6 | タグタブを廃止し file / calendar / trash の3タブに | `App.tsx` / `NoteSidebar.tsx` | Pass |
| 7 | file タブ下部に折り畳み可能な Tags セクション | `NoteSidebar.tsx` の Tags ヘッダー + `TagList` 展開 | Pass |
| 8 | 既定は折り畳み、開閉状態を localStorage に保存 | `notia.tagsPanel.collapsed` | Pass |
| 9 | タグ管理UIからタグ追加不可 | `TagList` の作成入力を削除、`onCreateTag` 削除 | Pass |
| 10 | 未使用タグを自動削除 | `pruneUnusedTags` / `pruneTagRegistry`（setNoteTags・purge・rebuild） | Pass |
| 11 | タグ管理UIの Untagged 行を削除 | `TagList` の Untagged ボタンと関連 props を削除 | Pass |
| 12 | ドキュメント更新 | `README.md` の Tags 節更新 | Pass |

## Static analysis

| Command | Result |
| --- | --- |
| `pnpm run typecheck:desktop` | Pass (2/2) |
| `pnpm run test:desktop` | Pass (43 files / 592 tests) |
| `pnpm exec vp fmt --check <changed files>` | Pass |
| `pnpm exec vp lint <changed files>` | Pass |
| Storybook tests (TagList / NoteSidebar / MarkdownEditor) | Pass (3 files / 39 tests) |

## Documentation drift

- `README.md` の Tags 節を、ghost 入力・折り畳みパネル・タグ追加不可・未使用タグ自動削除・Untagged 行削除に合わせて更新済み。

## Verdict

Pass（型検査・単体テスト・Storybook interaction・format・lint すべて成功）。
