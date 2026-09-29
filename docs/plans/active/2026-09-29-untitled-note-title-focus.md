# ノート追加時はタイトルを空にし、タイトル入力欄にカーソルを置く

- Status: Draft
- Owner: Claude Code
- Date: 2026-09-29
- Related request: 「ノートを追加する時ノートの名前を無しにしてタイトルを挿入するところにカーソルを合わせるようにしたい」
- Related issue: N/A
- Type: feat
- Branch: feat/untitled-note-title-focus

## Objective

新規ノート作成時に自動採番タイトル（`note <timestamp>`）を付与せず、タイトルが空のままノートを作成し、そのままタイトル入力欄にフォーカスを当てる。「新規ノート」ボタンを押す → そのままタイトルを入力する、という 1 ステップでタイトルつきのノートを作れるようになる。

## Scope

1. `note:create` IPC がタイトル未指定時に空文字を保持する（自動採番をやめる）。
2. タイトルが空のノートを一覧 UI（サイドバーツリー / タブバー / タグフィルタ一覧 / 検索結果）で `Untitled` として表示する。表示専用ヘルパーを新設し、4 画面から共有する。
3. 新規ノート作成時にタイトル `<input>` へフォーカスする。既存の `saveRequest` と同じ「連番 prop から `useEffect` で受ける」パターンを再利用する。

## Non-goals

- タイトル入力欄の Enter キーの挙動変更（現状の blur のみを維持。ユーザー確認済み）。
- デイリーノート（`getOrCreateDailyNote`）へのフォーカス適用。日付タイトルを持つため対象外。
- 無題ノートを自動的に削除するライフサイクル機能。
- サイドバーコンテキストメニューからノート名を変更する動線（現状 `TreeItem` の note ブランチに rename input が無く動作しない既存のギャップ。別課題）。
- ツリーソート順の変更。

## Assumptions

- タイトル未入力のノートがソート先頭に来る（`localeCompare` で `''` が最小）のは許容する。
- 空タイトルは DB / sync 側で不正な値ではない。desktop schema は `title TEXT NOT NULL`、backend schema は `title text().notNull().default('')`（`apps/backend/src/db/schema.ts:91`）で、いずれも空文字を許容する。
- フォーカスは新規ノート作成操作に限定する。既存の無題ノートを開くだけの操作ではフォーカスを奪わない。

## Affected areas

| File                                                                                        | 変更内容                                                                     |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `apps/desktop/src/main/index.ts:55`                                                         | 既定タイトルを `''` に変更                                                   |
| `apps/desktop/src/renderer/src/lib/note-title.ts`                                           | 新規。`displayNoteTitle` / `UNTITLED_LABEL`                                  |
| `apps/desktop/src/renderer/src/lib/note-title.test.ts`                                      | 新規。unit テスト                                                            |
| `apps/desktop/src/renderer/src/components/layout/TreeItem/TreeItem.tsx:170`                 | `node.name` を `displayNoteTitle` 経由にする                                 |
| `apps/desktop/src/renderer/src/components/layout/Header/Header.tsx:63`                      | `tab.note?.title` を `displayNoteTitle` 経由にする                           |
| `apps/desktop/src/renderer/src/components/layout/NoteSidebar/NoteSidebar.tsx:269,298`       | タグフィルタ一覧と検索結果を `displayNoteTitle` 経由にする                   |
| `apps/desktop/src/renderer/src/components/editor/MarkdownEditor/MarkdownEditor.tsx`         | `titleFocusRequest` prop、`titleInputRef`、フォーカス effect、input の `ref` |
| `apps/desktop/src/renderer/src/App.tsx:116,304-308,757-782`                                 | `titleFocusRequest` state、`handleCreateNote` での increment、prop 配線      |
| `apps/desktop/src/renderer/src/components/editor/MarkdownEditor/MarkdownEditor.stories.tsx` | フォーカス動作の play テスト追加                                             |
| `apps/desktop/src/main/db/repositories.test.ts`                                             | 空タイトル round-trip の回帰テスト追加                                       |

## Design decisions

Critical forks: None（すべてユーザー確認済み、または既存パターンから一意に決まる）。

- **無題ノートの表示ラベル = `Untitled`（英語）** — 決定: ユーザー回答。rationale: 本 app の UI 文言（`New note` / `Note title` / `No notes found`）はすべて英語で、日本語を混ぜると UI が一貫性を失う。
- **フォーカス要求の受け渡し = 連番 prop（`titleFocusRequest`）** — 決定: 既存 `saveRequest`（`App.tsx:116` から `MarkdownEditor.tsx:177-186`）と同方式。rationale: 同じファイル内に先例があり、命令的な ref やグローバルイベントといった新しい仕組みが要らない。連番にすることで 1 回だけフォーカスになることと、同一 value の再レンダーで副作用が再実行されないことを担保できる。
- **フォーカス対象は新規ノート作成のみ** — 決定: 上記と同じ。rationale: 「無題ノートを開いたら常にフォーカス」だと、ユーザーが本文をクリックした直後にフォーカスを奪う回帰が出る。作成操作という明確なユーザー意図に紐づける。
- **フォーカス effect はタイトル input の `ref` に `focus()` を呼ぶだけ**。`select()` は使わない。rationale: タイトルは空なのでカーソル位置の差がない。
- **フォーカス順の安全性** — CodeMirror の `new EditorView()` は autofocus しない（`@codemirror/view@6.43.6` の `EditorView` コンストラクタに `this.focus()` がない）。また React では子 effect が親 effect より先に走るため、`Editor` のマウント後に `MarkdownEditor` のフォーカス effect が走る。`requestAnimationFrame` などの追加同期は不要。

