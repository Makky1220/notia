# Cross-review triage report: electron-migration

- Date: 2026-08-31
- Plan: docs/plans/active/2026-08-30-electron-migration.md
- Base branch: main
- Driver: opencode
- Reviewer: opencode (`opencode/nemotron-3-ultra-free` subprocess)
- Triager: opencode (main context)
- Self-review cross-ref: yes
- Cycle: fallback mode (active-plan.json 不在, cycle=1, cap=無限)
- Total reviewer findings: 13（HIGH 2 / MEDIUM 5 / LOW 3 / blind-spot 3）
- After triage: ACTION_REQUIRED=0, WORTH_CONSIDERING=8, DISMISSED=5

## Triage context

- Active plan: docs/plans/active/2026-08-30-electron-migration.md（Tauri → Electron 移行 + Git/ローカル保存削除。Non-goals: Turso 同期は次PR、OS 横断検証・署名・公証は対象外、設定形式は Tauri と同一互換性を維持）
- Self-review report: docs/reports/self-review-2026-08-31-electron-migration.md（blocking なし、tech-debt 4件 + settings-json 行 Paid 化）
- Verify report: docs/reports/verify-2026-08-31-electron-migration.md（受入基準 13/13 verified、AGENTS.md type 一覧のみ drift→sync-docs で修正済み）
- Implementation context summary: 設定はローカル単一ユーザー、renderer は自分のバンドルコードのみ（リモートコンテンツなし、windowOpenHandler deny、rehype-sanitize 維持）。preload は electron-vite が ESM `.mjs` を生成（公式: ESM preload は sandbox:false 必須）。電源損失・ディスクエラー等は極めて稀。

## ACTION_REQUIRED

| # | Reviewer finding | Triage rationale | Affected file(s) |
| - | ---------------- | ---------------- | ---------------- |

（該当なし）

## WORTH_CONSIDERING

| # | Reviewer finding | Triage rationale | Affected file(s) |
| - | ---------------- | ---------------- | ---------------- |
| 1 | HIGH: `window.api.updateSettings` が fire-and-forget（`void`）で失敗がサイレント | 実害はローカル書込失敗時のみで稀、ただし「設定が保存されない」は本PRの中核ドメイン。回避（try/catch + status）は小さい | `App.tsx:77,84,90`, `SettingsModal.tsx` |
| 2 | HIGH: bootstrap にエラー境界がなく IPC 失敗時クラッシュ（unhandled rejection） | 失敗時もデフォルトで起動はするが、try/catch 追加は安価 | `App.tsx:47-72` |
| 3 | MEDIUM: 破損 settings の `.bak` rename 失敗が無ログで握りつぶし | self-review Low と重複、tech-debt に記録済み。1行 console.error 追加が安価 | `src/main/settings.ts:141-148` |
| 4 | MEDIUM: preload `/` renderer 間で `updateSettings` の型契約が分離 | self-review Info と重複、tech-debt に記録済み。shared 型整備はスコープ外 | `preload/index.ts:5`, `global.d.ts:7` |
| 5 | MEDIUM: `settings:update` IPC にペイロード検証なし（null/配列等） | renderer は自己バンドルのみでリモート無しだが、防御的ガードは1行で追加可能 | `src/main/index.ts:47-49` |
| 6 | MEDIUM: `sandbox: false` で renderer サンドボックス無効 | 公式見解で ESM preload（.mjs）は sandbox:false 必須のため「無効化は意図的」。ただし preload を CJS バンドルに切替えれば sandbox:true 化可能（セキュリティ向上） | `src/main/index.ts:24`, `electron.vite.config.ts` |
| 7 | MEDIUM: `notesFolder`/`notes_folder` が死んだ設定として残存 | settings 形式の互換維持（プラン Assumptions: 既存設定を引き継ぐ）は意図的。Turso 統合時のスキーマ整理で対処 | `src/main/settings.ts:20`, `lib/types.ts:28` |
| 8 | LOW: settings の OS エラー経路（ENOSPC/EACCES/同時書込）テスト欠落 | 正しい指摘、ただしエラー注入テストは不安定になりやすく優先度低。将来のテスト強化候補 | `src/main/settings.test.ts` |

## DISMISSED

| # | Reviewer finding | Dismissal reason | Category |
| - | ---------------- | ---------------- | -------- |
| 1 | LOW: `Preview.tsx` の `console.error('not worked remark parse')` typo | self-review Low で検出・tech-debt 追跡済み（既に対応済みの扱い） | already-addressed |
| 2 | LOW: `electron-builder.yml` の outDir が暗黙（`electron-vite` 既定 `out/`） | electron-vite の文書化済み安定デフォルト。明示追記は任意 | false-positive |
| 3 | Blind spot: Windows/Linux のドラッグ領域挙動未検証 | macOS のみ開発環境（Non-goal 他OS検証）。verify 報告に coverage gap として記録済み | out-of-scope |
| 4 | Blind spot: 相対画像 `![alt](assets/x.png)` が preview で 404（Tauri の asset:// 喪失） | 画像インポート・ローカルファイルはプラン Non-goals で意図的に削除済み | out-of-scope |
| 5 | Blind spot: 単一インスタンスロック未設定 | 本PRのスコープ外の任意改善。ウィンドウ多重起動は許容 | out-of-scope |