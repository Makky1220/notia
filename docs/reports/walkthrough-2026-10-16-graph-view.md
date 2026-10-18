# Walkthrough: グラフビュー機能（[[ウィキリンク]] のノートグラフ可視化）

- Date: 2026-10-16
- Plan: `docs/plans/active/2026-10-15-graph-view.md`（PR 作成時に `docs/plans/archive/` へ移動）
- Author: OpenCode

> このPRは 3,002 changed lines（27 ファイル）。内訳は実コード `src/` が +2,196 / -31（15 ファイル、
> うちテスト 3 ファイル +797）、docs / plan / reports / evidence が +868 / -1。新規依存はゼロで、
> SQLite スキーマ・vault ファイル形式・既存 IPC の挙動は変えていません。

## What changed

ノート本文に書いた `[[ウィキリンク]]` を **ノート間グラフ**としてメイン領域に描画するビューを追加しました。
リンクは保存せず、`graph:get` IPC が **リクエストのたびに** `notes.content` から再計算します（派生データ）。
描画は canvas + 自前の力指向レイアウトで、依存は追加していません。

処理は「解析 → 構築 → レイアウト → 描画」の 4 層に分かれ、前 3 層は純関数です。

1. **解析** `extractWikilinks`（`src/main/graph/wikilink.ts`）— コードフェンス / インラインコードを除外し、
   `[[target]]` / `[[target|label]]` / `[[target#section]]` / `![[target]]` を抽出。
2. **構築** `buildGraph`（`src/main/graph/graph-data.ts`）— 決定的な解決規則でノード / エッジを生成。
3. **レイアウト** `graph-layout.ts` — seed 固定の決定的な力指向シミュレーション + 座標変換 / ヒットテスト。
4. **描画** `GraphView.tsx` — canvas にノード / エッジを描き、透明な DOM ボタンを重ねて操作と a11y を担保。

## Key files to read first

1. `src/main/graph/wikilink.ts` + `.test.ts` — 記法抽出とコード除外。ここがリンクの意味論の源。
2. `src/main/graph/graph-data.ts` + `.test.ts` — 解決規則（相対パス → タイトル、`rel_path` → `id` タイブレーク）
   と集約（未解決 / 自己リンク破棄、重複 1 本化、`degree` 算出）。
3. `src/renderer/src/lib/graph-layout.ts` + `.test.ts` — 決定的レイアウトと `screenToWorld` / `worldToScreen` /
   `hitTestNode`。canvas の検証可能な核。
4. `src/renderer/src/components/graph/GraphView/GraphView.tsx` — pan / zoom / drag / hover と描画。
5. `src/main/index.ts`（`graph:get`）/ `src/preload/index.ts` / `src/preload/index.d.ts` — IPC 境界。
6. `src/renderer/src/App.tsx` — `mainView` 切替、再取得配線、ノードクリックでノートへ戻る導線。
7. `src/renderer/src/components/layout/Header/Header.tsx` + `.stories.tsx` — 切替ボタン。

## Main control flow

```
[renderer] App
 ├─ Header の切替ボタン → mainView: 'note' | 'graph'
 ├─ mainView === 'graph' になったら refreshGraph()
 │    └─ window.api.getGraph()
 │         └─ [main] ipcMain.handle('graph:get')
 │              └─ SELECT id,title,folder_id,updated_at,rel_path,content
 │                   FROM notes WHERE deleted_at IS NULL      ← 読み取り専用
 │         └─ buildGraph(rows)  ← 純関数（解決・集約）
 ├─ <GraphView data={graphData} onOpenNote={...} seed={1} />
 │    ├─ data 変更時: createLayoutState（既存ノード位置を引き継いで再構築）
 │    ├─ RAF: stepLayout → isSettled まで → canvas 描画
 │    └─ DOM ボタン（ノード毎）: hover / drag / click
 └─ ノードクリック → setMainView('note') + openTabForNote(id)

再取得契機: (1) グラフ表示開始 (2) 外部 vault:changed (3) グラフ表示中のアプリ内保存後 400ms デバウンス
```

## Risky code paths

- **リンク解決の決定性**: 同名ノートや `[[note]]` / `[[folder/note]]` / `[[note.md]]` の揺れで意図と違う
  エッジが張られないよう、正規化（`.md` 除去 + 小文字化）と `rel_path` 昇順 → `id` 昇順のタイブレークを
  仕様化し、`graph-data.test.ts` で固定。ここが唯一の意味論的リスク。
- **コードフェンス除外の限界**: `wikilink.ts` は行頭のフェンス記号のみを見る。リスト項目内などに
  ネストしたフェンスは認識されず、その中の `[[…]]` がエッジになりうる（README に明記、既知の制限）。
  正攻法の解消には Markdown パーサ導入が必要で、依存追加ゼロの方針に反するため現状は許容。
- **canvas の検証可能性**: canvas ピクセルはテストしづらいため、ノード座標は純関数
  （`graph-layout.ts`）に切り出し、操作対象は透明な DOM ボタンにして `data-highlighted` / `data-dimmed`
  でホバー状態を DOM から検証。実描画そのものは storybook の見た目確認に依存。
- **テーマ追従**: 色は `--app-*` トークンを `getComputedStyle` で解決し、`data-theme` / `data-transparent` の
  MutationObserver で再解決。トークン未定義時は `FALLBACK_COLORS` で破綻しない。
- **再取得の穴（既知）**: ツリー操作（削除 / 新規 / リネーム）では再取得しない。`vault:changed` は外部編集の
  みで、アプリ内保存はエコー抑止されるため、保存はデバウンス再取得で補う。削除時は表示が古いまま残る
  （`docs/tech-debt/2026-10-15-graph-view-tree-staleness.md`）。

## What a human reviewer should pay special attention to

- **実機での操作**: ホイールズーム（カーソル中心）/ 背景パン / ノードドラッグ / ホバー減光は
  storybook では一部しか再現できません。`pnpm run dev` で、テーマ切替（default-dark → nord）を含めて
  目視で確認してほしい（`docs/reports/verify-2026-10-15-graph-view.md` の Coverage gaps 参照）。
- **`graph:get` の SQL**: `rel_path` は `listNotes()` が返さないため、既存の `daily:get-or-create` と同様に
  handler 内でインライン SQL を実行しています（`buildGraph` は純粋なまま）。この経路自体の自動テストは
  無く、PR の Known gaps に記載しています。
- **`deleted_at IS NULL` フィルタ**: ゴミ箱ノートがノードに出ないことはこの SQL 条件に依存します。

## Known limitations

- 大規模 vault（数百ノート超）では全ペア反発が O(n²) のため遅くなる。Barnes-Hut / WebGL は将来課題。
- ツリー操作（削除 / 作成 / リネーム）後にグラフが自動更新されない（上記 tech-debt 参照）。
- `graph:get` SQL→行マッピング経路の自動テストが無い（Known gaps）。
- グラフ読み込み失敗時は直前スナップショットを保持して `console.error` するのみで、ユーザー向けの通知は
  無い（Known gaps）。
- 非目標: エディタ / プレビューでの `[[…]]` リンク化・クリック遷移、`[[` 補完、ghost ノード、エッジ重み、
  タグ / フォルダのエッジ化、ローカルグラフ / フィルタ / 検索、レイアウト設定 UI、ミニマップ / エクスポート、
  グラフ切替のキーマップアクション。
