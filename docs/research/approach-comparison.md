# アプローチ比較

実施した技術判断と、棄却した選択肢、観測した証拠の記録。各節は「決定 → 選択肢 → 証拠 → 影響」の順で書き、後から判断の根拠を追跡できるようにする。

## 2026-09-27: アプリ構成を pnpm + Turbo モノレポへ移行する

- 記録日: 2026-09-27
- 対象ブランチ: `refactor/monorepo-workspace`
- 状態: 実装済み・検証済み（typecheck / lint / format / test 178 件 / build がすべて green）

### 決定

Electron アプリを `apps/desktop`、Cloudflare Worker を `apps/backend`、共有モジュールを `packages/keymap` と `packages/sync-contract` に分割し、ルートスクリプトを Turbo で各パッケージへファンアウトさせる。ワークスペース定義は `pnpm-workspace.yaml`、タスク定義は `turbo.json`。

### 選択肢

| 選択肢                                               | 採否 | 理由                                                                                                                                                                                                                     |
| ---------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 現状維持（単一 package + `workspaces: ["backend"]`） | 棄却 | backend だけが別 package で、desktop 側の依存とテストの指定がルートに寄せられていた。backend のテストをルートの Vitest 設定に `backend` project として持ち込む必要があり、パッケージ境界が設定ファイルに埋め込まれていた |
| npm workspaces + ルート script                       | 棄却 | pnpm の lockfile・ビルドスクリプト許可・overrides の運用をすでに実装しているため、ツールチェーンを 2 系統持たせる利得がない                                                                                              |
| pnpm workspace + Nx                                  | 棄却 | タスクは build / typecheck / lint / test / dev の 5 個で、Nx のプロジェクトグラフ機能を使い切る規模ではない。追加する依存と設定に対して得られるものが少ない                                                              |
| pnpm workspace + Turborepo                           | 採用 | 各パッケージの `package.json` script をそのまま `turbo run <task>` に委譲できるため、script を書き換えずに済む。キャッシュと依存順序（`^build`）も得られる                                                               |
| shared を package 化せず `src/shared` に残す         | 棄却 | backend が desktop の内部ディレクトリを import する形になり、境界が崩れる。共有コードは `packages/sync-contract` として切り出す                                                                                          |

### 証拠

1. 移行直後は backend の `typecheck` が red になった（`src/auth.ts:44`、`TS2322 ... is not assignable to type 'BetterAuthPlugin'`）。ワークスペース分割後、pnpm が `@better-auth/core@1.7.5` を 2 種類解決した（peer 固定の `@better-auth/utils@0.4.2` と、`better-call@1.4.0` を経由した 0.5.0）。このため `@better-auth/electron` の plugin 型が `BetterAuthPlugin` と構造的に一致しなくなった。両 app に `@better-auth/utils: 0.4.2` を明示して core を 1 種類に収束させ、green を確認済み。
2. `packs/languages/typescript/verify.sh` は `turbo.json` がある場合、ネストした `package.json` を再走査せずルート `./` だけを検証する。重複実行を Turbo に委ねている。
3. テスト総数は移行前後で 178 件（desktop 64 / backend 77 / keymap 37）で変わらない。backend がルートの Vitest 設定にしていた `backend` project を `apps/backend/vitest.config.ts` へ移しただけで、対象ファイルは同一。

### 影響

- ルートで `pnpm run dev` を実行すると desktop と backend が同時に立ち上がる。個別実行は `pnpm --filter @note-app/desktop dev` / `pnpm --filter @note-app/backend dev`。
- `pnpm run dist` と `storybook` は desktop へ filter するラッパーだけをルートに残した。
- Storybook の browser project（`--project storybook`）は移行前と同じく test ゲートに含まれない。視覚回帰を含める場合は別途ゲートへ追加する。
- インストール直後、Electron バイナリの取得が未完了だと desktop の unit test が不安定になる（`Electron failed to install correctly`）。CI では install step を明示して解消する。

## 2026-10-11: 単一パッケージへ戻す（モノレポ廃止）

- 記録日: 2026-10-11
- 対象ブランチ: `refactor/single-package`
- 状態: 実装済み・検証済み（typecheck / lint / test 231 件 / build / build-storybook が green）
- 前提変化: 2026-10-10 の `git-local-notes` 移行でクラウド層（`apps/backend`・`packages/sync-contract`・main の sync/auth）を完全削除した。`packages/keymap` の共有相手は `apps/desktop` だけになり、モノレポの存在理由が消えた。

### 決定

