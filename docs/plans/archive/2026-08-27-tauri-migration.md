# Electron → Tauri マイグレーション

- Status: Draft
- Owner: Claude Code
- Date: 2026-08-27
- Related request: ElectronアプリをTauriに移行
- Related issue: N/A
- Type: feat
- Branch: feat/tauri-migration

## Objective

Electron ベースのノートアプリを Tauri v2 に移行し、アプリサイズの削減とパフォーマンスの改善を実現する。フロントエンド（React + CodeMirror + Markdown パイプライン）は維持し、メインプロセス/プリロード層のみを Rust に書き換える。

## Scope

### Phase 1: Tauri プロジェクト初始化

- `tauri init` でプロジェクト構造を生成
- `tauri.conf.json` の設定（ウィンドウ、権限、ビルド設定）
- Vite 設定の統合（既存の renderer をそのまま利用）

### Phase 2: Rust バックエンド（IPC コマンド）

- 25個の IPC チャネルを Tauri command に変換:
  - ファイル操作（10チャンネル）: `std::fs` で実装
  - 日次ノート（3チャンネル）: `std::fs` で実装
  - 設定（2チャンネル）: `tauri-plugin-store` または JSON 直接操作
  - フォルダ選択（1チャンネル）: `tauri-plugin-dialog`
  - Git操作（10チャンネル）: `git2` クレート または `tauri-plugin-shell` で git CLI を呼ぶ
  - ウィンドウリサイズ（1チャンネル）: Tauri の `WebviewWindow` API

### Phase 3: フロントエンド接続

- `window.api.*` 呼び出しを `invoke('command_name', { args })` に置換
- TypeScript 型定義の更新（`src/types/tauri.d.ts`）
- Preload の概念削除（Tauri には存在しない）

### Phase 4: ビルド・パッケージング

- `electron-builder.yml` → `tauri.conf.json` のパッケージング設定変更
- macOS notarization: Tauri の Apple Developer Account 設定に移行
- アイコン・リソースの設定

## Non-goals

- フロントエンドのリファクタリング（React/CodeMirror/Markdown は現状維持）
- プラグインシステムの変更（CSS 変数ベースの仕組みは維持）
- テーマの変更
- 機能追加（移行のみ）

## Assumptions

- Tauri v2 を使用（stable リリース）
- Rust は Tauri の標準的なコマンドのみ使用（複雑な自定義 Crate は回避）
- Git 操作は `git2` クレートを使用（git CLI への依存を排除）
- `window.electron` API はレンダラーで未使用であるため、移行対象外

## Affected areas

| ファイル/ディレクトリ         | 変更内容                         |
| ----------------------------- | -------------------------------- |
| `src-tauri/` (新規)           | Rust バックエンド全体            |
| `src/renderer/`               | `window.api.*` → `invoke()` 置換 |
| `src/types/tauri.d.ts` (新規) | Tauri command 型定義             |
| `package.json`                | スクリプト・デパスの更新         |
| `electron.vite.config.ts`     | 削除（Vite 設定に統合）          |
| `src/main/`                   | 削除（Rust に置換）              |
| `src/preload/`                | 削除（Tauri には概念なし）       |
| `electron-builder.yml`        | 削除                             |
| `tauri.conf.json` (新規)      | Tauri 設定                       |

## Design decisions

### Critical fork: Git 操作の実装方針

**Decision**: `git2` クレートを使用する。

**Chosen option**: `git2` — Rust ネイティブの Git 実装。外部 CLI への依存がなく、より信頼性が高い。

**Rationale**: `simple-git`（Node）は子プロセスで `git` CLI を呼んでいた。Tauri でも同じアプローチ（`tauri-plugin-shell`）が可能だが、`git2` の方が：(1) git のインストール不要、(2) エラーハンドリングが型安全、(3) パフォーマンスが良い。ただし `git push` は認証が必要なため、`git2` + `git2-credential` で対応。

### Critical fork: 設定ストレージ

**Decision**: `tauri-plugin-store` を使用する。

**Chosen option**: `tauri-plugin-store` — Tauri 公式プラグイン。跨プラットフォームの設定保存を簡潔に実装。

**Rationale**: 現状 `~/.config/note-app/settings.json` に直接保存。`tauri-plugin-store` は同等の機能を提供し、更に安全なストレージオプションも将来追加可能。

## Acceptance criteria

- [ ] `tauri dev` でアプリが起動し、既存の React UI が表示される
- [ ] ファイル操作（読み書き・作成・削除・リネーム）が正常に動作する
- [ ] フォルダ選択ダイアログが表示され、選択したフォルダのツリーが表示される
- [ ] 日次ノートの作成・一覧表示が動作する
- [ ] Git 操作（init, status, add, commit, push, pull, diff）が動作する
- [ ] 設定の読み書きが動作する
- [ ] ウィンドウリサイズが動作する
- [ ] macOS / Windows / Linux でビルドが成功する
- [ ] アプリサイズが Electron 版より著しく小さい（目標: 50% 削減以上）
- [ ] 既存のテスト（Storybook、Vitest）が引き続き動作する

## Implementation outline

### Slice 1: Tauri プロジェクト初始化

1. `npm create tauri-app` で初期化（React + TypeScript）
2. `tauri.conf.json` を設定（ウィンドウサイズ、タイトル、バンドルID）
3. Vite 設定を調整（既存の `src/renderer/` をエントリポイントに）
4. `pnpm run tauri dev` で空のウィンドウが表示されることを確認

