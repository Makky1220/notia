# Self-review report: gemoji shortcode completion (PR second pass)

- Date: 2026-08-23
- Plan: docs/plans/archive/2026-08-23-gemoji-shortcode-completion.md(PR #1 ブランチ上)
- Reviewer: ox-alpha(pipeline-internal)
- Scope: main(90469e2)...origin/feat/gemoji-shortcode-completion — PR https://github.com/Makky1220/note-app-desktop/pull/1 の全差分(87 files, +1199/-446)
- 前回レビュー: 同ブランチ上 `docs/reports/self-review-2026-08-23-gemoji-shortcode-completion.md`(コミット 174d69f)。本報告は PR 作成後の独立再検証。

## Evidence reviewed

- `git diff main...origin/feat/gemoji-shortcode-completion`(機能差分全文)
- `git show b6942cb --numstat` およびサンプルファイル diff(フォーマット専用コミットの実性確認)
- PR head での最終ファイル再読: emoji-completion.ts / Preview.tsx / Preview.stories.tsx / Editor.stories.tsx / package.json
- 差分追加行全体への debug/secret パターンスキャン(grep)

## Findings

| Severity | Area               | Finding                                                                                                                    | Evidence                                                         | Recommendation                                      |
| -------- | ------------------ | -------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------- |
| low      | maintainability    | `buildEmojiOptions` を export しているがブランチ内に外部利用者なし(モジュール初期化のみ)                                   | emoji-completion.ts:12(grep 結果: 使用箇所は同ファイル :17 のみ) | 非公開化、または将来のユニットテスト用 seam と明記  |
| low      | readability        | `EmojiCompletionNoMatch` の裸の 400ms 待機に理由コメントなし(CM が非一致時にポップアップを非同期クローズするための settle) | Preview 対の Editor.stories.tsx EmojiCompletionNoMatch           | 一行コメント追記                                    |
| low      | null-safety        | テスト内 `(args.onViewReady as any).mock.calls[0][0]` — 未呼び出し時に不透明な TypeError、`any` キャスト                   | Editor.stories.tsx EmojiCompletion play                          | テスト限定の許容範囲。calls.length 先行 assert 推奨 |
| info     | maintainability    | ソート tie-breaker の `localeCompare` は実行環境ロケール依存。同長名タイトル時のみ影響し現在のテストは安定                 | emoji-completion.ts filterEmojiOptions                           | フレークが出た場合のみ `<`/`>` 比較へ置換           |
| info     | unnecessary-change | b6942cb が機能と無関係なハーネス 79 ファイル(+597/-478)を再整形。サンプル検証でリストインデント等の書式のみと確認          | git show b6942cb(.claude/skills/work/SKILL.md ほか)              | 変更不要。既存 format:check 破損を治す前提で正当    |

## Positive notes

- **debug code / secrets**: PR 差分の全追加行を `console.` / `TODO` / `FIXME` / `debugger` / `secret` / `password` / `token` パターンでスキャン → 0 件。
- **security**: `apply` は CodeMirror トランザクションへの平文挿入で HTML 経路なし。remarkGemoji は sanitize 前でも unicode テキストノードのみ生成し、rehypeSanitize スキーマは変更されていないため危険マークアップは従来通り遮断。
- **naming**: `SHORTCODE_QUERY` / `SHORTCODE_TAIL` / `EMOJI_OPTIONS` はモジュール非公開・grep 可能・単一責務。依存追加は caret 範囲でアルファベット順維持。
- **null safety(製品コード)**: `word.text.slice(1)` は正規表現が先頭 `:` を保証。空クエリ時は全候補、非一致時は null リターンで CM 慣例どおり。
- **typo**: 機能ファイルの文字列・コメントに誤字なし。

## Tech debt identified

新規の見送り項目なし。既知のハーネス系債務(commit-msg guard の `style:` 型不整合、subagent 不在、storybook userEvent シム制限、`test` スクリプト未定義)は PR ブランチ上 `docs/tech-debt/2026-08-23-gemoji-shortcode-completion.md` に登録済みのため重複登録しない。

## Recommendation

- Merge: yes — CRITICAL/HIGH/MEDIUM 0 件。low ×3 は後続ポリッシュで吸収可能
- Follow-ups: 上記 low ×3(`buildEmojiOptions` 非公開化 / 400ms コメント / mock cast のガード)は次回エディタ触知時に同梱でよい規模
