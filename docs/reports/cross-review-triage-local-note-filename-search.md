# Cross-review triage report: ローカルノートのファイル名検索

- Date: 2026-09-19
- Plan: docs/plans/active/2026-09-19-local-note-filename-search.md
- Base branch: main
- Driver: opencode Reviewer: opencode（opencode-opencode 例外、`opencode/nemotron-3-ultra-free`）
- Triager: opencode（inline）
- Self-review cross-ref: yes
- Cycle: 1/2
- Total reviewer findings: 9
- After triage: ACTION_REQUIRED=0, WORTH_CONSIDERING=4, DISMISSED=5

## Triage context

- Active plan: `docs/plans/active/2026-09-19-local-note-filename-search.md`
- Self-review report: `docs/reports/self-review-2026-09-19-local-note-filename-search.md`
- Verify report: `docs/reports/verify-2026-09-19-local-note-filename-search.md`
- Implementation context summary: 検索は既存 IPC パターン（`readDirectoryTree` 再利用）に倣い、main は純関数、renderer はデバウンス + 失敗時クリアを持つ。`Cmd/Ctrl+F` は `searchInputRef.current` の存在チェックで `preventDefault` を抑制。MVP のスコープはファイル名部分一致 + フラット結果リスト。

## ACTION_REQUIRED

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |

（なし）

## WORTH_CONSIDERING

| #   | Reviewer finding                                        | Triage rationale                                                                                                                                                                                                    | Affected file(s)                     |
| --- | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------ |
| 1   | MEDIUM — `search-notes` の main 側 try/catch 不在       | renderer が失敗時クリア済み（5b76e1f）。main 側の try/catch + `[]` 返却は契約をより堅牢にするが、既存ハンドラ（`readNote`/`readDirectoryTree` 等）は同様に対処しておらず、renderer 責務パターンと首尾一貫。実害低。 | `src/main/index.ts`                  |
| 2   | MEDIUM — `readDirectoryTree` が `Promise<any[]>` のまま | 既存型債務。新コードの `as TreeNode[]` キャストは実際の戻り値と一致しており安全だが、戻り値型を `Promise<TreeNode[]>` にすればキャスト除去と今後の構造変更検知が可能。低コスト改善。                                | `src/main/index.ts:13`               |
| 3   | LOW — ルート直下ノートの folder 表示が `.`              | 仕様上の相対フォルダ表示で、`''`→UI が `.` 表示。`Root` 等の方が紛れが少ないが、見た目の好み。                                                                                                                      | `note-search.ts` / `NoteSidebar.tsx` |
| 4   | LOW — `note-search.ts` 純ロジックの単体テスト不在       | 既知ギャップとして plan/test レポートに明記済み。Node vitest 基盤追加は将来課題。この PR では Storybook + 手動スモークで担保。                                                                                      | `src/main/note-search.ts`            |

## DISMISSED

| #   | Reviewer finding                                        | Dismissal reason                                                                                                                                                                                           | Category           |
| --- | ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| 1   | HIGH — `folderPath` 未検証のパス走査                    | 既存 `readDirectoryTree`（任意の dirPath）と `readNote`（任意パスの本文読取）が同一能力を既に公開済みで、本ハンドラは新たな情報を追加しない。Electron では renderer は信頼境界ではない本アプリの既定設計。 | context-aware-safe |
| 2   | HIGH — `Cmd/Ctrl+F` が非 file タブでも `preventDefault` | 入力は file タブ時のみ mount され、非 file タブでは `ref.current === null` となり `preventDefault` も発火しない。guard が正しく機能（`App.tsx` の `searchInputRef.current` 条件）。                        | false-positive     |
| 3   | MEDIUM — 結果リストの矢印キー操作（a11y）               | 各結果は `<button>` で Tab+Enter 動作済み。矢印ナビは改善だが MVP スコープ外（受け入れ基準に含まれず）。                                                                                                   | out-of-scope       |
| 4   | LOW — `flattenNoteFiles` の再帰深さ上限なし             | 既存 `readDirectoryTree` も同様の再帰で、ノート vault はユーザー管理の浅い階層。実質的な危険なし。                                                                                                         | context-aware-safe |
| 5   | LOW — 空白のみクエリで検索モード表示                    | `isSearching = searchQuery.trim().length > 0` のため空白のみはツリー表示のまま。指摘は事実誤認。                                                                                                           | false-positive     |
