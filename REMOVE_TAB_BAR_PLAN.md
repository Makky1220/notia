# Implementation Plan: Remove Tab Bar from Note App Desktop

## Overview

Transform the application from a multi-tab editor to a single-note view. When a note is selected from the sidebar, it becomes the active note. No tab bar will be displayed in the header.

---

## 1. Current State Analysis

### App.tsx State Management

- `openTabs: EditorTab[]` - Array of open tabs
- `activeTabId: string | null` - Currently active tab ID
- `activeTab` - Derived from `openTabs.find(t => t.id === activeTabId)`
- `selectedNote` - Derived from `activeTab?.note`

### Header/Header.tsx

- Renders tab bar with `tabs` and `activeTabId` props
- Tab click → `onSelectTab`
- Tab close → `onCloseTab`
- Graph view toggle button
- Menu button

### MarkdownEditor/MarkdownEditor.tsx

- Receives `activeTab: EditorTab | null` prop
- Uses `activeTab.id`, `activeTab.content`, `activeTab.note`
- Handles content changes via `onContentChange(tabId, content)`
- Handles save via `onSave(tabId, content)`
- Title editing uses `activeTab.note?.title`
- Tags use `noteTags` and `allTags` from parent

### mock-data.ts

- Exports `mockNoteTab: EditorTab` for Storybook stories

---

## 2. Target State

### App.tsx State Changes

| Current                       | Target                                   |
| ----------------------------- | ---------------------------------------- |
| `openTabs: EditorTab[]`       | `activeNoteId: string \| null`           |
| `activeTabId: string \| null` | (removed - use `activeNoteId`)           |
| `activeTab` (derived)         | `activeNote: NoteMeta \| null` (derived) |
| `activeTab.content`           | `activeNoteContent: string`              |
| `selectedNote`                | `activeNote`                             |

### Header/Header.tsx

- Remove all tab rendering logic
- Keep: Menu button, Graph view toggle
- Simplify props interface

### MarkdownEditor/MarkdownEditor.tsx

| Current Prop                      | Target Prop                     |
| --------------------------------- | ------------------------------- |
| `activeTab: EditorTab \| null`    | `activeNote: NoteMeta \| null`  |
| `activeTab.content`               | `activeNoteContent: string`     |
| `onContentChange(tabId, content)` | `onContentChange(content)`      |
| `onSave(tabId, content)`          | `onSave(content)`               |
| `activeTab.id` for key            | `activeNote.id` for key         |
| `activeTab.syncVersion`           | `activeNoteSyncVersion: number` |

### mock-data.ts

- Add `mockNote: NoteMeta` and `mockNoteContent: string` for stories
- Keep `mockNoteTab` for backward compatibility (or remove if no longer used)

---

## 3. Files to Modify (in order)

### 3.1 App.tsx (Primary - ~200 lines changed)

**State Changes:**

```typescript
// REMOVE:
const [openTabs, setOpenTabs] = useState<EditorTab[]>([]);
const [activeTabId, setActiveTabId] = useState<string | null>(null);
const activeTab = openTabs.find((t) => t.id === activeTabId) ?? null;
const selectedNote =
  activeTab?.type === 'note' && activeTab.note ? activeTab.note : null;

// ADD:
const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
const [activeNoteContent, setActiveNoteContent] = useState<string>('');
const [activeNoteSyncVersion, setActiveNoteSyncVersion] = useState(0);

// Derived:
const activeNote: NoteMeta | null = activeNoteId
  ? (tree.find((item) => item.type === 'note' && item.id === activeNoteId) ??
    null)
  : null;
```

**Handler Changes:**

| Current Handler                       | New Handler                                                                        |
| ------------------------------------- | ---------------------------------------------------------------------------------- |
| `openTabForNote(noteId)`              | `setActiveNote(noteId)` - loads note content via `window.api.readNote`             |
| `handleCloseTab(tabId)`               | `clearActiveNote()` - sets `activeNoteId = null`, `activeNoteContent = ''`         |
| `handleContentChange(tabId, content)` | `handleContentChange(content)` - updates `activeNoteContent`                       |
| `handleSaveNote(tabId, content)`      | `handleSaveNote(content)` - saves via `window.api.saveNote(activeNoteId, content)` |
| `handleVaultChanged()`                | Update to refresh `activeNoteContent` if `activeNoteId` changed                    |

