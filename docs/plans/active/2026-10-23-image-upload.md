# 画像の D&D 挿入・プレビュー表示・assets 自動保存

- Status: Draft
- Owner: opencode
- Date: 2026-10-23
- Related request: ユーザー依頼「画像をdrag and dropでノートに挿入する機能と画像を見る機能、画像を挿入したときに自動で画像専用フォルダを作ってそこに入れる機能」
- Related issue: N/A
- Type: feat
- Branch: Makky1220/feat-image-upload
- Worktree: /Users/masaki/orca/workspaces/note-app-desktop/feat-image-upload

## Objective

ノート編集画面へ画像をドラッグ&ドロップ（およびクリップボード貼り付け・
ファイル選択）で挿入できるようにする。画像は vault 直下の `assets/` へ
初回挿入時に自動作成して保存し、Markdown には vault ルート相対の
`![name](assets/name.png)` を書き込む。プレビューではその画像をインライン
表示し、クリックで全画面表示（閉じる / Esc / 背景クリック）できるようにする。

## Scope

- vault 直下 `assets/` の遅延作成（画像が実際に保存されるときだけ作る。
  `.gitkeep` は作らない）
- 外部画像ファイルの `assets/` へのコピー（一意名・拡張子検証・サイズ上限）
- vault 内の既存画像をドラッグした場合は複製せず、既存の vault 相対パスをリンク
- エディタへの画像 D&D（ドロップ位置へ挿入）
- クリップボード画像の貼り付け（スクリーンショット想定）
- ツールバーの画像ボタン / `editor.insert-image` キーマップからのファイル選択
  （複数選択可）
- プレビューでのローカル画像インライン表示
- 画像クリックによる全画面ビューア（portal・Esc・背景クリック・閉じるボタン・
  フォーカス復帰）
- 独自プロトコル `note-asset://` による画像配信（vault 外・`..`・symlink・
  非画像拡張子の拒否）
- README と `docs/architecture/data-model.md` の更新

## Non-goals

- ライブプレビュー（CodeMirror 編集中）への画像インライン表示
- 画像のリサイズ・整列・キャプション編集・ドラッグ並べ替え
- ノート削除時の孤立画像クリーンアップ
- Markdown import / export への画像同梱
- `assets/` 名の設定変更（設定 UI・設定モデルは追加しない）
- リモート画像 URL のダウンロードやローカル保存
- OS の既定アプリで画像を開く導線
- ノート相対パス（`../assets/x.png` など）の解決
- HTML 内の画像 URL だけを貼り付けた場合の取り込み（ファイルとして渡された
  画像のみ対象）
- vault ごとの設定切り替え（既存どおり単一 vault）

## Assumptions

- 対象形式は png / jpg / jpeg / gif / webp / avif / bmp / svg。大文字拡張子も許可する。
- 1 ファイルの上限は 25 MiB。超過はエラーとして通知し、保存しない。
- 重複名はノートと同じく `name (2).png` のように連番を付ける。
- vault 内の既存画像は複製せずリンクする（明示的に複製したい場合は別途変更）。
- 画像の alt は元ファイル名（拡張子なし）を既定にする。空の場合は `image`。
- `assets/` は note index の対象外（`.md` でも `.gitkeep` でもない）ため、
  サイドバーのフォルダ一覧には現れない。
- `assets/` への書き込みは既存の vault watcher / auto-commit の対象になる。
  auto-commit には画像も含まれる。
- レンダラーの dev サーバーは `http://localhost`、本番は `file://` だが、
  独自プロトコルはどちらでも同一に動作する。
- Electron 44.7.2 の `protocol.handle` / `webUtils.getPathForFile` が使える。
- `rehype-sanitize` は相対 `img src` を落とさない（`assets/x.png` は通過する）。
- Storybook には preload が無いため、添付処理は DI にして story 側でモックする。

## Affected areas

| Area               | Files                                                                                                                                   |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| 共有定数・型       | `src/shared/image.ts`（新規）、`src/shared/image.test.ts`（新規）                                                                       |
| 画像保存           | `src/main/vault/assets.ts`（新規）、`src/main/vault/assets.test.ts`（新規）                                                             |
| 画像配信           | `src/main/asset-protocol.ts`（新規）                                                                                                    |
| IPC / 起動         | `src/main/index.ts`                                                                                                                     |
| preload            | `src/preload/index.ts`、`src/preload/index.d.ts`                                                                                        |
| URL 変換           | `src/renderer/src/lib/asset-url.ts`（新規）、`asset-url.test.ts`（新規）                                                                |
| Markdown 挿入      | `src/renderer/src/lib/image-insert.ts`（新規）、`image-insert.test.ts`（新規）                                                          |
| エディタ           | `src/renderer/src/hooks/useCodeMirror.ts`、`components/editor/Editor/Editor.tsx`、`components/editor/MarkdownEditor/MarkdownEditor.tsx` |
| ツールバー         | `components/editor/MarkdownToolbar/MarkdownToolbar.tsx`、`.stories.tsx`                                                                 |
| スラッシュコマンド | `src/renderer/src/lib/markdown-commands-registry.ts`、`slash-command.ts`                                                                |
| プレビュー         | `components/editor/Preview/Preview.tsx`、`.stories.tsx`、`styles/preview.css`                                                           |
| 画像ビューア       | `components/editor/ImageViewer/`（新規）、`.stories.tsx`                                                                                |
| アプリ配線         | `src/renderer/src/App.tsx`                                                                                                              |
| ドキュメント       | `README.md`、`docs/architecture/data-model.md`                                                                                          |

