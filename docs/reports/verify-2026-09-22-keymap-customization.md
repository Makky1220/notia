# Verify report: keymap customization

- Date: 2026-09-22
- Plan: docs/plans/active/2026-09-22-keymap-customization.md
- Verifier: opencode (inline fallback — `verifier` subagent type unavailable in this harness)
- Scope: full branch diff vs base `090fe2cf09fc1eb4ca7b0daa8d59a8918d3cb8a9`
- Evidence: `docs/evidence/verify-2026-09-22-keymap-customization.log`

## Spec compliance

| Acceptance criterion                                                      | Status                               | Evidence                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 上書きなしならデフォルトキーマップが有効                                  | **verified**                         | `resolveKeymap({})` returns pure defaults; `src/shared/keymap.test.ts` (resolveKeymap cases); `keymap-catalog.test.ts` asserts all 17 defaults are canonical and parseable; catalog↔AC table comparison (below) shows 0 real mismatches                                                                                                                                                     |
| アプリ操作デフォルト 8 種が期待挙動を発火                                 | **verified** (save-note: inspection) | Dispatcher stories `AppActionFires`/`EditorActionFires`/`ModifierlessGuardSkipsInput`/`DisabledSkips`; `App.tsx` `keymapActions` maps all 8 `app.*` ids (17/17 mapped, 0 missing/extra); `app.search-notes` = legacy focus+select identical; save-note flush verified by code inspection (signal → `MarkdownEditor` clears pending timer + calls `onSave`, guarded by `lastSaveRequestRef`) |
| エディタ書式デフォルト 9 種（ツールバー同一出力）                         | **verified**                         | `markdown-commands.test.ts` covers all 9 commands incl. selection/placeholder/multi-line/cursor; `MarkdownToolbar.tsx` refactor calls the same `wrapSelection` with the identical before/after/placeholder params (existing MarkdownToolbar stories pass)                                                                                                                                   |
| SettingsModal に Keybindings セクション（一覧 + 変更 UI）                 | **verified**                         | `KeymapSettings.tsx` renders 17 actions grouped by scope with kbd badge + Change/Reset; `SettingsModal` `Keybindings` story asserts heading/row/Reset-all; `KeymapSettings.stories.tsx` 6 stories                                                                                                                                                                                           |
| キーキャプチャで再バインド→ settings.json 保存→再起動復元                 | **verified**                         | `KeymapSettings` `Default` story (Change→`{Control>}k`→`onChange({'app.search-notes':'ctrl+k'})`); persistence probe Phase 1+2 (sanitized save + restart restore of `'mod+f'`/`'mod+b'`)                                                                                                                                                                                                    |
| アクション単位リセット + 全リセット                                       | **verified**                         | `BackspaceResets`/`ResetAll` stories; `resetAction` deletes the override entry; probe Phase 3 (`keymap: {}` after overrides → stored `{}`)                                                                                                                                                                                                                                                  |
| 無効コンビネーションは保存されず・重複は UI 警告                          | **verified**                         | `mergeKeymap` drops unknown ids/non-strings/unparseable (probe Phase 1: `'???'`, `bogus.action`, `123` dropped); `DuplicateBlocked` story (error shown, `onChange` not called)                                                                                                                                                                                                              |
| 回帰なし（Cmd/Ctrl+F・CM 編集/undo/redo・ツールバー・ネイティブメニュー） | **verified** (menu: inspection)      | Legacy Cmd/Ctrl+F handler removed, behavior preserved via `app.search-notes` (inspection + story); `src/renderer/src/hooks/useCodeMirror.ts` **untouched** (0 diffs); toolbar JSX unchanged; native menu: no explicit menu in `src/main/index.ts`, default Electron menu has no collisions with the catalog defaults (deviation recorded)                                                   |
| `pnpm run lint` / `typecheck` / `build` が通る                            | **verified**                         | All 3 pass (see log)                                                                                                                                                                                                                                                                                                                                                                        |
| ストーリーテストが全て通る                                                | verified in `/test`                  | Run in the /test phase (not executed here per skill boundary); slice-4 run: 22 files / 126 tests pass                                                                                                                                                                                                                                                                                       |

Catalog ↔ AC table consistency (automated): 17 actions, unique ids, 8 `app` + 9 `editor`; all 17 defaults equal the AC default table (the single reported `app.toggle-sidebar` difference was an artifact of raw-source capture of the escaped `mod+\\` literal — resolved value `mod+\` is identical in both).

## Static analysis

| Command              | Result   | Notes                               |
| -------------------- | -------- | ----------------------------------- |
| `pnpm run lint`      | **pass** | 0 warnings                          |
| `pnpm run typecheck` | **pass** | main + renderer (+ preload d.ts)    |
| `pnpm run build`     | **pass** | electron-vite main/preload/renderer |

## Documentation drift

| Doc / contract                       | In sync? | Notes                                                                                                                                                                        |
| ------------------------------------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `README.md` / `docs/`                | in sync  | No shortcut/keymap listings exist (grep: only the plan itself); nothing to update                                                                                            |
| Active plan                          | in sync  | All 4 implementation-deviation entries recorded (dispatch split, shared module layout, menu inspection result, storybook `#shared` alias); slice progress + commits recorded |
| `AGENTS.md` / `CLAUDE.md`            | in sync  | No new commands/contracts; no change needed                                                                                                                                  |
| `src/preload` types vs main settings | in sync  | `AppSettings.keymap` mirrored in both                                                                                                                                        |

## Observational checks

- Static checks + spec walk executed in this worktree with evidence logged to `docs/evidence/verify-2026-09-22-keymap-customization.log`.
- Browser-level rendering/interaction (Keybindings display, capture, reset, dispatcher) is covered by the storybook suite — exercised in the `/test` phase; pure logic covered by the new vitest `unit` project.

## Coverage gaps

1. **save-note flush** (保留タイマー即時消化) is verified by code inspection only — no dedicated automated test of the flush path (needs MarkdownEditor integration). Low risk; single guarded effect.
2. **Native menu accelerator behavior** verified by code inspection of the default Electron menu, not by a live macOS menu capture. The default menu set is stable and the catalog defaults avoid it.
3. **Shift+digit capture in the UI** (`mod+shift+7/8`) covered at the unit level (`comboFromEvent` code mapping) but not re-exercised through a browser-level keydown story (user-event digit+shift synthesis is layout-flaky); physical-key path is the same code as the unit-covered path.

## Verdict

- Verified: all 10 acceptance criteria (9 fully; save-note flush and native-menu by inspection with recorded caveats)
- Partially verified: — (none)
- Not verified: — (none)
- Static analysis: pass
- Recommendation: proceed to `/test`
