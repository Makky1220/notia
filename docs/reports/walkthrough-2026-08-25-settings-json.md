# Walkthrough: settings.json 設定管理

- Date: 2026-08-25
- Branch: feat/settings-json(main 比 +806 / −136 行、19 ファイル)
- Plan: docs/plans/archive/2026-08-25-settings-json.md(PR 作成時にアーカイブ)

## 変更の全体像

localStorage 4 キーに分散していた設定を、メインプロセス管理の
`${XDG_CONFIG_HOME:-~/.config}/note-app/settings.json` へ集約する。
初回起動時のみ旧キーからシード移行し、以後 localStorage は使用しない。

## レビューの読み順(依存順)

### 1. メインプロセス設定ストア — `src/main/settings.ts`(新規)

- `DEFAULT_SETTINGS`(version=1)/`resolveSettingsPath()` がパス解決の単一源。
- `sanitize*` 群が不正値→デフォルトへ置換(防御的ポリシー)。
  `notesFolder` のみ空文字許容(=未設定)。無効なディレクトリは起動時クリア挙動を踏襲。
- `saveSettings()` は temp+rename のアトミック書き込み。
  パース失敗時は `.bak` 退避後にデフォルト再作成(E2E PHASE3 で検証)。

### 2. IPC 接続 — `src/main/index.ts` / `src/preload/*`

- `read-settings` / `update-settings(partial)` の 2 チャネルのみ。
  部分更新は `mergeSettings(current, partial)` で全体合成してから保存。
- preload は型定義(index.d.ts)と実装を対で追加。renderer は直接 fs に触れない。

### 3. renderer 移行 — `src/renderer/src/**`

- `lib/legacy-settings.ts`(新規): 旧 4 キーの読取+削除のみを行うシード専用モジュール。
  **localStorage 直参照はここだけ**(計画 deviation note の唯一の例外)。
- `lib/fonts.ts`: 保存系を削除し `parseFontSettings` のみ残す。
- `plugins/registry.ts`: 永続関数を注入する `configurePluginPersistence` 方式へ。
  Stories からも安全(デフォルトは no-op 永続化)。
- `lib/folder.ts` 削除。`main.tsx` が同期デフォルト適用、`App.tsx` が
  非同期ブートストラップ+二重永続化ガード(settingsReadyRef)。

### 4. 検証資産 — `docs/evidence/settings-e2e-probe.mts`

- Playwright `_electron` で実アプリを XDG_CONFIG_HOME + `--user-data-dir`
  二重分離のうえ 3 起動。PHASE1 シード移行 / PHASE2 IPC 永続化+再起動復元 /
  PHASE3 破損 JSON 復旧。
- プローブ自体の安定化(同一セッション reload、実在ディレクトリシード)の経緯は
  verify レポート参照。

### 5. ドキュメント — plan / reports / tech-debt / README

- 計画は AC 全チェック+deviation note 済み。
- README に settings.json の場所と破損時挙動を追記。

## 既知の先送り(docs/tech-debt/2026-08-25-settings-json-store.md)

- unit/IPC 自動テストのランナー未接続(今回の E2E は場当たり的実行)
- legacy-settings.ts の残置(次回クリーンアップで削除予定)
- themeId 型の二重定義
