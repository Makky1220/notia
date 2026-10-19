# Walkthrough: 言語アイコンを simple-icons ロゴに置き換え（背景チップ・ラベルなし）

- Date: 2026-10-19
- Plan: `docs/plans/active/2026-10-14-code-block-language-support.md`
- Author: big-pickle（opencode）
- Diff: `origin/main...HEAD`（24 files / +505 −246。うち約250行は既存 oxfmt ドリフト整形の
  `docs/` 配下の再フォーマットで、挙動変更なし）

## What changed

プレビュー（split 右ペイン）のコードブロック・ヘッダー表示を「色付きチップ + 言語名ラベル」から
「simple-icons のブランドロゴ単体（テーマテキスト色を20%黒に寄せた色）」へ変更。
言語ごとの色データとコントラスト判定関数は不要になり削除。

## Key files to read first

1. `src/renderer/src/lib/language-icons.ts` — 言語 id → `si*` named import のマップ31件と
   フォールバック方針（`shell` が石油会社ロゴのため不使用など）のコメント
2. `src/renderer/src/components/editor/CodeBlock/LanguageBadge.tsx` — 描画本体。
   ロゴ / モノグラム分岐、`color-mix` クラス、`<title>` と `sr-only` での言語名提供
3. `src/renderer/src/lib/code-language.ts` — `color` フィールド削除後の表示メタ
   （`id` / `label` / `mono` / `known`）
4. `src/renderer/src/lib/language-icons.test.ts` — マップの契約テスト
5. `README.md` と計画 doc（2026-10-19 の3つの追記）— 意思決定の履歴

## Main control flow

`CodeBlock`（本体は未変更）が `resolveCodeLanguage(lang)` を得てヘッダーに
`<LanguageBadge language={...} />` を描画 → `languageIcon(language.id)` が hit すれば
svg ロゴ（`viewBox="0 0 24 24"` + `fill="currentColor"`、16×16）、miss ならモノグラム文字。
色は Tailwind の arbitrary value `text-[color-mix(in_srgb,var(--app-text-primary)_80%,#000)]`
が担い、テーマ切替は CSS 変数経由で自動追従する。

## Risky code paths

- **テーマ依存のコントラスト**: ロゴは非テキスト基準 3:1 だが、同梱以外のテーマでも
  `--app-text-primary` とコードブロック背景の比が担保される前提（同梱9テーマは
  3.24:1 以上を数値検証済み）。
- **`color-mix` 非対応環境**: `@supports` ガードで色指定が落ち、継承色になる。
- **Tailwind の arbitrary value**: クラス名が長く自動検出から外れると色が付かない。
  ビルド出力 CSS に実物が存在することを grep で確認済み。
- **lockfile の `latest` タグ**: vitest / playwright のパッチ更新が混入している。

## What a human reviewer should pay special attention to

- ラベル廃止で言語名が見える場所を `<title>`（ロゴ）と `title` + `sr-only`（モノグラム）に
  移した妥当性
- `code-language.ts` から `color` / `NEUTRAL_BADGE_COLOR` / `badgeTextColor` を完全削除した
  点（後方互換の利用者はいないか）
- `simple-icons` を devDependencies に置き、31アイコンのみ named import する構成が
  配布物に影響しないこと（electron-builder は devDeps 除外、bundle +48KB はレンダラ側）

## Known limitations

- Electron アプリ本体での目視確認は未実施（Storybook + Playwright 実描画で代替）
- ロゴの無い言語（Java / C# / Shell / SQL / INI / Diff / 未知言語）はモノグラムのまま
  ブランドロゴが付かない（simple-icons に該当ブランドが無いため）
