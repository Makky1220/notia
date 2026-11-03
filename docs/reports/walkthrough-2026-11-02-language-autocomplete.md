# Walkthrough: コードブロック内の言語別オートコンプリート

- Date: 2026-11-02
- PR branch: `feat/language-autocomplete`
- Commit: `986274b`
- Diff size: 8 files / +1,581 / -34

## 1. 問題の整理

CodeMirror の `autocompletion` は、`override` を指定すると `languageDataAt('autocomplete')` を自動では使わない。既存実装は markdown が登録した HTML タグ補完ソースに委譲していたが、このソースはフェンス内で `null` を返す。さらに `codeLanguages` によるネスト言語のサポートは遅延ロードであり、初回補完時点では `languageDataAt` に現れない。結果として HTML / JS / CSS 以外の言語では候補が出なかった。

## 2. 補完の流れ（`code-block-completion.ts`）

1. `fencedCodeAt(state, pos)` でフェンス／インデントコードブロックと info 文字列を取得。
2. フェンス内でなければ `null`（emoji / slash command に処理を渡す）。
3. 現在位置に登録済みの `autocomplete` ソースがあれば実行。
   - markdown が常に登録する HTML タグ補完はフェンス内で `null` を返すため、結果が空なら 4 へフォールバック。
4. `resolveCodeLanguage(info)` → `LanguageDescription.matchLanguageName(..., fuzzy=false)` で対象言語を特定。
5. `description.load()` で `LanguageSupport` を取得し、probe 用 `EditorState` からその言語の `autocomplete` ソースだけを抽出。
6. 抽出したソースを実行し、複数結果は `from` が一致する場合のみマージしてフィルタを維持。

`LanguageDescription` / 補完ソースは `Map` でキャッシュし、`preloadFenceLanguageSupports` が初期化時とドキュメント変更時にフェンス言語を先読みする。

## 3. 独自辞書（`code-block-keywords.ts`）

- 対象: JSON / Rust / Java / C / C++ / PHP / YAML / TOML / Dockerfile / GraphQL / LaTeX / Swift / Mermaid
- `LANGUAGE_SPECS` にキーワード・型・定数・スニペットを宣言し、初回利用時に `Completion[]` へコンパイル。
- `snippetCompletion` でテンプレート挿入、重複ラベルはスニペット優先で排除。
- `codeKeywordCompletionSource` はフェンス内かつ対象言語のときだけ候補を返し、comment / string / regexp ノード内では `null`。

## 4. 配線（`useCodeMirror.ts`）

- `autocompletion.override` に `languageCompletionSource` → `codeKeywordCompletionSource` → emoji → slash の順で登録。
- 初期化時と `docChanged` 時に `preloadFenceLanguageSupports` を呼び、初回補完の待ち時間を短縮。

## 5. テスト

- `code-block-completion.test.ts`: フェンス判定、info 文字列、配列データ、登録済みソース優先、空結果フォールバック（Go）、複数ソースのフィルタ維持、Python / TypeScript の組み込み補完。
- `code-block-keywords.test.ts`: Java / Rust / C / Dockerfile / LaTeX / JSON、フェンス外・未知言語・言語なし、文字列内除外。
- Storybook: `CodeBlockCompletion`（Python → `print`）と `CodeBlockKeywordCompletion`（Java → `public`）。

## 6. レビューで見てほしい点

- 登録済みソース優先＋空結果フォールバックの条件が、HTML/JS/CSS の重複を生まないか。
- `mergeResults` の `filter` 維持条件（`from` 一致かつ明示的な `filter: false` がない場合）。
- `preloadFenceLanguageSupports` を毎回のドキュメント変更で呼ぶコスト（キャッシュ前提）。
- 独自辞書の言語 ID が `resolveCodeLanguage` の返す ID と一致しているか。
