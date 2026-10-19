# コードブロックの言語別アイコン表示と言語別補完

- Status: Draft
- Owner: opencode
- Date: 2026-10-14
- Related request: 「コードブロックで言語別でアイコンを表示する機能とコードブロック内で言語別の補完機能を作りたい」
- Related issue: N/A
- Type: feat
- Branch: t3code/81688a69

## Objective

2 つの小さな開発者体験 (DX) 機能を追加する。

1. **言語別アイコン表示**: レンダリングされたフェンス付きコードブロックに、言語ごとの
   色付きバッジ + 言語名をヘッダー行として表示する。
2. **言語別補完**: エディタでフェンス付きコードブロック内を編集するとき、そのブロックの
   言語に対応した入力補完 (例: html フェンス内のタグ名、css フェンス内のプロパティ名) を
   表示する。

どちらも既存の Preview 描画 (`CodeBlock.tsx`) と CodeMirror エディタ
(`useCodeMirror.ts`) を土台に、新規依存を増やさずに実装する。

## Scope

### A. 言語別アイコン表示 (Preview)

- 純関数モジュール `code-language.ts` を追加し、フェンス情報文字列 (`js`, `ts`, `python`…)
  を `{ id, label, color, known }` に正規化する。エイリアス (js/javascript、py/python、
  sh/bash/zsh/shell、yml/yaml など) を吸収し、未知の言語は生の文字列をラベルにした
  ニュートラル色の汎用バッジにする。空文字/未指定は `null`。
- `LanguageBadge` プレゼンテーショナルコンポーネントを追加 (色付き角丸バッジ + 言語名)。
- `CodeBlock.tsx` を拡張し、言語が判別できるフェンスのときだけヘッダー行
  (バッジ + 言語名) を出す。インラインコードと `mermaid` の扱いは現状維持。
- `CodeBlock.stories.tsx` にヘッダーあり/なし・未知言語のストーリーを追加。

### B. 言語別補完 (Editor)

- 純関数モジュール `code-block-completion.ts` を追加:
  - `isInsideFencedCode(state, pos)`: `syntaxTree` をたどりカーソルが `FencedCode` /
    `CodeBlock` 内かを判定する (テスト可能な純関数)。
  - `languageCompletionSource`: `context.state.languageDataAt('autocomplete', context.pos)`
    が返す言語提供の補完ソースに委譲する `CompletionSource`。
- `useCodeMirror.ts` の `autocompletion({ override: [...] })` に
  `languageCompletionSource` を **先頭** で加える。既存の絵文字 / スラッシュ補完ソースは
  そのまま残す (コードブロック外の挙動は不変)。
- `markdown({ codeLanguages: languages })` は現状維持 (ネスト言語の `autocomplete`
  データを有効にするために必要)。

## Non-goals

- エディタのライブプレビュー (`live-preview.ts`) へのアイコン描画。
  ライブプレビューはフェンス付きコードブロックを装飾しない現行仕様のため対象外。
- 新しいアイコン依存 (iconify / simple-icons 等) の追加。ブランドロゴではなく自前バッジ。
  （2026-10-18: ユーザー選択により simple-icons を追加 → 上記 Design decisions 参照）
- 言語パッケージが組み込み補完を持たない言語 (JavaScript / TypeScript / Python / JSON 等)
  への独自キーワード辞書の追加。将来の拡張点としてのみ言及する。
- 補完候補の fuzzy マッチ、最近使ったスニペット、コードブロック内のスニペット展開。
- コードブロックのシンタックスハイライト色 (`editorHighlightStyle`) の変更。
- コピー用ボタン等、ヘッダーの追加アクション。

## Assumptions

- `@codemirror/language-data` は直接依存として宣言済みで、`@codemirror/lang-html` /
  `lang-css` / `lang-javascript` / `lang-python` / `lang-json` 等を推移的に同梱している
  (`pnpm-lock.yaml:4581` 以降で確認済み)。
- CodeMirror のネスト言語では、その言語の `autocomplete` データ
  (`htmlLanguage.data.of({ autocomplete: htmlCompletionSource })` 等) が
  `languageDataAt('autocomplete', pos)` 経由で取得できる。したがって
  `autocompletion({ override })` を使っていても、委譲ソース経由で言語補完を復活できる。
- この方式が実測で機能しない場合の代替は「リスクと緩和」に記載 (組み込みソースを明示 import
  してフェンス言語でマップする)。
- アイコンの色はブランド近似の固定 hex とし、テーマ (`--app-*`) には依存しない
  (バッジは常に白文字/単色でコントラストを確保する)。
- 作業は現在の T3 スレッド worktree (`t3code/81688a69`) をタスク worktree として使う
  (ユーザー選択)。ralph の `ensure` によるネスト worktree は作らない。

## Affected areas

