# Self-review report: settings-json store

- Date: 2026-08-25
- Plan: docs/plans/active/2026-08-25-settings-json.md
- Reviewer: lead session(inline fallback — reviewer サブエージェントが本 CLI に存在しないため。docs/tech-debt/2026-08-23 記録の既知制約)
- Scope: git diff 38e5f7f..ea45c3d(src/**, docs は軽点検)

## Evidence reviewed

- `git diff 38e5f7f..HEAD -- src/main/settings.ts src/renderer/src/App.tsx`(全文精読)
- `git diff 38e5f7f..HEAD --stat`(13 ファイル、意図した範囲と一致。無関係な変更・formatting-only diff なし)
- 対象外の既存変更(.codex/config.toml, ralph.toml)はワークツリーに混入していないことを `git status` で確認

## Findings

| Severity | Area               | Finding                                                                                                                                                | Evidence                                  | Recommendation                                                  |
| -------- | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------- | --------------------------------------------------------------- |
| LOW      | exception-handling | loadSettings の readFile catch が全 fs エラー(権限不足等)を「ファイル無し」と同一視し、シード/上書きに進む。fail-safe としては受容可能だが区別できない | src/main/settings.ts loadSettings         | 必要になったら EACCES 等を呼び出し元へ返す拡張を検討            |
| LOW      | maintainability    | 既定テーマID `default-dark` が main(DEFAULT_SETTINGS)と renderer(registry)に二重定義                                                                   | src/main/settings.ts, plugins/registry.ts | tech-debt に記録済み(2026-08-25)。shared エイリアス導入時に解消 |
| LOW      | null-safety        | IPC ハンドラ登録が createWindow 内パターン(macOS activate 再生成時に再登録例外の潜在リスク)。settings も既存踏襲であり本件で新規導入された問題ではない | src/main/index.ts createWindow            | 既存ハンドラ群と一括して once-guard 化する別タスクを推奨        |
| LOW      | unnecessary-change | なし(diff は計画スコープ内のファイルのみ)                                                                                                              | git diff --stat                           | -                                                               |
| -        | debug-code/secrets | console.log・TODO・認証情報の混入なし                                                                                                                  | grep 確認                                 | -                                                               |

## Positive notes

- mergeSettings による境界サニタイズは防御的で、不正値→デフォルトのポリシーが一貫(unit プローブで検証済み)
- saveSettings は temp+rename のアトミック書き込み
- E2E プローブ(docs/evidence/settings-e2e-probe.mts)は XDG + --user-data-dir の二重分離でユーザー環境に触れない

## Tech debt identified

docs/tech-debt/2026-08-25-settings-json-store.md に記録済み(自動テスト未整備 / legacy-settings.ts 残置 / テーマID二重定義)。追加行なし。

## Recommendation

- Merge: 可(CRITICAL/HIGH なし)
- Follow-ups: 上記 LOW 3 件は tech-debt or 別タスク扱い