## Design decisions

1. **保存先** — 決定: vault 直下の `assets/`。
   - ノートを移動・改名してもリンクが壊れない。
   - ノートごとのサブフォルダや設定可能なフォルダ名より実装・テストが小さい。
   - 既存のノート命名規則（一意名の連番）を流用できる。
2. **Markdown のパス** — 決定: vault ルート相対（`assets/name.png`）。
   - レンダラーがノートの `rel_path` を知らなくても解決できる。
   - Obsidian などでも扱いやすい形式。
   - 標準 Markdown のノート相対解決ではない点は非ゴールとして明記する。
3. **画像配信** — 決定: 独自プロトコル `note-asset://vault/<path>`。
   - `file://` は dev サーバーから読めず、IPC で毎回 base64 化する方式は
     大きな画像でメモリ・転送コストが高い。
   - プロトコル側で vault 境界・拡張子・symlink を検証できる。
4. **プレビューでの解決** — 決定: `img` コンポーネントで相対 `src` だけを
   `note-asset://` に変換する。`http(s)` / `data:` / 既に `note-asset:` の
   `src` は変更しない。
   - `rehype-sanitize` の後に変換するため、sanitizer の protocol 追加が不要。
5. **閲覧機能** — 決定: プレビューのインライン表示 + クリックで全画面
   オーバーレイ。ライブプレビューは対象外（ユーザー選択）。
6. **挿入経路** — 決定: D&D・クリップボード貼り付け・ツールバー/キーマップの
   ファイル選択（ユーザー選択）。すべて main の `attachImage` を共有する。
7. **vault 内画像の D&D** — 決定: コピーせず既存パスをリンク。
   - 同一ファイルの重複を避け、vault 内の整理方針を尊重する。
8. **ファイル選択の実装** — 決定: main の `dialog.showOpenDialog` で選択し、
   main 側でコピーまで行う。renderer に絶対パスを渡さない。
9. **D&D のファイル取得** — 決定: `webUtils.getPathForFile`。
   - `File.path` は Electron 32 以降で削除済み。
   - パスが取れない場合（クリップボード等）は `ArrayBuffer` を IPC で送る。
10. **挿入位置** — 決定: `view.posAtCoords()` が取れればドロップ位置、
    取れなければ現在の選択位置。保存完了後に Markdown を 1 回だけ dispatch する。

Critical forks: 解消済み（保存先 / 閲覧範囲 / 挿入経路はユーザー確認済み）。

## Acceptance criteria

- [ ] Given vault を開いたノートで画像をエディタへ D&D する, When ドロップする,
      Then `assets/` が無ければ作成され、画像が一意名で保存され、ドロップ位置に
      `![name](assets/name.png)` が挿入される
- [ ] Given 同名の画像が既に `assets/` にある, When 別の画像を同じ名前で挿入する,
      Then `name (2).png` になり、既存ファイルは上書きされない
- [ ] Given スクリーンショットをクリップボードに持っている, When エディタで貼り付ける,
      Then 同じ保存経路で画像が挿入される
- [ ] Given ツールバーの画像ボタンまたは `editor.insert-image` を実行する,
      When 画像を選択する, Then 画像が保存・挿入される。キャンセル時は本文が変わらない
- [ ] Given vault 内の既存画像を D&D する, When ドロップする, Then 複製されず、
      その vault 相対パスがリンクされる
- [ ] Given Markdown に `![alt](assets/pic.png)` がある, When プレビューを開く,
      Then 画像がインライン表示される
- [ ] Given プレビューの画像をクリックする, When ビューアが開く, Then 全画面で表示され、
      Esc / 背景クリック / 閉じるボタンで閉じ、元の画像へフォーカスが戻る
- [ ] Given `https://...` の画像, When プレビューを開く, Then 従来どおり表示され、
      `note-asset://` に書き換えられない
- [ ] Given 対応外拡張子・25 MiB 超・vault 外を指す `note-asset` URL,
      When 挿入または表示を試みる, Then 拒否され、アプリは落ちない
