# ローカルノートのファイル名検索

## Summary

`file` タブの操作バー（ノート追加ボタンの左横）に検索入力を追加する。入力に応じて `notesFolder` 配下の Markdown ファイル名を、大文字小文字を無視した部分一致で検索する。検索中はサイドバーのツリーをフラットな結果リスト（ファイル名 + 親フォルダ相対パス）に置き換え、結果を選ぶと既存の仕組みでノートをタブで開く。

## Background and problem

### Current state

- ノートはユーザーが選択した `notesFolder` 配下の Markdown ファイルとして保存される（`src/main/index.ts:11` の `readDirectoryTree`、`src/main/settings.ts` の `notesFolder`）。
- サイドバーは `file` / `git` / `calendar` の 3 タブ構成（`NoteSidebar.tsx`）。`file` タブは操作バー（New note / New folder / Today's daily note）とツリーを表示する。
- main と renderer の IPC 面（`src/preload/index.ts` / `index.d.ts`）には read/create/save/delete/rename 系はあるが検索は無い。
- ノート選択は `App.tsx:136` の `handleSelectNote` が担い、既に開いているノートはタブを再利用する。
- ノートに frontmatter / タグは無く、タイトルはファイル名（拡張子を除く）で表現される。

### Desired state

- file タブでファイル名を素早く検索でき、多数のノートから目的のノートを即座に開ける。
- 検索は常に最新のディスク状態を反映する（インデックスやキャッシュに依存しない）。
- 検索していないときは従来どおりツリーを表示する。

## Requirements

### Functional requirements

- [ ] main プロセスに `search-notes` IPC ハンドラを追加する。引数は `(folderPath, query)`、戻り値は検索結果の配列。
- [ ] 検索は `folderPath` 配下を再帰的に走査し、Markdown（`.md`）ファイルのみを対象とする。
- [ ] `EXCLUDED_DIRS`（`.git`, `node_modules`, `.vscode`, `.DS_Store`）配下は除外する。
- [ ] 一致判定は拡張子を除いたファイル名に対する、大文字小文字を無視した部分一致（`includes`）とする。
- [ ] 各結果は「表示名（拡張子なしファイル名）」「絶対パス」「vault ルートからの親フォルダ相対パス」を含む。
- [ ] 結果件数に上限を設け、巨大な vault でも IPC ペイロードが過大にならないようにする（既定 200 件）。
- [ ] `preload` に `searchNotes(folderPath, query)` を公開し、`#preload/index.d` に型を追加する。
- [ ] `NoteSidebar` の file タブ操作バーで、New note ボタンの左横に検索入力を配置する。
- [ ] 検索入力は入力に応じてライブ検索する（デバウンス ~200ms）。
- [ ] 検索中（クエリが空でない間）はツリーの代わりにフラットな結果リストを表示する。
- [ ] 結果が 0 件のときは空状態メッセージを表示する。
- [ ] 結果を選ぶと既存の `onSelectNote` を呼び、ノートをタブで開く（既に開いていればタブを再利用）。
- [ ] `Cmd/Ctrl+F` で検索入力にフォーカスする。
- [ ] `Esc` またはクリア操作で検索を解除し、ツリー表示に戻す。

### Non-functional requirements

- [ ] 検索走査は非同期で行い、UI スレッドをブロックしない。
- [ ] デバウンスにより入力 1 文字ごとの走査を抑制する。
- [ ] 検索 UI は既存のテーマ CSS 変数（`--app-*`）に追従し、ダーク/ライト両テーマで破綻しない。
- [ ] a11y 違反を新規に増やさない（入力にラベル/`aria-label`、結果リストはキーボード操作可能）。
- [ ] 既存のノート閲覧・編集・保存・git 連携の挙動を変更しない。

## Acceptance criteria

- [ ] Given 大文字小文字の異なるファイル名が存在する, when 部分一致するクエリを入力する, then 該当ファイルが結果に表示される
- [ ] Given `.md` 以外のファイルや除外ディレクトリが存在する, when 検索する, then 結果に含まれない
- [ ] Given 結果リストが表示されている, when 結果をクリックする, then 該当ノートがタブで開く（既に開いていればそのタブがアクティブになる）
- [ ] Given file タブが表示されている, when `Cmd/Ctrl+F` を押す, then 検索入力にフォーカスが当たる
- [ ] Given 検索中, when `Esc` またはクリアする, then ツリー表示に戻る
- [ ] Given 一致が 0 件, then 空状態メッセージが表示される
- [ ] Storybook のインタラクションテストが通過し、a11y 違反の新規増加がない
- [ ] `pnpm run lint` と `pnpm run build`（型チェック含む）が成功する

## User stories

