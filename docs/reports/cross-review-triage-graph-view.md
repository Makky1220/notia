# Cross-review triage report: グラフビュー機能（[[ウィキリンク]] のノートグラフ可視化）

- Date: 2026-10-16
- Plan: `docs/plans/active/2026-10-15-graph-view.md`
- Base branch: main
- Driver: opencode
- Reviewer: opencode (separate `opencode run` subprocess, model `opencode/nemotron-3.5-lightning-free`)
- Triager: OpenCode (main context)
- Self-review cross-ref: yes
- Cycle: 2/2 (cap reached)
- Total reviewer findings: 4
- After triage: ACTION_REQUIRED=0, WORTH_CONSIDERING=1, DISMISSED=3

## Triage context

- Active plan: `docs/plans/active/2026-10-15-graph-view.md`（読み取り専用 IPC + renderer の追加ビュー、
  依存追加ゼロ、スキーマ変更なし）
- Self-review report: `docs/reports/self-review-2026-10-15-graph-view.md`（cycle 2 再レビュー含む）
- Verify report: `docs/reports/verify-2026-10-15-graph-view.md`（cycle 2 再検証 = pass）
- Test report: `docs/reports/test-2026-10-15-graph-view.md`（356 unit / 114 storybook、既存フレークを記録）
- Implementation context summary: cycle 1 の triage で ACTION_REQUIRED 0 件、WORTH_CONSIDERING 4 件。
  ユーザー判断で #3（README にフェンス制限を明記）/ #4（`refreshGraph` に `console.error`）/
  #5（ノードボタンに `onPointerCancel`）を修正済み。#8（`graph:get` SQL 経路のテスト）は
  スコープ外として先送り。本レポートは cycle 2（修正後）の再レビュー結果。

## ACTION_REQUIRED

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |
| —   | （なし）         | —                | —                |

## WORTH_CONSIDERING

| #   | Reviewer finding                                                                                                                                     | Triage rationale                                                                                                                                                                                                            | Affected file(s)            |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------- |
| 2   | MEDIUM: `graph:get` の SQL→行マッピング経路に直接のテストが無く、`buildGraph` のテストは `GraphSourceNote` を手組みするため実 SQL をバイパスしている | 正当なテストギャップ。cycle 1 でも #8 として記録済みで、インライン SQL を直接測るには抽出（リファクタ）が必要なためユーザー判断でスコープ外に。verify / test レポートの gap 節にも記載済み。PR 本文の Known gaps に引き継ぐ | `src/main/index.ts:208-235` |

## DISMISSED

| #   | Reviewer finding                                                                                                          | Dismissal reason                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Category           |
| --- | ------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| 1   | HIGH: `graph:get` に try/catch が無く、SQLite 失敗時にエラーが未処理になる。`{nodes:[],edges:[]}` を返す try/catch を推奨 | cycle 1 の #1 と同じ指摘。レビュー自身が「`ipcMain.handle` の例外は renderer の Promise を reject し、`refreshGraph` の catch が直前スナップショットを保持する」と認めている。cycle 2 で `refreshGraph` に `console.error` を追加したため診断ログも出る。さらに推奨の「空グラフを返す」は劣化: DB の一時エラーで「ノートがありません」を表示してしまい、直前スナップショット保持より悪い。repo の `ipcMain.handle` 31 箇所中 `try` は 1 箇所のみで、ここだけ守ると不整合。非致命的（グラフは読み取り専用ビュー） | context-aware-safe |
| 3   | LOW: `FENCE_OPEN` が `trimStart()` で行頭のみ見るため、インデント / ネストしたフェンスを検出できない                      | 実在する狭い制限だが、cycle 2 で README に明記済み（レビュー自身も "Limitation already documented in README.md" と確認）。正攻法の修正は Markdown パーサ導入＝依存追加ゼロの方針に反する                                                                                                                                                                                                                                                                                                                         | already-addressed  |
| 4   | LOW: `stripMarkdownExtension("md")` が `""` を返す                                                                        | レビュー自身が "Confirmed False Positive" と明記。`"md".endsWith(".md")` は false で `"md"` をそのまま返す（cycle 1 で実装を確認済み）                                                                                                                                                                                                                                                                                                                                                                           | false-positive     |

## Cycle 1 history（参考・既に解消）

cycle 1 の triage は ACTION_REQUIRED 0 件 / WORTH_CONSIDERING 4 件 / DISMISSED 4 件だった。
詳細は git 履歴（commit `95b7f5b`）の旧レポートを参照。ユーザー判断で次の 3 件を修正した。

- #3 → `README.md` にネストしたフェンスの制限を明記（本 cycle では already-addressed）。
- #4 → `App.tsx` の `refreshGraph` 失敗時に `console.error`（本 cycle の #1 への緩和にも寄与）。
- #5 → `GraphView.tsx` のノードボタンに `onPointerCancel` を追加。

#8（本 cycle の #2）は スコープ外として先送り。cycle 1 の #1 / #2 / #6 / #7 は
それぞれ false-positive / out-of-scope として棄却（本 cycle の #4 はその #2 の再確認）。

## Next decision (Step 8)

CAP_REACHED（cycle 2 >= cap 2）。ACTION_REQUIRED は 0 件で、WORTH_CONSIDERING は #2 の 1 件のみ。
#2 はユーザーが cycle 1 で明示的に先送りし「ship」を選択済みの項目であるため、
PR 本文の Known gaps に記録して /pr へ進む。
