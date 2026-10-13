# Sync-docs report: feat/live-preview

- Date: 2026-10-13
- Branch: feat/live-preview
- Phase: standard pipeline（`/work` 後の doc-maintainer。`doc-maintainer` subagent が本 harness に
  存在しないため inline fallback）

## Product-level sync

- **active plan**: `docs/plans/active/2026-10-13-live-preview.md` の Progress checklist を
  更新（Review / Verification / Test artifact を `[x]`、PR は未）。Deviations にリンク `title`
  非対応・リスト/引用の扱い・見出しタグ再利用を追記済み。
- **README.md**: 変更あり。`## Editor（ライブプレビュー）` 節を追加し、ストレージ節の
  設定キー一覧に `editor.livePreview` を追記（`settings.editor.livePreview`）。
- **AGENTS.md / CLAUDE.md**: 変更不要（短く安定を維持。機能追加のみで運用手順は不変）。
- **`.claude/rules/`**: 変更不要（パス/トピック固有ルールの追加なし）。
- **`docs/quality/`**: 変更不要（完了ワークフロー・品質ゲートは不変）。
- **`docs/architecture/data-model.md`**: 変更不要。`settings` テーブルは「設定 JSON（`local`
  1 行）」として一般的に記述されており、フィールドを列挙していない。
- **`src/preload/index.d.ts` ↔ `src/main/db/settings-model.ts`**: `SettingsEditor` /
  `EditorSettings` が一致（既存の `Settings*` ↔ `*Settings` 命名慣習に追随）。ドリフトなし。
- **`docs/tech-debt/`**: 追加 2 件（グループ浅置換 / flaky fs-watcher test）。
- **Reports created**: self-review / verify / test（`docs/reports/*-2026-10-13-live-preview.md`）。

## Harness-internal sync

skill / hook / rule / script / language pack の追加・削除・改名なし。`.agents` と `.claude` の
skill 本体は未編集（`check-skill-sync.sh` の対象外）。ドリフトなし。

## Verdict

**PASS** — README と plan progress を同期済み。その他のドキュメントはドリフトなし。
