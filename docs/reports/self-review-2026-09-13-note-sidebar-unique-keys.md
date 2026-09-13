# Self-review report: ノートサイドバーの重複キー警告を修正する

- Date: 2026-09-13
- Plan: docs/plans/active/2026-09-13-note-sidebar-unique-keys.md
- Reviewer: self-review (inline — reviewer サブエージェントは opencode 環境で利用不能のため、diff レビューをインラインで実行)
- Scope: `git diff 3db5b4c..HEAD` の 5 ファイル / +38 −5 (renderer キー生成、テスト、vitest include)

## Evidence reviewed

- `src/renderer/src/components/layout/treeNodeKey.ts` — `type + id` 複合キーの純関数 (5 行)
- `NoteSidebar.tsx` / `TreeItem.tsx` — `key={node.id}` / `key={child.id}` を `key={treeNodeKey(...)}` に置換 (各 1 行 + import)
- `treeNodeKey.test.ts` — 衝突 / 同型異 id / 安定性の 3 ケース
- `vitest.config.db.ts` — renderer 純ロジックの include 追加とコメント更新
- `rg "key=\{(node|child)\.id\}"` → 残存なし (型重複キーの漏れなし)

## Findings

| Severity | Area | Finding | Evidence | Recommendation |
| -------- | ---- | ------- | -------- | -------------- |
| -        | -    | なし    | -        | -              |

## Positive notes

- 複合キーの生成が単一の純関数に集約され、将来のツリー描画箇所でも一意性が保てる
- キーの注入性が構造的に保証される: 同型ノードは単一テーブル由来で PK が一意、異型は `type` 接頭辞で分離 (`folder-1` ≠ `file-1`) し、id は数値のみで文字列衝突が起きない
- test は id 衝突という本質ケースと安定性を決定的に検証 (3 ケース)
- 変更はレンダーキーのみで、`TreeNode.id` の意味論・IPC 契約は不変 (acceptance criteria 3 を型変更なしで満たす)

## Tech debt identified

| Debt item | Impact | Why deferred | Trigger to pay down | Related plan/report |
| --------- | ------ | ------------ | ------------------- | ------------------- |
| (none)    |        |              |                     |                     |

## Recommendation

- Merge: Yes (blocking findings なし)
- Follow-ups: なし

## Re-review (cycle 2, after cross-review ACTION_REQUIRED #1 + WORTH_CONSIDERING #2)

Incremental diff `296564a`:
- `vitest.config.db.ts`: include を `${dbDir}/src/renderer/src/components/layout/treeNodeKey.test.ts` に限定 (将来の UI コンポーネントテストが node 環境に混入するリスクを除去)
- `treeNodeKey.test.ts`: `it.each([0, -1, 1])` で横断型キー差、既知 type 全数での接頭辞非混在テストを追加 (18→ total 19 tests、全てパス)

レビュー判定: 変更はテスト glob の限定とテスト追加のみで実装ロジック不変。blocking findings なし。追加のフォローアップなし。