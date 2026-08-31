# Tech debt: electron migration (Tauri → electron-vite) (2026-08-31)

| Debt item | Impact | Why deferred | Trigger to pay down | Related plan/report |
| --------- | ------ | ------------ | ------------------- | ------------------- |
| electron-vite `6.0.0-beta.1` のピン留め | beta のため不具合時は自己対処が必要 | vite ^8 peer 整合のため採用必須だった | 6系安定版リリース後に upgrade | plans/active/2026-08-30-electron-migration.md |
| window.api 型（preload `Record<string, unknown>` / renderer `Partial<AppSettings>`）の共有化 | main・renderer で設定型が独立し整合が型で担保されない | 両プロジェクト境界の shared 型整備はスコープ外 | 設定スキーマ v2 または shared エイリアス | self-review-2026-08-31-electron-migration.md |
| `lib/types.ts` の旧ノート型残存（`TreeNode.type:'image'`, `EditorTab`, `NoteFile`） | 削除済み機能の名残が型面に残る | 現行コードはこれでコンパイル・動作するため | Turso+Drizzle 統合フェーズ | self-review-2026-08-31-electron-migration.md |
| renderer の `window.api.updateSettings` を `void`（fire-and-forget）で呼び捨て | 設定保存失敗がサイレント | ローカル設定は失敗確率が極めて低い | 同期層（Turso）導入時にエラー経路を整備 | self-review-2026-08-31-electron-migration.md |