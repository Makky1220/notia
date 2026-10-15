# Verify report: グラフビュー機能

- Date: 2026-10-15
- Plan: `docs/plans/active/2026-10-15-graph-view.md`
- Verifier: OpenCode（`verifier` サブエージェント未提供のためインラインで実施）
- Scope: `main..HEAD`（実装 7 スライス + 計画/レポート/ドキュメント）
- Evidence: `docs/evidence/verify-2026-10-15-graph-view.log`

## Spec compliance

| Acceptance criterion                                                            | Status             | Evidence                                                                                                                                                                            |
| ------------------------------------------------------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ヘッダーの切替でグラフビューが表示され、ノート編集へ戻れる                      | met                | `App.tsx` `mainView` state + `Header` ボタン（`Header.stories.tsx` `GraphToggle` が `aria-pressed` とコールバックを検証、storybook 112 pass）                                       |
| `[[A]]` / `[[A\|別名]]` / `[[A#見出し]]` / `![[A]]` でエッジが 1 本             | met                | `wikilink.test.ts`（4 記法を抽出）、`graph-data.test.ts`（A→B で edge 1 本・degree 1/1）                                                                                            |
| コードフェンス内・インラインコード内の `[[…]]` はエッジにならない               | met                | `wikilink.test.ts`（``` / ~~~ / インラインの除外テスト）、`graph-data.test.ts`（フェンス内リンク無視）                                                                              |
| 未解決リンクと自己リンクはエッジにならない                                      | met                | `graph-data.test.ts`（未解決 → edge なし・node なし / 自己リンク除外）                                                                                                              |
| 同じペアへの複数リンクは 1 本に集約                                             | met                | `graph-data.test.ts`（`[[B]]` + `[[B#section]]` + `![[B]]` → 1 本）                                                                                                                 |
| ノードクリックでタブが開きノート表示へ戻る                                      | met                | `GraphView.stories.tsx` `Default`（クリックで `onOpenNote('n1')`）＋ `App.handleOpenNoteFromGraph`（`setMainView('note')`）                                                         |
| ホバーで隣接ハイライト・非隣接減光                                              | met                | `GraphView.stories.tsx` `HoverHighlightsNeighbors`（`data-highlighted` / `data-dimmed`）                                                                                            |
| ホイールズーム / 背景パン / ノードドラッグ                                      | partially verified | 実装は `GraphView.tsx`（wheel/pan/drag）。座標変換・ヒットテストは `graph-layout.test.ts` でカバーするが、DOM 操作としての自動テストは無し（手動確認推奨）                          |
| グラフ表示中に保存するとデバウンスで反映                                        | partially verified | `App.tsx` `scheduleGraphRefresh`（`mainView === 'graph'` 判定 + 400ms）を `handleSaveNote` から呼ぶ。App レベルの自動テストは無し                                                   |
| エッジ 0 件で書き方ヒント表示                                                   | met                | `GraphView.stories.tsx` `NoEdges`（`本文に [[ノート名]] を書くとつながります`）                                                                                                     |
| ゴミ箱のノートはノードに出ない                                                  | partially verified | `src/main/index.ts` の `graph:get` が `WHERE deleted_at IS NULL`。SQL 自体の自動テストは無し（`listNotes` 系の既存テストが同条件を担保）                                            |
| テーマ切替で配色が追従                                                          | partially verified | `GraphView.tsx` が `--app-*` を `getComputedStyle` で解決し `MutationObserver(['data-theme','data-transparent'])` で再解決。自動テストは無し                                        |
| `pnpm run lint` / `typecheck` / `format:check` / `test` が通る                  | partial            | lint（warnings のみ・exit 0）✅ / typecheck ✅ / test 348 pass ✅ / **format:check は 13 件の既存 markdown ドリフトで失敗**（詳細下記）。今回の diff のファイルはすべて oxfmt clean |
| `pnpm run build-storybook` が通り、新規ストーリーのインタラクションテストが通る | met                | `build-storybook` 成功、`vitest --project storybook` で 112 pass（GraphView 4 + Header 追加分を含む）                                                                               |
| `pnpm run build` が通る                                                         | met                | `electron-vite build` → ✓ built in 422ms                                                                                                                                            |

## Static analysis

| Command                                    | Result           | Notes                                                                                                                                                      |
| ------------------------------------------ | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `./scripts/run-static-verify.sh`           | pass             | oxlint + tsc。既存の react/`set-state-in-effect` 等は warning のみ                                                                                         |
| `pnpm run lint`                            | pass             | warning のみ（exit 0）。新規 warning は `App.tsx` / `Header.tsx` の `set-state-in-effect`（既存パターンと同種、error ではない）                            |
| `pnpm run typecheck`                       | pass             | node / web 両方                                                                                                                                            |
| `pnpm run test`（unit）                    | pass             | 26 files / 348 tests                                                                                                                                       |
| `pnpm run build`                           | pass             | ✓ built                                                                                                                                                    |
| `pnpm run build-storybook`                 | pass             | Storybook build completed successfully                                                                                                                     |
| `pnpm exec vitest run --project storybook` | pass             | 20 files / 112 tests                                                                                                                                       |
| `pnpm run format:check`                    | **fail（既存）** | 失敗 13 ファイルはすべて markdown ドキュメントで、いずれも `main..HEAD` の diff 外＝既存ドリフト。CI でも未実行（`.github/workflows/` に format 参照なし） |

## Documentation drift

| Doc / contract                                    | In sync? | Notes                                                                                |
| ------------------------------------------------- | -------- | ------------------------------------------------------------------------------------ |
| `README.md`                                       | yes      | `## Graph view` 節 + Editor 節の非目標 + Architecture 一覧を追加                     |
| `docs/architecture/data-model.md`                 | yes      | `## ノート間リンク（グラフのエッジ）` を追加（派生・非保存・スキーマ変更なしを明記） |
| `src/preload/index.d.ts`                          | yes      | `getGraph()` と `GraphData`/`GraphNode`/`GraphEdge` を公開                           |
| 計画 `docs/plans/active/2026-10-15-graph-view.md` | yes      | 進捗チェックリスト更新・Open questions にツリー操作時の再取得を追記                  |

## Observational checks

- `git log --oneline main..HEAD` は 1 スライス 1 コミット（8 + レポート系）で履歴が追える。
- 依存追加ゼロ（`package.json` 未変更）。スキーマ変更・マイグレーション無し。
- 実機（`pnpm run dev`）での目視確認は未実施（CI 非依存のドラッグ/テーマ追従は部分的検証のまま）。

## Coverage gaps

- DOM レベルの操作テストが無い: ホイールズーム / 背景パン / ノードドラッグ / テーマ切替時の再描画 /
  保存後デバウンス再取得。いずれも実装は存在し、ロジックの一部は純関数テストでカバーされるが、
  コンポーネント統合としては「likely but unverified」。
- `graph:get` の SQL（`deleted_at IS NULL`）と IPC 配線自体の自動テストは無し。
- `format:check` は既存の markdown ドリフトで赤のまま（本機能由来ではない）。恒久対応は
  リポジトリ全体のドキュメント整形を別途行う必要がある。

## Verdict

- Verified: 上記 AC のうち met とマークしたもの（11 件）。静的解析・ビルド・storybook はすべて pass。
- Partially verified: 重い UI 操作（ズーム/パン/ドラッグ）、テーマ追従、保存デバウンス、`deleted_at` フィルタ。
  実装は確認できたが自動テストが無い。
- Not verified: 実機での目視・手動操作。`format:check` の全緑（既存ドリフトのため）。

静的検証は **pass**。AC の未達は「format:check 全緑」のみで、これは本変更のスコープ外である
既存の markdown ドリフトに起因する。ブロッキングな仕様未達は無し。

## Cycle 2 re-verification (2026-10-16)

Follow-up fixes for cross-review findings #3/#4/#5 were applied and re-verified.

| Command                                      | Result       | Notes                                                                  |
| -------------------------------------------- | ------------ | ---------------------------------------------------------------------- |
| `./scripts/run-verify.sh`                    | pass         | lint + typecheck + test（356 pass）                                    |
| `./scripts/run-static-verify.sh`             | pass         | oxlint + tsc                                                           |
| `pnpm run build`                             | pass         | electron-vite build ✓ built in 430ms                                   |
| `pnpm run build-storybook`                   | pass         | Storybook build completed successfully                                 |
| `pnpm exec oxfmt --check`（変更 3 ファイル） | pass         | `README.md` / `App.tsx` / `GraphView.tsx` は clean                     |
| `pnpm run format:check`（全体）              | fail（既存） | 依然 13 件の既存 markdown ドリフトのみ。今回の変更ファイルは含まれない |

Spec compliance は cycle 1 と変わらず。追加で解消した cross-review 指摘:

- #4: `refreshGraph` の失敗を `console.error` で記録（可観測性）。
- #5: ノードボタンに `onPointerCancel` を追加（ドラッグ状態の取り残し防止）。
- #3: ネストしたコードフェンスの制限を README に明記。

Verdict: **pass**（cycle 1 から退行なし）。
