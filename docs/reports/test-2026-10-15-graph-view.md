# Test report: グラフビュー機能

- Date: 2026-10-15
- Plan: `docs/plans/active/2026-10-15-graph-view.md`
- Tester: OpenCode（`tester` サブエージェント未提供のためインラインで実施）
- Scope: `main..HEAD`（グラフビューの解析 / 構築 / レイアウト / UI と既存回帰）
- Evidence: `docs/evidence/test-2026-10-15-graph-view.log`

## Test execution

| Suite / Command                                      | Tests | Passed | Failed | Skipped | Duration |
| ---------------------------------------------------- | ----- | ------ | ------ | ------- | -------- |
| `./scripts/run-test.sh`（vitest `unit` 全件）        | 348   | 348    | 0      | 0       | 3.97s    |
| `pnpm exec vitest run --project storybook`           | 114   | 114    | 0      | 0       | 5.66s    |
| `pnpm run test`（新規エッジケース追加後）            | 356   | 356    | 0      | 0       | 3.98s    |
| `pnpm exec vitest run --project unit src/main/graph` | 54    | 54     | 0      | 0       | 84ms     |

新規テスト内訳:

- `src/main/graph/wikilink.test.ts`（解析の純関数。フェンス / インライン除外、4 記法、非 ASCII ターゲット）
- `src/main/graph/graph-data.test.ts`（解決規則・集約・degree・非 ASCII・長大本文）
- `src/renderer/src/lib/graph-layout.test.ts`（決定性・有限性・収束・alpha・座標往復・ヒットテスト）
- `src/renderer/src/components/graph/GraphView/GraphView.stories.tsx`（クリック / ホバー / 空状態 / ヒントの
  インタラクションテスト 4 件）
- `src/renderer/src/components/layout/Header/Header.stories.tsx`（切替ボタンの追加ストーリー 2 件）

## Coverage

- Statement: カバレッジ計測は未設定（`vitest` の coverage プロバイダは未導入）。数値は不明。
- Branch: 同上（不明）。
- Function: 純関数（`extractWikilinks` / `stripCodeSegments` / `buildGraph` / `graph-layout` 一式）は
  主要分岐を網羅。`GraphView.tsx` の描画・ポインタ処理は DOM/canvas のため単体カバレッジ対象外。
- Notes: カバレッジ数値が無いため「passing だが閾値保証なし」。導入は技術的負債として別タスク候補。

## Failure analysis

| Test     | Error | Root cause        | Proposed fix |
| -------- | ----- | ----------------- | ------------ |
| （なし） | —     | 失敗テストは 0 件 | —            |

## Regression checks

| Previously broken behavior                                             | Status | Evidence                                                                             |
| ---------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------ |
| 既存 unit 全件（`live-preview.test.ts` / `repositories.test.ts` 含む） | pass   | `pnpm run test` 356 pass（`graph:get` 追加後も緑）                                   |
| 既存ストーリーのインタラクションテスト                                 | pass   | `vitest --project storybook` 114 pass（Header の no-drag 数アサーションを 2 に更新） |
| 既存 IPC の非破壊                                                      | pass   | 既存ハンドラは未変更。型チェック・unit・storybook すべて緑                           |
| `pnpm run build` / `build-storybook`                                   | pass   | `/verify` 参照（electron-vite build 成功、Storybook build 成功）                     |

## Test gaps

- `GraphView.tsx` の重い UI 操作（ホイールズーム / 背景パン / ノードドラッグ / テーマ切替時の再描画）に
  DOM レベルの自動テストが無い。座標変換・ヒットテストは純関数テストでカバーするが、イベント配線そのものは
  未検証（手動確認推奨）。
- `src/main/index.ts` の `graph:get` SQL（`WHERE deleted_at IS NULL`）と IPC 配線の自動テストは無い。
  「ゴミ箱ノートはノードに出ない」AC は実装の目視 + 既存 `listNotes` 系テストに依存。
- App レベルの統合テストは無い（`scheduleGraphRefresh` のデバウンス再取得、`handleOpenNoteFromGraph`）。
- カバレッジ閾値が未設定。

## Verdict

- Pass: unit 356 / storybook 114、失敗 0。静的解析・ビルドは `/verify` で pass。
- Fail: なし。
- Blocked: なし。

**ゲート判定: pass**（テストは緑。PR 作成へ進める）。上記の test gap は非ブロッキングで、
実機での手動確認とカバレッジ導入をフォローアップとして残す。

## Cycle 2 re-test (2026-10-16)

| Suite / Command                            | Tests | Passed | Failed | Skipped | Duration |
| ------------------------------------------ | ----- | ------ | ------ | ------- | -------- |
| `./scripts/run-verify.sh`（unit 全件）     | 356   | 356    | 0      | 0       | 3.86s    |
| `pnpm exec vitest run --project storybook` | 114   | 114    | 0      | 0       | ~5s      |

- unit: 変更（`refreshGraph` のログ / `onPointerCancel` 追加）に対して退行なし。356 pass。
- storybook: GraphView 4 ストーリー（Default / No Edges / Empty / Hover Highlights Neighbors）と
  Header 追加 2 ストーリーを含め pass。

### Known flakiness (pre-existing, unrelated)

- `src/renderer/src/components/editor/Editor/Editor.stories.tsx > Emoji Completion` が
  断続的に失敗する（`expected { status: 'pending' } to deeply equal { status: 'active' }`）。
  約 3〜4 回に 1 回の頻度。この file は `main..HEAD` の diff に含まれず（editor は未変更）、
  グラフビューとは無関係の既存フレーク。tech debt として記録:
  `docs/tech-debt/2026-10-16-flaky-editor-emoji-completion-story.md`。
- 再実行で pass することを複数回確認済み（fail→pass を観測）。

### Verdict

- Pass: unit 356 / storybook 114（フレーク再実行で pass）。
- Fail: なし（ブロッキングなし）。
- Blocked: なし。
