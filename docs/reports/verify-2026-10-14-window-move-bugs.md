# Verify report: ノートタブがあるときもタブバーの空きでウィンドウを移動する

- Date: 2026-10-14
- Plan: `docs/plans/active/2026-10-14-window-move-bugs.md`
- Verifier: OpenCode (main context — inline fallback; no `verifier` subagent in this runtime)
- Scope: `git diff main...HEAD` — `Header.tsx`, `Header.stories.tsx`
- Evidence: `docs/evidence/verify-2026-10-14-window-move-bugs.log`

## Spec compliance

| Acceptance criterion                                                                                                           | Status        | Evidence                                                                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------ | ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| タブ 0 件のとき、メニューボタン以外のヘッダーをドラッグするとウィンドウが動く（ヘッダー内の `no-drag` はメニューボタン側だけ） | Met           | `EmptyTabs` play asserts exactly one `no-drag` node inside `<header>` and that it contains the menu button; passed in chromium. Structure: `Header.tsx` tab column is not rendered when `tabs.length === 0`; the remaining `flex-1` wrapper is explicit `drag`. |
| タブが 1 件以上で右側に空きがあるとき、その空きをドラッグするとウィンドウが動く（タブ列の `no-drag` は残り幅いっぱいではない） | Met           | `WithTabs` / `SidebarClosed` play assert `appRegion(tabColumn.parentElement) === 'drag'` and `tabColumn.width < dragWrapper.width`; passed in chromium.                                                                                                         |
| タブ本体のクリックで選択でき、閉じるボタンでタブが閉じる                                                                       | Met           | `WithTabs` play clicks the "Second" chip → `onSelectTab('tab-2')`, then clicks the first "Close tab" → `onCloseTab('tab-1')`; passed.                                                                                                                           |
| タブが幅を超えるときはタブ列だけ横スクロールし、タブのクリックと閉じるはスクロール後も動く                                     | Partially met | The `overflow-x-auto` container is now the content-width `no-drag` column (structure confirms the scroll boundary). The stories do not force overflow, so scroll-then-click is not directly exercised by an automated test.                                     |
| サイドバーを閉じた macOS で、信号機ボタンとメニューボタンが重ならず、メニューボタンは押せる                                    | Partially met | `SidebarClosed` play asserts the menu button is inside a `no-drag` ancestor and that clicking it calls `onMenuClick`. The `ml-18` traffic-light clearance and the absence of visual overlap are unchanged code and were not re-measured.                        |
| サイドバー上端の見た目と操作は変わらない                                                                                       | Met           | `NoteSidebar.tsx` is not in the diff (`git diff main...HEAD --stat`); its drag region is untouched.                                                                                                                                                             |

## Static analysis

| Command                                                                | Result | Notes                                                                                                                                      |
| ---------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `./scripts/run-static-verify.sh` (scope=changed, languages=typescript) | Pass   | "All verifiers passed." Runs `pnpm run lint` and `pnpm run typecheck`.                                                                     |
| `pnpm run lint` (oxlint)                                               | Pass   | Exit 0. Warnings only; the one on `Header.tsx:29` (`react(set-state-in-effect)`) is pre-existing (`isMac` effect, unchanged in this diff). |
| `pnpm run typecheck` (tsc node + web)                                  | Pass   | No errors.                                                                                                                                 |
| `pnpm exec oxfmt --check` on the changed files                         | Pass   | `Header.tsx`, `Header.stories.tsx`, and the plan are formatted.                                                                            |

## Documentation drift

| Doc / contract                                     | In sync? | Notes                                                                                                                                                        |
| -------------------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `README.md` / `AGENTS.md` / `.claude/rules/`       | Yes      | No documented behavior or contract mentions the header drag regions; the change is internal to one component.                                                |
| `docs/plans/active/2026-10-14-window-move-bugs.md` | Yes      | Plan matches the implemented structure (drag wrapper, content-width `no-drag` column, conditional render). Progress checklist is updated after the pipeline. |
| `.claude/rules/ralph/typescript.md`                | Yes      | No interface, naming, or tooling changes.                                                                                                                    |

## Observational checks

- `pnpm exec vitest run --project storybook src/renderer/src/components/layout/Header/Header.stories.tsx` → 3 passed in headless chromium. Confirms the `-webkit-app-region` inline values and the DOM ancestry used by the assertions.
- Real-window drag cannot be reproduced in Storybook or CI; it requires a DevTools-closed Electron window (see Coverage gaps).

## Coverage gaps

- **Real window dragging** (`titleBarStyle: 'hidden'` + `-webkit-app-region`) is an Electron/Chromium native behavior. Storybook can only assert the DOM region attributes, not the actual window move. Manual verification in `pnpm run dev` with DevTools closed is required.
- **Horizontal overflow + click**: not exercised by an automated test (no story forces tab overflow).
- **Traffic-light clearance**: visual only.

## Verdict

- Verified: Root-cause fix, drag/no-drag region structure (tabs present and absent), tab select/close, menu button clickability, no sidebar regression, lint/typecheck/format all pass.
- Partially verified: Horizontal-scroll-then-click; macOS traffic-light non-overlap.
- Not verified: Actual window movement by dragging (native behavior; requires manual check).
