# settings-json settings store

- Status: Draft
- Owner: Claude Code
- Date: 2026-08-25
- Related request: 設定を `.config/<app_name>/settings.json` で管理したい(アプリ名は `note-app` に決定)
- Related issue: N/A
- Type: feat
- Branch: feat/settings-json

## Objective

アプリ設定の永続化先をレンダラーの localStorage 4 キー
(`note-app-folder` / `note-app-theme` / `note-app-fonts` / `note-app-plugins`)
から、メインプロセス管理の単一 JSON ファイル
`${XDG_CONFIG_HOME:-~/.config}/note-app/settings.json`
へ集約する。既存 4 種の設定値は初回起動時に localStorage からシードして移行する。

## Scope

- メインプロセスに設定モジュール(`src/main/settings.ts`)を追加:
  型付きスキーマ、デフォルト値マージ、アトミック書き込み(temp + rename)、
  設定ディレクトリ自動作成
- IPC 追加: `read-settings` / `update-settings`(Partial マージ)
- preload API 拡張(`window.api.readSettings` / `updateSettings`)と `index.d.ts` の型追従
- レンダラー移行: `lib/folder.ts`・`lib/fonts.ts`・`plugins/registry.ts` の
  localStorage 直参照を IPC 経由に置換、`App.tsx` の初期化を非同期ロードへ変更
- 初回起動時の 1 回限りシード: settings.json が存在しない場合、
  現行 localStorage 値を引き継いでからファイルを作成。
  シード専用モジュール `src/renderer/src/lib/legacy-settings.ts`
  (旧キーの読み取りと削除のみ担当)を新設する
- スキーマ v1: `version`, `notesFolder`, `themeId`, `disabledPlugins`, `fontSettings{ui,editor,size}`

## Non-goals

- 設定 UI(SettingsModal)の項目追加・デザイン変更はしない(保存先の差し替えのみ)
- クラウド/デバイス間同期、設定の import/export UI はしない
- macOS 標準の `~/Library/Application Support` や Electron `userData` への寄せはしない
  (ユーザー指定の XDG 風パスを全プラットフォームで使用)
- `appUserModelId` や製品表示名の変更はしない

## Assumptions

- アプリ名(= 設定ディレクトリ名)は `note-app` で確定(ユーザー選択)
- パスは全プラットフォームで `${XDG_CONFIG_HOME:-$HOME/.config}/note-app/settings.json`
  (macOS では非標準だがユーザー指示を優先)
- シングルウィンドウ・単一インスタンス前提。同時多書き込みは考慮しない(last-write-wins)
- 既存の localStorage 値がない環境(クリーンインストール)ではデフォルト値でファイルを作成

## Affected areas

- `src/main/index.ts`(IPC ハンドラ登録、settings モジュール利用)+ 新規 `src/main/settings.ts`
- `src/preload/index.ts` / `src/preload/index.d.ts`
- `src/renderer/src/lib/folder.ts`, `src/renderer/src/lib/fonts.ts`,
  `src/renderer/src/plugins/registry.ts`(localStorage 参照の除去)
- `src/renderer/src/App.tsx`(設定の一括ロードと各 setter の保存先変更)

## Design decisions

- **アプリ名 = `note-app`**(critical fork → AskUserQuestion で決定):
  候補(note-app-desktop / note-app / leafnote / markvault)から選択。
  既存 localStorage キー接頭辞 `note-app-*` と一貫し、改名は将来 定数+移行処理 で対応可能。
- **既存 4 キーを全移行**(critical fork → AskUserQuestion で決定):
  基盤のみ先に作る案より、単一ストアへ集約する方が二重管理が残らず拡張容易。
  影響範囲(folder/fonts/plugins/App)は本計画の Affected areas に収まる。
- **依存追加なし**: electron-store 等は導入せず、fs ベースの小さなモジュールを自作
  (約 100 行。要件は read/merge/atomic write のみで依存コストが見合わない)。
- **IPC はドキュメント全体読み + Partial 更新の 2 本**:
  キー毎 API は呼び出し側が増えるだけなので避ける。設定頻度は低く全件転送で十分。
- **破損時挙動**: JSON パース失敗時はファイルを `settings.json.bak` へ退避し、
  デフォルト値で再作成(起動クラッシュを防ぐ)。
- **Deviation note (2026-08-25, /work 中)**: シードはレンダラーからしか読めない
  localStorage 値を移植するため、旧キー名への参照が `lib/legacy-settings.ts`
  に限定的に残る。受入基準の「直参照ゼロ」をこの 1 ファイル例外へ修正。
  同モジュールはシード完了後に旧キーを削除し、将来バージョンで除去予定。

Critical forks: 上記の通り 2 件をユーザー確認済み。残りは合理的デフォルト+明示的仮定で解決。

