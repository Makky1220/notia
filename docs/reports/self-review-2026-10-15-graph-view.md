# Self-review report: グラフビュー機能

- Date: 2026-10-15
- Plan: `docs/plans/active/2026-10-15-graph-view.md`
- Reviewer: OpenCode（`reviewer` サブエージェント未提供のためインラインで実施）
- Scope: `main..HEAD` の差分品質（仕様適合・テスト・ドキュメントは `/verify` `/test` `/sync-docs` の担当）

## Evidence reviewed

- `git diff main..HEAD`（18 ファイル / +2404 −32）
- 主要ファイルの全文読解: `src/main/graph/wikilink.ts`, `src/main/graph/graph-data.ts`,
  `src/renderer/src/lib/graph-layout.ts`, `src/renderer/src/components/graph/GraphView/GraphView.tsx`
- 統合差分: `src/main/index.ts`, `src/preload/index.ts`, `src/preload/index.d.ts`,
  `src/renderer/src/App.tsx`, `src/renderer/src/components/layout/Header/Header.tsx (+ stories)`
- `git status --porcelain`（クリーン）、各スライスの `git show --stat`

## Findings

| Severity | Area               | Finding                                                                                                                            | Evidence                                                | Recommendation                                                       |
| -------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------- |
| Low      | null-safety        | ノードボタンに `onPointerCancel` / `onLostPointerCapture` が無く、ドラッグ中に pointercancel が来ると `dragRef` が残る可能性がある | `GraphView.tsx:536-538`（`onPointerDown/Move/Up` のみ） | 余裕があればドラッグ終了処理を cancel でも呼ぶ。実害は小さく後続で可 |
| Low      | maintainability    | 全ノードのラベルを常時描画するため、ノード数が多いと重なる                                                                         | `GraphView.tsx:218-222`                                 | README に対応規模（数百）を明記済み。クラッタ抑制は将来課題          |
| Low      | readability        | `handleNodePointerMove` が毎回 `state.nodes.find` で O(n) 探索する                                                                 | `GraphView.tsx:475`                                     | ドラッグ中の数百ノードでは実害なし。必要時に id→node の Map 化       |
| Info     | exception-handling | `refreshGraph` の `catch {}` はエラーを握りつぶす                                                                                  | `App.tsx:231-236`                                       | 直前スナップショット保持という意図がコメントで明示済み。妥当         |
| Info     | naming             | `FALLBACK` と `FALLBACK_COLORS` が併存し紛らわしい                                                                                 | `GraphView.tsx:35,57`                                   | 型付き代替なので許容。気になるなら `FALLBACK_TOKENS` へ改名          |

CRITICAL / HIGH / MEDIUM の指摘は無し。ブロッキングな問題は検出されなかった。

## Positive notes

- 関心の分離が明確: 解析（`wikilink.ts`）→ 構築（`graph-data.ts`）→ レイアウト（`graph-layout.ts`）→
  描画（`GraphView.tsx`）がすべて純関数 / 単一責務で、IPC は読み取り専用クエリのみ。
- 依存追加ゼロ。スキーマ変更・マイグレーション無し（リンクはリクエスト時導出）。
- テスト seam の設計が良い: canvas ピクセルの代わりに透明な `<button>` をオーバーレイし、
  `data-highlighted` / `data-dimmed` でホバー状態を DOM から検証可能にしている。
- 決定性を仕様化（seed 付き PRNG、`rel_path` → `title` → `id` のタイブレーク）し、単体テストで固定。
- RAF を収束時に停止し、`alpha` 閾値で計算量を抑える設計。テーマ色は `--app-*` から解決し
  MutationObserver で追従。
- ポインタキャプチャの `try/catch` は合成イベント（テスト）で落ちないための妥当な防御。

## Tech debt identified

| Debt item                                                  | Impact                                       | Why deferred                                                                         | Trigger to pay down                                                    | Related plan/report                                         |
| ---------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------ | ---------------------------------------------------------------------- | ----------------------------------------------------------- |
| ツリー操作（削除・新規・リネーム）ではグラフを再取得しない | グラフ表示中に削除してもノードが古いまま残る | AC 外。再取得契機は「表示開始 / `vault:changed` / 保存後デバウンス」のみと計画で確定 | グラフ利用が増え、削除時のズレが問題視されたらツリー更新系からも再取得 | `docs/plans/active/2026-10-15-graph-view.md` Open questions |

## Recommendation

- Merge: 可（ブロッキング指摘なし。`run-verify.sh` も pass）
- Follow-ups: 上表の Low 項目とツリー操作時の再取得は、必要になった時点で対応する。

## Cycle 2 re-review (2026-10-16)

Cross-review triage selected 3 cheap WORTH_CONSIDERING fixes; reviewed the follow-up diff
(`95b7f5b..HEAD`, 2 commits, 3 files):

- `src/renderer/src/App.tsx` — added `console.error('failed to refresh graph data', error)` in
  `refreshGraph`'s catch. Keeps the previous snapshot (behavior unchanged); improves diagnostics.
  No new null-safety or security concerns.
- `src/renderer/src/components/graph/GraphView/GraphView.tsx` — extracted `endNodeDrag(nodeId, event, open)`
  shared by `handleNodePointerUp` (open=true) and the new `handleNodePointerCancel` (open=false).
  Naming is grep-able; the `open` flag is documented by an inline comment. Cancel no longer opens a note
  and still releases pointer capture. No debug code or leftovers.
- `README.md` — documented that fence detection only looks at line-leading markers, so
  list-nested fences are not recognized. Content-only; oxfmt-clean.

No CRITICAL/HIGH/MEDIUM findings in the follow-up diff. Recommendation unchanged: **merge**.