`apps/desktop` の中身をリポジトリ直下へ移動し、単一パッケージに戻す。`packages/keymap` は `src/shared/keymap/` にインライン化し、`#shared/keymap` エイリアス（既存 `#renderer` / `#preload` と同型）で参照する。`pnpm-workspace.yaml` と `turbo.json` を削除し、ルート `package.json` に electron-vite / vitest / storybook のスクリプトを直接置く。`apps/backend`・`packages/sync-contract`・`backend/` の残骸ディレクトリも削除する。

### 選択肢

| 選択肢                                                      | 採否 | 理由                                                                                                                            |
| ----------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------- |
| ディレクトリ構成は維持し、workspace 機構だけ削除            | 棄却 | 単一パッケージなのに `apps/desktop` が package でない入れ物として残り、境界が曖昧なままになる                                   |
| Turbo だけ削除し pnpm workspace は維持                      | 棄却 | 共有相手が desktop だけになり 2 パッケージを管理する利得がない。script の `pnpm -r` 迂回が残る                                  |
| 単一パッケージへ完全フラット化（keymap を `src/shared` へ） | 採用 | 構成が 1 つの `package.json` に集約され、`turbo` 依存と `--filter` ラッパーが消える。keymap は用途上 main / renderer 双方が使う |

### 証拠

1. `pnpm-lock.yaml` は単一 importer（`.`）だけを持つ。`pnpm install` 時に `node_modules/.pnpm/lock.yaml` へ旧 workspace lock がキャッシュされていたため、先に `node_modules` ごと削除して再生成した（残すと `apps/backend` 等の stale importer が復元される）。
2. `packs/languages/typescript/verify.sh` の project root 探索を 2 点調整した。(a) `turbo.json` の早期 return が消えるため prune に `.claude` / `.harness` / `out` を追加（`.claude/worktrees/` の過去 worktree コピーを誤検出しない）。(b) `package.json` を marker とするのは `scripts` / `dependencies` / `devDependencies` を持つ場合だけにした（`src/renderer/src/plugins/**` のテーマ plugin manifest が検証 root として拾われ、9 ディレクトリで no-op の npm run が走っていたため）。
3. `pnpm run test` は unit プロジェクトで 231 件（desktop + `src/shared/keymap` の keymap テスト 37 件）が green。keymap テストは `src/**/*.test.ts` の include で自動的に拾われる。

### 影響

- `pnpm --filter @note-app/desktop …` と Turbo のキャッシュは使えなくなる。個別実行は不要になり、全スクリプトがルート直下の `pnpm run <task>` になる。
- `packages/keymap` の `@note-app/keymap` import は `#shared/keymap` に置き換わる。エイリアスは electron-vite（main/preload/renderer）・vitest・`.storybook/main.ts`・各 tsconfig の `paths` に登録する。
- lockfile を再生成したため、`latest` / `^` 指定の依存が小幅に繰り上がった（例: electron-vite 6.0.0-beta.4 → beta.8、vite 8.1.5 → 8.3.4）。
- `AGENTS.md` の `turborepo-agent-rules` マネージドブロックは turbo 削除に伴い除去した。

### レビュー反映（cross-review 後）

独立レビュー（`docs/reports/cross-review-2026-10-11-single-package.md`）の所見を反映した。

1. `electron-builder.yml` の `files` に repo メタの除外を追加した。app dir がリポジトリ直下になったため、既存の否定パターンだけでは `docs/` `packs/` `scripts/` `tests/` `.claude/` `.harness/` などが同梱対象になっていた。`out/` と `resources/` は従来どおり同梱する。
2. `scripts/detect-changed-languages.sh` の `has_project_marker`（typescript 判定）を `packs/languages/typescript/verify.sh` と同じ「`scripts` / `dependencies` / `devDependencies` を持つ package.json のみを root と見なす」内容判定に揃えた。非対称のままだと、テーマ plugin manifest だけの変更で nearest root が plugin dir になり、verifier が「root なし」で silent skip していた。揃えた結果 nearest root はリポジトリ直下 `.` に上がる。
3. ルート `package.json` の `pnpm.onlyBuiltDependencies` から死んだ `workerd`（Cloudflare Workers 由来、依存削除済み）を削除した。旧 `pnpm-workspace.yaml` にあったビルド許可の根拠はここに一本化される（残る `esbuild` は vite が必要）。
4. `docs/plans/active/2026-09-29-untitled-note-title-focus.md` の `apps/desktop/` パス 19 箇所をフラット化後の `src/` に更新し、`apps/backend` への参照を削除した。
5. `#shared` エイリアスの配線ドリフトを防ぐため、`src/shared/alias-wiring.test.ts` を追加した（electron-vite / vitest / Storybook / tsconfig.node / tsconfig.web の 5 設定が `#shared` を登録していることを検証）。

