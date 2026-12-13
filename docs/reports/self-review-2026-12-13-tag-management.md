# Self-review: タグ管理機能

- Date: 2026-12-13
- Branch: `feat/tag-management`
- Commit: `f7bb5a2` feat(tags): add tag registry, colours, ordering, and filters
- Diff: 22 files, +2232 / -244

## Scope of review

- `src/shared/tag-meta.ts`, `src/main/vault/tag-meta.ts`
- `src/main/db/repositories.ts`, `src/main/vault/vault-repository.ts`, `src/main/vault/vault-service.ts`
- `src/main/index.ts`, `src/preload/*`
- `src/renderer/src/lib/tag-view.ts`, `App.tsx`, `TagList`, `NoteSidebar`, `MarkdownEditor`
- fixtures / stories / README / tests

## Checklist

| Item                                                            | Result                                                        |
| --------------------------------------------------------------- | ------------------------------------------------------------- |
| Naming matches surrounding code (`tag:<name>`, registry naming) | OK                                                            |
| No dead code or leftover debug output                           | OK（`console.warn` は登録簿破損時の既存方針に沿った診断ログ） |
| Null / undefined safety (registry-only tags, DB-only tags)      | OK                                                            |
| Error handling (malformed registry, unreadable file, IPC input) | OK                                                            |
| Security (IPC payload validation, no path traversal, no secret) | OK                                                            |
| No unnecessary changes outside the tag feature                  | OK                                                            |
| Docs updated for behaviour/contract changes                     | OK（README の Tags / Storage）                                |
| Accessibility of new controls (labels, roles, aria-pressed)     | OK                                                            |

## Findings

### Critical

なし。

### Major

なし。

### Minor

1. `TagList` の右クリックメニューで区切り線を出すために `{ label: '', onClick: () => {}, separator: true }` を渡している。`ContextMenu` は separator 時に label/onClick を描画しないため実害はないが、型上はやや不格好。将来 `ContextMenu` に separator 専用ヘルパーを足す余地あり。
2. タグ改名 input は `onBlur` と Enter の両方で確定する。Enter 後に再レンダーで input が外れるため通常は一度しか発火しないが、極端な focus タイミングでは二重送信し得る。2 回目は対象タグが既に消えているため `renameTag` が `null` を返して無害。既存のインライン改名と同じ挙動。
3. 登録簿に載らない DB のみのタグは、その最後のノートから外すと登録簿には残らない（`setNoteTags` は変更前のリンクを登録するため、UI 経由の解除では残る）。アプリ外の frontmatter 編集だけで消えた場合は復元しない。プランの「DB ∪ 登録簿」合成の範囲内。

## Verdict

CRITICAL / MAJOR なし。MINOR 3 件は挙動に影響しない、または意図した設計の範囲。マージ可。
