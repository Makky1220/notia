# Verify report: 単一パッケージ化リファクタと cross-review 指摘対応

- Date: 2026-10-11
- Plan: N/A（オペレーター主導のアドホック作業）
- Verifier: Big Pickle (opencode, メインコンテキスト)
- Scope: `refactor/single-package` の `main..HEAD`（`c4f548d`, `26957ea`, `32a0f7c`）
- Evidence: `docs/evidence/verify-2026-10-11-single-package.log`, `docs/evidence/verify-2026-10-11-091443.log`

## Deterministic checks run

| Command                                       | Result    | Notes                                                                                                                                                  |
| --------------------------------------------- | --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `pnpm run lint`                               | Pass      | oxlint。既存の `react(purity)` / `react(set-state-in-effect)` warning のみ、error 0                                                                    |
| `pnpm run typecheck`                          | Pass      | `tsconfig.node.json` + `tsconfig.web.json` 両方成功                                                                                                    |
| `pnpm run build`                              | Pass      | electron-vite（main / preload / renderer）3 バンドル生成                                                                                               |
| `pnpm run build-storybook`                    | Pass      | 本レンジ内で実行済み（差分に story 変更なし）                                                                                                          |
| `pnpm run test`                               | Pass      | 18 files / 236 tests（詳細は test report）                                                                                                             |
| `./scripts/run-verify.sh`                     | Pass      | "All verifiers passed"。project root は `.` のみ                                                                                                       |
| `./scripts/check-template.sh`                 | Pass      | Template structure looks good                                                                                                                          |
| `./scripts/check-pipeline-sync.sh`            | Pass      | 全参照 ok                                                                                                                                              |
| `./scripts/check-skill-sync.sh`               | Pass      | 12 skills in lock-step                                                                                                                                 |
| `pnpm exec electron-builder --dir`（M1 検証） | Pass      | 一時 ESM stub（未コミット、`build/` は gitignore）で afterSign を回避。同梱は `out` / `package.json` / `resources` のみ、repo メタ 0 件、dev 依存 0 件 |
| `format:check`                                | Partially | 5 件の pre-existing drift のみ（本レンジ由来の新規 drift 0）                                                                                           |

## Verification of cross-review findings

| 所見 | 内容                                                            | 状態 | 根拠                                                                                                                                                                                                                                                                              |
| ---- | --------------------------------------------------------------- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| M1   | electron-builder の同梱範囲（app dir が root 化）               | 解消 | `electron-builder.yml:7-20` に repo/harness メタの否定を追加。実 `--dir` パッケージの `app.asar` を asar 走査 → top-level は `node_modules` / `out` / `package.json` / `resources` のみ。再レビューも `app-builder-lib` の `FileMatcher` で独立追試（base 4329 → head 546 files） |
| L1   | `verify.sh` と `detect-changed-languages.sh` の root 判定非対称 | 解消 | `is_npm_manifest` を追加し同一正規表現に統一。一時 git ツリーで data-only manifest → root にせず `.` / 実 manifest → その dir を確認                                                                                                                                              |
| L2   | 死んだ `workerd`                                                | 解消 | `package.json:77-79` は `esbuild` のみ                                                                                                                                                                                                                                            |
| L3   | active plan の stale path                                       | 解消 | `docs/plans/active/2026-09-29-untitled-note-title-focus.md` の `apps/desktop/*` → `src/*`、backend 記述整理、レイアウト注記追加                                                                                                                                                   |
| L4   | `#shared` 多重登録のガードなし                                  | 解消 | `src/shared/alias-wiring.test.ts` 追加（unit 236 tests に含まれる）                                                                                                                                                                                                               |

## Static analysis

- `run-verify.sh` の TypeScript pack が lint + typecheck + unit test を実行し全 pass。
- `find_project_roots` の内容判定導入により、`src/renderer/src/plugins/**` のテーマ manifest は検証 root として拾われない。

## Documentation drift

| Doc / contract                                              | In sync? | Notes                                                                           |
| ----------------------------------------------------------- | -------- | ------------------------------------------------------------------------------- |
| `README.md` / `AGENTS.md`                                   | Yes      | 単一パッケージの dev コマンドと構成に更新。`turborepo-agent-rules` ブロック除去 |
| `docs/research/approach-comparison.md`                      | Yes      | 2026-10-11 決定 + レビュー反映節を追記                                          |
| `docs/plans/active/2026-09-29-untitled-note-title-focus.md` | Yes      | フラット化後パスに更新                                                          |
| `docs/reports/cross-review-*.md`                            | Yes      | レビュー 2 ラウンドの成果物                                                     |

## Coverage gaps

- Electron 実機（`pnpm run dev`）の手動起動確認は未実施。
- Storybook interaction test は本レンジで再実行していない（story 変更なし）。
- `pnpm run dist`（フル署名/公証）は `build/notarize.js` 不在（`main` 時点からの pre-existing）のため完走不可。同梱範囲は `--dir` + asar 走査で代替検証した。

## Verdict

- Verified: M1 / L1 / L2 / L3 / L4 の全解消、lint / typecheck / test / build / run-verify / harness 同期チェックの green。
- Partially verified: `format:check`（pre-existing 5 件のみ）、`dist`（`--dir` 代替）。
- Not verified: Electron 実機起動、Storybook interaction test、フル公証パッケージの完走。
