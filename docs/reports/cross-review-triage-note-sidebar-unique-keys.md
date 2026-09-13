# Cross-review triage report: ノートサイドバーの重複キー警告を修正する

- Date: 2026-09-13
- Plan: docs/plans/active/2026-09-13-note-sidebar-unique-keys.md
- Base branch: main
- Driver: opencode (auto-detect: claude CLI 不在、opencode+codex 共存)
- Reviewer: opencode (codex CLI 未認証のため opencode サブプロセスにフォールバック、opencode-opencode 例外)
- Triager: opencode (inline)
- Self-review cross-ref: yes
- Cycle: 1/2
- Total reviewer findings: 5
- After triage: ACTION_REQUIRED=1, WORTH_CONSIDERING=1, DISMISSED=3

## Triage context

- Active plan: docs/plans/active/2026-09-13-note-sidebar-unique-keys.md
- Self-review report: docs/reports/self-review-2026-09-13-note-sidebar-unique-keys.md
- Verify report: docs/reports/verify-2026-09-13-note-sidebar-unique-keys.md
- Implementation context summary: `TreeNode.id` は `folders.id` / `notes.id` (別主キー系列) 由来で、兄弟リスト内で folder/file の id が衝突し得る。`type + id` 複合キーの純関数 `treeNodeKey` を導入し、2 つのツリー描画箇所に適用。`TreeNode.type` は TS リテラルユニオン `'folder' | 'file'`、`TreeNode.id` は `number` (SQLite)。純ロジック単体テスト 3 件を node 環境で実行するため `vitest.config.db.ts` の include を拡張。

## ACTION_REQUIRED

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |
| 1   | HIGH — `vitest.config.db.ts` の include glob (`src/renderer/src/components/**/*.test.ts`) が将来の UI コンポーネントテストまで node 環境に巻き込む (React/DOM 依存テストがノード環境で失敗 → CI フレーク) | 実リスク。コンポーネントは全て renderer に存在し、将来 `Button.test.tsx` 等が追加されるとこの glob に一致して node 環境で壊れる。修正は glob を純ロジックファイルに限定するだけの低コスト案。include を `${dbDir}/src/renderer/src/components/layout/treeNodeKey.test.ts` に限定する | `vitest.config.db.ts` |

## WORTH_CONSIDERING

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |
| 2   | MEDIUM — `treeNodeKey` のエッジケーステスト不足 (id=0 / 負値 / 追加 type) | 現モデルでは発生不能 (SQLite rowid は 1 開始、type は TS ユニオン) だが、`it.each` 数行で防御的証拠が増え、軽微な改善として妥当 | `treeNodeKey.test.ts` |

## DISMISSED

| #   | Reviewer finding | Dismissal reason | Category |
| --- | ---------------- | ---------------- | -------- |
| 3   | MEDIUM — `node.type` の検証なし (将来 `-` を含む type でキー衝突) | `TreeNode.type` は TS リテラルユニオンで新 type 追加は型変更が必要。id は数値のみで文字列出力は `folder-1` / `file-1` 形式に制約され、現在のモデルでは注入性が構造保証される。将来 type 追加時はキー関数側で対応すればよく、現状で防御するリアルな経路がない | context-aware-safe |
| 4   | LOW — セパレータ `-` の衝突リスク (同上の言い換え) | #3 と同じ根拠: id が数値のため `-` 周りの文字列衝突は発生しない | false-positive |
| 5   | LOW — self-review の grep が `key={node.id}`/`key={child.id}` のみで、より広いパターンを検査していない | 広範 check を実行: `key=\{\w+\.id\}` 等の残存は PluginManager (`pack.id`, `id`)、Header (`tab.id`)、DailyCalendar (`day`, `dateStr`)、SettingsModal (`theme.manifest.id`) で、いずれも同系列リストで値が本来一意 (タブ id、pack id、テーマ id、日付文字列)。TreeNode の異テーブル横断リストではないため、今回のバグ種は他に存在しない | context-aware-safe |

## Verification of counts

`count_triage_findings` により本レポートから再導出: ACTION_REQUIRED=1, WORTH_CONSIDERING=1, DISMISSED=3 — ヘッダー行と一致。

## Cycle 2 (2026-09-13, 再実行)

- Cycle: 2/2 (cap reached)
- Reviewer again: opencode サブプロセス (opencode-opencode 例外)
- 結果: **指摘 0 件** — 「This diff is solid. Ready to merge.」 前回 ACTION_REQUIRED (vitest glob) と WORTH_CONSIDERING (エッジケーステスト) は `296564a` で修正済みで、再レビューで新規指摘なし
- After triage (cycle 2): ACTION_REQUIRED=0, WORTH_CONSIDERING=0, DISMISSED=0