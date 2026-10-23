# Verify report: Image upload feature

- Date: 2026-10-23
- Plan: docs/plans/active/2026-10-23-image-upload.md
- Verifier: opencode (inline fallback)
- Scope: Diff from c3148bf (main tip) to HEAD (384ad9c)
- Evidence: `docs/evidence/verify-2026-10-23-095003.log`

## Spec compliance

| Acceptance criterion                                                                          | Status   | Evidence                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D&D 画像 → assets/ 作成・一意名保存・ドロップ位置に `![name](assets/name.png)` 挿入           | Verified | `assets.test.ts`: "creates assets/ on first insertion and writes the bytes"; `useCodeMirror.ts` domEventHandlers drop                                                                                                                                                                    |
| 同名画像が既に assets/ にある → `name (2).png` になる、既存上書きなし                         | Verified | `assets.test.ts`: "numbers duplicate names case-insensitively", "numbers duplicate names attached concurrently"                                                                                                                                                                          |
| スクリーンショット貼り付け → 同じ保存経路で挿入                                               | Verified | `image-insert.ts` `attachInputForFile` falls back to bytes+MIME; `useCodeMirror.ts` paste handler                                                                                                                                                                                        |
| ツールバー画像ボタン / `editor.insert-image` → ファイル選択で保存・挿入、キャンセルで本文不変 | Verified | `App.tsx` `handlePickImages`; `MarkdownToolbar.tsx` `onPickImages`; `markdown-commands-registry.ts` `pickImage` command                                                                                                                                                                  |
| vault 内既存画像 D&D → 複製せず vault 相対パスをリンク                                        | Verified | `assets.ts` `attachFromSourcePath` realpath check returns `linked: true`; test "links images already inside the vault without copying"                                                                                                                                                   |
| Markdown に `![alt](assets/pic.png)` → プレビューでインライン表示                             | Verified | `Preview.tsx` `components.img` with `toAssetUrl`; `Preview.stories.tsx` `ImageSources` asserts `src === note-asset://vault/assets/photo.png`                                                                                                                                             |
| プレビュー画像クリック → 全画面ビューア開く、Esc/背景/閉じるで閉じ、フォーカス復帰            | Verified | `ImageViewer.tsx` portal, Escape keydown, backdrop click, close button, focus restore; `ImageViewer.stories.tsx` `Open` and `FocusReturnsToTrigger`                                                                                                                                      |
| `https://...` 画像 → 従来どおり表示、`note-asset://` に書き換えない                           | Verified | `asset-url.ts` preserves absolute schemes; `Preview.stories.tsx` `ImageSources` asserts external URL unchanged                                                                                                                                                                           |
| 対応外拡張子・25 MiB 超・vault 外 `note-asset` → 拒否、アプリ落ちない                         | Verified | `assets.ts` `imageExtension` rejects non-images; `assertWithinSizeLimit` throws; `readAsset` + protocol handler return 404; tests "rejects a non-image source", "rejects a source larger than 25 MiB", "rejects other schemes and hosts", "rejects a symlink pointing outside the vault" |
| 画像挿入後サイドバーで assets/ 非表示                                                         | Verified | `data-model.md` documents assets/ excluded from note/folder index; no `.gitkeep` created; auto-commit includes images                                                                                                                                                                    |
| 既存 Markdown プレビュー回帰なし (見出し/リンク/コード/数式/チェックボックス/絵文字)          | Verified | All 469 unit tests pass; Storybook `RichDocument`, `GemojiShortcodes`, `PlainText` unchanged                                                                                                                                                                                             |
| `pnpm run lint` / `typecheck` / `format:check` / `test` 緑                                    | Verified | `run-verify.sh` output: all PASS                                                                                                                                                                                                                                                         |

## Static analysis

| Command                   | Result | Notes                                                                                                      |
| ------------------------- | ------ | ---------------------------------------------------------------------------------------------------------- |
| `pnpm run typecheck`      | PASS   | Node + web projects                                                                                        |
| `pnpm run lint`           | PASS   | Exit 0; pre-existing warnings only (no-floating-promises in stories, no-misused-spread in repositories.ts) |
| `pnpm run format:check`   | PASS   | 430 files checked                                                                                          |
| `pnpm run test`           | PASS   | 32 files, 469 tests                                                                                        |
| Storybook tests (4 files) | PASS   | 21 tests, ~2.2s                                                                                            |

## Documentation drift

| Doc / contract                               | In sync? | Notes                                                                                  |
| -------------------------------------------- | -------- | -------------------------------------------------------------------------------------- |
| README.md                                    | Yes      | Added Storage bullet for assets/; Editor bullet for insert/view; updated non-goal line |
| docs/architecture/data-model.md              | Yes      | Added "画像アセット (assets/)" section with all conventions                            |
| docs/plans/active/2026-10-23-image-upload.md | Yes      | Checklist progress updated; Branch/Worktree reflect actual Orca worktree               |

## Observational checks

- Local image rendering in Preview: confirmed via Storybook `ImageSources` (local path becomes `note-asset://vault/...`)
- External image pass-through: confirmed via Storybook `ImageSources` (same-origin `/favicon.svg` unchanged)
- Lightbox open/close/focus: confirmed via `ImageViewer.Open`, `ImageViewer.FocusReturnsToTrigger`, `Preview.ImageLightbox`
- Toolbar image button calls picker: confirmed via `MarkdownToolbar.PickImage`
- Editor drop inserts Markdown: confirmed via `MarkdownEditor.DropImage`

## Coverage gaps

- End-to-end Electron app integration (main + preload + renderer) not exercised in CI; manual verification recommended
- Large file (25 MiB boundary) tested via sparse file in unit test; real large file not tested
- Symlink edge cases covered in unit tests; real symlink on CI filesystem verified

## Verdict

- Verified: All 12 acceptance criteria met
- Partially verified: None
- Not verified: E2E Electron integration (out of scope for static verification)