## 2026-10-22: Vite+ 前提の pnpm workspace モノレポへ再分割する

- 記録日: 2026-10-22
- 対象ブランチ: `feat/migration-vite-plus`
- 状態: 実装済み・検証済み（typecheck / lint / format / test 371 件 / build / build-storybook / run-verify が green）
- 前提変化: Vite+（`vite-plus`）への移行で、Turbo なしでも `vp run` / `vp -C` によるワークスペース実行とキャッシュが使えるようになった。

### 決定

Electron アプリ一式（`src` / `.storybook` / `electron.vite.config.ts` / `electron-builder.yml` / tsconfig）を `apps/electron-vite` へ移し、package name を `@note-app/desktop` にする。ルートは Vite+ の lint / fmt / check / staged とワークスペース全体のスクリプトだけを持つ private パッケージにし、アプリの実行は `vp -C apps/electron-vite run <script>` で委譲する。共有コード（`src/shared/keymap`）は今回パッケージ化せず、アプリ内に残す。

### 選択肢

| 選択肢                                                              | 採否 | 理由                                                                                                                            |
| ------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------- |
| 単一パッケージのまま Vite+ だけ導入                                 | 棄却 | アプリとリポジトリのツールチェーンが同じ package.json に混在し、`apps/` 配下にアプリを置く今回の要件を満たさない                |
| pnpm workspace + Turbo                                              | 棄却 | Vite+ の `vp run` がキャッシュ・依存順序・再帰実行を持つため、turbo を別途維持する利得がない                                    |
| `packages/keymap` も切り出す                                        | 棄却 | 現在の共有相手は desktop アプリだけで、境界を増やすとエイリアス・tsconfig・テストの変更だけが増える。必要になった時点で切り出す |
| ルートを Vite+ ツールチェーン、アプリを `apps/electron-vite` に置く | 採用 | lint / fmt / check をルートに集約しつつ、アプリ固有の electron-vite / Storybook / Vitest 設定をアプリ側に閉じ込められる         |

### 証拠

1. `pnpm install` は 2 workspace projects を解決し、lockfile の importer は `.` と `apps/electron-vite` になった。アプリの `postinstall`（`install-electron`）は pnpm がワークスペース package の script として実行するため、ルートに重複させると同一バイナリの展開が競合した（`File exists (os error 17)`）。ルートの postinstall は削除した。
2. `pnpm run typecheck` / `pnpm run lint` / `pnpm run format:check` / `pnpm run test` は green（unit 371 件、27 files）。`pnpm run build` は `apps/electron-vite/out` を生成し、`pnpm run build-storybook` も成功した。
3. ルートの `vp check` は `apps/electron-vite` の tsconfig を参照して型チェックまで実行できた。`allowImportingTsExtensions` の tsconfig エラーは、アプリの tsconfig に `noEmit: true` を追加して解消した。`.storybook/preview.tsx` の CSS import は tsconfig.web の include に `.storybook/**/*` を追加して解消した。
4. `docs/evidence/*.mts` の probe は type-aware lint の対象外にした（証拠ログ用スクリプトで、アプリの型環境を持たないため）。
5. `packs/languages/typescript/verify.sh` と `scripts/detect-changed-languages.sh` は `pnpm-workspace.yaml` を Turbo と同じ「ルートが全 package を実行する」マーカーとして扱うようにした。`./scripts/run-verify.sh` は lint / typecheck / test をそれぞれ 1 回だけ実行して green。

### 影響

- ルートの `pnpm run <task>` は `vp -C apps/electron-vite run <task>` に委譲する。アプリ単体は `vp -C apps/electron-vite dev` などで直接実行できる。
- `vitest.config.ts` は Vite+ の推奨に合わせて `apps/electron-vite/vite.config.ts` の `test` ブロックへ統合した。Storybook は同じディレクトリの `.storybook/` を使う。
- `electron-builder.yml` の artifactName は scoped package name（`@note-app/desktop`）をファイル名に使わないよう `${productName}` に変更した。
- ハーネスの TypeScript verifier は pnpm workspace ルートを 1 プロジェクトとして扱うため、将来 `apps/*` や `packages/*` が増えてもルートスクリプトが fan-out する限り二重実行しない。
