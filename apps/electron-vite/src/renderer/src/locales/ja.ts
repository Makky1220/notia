export const ja = {
  templateSelector: {
    title: '新規ノートを作成',
    close: '閉じる',
    placeholder: 'テンプレートを検索…',
    notFound: 'テンプレートが見つかりません',
    blankNote: 'Blank note',
    emptyNote: '空のノート',
    builtin: '組込み',
    emptyTemplate: '(空のテンプレート)',
    hint1: 'テンプレートは',
    hint2: '.notia/templates/ に',
    hint3: '.md ファイルとして保存してください',
    cancel: 'キャンセル',
    ariaLabel: 'テンプレートを選択',
    ariaFilterLabel: 'テンプレート検索',
  },
  app: {
    vaultChoose: {
      title: 'ヴォルトフォルダーを選択',
      description:
        'ノートは Markdown ファイルとして選択したフォルダーに保存されます。フォルダーを選択して開始してください（必須の手順です）。',
      button: 'フォルダーを選択…',
    },
    status: {
      imported:
        '{{count}} 件インポート、{{skipped}} 件スキップ（{{failed}} 件失敗）',
      importedNoFail: '{{count}} 件インポート、{{skipped}} 件スキップ',
      exported: '{{exported}} 件エクスポート、{{skipped}} 件スキップ',
      failedToInsertImage: '画像の挿入に失敗しました',
      noteRestored: 'ノートを復元しました',
      failedToRestoreNote: 'ノートの復元に失敗しました',
      noteDeleted: 'ノートを完全に削除しました',
      failedToDeleteNote: 'ノートの削除に失敗しました',
      trashEmpty: 'ゴミ箱は空です',
      trashedNotesDeleted: '{{count}} 件のノートを完全に削除しました',
      failedToEmptyTrash: 'ゴミ箱の空に失敗しました',
      failedToCreateTag: 'タグの作成に失敗しました',
      failedToCreateNote: 'ノートの作成に失敗しました',
      failedToRenameTag: 'タグの名前変更に失敗しました',
      failedToUpdateTagColor: 'タグ色の更新に失敗しました',
      failedToReorderTags: 'タグの並べ替えに失敗しました',
      failedToDeleteTag: 'タグの削除に失敗しました',
      failedToUpdateNoteTags: 'ノートタグの更新に失敗しました',
      noActiveNoteToSave: '保存するアクティブなノートがありません',
      failedToExecuteCommand: 'コマンドの実行に失敗しました',
      confirmDeleteNote: 'このノートを完全に削除しますか？',
      confirmDeleteAllTrash: 'ゴミ箱内のすべてのノートを完全に削除しますか？',
    },
  },
  settings: {
    section: {
      general: '一般',
      appearance: '外観',
      editor: 'エディタ',
      graph: 'グラフ',
      keybindings: 'キーバインド',
    },
    language: '言語',
    languageJa: '日本語',
    languageEn: '英語',
    vault: {
      label: 'ヴォルト',
      noFolder: 'フォルダーが選択されていません',
      button: 'フォルダーを選択…',
      gitNotFound:
        'このマシンに git が見つかりません。ノートは Markdown ファイルとして保存されますが、自動バージョンスナップショット（自動コミット）は無効です。',
    },
    appearance: {
      label: '外観',
      transparentBackground: '透過背景',
      transparentBackgroundDesc: (supported: boolean) =>
        supported
          ? 'ウィンドウ背後にデスクトップをぼかして表示します (macOS vibrancy / Windows acrylic)。'
          : 'このプラットフォームではサポートされていません。',
      enabled: '有効',
      font: 'フォント',
      uiFont: 'UI フォント',
      editorFont: 'エディタ / プレビュー フォント',
      fontSize: 'エディタ / プレビュー フォントサイズ (px)',
      enterFontStack:
        '任意のフォント名またはカンマ区切りのフォントファミリースタックを入力してください。利用できないフォントは次の利用可能なファミリーに自動フォールバックし、各フィールドの下にフラグが表示されます。',
    },
    editor: {
      label: 'エディタ',
      livePreview: 'ライブプレビュー',
      livePreviewDesc:
        '編集中にマークダウンをインラインでスタイル表示します。カーソルのある行は生の構文を維持します。',
      vimMode: 'Vim モード',
      vimModeDesc: 'モーダル編集用の Vim キーバインドを有効にします。',
    },
    graph: {
      label: 'グラフ',
    },
    keybindings: {
      label: 'キーバインド',
    },
  },
  dialog: {
    confirm: 'OK',
    cancel: 'キャンセル',
  },
} as const;
