# Test report: gemoji shortcode completion (PR second pass)

- Date: 2026-08-23
- Plan: PR #1 ブランチ上 `docs/plans/archive/2026-08-23-gemoji-shortcode-completion.md`(Test plan 参照)
- Tester: ox-alpha(pipeline-internal)
- Scope: origin/feat/gemoji-shortcode-completion @ 669a4ce(PR head、検証時点と一致)
- Evidence: `docs/evidence/test-2026-08-23-gemoji-pr-second-pass.log`(gitignore 対象のためローカル保存)
- 方法: PR head を一時 worktree へ detach checkout → `pnpm install` → プロジェクト固有ランナー実行 → worktree 削除済み

## Runner notes

- ハーネス `./scripts/run-test.sh` は typescript 言語パックが test スクリプトを検出できず `Skipping test: script not defined.` となるためテストを実行しない(初回パスで確認、tech-debt 登録済み)。skill 契約どおり「stronger project-specific test runner」= Storybook vitest browser mode を直接実行した。
- 最小改善提案(変更なし): package.json に `"test": "vitest run --project storybook"` を追加。

## Results

| Category   | Command                                    | Result                                                          |
| ---------- | ------------------------------------------ | --------------------------------------------------------------- |
| Regression | `pnpm exec vitest run --project storybook` | **PASS** — Test Files 17/17, Tests **62/62**, skipped 0, exit 0 |

### Test categories

| Category    | Tests                                                                                                                              | Status  |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------- |
| Normal path | Editor > EmojiCompletion: `:thu` 実入力 → ポップアップ表示・絞り込み → Enter で `:thumbsup:` 挿入 + onChange 発火                  | passing |
| Error path  | Editor > EmojiCompletionNoMatch: `:qqq`(非一致)→ ポップアップ非表示                                                                | passing |
| Regression  | Preview > GemojiShortcodes: 本文変換 😄👍 / 時刻 `12:30` 保護 / インラインコード `:wink:` 保持 / コードブロック内 `':smile:'` 保持 | passing |
| Regression  | 既存 59 ストーリー(エディタ・プレビュー・設定・フォント他)                                                                         | passing |

### Failure analysis

失敗なし。skipped 0 件。

## Coverage gaps(プラン Test plan との対比)

| 計画項目                                             | 状態                                                           |
| ---------------------------------------------------- | -------------------------------------------------------------- |
| ユニット: match(前方/部分/大文字小文字/alias 展開)   | 間接カバー(story play 経由)。独立ユニットファイルなし          |
| 統合: unified 変換 3 点                              | covered(GemojiShortcodes)                                      |
| 回帰: 全ストーリー通過                               | covered(62/62)                                                 |
| Edge: 文頭 `:`                                       | 間接カバー(EmojiCompletion は文頭入力)                         |
| Edge: `::smi` / 非 ASCII 直後 / コードブロック内入力 | 未テスト(仕様上は補完有効・動作する設計。明示アサーションなし) |

## Verdict

- **PASS**(ゲート条件充足)— PR #1 は既に作成済みのため本結果はマージ判断の裏付けとして使用