**Keyboard shortcut handling:**

- No tab-related shortcuts exist in `KEYMAP_ACTIONS` - no changes needed

**Effect cleanups:**

- Remove `handleVaultChanged` logic for refreshing non-active tabs
- Simplify `refreshNoteTags` effect dependency to use `activeNoteId`

### 3.2 Header/Header.tsx (~50 lines changed)

**Props Interface Change:**

```typescript
// BEFORE:
interface Props {
  isOpen: boolean;
  onMenuClick: () => void;
  tabs: EditorTab[];
  activeTabId: string | null;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  mainView: 'note' | 'graph';
  onToggleMainView: () => void;
}

// AFTER:
interface Props {
  isOpen: boolean;
  onMenuClick: () => void;
  mainView: 'note' | 'graph';
  onToggleMainView: () => void;
}
```

**JSX Changes:**

- Remove entire tab rendering block (`{tabs.length > 0 && ...}`)
- Keep menu button and graph toggle button
- Simplify layout - no need for drag/no-drag regions for tabs

### 3.3 MarkdownEditor/MarkdownEditor.tsx (~80 lines changed)

**Props Interface Change:**

```typescript
// BEFORE:
interface Props {
  activeTab: EditorTab | null;
  // ...
  onContentChange: (tabId: string, content: string) => void;
  onSave: (tabId: string, content: string) => void;
  // ...
}

// AFTER:
interface Props {
  activeNote: NoteMeta | null;
  activeNoteContent: string;
  activeNoteSyncVersion: number;
  // ...
  onContentChange: (content: string) => void;
  onSave: (content: string) => void;
  // ...
}
```

**Internal Changes:**

- Replace `activeTab?.id` with `activeNote?.id` for Editor key
- Replace `activeTab?.content` with `activeNoteContent`
- Replace `activeTab?.syncVersion` with `activeNoteSyncVersion`
- Replace `activeTab?.note?.title` with `activeNote?.title`
- Update `handleContentChange` to call `onContentChange(content)` without tabId
- Update `useEffect` for auto-save to track `activeNoteContent` instead of `activeTab.content`
- Update `saveRequest` effect similarly
- Update `titleFocusRequest` effect to use `activeNote?.id`

### 3.4 Header.stories.tsx (~60 lines changed)

- Remove `tabs`, `activeTabId`, `onSelectTab`, `onCloseTab` from args
- Update stories to match new Props interface
- Remove tab-related play tests
- Keep sidebar closed, graph toggle tests

### 3.5 MarkdownEditor.stories.tsx (~40 lines changed)

- Replace `activeTab` with `activeNote`, `activeNoteContent`, `activeNoteSyncVersion`
- Update `onContentChange` and `onSave` mock signatures
- Add new props to story args
- Update `FocusesTitleOnCreate` and `TitlesUntitledNoteAfterCreate` to use new props

### 3.6 mock-data.ts (~10 lines changed)

- Add exports:

```typescript
export const mockNote: NoteMeta = {
  id: 'note-note-app',
  title: 'note-app',
  folderId: 'folder-projects',
  updatedAt: 1,
};

export const mockNoteContent = sampleMarkdown;
```

- Keep `mockNoteTab` for any remaining uses (or remove if unused)

---

## 4. Key Logic Changes Detail

### 4.1 setActiveNote(noteId) - Replaces openTabForNote

```typescript
const setActiveNote = useCallback(
  async (noteId: string) => {
    if (activeNoteId === noteId) return; // Already active

    const note = await window.api.readNote(noteId);
    if (!note) return;

    setActiveNoteId(noteId);
    setActiveNoteContent(note.content);
    setActiveNoteSyncVersion(0);
  },
  [activeNoteId],
);
```

### 4.2 clearActiveNote() - Replaces handleCloseTab

```typescript
const clearActiveNote = useCallback(() => {
  setActiveNoteId(null);
  setActiveNoteContent('');
  setActiveNoteSyncVersion(0);
}, []);
```

