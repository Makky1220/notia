# Cross-review triage report: グラフビュー機能（[[ウィキリンク]] のノートグラフ可視化）

- Date: 2026-10-15
- Plan: `docs/plans/active/2026-10-15-graph-view.md`
- Base branch: main
- Driver: opencode
- Reviewer: opencode (separate `opencode run` subprocess, model `opencode/nemotron-3.5-lightning-free`)
- Triager: OpenCode (main context)
- Self-review cross-ref: yes
- Cycle: 1/2 (cap = `RALPH_STANDARD_MAX_PIPELINE_CYCLES` = 2)
- Total reviewer findings: 8
- After triage: ACTION_REQUIRED=0, WORTH_CONSIDERING=4, DISMISSED=4

## Triage context

- Active plan: `docs/plans/active/2026-10-15-graph-view.md`（読み取り専用 IPC + renderer の追加ビュー、
  依存追加ゼロ、スキーマ変更なし）
- Self-review report: `docs/reports/self-review-2026-10-15-graph-view.md`（CRITICAL 0 / LOW 3）
- Verify report: `docs/reports/verify-2026-10-15-graph-view.md`（pass、UI 操作とテーマ追従を部分的検証）
- Implementation context summary: リンクは本文の `[[…]]` からリクエスト時導出（非保存）。解析 → 構築 →
  レイアウト → 描画が純関数で分離。レビューは diff 3,084 行と実ソースを読んだうえで「Largely solid、
  critical blocker なし」と判定した上で 8 件を挙げた。

### Reviewer availability note

- `RALPH_PRIMARY_CLI` 未設定。環境に `opencode` と `codex` は在るが `claude` は無く、当セッション自体が
  opencode で駆動しているため、driver = opencode。`pick_reviewer(opencode)` = opencode。
- スキルの既定モデル `opencode/nemotron-3-ultra-free` は本環境に存在しないため、
  有効な無料モデル `opencode/nemotron-3.5-lightning-free` を明示指定して実行した。
- 生ログ: `docs/evidence/cross-review-opencode-2026-10-15-graph-view.txt`。

## ACTION_REQUIRED

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |
| —   | （なし）         | —                | —                |

## WORTH_CONSIDERING

| #   | Reviewer finding                                                                                                                                    | Triage rationale                                                                                                                                                                                                                                                                                                                             | Affected file(s)                                            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| 3   | MEDIUM: `FENCE_OPEN` が `trimStart()` なので「3 スペース超のインデントや、前置テキスト付きのフェンス」を見逃し、コード内の `[[…]]` がエッジ化しうる | 一半だけ正当。`trimStart()` は任意量の空白を落とすので「>3 spaces を見逃す」は事実誤認。実在する狭い空白は「リスト項目内のフェンス（`- ``` `）」で、これは CommonMark ではフェンスだが当実装では検出されない。正攻法の修正は Markdown パーサ導入＝依存追加ゼロの方針に反する。方針: 現状は仕様（フェンスは行頭のみ）として README に明記する | `src/main/graph/wikilink.ts:29`                             |
| 4   | MEDIUM: `refreshGraph` が全エラーを無言で握りつぶす（ログも通知も無し）                                                                             | 正当だが impact は軽い。挙動自体（クラッシュせず直前スナップショットを保持）は意図どおりでコメントも明記済み。失敗の可観測性という点では実在するギャップ。`catch` 内に 1 行の `console.error` を足すだけで済み、リスクゼロ。self-review でも Info として記録済み                                                                             | `src/renderer/src/App.tsx:232-238`                          |
| 5   | LOW: ノードボタンに `onPointerCancel` が無く、ポインタがキャンセルされると `dragRef` が残る                                                         | 正当だが impact は軽い。次回の pointerdown が `dragRef` を上書きするため実害はほぼ無し（self-review で同内容を Low 記録済み）。追加コストは数行                                                                                                                                                                                              | `src/renderer/src/components/graph/GraphView/GraphView.tsx` |
| 8   | LOW: `graph:get` の SQL 経路に直接のテストが無く、`index.ts` の行マッピングが未検証                                                                 | 正当なテストギャップ。ただしインライン SQL を直接測るには抽出（リファクタ）が必要で計画のスコープ外。verify / test レポートに既に gap として記録済み                                                                                                                                                                                         | `src/main/index.ts`                                         |

