# ローカルノートのファイル名検索

- Status: Draft
- Owner: opencode
- Date: 2026-09-19
- Related request: chat:2026-09-19-local-note-filename-search
- Related issue: N/A
- Related spec: docs/specs/2026-09-19-local-note-filename-search.md
- Type: feat
- Branch: feat/local-note-filename-search

## Objective

`file` タブの操作バーに検索入力を追加し、`notesFolder` 配下の Markdown ファイル名を大文字小文字を無視した部分一致で検索できるようにする。検索中はツリーをフラットな結果リストに置き換え、選択でノートをタブで開く。

## Scope

- main プロセスに `search-notes` IPC ハンドラと走査・整形ヘルパーを追加
- preload に `searchNotes(folderPath, query)` と共有型 `NoteSearchResult` を追加
- `App.tsx` に検索クエリ・結果・デバウンス・`Cmd/Ctrl+F` フォーカスを追加
- `NoteSidebar` に検索入力と結果リスト（純表示）を追加
- 検索結果フィクスチャと Storybook インタラクションテストを追加

## Non-goals

- 本文（コンテンツ）全文検索、ファジーマッチ、正規表現、複数キーワード
- タグ / frontmatter 検索、検索履歴、インデックス / キャッシュ
- 複数 vault 横断、フォルダ未選択時の検索
- 検索結果のソート順切替、本文行へのジャンプ
- 新規ライブラリ依存の追加

## Assumptions

- 検索対象は `folderPath`（= 設定の `notesFolder`）配下の `.md` のみ。`EXCLUDED_DIRS` は除外。
- 一致は拡張子を除いたファイル名に対する `includes`（case-insensitive）。
- 結果順は path の昇順で安定させる。
- デバウンスは 200ms、結果上限は 200 件。
- 検索状態は `App` が保持し、`NoteSidebar` は純表示コンポーネントとして扱う（既存パターン踏襲）。

## Affected areas

| Area                                                             | Change                                               |
| ---------------------------------------------------------------- | ---------------------------------------------------- |
| `src/main/index.ts`                                              | `search-notes` ハンドラ追加、走査ヘルパー利用        |
| `src/main/note-search.ts`（新規）                                | ツリー平坦化・名前一致・結果整形の純ロジック         |
| `src/preload/index.ts`                                           | `searchNotes` を追加                                 |
| `src/preload/index.d.ts`                                         | `NoteSearchResult` 型と `searchNotes` シグネチャ追加 |
| `src/renderer/src/App.tsx`                                       | 検索 state / デバウンス / `Cmd/Ctrl+F` / 結果取得    |
| `src/renderer/src/components/layout/NoteSidebar/NoteSidebar.tsx` | 検索入力・結果リスト・クリア・`Esc`                  |
| `src/renderer/src/components/__fixtures__/mock-data.ts`          | `mockSearchResults` 追加                             |
| `NoteSidebar.stories.tsx`                                        | 検索のインタラクションテスト追加                     |

## Design decisions

- **検索状態の所在**: `App` が検索クエリ・結果・デバウンスを保持し、`NoteSidebar` へ props で渡す。理由: 既存の「App がデータ/IPC を所有、Sidebar は表示」パターンに一致し、Storybook でフィクスチャによる純 UI テストが可能になる。
- **ロジック分離**: 走査と整形を `src/main/note-search.ts` の純関数に分離し、`index.ts` のハンドラは fs 走査だけを担う。理由: テスト容易性と見通し。
- **一致・順序**: case-insensitive 部分一致、path 昇順、上限 200。理由: 予測可能性とペイロード保護。
- **UI 配置**: 操作バー左端の伸縮入力 + 既存のアイコンボタン群（New note / New folder / daily）。直前コミットでボタンがアイコン化済みのため横幅が確保できる。
- **結果選択時**: `onSelectNote` を再利用し既存タブを再利用する。本文ジャンプはしない（ファイル名検索のため）。
- **Critical forks: None**（主要な分岐は `/spec` で解決済み。上記は既定パターンと仕様で確定できる）。

## Acceptance criteria

- [ ] `search-notes(folderPath, query)` が `.md` のみを対象に、case-insensitive 部分一致の結果を返す
- [ ] 除外ディレクトリ（`.git`, `node_modules`, `.vscode`, `.DS_Store`）配下を含めない
- [ ] 結果は上限 200 件で、`{ name, path, folder }` を持つ
- [ ] 検索入力は New note ボタンの左横に表示され、入力で結果リストがツリーを置き換える
- [ ] 0 件時に空状態メッセージを表示する
- [ ] 結果クリックでノートが開く（既存タブは再利用）
- [ ] `Cmd/Ctrl+F` で検索入力にフォーカスする
- [ ] `Esc` またはクリアボタンでツリー表示に戻る
- [ ] Storybook の検索インタラクションテストが通過する
- [ ] `pnpm run lint` / `pnpm run format:check` / `pnpm run build` が成功する

