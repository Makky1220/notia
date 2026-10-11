# Cross-review re-review: 単一パッケージ化リファクタの指摘対応（c4f548d → 26957ea）

- 記録日: 2026-10-11
- 種別: cross-review 再レビュー（read-only。本レポートのみが成果物）
- 対象レンジ: `git diff c4f548d..26957ea`（`26957ea` = `fix: address single-package cross-review findings`）
- ベースレビュー: `docs/reports/cross-review-2026-10-11-single-package.md`（所見 M1 / L1–L4）
- 依頼: TASK `t-rereview-single-package`（FROM `lead`）
- 方針: コードは変更していない。作業ツリーに変更を残していない。

## 再レビューで独立に実行した検証

| 検証                                   | 方法                                                                              | 結果                                                                                |
| -------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `pnpm run typecheck`                   | 実行                                                                              | PASS                                                                                |
| `pnpm run lint`                        | 実行                                                                              | exit 0（`react/set-state-in-effect` 等の既存 warning のみ）                         |
| `pnpm run test`                        | 実行                                                                              | PASS — 18 files / 236 tests（+1 file / +5 tests）                                   |
| M1 同梱範囲                            | app-builder-lib の `FileMatcher` を実 yml で構成し、repo を走査して擬似パッケージ | base 4329 ファイル → head 546 ファイル（`out` / `package.json` / `resources` のみ） |
| L1 root 判定                           | 一時 git 作業ツリーで `has_project_marker` / `nearest_project_root` を実行        | data-only manifest は root にならず `.` に解決                                      |
| M1（node_modules / build / storybook） | 実行せず lead 検証（`electron-builder --dir`）を採用                              | `app.asar` top-level = node_modules / out / package.json / resources                |

擬似パッケージの手法: インストール済み `app-builder-lib@26.15.3` の `getMainFileMatchers` に
`electron-builder.yml` の `files` をそのまま渡し、`createFilter()` を得て、`AppFileWalker`
と同じ「ディレクトリが除外されたら降下しない」規則で repo を走査した（実際の `--dir` と
同一の照合ロジック。書き込みなし）。

## M1 の確認（同梱範囲）

**確認済み: M1 は解消している。**

- EVIDENCE（base の症状・再現）: `c4f548d:electron-builder.yml:5-11`。`files` が否定パターンのみのため
  `**/*` が前置され、app dir = repo root の全内容が対象になっていた。実測では
  `.claude` 3165 ファイル、`docs` 129、`scripts` 28、`storybook-static` 389、`.agents`、`.codex`、
  `.harness`、`.ralph`、`AGENTS.md`、`ralph.toml` 等を含む **4329 ファイル**が非同梱の対象だった。
- EVIDENCE（修正）: `26957ea:electron-builder.yml:7-20`。repo/harness メタの否定を追加
  （`!{docs,packs,scripts,tests,worktrees,coverage,storybook-static}/*`、
  `!{.claude,.harness,.agents,.codex,.kilo,.github,.ralph}/*`、`!src/*`、`!public/*`、
  `!.storybook/*`、`!*config.*`、stray ファイル、`!{tsconfig*.json,pnpm-lock.yaml,...}`）。
- EVIDENCE（修正後・独立実測）: 同梱は **`out` / `package.json` / `resources` のみ**（546 ファイル、
  node_modules は別 matcher）。`src`・`docs`・`.claude`・`.harness` 等は 0 件。
- `out/`・`resources/`（`asarUnpack`）・`package.json` は必要物として同梱継続、`node_modules` は
  electron-builder の本番依存 matcher に委ねる従来動作のまま。
- 補足（非回帰）: `directories.buildResources: build` / `afterSign: build/notarize.js` は
  `main` 時点から `build/` が未追跡で、本レンジ由来の回帰ではない。

## 既存所見の解消状況

| 所見 | 内容                                         | 状態                                                                                                                                                                                                           |
| ---- | -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1   | electron-builder 同梱範囲                    | **解消**（上記で独立確認）                                                                                                                                                                                     |
| L1   | verify と changed-scope の root 判定の非対称 | **解消**。`26957ea:scripts/detect-changed-languages.sh:241-264` に `is_npm_manifest` を追加し、型判定と同じ正規表現で揃えた。一時ツリーで「data-only manifest → root にしない / 実 manifest → その dir」を確認 |
| L2   | 死んだ `workerd`                             | **解消**。`26957ea:package.json:77-79` で `onlyBuiltDependencies` は `esbuild` のみ                                                                                                                            |
| L3   | アクティブ plan の stale path                | **解消**。`26957ea` で `apps/desktop/*` → `src/*`、backend 記述の整理、レイアウト注記を追加                                                                                                                    |
| L4   | `#shared` の多重登録にガードなし             | **解消**。`26957ea:src/shared/alias-wiring.test.ts` を追加。vitest unit で実行され 236 tests に含まれる                                                                                                        |

## 新規所見（いずれも LOW・非ブロッカー）

- **L-a（LOW・任意）**: `src/shared/alias-wiring.test.ts:20-24` の検証は `toContain('#shared')` の
  存在確認のみで、解決先が `src/shared` であることや main/preload 個別配線は検証しない
  （コメント中の `#shared` 文字列でも通る）。`#shared/keymap` を実際に import する解決スモークや
  解決先パスの検証へ強化すると、配線ズレの検知力が上がる。現状の 6 箇所配線は正しい。
- **L-b（LOW・任意）**: L2 の付随推奨（旧 `pnpm-workspace.yaml` にあった「electron は v43 で postinstall を
  持たない / root postinstall が遅延取得する」「未知の `allowBuilds` は無視される」という根拠コメント）は
  未復元。動作に影響はないが、`pnpm.onlyBuiltDependencies` の意図が読み取りにくい。

## サマリ

- **HIGH: 0 / MEDIUM: 0 / LOW: 2**（双方とも任意の助言的 nit）
- 依頼対応: M1 は解消を独立確認。レンジ `c4f548d..26957ea` に新規の HIGH / MEDIUM は無し。
- 再現性: typecheck PASS / lint exit 0 / test 18 files・236 tests PASS を本レビューでも確認。
  同梱物の絞り込みと root 判定は擬似パッケージ・一時ツリーで独立に再現した。
