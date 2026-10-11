# Cross-review: 単一パッケージ化リファクタ（refactor/single-package）

- 記録日: 2026-10-11
- 種別: cross-review（reviewer による独立レビュー所見・read-only）
- 対象: ブランチ `refactor/single-package` / commit `c4f548d`（`git diff main...refactor/single-package`）
- レビュアー: `reviewer`（opencode）
- 依頼: TASK `t-review-single-package`（FROM `lead`）
- 背景: `docs/research/approach-comparison.md` の「2026-10-11」節
- 方針: コードは変更していない。本レポート（`docs/reports/` 配下）のみが成果物。

## 依頼目的

`git-local-notes` 移行でクラウド層削除後、pnpm workspace + Turbo を廃止し、`apps/desktop` を
リポジトリ直下へフラット化、`packages/keymap` を `src/shared/keymap` へインライン化して
`#shared/keymap` エイリアスで参照する変更のレビュー。

## 再現確認（本レビューで実行した evidence）

| チェック                      | 結果                                                       | 備考                                                           |
| ----------------------------- | ---------------------------------------------------------- | -------------------------------------------------------------- |
| `pnpm run typecheck`          | pass                                                       | `tsconfig.node.json` + `tsconfig.web.json` 両方                |
| `pnpm run lint`               | pass（warning のみ）                                       | `react/set-state-in-effect` 等は本 PR 由来ではない既存 warning |
| `pnpm run test`               | pass — 231 tests / 17 files                                | `unit` プロジェクト。`src/shared/keymap` のテストを含む        |
| `verify.sh` project root 解決 | root は `.` のみ                                           | `find_project_roots` をロジック再現して確認                    |
| `find .` の package.json 走査 | `src/renderer/src/plugins/**` のテーマ manifest 除外を確認 | 内容判定（scripts/deps の有無）どおり                          |

未再実行（lead の既検証を採用）: `pnpm run build`（3 バンドル）、`pnpm run build-storybook`、
`scripts/run-verify.sh`、`pnpm run dist`。

## 所見

### MEDIUM

#### M1. `electron-builder` の同梱対象がリポジトリ全体へ拡大する（未検証）

- EVIDENCE: `electron-builder.yml:5-11`（`files` は否定パターンのみで、`c4f548d` により
  `apps/desktop/electron-builder.yml` から 0 変更のまま root へ移動）
- 何が起きるか: electron-builder は「`files` が否定パターンのみなら `**/*` を前置」する。
  app directory が `apps/desktop` からリポジトリ root に変わったため、`!src/*` 等で除外されて
  いない `docs/`、`packs/`、`scripts/`、`tests/`、`.claude/`、`.harness/`、`.agents/`、`.codex/`、
  `.ralph/`、`.github/`、`ralph.toml`、`AGENTS.md`、`storybook-static/` などが asar に同梱される。
  ローカルのみの `.claude/settings.local.json` 等が混入する可能性もある。
- 影響: パッケージ肥大化、意図しないローカル状態の同梱。`pnpm run dist` は本 PR の検証対象に
  含まれておらず未確認（`out/` は必要なため同梱継続で正しい）。
- 推奨: `files` に repo-meta ディレクトリの除外（例 `!docs`、`!packs`、`!scripts`、`!tests`、
  `!.claude`、`!.harness`、`!.agents`、`!.codex`、`!.github`、`!ralph.toml`、`!storybook-static`）
  を追加するか、`directories.app` / `files` を明示して同梱範囲を固定する。マージ前に
  `pnpm run dist` を 1 回実行して同梱物を確認する。

### LOW

#### L1. verify の root 内容判定が changed-scope 側と非対称（silent skip の余地）

- EVIDENCE: `packs/languages/typescript/verify.sh:53-66`（新規の内容判定）と
  `scripts/detect-changed-languages.sh:241-252`（`has_project_marker` は任意の `package.json` を
  marker として受理）、`scripts/run-verify.sh`（`RALPH_VERIFY_PROJECT_ROOTS` を verifier へ伝播）
- 何が起きるか: changed scope で `src/renderer/src/plugins/**/package.json`（テーマ manifest）が
  変更されると、`nearest_project_root` がそのプラグイン dir を root として返す。一方
  `verify.sh` の新フィルタはその dir を root として出力しないため `roots_file` が空になり、
  「Skipping TypeScript verifier: no TypeScript project roots found.」で exit 0 となり、
  TypeScript 検証が丸ごとスキップされ得る（本 PR の差分では発生しない）。
- 推奨: `has_project_marker` 側にも同じ内容判定を入れる、または選択 root が空になった場合に
  verifier を `.` に広げる fallback を持たせる。

