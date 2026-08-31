# Test report: electron migration (Tauri → electron-vite)

- Date: 2026-08-31
- Plan: docs/plans/active/2026-08-30-electron-migration.md
- Tester: opencode（driver, inline test）
- Scope: branch refactor/electron-migration（main 10 + storybook 58）
- Evidence: `docs/evidence/test-2026-08-31-electron-migration.log`

## Test execution

| Suite / Command | Tests | Passed | Failed | Skipped | Duration |
| --------------- | ----- | ------ | ------ | ------- | -------- |
| `./scripts/run-test.sh`（vitest 全プロジェクト） | 58 | 58 | 0 | 0 | 4.31s（setup含む） |
| └ main（node）`src/main/settings.test.ts` | 10 | 10 | 0 | 0 | — |
| └ storybook（chromium render）13ストーリー | 48 | 48 | 0 | 0 | — |
| `pnpm run build-storybook`（ビルドゲート） | — | ok | 0 | — | 1.42s |
| 手動スモーク（`pnpm dev` / `pnpm start` / パッケージ版） | — | ok | 0 | — | 起動生存 +9〜12s |

## Coverage

- Statement: 未計測（coverage-v8 は導入済みだが本PR対象外）
- Branch: 未計測
- Function: 設定ロジック（merge / sanitize / clamp / save / read / toCamel&toSnake / .bak 退避）は網羅（main 10件）
- Notes: 主要ロジック移植（settings）を unit 化、UI は Storybook の render テストでカバー

## Failure analysis

| Test | Error | Root cause | Proposed fix |
| ---- | ----- | ---------- | ------------ |
| （なし） | — | — | — |

途中経過: 実装中に `toSnake` の型制約（部分 fontSettings 不可）により node typecheck が TS2739 で失敗 → `MergePatch`/`SettingsPatch` 型を `Partial<FontSettings>` 許容に緩和して解消済み。test 自体の失敗は最終ランナーでは 0。

## Regression checks

| Previously broken behavior | Status | Evidence |
| -------------------------- | ------ | -------- |
| 旧 `settings.json`（snake_case）の読み込み互換 | 合格 | `mergeSettings` は `theme_id`/`font_settings`/`vim_mode` を読み defaults と部分マージ（unit 10件中、ディスク形状・デフォルト合成を検証） |
| 破損 settings.json → `.bak` 退避 + デフォルト再生成 | 合格 | unit: 「backup corrupt to .bak and recreate defaults」 |
| font size 越境値のクランプ（6/120） | 合格 | unit: clamp と永続化後の復元 2件 |
| 削除対象機能（Git/カレンダー/画像）の Storybook が無い | 合格 | 該当 story ファイル削除済み、残存 13 ファイルのみ実行 |

## Test gaps

- Vim トグル・設定モーダル保存→再起動復元・文字入力の対話 E2E は自動化なし（手動スモークのみ）
- カバレッジ計測は本PR対象外

## Verdict

- Pass: 58/58（failing 0, skipped 0）
- Fail: なし
- Blocked: なし

（テストは PR 作成前ゲートを満たす）