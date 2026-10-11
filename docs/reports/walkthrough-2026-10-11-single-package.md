# Walkthrough: 単一パッケージ化リファクタと cross-review 指摘対応

- Date: 2026-10-11
- Plan: N/A（オペレーター主導のアドホック作業）
- Author: Big Pickle (opencode)
- Diff: `main...refactor/single-package`（176 files, +1943 / −1747）
  - `c4f548d` refactor: collapse monorepo into a single package
  - `26957ea` fix: address single-package cross-review findings
  - `89bbb4b` / `37e8bf7` docs: review / pipeline reports

## What changed

1. **モノレポ廃止 → 単一パッケージ化**。`apps/desktop/*` をリポジトリ直下へ移動し、
   `pnpm-workspace.yaml` / `turbo.json` を削除。ルート `package.json` に electron-vite / vitest /
   storybook の各スクリプトと依存を集約（旧 `pnpm --filter` 迂回を全廃）。
2. **`packages/keymap` を `src/shared/keymap/` へインライン化**。import を `@note-app/keymap` →
   `#shared/keymap` に置換。`#shared` は `#renderer` / `#preload` と同型のエイリアスとして、
   electron-vite（main/preload/renderer）・vitest・`.storybook/main.ts`・`tsconfig.node/web` に登録。
3. **残骸削除**: `apps/backend/`, `packages/sync-contract/`, `backend/`（2026-10-10 のクラウド削除で
   不要化済み）。
4. **ハーネス追従**: `packs/languages/typescript/verify.sh` の prune に `.claude` を追加し、
   `package.json` を `scripts`/`dependencies`/`devDependencies` を持つ場合のみ検証 root に。
   `scripts/detect-changed-languages.sh` の root 判定を同じ内容判定に統一。
5. **cross-review 指摘対応**（`26957ea`）: `electron-builder.yml` の同梱除外、`workerd` 削除、
   active plan のパス更新、`#shared` 配線ガードテスト追加。

## Key files to read first

| File                                       | 役割                                                                           |
| ------------------------------------------ | ------------------------------------------------------------------------------ |
| `package.json`                             | スクリプト・依存・`pnpm.onlyBuiltDependencies` の集約点                        |
| `electron.vite.config.ts`                  | main/preload/renderer の `#shared` エイリアス                                  |
| `vitest.config.ts` / `.storybook/main.ts`  | unit / storybook プロジェクトと `#shared`                                      |
| `tsconfig.node.json` / `tsconfig.web.json` | `paths` の `#shared`（node/web 2 プロジェクト）                                |
| `src/shared/keymap/`                       | 旧 `packages/keymap`（`index.ts` / `keymap.ts` / `keymap-catalog.ts` + tests） |
| `src/shared/alias-wiring.test.ts`          | `#shared` 配線の同期ガード（新規）                                             |
| `electron-builder.yml`                     | 同梱範囲の否定パターン（M1 修正の中心）                                        |
| `scripts/detect-changed-languages.sh`      | changed-scope の root 判定（L1 修正）                                          |
| `packs/languages/typescript/verify.sh`     | 検証 root 探索と prune                                                         |

## Main control flow

- **ビルド/検証**: ルート `pnpm run <task>` が直接 electron-vite / vitest / oxlint / oxfmt を叩く。
  `#shared` は各ツールの設定で独立に解決される（重複登録）。
- **変更スコープ判定**: `scripts/run-verify.sh` → `detect-changed-languages.sh` が変更ファイルを分類し、
  `nearest_project_root` で検証 root を絞る → `packs/languages/typescript/verify.sh` が root を再フィルタ。
- **keymap 参照**: main（`src/main/db/settings-model.ts`）と renderer（`useKeymapDispatcher.ts` 等）が
  `#shared/keymap` を import。配線は 5 設定ファイルに分散。

## Risky code paths

- **`electron-builder.yml` の `files`**: app dir = repo root のため、除外漏れがあると repo メタが
  そのまま asar に入る。否定パターンの `{a,b}/*` 展開と `.claude` 等のドット dir に注意。
- **`detect-changed-languages.sh` の `is_npm_manifest`**: `set -eu` 下で `[ -f ] && grep` を関数本体に
  使う。`||` 連鎖内なので `set -e` で落ちないが、将来の編集で文脈が変わると挙動が変わり得る。
- **lockfile 再生成**: `pnpm-lock.yaml` を単一 importer で再生成した副作用で `latest`/`^` 依存が
  小幅に繰り上がった（electron-vite beta.4→beta.8、vite 8.1.5→8.3.4、electron 43.1→43.7、oxlint 1.74→1.87）。

## What a human reviewer should pay special attention to

- `electron-builder.yml` の除外が意図どおりか（`out` / `resources` / `package.json` は残し、
  `docs`/`packs`/`scripts`/`tests`/`.claude`/`.harness` 等を落とす）。実測は再レビューレポート参照。
- `#shared` の 5 設定登録が揃っているか（`alias-wiring.test.ts` が存在確認、解決先の厳密検証は未実施 = 任意 nit）。
- lockfile の依存繰り上がりを受け入れるか（別 PR で固定化する選択肢もある）。
- `package.json` の `pnpm.onlyBuiltDependencies` の根拠（旧 `pnpm-workspace.yaml` コメント）が未復元（任意 nit）。

## Known limitations

- `format:check` は 5 件の pre-existing drift（2026-10-04 slash-command 系 4 件 + `useCodeMirror.ts`）で赤。
  本レンジ由来ではなく、CI の verify pack は `format:check` を含まない。
- Electron 実機起動 / Storybook interaction test / フル公証パッケージ (`pnpm run dist`) は未実行。
  `dist` は `build/notarize.js` 不在（`main` 時点からの pre-existing）で完走不可のため、同梱範囲は
  `--dir` + asar 走査で代替検証した。
- `#shared` 配線ガードは `toContain('#shared')` の存在確認に留まる（任意 nit L-a）。
