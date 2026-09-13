# **ノートサイドバーの重複キー警告を修正する**

- Status: Draft
- Owner: Claude Code
- Date: 2026-09-13
- Related request: `NoteSidebar.tsx` で `Encountered two children with the same key, `1`` の React 警告が出るのを治したい
- Related issue: N/A
- Type: fix
- Branch: fix/note-sidebar-unique-keys

## Objective

開発時に `NoteSidebar` のツリー描画で発生する「二つの子要素が同じキー `1`」という React 警告を、動作を変えずに解消する。非ユニークなキーは再レンダー時の要素同一化 (`reconciliation`) を不安定にし、子要素の重複・欠落・状態の持ち越しミスの原因になり得るため、警告の抑止ではなく根本原因を取り除く。

## Scope

- ツリー描画で使われる React キーを兄弟リスト内で一意にする
- 変更箇所: `src/renderer/src/components/layout/NoteSidebar/NoteSidebar.tsx` のルート子リストと `TreeItem.tsx` の再帰子リスト
- 再発防止のための純ヘルパーとユニットテストの追加
- 警告が消えることの検証

## Non-goals

- DB スキーマや id 設計の変更はしない (`folders.id` / `notes.id` を単一系列に統合するなど)
- `TreeNode.id` の意味論 (`readNote` / タブ / rename / delete で使う id) を変えない
- 既存データの id 重複の書き換え・デデュープはしない
- TreeItem 以外の UI 挙動の変更はしない

## Assumptions

- 同じ型 (folder 同士・file 同士) の id が兄弟リストで重複することはない。`foldersTable.id` と `notesTable.id` はそれぞれレコード INSERT 時の一意な主キーなので、**別テーブル間**でしか id は衝突しない
- それゆえ `type + id` の複合キーは兄弟リスト内で常に一意になる
- React の `key` は兄弟間で一意であればよく、グローバル一意は不要 (React 仕様)

## Affected areas

- `src/renderer/src/components/layout/NoteSidebar/NoteSidebar.tsx` (line 163: `key={node.id}`)
- `src/renderer/src/components/layout/TreeItem/TreeItem.tsx` (line 130: `key={child.id}`)
- (新規) `src/renderer/src/components/layout/treeNodeKey.ts` — キー生成の純関数
- (新規) `src/renderer/src/components/layout/treeNodeKey.test.ts` — ユニットテスト
- `vitest.config.db.ts` — 純ヘルパーのユニットテストを実行可能にする include 拡張 (コメント更新含む)

## Design decisions

**Critical forks: None**

- 決定 1: **id を複合キーに変更する (レンダー層のみ)**。代替として「id を全データで一意にする (単一リッドの導入や id の名前空間化)」があるが、スキーマ・drizzle migration・IPC 契約 (`TreeNode` のシリアライズ)・全コンシューマが巻き込まれる大きな blast radius である一方、この警告はキー一意性だけで解決でき、`type` で機能的に区別済み (例: `openNote` は `note.id` を `notes` から読む) のため過剰。複合キーは `<1行の変更×2箇所>` で安全に警告を除去でき、rollback も単純
- 決定 2: **キー生成を純関数 `treeNodeKey` に抽出してユニットテストする**。他の `key={id}` の兄弟リストが将来増えないよう、衝突ケース (folder と file が同一 id) を決定的に検証可能にする

## Acceptance criteria

- [ ] 同じ親配下に `id` が同一の folder と file が存在する場合でも、React の duplicate-key 警告が出ない (ユニットテストで `treeNodeKey` の一意性を検証)
- [ ] ルート子リスト (`NoteSidebar`) と再帰子リスト (`TreeItem`) の両方が複合キーを使用している
- [ ] `TreeNode` の id 意味論・IPC 契約は不変 (型変更なし、`readNote` / `selectNote` 等の呼び出しは無変更)
- [ ] `pnpm run typecheck` / `pnpm run lint` / `pnpm run test` がパス (既知の pre-existing `migrate.ts` oxlint warning を除く)
- [ ] 差分はレンダーのキー生成とテストのみ (動作変更なし)

## Implementation outline

1. `src/renderer/src/components/layout/treeNodeKey.ts` を追加: `export function treeNodeKey(node: Pick<TreeNode, 'id' | 'type'>): string` を `return \`${node.type}-${node.id}\`;` で実装
2. `NoteSidebar.tsx:163` と `TreeItem.tsx:130` の `key={node.id}` / `key={child.id}` を `key={treeNodeKey(node)}` / `key={treeNodeKey(child)}` に置換し、import を追加
3. `treeNodeKey.test.ts` を追加:
   - folder と file が同じ id (例: どちらも `1`) でもキーが異なる
   - 同じ型同士は id で区別される
   - 型・id が同じなら安定 (同値再帰)
4. `vitest.config.db.ts` の `include` に純 UI ロジックのテストパスを追加し、コメントを「main-process と純ロジック」に更新
5. `pnpm run format` (変更ファイルのみ), `pnpm run typecheck`, `pnpm run lint`, `pnpm run test` で確認

## Verify plan

- Static analysis checks: `pnpm run typecheck`, `pnpm run lint`, `pnpm run format:check` (変更ファイルのみ)
- Spec compliance criteria to confirm: 全 acceptance criteria のチェックボックスが実行により満たされること
- Documentation drift to check: `AGENTS.md` / `CLAUDE.md` / `.claude/rules/` に変更を要求する内容はない (React 活用ルールが `typescript.md` にある場合は整合を確認)
- Evidence to capture: `docs/evidence/verify-2026-09-13-note-sidebar-unique-keys.log`、テスト結果ログ

## Test plan

- Unit tests: `treeNodeKey.test.ts` (id 衝突時にキーが一意・安定であること)
- Integration tests: なし (IPC / DB に変更なし)
- Regression tests: 既存の `pnpm run test` 全件パス (main-process 12 件)
- Edge cases: `id=1` で folder と file が共存するケース、folder のみ / file のみの既存パス
- Evidence to capture: `docs/evidence/test-2026-09-13-note-sidebar-unique-keys.log`、実行時の key 一意性テスト結果

## Risks and mitigations

- 複合キー変更によりタブ開閉状態や展開状態が揺れる可能性 → `TreeNode.id` をキーに使う UI 状態 (タブ、`expandedFolders`、`renameTarget`) は id ベースのままで、キーは兄弟同一化のみに影響するため、状態遷移は変わらない。自己レビューで差分を確認
- vitest include 拡張で renderer コードが node 環境で実行される → 対象は純関数のみ (型 import のみ) で副作用なし。コメントで明示
- 別のツリー描画箇所で `key={id}` が残る → acceptance criteria 3 の grep 確認で漏れを防止

## Rollout or rollback notes

- 単一 PR でマージ。rollback は該当コミットの revert のみ (レンダーロジックのみでデータ不変のため即時・安全)

## Open questions

- なし

> Codex plan advisory: `codex-check.sh` は exit 0 だが `codex exec` が OpenAI 401 (未認証) で失敗し、アドバイザリは実行不可。本計画は blast radius が小さい (レンダーキーのみ) ため影響は低いと判断し、advice はスキップする。

## Progress checklist

- [x] Plan reviewed
- [x] Branch created
- [x] Implementation started
- [x] Review artifact created (`docs/reports/self-review-2026-09-13-note-sidebar-unique-keys.md`)
- [x] Verification artifact created (`docs/reports/verify-2026-09-13-note-sidebar-unique-keys.md`)
- [x] Test artifact created (`docs/reports/test-2026-09-13-note-sidebar-unique-keys.md`)
- [x] PR created