## DISMISSED

| #   | Reviewer finding                                                                                                                           | Dismissal reason                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Category       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| 1   | HIGH: `graph:get` に try/catch が無く、SQLite 失敗時は「レンダラークラッシュか response undefined」になる。空グラフを返す try/catch を推奨 | インパクトが事実誤認。`ipcMain.handle` 内の例外は `ipcRenderer.invoke` の Promise reject になり（response が undefined になることは無い）、呼び出し側 `refreshGraph` の try/catch が既に直前スナップショットを保持して緩和している＝レビューが求める「空フォールバック」は実質実装済み。加えて repo 慣習と不整合: `main/index.ts` の `ipcMain.handle` は 31 箇所あるが `try {` は 1 箇所のみで、`tree:get` / `note:read` / `search` / `diary` 系はいずれも DB 呼び出しを try/catch していない。ここだけ守ると一貫性を損ねる | false-positive |
| 2   | MEDIUM: `stripMarkdownExtension("md")` が `""` を返し、「md」という名前のノートの解決が壊れる                                              | 事実誤認。実装は `value.toLowerCase().endsWith('.md') ? value.slice(0, -3) : value` なので `"md"` は `"md"` のまま返る（`"md".endsWith('.md')` は false）。`""` になるのは完全一致 `".md"` のみで、これは「その名前のノートに一致させる」のが正しい挙動                                                                                                                                                                                                                                                                     | false-positive |
| 6   | LOW: `hitTestNode` がデバイスピクセル比を考慮せず、Retina では当たり判定が狭くなる                                                         | 事実誤認 2 重。(1) 座標はすべて CSS ピクセル系で、`clientX/Y`・`worldToScreen`・`radius` も CSS px。DPR は倍率に掛かるだけで判定に影響しない。(2) `hitTestNode` は GraphView から一切使われず（検証: `src/` 内に使用箇所なし）、UI の当たり判定は CSS px で動く DOM ボタンが担当している                                                                                                                                                                                                                                    | false-positive |
| 7   | LOW: `INLINE_CODE` の正規表現が入れ子量指定子を持ち、病的入力でバックトラックし UI フリーズしうる                                          | 再現性なし。`[\s\S]*?` は遅延評価＋逆参照で、実運用はユーザー自身のノートに限られる。200,000 文字の長大本文テストも数 ms で通過しており、フリーズの実証はない。パーサの書き換えは依存追加ゼロの方針と接するため現時点の優先度は低い                                                                                                                                                                                                                                                                                         | out-of-scope   |

## Insight

- 質の高いレビューだった。8 件中 4 件は事実誤認または影響の過大評価で、いずれも「実コードを読んで
  要求した緩和策が既に存在する」「CSS px / JS の真偽値という基本を勘違いしていた」という類。
  特に #1（HIGH）は、レンダラー側が既に握りつぶしている挙動を「クラッシュしうる」と再指摘しており、
  シングルモデルの self-review だけでは拾えなかった「インパクトの過大評価」を可視化できた。
- 一方 #3（リスト項目内フェンス）と #8（SQL 経路のテスト）は、self-review では出てこなかった
  狭い実ギャップで、横方向レビューの実利を示している。

## Next decision (Step 8)

ACTION_REQUIRED が 0 件のため **Case B**（cycle 1 < cap 2 なので再実行キャップは未到達）。
ユーザー判断: WORTH_CONSIDERING 4 件を反映して再実行するか、このまま PR を作るか。