| File                                                                    | 変更内容                             |
| ----------------------------------------------------------------------- | ------------------------------------ |
| `src/renderer/src/lib/code-language.ts` (新規)                          | 言語情報 → 表示メタの純関数マップ    |
| `src/renderer/src/lib/code-language.test.ts` (新規)                     | 上記の単体テスト                     |
| `src/renderer/src/lib/code-block-completion.ts` (新規)                  | フェンス判定 + 委譲補完ソース        |
| `src/renderer/src/lib/code-block-completion.test.ts` (新規)             | 上記の単体テスト                     |
| `src/renderer/src/components/editor/CodeBlock/LanguageBadge.tsx` (新規) | 色付きバッジ + 言語名                |
| `src/renderer/src/components/editor/CodeBlock/CodeBlock.tsx`            | ヘッダー行の追加、lang 正規表現拡張  |
| `src/renderer/src/components/editor/CodeBlock/CodeBlock.stories.tsx`    | ストーリー追加                       |
| `src/renderer/src/hooks/useCodeMirror.ts`                               | 委譲補完ソースの配線                 |
| `src/renderer/src/components/editor/Editor/Editor.stories.tsx`          | コードブロック補完のインタラクション |
| `README.md`                                                             | Editor セクションに 2 機能を追記     |

## Design decisions

- **アイコン提供方法**: 依存を追加せず、言語ごとの色 + モノグラムの自前バッジにする。
  ユーザー選択。バンドル増ゼロ・決定的・テスト容易を優先。ブランドロゴは使わない。
  → **2026-10-18 変更**: ユーザー選択により simple-icons（devDependencies）のブランドロゴ
  シルエットに置き換え。塗り色は既存のブランド近似 hex + `badgeTextColor` をそのまま流用し、
  ロゴの無い言語（Java / C# / Shell / SQL など）は従来どおりモノグラムでフォールバック。
  詳細は `src/renderer/src/lib/language-icons.ts` を参照。
  → **2026-10-19 追記**: ユーザー選択により言語ごとのブランド色をやめ、全バッジを単色
  (`LANGUAGE_BADGE_COLOR = '#5b6470'`) に統一。`LanguageSpec.color` は削除し、チップ色は
  バッジ側の定数、中のロゴ / モノグラムは `badgeTextColor` が白（同色で 5.99:1）を返す。
  → **2026-10-19 追記2**: ユーザー選択により**背景チップと言語名ラベルを廃止**し、
  アイコン単体表示に変更。ロゴ / モノグラムはテーマのプライマリテキスト色
  (`text-app-text-primary`、同梱9テーマでコードブロック背景に対し 4.86:1 以上を実測) で描画し、
  言語名は `<title>`（ツールチップ / スクリーンリーダー）と `sr-only` に移設。
  チップ前提の `LANGUAGE_BADGE_COLOR` / `badgeTextColor` は未使用のため削除。
  → **2026-10-19 追記3**: ユーザー要望でロゴを「もう少し暗め」に。ロゴの色を
  `color-mix(in srgb, var(--app-text-primary) 80%, #000)` に変更（例: ダークデフォルト
  `#f5f5f7` → `#c4c4c6`、ライトは `#1d1d1f` → `#171719`）。ロゴは非テキストなので 3:1 基準で
  同梱9テーマ中 3.24:1（solarized-dark）以上を確認。モノグラムはテキストのため
  満亮度の `text-app-text-primary` のまま（4.86:1 以上）。
- **バッジの表示形式**: アイコン + 言語名ラベル (ヘッダー行)。ユーザー選択。
- **補完データ源**: CodeMirror 言語パッケージが持つ組み込み補完に委譲する
  (`languageDataAt('autocomplete', pos)`)。ユーザー選択。HTML / CSS など
  パッケージが補完を同梱する言語が即座に対象になる。
- **override との共存**: `autocompletion({ override })` は言語提供ソースを無効化するため、
  委譲ソースを override 配列の先頭に置いて言語補完を明示的に呼び戻す。
  (override を外して `markdownLanguage.data.of` に絵文字/スラッシュを移す案は、
  既存の絵文字ストーリー挙動を変えるリスクがあるため不採用。)
- **作業 worktree**: 現在の T3 worktree を採用 (ユーザー選択)。ralph `ensure` は実行しない。
- Critical forks: 上記で解決済み (追加なし)。

## Acceptance criteria

- [ ] Preview / split 右ペインで `ts` などのフェンス付きコードブロックに、
      色付き言語バッジ + 言語名 (例: TypeScript) のヘッダーが表示される。
- [ ] 言語情報のないフェンス、インラインコードではヘッダーを出さない (現状維持)。
- [ ] 未知の言語 (例: `foobar`) は生ラベル + ニュートラル色の汎用バッジを出す。
- [ ] `mermaid` ブロックは現状どおり図として描画され、ヘッダーは付かない。
- [ ] エディタで html フェンス内のタグ名補完、css フェンス内のプロパティ補完が
      表示される (少なくとも 1 言語で実測)。
