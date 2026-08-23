# Gemoji shortcode completion in CodeMirror editor

## Summary

Markdownエディタ(CodeMirror 6)で `:` 入力をトリガーにgemojiショートコード(`:smile:` 等)の補完候補を表示・確定できるようにする。併せて、既に追加されたプレビュー側のremark-gemoji変換について、依存宣言の欠落とプラグイン配置の問題を修正する。

## Background and problem

### Current state

- エディタは CodeMirror 6(`src/renderer/src/hooks/useCodeMirror.ts`)。補完機能はない。
- 絵文字を入力するには Unicode を直接ペーストするか、ショートコード名を暗記して手入力する必要がある。
- プレビューは `Preview.tsx` の unified パイプライン。コミット `4eb50e8` で `remark-gemoji` の import と `.use(remarkGemoji)` が追加されたが、以下の問題を抱える:
  - **依存未宣言**: package.json / pnpm-lock.yaml に `remark-gemoji` が存在しない(node_modules には過去の残骸があるだけ)。クリーンインストールするとビルドが壊れる。
  - **プラグイン配置ミス**: `.use(remarkGemoji)` が `remarkRehype` より後ろ(hast上)にあり、インラインコード `` `code :smile:` `` 内まで絵文字変換される(mdast の `inlineCode` ノードは hast では `text` ノードになるため)。

### Desired state

- `:` を入力すると補完ポップアップが開き、短い入力で絵文字ショートコードに素早く確定できる。
- プレビューでは本文中のショートコードが絵文字として表示され、インラインコード・コードブロック内はリテラルのまま保護される。
- 依存関係が正しく宣言され、クリーンインストールでも動作する。

## Requirements

### Functional requirements

- [ ] エディタに `@codemirror/autocomplete` 拡張を導入し、`useCodeMirror.ts` の extensions へ登録する
- [ ] `:` 入力で補完ポップアップを起動する(↑↓移動 / Enter・TAB確定 / Esc閉じる / クリック選択)
- [ ] 候補データは `gemoji` パッケージ(既にストアに存在、~1,870種)を使用し、各絵文字の alias(別名)を個別候補として登録する
- [ ] 絞り込みは shortcode 名の前方一致 + 部分一致(case-insensitive)
- [ ] 確定時、入力中の `:xxx`(`:` 起点からカーソルまで)を完全なショートコード `:xxx:` に置換する
- [ ] ポップアップ候補には絵文字アイコンとショートコード名を表示する
- [ ] コードブロック・インラインコード内でも補完を有効にする(文脈判定を行わない)
- [ ] プレビューの `.use(remarkGemoji)` を `remarkRehype` より前に移動する(インラインコード内の誤変換修正)
- [ ] `gemoji`, `remark-gemoji`, `@codemirror/autocomplete` を package.json へ明示的に宣言する
- [ ] Editor ストーリーにインタラクションテストを追加する(`:`入力 → ポップアップ表示 → 確定 → doc 反映)

### Non-functional requirements

- [ ] 補完ポップアップはダーク/ライト両テーマの CSS 変数(`--app-*`)に追従し、a11y 違反を新規に増やさない
- [ ] 補完データは静的 bundle を許容する(gemoji データ ~200KB 弱、現 renderer bundle 2MB 超に対し相対的影響は小さい)。遅延読込は実装計画での判断に委ねる
- [ ] 補完操作はキーボードのみで完結する(a11y)

## Acceptance criteria

- [ ] Given エディタに `:thum` まで入力した状態, when 文字を追加する, then thumbsup / thumbsdown 等の該当候補がポップアップに表示され絞り込まれる
- [ ] Given ポップアップ表示中, when Enter を押す, then エディタのテキストが `:thumbsup:` に置換され、プレビューで 👍 が表示される
- [ ] Given `12:30` のような時刻表記を含む文書, when プレビュー表示する, then 誤変換されない
- [ ] Given インラインコード `` `:smile:` `` を含む文書, when プレビュー表示する, then ショートコードがリテラルのまま表示される
- [ ] Given 既存ノート(本機能以前の内容), when 開いて編集する, then 従来動作に影響しない
- [ ] 全 Storybook ストーリーテストが通過し、a11y 違反の新規増加がない
- [ ] クリーンな環境で `pnpm install && pnpm run build` が成功する

## User stories

1. As a note writer, I want to type `:` and pick an emoji from suggestions, so that I can insert emojis without memorizing or looking up shortcode names.
2. As a note reader, I want shortcodes in the preview rendered as actual emoji, so that documents look expressive while the source stays readable.
3. As a developer writing code blocks, I want shortcodes inside code spans left as-is, so that my code examples are not mangled.