## Implementation outline

1. `src/preload/index.d.ts` に `NoteSearchResult` を追加し、`api.searchNotes` シグネチャを宣言
2. `src/main/note-search.ts` を追加
   - `flattenTree(tree): TreeNode[]`
   - `matchesQuery(name, query): boolean`
   - `toSearchResults(files, vaultPath): NoteSearchResult[]`（相対 folder 算出・上限適用）
3. `src/main/index.ts`
   - `ipcMain.handle('search-notes', ...)` を追加。空クエリは `[]`、`readDirectoryTree(folderPath)` を再利用して平坦化・整形
4. `src/preload/index.ts` に `searchNotes` を追加
5. `src/renderer/src/App.tsx`
   - `searchQuery` / `searchResults` state、`searchInputRef`
   - クエリ変更時のデバウンス検索 effect（空クエリは結果クリア）
   - `Cmd/Ctrl+F` の keydown effect（`preventDefault` してフォーカス）
   - `NoteSidebar` へ props 追加
6. `NoteSidebar.tsx`
   - props 追加（`searchQuery`, `onSearchQueryChange`, `searchResults`, `searchInputRef`）
   - 操作バー左端に入力 + クリアボタン、`Esc` でクリア
   - `searchQuery.trim()` がある間は結果リスト、それ以外は既存ツリー
   - 結果ボタンクリックで `onSelectNote({ name, path, type: 'file' })`
7. `mock-data.ts` に `mockSearchResults` を追加
8. `NoteSidebar.stories.tsx` に検索表示・結果クリック・0 件・入力コールバックの play テストを追加
9. `package.json` は変更しない（新規依存なし）

## Verify plan

- Static analysis checks: `pnpm run lint`, `pnpm run format:check`, `pnpm run build`（型チェック含む）
- Spec compliance criteria to confirm: 受け入れ基準の各項目を spec と照合
- Documentation drift to check: `docs/specs/2026-09-19-local-note-filename-search.md` と本計画の整合、`AGENTS.md` に影響なし、README に検索手順の記載は不要か確認
- Evidence to capture: lint/build ログ、Storybook 実行ログ

## Test plan

- Unit tests: 純ロジック（`flattenTree` / `matchesQuery` / `toSearchResults`）は Node テスト基盤が無いため、挙動は Storybook 経由と手動確認で担保。必要なら将来 `vitest` Node プロジェクトを追加
- Integration tests: 実 vault での main 走査は手動スモーク（検索入力 → 結果 → ノートオープン）
- Regression tests: 既存 `NoteSidebar` ストーリー（FileTab / GitTab / EmptyTree）が引き続き通過すること
- Edge cases: 空クエリ、大文字小文字差、`.md` 以外、除外ディレクトリ、0 件、200 件超、ルート直下ファイル（folder が空文字）
- Evidence to capture: Storybook テストログ、手動スモーク結果

## Risks and mitigations

| Risk                                                    | Impact | Mitigation                                           |
| ------------------------------------------------------- | ------ | ---------------------------------------------------- |
| `NoteSidebar` の必須 props 追加で既存ストーリーが壊れる | medium | `baseArgs` を更新し、既定値を明示                    |
| 大規模 vault での走査コスト                             | low    | デバウンス + 結果上限。同期走査は名前のみで軽量      |
| 相対 folder 表示のパス区切り差（macOS/Windows）         | low    | `path.relative` を使い、表示は `/` 区切りに正規化    |
| `Cmd/Ctrl+F` が Electron 既定の find と競合             | low    | `preventDefault` で抑制し、file タブ表示時のみ有効化 |
| 検索入力追加で操作バーが窮屈                            | low    | 入力を `flex-1 min-w-0`、ボタンはアイコンサイズ維持  |

## Rollout or rollback notes

- 追加のみで既存挙動は不変。問題時は `NoteSidebar`/`App` の検索 props と `search-notes` ハンドラを除去すれば元に戻る。
- データ移行や設定変更は無し。

## Open questions

- 結果ファイル名の一致部分ハイライト（MVP では付けない。付ける場合は純ロジックを追加）
- 結果上限 200 の妥当性（実利用で見直し）

## Progress checklist

- [x] Plan reviewed
- [x] Branch created
- [x] Implementation started
- [x] Review artifact created
- [x] Verification artifact created
- [ ] Test artifact created
- [ ] PR created