### 4.3 handleContentChange(content)

```typescript
const handleContentChange = useCallback((content: string) => {
  setActiveNoteContent(content);
}, []);
```

### 4.4 handleSaveNote(content)

```typescript
const handleSaveNote = useCallback(
  async (content: string) => {
    if (!activeNoteId) return;
    await window.api.saveNote(activeNoteId, content);
    scheduleGraphRefresh();
  },
  [activeNoteId, scheduleGraphRefresh],
);
```

### 4.5 handleVaultChanged - Simplified

- Remove logic for refreshing non-active tabs
- Only refresh active note content if it changed on disk
- Simplified to:

```typescript
const handleVaultChanged = useCallback(
  async (_relPaths: string[]) => {
    await refreshTree();
    await refreshTrashedNotes().catch(() => {});
    if (mainView === 'graph') await refreshGraph();

    const nextTags = await refreshTags().catch(() => tags);
    setSelectedTagIds((prev) =>
      prev.filter((id) => nextTags.some((t) => t.id === id)),
    );
    await refreshTagFilteredNotes(selectedTagIds);
    await refreshNoteTags(activeNoteId);

    // Refresh active note if it changed on disk
    if (activeNoteId) {
      const note = await window.api.readNote(activeNoteId);
      if (note && note.content !== activeNoteContent) {
        setActiveNoteContent(note.content);
        setActiveNoteSyncVersion((v) => v + 1);
      }
    }
  },
  [
    activeNoteId,
    activeNoteContent,
    mainView,
    refreshGraph,
    refreshNoteTags,
    refreshTagFilteredNotes,
    refreshTags,
    refreshTrashedNotes,
    refreshTree,
    selectedTagIds,
    tags,
  ],
);
```

### 4.6 handleSelectNote - Simplified

```typescript
const handleSelectNote = useCallback(
  (item: TreeItem) => {
    if (item.type === 'note') {
      void setActiveNote(item.id);
    }
  },
  [setActiveNote],
);
```

### 4.7 handleCreateNote - Updated

```typescript
const handleCreateNote = useCallback(async () => {
  const note = await window.api.createNote({});
  await refreshTree();
  await setActiveNote(note.id);
  setTitleFocusRequest((n) => n + 1);
}, [refreshTree, setActiveNote]);
```

### 4.8 handleCreateDailyNote / handleCalendarCreateDailyNote - Updated

Similar pattern - call `setActiveNote(note.id)` after creation

### 4.9 handleDeleteNode - Updated

- When deleting the active note, call `clearActiveNote()`

```typescript
const handleDeleteNode = useCallback(
  async (node: TreeItem) => {
    if (node.type === 'folder') {
      const deletedNoteIds = await window.api.deleteFolder(node.id);
      if (activeNoteId && deletedNoteIds.includes(activeNoteId)) {
        clearActiveNote();
      }
    } else {
      await window.api.deleteNote(node.id);
      if (activeNoteId === node.id) {
        clearActiveNote();
      }
    }
    await refreshTree();
    await refreshTrashedNotes().catch(() => {});
  },
  [activeNoteId, clearActiveNote, refreshTree, refreshTrashedNotes],
);
```

### 4.10 handleRenameNode - Updated

```typescript
const handleRenameNode = useCallback(
  async (node: TreeItem, newName: string) => {
    if (node.type === 'folder') {
      await window.api.renameFolder(node.id, newName);
    } else {
      if (newName === node.title) return;
      await window.api.renameNote(node.id, newName);
      // If renaming active note, tree refresh will pick up new title
    }
    await refreshTree();
  },
  [refreshTree],
);
```

### 4.11 refreshNoteTags effect - Updated

```typescript
useEffect(() => {
  void refreshNoteTags(activeNoteId ?? null);
}, [refreshNoteTags, activeNoteId]);
```

### 4.12 MarkdownEditor props passed from App.tsx

