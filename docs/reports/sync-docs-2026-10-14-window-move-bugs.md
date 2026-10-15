# Sync-docs report: feat/window-move-bugs

- Date: 2026-10-14
- Branch: feat/window-move-bugs
- Phase: standard pipeline（`/work` 後の doc-maintainer。本 harness に `doc-maintainer`
  subagent が存在しないため inline fallback）

## Product-level sync

- **active plan**: `docs/plans/active/2026-10-14-window-move-bugs.md` の Progress checklist を
  更新（Implementation / Review / Verification / Test artifact を `[x]`、PR は未）。
- **README.md**: 変更不要。`## UI / Theme` 節の「ウィンドウ上部のタブバーとサイドバー上部は
  連続したドラッグ領域」は、今回のバグ（タブがあるとタブ列全体が `no-drag` になり空きが
  ドラッグできなかった）が README の記述から乖離していた状態を、コード側で記述に合わせて
  戻したもの。修正後は README の記述が実挙動と一致するため更新しない（タブチップ自体が
  `no-drag` である点は UI の操作要素として自明で、追記は不要と判断）。
- **AGENTS.md / CLAUDE.md**: 変更不要（短く安定を維持。1 コンポーネント内の修正で運用
  手順は不変）。
- **`.claude/rules/`**: 変更不要（パス/トピック固有ルールの追加なし）。
- **`docs/quality/`**: 変更不要（完了ワークフロー・品質ゲートは不変）。
- **`docs/tech-debt/`**: 追加なし（self-review で deferred な負債は検出されず）。
- **Reports created**: self-review / verify / test（`docs/reports/*-2026-10-14-window-move-bugs.md`）。

## Harness-internal sync

skill / hook / rule / script / language pack の追加・削除・改名なし。`Header.tsx` と
`Header.stories.tsx` のみの変更で、harness 構造への影響はない。`.agents` と `.claude` の
skill 本体は未編集。ドリフトなし。

## Verdict

**PASS** — plan progress を同期済み。README はコードを記述に合わせたため変更不要。その他の
ドキュメントはドリフトなし。