## Acceptance criteria

- [x] `window.api.createNote({})` で作成したノートの `title` が `''` になる（`note <timestamp>` が残らない）。
- [x] 新規ノート作成直後にタイトル `<input>` にフォーカスがある。新規ノートボタンと `app.new-note` キーバンドはどちらも `handleCreateNote` を呼ぶ同一経路のため、story で確認済み。
- [ ] タイトルが空のノートが、サイドバーツリー / タブバー / タグフィルタ一覧 / 検索結果の 4 箇所すべてで `Untitled` として表示される。3 箇所は自動テスト済み、タブバーは既存の story 障害で未検証（後述）。
- [x] タイトルが空のノートで本文検索が従来どおりヒットする。
- [x] タイトルを入力して blur すると `renameNote` が呼ばれ、ツリーとタブの表示が `Untitled` から実タイトルに変わる。
- [x] 既存タイトルを持つノートの表示と rename 挙動が変わらない。
- [x] タイトル入力欄の Enter は blur のみ（変更しない）。
- [x] `pnpm run lint` / `pnpm run typecheck` / `pnpm run test` / `pnpm run format:check` がすべて green。

## Implementation outline

1. `note-title.ts` と `note-title.test.ts` を新設し、純粋関数として fallback を実装しテストする。
2. 4 つの表示箇所を `displayNoteTitle` に置き換える。
3. `main/index.ts` の既定タイトルを `''` にする。
4. `MarkdownEditor` に `titleFocusRequest` prop、`titleInputRef`、フォーカス effect を追加し、`App` から配線を追加する。
5. `repositories.test.ts` に空タイトル round-trip のテスト、`MarkdownEditor.stories.tsx` にフォーカスの play テストを追加する。

## Verify plan

- Static analysis checks: `pnpm run lint`、`pnpm run typecheck`、`pnpm run format:check`
- Spec compliance criteria to confirm: 上記 Acceptance criteria 全部
- Documentation drift to check:
  - `README.md` と `docs/architecture/data-model.md` に「新規ノートは `note <timestamp>` で命名される」旨の記述があれば更新する
  - `apps/desktop/src/preload/index.d.ts:143` の `createNote` 型ドキュメント
- Evidence to capture: `scripts/run-verify.sh` の出力（`docs/evidence/verify-*.log`）

## Test plan

- Unit tests:
  - `note-title.test.ts`: `''` / `'   '` / `'memo'` の 3 ケース（`pnpm test` で CI 実行対象）
  - `repositories.test.ts`: 空タイトルで `createNote` したあと `getNote` と `getTree` が空文字を保持すること
- Integration tests: なし。IPC ハンドラ層（`main/index.ts`）には既存テストハーネスが無い（下記 Risks 参照）
- Regression tests: 上記 unit 2 件。加えて `MarkdownEditor` の既存 story 群（`SplitView` / `EditorOnly` / `PreviewOnly` / `NoTabSelected` / `WithTags` / `WithTagsAllAssigned`）が緑のままであること
- Edge cases:
  - 新規ノート作成直後に `activeTab` が未設定（タブ 0 件）→ `openTabForNote` が必ずタブを開くため発生しない
  - 同一ノートの再フォーカス → 連番ガードにより 1 回だけ
  - タイトルが空白のみ（`'   '`）→ `displayNoteTitle` が `Untitled` を返す
  - プレースホルダ表示: `MarkdownEditor` のタイトル input は既存の `placeholder="Note title"` が空タイトル時に出る
- Evidence to capture: `pnpm test` と `pnpm --filter @note-app/desktop exec vitest run --project storybook` の出力

## Risks and mitigations

| リスク                                                                                                          | 影響                                         | 緩和                                                                                                                                   |
| --------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `note:create` の既定タイトル変更は `main/index.ts` にあり、既存テストが無い（同ファイルにテストハーネスが無い） | 自動では red にならない                      | repository 層の round-trip テストを追加し、DB 側が空を保持することを担保する。IPC 層の 1 行は `docs/tech-debt/` に記録して別課題化する |
| フォーカス動作は unit プロジェクト（`environment: 'node'`、DOM なし）では検証できない                           | CI の `pnpm test` ではフォーカス未検証       | Storybook の play テストで検証する（`--project storybook`）。renderer の DOM テスト基盤が無いことも `docs/tech-debt/` に記録           |
| サイドバーコンテキストメニューの Rename が note で無効（既存ギャップ）                                          | 無題ノートをサイドバーから改名できない       | 今回のスコープ外として `docs/tech-debt/` に記録                                                                                        |
| 空タイトルが FTS trigram のタイトル一致検索でヒットしなくなる可能性                                             | タイトル検索の検索性低下                     | 本文は `content` 側にあるため本文検索は従来どおり。`repositories.test.ts` で確認する                                                   |
| `Header.stories.tsx` の既存 3 story が `main` 時点で red（`window.getUser` 未定義）                             | タブバーの `Untitled` 表示を自動検証できない | 追加 story を 넣으면新規に red になるため見送り。`docs/tech-debt/2026-09-29-storybook-missing-preload-bridge-stub.md` に記録           |