```typescript
<MarkdownEditor
  activeNote={activeNote}
  activeNoteContent={activeNoteContent}
  activeNoteSyncVersion={activeNoteSyncVersion}
  viewMode={viewMode}
  livePreview={livePreview}
  vimMode={vimMode}
  onViewModeChange={setViewMode}
  onContentChange={handleContentChange}
  onSave={handleSaveNote}
  saveRequest={saveRequest}
  titleFocusRequest={titleFocusRequest}
  onEditorViewReady={(view) => { editorViewRef.current = view; }}
  onRename={(noteId, newTitle) => {
    const node = tree.find(n => n.type === 'note' && n.id === noteId);
    if (node) void handleRenameNode(node, newTitle);
  }}
  noteTags={noteTags}
  allTags={tags}
  onAddTag={handleAddNoteTag}
  onRemoveTag={handleRemoveNoteTag}
  onAttachImage={(input) => window.api.attachImage(input)}
  onPickImages={() => void handlePickImages()}
  getPathForFile={(file) => window.api.getPathForFile(file)}
  onImageError={flashStatus}
/>
```

---

## 5. Acceptance Criteria

### Visual

- [ ] No tab bar visible in header
- [ ] Header shows only: Menu button (left), Graph toggle (right)
- [ ] Window dragging works on header empty space

### Functionality

- [ ] Clicking a note in sidebar opens it in editor
- [ ] Only one note can be open at a time
- [ ] Switching notes in sidebar loads new note content
- [ ] Note content persists when switching between notes (auto-save works)
- [ ] Creating new note opens it immediately
- [ ] Daily notes work correctly
- [ ] Deleting active note clears editor
- [ ] Renaming active note updates title in editor
- [ ] Save (Ctrl+S) works
- [ ] Tags work on active note
- [ ] Graph view toggle works
- [ ] Vault change detection refreshes active note if modified externally

### Storybook

- [ ] Header stories pass (WithTabs → removed, EmptyTabs → updated, SidebarClosed → updated, GraphToggle → updated)
- [ ] MarkdownEditor stories pass (all variants work with new props)

### Tests

- [ ] All existing tests pass (`pnpm run test`)
- [ ] TypeScript compiles (`pnpm run typecheck`)
- [ ] Linting passes (`pnpm run lint`)

---

## 6. Implementation Order

1. **App.tsx** - Core state and handler changes (largest change)
2. **Header/Header.tsx** - Remove tab rendering, simplify props
3. **MarkdownEditor/MarkdownEditor.tsx** - Update props interface and internal logic
4. **Header.stories.tsx** - Update stories
5. **MarkdownEditor.stories.tsx** - Update stories
6. **mock-data.ts** - Add new mock exports
7. **Verify** - Run tests, typecheck, lint

---

## 7. Risk Mitigation

| Risk                   | Mitigation                                                          |
| ---------------------- | ------------------------------------------------------------------- |
| Breaking auto-save     | Carefully migrate `saveTimerRef` logic to track `activeNoteContent` |
| Vault change conflicts | Test external modification of active note while editing             |
| Title focus on create  | Ensure `titleFocusRequest` works with `activeNote?.id`              |
| Storybook regressions  | Update all stories before running tests                             |
| Tree item selection    | Verify `handleSelectNote` correctly triggers note load              |

---

## 8. Files NOT Modified

- `preload/index.d.ts` - `EditorTab` type kept for backward compatibility (or remove if unused elsewhere)
- `keymap-catalog.ts` - No tab-related shortcuts exist
- `NoteSidebar` - No changes needed, it calls `onSelectNote` which we update
- `GraphView` - No changes needed
- `SettingsModal` - No changes needed
- Main process code - No changes needed

---

## 9. Estimated Effort

- App.tsx: ~2 hours
- Header.tsx: ~30 minutes
- MarkdownEditor.tsx: ~1 hour
- Stories: ~45 minutes
- Testing/Verification: ~45 minutes
- **Total: ~5 hours**

---

## 10. Commit Strategy

Single commit with conventional commit message:

```
refactor(app): remove tab bar, switch to single note view

- Replace openTabs/activeTabId with activeNoteId/activeNoteContent state
- Remove tab rendering from Header component
- Update MarkdownEditor to use activeNote/content props
- Simplify vault change handling for single active note
- Update Storybook stories for new component APIs
```
