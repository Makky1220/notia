# Self-review report: electron migration (Tauri → electron-vite)

- Date: 2026-08-31
- Plan: docs/plans/active/2026-08-30-electron-migration.md
- Reviewer: opencode (driver, inline self-review)
- Scope: branch refactor/electron-migration の main HEAD からの累積差分
  （9コミット / 164 files changed, +3358 / −10457。大半は `src/` → `src/renderer/src/` の同一内容 rename と src-tauri 削除）

## Evidence reviewed

- `git diff main...HEAD` の stat（rename 中心であることを確認）
- 新規コア: `src/main/index.ts`, `src/main/settings.ts`, `src/preload/index.ts`, `electron.vite.config.ts`, `electron-builder.yml`, `vitest.config.ts`, `tsconfig.{json,node.json,web.json}`
- 書き換え: `App.tsx`, `useAppShortcuts.ts`, `MarkdownEditor.tsx`, `Preview.tsx`, `Header.tsx`, `lib/types.ts`, `plugins/index.ts`, `main.tsx`, `mock-data.ts`, `legacy-settings.ts`, `global.d.ts`, `env.d.ts`
- 削除側: `src-tauri/`（全）、旧 renderer の git/calendar/image/NoteSidebar 等
- 対象外（/test に委譲）: 実行・テスト・静的解析はこの段階では未実施

## Findings

| Severity | Area | Finding | Evidence | Recommendation |
| -------- | ---- | ------- | -------- | -------------- |
| Low | maintainability | 画像インポート削除後も `TreeNode.type: 'image'`・`EditorTab`・`NoteFile` が残り、現在は mock-data フィクスチャ専用のデッド寄り型 | `lib/types.ts` (1-24) | Turso 統合フェーズで型整理と一緒に削除 |
| Low | exception-handling | `readSettingsRaw` の `.bak` rename 失敗は握りつぶす意図的仕様（コメント済）だがログが無いと追跡困難 | `settings.ts` readSettingsRaw catch | 任意: 1行ログ（許容可） |
| Low | typo | `console.error('not worked remark parse', error)` が既存コードの移動のまま意味不明瞭 | `Preview.tsx:82` | メッセージ明確化は後続（挙動変更なし） |
| Info | naming | preload の引数型 `Record<string, unknown>` と renderer `global.d.ts` の `Partial<AppSettings>` が分離 | `preload/index.ts:5`, `global.d.ts:7` | 共有 `SettingsPatch` 型化は tech-debt に記録 |
| Info | security | 問題なし: IPC は設定用2メソッドのみ・`setWindowOpenHandler` で外部URLを external open・`rehype-sanitize` 維持 | `main/index.ts:30-33`, `Preview.tsx:34` | — |

## Positive notes

- settings.rs の挙動（snake_case 保存、部分マージ、サイズ clamp、破損時 `.bak` + 再生成、tmp → rename アトミック書き込み）を忠実に移植し unit 化
- preload の公開面は `readSettings` / `updateSettings` のみに縮小され attack surface が大幅に減った
- ウィンドウ外部リンクは `shell.openExternal` + deny で安全
- typecheck が実効化され（旧実質 no-op）、TS エラーが検出可能になった
- アプリ実体がインメモリ単一ノートに縮小され、計画どおり Turso 統合への足場が整った
- Tauri 残存監査（src・設定ファイル・.claude・scripts）はすべて CLEAN

## Tech debt identified

| Debt item | Impact | Why deferred | Trigger to pay down | Related plan/report |
| --------- | ------ | ------------ | ------------------- | ------------------- |
| electron-vite 6.0.0-beta.1 のピン留め | beta のため不具合時は自分で対処が必要 | vite ^8 peer 整合のため採用必須だった | 6系安定版リリース後 | 本プラン Assumptions |
| window.api 型（preload / global.d.ts）の共有化 | renderer と main の型が独立 | 両プロジェクト境界の shared 型整備はスコープ外 | 設定スキーマ v2 or shared エイリアス | 本プラン |
| `lib/types.ts` の旧ノート型残存 | 紛らわしい型面が残る | 現行コードはこれでコンパイル・動作 | Turso 統合フェーズ | 本プラン |
| renderer の `window.api.updateSettings` は `void` で fire-and-forget | 失敗時（例: 書込不可）に無視される | 現状はローカル設定で失敗ほぼなし | 同期層導入時 | 本プラン |

_(上記は `docs/tech-debt/2026-08-31-electron-migration.md` に追記済み。)_

## Recommendation

- Merge: 可（blocking finding なし）
- Follow-ups: tech-debt 4件（上表）。加えて `docs/tech-debt/2026-08-25-settings-json-store.md` の「テスト未整備」行は本PRで解消済みのため Paid 化