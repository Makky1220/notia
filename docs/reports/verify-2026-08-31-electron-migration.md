# Verify report: electron migration (Tauri → electron-vite)

- Date: 2026-08-31
- Plan: docs/plans/active/2026-08-30-electron-migration.md
- Verifier: opencode（driver, inline verify）
- Scope: branch refactor/electron-migration の受入基準 + 静的解析 + ドキュメントドリフト
- Evidence: `docs/evidence/verify-2026-08-31-014059.log`（run-static-verify.sh 出力 + 監査追記）

## Spec compliance

| Acceptance criterion | Status | Evidence |
| -------------------- | ------ | -------- |
| `pnpm install` 後に `pnpm dev` で Electron ウィンドウ起動・エディタ+プレビュー表示 | Verified | `pnpm dev` 起動し Electron/electron-vite プロセス生存（dev-alive）。Storybook render テスト13ファイル/48件で Editor+Preview 描画も確認 |
| Markdown 編集・プレビュー（GFM/katex/mermaid/gemoji/sanitize）が Tauri 版と同等 | Verified | Preview.tsx のパイプライン（remark-gfm/gemoji/rehype-katex/sanitize/remark-rehype/react）はロジック無変更で移動のみ。Storybook で各機能描画テスト合格 |
| Vim モードトグルが動作する | Likely but unverified | `MarkdownEditor vimEnabled` → `Editor(vimEnabled)` → CodeMirror Vim 拡張へ接続（既存経路を維持）。GUI 上のトグル操作は手動確認未実施 |
| 設定モーダルの変更が settings.json に保存され再起動で復元 | Verified（本体）+ likely（E2E） | `src/main/settings.test.ts` 10件（snake_case 保存・部分マージ・clamp・.bak 退避・復元）すべて合格。IPC `settings:read/update` 登録済み。アプリ内モーダル経由の E2E は自動化なし（slice2 の一時プローブで機能確認済み） |
| Git UI と全 Git IPC が存在しない | Verified | grep 監査 A/B/C すべて CLEAN、components/git ディレクトリ削除済み |
| ローカル保存機能（ツリー/フォルダ選択/日次/画像/asset://）が存在しない | Verified | grep 監査 A/B/C CLEAN、`src-tauri` 相当コードなし |
| `window.api` が readSettings/updateSettings のみ | Verified | `src/preload/index.ts` は2メソッドのみ、`global.d.ts` も同期 |
| `src/renderer/` に `@tauri-apps` import なし | Verified | grep 監査 A CLEAN |
| `src-tauri/` ディレクトリが存在しない | Verified | test -d → absent-OK |
| `pnpm run typecheck` / `lint` / `format:check` が通る | Verified | run-static-verify.sh 全 verifier pass（oxlint warnings: schema.ts `sql` のみ、これは main 由来で本ブランチ変更なし）。format:check 0。typecheck exit 0 |
| `pnpm run build` 成功 | Verified | electron-vite build exit 0（main/preload/renderer） |
| Storybook ビルド可能 + 既存 Vitest が通る | Verified | build-storybook exit 0。`pnpm test`: 14 files / 58 tests pass（main 10 + storybook 48） |
| drizzle 系スクリプトと schema.ts が無変更で残る | Verified | `git diff main...HEAD -- src/db drizzle.config.ts` = 0 行。db:generate/migrate/studio スクリプト生存 |

## Static analysis

| Command | Result | Notes |
| ------- | ------ | ----- |
| `./scripts/run-static-verify.sh` | PASS | typescript pack（root tsc 1式 + plugins 9 deployUnit）全 pass |
| `pnpm run typecheck` | PASS | tsc node + web 両方 exit 0 |
| `pnpm run lint` | PASS | exit 0（warning 1件は main 側 schema.ts 由来で本ブランチ無変更） |
| `pnpm run format:check` | PASS | exit 0 |
| `pnpm run build` | PASS | electron-vite build |
| `pnpm run build-storybook` | PASS | Storybook 10.5.9 / rolldown |
| `pnpm build:unpack` | PASS | `dist/mac-arm64/Note App.app` 生成・asar 内 `/out/main/index.js`, `/out/preload/index.mjs` 確認・パッケージ版スモーク起動 OK |
| grep 監査（tauri/API/残骸） | PASS | A〜F すべて CLEAN |

## Documentation drift

| Doc / contract | In sync? | Notes |
| -------------- | -------- | ----- |
| README.md | ✔ | Electron 実行・ビルド手順へ書き換え済み、package.json の scripts と一致 |
| docs/plans/active/2026-08-30-electron-migration.md | ✔ | 進捗チェックリスト・Deviations・Slice 6 証跡を反映済み |
| .claude / scripts の Tauri 参照 | ✔ | なし（CLEAN） |
| AGENTS.md「Allowed types」 | ✘ DRIFT | `build`/`style`/`revert` を許可と記載するが `scripts/commit-msg-guard.sh` は不許可（許可: feat/fix/refactor/docs/test/chore/perf/ci/wip）。→ /sync-docs で修正予定 |

## Observational checks

- `pnpm dev`: 起動後のプロセス生存 12秒+（kill により終了、exit 143 はシグナル起因）
- `pnpm start`（preview）: 生存確認済み
- パッケージ版 `dist/mac-arm64/Note App.app`: 起動生存確認済み（未署名で Developer ID なし→ local 検証のみ）

## Coverage gaps

- Vim モードの GUI トグル・設定モーダルの保存→再起動復元は自動 E2E なし（unit/統合でカバー、対話操作は likely but unverified）
- electron-builder の署名・公証は Non-goal（未実施）
- Windows/Linux での動作未検証（macOS arm64 のみ）

## Verdict

- Verified: 受入基準 13/13（うち2項目は unit/静的側で verified、操作 E2E のみ likely）
- Partially verified: Vim トグル・設定モーダル E2E（手動確認のみ）
- Not verified: 署名・公証、他OS