1. As a note writer with many notes, I want to type part of a note name and see matches instantly, so that I can open the note without scrolling the tree.
2. As a note writer, I want case-insensitive matching, so that I don't need to remember capitalization.
3. As a note writer, I want to clear the search easily, so that I can return to browsing the folder tree.

## Constraints

### In scope

- main プロセスの検索 IPC と走査ロジック
- preload の API 公開と型追加
- `NoteSidebar` file タブの検索入力・結果リスト・キーボード操作
- 検索結果用のフィクスチャと Storybook インタラクションテスト

### Out of scope

- 本文（コンテンツ）全文検索
- ファジーマッチ、正規表現、複数キーワード AND/OR
- タグ / frontmatter 検索
- 検索履歴、最近使ったクエリ
- インデックス / キャッシュの永続化
- 複数 vault 横断検索、フォルダ未選択時の検索
- 結果リストでのソート順切替（既定は path 昇順などの安定順）

## Impact

| Target                                                                   | Impact                                        | Severity |
| ------------------------------------------------------------------------ | --------------------------------------------- | -------- |
| `src/main/index.ts`                                                      | `search-notes` ハンドラと走査ヘルパー追加     | medium   |
| `src/preload/index.ts` / `src/preload/index.d.ts`                        | `searchNotes` API と型追加                    | low      |
| `src/renderer/src/components/layout/NoteSidebar/NoteSidebar.tsx`         | 検索入力・結果リスト・`Cmd/Ctrl+F`/`Esc` 対応 | medium   |
| `src/renderer/src/components/layout/NoteSidebar/NoteSidebar.stories.tsx` | 検索インタラクションテスト追加                | low      |
| `src/renderer/src/components/__fixtures__/mock-data.ts`                  | 検索結果フィクスチャ追加                      | low      |

## Dependencies

- 新規ライブラリ依存は無し。main の走査は既存の `fs/promises` と `path` のみを使用する。
- 既存の `readDirectoryTree`（`src/main/index.ts:11`）を再利用して vault を走査する。

## Design decisions

- **検索対象**: ファイル名のみ。本文全文検索は将来の別タスク。理由: ユーザー要望が「ノートを名前で探す」に限定され、実装・性能・スニペット表示の複雑さを避けられるため。
- **一致方式**: 大文字小文字を無視した部分一致。理由: 予測しやすく、ハイライトやテストが単純。
- **実行場所**: main 側で毎クエリ vault を走査。理由: 常に最新で、デーモンやインデックスの陳腐化が無い。ローカル Markdown 規模なら十分。
- **UI 配置**: file タブ操作バーの New note ボタン左横。理由: ノート操作と文脈が一致し、既存タブ構造を増やさない。
- **結果表示**: 検索中はツリーをフラットな結果リストに置換。理由: 一致箇所が一目で分かり、0 件表示も自然。
- **選択時の挙動**: ノートを開くだけ（本文行ジャンプはしない）。理由: 検索対象がファイル名であり本文中の一致位置が存在しないため。
- **ライブ検索**: デバウンス付きの入力連動。理由: 小さな vault では十分軽量で、操作感が良い。

### Alternatives considered and trade-offs

| Option                         | Pros                   | Cons                        | Adopted |
| ------------------------------ | ---------------------- | --------------------------- | ------- |
| UI: コマンドパレット型モーダル | キーボード中心、高機能 | 既存 UI からの追加が大きい  | ❌      |
| UI: サイドバー検索タブ         | 既存タブ構造に乗る     | タブが増え操作が 1 段増える | ❌      |
| UI: 操作バーの入力欄           | 文脈一致、軽量         | 横幅が限られる              | ✅      |
| 対象: 本文全文 + ファイル名    | 価値が高い             | 走査/スニペット表示が重い   | ❌      |
| 方式: ファジー                 | 省略入力に強い         | ノイズ・複雑化              | ❌      |
| 実行: renderer インデックス    | 再検索が速い           | メモリ・陳腐化リスク        | ❌      |

## Security considerations

- 検索はローカルファイルシステムの読み取りのみで、外部通信は発生しない。
- クエリは main 側の文字列比較にのみ使用し、シェル実行やパス結合の入力にはしない。
- 走査結果は `folderPath` 配下に限定され、除外ディレクトリを辿らない。

## Open questions

- 結果リストのファイル名に一致部分のハイライトを付けるか（MVP では任意。付ける場合は純ロジックを分離してテストする）。
- 結果上限の具体値（既定 200 を提案）。

## References

- 既存仕様: `docs/specs/2026-08-23-gemoji-shortcode-completion.md`
- 関連コード: `src/main/index.ts`, `src/preload/index.ts`, `src/renderer/src/components/layout/NoteSidebar/NoteSidebar.tsx`, `src/renderer/src/App.tsx`