Codex plan advisory (2026-08-25): HIGH 所見 1 件(自動テスト欠如)。
ユーザー裁定により部分更新: 移行漏れの grep による機械確認を Verify plan へ追加、
IPC 統合テストは tech-debt への記録で先送り。unit テスト導入は見送り
(既存 tech-debt の方針と一貫)。

## Acceptance criteria

- [ ] テーマ/フォント/プラグイン有効化状態/ノートフォルダの変更が
      `settings.json` に反映され、アプリ再起動後も復元される
- [ ] 設定ファイルは `$XDG_CONFIG_HOME/note-app/settings.json`
      (未設定時 `~/.config/note-app/settings.json`)に作成される
- [ ] 初回起動時に既存 localStorage 値が settings.json へ引き継がれる
      (localStorage が空ならデフォルト値)
- [ ] 移行完了後、対象 4 キーの `localStorage` 直参照がソース内に残らない
      (例外: シード専用の `lib/legacy-settings.ts` のみ許容。Deviation note 参照)
- [ ] settings.json が不正 JSON の場合でもアプリが起動し、
      デフォルト値で復旧する(.bak 退避を確認)
- [ ] `pnpm run lint` / `format:check` / `typecheck` / `build` がすべて通る

## Implementation outline

1. `src/main/settings.ts`: Settings 型・DEFAULT_SETTINGS・
   resolveSettingsPath()・load/save(アトミック)・merge を実装
2. `src/main/index.ts`: whenReady 後に `read-settings` / `update-settings` を登録
3. preload: api に `readSettings` / `updateSettings` を追加、d.ts に型を追記
4. レンダラー: App.tsx でマウント時に 1 回 `readSettings` し各 state を初期化、
   theme/font/folder 変更時に `updateSettings` を呼ぶよう lib 3 ファイルを差し替え
5. シード処理: settings.json 未存在 && localStorage に旧キーがある場合のみ移植
6. 旧 localStorage コードとキー定数の削除、静的検証

## Verify plan

- Static analysis checks: `pnpm run lint` / `pnpm run format:check` /
  `pnpm run typecheck` / `pnpm run build`
- Spec compliance criteria to confirm: 受入基準 6 項目を順に確認。
  加えて移行漏れの機械確認:
  `grep -rn "localStorage" src/renderer/src` で対象モジュール
  (lib/folder.ts, lib/fonts.ts, plugins/registry.ts)および旧 4 キー名
  (`note-app-folder|note-app-theme|note-app-fonts|note-app-plugins`)の
  直参照がゼロであることを確認する
- Documentation drift to check: README 等に localStorage 前提の記述があれば更新
  (`grep -r "localStorage" src/ docs/ --include="*.md"` で棚卸し)
- Evidence to capture: 各コマンドの出力ログを `docs/evidence/verify-*.log` へ、
  手元スモーク(起動→変更→再起動→復元)の結果を `docs/reports/verify-*.md` へ

## Test plan

- Unit tests: 本プロジェクトは main プロセス向けテストランナーが未整備
  (docs/tech-debt/2026-08-23 参照)。settings.ts は純関部分(merge/default)を
  将来の vitest 追加時に試験可能な形で分離しておく
- Integration tests: Electron IPC の自動統合テストは既存のテストランナー未整備
  (docs/tech-debt/2026-08-23)のため本タスクでは対象外。
  IPC ラウンドトリップは verify の手元スモークで代替し、
  「main プロセス設定モジュールの unit/IPC 統合テスト導入」を
  tech-debt に新規記録する(/work 中に docs/tech-debt/ へ追記)
- Regression tests: 手元スモーク手順を verify レポートに手順書として残す
- Edge cases: 不正 JSON / 空ファイル / 書き込み不可ディレクトリ /
  localStorage 値が壊れている場合 / XDG_CONFIG_HOME 指定あり
- Evidence to capture: スモーク実行ログと settings.json 実物のコピーを evidence 化

## Risks and mitigations

- 非同期ロード完了前の一瞬デフォルト見た目で描画される(FOUC):
  settings 未ロードの間は前回値なしの初期 UI を許容。体感問題ならロードゲートを追加
- macOS ユーザーが設定ファイルを見つけられない:
  README にパスを明記。必要なら将来的に userData への移行オプションを検討
- シードの二重実行: settings.json 存在チェックをシード条件にし、
  以後 localStorage は参照しないため再実行されない
- 書き込み失敗(権限・ディスク): IPC でエラーを返し、レンダラーは現状維持。
  致命的ではないためログのみ

## Rollout or rollback notes

- 単一 PR で revert すれば localStorage 方式に戻る(スキーマ移行は片方向だが、
  旧実装は localStorage を直接読むため復帰可能)
- settings.json が残っても害はない(旧コードは参照しない)

## Open questions

なし(critical fork 2 件はユーザー確認済み、残りは Design decisions に記録)

## Progress checklist

- [ ] Plan reviewed
- [ ] Branch created
- [ ] Implementation started
- [ ] Review artifact created
- [ ] Verification artifact created
- [ ] Test artifact created
- [ ] PR created