#### L2. `pnpm.onlyBuiltDependencies` に死んだ `workerd` が残り、根拠コメントが失われた

- EVIDENCE: `package.json:77-83`、削除された `pnpm-workspace.yaml`（`c4f548d`）
- 内容: 旧 `pnpm-workspace.yaml` は `onlyBuiltDependencies: esbuild, workerd` に加えて
  「`workerd` の postinstall」「electron は v43 で postinstall を持たないため未記載、root
  postinstall が遅延取得する」「未知の `allowBuilds` キーは黙って無視される」という根拠コメントを
  持っていた。移動後は `workerd`（Cloudflare Workers 由来、依存は既に削除済み）だけが残り、
  コメントは失われた。
- 推奨: `workerd` を削除し、`install-electron` の意図と `allowBuilds` の注意をコメントとして
  `package.json` 近傍（または `docs/`）に残す。

#### L3. アクティブ plan の path が移動後に stale

- EVIDENCE: `docs/plans/active/2026-09-29-untitled-note-title-focus.md`（`apps/desktop/...` を 19 箇所
  参照、例 `:39-48`, `:100`, `:125-128`）
- 内容: ライブなアクティブ plan が旧パスを指したまま。将来 `/work` で参照すると誤誘導になり得る。
  （`docs/research/approach-comparison.md:33` の `pnpm --filter @note-app/desktop dev` は
  2026-09-27 の historical 節であり、更新不要と判断。）
- 推奨: アクティブ plan の該当パスを `src/...` へ更新（archive 済み plan / evidence log は履歴
  として現状維持でよい）。

#### L4. `#shared` エイリアスが 6 ファイルに重複登録され、同期を守る仕組みがない

- EVIDENCE: `electron.vite.config.ts:11,18,27`、`vitest.config.ts:18`、`.storybook/main.ts:38`、
  `tsconfig.node.json:14`、`tsconfig.web.json:17`（`c4f548d`）
- 内容: 本 PR の配線は全て揃っており欠落はない。ただし `packages/keymap/package.json` の
  package 境界が消えた分、新規参照の追加時に 6 箇所すべてを漏れなく更新する必要がある。
- 推奨（任意）: `#shared` を解決するスモークテスト（main から import する 1 ケース）や、
  設定間の整合を検査する軽いガードを検討。現状は必須ではない。

## 明示的に確認した非所見（正しく配線されている点）

- `#shared` エイリアスは electron-vite（main / preload / renderer）・vitest（root で定義し
  storybook / unit 両 project が共有）・`.storybook/main.ts`・`tsconfig.node/web` の
  `paths` にすべて登録済み。`src` 内の `@note-app/keymap` import 残存は 0 件。
- `electron.vite.config.ts` の main/preload に `#shared` が追加され、main の
  `settings-model.ts` からの参照がビルド/型検査を通る（`#shared` → `#shared/keymap` の
  prefix 一致は Vite/rollup alias の仕様どおり機能）。
- `packs/languages/typescript/verify.sh` の prune（`.claude` / `.harness` / `out`）と
  `package.json` 内容判定は、`docs/research/approach-comparison.md` の 2026-10-11 節の記述と
  コードが一致。root 解決は `.` のみで、テーマ manifest は除外される。
- モノレポ残骸（`apps/`・`packages/`・`backend/`・`turbo.json`・`pnpm-workspace.yaml`）は
  作業ツリーに存在しない。`pnpm-lock.yaml` の importer は `.` のみで、
  `apps/backend` / `packages/*` への参照は 0 件。
- ソースの実変更は「import を `@note-app/keymap` → `#shared/keymap` に置換」とコメント更新のみで、
  ロジック変更なし（`settings-model.ts` / `App.tsx` / `KeymapSettings.tsx` /
  `useKeymapDispatcher(.stories).tsx` / `keymap-catalog.ts` を個別 diff で確認）。
- `README.md` / `AGENTS.md`（`turborepo-agent-rules` ブロック除去含む）/
  `docs/architecture/data-model.md` / `docs/tech-debt/2026-09-29-*.md` の更新は移動後のパスと整合。
- `electron-builder.yml` が参照する `build/notarize.js`・`build/entitlements.mac.plist` は
  `main` 時点でも未追跡（`build/` 不在）であり、本 PR 由来の回帰ではない。

## サマリ

- HIGH: 0 / MEDIUM: 1 / LOW: 4
- 総評: リファクタの主目的（単一パッケージ化と `#shared/keymap` 配線）は妥当で、配線漏れは
  検出されなかった。唯一の構造的懸念は `electron-builder` の同梱範囲（M1、未検証）。
  マージ前に `pnpm run dist` の同梱物確認を推奨。
