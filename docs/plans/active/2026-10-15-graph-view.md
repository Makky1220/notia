# グラフビュー（`[[ウィキリンク]]` によるノートグラフ）

- Status: Draft
- Owner: opencode
- Date: 2026-10-15
- Related request: 「今ノートアプリを作っています。グラフビュー機能を作りたいです。」
- Related issue: N/A
- Type: feat
- Branch: feat/graph-view

## Objective

ノート間のつながりを俯瞰できる**グラフビュー**を追加する。ノート本文の
`[[ウィキリンク]]` を解析してノート間リンクを抽出し、ノート=ノード /
リンク=エッジの力指向（force-directed）グラフをメイン領域の新ビューとして描画する。
ノードをクリックするとそのノートのタブを開く。

解析（main）とレイアウト（renderer）は純関数モジュールに切り出して単体テスト可能にし、
**新規依存は追加しない**（canvas + 自前シミュレーション）。

## Scope

### A. ウィキリンク解析（main・純関数）

`src/main/graph/wikilink.ts`（新規）:

- `stripCodeSegments(markdown)`: フェンス付きコードブロック（``` / ~~~）と
  インラインコード（`` `…` ``）を空白に置換した本文を返す（**行位置は保つ**）。
  リンク候補からのみ除外する。
- `extractWikilinks(markdown)`: コードを除いた本文から `[[target]]` /
  `[[target|label]]` / `[[target#section]]` / `![[target]]` を抽出し、
  `{ target, section?, label?, embed }` の配列を返す（`target` は trim）。
- 対象は本文のみ。frontmatter は対象外。

### B. グラフデータ構築（main・純関数 + IPC）

`src/main/graph/graph-data.ts`（新規）: `buildGraph(notes)` → `{ nodes, edges }`

- node: `{ id, title, folderId, updatedAt, degree }`
- edge: `{ source, target }` の一意ペア。多重リンクは 1 本に集約（重みは持たない）。
- リンク解決規則（決定的）:
  1. `.md` を除いた相対パスの大小文字無視一致
  2. タイトル（ファイル名 stem）の大小文字無視一致
  3. 複数一致したら `rel_path` 昇順の先頭
- 未解決リンクは無視（ghost ノードは作らない）。自己リンクは無視。

配線:

- `src/main/db/repositories.ts` は変更しない（`listNotes(db)` が本文込みの生存ノートを返す）。
  ただし `Note` 型は `rel_path` を返さないため、解決規則 1（相対パス一致）に必要な
  `rel_path` は `graph:get` ハンドラ内の読み取り専用クエリで取得する
  （`diary:get-or-create` と同様、`index.ts` は既に直接 SQL を実行している前例がある）。
  `buildGraph` 自体は `{ id, title, folderId, updatedAt, relPath, content }` の配列を
  受け取る純関数に保つ。
- `src/main/index.ts` に読み取り専用の `ipcMain.handle('graph:get', …)` を追加。
- `src/preload/index.ts` / `src/preload/index.d.ts` に `getGraph()` と
  `GraphNode` / `GraphEdge` / `GraphData` 型を追加。

### C. レイアウト（renderer・純関数）

`src/renderer/src/lib/graph-layout.ts`（新規）:

- `createLayoutState(nodes, edges, { width, height, seed })`: seed 付き PRNG
  （mulberry32 相当）で決定的に初期配置する。
- `stepLayout(state)`: 全ペア反発（O(n²)）+ エッジのバネ + 中心引力 + 速度減衰
  （alpha 減衰）。`alpha` が閾値未満になったら停止扱いにする。
- `worldToScreen` / `screenToWorld` / `hitTestNode(state, viewport, point)`:
  座標変換とヒットテストも純関数にして単体テスト対象にする。

### D. 描画（renderer・canvas）

`src/renderer/src/components/graph/GraphView/GraphView.tsx`（新規）+
`index.ts` + `GraphView.stories.tsx`:

- `<canvas>`（devicePixelRatio 対応、ResizeObserver で追従）。
- 毎フレーム `stepLayout` を進めて描画。alpha が閾値未満で RAF を止める
  （アイドル時に回し続けない）。ノードドラッグ / パン / ズームで再加热する。
- 操作: ホイールズーム（カーソル中心）/ 背景ドラッグでパン / ノードドラッグで
  位置移動 / ホバーで隣接ハイライト（非隣接は減光）/ クリックで `onOpenNote(id)`。
- 色は `--app-*` トークンを `getComputedStyle` で解決して使う。テーマ変更
  （`data-theme` の MutationObserver）で再解決して再描画する。
- 空状態（ノード 0 件）とエッジ 0 件のヒント
  （「本文に `[[ノート名]]` を書くとつながります」）を表示する。
- 対応規模の目安（数百ノート程度まで滑らか。O(n²)）を README に明記する。

### E. 統合

- `App.tsx`: `mainView: 'note' | 'graph'` 状態を追加。`'graph'` のとき main 領域の
  `MarkdownEditor` を `GraphView` に差し替える。ノードクリックで
  `openTabForNote(id)` + `mainView = 'note'`。
- グラフデータの再取得: 表示開始時 / `vault:changed` 受信時 / グラフ表示中の
  ノート保存後（デバウンス）。※ `vault:changed` は外部編集のみなので、
  アプリ内保存は別途トリガする。
- `Header.tsx` に切替ボタン（lucide `Network`、`aria-pressed`、`title="Graph view"`）を追加。

## Non-goals

- preview / ライブプレビューでの `[[…]]` のリンク化・クリック遷移（今回はデータ層とグラフのみ）。
- エディタの `[[` 補完 / ノート名候補の挿入 / 自動リンク。
- 未解決リンクの ghost ノード表示、エッジの重み（多重リンク本数）の可視化。
- タグ・フォルダをエッジにすること（ノードの色分け・クラスタ表示も含めて対象外）。
- ローカルグラフ（アクティブノート近傍のみ）とフィルタ・検索による絞り込み。
- 反発係数などのレイアウト設定 UI、画像エクスポート、ミニマップ。
- キーマップへのグラフ切替アクション追加（`keymap-catalog` の契約変更を伴うため別タスク）。
- 新規 npm 依存（レイアウト / 描画ライブラリ）の追加。

## Assumptions

- `repo.listNotes(db)` は本文込みの生存ノート全件を返す（ゴミ箱は `deleted_at IS NULL` で除外済み）。
- リンクの真実は vault の `.md` 本文で、リンクは**派生データとして保存しない**
  （毎回 `notes.content` から再計算）。スキーマ変更・マイグレーションは行わない。
- ノートのタイトルはファイル名 stem（`titleFromFileName`）。同名ノートは別フォルダに
  存在し得るため、解決は決定的なタイブレークを持つ。
- 対象規模は数百ノート。それ以上では O(n²) 反発が重くなる（スコープ外として README に明記）。
- canvas の配色はすべて `--app-*` トークンから解決でき、テーマ追加時にコード変更は不要。
- 作業は現在の Orca ワークスペース
  `/Users/masaki/orca/workspaces/note-app-desktop/feat-graph-view` をタスク worktree として使う
  （ユーザー選択）。ブランチは `feat/graph-view` に改名済み、ralph のタスク状態は
  `plan-graph-view` として登録済み。

## Affected areas

| File                                                                    | 変更内容                                   |
| ----------------------------------------------------------------------- | ------------------------------------------ |
| `src/main/graph/wikilink.ts` (新規)                                     | コード除外 + `[[…]]` 抽出の純関数          |
| `src/main/graph/wikilink.test.ts` (新規)                                | 上記の単体テスト                           |
| `src/main/graph/graph-data.ts` (新規)                                   | `buildGraph(notes)`（解決・集約）          |
| `src/main/graph/graph-data.test.ts` (新規)                              | 上記の単体テスト                           |
| `src/main/index.ts`                                                     | `graph:get` IPC ハンドラ                   |
| `src/preload/index.ts` / `src/preload/index.d.ts`                       | `getGraph()` と `GraphData` 系型           |
| `src/renderer/src/lib/graph-layout.ts` (新規)                           | 決定的な力指向レイアウト + 座標変換        |
| `src/renderer/src/lib/graph-layout.test.ts` (新規)                      | 上記の単体テスト                           |
| `src/renderer/src/components/graph/GraphView/GraphView.tsx` (新規)      | canvas 描画・操作・空状態                  |
| `src/renderer/src/components/graph/GraphView/index.ts` (新規)           | エクスポート                               |
| `src/renderer/src/components/graph/GraphView/GraphView.stories.tsx` (新規) | 表示・クリック・ホバーのストーリー      |
| `src/renderer/src/components/layout/Header/Header.tsx` (+ stories)      | グラフ切替ボタン                           |
| `src/renderer/src/App.tsx`                                              | `mainView` 状態・データ取得・切替配線      |
| `README.md`                                                             | Graph view 節、Editor 節の非目標追記       |
| `docs/architecture/data-model.md`                                       | リンクは派生（非保存）である旨を追記       |

## Design decisions

- **辺の定義**: `[[ウィキリンク]]` を導入して辺にする（ユーザー選択）。タグ共起は
  密なクリークになりやすく、フォルダ階層は意味的なつながりを表さないため。
  解析・解決は main の純関数に閉じ込める。
- **描画方式**: 依存を足さず自前実装（canvas + 力指向、ユーザー選択）。
  README / 既存計画の「新規依存を増やさない」方針に一致し、レイアウトを純関数化して
  決定的にテストできる。統合ライブラリの利便性より、テーマ統合とテスト容易性を優先。
- **表示場所**: メイン領域の新ビュー（ヘッダーの切替ボタン、ユーザー選択）。
  サイドバー（200–420px）では全体俯瞰が窮屈なため。
- **データの所在**: グラフ生成は main（`graph:get`）で行い、renderer には node/edge だけを渡す。
  全ノート本文を renderer へ転送しないため。
- **リンクの永続化**: 保存せず毎回本文から再計算する。スキーマ変更とマイグレーションを避け、
  vault の `.md` を唯一の真実に保つため。
- **preview / editor の反映**: 今回はデータ層とグラフのみ。preview のリンク化は
  リッチテキスト側の遷移設計を伴い独立に検証すべきなので非目標に置く。
- **作業 worktree**: 現在の Orca ワークスペースを採用し、ブランチを `feat/graph-view` に
  改名（ユーザー選択）。ralph の `ensure` は既存 worktree を採用できないため、
  タスク状態（`$(git rev-parse --git-common-dir)/ralph/worktrees/plan-graph-view.json`）を
  `ensure` と同一スキーマで登録した。Orca 側のブランチ記録は旧名のままになる（表示のみの影響）。
- Critical forks: 上記 4 点（辺の定義 / 描画方式 / 表示場所 / worktree・ブランチ）で解消済み。追加なし。

## Acceptance criteria

- [ ] ヘッダーの切替でグラフビューがメイン領域に表示され、ノート編集へ戻れる。
- [ ] 本文に `[[ノート名]]` を持つノート間にエッジが 1 本描画される
      （`[[A]]` / `[[A|別名]]` / `[[A#見出し]]` / `![[A]]` は同じ扱い）。
- [ ] コードフェンス内・インラインコード内の `[[…]]` はエッジにならない。
- [ ] 未解決リンク（該当ノートなし）と自己リンクはエッジにならない。
- [ ] 同じペアへの複数リンクは 1 本のエッジに集約される。
- [ ] ノードをクリックすると対応するノートのタブが開き、ビューがノート表示に戻る。
- [ ] ホバーでノードと隣接エッジがハイライトされ、非隣接が減光される。
- [ ] ホイールでズーム、背景ドラッグでパン、ノードドラッグで位置移動ができる。
- [ ] グラフ表示中にノートを編集・保存すると（デバウンス後）エッジが反映される。
- [ ] エッジが 0 件のとき書き方ヒントが表示される。
- [ ] ゴミ箱のノートはノードとして表示されない。
- [ ] テーマ切替（例: default-dark → nord）でグラフの配色が追従する。
- [ ] `pnpm run lint` / `typecheck` / `format:check` / `test` が通る。
- [ ] `pnpm run build-storybook` が通り、新規ストーリーのインタラクションテストが通る。
- [ ] `pnpm run build` が通る。

## Implementation outline

1. `src/main/graph/wikilink.ts` + 単体テスト（コード除外・各記法・未解決・大小文字）。
2. `src/main/graph/graph-data.ts` + 単体テスト（解決規則・集約・自己リンク）。
3. `graph:get` IPC + preload ブリッジ + 型（typecheck で surface を固定）。
4. `src/renderer/src/lib/graph-layout.ts` + 単体テスト（決定性・収束・有限性・空/単一/非連結）。
5. `GraphView.tsx`（canvas 描画・操作・空状態）+ ストーリー
   （静的データの表示 + クリック/ホバーのインタラクション）。
6. `App.tsx` の `mainView` 統合とデータ再取得、`Header.tsx` の切替ボタン。
7. README と `docs/architecture/data-model.md` の更新。
8. self-review → verify → test。

## Verify plan

- Static analysis checks: `./scripts/run-verify.sh`（lint + typecheck）、`pnpm run format:check`。
- Spec compliance criteria to confirm: 上記 acceptance criteria を
  `pnpm run dev` の実機 + Storybook で確認する。`[[…]]` を含むノートを 3〜4 件作り、
  エッジ本数・コードフェンス除外・未解決リンク除外・同名ノートの解決先を確認する。
  テーマ切替で配色が追従することを確認する。
- Documentation drift to check: `README.md`（Graph view 節 / Editor 節 / 依存方針）、
  `docs/architecture/data-model.md`（リンクは派生・非保存）、
  `docs/specs/` にリンク記法の記述がないこと（あれば整合を取る）。
- Evidence to capture: verify ログ、グラフビューのスクリーンショット
  （エッジあり / ヒント表示 / テーマ変更後）、Storybook ビルド結果。

## Test plan

- Unit tests:
  - `wikilink.test.ts`: `[[A]]` / `[[A|label]]` / `[[A#section]]` / `![[A]]` /
    複数リンク / ``` と ~~~ のフェンス内除外 / インラインコード内除外 / 大文字小文字 /
    空 `[[]]` / 壊れた `[[a[b]]` / リスト・引用・見出し行内のリンク。
  - `graph-data.test.ts`: node/edge 生成、タイトル一致（大小文字無視）、
    相対パス一致の優先、複数一致時の決定的タイブレーク、未解決リンク無視、
    自己リンク無視、重複リンク集約、リンク 0 件、ノート 0 件、`degree` の算出。
  - `graph-layout.test.ts`: 同一 seed で同一結果（決定性）、座標が有限（NaN/Inf なし）、
    エッジ長の平均が初期より縮む（収束）、`alpha` が単調減少して閾値で停止、
    空 / 単一 / 非連結グラフで例外なし、`screenToWorld`/`worldToScreen` の往復、
    `hitTestNode` が最近傍ノードを返す。
- Integration tests: Storybook のインタラクションテスト（`storybook` プロジェクト、
  `pnpm run test` 対象外）で、ノードクリックが `onOpenNote` を正しい id で呼ぶこと、
  ホバーでハイライト状態が変わることを検証する（canvas の中身は DOM で検証できないため、
  ヒットテストは純関数の単体テストでカバーする）。
- Regression tests: 既存の `pnpm run test`（unit 全件）、`live-preview.test.ts`、
  `repositories.test.ts` が引き続き通ること。`graph:get` 追加で既存 IPC が壊れないこと。
- Edge cases: 同名ノート（別フォルダ）が複数 / `[[タイトル.md]]` / `[[フォルダ/ノート]]` /
  日本語・絵文字タイトル / 非常に長い本文 / リンク 0 件の vault / ノート 0 件 / 空本文 /
  ゴミ箱ノートからのリンク。
- Evidence to capture: `pnpm run test` のログ、Storybook 実行ログ。

## Risks and mitigations

- **リスク**: 既存 vault に `[[…]]` が無いため、初回は孤立ノードの集まりに見える。
  → エッジ 0 件時に書き方ヒントを出し、README に記法を明記する。
- **リスク**: O(n²) 反発でノートが多い vault が重くなる。→ `alpha` 閾値で計算を停止し、
  アイドル時に RAF を止める。目安上限（数百ノート）を README に明記し、
  近似アルゴリズムは将来課題にする。
- **リスク**: 同名ノートの解決が曖昧で意図と違う先にエッジが張られる。
  → 相対パス一致優先 + `rel_path` 昇順タイブレークを仕様化してテストし、README にも書く。
- **リスク**: canvas の配色がテーマ切替に追従しない。→ `--app-*` の解決を
  `data-theme` の MutationObserver で再実行し、ストーリーで確認する。
- **リスク**: preview で `[[…]]` がリンク化されないという期待差。→ 非目標として
  README に明記し、ノードクリックを主導線にする。
- **リスク**: グラフのデータが編集後も古い（`vault:changed` は外部編集のみで、
  アプリ内保存では発火しない）。→ 保存成功後にデバウンスして再取得し、実機で確認する。
- **リスク**: canvas の描画がテスト不能。→ 座標変換とヒットテストを純関数に切り出し、
  操作ロジックを単体テストでカバーする。

## Rollout or rollback notes

- 変更は main の読み取り専用 IPC + renderer の追加ビュー。スキーマ・vault ファイル形式・
  既存 IPC の挙動は変えない。
- スライス単位でコミットし、問題時は当該コミットを revert 可能。
  `graph:get` は UI から呼ばれなくても無害。
- グラフはノートを書き換えないため、リンク抽出の不具合が vault を壊すことはない。

## Open questions

- 未解決リンクを ghost ノードとして見せるか（Obsidian 相当）は今回スコープ外。
  リンク作成導線（`[[` 補完）と合わせて別タスクで検討する。
- 大規模 vault 向けの Barnes-Hut 近似 / WebGL 描画は必要になった時点で検討する。
- グラフ表示中にノートを削除・新規作成・リネームしても、その操作では再取得しない
  （再取得契機は「表示開始 / `vault:changed` / 保存後のデバウンス」のみ）。AC 外だが、
  ツリー操作後にグラフが古いままになる。必要ならツリー更新系のハンドラからも
  再取得するよう拡張する。

## Progress checklist

- [x] Plan reviewed
- [x] Branch created (`feat/graph-view`)
- [x] Implementation started
- [ ] Review artifact created
- [ ] Verification artifact created
- [ ] Test artifact created
- [ ] PR created