- [ ] Given 画像を挿入した, When サイドバーを見る, Then `assets/` フォルダは
      フォルダ一覧に表示されない
- [ ] 既存の Markdown プレビュー（見出し・リンク・コードブロック・KaTeX・
      チェックボックス・絵文字）に回帰がない
- [ ] `pnpm run lint` / `pnpm run typecheck` / `pnpm run format:check` /
      `pnpm run test` が緑

## Implementation outline

1. **共有モジュール**: `src/shared/image.ts` に拡張子・MIME・入力/結果型・
   `isImageFileName` / `mimeTypeForImage` を追加し、unit テストを書く。
2. **画像保存**: `src/main/vault/assets.ts` に
   - ファイル名 sanitize（Unicode 維持・長さ上限・不正文字除去）
   - `assets/` の遅延 `mkdir`
   - ケースインセンシティブな一意名解決
   - `attachImage(root, input)`（外部コピー / ArrayBuffer / vault 内リンク）
   - `readAsset(root, relPath)`（拡張子検証 + `realpath` で vault 境界確認）
     を実装し、`vault-store.ts` の `resolveWithinVault` を再利用する。
3. **画像配信**: `src/main/asset-protocol.ts` に scheme 登録と
   `protocol.handle` を実装。`note-asset://vault/<path>` を `readAsset` で解決し、
   `Content-Type` 付きの `Response` を返す。失敗は 404。
4. **IPC**: `src/main/index.ts` に `image:attach` / `image:pick` を追加。
   `app.whenReady()` 前に scheme を登録し、ready 後に handler を設置する。
5. **preload**: `attachImage` / `pickImages` / `getPathForFile` を公開し、
   `index.d.ts` に型を追加する。
6. **URL 変換**: `asset-url.ts` の `toAssetUrl` を実装。
   `http(s)` / `data:` / `note-asset:` / protocol-relative は温存し、
   相対パスだけ `new URL(src, 'note-asset://vault/')` で正規化する。
7. **挿入処理**: `image-insert.ts` に `markdownForImage`（alt の bracket 除去、
   パスはセグメント単位で `encodeURIComponent`）と `insertImages` を実装。
8. **エディタ**: `useCodeMirror` に `EditorView.domEventHandlers` で
   `drop` / `paste` / `dragover` を追加。DI された callback に
   `File[]` と挿入位置を渡す。画像が含まれるときだけ `preventDefault` し、
   `dragover` で `dropEffect = 'copy'` にする。
9. **MarkdownEditor**: `attachImage` / `pickImages` / `getPathForFile` /
   `onImageError` を props で受け取り、`Promise.allSettled` で順序を保って
   保存。成功分だけ挿入し、失敗は `flashStatus` に流す。
10. **ツールバー / キーマップ / スラッシュコマンド**: 画像ボタンは
    `onPickImages` を優先し、未指定なら従来の `insertImage` にフォールバック。
    `editor.insert-image` と slash の `image` も同じ picker 経路へ寄せる。
11. **プレビュー**: `Preview` の `components.img` に `MarkdownImage` を追加。
    `loading="lazy"`、`max-width: 100%`、読み込み失敗時の代替表示、クリックで
    `ImageViewer` を開く。
12. **ビューア**: `ImageViewer` を portal で実装。Esc・背景クリック・閉じる
    ボタン・フォーカス復帰・`role="dialog"` / `aria-modal`。
13. **ドキュメントと検証**: README / data-model を更新し、lint / typecheck /
    format:check / test を実行する。

## Verify plan

- Static analysis checks:
  - `pnpm run lint`
  - `pnpm run typecheck`
  - `pnpm run format:check`
- Spec compliance criteria to confirm:
  - 保存先が常に `<vault>/assets/` で、初回だけ作成されること
  - Markdown が vault ルート相対で、ノート移動後もリンクが有効なこと
  - D&D / paste / picker / vault 内リンクの 4 経路が同じ保存処理を通ること
  - `note-asset://` が vault 外・`..`・symlink・非画像を返さないこと
- Documentation drift to check:
  - README の機能一覧に画像挿入・表示・`assets/` が載っていること
  - `docs/architecture/data-model.md` の vault 規約に `assets/` が追記され、
    note index / folder index の説明と矛盾しないこと
  - `docs/plans/active/2026-10-23-image-upload.md` のスコープと実装が一致すること
- Evidence to capture:
  - `docs/reports/self-review-2026-10-23-image-upload.md`
  - `docs/reports/verify-2026-10-23-image-upload.md`
  - `docs/reports/test-2026-10-23-image-upload.md`

## Test plan