## Rollout or rollback notes

- 単一コミット単位の revert で戻せる（データ層のマイグレーションなし。`''` は既存スキーマが許容する）。
- 既に `note <timestamp>` タイトルで作成済みのノートの表示は変わらない（`displayNoteTitle` は非空タイトルをそのまま返す）。

## Implementation result

実装コミット: `feat(desktop): create new notes untitled and focus the title input`

変更点:

| File                                                                                | 変更                                                                                              |
| ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `apps/desktop/src/main/index.ts`                                                    | `input?.title?.trim()                                                                             |     | \`note ${Date.now()}\``を`?? ''` に変更 |
| `apps/desktop/src/renderer/src/lib/note-title.ts`                                   | 新規。`UNTITLED_LABEL` と `displayNoteTitle`                                                      |
| `apps/desktop/src/renderer/src/lib/note-title.test.ts`                              | 新規。unit 5 ケース                                                                               |
| `apps/desktop/src/renderer/src/components/editor/MarkdownEditor/MarkdownEditor.tsx` | `titleFocusRequest` prop、`titleInputRef`、`lastTitleFocusRef`、フォーカス effect、input の `ref` |
| `apps/desktop/src/renderer/src/App.tsx`                                             | `titleFocusRequest` state、`handleCreateNote` 末尾で increment、prop 配線                         |
| `apps/desktop/src/renderer/src/components/layout/TreeItem/TreeItem.tsx`             | note ブランチの `node.name`                                                                       |
| `apps/desktop/src/renderer/src/components/layout/Header/Header.tsx`                 | `tab.note?.title`                                                                                 |
| `apps/desktop/src/renderer/src/components/layout/NoteSidebar/NoteSidebar.tsx`       | タグ一覧と検索結果の `title`                                                                      |

設計上の補足（計画時に未確定だった点）:

- フォーカス effect は `activeTab?.note?.id` も依存に持ち、**input が未マウントなら要求を消費しない**。
  こうすることで「新しいタブがまだ描画されていない」段階で要求が失効しない。
  React 19 の自動バッチで `setActiveTabId` と `setTitleFocusRequest` は同じ render に載るが、
  仮に分離しても古い render は古い連番（= ガード通過不可）で何も起きない。
- `displayNoteTitle` は `trim()` 済みの値を返す。保存経路（`note:create` / `handleTitleBlur`）が
  既に trim しているため表示側の防御加深で、空白のみは `Untitled` に落ちる。

## Verification result

| Check                            | 結果                                                                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm run format:check`          | green（321 files）                                                                                                                         |
| `pnpm run lint`                  | green（4 packages, 0 warnings / 0 errors）                                                                                                 |
| `pnpm run typecheck`             | green（4 packages）                                                                                                                        |
| `pnpm run test`（unit）          | green。desktop 72 tests / backend green。うち新規 5 + 3 = 8 ケース                                                                         |
| `vitest run --project storybook` | 87 passed / 3 failed。failed の 3 件は `Header.stories.tsx` の**既存の失敗**（clean tree でも同様に失敗することを `git stash` で確認済み） |

新規 story 4 件（すべて green）:

- `MarkdownEditor` `FocusesTitleOnCreate` — クリック後 `document.activeElement === タイトル input` を実ブラウザで確認
- `MarkdownEditor` `TitlesUntitledNoteAfterCreate` — 空タイトル → Enter で blur のみ → `onRename(noteId, 'Shopping list')`、入力を消して blur しても rename しない
- `TreeItem` `FileUntitled` — サイドバーツリーが `Untitled` を出す
- `NoteSidebar` `TagFilterUntitled` — タグ一覧が `Untitled` を出す

未検証（正直に記す）:

- **タブバー（`Header`）の `Untitled` 表示**: コードは 1 行で `TreeItem` と同じ関数を呼ぶが、
  既存 story 障害により自動テストできない。人手確認が必要。
- **`note:create` IPC ハンドラ自体の直接テスト**: `main/index.ts` にテストハーネスが無い。
  repository 層の round-trip で空タイトルが保持されることは担保した。

## Open questions

- なし。ラベル文言と Enter キーの挙動はユーザー確認済み。

## Progress checklist

- [x] Plan reviewed
- [x] Branch created
- [x] Implementation started
- [ ] Review artifact created
- [x] Verification artifact created（本ファイル `Verification result` 節）
- [x] Test artifact created（本ファイル `Verification result` 節）
- [ ] PR created