## Constraints

### In scope

- CodeMirror エディタへのショートコード補完機能
- プレビュー remark-gemoji 統合の修正(依存宣言 + プラグイン順序)
- 関連依存の package.json 追加

### Out of scope

- 最近使った絵文字の履歴(recents)
- skin tone バリアント(`:wave_tone1-5:` 等)
- マウス用絵文字ピッカー GUI
- カスタムショートコード登録
- UI 多言語化(英語文字列のまま)

## Impact

| Target                                                   | Impact                       | Severity |
| -------------------------------------------------------- | ---------------------------- | -------- |
| `src/renderer/src/hooks/useCodeMirror.ts`                | autocompletion 拡張の追加    | medium   |
| `src/renderer/src/lib/`(新規)                            | 絵文字補完ソース構築ロジック | low      |
| `src/renderer/src/components/editor/Preview/Preview.tsx` | `.use(remarkGemoji)` の移動  | low      |
| `package.json` / `pnpm-lock.yaml`                        | 3 依存の明示的追加           | low      |
| `editor-theme.ts` または新規 CSS                         | ポップアップのテーマ調整     | low      |

## Dependencies

- `@codemirror/autocomplete` ^6.20(lang-markdown 経由でトランジティブに存在 → 明示化が必要)
- `remark-gemoji` ^8.0(store に存在するが未宣言 → 明示的追加が必要)
- `gemoji` ^8.1(データパッケージ、store に存在)

## Research findings

### Codebase analysis

- `useCodeMirror.ts:52-74`: extensions 配列を構築。autocomplete 未導入。
- `Preview.tsx`: コミット `4eb50e8`(2026-08-23)で `.use(remarkGemoji)` が `rehypeSanitize` 後に追加済み。
- `pnpm why` / lockfile 調査: `remark-gemoji@8.0.0`・`gemoji@8.1.0` は store に存在するが package.json/pnpm-lock.yaml には未記録(node_modules の残骸のみ)。`@codemirror/autocomplete@6.20.3` は lang-markdown の依存としてトランジティブに存在。

### Best practices

- remark プラグインは mdast 上で動かすのが原則。`remark-rehype` 以降(hast)に適用すると `text` ノード形状が同一のため一見動くが、`inlineCode` → `code > text` 化によりコード内まで変換されてしまう(下表で実証)。
- CodeMirror 補完は `autocompletion({override: [...]})` または個別 CompletionSource を extensions に足すのが標準。`activateOnTyping` 既定動作で `:` 入力後に自動起動する。

### Alternatives considered and trade-offs

| Option                             | Pros                            | Cons                       | Adopted |
| ---------------------------------- | ------------------------------- | -------------------------- | ------- |
| 挿入形式: ショートコード `:smile:` | GitHub 互換、ソース/diff 可読性 | プレビュー変換が必要       | ✅      |
| 挿入形式: Unicode 直接 😀          | プレビュー変換不要              | ソース可読性低下           | ❌      |
| 挿入形式: 設定で切替               | 柔軟                            | MVP としては過剰           | ❌      |
| マッチング: 前方+部分一致          | 予測可能で十分便利              | -                          | ✅      |
| マッチング: fuzzy                  | 高ヒット率                      | ノイズ・複雑化             | ❌      |
| 適用範囲: コード内も有効           | シンプル                        | コード内で補完が出る(害小) | ✅      |
| 適用範囲: syntax tree で無効化     | 正確                            | 実装複雑化                 | ❌      |

### 実測による検証(unified パイプライン、2026-08-23)

| 配置                       | 本文 `:smile:` | 時刻 `12:30` | インラインコード `` `:smile:` `` |
| -------------------------- | -------------- | ------------ | -------------------------------- |
| A: 現状(rehypeSanitize 後) | 😄 変換        | 保護         | **誤変換される**                 |
| B: 推奨(remarkRehype 前)   | 😄 変換        | 保護         | リテラル保持                     |

## Security considerations

- rehype-sanitize 通過後のテキストノードに絵文字を挿入するだけで、HTML 注入やスクリプト実行の経路はない。
- 補完データはバンドル同梱の静的データであり外部入力を扱わない。

## Open questions

なし(全て解決済み)

## References

- https://github.com/github/gemoji (絵文字データパッケージ)
- https://github.com/remarkjs/remark-gemoji
- https://codemirror.net/docs/ref/#autocomplete