- Unit tests:
  - `src/shared/image.test.ts`: 拡張子判定（大文字含む）、MIME マッピング、
    非画像ファイルの拒否
  - `src/main/vault/assets.test.ts`: 初回 `assets/` 作成、外部ファイルのコピー、
    `ArrayBuffer` 保存、vault 内パスのリンク（無複製）、同名連番、Unicode /
    空白 / 長いファイル名、25 MiB 超、非画像拡張子、vault 外パス、symlink 拒否
  - `src/renderer/src/lib/asset-url.test.ts`: 相対パス変換、外部 URL 温存、
    `..` の正規化、`note-asset:` の冪等性
  - `src/renderer/src/lib/image-insert.test.ts`: Markdown 生成、alt の
    bracket エスケープ、スペース・日本語・括弧を含むパスの encoding、複数枚、
    挿入位置
- Integration tests:
  - Storybook: Preview の相対 `img` が `note-asset://vault/...` になり、
    外部 URL は不変
  - Storybook: 画像クリックでダイアログが開き、Esc で閉じる
  - Storybook: MarkdownEditor にモック `attachImage` を渡し、drop で
    Markdown が挿入される
  - Storybook: MarkdownToolbar の画像ボタンが `onPickImages` を呼ぶ
- Regression tests:
  - 既存の `Preview.stories.tsx`（RichDocument / GemojiShortcodes）
  - 既存の `markdown-commands.test.ts` / `live-preview.test.ts`
  - `pnpm run test`（unit project）
- Edge cases:
  - vault 未選択（IPC がエラーを返す）
  - 画像なしの drop / キャンセル
  - 複数画像の一部だけ失敗
  - `assets/` が外部で削除された後の再挿入
  - 既に `assets/` 内にある画像を再度 drop
  - 壊れた `note-asset` URL、404、拡張子偽装
- Evidence to capture:
  - `pnpm run test` の出力
  - lint / typecheck / format:check の出力
  - Storybook interaction test の結果
  - `pnpm dev` での手動スモーク結果（D&D / paste / picker / 再起動後の表示）

## Risks and mitigations

| Risk                                       | Impact | Mitigation                                                                             |
| ------------------------------------------ | ------ | -------------------------------------------------------------------------------------- |
| `note-asset://` 経由の任意ファイル読み出し | 高     | `resolveWithinVault` + 拡張子 whitelist + `realpath` で vault 境界確認。symlink は拒否 |
| dev サーバーから `file://` 画像が読めない  | 高     | 独自プロトコルで配信し、dev / 本番を同一経路にする                                     |
| 大きな画像で renderer / IPC が圧迫         | 中     | 25 MiB 上限。外部ファイルは main がパスから直接コピーし、renderer にバイト列を載せない |
| D&D が Electron のファイルオープンになる   | 中     | `dragover` / `drop` を preventDefault。画像以外は無視                                  |
| 同名画像の上書き                           | 中     | 保存前に `readdir` で一意名を決定し、原子的に書き込む                                  |
| 画像保存で vault 全体の再 index が走る     | 低     | 既存の 150ms debounce で 1 回に収束。頻発する場合のみ tech-debt 化                     |
| `rehype-sanitize` が相対 `src` を落とす    | 低     | 相対 `src` が通過することを unit / Storybook で固定。変換は sanitize 後に行う          |
| Storybook に preload が無い                | 中     | 添付処理を DI にし、story でモック。`window.api` 直接参照を避ける                      |
| ライブプレビューで画像が出ない             | 低     | 非ゴールとして明記。プレビューペイン / split の閲覧で要件を満たす                      |

## Rollout or rollback notes

- DB スキーマ変更・マイグレーションは不要。既存ノートの Markdown も変更しない。
- 新規に作られるのは `<vault>/assets/` と画像ファイル、およびノート本文への
  リンクのみ。古いバージョンでは画像リンクがただのリンクとして残る。
- ロールバックは本ブランチの revert で可能。`assets/` と画像は vault に残るが、
  ノートの本文を壊さない。
- 段階的 rollout は不要（単一デスクトップアプリ）。
- auto-commit を有効にしている場合、画像も `chore: autosave ...` に含まれる。

## Open questions

- vault 内の既存画像は「複製せずリンク」で進める（既定）。常に `assets/` へ
  複製したい場合は実装前に変更する。
- alt は元ファイル名（拡張子なし）を既定にする。空にしたい場合は変更する。
- `assets/` はサイドバー非表示のままにする（`.gitkeep` を作らない）。
  フォルダとして見せたい場合は別途対応が必要。

## Progress checklist

- [x] Plan reviewed
- [x] Branch created
- [ ] Implementation started
- [ ] Review artifact created (`docs/reports/self-review-2026-10-23-image-upload.md`)
- [ ] Verification artifact created (`docs/reports/verify-2026-10-23-image-upload.md`)
- [ ] Test artifact created (`docs/reports/test-2026-10-23-image-upload.md`)
- [ ] PR created