- [ ] コードブロック外での絵文字 (`:thu` → `:thumbsup:`) / スラッシュ補完が
      従来どおり動作する。
- [ ] `pnpm run lint` / `typecheck` / `format:check` / `test` が通る。
- [ ] `pnpm run build-storybook` が通り、新規ストーリーのインタラクションテストが通る。
- [ ] `pnpm run build` が通る。

## Implementation outline

1. `code-language.ts` + 単体テスト (正規化・エイリアス・未知/空フォールバック)。
2. `LanguageBadge.tsx` + `CodeBlock.tsx` のヘッダー行 + ストーリー追加。
3. `code-block-completion.ts` (フェンス判定 + 委譲ソース) + 単体テスト。
4. `useCodeMirror.ts` に委譲ソースを配線し、`Editor.stories.tsx` に
   コードブロック補完のインタラクションテストを追加。
5. README の Editor セクション更新。
6. self-review → verify → test。

## Verify plan

- Static analysis checks: `./scripts/run-verify.sh` (lint + typecheck)、
  `pnpm run format:check`。
- Spec compliance criteria to confirm: 上記 acceptance criteria を Preview / Editor で目視 +
  ストーリーで確認。`languageDataAt` 委譲がフェンス内で実際に候補を返すか実測する。
- Documentation drift to check: `README.md` の Editor 節 (補完対象・アイコン仕様)、
  `docs/specs/2026-08-23-gemoji-shortcode-completion.md` の「コード内も補完」記述との整合。
- Evidence to capture: verify ログ、Preview のスクリーンショット、Editor 補完ポップアップの
  スクリーンショット、Storybook ビルド結果。

## Test plan

- Unit tests:
  - `code-language.test.ts`: エイリアス正規化 (`js`/`ts`/`py`/`sh`/`yml`)、未知言語、
    空文字、大文字小文字。
  - `code-block-completion.test.ts`: `isInsideFencedCode` がフェンス内で true、
    フェンス外 / インラインコードで false。`languageCompletionSource` が登録済みの
    `autocomplete` データに委譲して結果を返す (スタブ言語データを
    `EditorState.languageData` に登録して検証)。
- Integration tests: Storybook のインタラクションテスト
  (`storybook` プロジェクト、`pnpm run test` 対象外) で `:thu` → 候補表示 (既存) と、
  フェンス内での補完候補表示を追加。
- Regression tests: 既存の絵文字補完ストーリー、ライブプレビューストーリー、
  `live-preview.test.ts` が引き続き通ること。
- Edge cases: 言語情報なし / 未知言語 / 大文字 (`JS`) / `language-c++` 形式 /
  ネストしたフェンス / mermaid。
- Evidence to capture: `pnpm run test` ログ、Storybook 実行ログ。

## Risks and mitigations

- **リスク**: `languageDataAt('autocomplete', pos)` がネスト言語の補完を返さない
  (パッケージ実装差)。→ 実測を verify で必須化。返らない場合は `htmlCompletionSource` /
  `cssCompletionSource` を `@codemirror/lang-html` / `lang-css` から明示 import し、
  フェンス言語文字列でマップする代替に切り替える (この場合のみ推移依存の直接 import が
  必要になるため、依存宣言の要否を再確認する)。
- **リスク**: 委譲ソースを先頭に置くことで、コードブロック外で言語補完が
  絵文字/スラッシュより優先され挙動が変わる。→ 委譲ソースは登録済み言語データが無ければ
  `null` を返すため、通常の markdown テキストでは影響しない。ストーリーで回帰確認する。
- **リスク**: バッジの固定色がダーク/ライトでコントラスト不足。→ 白文字 + 十分に濃い
  ブランド近似色に限定し、Storybook a11y アドオンで新規違反が出ないことを確認する。
- **リスク**: `lang` 正規表現の拡張で `language-` 以外のクラスを誤検出。→ `language-`
  プレフィックス必須のまま、文字クラスのみ `[\w+#.-]+` に広げる。
- **リスク**: アイコン対象が Preview のみで、ライブプレビューでは出ないという期待差。
  → Non-goals に明記し、README にも Preview 機能として記載する。

## Rollout or rollback notes

- 変更はレンダラー (フロント) のみ。データ・IPC・スキーマ変更なし。
- スライス単位でコミットし、問題時は当該コミットを revert 可能。
- 補完は言語データが無い環境で自動的に無効 (no-op) になるため段階的影響なし。

## Open questions

- 対象言語セットに独自キーワード辞書 (JS/TS/Python/JSON) を将来追加するかは本計画では
  未着手。必要になれば別タスクで検討する。

## Progress checklist

- [x] Plan reviewed
- [x] Branch created
- [x] Implementation started
- [x] Review artifact created
- [x] Verification artifact created
- [x] Test artifact created
- [ ] PR created
