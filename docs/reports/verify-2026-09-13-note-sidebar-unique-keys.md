# Verify report: ノートサイドバーの重複キー警告を修正する

- Date: 2026-09-13
- Plan: docs/plans/active/2026-09-13-note-sidebar-unique-keys.md
- Verifier: verify (inline — verifier サブエージェントは opencode 環境で利用不能のためインライン実行)
- Scope: `git diff 3db5b4c..HEAD` (5 files, +38 −5)
- Evidence: `docs/evidence/verify-2026-09-13-note-sidebar-unique-keys.log`

## Spec compliance

| Acceptance criterion | Status | Evidence |
| -------------------- | ------ | -------- |
| 同じ親配下に同一 id の folder/file が存在しても duplicate-key 警告が出ない | Verified | `treeNodeKey.test.ts` で folder(1)/file(1) のキー差異を決定的に検証 (3 tests パス、`pnpm run test`) |
| ルート子リスト (`NoteSidebar`) と再帰子リスト (`TreeItem`) の両方が複合キーを使用 | Verified | 両ファイルの `key={treeNodeKey(...)}` を diff で確認、`rg "key=\{(node|child)\.id\}"` → 該当なし |
| `TreeNode` の id 意味論・IPC 契約は不変 | Verified | 型変更なし、`readNote`/`selectNote` 等の呼び出しは無変更 (型 import のみ追加) |
| `pnpm run typecheck` / `lint` / `test` がパス | Verified | 下記 Static analysis 参照 (pre-existing `migrate.ts` warning のみ) |
| 差分はレンダーのキー生成とテストのみ | Verified | diff stat: 5 files / +38 −5、`vitest.config.db.ts` はテスト include のみ |

## Static analysis

| Command | Result | Notes |
| ------- | ------ | ----- |
| `run-static-verify.sh` | PASS | oxlint (pre-existing `migrate.ts:71 no-useless-catch` warning のみ) + oxfmt check + `tsc --noEmit` |
| `pnpm run typecheck` | PASS | `tsc --noEmit` exit 0 |
| `pnpm run lint` | PASS | exit 0、pre-existing warning のみ |
| `pnpm run test` | PASS | 5 files / 15 tests (12 既存 + 3 新規) |

## Documentation drift

| Doc / contract | In sync? | Notes |
| -------------- | -------- | ----- |
| `AGENTS.md` / `CLAUDE.md` / `.claude/rules/` | Yes | 本変更で要求される更新なし |
| `vitest.config.db.ts` コメント | Yes | include 拡張に合わせて「pure renderer logic, never loads the UI」と更新済み |
| Plan (acceptance criteria) | Yes | 全基準を満たす |

## Observational checks

- キー一意性は構造的に保証: 同型ノードは同一テーブルの一意 PK、異型は `type` 接頭辞で分離 (数値 id のみで文字列衝突なし)
- 実デバイスでの警告消滅は本 verify では未実行 (dev DB で id 衝突を再現する環境依存の確認) → テスト + 構造証拠で代替

## Coverage gaps

- 実 UI で警告が出なくなることの観測 (dev 実行 + ブラウザ) は未実施。ユニットテストが決定的証拠。必要なら Storybook テスト追加を検討可能 (今回スコープ外)

## Verdict

- Verified: acceptance criteria 1–5 (テスト + diff + static analysis による決定的検証)
- Partially verified: 実 UI での警告消滅 (環境依存、構造的には保証)
- Not verified: なし

## Re-run (cycle 2, after cross-review ACTION_REQUIRED `296564a`)

- `./scripts/run-static-verify.sh` → PASS (evidence: `docs/evidence/verify-2026-09-13-072257.log`)
- `./scripts/run-test.sh` → 5 files / 19 tests (12 既存 + 7 treeNodeKey: 横断型 key 差・id 0/負値・安定性・type 全数非混在)
- クロスレビュー指摘 #1 (include glob 拡大) を修正: glob を `treeNodeKey.test.ts` のみに限定し、将来の UI テスト混入リスクを除去。指摘 #2 (エッジケース) もテスト追加で対応済み