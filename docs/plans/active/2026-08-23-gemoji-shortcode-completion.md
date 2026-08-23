# gemoji-shortcode-completion

- Status: Draft
- Owner: Claude Code
- Date: 2026-08-23
- Related request: codemirrorでremark-gemojiの補完を行う機能を作って欲しい (spec: `docs/specs/2026-08-23-gemoji-shortcode-completion.md`)
- Related issue: N/A
- Type: feat
- Branch: docs/spec-gemoji-shortcode-completion

## Objective

Markdownエディタ(CodeMirror 6)で `:` 入力をトリガーにgemojiショートコード(`:smile:` 等)を補完・確定できるようにする。併せて、既に main へ入ったプレビュー側 remark-gemoji 統合の欠陥(依存未宣言、プラグイン配置ミスによるインラインコード内誤変換)を修正する。

## Scope

- `@codemirror/autocomplete` を使ったショートコード補完(gemoji データ、前方+部分一致、alias 個別候補)
- 補完ポップアップのテーマ調整(ダーク/ライト両対応)
- プレビュー `.use(remarkGemoji)` の `remarkRehype` 前への移動
- `remark-gemoji`, `gemoji`, `@codemirror/autocomplete` の package.json 明示的追加
- Editor ストーリーへの補完インタラクションテスト追加

## Non-goals

- 最近使った絵文字の履歴(recents)
- skin tone バリアント
- マウス用絵文字ピッカー GUI
- カスタムショートコード登録
- UI 多言語化
- コードブロック内での補完無効化(文脈判定)

## Assumptions

- 補完データは `gemoji` パッケージの静的 import で十分(bundle 増加 ~200KB 弱は許容)
- ポップアップ UX は @codemirror/autocomplete 標準(↑↓ / Enter・TAB / Esc / クリック)
- アプリ内で CodeMirror エディタは MarkdownEditor のみであり、補完はそのエディタ限定

## Affected areas

| Target                                                              | Change                       |
| ------------------------------------------------------------------- | ---------------------------- |
| `package.json` / `pnpm-lock.yaml`                                   | 3 依存の明示的追加           |
| `src/renderer/src/components/editor/Preview/Preview.tsx`            | `.use(remarkGemoji)` 移動    |
| `src/renderer/src/lib/`(新規)                                       | 絵文字補完ソース構築ロジック |
| `src/renderer/src/hooks/useCodeMirror.ts`                           | autocompletion 拡張登録      |
| `src/renderer/src/components/editor/editor-theme.ts`(または新規CSS) | ポップアップテーマ           |
| `src/renderer/src/components/editor/Editor/Editor.stories.tsx`      | インタラクションテスト       |

## Design decisions

Critical forks: None

(spec で解決済み: 挿入=ショートコード、マッチング=前方+部分一致、適用範囲=全箇所、データ=gemoji 静的利用。残余の実装選択—static/dynamic import、override vs 単独ソース登録等—はすべて可逆的かつ合理的デフォルトでカバーされるため critical fork とみなさない)

### Deviations

- `implementer` サブエージェントがこの実行環境に未登録のため、スライスはインライン実装へフォールバック(/work 契約 b 条項)。
- ベースに含まれる ralph ハーネス採用コミット(90469e2)が oxfmt 未適用のままだったため、スライス前に専用コミット `chore: apply oxfmt to ralph adoption files`(b6942cb)で整形。commit-msg-guard の許可 type 一覧に `style` が無く AGENTS.md と不整合(要 harness 整備、tech-debt 記録予定)。
- ブランチは spec ハンドオフのワークツリーを採用するため `docs/spec-gemoji-shortcode-completion` を使用(branch-name.sh 由来の `feat/gemoji-shortcode-completion` は不使用)。

## Acceptance criteria

spec の受け入れ基準を引き継ぐ:

- [x] `:thum` 入力で thumbsup 等が候補表示・絞り込みされる(E2E: EmojiCompletion ストーリーで確認)
- [x] Enter 確定でテキストが `:thumbsup:` に置換され、プレビューで 👍 表示される(play 関数+Gemoji Shortcodes ストーリーで確認)
- [x] `12:30` 等の時刻表記はプレビューで誤変換されない(Gemoji Shortcodes ストーリーで本文一致を表明)
- [x] インラインコード `` `:smile:` `` はプレビューでリテラル保持される(`p code` が `:wink:` を保持)
- [x] 既存ノートの編集動作に影響しない(既存全ストーリー回帰通過、プラグイン順序変更はショートコード変換のみ影響)
- [x] 全 Storybook ストーリーテスト通過、a11y 違反の新規増加なし(62/62 passed)
- [x] クリーンインストール(`pnpm install`)後も `pnpm run build` が成功する(worktree で node_modules 新規作成後に build 成功)

