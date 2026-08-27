# Daily Note Calendar

- Status: Draft
- Owner: Claude Code
- Date: 2026-08-26
- Related request: ノート一覧にあるdaily noteの年と日付を読み取っていつのdaily noteか目視できるカレンダーを作って欲しいです
- Related issue: N/A
- Type: feat
- Branch: feat/daily-note-calendar

## Objective

Create a visual calendar component that reads daily note filenames (`YYYY-MM-DD.md`) from the `daily/` directory and displays them in a month-grid view. Users can see at a glance which dates have notes, navigate between months, and click a date to open the corresponding daily note.

## Scope

- New `DailyCalendar` component rendered in the sidebar (replacing or supplementing the file tree when the calendar tab is active)
- IPC handler to list daily note filenames from the `daily/` directory
- Month-grid with prev/next navigation, today highlight, and dot/indicator on dates that have notes
- Click a date with a note → opens it as an editor tab
- Click a date without a note → creates and opens a new daily note for that date
- Styling consistent with the existing Tailwind v4 + app theme system

## Non-goals

- Week-start preference settings (hardcode Sunday start)
- Drag-and-drop or note editing from the calendar
- Recurring note templates
- Calendar data import/export
- Year-at-a-glance or heat-map views

## Assumptions

- Daily notes always follow the `YYYY-MM-DD.md` naming convention in a `daily/` subdirectory
- The `daily/` folder is at the root of the notes folder (consistent with `create-daily-note` handler)
- Users have a reasonable number of daily notes (no performance concern for listing all filenames)
- Sunday as first day of the week is acceptable as default
- Tailwind v4 utility classes are available (no additional CSS framework needed)

## Affected areas

| Area                | Files                                                                               |
| ------------------- | ----------------------------------------------------------------------------------- |
| Main process IPC    | `src/main/index.ts` — new `list-daily-notes` handler                                |
| Preload bridge      | `src/preload/index.ts` — expose `listDailyNotes`                                    |
| Preload types       | `src/preload/index.d.ts` — `DailyNoteDate` type, `listDailyNotes` signature         |
| New component       | `src/renderer/src/components/calendar/DailyCalendar/DailyCalendar.tsx`              |
| Component index     | `src/renderer/src/components/calendar/DailyCalendar/index.ts`                       |
| Sidebar integration | `src/renderer/src/components/layout/NoteSidebar/NoteSidebar.tsx` — add calendar tab |
| App state           | `src/renderer/src/App.tsx` — calendar tab state, pass-through props                 |

## Design decisions

Critical forks: None

The calendar placement as a sidebar tab (alongside file tree and git) is the natural fit given the existing tab UI pattern. No material alternative exists that would change the implementation meaningfully.

## Acceptance criteria

- [x] A `list-daily-notes` IPC handler returns all `YYYY-MM-DD.md` filenames from the `daily/` directory
- [x] A `DailyCalendar` component renders a month grid (7 columns, 5-6 rows)
- [x] The current month/year is displayed with prev/next month navigation buttons
- [x] Today's date is visually highlighted (distinct border or background)
- [x] Dates that have a daily note show a dot indicator
- [x] Clicking a date with a note opens that note in the editor
- [x] Clicking a date without a note creates a new daily note for that date and opens it
- [x] The calendar re-fetches note dates when the sidebar is opened or the tree is refreshed
- [x] The calendar respects the current app theme (dark/light via CSS custom properties)
- [x] `pnpm run lint` passes with no errors
- [x] `pnpm run build` succeeds

## Implementation outline

1. **IPC: `list-daily-notes`** — Add handler in `src/main/index.ts` that reads `<folderPath>/daily/`, filters for `YYYY-MM-DD.md` files, and returns an array of date strings. Also expose in preload bridge and types.

2. **DailyCalendar component** — Create `src/renderer/src/components/calendar/DailyCalendar/DailyCalendar.tsx`:
   - Props: `folderPath`, `onSelectNote`, `onCreateDailyNote`
   - Internal state: `currentMonth`, `currentYear`
   - On mount / when `folderPath` changes: fetch daily note dates via `window.api.listDailyNotes(folderPath)`
   - Render: header with month/year + prev/next buttons, 7-column grid (Sun-Sat), day cells with dot indicators
   - Click handler: if date has note → call `onSelectNote` with the note path; otherwise → call `onCreateDailyNote` for that date

3. **Sidebar tab integration** — Add a third tab (Calendar icon) to `NoteSidebar.tsx`. When active, render `DailyCalendar` instead of the file tree or git panel.

4. **App.tsx wiring** — Add `sidebarTab` state type to include `'calendar'`. Pass new props through to `NoteSidebar`. Implement `handleOpenDailyNote(dateStr)` that reads/creates the note and opens a tab.

5. **Date utility** — Small pure helper for generating calendar grid days (month start, padding days, total days). Can live inline in the component or as a tiny utility.

## Verify plan

- Static analysis checks: `pnpm run lint` passes, no TypeScript errors
- Spec compliance criteria: calendar shows month grid, dots on dates with notes, click opens/creates notes
- Documentation drift to check: preload types match actual IPC signatures
- Evidence to capture: screenshot of calendar with notes visible, lint/build output

## Test plan

- Unit tests: date utility functions (calendar grid generation)
- Integration tests: IPC handler reads daily note filenames correctly
- Regression tests: existing note creation, sidebar tab switching still works
- Edge cases: empty `daily/` directory, no `daily/` directory at all, month boundary (31st → 1st), leap year February
- Evidence to capture: test output, manual verification screenshots

## Risks and mitigations

| Risk                                        | Impact               | Mitigation                                      |
| ------------------------------------------- | -------------------- | ----------------------------------------------- |
| `daily/` folder doesn't exist yet           | Calendar shows empty | Graceful empty state, no crash                  |
| Large number of daily notes (years of data) | Slow IPC response    | Only read filenames (cheap), no content read    |
| Timezone issues with date parsing           | Off-by-one dates     | Use local date methods, not UTC/ISO for display |

## Rollout or rollback notes

- Feature is additive; no existing behavior changes
- Rollback: revert the branch, no data migration needed
- The new IPC handler and component are self-contained

## Open questions

- None identified — request is clear and implementation path is straightforward

## Progress checklist

- [x] Plan reviewed
- [x] Branch created
- [x] Implementation started
- [ ] Review artifact created
- [ ] Verification artifact created
- [ ] Test artifact created
- [ ] PR created