### Slice 2: Rust バックエンド — ファイル操作

1. `src-tauri/src/commands/file.rs` を作成
2. 10個のファイル操作コマンドを実装:
   - `read_note`, `create_note`, `save_note`, `delete_note`, `rename_note`
   - `read_directory_tree`, `create_folder`, `delete_folder`, `rename_folder`
   - `select_folder`（`tauri-plugin-dialog`）
3. `src-tauri/src/commands/mod.rs` でモジュール登録

### Slice 3: Rust バックエンド — 日次ノート・設定

1. `src-tauri/src/commands/daily_note.rs` を作成
2. 3個の日次ノートコマンドを実装
3. `src-tauri/src/commands/settings.rs` を作成
4. `tauri-plugin-store` で設定コマンドを実装

### Slice 4: Rust バックエンド — Git 操作

1. `src-tauri/src/commands/git.rs` を作成
2. `git2` クレートで 10個の Git コマンドを実装:
   - `git_check`, `git_init`, `git_status`
   - `git_add`, `git_unstage`, `git_commit`
   - `git_push`, `git_pull`, `git_add_remote`, `git_diff`
3. エラーハンドリングの統一（`GitError` 型）

### Slice 5: フロントエンド接続

1. `src/types/tauri.d.ts` で TypeScript 型定義を作成
2. ヘルパー関数 `src/lib/tauri-api.ts` を作成（`invoke` ラッパー）
3. `App.tsx` と `DailyCalendar.tsx` の `window.api.*` 呼び出しを置換
4. すべての動作確認

### Slice 6: ビルド・パッケージング

1. `tauri.conf.json` のバンドル設定を完成
2. macOS notarization 設定
3. Windows / Linux ビルド設定
4. アイコン・リソースの設定
5. `pnpm run tauri build` で全プラットフォームビルド確認

### Slice 7: クリーンアップ

1. Electron 関連ファイルの削除（`src/main/`, `src/preload/`, `electron.vite.config.ts`, `electron-builder.yml`）
2. `package.json` のスクリプト・デパス更新
3. `README.md` の更新
4. 最終テスト・検証

## Verify plan

- Static analysis checks:
  - `cargo clippy` で Rust コードの lint
  - `pnpm run lint` でフロントエンドの lint
  - `pnpm run format:check` でフォーマット確認
- Spec compliance criteria to confirm:
  - すべての IPC チャネルが Tauri command として実装済み
  - TypeScript 型定義が最新
  - 既存のテストが全てパス
- Documentation drift to check:
  - README のインストール手順が最新
- Evidence to capture:
  - `cargo clippy` 出力
  - ビルド出力サイズ比較（Electron vs Tauri）
  - 全プラットフォームビルド結果

## Test plan

- Unit tests:
  - Rust コマンドのユニットテスト（`cargo test`）
  - フロントエンドの既存テスト（Vitest）
- Integration tests:
  - `tauri dev` での手動動作確認（全機能）
  - Storybook での UI 確認
- Regression tests:
  - 既存の全テストがパスすること
- Edge cases:
  - 大きなファイルの読み書き
  - 読み書き権限のないディレクトリへのアクセス
  - Git リポジトリ外での Git 操作
  - オフライン環境での Git push/pull
- Evidence to capture:
  - `cargo test` 出力
  - `pnpm run test` 出力（あれば）
  - ビルド出力の比較表

## Risks and mitigations

| Risk                                     | Likelihood | Impact | Mitigation                                                       |
| ---------------------------------------- | ---------- | ------ | ---------------------------------------------------------------- |
| `git2` クレートの学習コスト              | Medium     | Medium | Tauri の `shell` プラグインで git CLI を呼ぶフォールバックを用意 |
| macOS notarization の設定複雑化          | Medium     | Low    | Tauri の公式ドキュメントに従い、段階的に設定                     |
| 既存 Storybook ストーリーの互換性        | Low        | Low    | Tauri 環境でも Vite が共通のため、大部分は動作する               |
| プラグインシステム（CSS 変数）の動作確認 | Low        | Low    | レンダラーは従来通りブラウザ環境で動作するため影響なし           |

## Rollout or rollback notes

- **ロールアウト**: 段階的に移行。Slice 1-3 で基本機能を動かし、Slice 4 で Git、Slice 5 で接続、Slice 6 でパッケージング
- **ロールバック**: Electron 版はブランチを分岐しているため、元の状態に戻せる
- **併存期間**: 開発中は Electron 版と Tauri 版を並行して動作確認可能

## Open questions

- `git push` の認証方式: SSH key か HTTPS token か。`git2` で両方対応可能だが、設定 UI の設計が必要
- macOS の権限: 現状 `electron-builder.yml` で camera/microphone/Documents/Downloads の権限を要求しているが、Tauri では必要的りに変更

## Progress checklist

- [x] Plan reviewed
- [x] Branch created (feat/tauri-migration)
- [x] Slice 1: Tauri プロジェクト初始化 (d27823c)
- [x] Slice 2: Rust バックエンド — ファイル操作 (6a8cace)
- [x] Slice 3: Rust バックエンド — 日次ノート・設定 (35f819a)
- [x] Slice 4: Rust バックエンド — Git 操作 (86b0eda)
- [x] Slice 5: フロントエンド接続 (33bc748, d45a78b)
- [ ] Slice 6: ビルド・パッケージング
- [ ] Slice 7: クリーンアップ
- [ ] Review artifact created
- [ ] Verification artifact created
- [ ] Test artifact created
- [ ] PR created