## Implementation outline

1. **依存修正スライス**: `pnpm add @codemirror/autocomplete remark-gemoji gemoji` で package.json/lockfile を正す(main 現状はクリーンインストールで壊れる状態)。Preview.tsx の `.use(remarkGemoji)` を `remarkRehype` 前へ移動。
2. **補完ソーススライス**: `lib/emoji-completion.ts` 新規。gemoji データから alias ごとの候補(絵文字文字 + shortcode 名 + ラベル)を構築し、`:` 起点の word に対する match/apply を実装する CompletionSource を返す。
3. **配線スライス**: useCodeMirror の extensions へ autocomplete を追加。editor-theme に tooltip スタイル(`--app-*` 変数)を追加。
4. **テストスライス**: Editor ストーリーに play 関数で「`:thu` 入力 → ポップアップ表示 → Enter → doc 反映」のインタラクションテストを追加。Preview 変換の回帰確認ストーリーアサーション。

各スライス後に lint / format / typecheck / 対象ストーリーテストを実行して緑を維持する。

## Verify plan

- Static analysis checks: `pnpm run lint`, `pnpm run format:check`, `npx tsc --noEmit -p tsconfig.web.json --composite false`, `pnpm run build`
- Spec compliance criteria to confirm: 上記 Acceptance criteria 全項目(実機 Electron での置換+プレビュー表示を目視/E2E で確認)
- Documentation drift to check: AGENTS.md コマンド変更の有無(予定なし)、README 等の機能記述との不整合
- Evidence to capture: 各チェックの出力、Storybook テスト結果、(実施した場合)Electron E2E の計測値を `docs/reports/` へ

## Test plan

- Unit tests: 補完ソースの match(前方一致/部分一致/大文字小文字混在/alias 展開)と apply(`:` からカーソルまでの置換、閉じ `:` 付与)
- Integration tests: unified パイプラインでの gemoji 変換(本文変換、インラインコード保護、時刻表記保護)
- Regression tests: 全 Storybook ストーリー(vitest browser mode)が通過すること
- Edge cases: 文頭の `:`、複数 `:`(`::smi`)、`:` 直後の非 ASCII、空フィルタ時の候補数上限、コードブロック内入力(仕様上補完有効)
- Evidence to capture: テスト実行ログ、失敗時の再現手順

## Risks and mitigations

| Risk                                                                                                | Impact                         | Mitigation                                                  |
| --------------------------------------------------------------------------------------------------- | ------------------------------ | ----------------------------------------------------------- |
| bundle サイズ増(~200KB)                                                                             | 起動時間わずかに増加           | 許容を明記。将来 dynamic import 化は別課題                  |
| プラグイン移動により既存ノートの見え方が変わる(インラインコード内ショートコードが絵文字→リテラルへ) | 表示修正(バグ修正として意図的) | PR 説明に明記                                               |
| main が既にクリーンインストール破損状態                                                             | 他開発者の環境構築失敗         | スライス1を最優先で修正                                     |
| ポップアップのテーマ不整合/z-index 問題                                                             | UI 品質低下                    | editor-theme で変数指定し Story で目視確認                  |
| 候補数が多く入力中のパフォーマンス低下                                                              | 体験劣化                       | CM 標準の maxRenderedOptions とフィルタで抑制、必要なら計測 |

## Rollout or rollback notes

- 単一機能ブランチのため revert で完全ロールバック可能。マイグレーションやデータ互換性の問題なし。

## Open questions

なし

## Progress checklist

- [x] Plan reviewed
- [x] Branch created (docs/spec-gemoji-shortcode-completion)
- [x] Implementation started(スライス1〜4 完了、コミット 3d69b38 / 56198b3 / 8c40d21 / 14e5478)
- [x] Review artifact created(docs/reports/self-review-2026-08-23-gemoji-shortcode-completion.md)
- [x] Verification artifact created(docs/reports/verify-2026-08-23-gemoji-shortcode-completion.md)
- [x] Test artifact created(docs/reports/test-2026-08-23-gemoji-shortcode-completion.md)
- [ ] PR created
