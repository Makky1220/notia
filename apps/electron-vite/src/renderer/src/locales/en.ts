export const en = {
  templateSelector: {
    title: 'Create new note',
    close: 'Close',
    placeholder: 'Search templates…',
    notFound: 'No templates found',
    blankNote: 'Blank note',
    emptyNote: 'Empty note',
    builtin: 'Builtin',
    emptyTemplate: '(Empty template)',
    hint1: 'Templates are',
    hint2: 'saved as .md files in',
    hint3: '.notia/templates/.',
    cancel: 'Cancel',
    ariaLabel: 'Select template',
    ariaFilterLabel: 'Template search',
  },
  app: {
    vaultChoose: {
      title: 'Choose a vault folder',
      description:
        'Notes are stored as Markdown files in a folder you choose. Select a folder to get started — this step is required.',
      button: 'Choose folder…',
    },
    status: {
      imported: 'Imported {{count}}, skipped {{skipped}} ({{failed}} failed)',
      importedNoFail: 'Imported {{count}}, skipped {{skipped}}',
      exported: 'Exported {{exported}}, skipped {{skipped}}',
      failedToInsertImage: 'Failed to insert image',
      noteRestored: 'Note restored',
      failedToRestoreNote: 'Failed to restore note',
      noteDeleted: 'Note permanently deleted',
      failedToDeleteNote: 'Failed to delete note',
      trashEmpty: 'Trash is empty',
      trashedNotesDeleted: '{{count}} note(s) permanently deleted',
      failedToEmptyTrash: 'Failed to empty trash',
      failedToCreateTag: 'Failed to create tag',
      failedToCreateNote: 'Failed to create note',
      failedToRenameTag: 'Failed to rename tag',
      failedToUpdateTagColor: 'Failed to update tag color',
      failedToReorderTags: 'Failed to reorder tags',
      failedToDeleteTag: 'Failed to delete tag',
      failedToUpdateNoteTags: 'Failed to update tags',
      noActiveNoteToSave: 'No active note to save',
      failedToExecuteCommand: 'Failed to execute command',
      confirmDeleteNote: 'Delete this note permanently?',
      confirmDeleteAllTrash: 'Permanently delete all trashed notes?',
    },
  },
  settings: {
    section: {
      general: 'General',
      appearance: 'Appearance',
      editor: 'Editor',
      graph: 'Graph',
      keybindings: 'Keybindings',
    },
    language: 'Language',
    languageJa: 'Japanese',
    languageEn: 'English',
    vault: {
      label: 'Vault',
      noFolder: 'No folder selected',
      button: 'Choose folder…',
      gitNotFound:
        'git was not found on this machine. Notes are still saved as Markdown files, but automatic version snapshots (auto-commit) are disabled.',
    },
    appearance: {
      label: 'Appearance',
      transparentBackground: 'Transparent background',
      transparentBackgroundDesc: (supported: boolean) =>
        supported
          ? 'Blur the desktop behind the window (macOS vibrancy / Windows acrylic).'
          : 'Not supported on this platform.',
      enabled: 'Enabled',
      font: 'Font',
      uiFont: 'UI Font',
      editorFont: 'Editor / Preview Font',
      fontSize: 'Editor / Preview Font Size (px)',
      enterFontStack:
        'Enter any font name or a comma-separated font family stack. Missing fonts automatically fall back to the next available family and are flagged below each field.',
    },
    editor: {
      label: 'Editor',
      livePreview: 'Live preview',
      livePreviewDesc:
        'Style Markdown inline while editing. The line with the cursor keeps its raw syntax.',
      vimMode: 'Vim mode',
      vimModeDesc: 'Enable Vim keybindings for modal editing.',
    },
    graph: {
      label: 'Graph',
    },
    keybindings: {
      label: 'Keybindings',
    },
  },
  dialog: {
    confirm: 'OK',
    cancel: 'Cancel',
  },
} as const;
