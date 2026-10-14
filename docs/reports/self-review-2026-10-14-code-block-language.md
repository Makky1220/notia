# Self-review report: コードブロックの言語別バッジ表示と言語別補完

- Date: 2026-10-14
- Plan: `docs/plans/active/2026-10-14-code-block-language-support.md`
- Reviewer: big-pickle（opencode、メインコンテキスト。本 harness に `implementer` /
  `reviewer` subagent 型が存在しないため inline fallback）
- Scope: `d5bef6520016ddc986bfb6d22a2bac6c718abed8..HEAD`（12 files / +699 −3）

## Evidence reviewed

- `git diff d5bef65..HEAD`（12 files）
- 主要: `src/renderer/src/lib/code-language.ts`（新規、言語情報→表示メタの純関数）、
  `src/renderer/src/lib/code-language.test.ts`（13 tests）、
  `src/renderer/src/lib/code-block-completion.ts`（新規、フェンス判定 + 委譲補完ソース）、
  `src/renderer/src/lib/code-block-completion.test.ts`（5 tests）、
  `src/renderer/src/components/editor/CodeBlock/{CodeBlock.tsx,LanguageBadge.tsx,index.ts,CodeBlock.stories.tsx}`、
  `src/renderer/src/hooks/useCodeMirror.ts`（override 配線）、
  `src/renderer/src/components/editor/Editor/Editor.stories.tsx`（interaction test）、
  `README.md`、計画 doc。
- `@codemirror/autocomplete` の `CompletionSource` / `CompletionResult` 契約と、
  `@codemirror/language` の `syntaxTree` / `languageDataAt` の実挙動を実測（probe）して確認。

## Findings

| Severity | Area               | Finding                                                                                                                                   | Evidence                                                   | Recommendation                                                |
| -------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------------------------- |
| LOW      | readability        | `CodeBlock.tsx` の `{language ? <LanguageBadge …/> : null}` は冗長。`lang` が truthy なら `resolveCodeLanguage` は必ず非 null を返す      | `CodeBlock.tsx:43-51`, `code-language.ts:111-129`          | 防御的ガードとして許容。簡素化するなら `LanguageBadge` 直書き |
| LOW      | maintainability    | 言語メタ（label / mono / ブランド近似色）は手書きテーブルで、`tsx` と `typescript` など色が重複。言語追加時に手動更新が要る               | `code-language.ts:18-57`                                   | 当面許容（新規依存ゼロの要件）。増加時に整理                  |
| INFO     | null-safety        | 未知言語は `token.slice(0,3).toUpperCase()` をモノグラムにするため、2 文字以下の言語は実トークンにフォールバックしない（例: `f#` → `F#`） | `code-language.ts:125`, test `code-language.test.ts:54-67` | 仕様どおり。対応不要                                          |
| INFO     | security           | バッジは React のテキストノードのみで描画し `dangerouslySetInnerHTML` 等の生 HTML 注入なし。`lang` トークンは表示用にのみ使用             | `LanguageBadge.tsx:8-23`, `CodeBlock.tsx`                  | 対応不要                                                      |
| INFO     | exception-handling | 補完ソースは登録言語データが無ければ `null`、Promise は `Promise.all` で解決。例外を握りつぶす catch なし                                 | `code-block-completion.ts:70-87`                           | 対応不要                                                      |

CRITICAL / HIGH / MEDIUM の指摘なし。デバッグ残骸（`console.log` / `TODO` / コメントアウト）なし。秘密情報なし。

## Positive notes

- 言語メタとフェンス判定を純関数モジュールに分離し、単体テストで固定（エイリアス正規化・
  未知/空フォールバック・`c++`/`c#` 記号・info 文字列の先頭トークン・`{.python}` 形式）。
- `languageCompletionSource` は `isInsideFencedCode` でコードブロック外では即 `null` を返すため、
  通常の markdown テキストで絵文字/スラッシュ補完の挙動を変えない（override 先頭配置でも安全）。
- 委譲は `languageDataAt('autocomplete', pos)` 経由で言語パッケージの組み込みソースを呼ぶため、
  override で無効化された言語補完を新規依存なしに復活できる。
- 同期・非同期どちらの `CompletionResult` も扱える（`isPromise` + `Promise.all` + 単一結果パススルー）。
- バッジ背景の輝度から文字色を決め、明るいブランド色（JS 黄）でもコントラストを確保。
- Storybook interaction test は `languageCompletionSource` が実際に候補を返すまで待ってから
  `startCompletion` し、ネスト言語の非同期ロード起因のフレークを回避（実測で 112 候補を確認）。

## Tech debt identified

| Debt item    | Impact | Why deferred | Trigger to pay down | Related plan/report |
| ------------ | ------ | ------------ | ------------------- | ------------------- |
| （新規なし） | —      | —            | —                   | —                   |

言語パッケージが補完を同梱しない言語（JS/TS/Python/JSON）への独自キーワード辞書は計画の
Non-goals / Open questions に記載済みで、本変更では着手しない（新規 debt entry は作らない）。

## Recommendation

- Merge: 可（CRITICAL / HIGH / MEDIUM なし）
- Follow-ups: LOW 2件（冗長ガード / 手書き言語テーブル）は必要時に整理。
