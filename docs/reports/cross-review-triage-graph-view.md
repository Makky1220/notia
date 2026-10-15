# Cross-review triage report: グラフビュー機能（[[ウィキリンク]] のノートグラフ可視化）

- Date: 2026-10-16
- Plan: `docs/plans/active/2026-10-15-graph-view.md`
- Base branch: main
- Driver: opencode
- Reviewer: opencode (separate `opencode run` subprocess, model `opencode/nemotron-3.5-lightning-free`)
- Triager: OpenCode (main context)
- Self-review cross-ref: yes
- Cycle: 2/2 (cap reached)
- Total reviewer findings: 6
- After triage: ACTION_REQUIRED=0, WORTH_CONSIDERING=2, DISMISSED=4

## Triage context

- Active plan: `docs/plans/active/2026-10-15-graph-view.md`（読み取り専用 IPC + renderer の追加ビュー、
  依存追加ゼロ、スキーマ変更なし）
- Self-review report: `docs/reports/self-review-2026-10-15-graph-view.md`（cycle 2 再レビュー含む）
- Verify report: `docs/reports/verify-2026-10-15-graph-view.md`（cycle 2 再検証 = pass）
- Test report: `docs/reports/test-2026-10-15-graph-view.md`（356 unit / 114 storybook、既存フレークを記録）
- Reviewer raw output: `docs/evidence/cross-review-opencode-2026-10-16-graph-view-full.md`（全文）/
  `docs/evidence/cross-review-opencode-2026-10-16-graph-view.txt`（stdout 要約）
- Implementation context summary: cycle 1 の triage で ACTION_REQUIRED 0 件。ユーザー判断で
  #3（README にフェンス制限を明記）/ #4（`refreshGraph` に `console.error`）/ #5（ノードボタンに
  `onPointerCancel`）を修正済み。#8（SQL 経路のテスト）はスコープ外として先送り。本レポートは
  cycle 2（修正後）の再レビュー結果。レビューは「Largely solid / AC 充足 / blocker 無し」と総評。

## ACTION_REQUIRED

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |
| —   | （なし）         | —                | —                |

## WORTH_CONSIDERING

| #   | Reviewer finding                                                                                                                      | Triage rationale                                                                                                                                                                                                                                                                     | Affected file(s)                   |
| --- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------- |
| 3   | MEDIUM: `graph:get` の SQL→行マッピング経路に直接のテストが無く、テストは `GraphSourceNote` を手組みするため実 SQL をバイパスしている | 正当なテストギャップ。cycle 1 でも #8 として記録し、ユーザー判断でスコープ外に（インライン SQL を測るには抽出リファクタが必要）。verify / test レポートの gap 節にも記載済み。PR 本文の Known gaps に引き継ぐ                                                                        | `src/main/index.ts:208-235`        |
| 6   | LOW: `refreshGraph` は失敗時に `console.error` するだけでユーザー向けフィードバックが無い（トースト / ステータス表示を提案）          | 実在する軽微な UX ギャップ。挙動（直前スナップショット保持）は妥当でログも出る。一時的な失敗で毎回トーストを出すとノイズになりうるため、UI 通知の要否は製品判断。グラフは非致命的な読み取り専用ビュー。`flashStatus` を使う 1 行程度の追加で対応可能で、次回グラフ周辺を触る際に検討 | `src/renderer/src/App.tsx:232-238` |

## DISMISSED

| #   | Reviewer finding                                                                                                          | Dismissal reason                                                                                                                                                                                                                                                                                                                                                                              | Category           |
| --- | ------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| 1   | HIGH: `graph:get` に try/catch が無く、SQLite 失敗時にエラーが未処理になる。`{nodes:[],edges:[]}` を返す try/catch を推奨 | cycle 1 の #1 と同じ指摘で、レビュー自身が「renderer の `refreshGraph` catch が直前スナップショットを保持する（benign degradation）」と認めている。cycle 2 で `console.error` も追加済み。推奨の「空グラフを返す」は劣化: DB の一時エラーで「ノートがありません」を表示し、直前スナップショット保持より悪い。`ipcMain.handle` 31 箇所中 `try` は 1 箇所のみで、ここだけ守ると不整合。非致命的 | context-aware-safe |
| 2   | HIGH: `FENCE_OPEN` が `trimStart()` で行頭のみ見るため、インデント / ネストしたフェンスを検出できない                     | 実在する狭い制限。cycle 2 で README に明記済みで、レビュー自身も「already documented / No code change needed / risk accepted per no-new-dependencies policy」と結論。正攻法の修正は Markdown パーサ導入＝依存追加ゼロの方針に反する                                                                                                                                                           | already-addressed  |
| 4   | LOW: `hitTestNode` がデバイスピクセル比を考慮せず、Retina で当たり判定が狭く感じられる                                    | レビュー自身が「No actual bug, only UX subtlety」「functionally the hit test is equivalent」と明記。全座標は CSS ピクセル系で DPR は描画解像度のみに影響し、判定は CSS px 不変。加えて `hitTestNode` は GraphView から未使用（UI の当たり判定は DOM ボタン、`src/` 内に使用箇所なし）                                                                                                         | false-positive     |
| 5   | LOW: `stripMarkdownExtension("md")` が `""` を返す                                                                        | レビュー自身が "False positive concern / Testing confirms ... correctly returns `\"md\"` unchanged" と確認。`"md".endsWith(".md")` は false                                                                                                                                                                                                                                                   | false-positive     |

## Cycle 1 history（参考・既に解消）

cycle 1 の triage は ACTION_REQUIRED 0 / WORTH_CONSIDERING 4 / DISMISSED 4（詳細は commit `95b7f5b`）。
ユーザー判断で次の 3 件を修正:

- #3 → `README.md` にネストしたフェンスの制限を明記（本 cycle では already-addressed）。
- #4 → `App.tsx` の `refreshGraph` 失敗時に `console.error`（本 cycle の #1 / #6 に寄与）。
- #5 → `GraphView.tsx` のノードボタンに `onPointerCancel` を追加。

#8（本 cycle の #3）は先送り。cycle 1 の #1 / #2 / #6 / #7 は false-positive / out-of-scope として棄却
（本 cycle の #4 / #5 はその再確認を含む）。

## Next decision (Step 8)

CAP_REACHED（cycle 2 >= cap 2）。ACTION_REQUIRED は 0 件。WORTH_CONSIDERING は #3 と #6 の 2 件で、
いずれもユーザーが「ship」を選択したうえで先送り可能な軽微項目（#3 は既に先送り済み、#6 は 1 行程度の
UX 追加）。PR 本文の Known gaps に両方記録して /pr へ進む。
