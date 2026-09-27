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
