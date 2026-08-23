# Test report: gemoji shortcode completion

- Date: 2026-08-23
- Plan: docs/plans/active/2026-08-23-gemoji-shortcode-completion.md(Test plan 参照)
- Tester: ox-alpha (pipeline-internal)
- Evidence: `docs/evidence/test-2026-08-23-gemoji-shortcode-completion.log`(gitignore 対象のためローカル保存)

## Runner notes

- `./scripts/run-test.sh` は typescript 言語パックで test スクリプト未定義のため `Skipping test: script not defined.` となり静的検証のみ実行。本リポジトリの実テストランナーは Storybook vitest browser mode(`pnpm exec vitest run --project storybook`)のため、skill 契約の「stronger project-specific runner」に従い直接実行した。
- 最小改善提案: package.json へ `"test": "vitest run --project storybook"` を追加しハーネスから検出可能にする(フォローアップ、tech debt 登録済み)。

## Results

| Category   | Command                                    | Result                                          |
| ---------- | ------------------------------------------ | ----------------------------------------------- |
| Regression | `pnpm exec vitest run --project storybook` | PASS — Test Files 17/17, Tests 62/62, 0 skipped |

### New tests (this task)

- Editor > EmojiCompletion(normal path): 実 CDP 入力で `:thu` → ポップアップ表示 → completionStatus=active → interactionDelay 経過後 Enter → `:thumbsup:` 挿入 + onChange 発火
- Editor > EmojiCompletionNoMatch(error path): `:qqq` は候補ゼロでポップアップ非表示
- Preview > GemojiShortcodes(regression): 本文変換 😄👍、時刻 `12:30` 保護、インラインコード `:wink:` リテラル保持、フェンスドコード内 `':smile:'` 保持

### Failure analysis

なし。作業中に検出・解決済みの問題(interactionDelay 既定 75ms ガード、`:zzz` が 💤 と衝突、ランキング比較子の向き)はコミット履歴とプラン deviations に記録。

## Coverage gaps

- ArrowUp/Down での選択移動の明示テストなし(CM 標準キーマップ依存)
- フェンスドコードブロック内での補完ポップアップ表示の E2E なし(仕様上は全域有効)
- ユニット層の filterEmojiOptions 単体テストなし(ストーリー経由で間接カバー)

## Verdict

- PASS(ゲート条件充足)— /pr へ進行可能
