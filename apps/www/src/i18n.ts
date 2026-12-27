export type Lang = 'en' | 'ja';

const en = {
  header: {
    features: 'Features',
    why: 'Why local-first',
    download: 'Download',
    faq: 'FAQ',
    github: 'GitHub',
    downloadNotia: 'Download Notia',
    closeMenu: 'Close menu',
    openMenu: 'Open menu',
  },
  hero: {
    tagline: 'Local-first · Open source · No account',
    title: 'Your notes. Your files.',
    titleHighlight: 'Your machine.',
    description:
      'Notia is a local-first Markdown workspace with instant offline search, wiki-link graphs, and Git-backed history. No account, no cloud, no tracking.',
    ctaDownload: 'Download Notia',
    ctaGitHub: 'View on GitHub',
    platforms: 'Free & open source · macOS, Windows, Linux',
  },
  valueProps: {
    eyebrow: 'Why local-first',
    title: 'Own your notes, literally.',
    description:
      'Most note apps keep your writing in a database you cannot see. Notia keeps it in files you can read, move, and version with the tools you already trust.',
    items: [
      {
        title: 'Your vault, your files',
        description:
          'Notes are plain Markdown files with frontmatter, stored in a folder you choose. Open them in any editor, back them up however you like, and keep them forever.',
      },
      {
        title: 'No account. No cloud.',
        description:
          'There is no sign-up, no sync server, and no telemetry. Notia works exactly the same with the network unplugged.',
      },
      {
        title: 'Fast where it matters',
        description:
          'A local SQLite index makes search instant, while the Markdown files stay the source of truth. Delete the index and rebuild it from your vault at any time.',
      },
    ],
  },
  featureShowcase: {
    eyebrow: 'What you get',
    title: 'Everything in one quiet workspace',
    description:
      'No dashboards, no notifications, no feed. Just the tools you need to write, connect, and find your notes.',
    items: [
      {
        id: 'editor',
        eyebrow: 'Markdown editor',
        title: 'Markdown that stays out of your way',
        description:
          'Write in plain Markdown with syntax highlighting, slash commands, and task checkboxes. Turn on live preview when you want the page to take shape as you type.',
        bullets: [
          'CodeMirror 6 with language-aware completion',
          'Live preview that keeps the cursor line raw',
          'Images by drag, drop, or paste',
        ],
      },
      {
        id: 'graph',
        eyebrow: 'Wiki-link graph',
        title: 'Connect the dots between notes',
        description:
          'Write [[wiki-links]] and watch your notes become a map. Explore a force-directed graph, zoom, pan, and jump straight to the note behind any node.',
        bullets: [
          'Links are derived from your notes, never duplicated',
          'Drag, zoom, and focus on neighbouring notes',
          'Open the note behind a node with one click',
        ],
      },
      {
        id: 'search',
        eyebrow: 'Local search',
        title: 'Find anything without a round-trip',
        description:
          'Every note is indexed locally with SQLite FTS5. Search titles and full text instantly, then narrow things down with tags — even when you are offline.',
        bullets: [
          'Full-text search across the whole vault',
          'Tag filters for focused browsing',
          'Works completely offline',
        ],
      },
      {
        id: 'history',
        eyebrow: 'Git autosave',
        title: 'A safety net for every change',
        description:
          'The vault is a local Git repository. Notia auto-commits your changes every few seconds, so you can always look back — without pushing anything anywhere.',
        bullets: [
          'Automatic commits after edits settle',
          'Standard Git history you already know',
          'Initialise an existing repo, or start fresh',
        ],
      },
    ],
  },
  featureGrid: {
    eyebrow: 'Details',
    title: 'Small things that add up',
    description:
      'The everyday conveniences that keep you in the flow instead of managing the app.',
    items: [
      {
        title: 'Tags',
        description: 'Flat tags for browsing across folders.',
      },
      {
        title: 'Daily notes',
        description: 'A calendar that creates dated notes for you.',
      },
      {
        title: 'Templates',
        description: 'Reusable structures for recurring notes.',
      },
      {
        title: 'Command palette',
        description: 'Run anything from the keyboard with ⌘P / Ctrl+P.',
      },
      {
        title: 'Themes',
        description: 'Nine bundled themes, including light and dark.',
      },
      {
        title: 'Images',
        description: 'Paste screenshots straight into a note.',
      },
    ],
  },
  privacy: {
    eyebrow: 'Privacy',
    title: 'Private by architecture, not by policy.',
    description:
      'There is no cloud to opt out of. Your notes live in a folder on your machine, and every feature — search, graph, history — is computed locally.',
    points: [
      'Plain .md files in a folder you choose',
      'No telemetry, no analytics, no account',
      'Works offline, by design',
      'Open source — inspect every line',
    ],
    diskLabel: 'On your disk',
    bottomLeft: 'Markdown + frontmatter',
    bottomRight: 'No network required',
  },
  download: {
    eyebrow: 'Download',
    title: 'Download Notia',
    description:
      'Available for macOS, Windows, and Linux. The first public build is on its way.',
    platforms: [
      { name: 'macOS', requirement: 'DMG installer' },
      { name: 'Windows', requirement: 'EXE installer' },
      { name: 'Linux', requirement: 'AppImage · deb · snap' },
    ],
    comingSoon: 'Coming soon',
    notAvailableYet: 'Not available yet',
    notShipped: 'The first public build has not shipped yet.',
    notShippedDetail:
      'Watch releases on GitHub, or build the desktop app from source today.',
    releases: 'Releases',
    buildFromSource: 'Build from source',
  },
  faq: {
    eyebrow: 'FAQ',
    title: 'Questions, answered',
    description:
      'The short version: your files stay yours, and nothing leaves your machine.',
    items: [
      {
        question: 'Is Notia really offline?',
        answer:
          'Yes. Notia is a desktop application that runs entirely on your machine. Your notes, search index, settings, and history all live locally. There is no server to talk to.',
      },
      {
        question: 'Where are my notes stored?',
        answer:
          'You choose a vault folder on your computer. Notes are stored as plain .md files with frontmatter metadata for tags, timestamps, and IDs. Open the folder in any editor and the files are all there.',
      },
      {
        question: 'Can I sync across devices?',
        answer:
          'Not built in. Version history uses a local Git repository that never pushes anywhere. If you want cross-device access, you can sync the vault folder with your own tool, such as iCloud Drive, Dropbox, or Syncthing.',
      },
      {
        question: 'Which platforms are supported?',
        answer:
          'macOS, Windows, and Linux. The first public installers have not been published yet; watch the GitHub releases page or build from source in the meantime.',
      },
      {
        question: 'Is it open source?',
        answer:
          'Yes. The desktop app is open source and hosted on GitHub. You can read the code, run it locally, and contribute.',
      },
      {
        question: 'Are plugins available?',
        answer:
          'Not yet. Bundled theme packs already run through the plugin system, but there is no public plugin marketplace or third-party plugin API released.',
      },
    ],
    stillCurious: 'Still curious?',
    openIssue: 'Open an issue on GitHub',
  },
  finalCta: {
    title: 'Ready to own your notes?',
    description:
      'Start with a folder of Markdown files. Notia keeps everything readable, searchable, and yours.',
    ctaDownload: 'Download Notia',
    ctaGitHub: 'Star on GitHub',
  },
  footer: {
    product: 'Product',
    resources: 'Resources',
    privacyApproach: 'Privacy approach',
    tagline:
      'A local-first Markdown workspace. Your notes stay on your machine.',
    builtWith: 'Built with Electron, React, and SQLite.',
    copyright: 'Notia contributors.',
    localFirst: 'Local-first, by design.',
  },
  appPreview: {
    title: 'Notia — Notes',
    sidebarTabs: ['File', 'Calendar', 'Trash', 'Git'],
    searchPlaceholder: 'Search notes',
    settings: 'Settings',
    shortcut: '⌘P',
    noteTitle: 'Building a second brain.md',
    noteTitleInput: 'Building a second brain.md',
    noteTitlePlaceholder: 'Note title',
    tags: ['pkm', 'writing', 'ideas'],
  },
};

const ja = {
  header: {
    features: '機能',
    why: 'ローカルファーストとは',
    download: 'ダウンロード',
    faq: 'よくある質問',
    github: 'GitHub',
    downloadNotia: 'Notia をダウンロード',
    closeMenu: 'メニューを閉じる',
    openMenu: 'メニューを開く',
  },
  hero: {
    tagline: 'ローカルファースト · オープンソース · アカウント不要',
    title: 'あなたのノート。あなたのファイル。',
    titleHighlight: 'あなたのマシンで。',
    description:
      'Notia はローカルファーストの Markdown ワークスペースです。瞬時のオフライン検索、ウィキリンクグラフ、Git ベースの履歴を備え、アカウントもクラウドもトラッキングもありません。',
    ctaDownload: 'Notia をダウンロード',
    ctaGitHub: 'GitHub で見る',
    platforms: '無料 · オープンソース · macOS, Windows, Linux',
  },
  valueProps: {
    eyebrow: 'ローカルファーストとは',
    title: 'あなたのノートを、文字通り所有する。',
    description:
      'ほとんどのノートアプリはあなたの文章を見えないデータベースに保存します。Notia はあなたが読み、移動し、信頼するツールでバージョン管理できるファイルに保存します。',
    items: [
      {
        title: 'あなたのヴォルト、あなたのファイル',
        description:
          'ノートはフロントマター付きのプレーン Markdown ファイルで、選択したフォルダーに保存されます。どのエディタで開いても、好きな方法でバックアップを取り、永遠に保持できます。',
      },
      {
        title: 'アカウント不要。クラウド不要。',
        description:
          'サインアップも同期サーバーもテレメトリもありません。ネットワークを抜いても Notia はまったく同じように動作します。',
      },
      {
        title: '重要なところで高速',
        description:
          'ローカル SQLite インデックスにより検索が瞬時に行われ、Markdown ファイルは常に真実のソースです。いつでもインデックスを削除してヴォルトから再構築できます。',
      },
    ],
  },
  featureShowcase: {
    eyebrow: '手に入るもの',
    title: '書き、つなぎ、見つけるために必要なツールだけ。',
    description: 'ダッシュボードも通知もフィードもない静かなワークスペース。',
    items: [
      {
        id: 'editor',
        eyebrow: 'Markdown エディタ',
        title: '邪魔をしない Markdown',
        description:
          'プレーンな Markdown で構文ハイライト、スラッシュコマンド、タスクチェックボックスを使って書きます。ページが形になるのを眺めたいときはライブプレビューをオンにしてください。',
        bullets: [
          '言語対応の補完付き CodeMirror 6',
          'カーソル行をそのまま残すライブプレビュー',
          'ドラッグ、ドロップ、ペーストで画像を挿入',
        ],
      },
      {
        id: 'graph',
        eyebrow: 'ウィキリンクグラフ',
        title: 'ノート間の点をつなぐ',
        description:
          '[[ウィキリンク]] を書き、ノートを地図に変えましょう。力学モデルグラフを探索し、ズーム、パン、ノードの背後にあるノートにすぐ飛べます。',
        bullets: [
          'リンクはノートから導出され、重複はありません',
          '隣接するノートをドラッグ、ズーム、フォーカス',
          'ノードの背後にあるノートをワンクリックで開く',
        ],
      },
      {
        id: 'search',
        eyebrow: 'ローカル検索',
        title: 'ラウンドトリップなしで何でも探す',
        description:
          'すべてのノートは SQLite FTS5 でローカルにインデックスされます。タイトルと全文を瞬時に検索し、タグで絞り込めます。オフラインでも動作します。',
        bullets: [
          'ヴォルト全体の全文検索',
          'フォーカスブラウジングのためのタグフィルタ',
          '完全オフラインで動作',
        ],
      },
      {
        id: 'history',
        eyebrow: 'Git 自動保存',
        title: 'すべての変更の安全ネット',
        description:
          'ヴォルトはローカル Git リポジトリです。Notia が数秒おきに変更を自動コミットするので、どこにもプッシュせずにいつでも過去を振り返れます。',
        bullets: [
          '編集が落ち着いた後の自動コミット',
          'あなたがすでに知っている標準的な Git 履歴',
          '既存のリポジトリを初期化するか、最初から始める',
        ],
      },
    ],
  },
  featureGrid: {
    eyebrow: '詳細',
    title: '積み重なる小さな便利機能',
    description:
      'あなたをフローに留め、アプリの管理に時間を取らせない日々の便利機能。',
    items: [
      {
        title: 'タグ',
        description: 'フォルダーを横断して閲覧するためのフラットタグ。',
      },
      {
        title: 'デイリーノート',
        description: '日付付きノートを作成するカレンダー。',
      },
      {
        title: 'テンプレート',
        description: '繰り返しのノートのための再利用可能な構造。',
      },
      {
        title: 'コマンドパレット',
        description: 'キーボードから ⌘P / Ctrl+P で何でも実行。',
      },
      {
        title: 'テーマ',
        description: 'ライトとダークを含む 9 つのバンドルテーマ。',
      },
      {
        title: '画像',
        description: 'スクリーンショットをノートに直接貼り付け。',
      },
    ],
  },
  privacy: {
    eyebrow: 'プライバシー',
    title: 'ポリシーではなくアーキテクチャによるプライバシー。',
    description:
      'オプトアウトするクラウドはありません。あなたのノートはマシン上のフォルダーにあり、検索、グラフ、履歴などすべての機能はローカルで計算されます。',
    points: [
      '選択したフォルダー内のプレーン .md ファイル',
      'テレメトリなし、アナリティクスなし、アカウントなし',
      '設計によるオフライン動作',
      'オープンソース — すべての行を検査可能',
    ],
    diskLabel: 'ディスク上',
    bottomLeft: 'Markdown + フロントマター',
    bottomRight: 'ネットワーク不要',
  },
  download: {
    eyebrow: 'ダウンロード',
    title: 'Notia をダウンロード',
    description:
      'macOS、Windows、Linux で利用可能。最初の公開ビルドはもうすぐ登場です。',
    platforms: [
      { name: 'macOS', requirement: 'DMG インストーラー' },
      { name: 'Windows', requirement: 'EXE インストーラー' },
      { name: 'Linux', requirement: 'AppImage · deb · snap' },
    ],
    comingSoon: 'もうすぐ',
    notAvailableYet: 'まだ入手できません',
    notShipped: '最初の公開ビルドはまだリリースされていません。',
    notShippedDetail:
      'GitHub のリリースをウォッチするか、ソースからデスクトップアプリを今日ビルドしてください。',
    releases: 'リリース',
    buildFromSource: 'ソースからビルド',
  },
  faq: {
    eyebrow: 'よくある質問',
    title: '質問に回答',
    description:
      '簡単に言うと、あなたのファイルはあなたのものであり、何もマシンを離れません。',
    items: [
      {
        question: 'Notia は本当にオフラインですか？',
        answer:
          'はい。Notia はマシン上で完全に動作するデスクトップアプリケーションです。ノート、検索インデックス、設定、履歴はすべてローカルにあります。通信先のサーバーはありません。',
      },
      {
        question: 'ノートはどこに保存されますか？',
        answer:
          'コンピューター上のヴォルトフォルダーを選択します。ノートはタグ、タイムスタンプ、ID のメタデータ付きのプレーン .md ファイルとして保存されます。フォルダーを任意のエディタで開けば、ファイルはすべてそこにあります。',
      },
      {
        question: 'デバイス間で同期できますか？',
        answer:
          '標準では組み込まれていません。バージョン履歴はどこにもプッシュしないローカル Git リポジトリを使用します。デバイス間でアクセスしたい場合は、iCloud Drive、Dropbox、Syncthing などの独自ツールでヴォルトフォルダーを同期できます。',
      },
      {
        question: 'サポートされているプラットフォームは？',
        answer:
          'macOS、Windows、Linux。最初の公開インストーラーはまだリリースされていません。GitHub のリリースページをウォッチするか、その間はソースからビルドしてください。',
      },
      {
        question: 'オープンソースですか？',
        answer:
          'はい。デスクトップアプリはオープンソースで GitHub にホストされています。コードを読み、ローカルで実行し、貢献できます。',
      },
      {
        question: 'プラグインは利用可能ですか？',
        answer:
          'まだです。バンドルテーマパックはすでにプラグインシステムで動作しますが、公開プラグインマーケットプレイスやサードパーティプラグイン API はまだリリースされていません。',
      },
    ],
    stillCurious: 'まだ気になることがありますか？',
    openIssue: 'GitHub で issue を開く',
  },
  finalCta: {
    title: 'ノートを所有する準備はできていますか？',
    description:
      'Markdown ファイルのフォルダーから始めましょう。Notia はすべてを読み取り可能、検索可能、そしてあなたのものに保ちます。',
    ctaDownload: 'Notia をダウンロード',
    ctaGitHub: 'GitHub でスター',
  },
  footer: {
    product: '製品',
    resources: 'リソース',
    privacyApproach: 'プライバシーへのアプローチ',
    tagline:
      'ローカルファーストの Markdown ワークスペース。あなたのノートはマシンに留まります。',
    builtWith: 'Electron, React, SQLite で構築。',
    copyright: 'Notia コントリビューター。',
    localFirst: '設計によるローカルファースト。',
  },
  appPreview: {
    title: 'Notia — ノート',
    sidebarTabs: ['ファイル', 'カレンダー', 'ゴミ箱', 'Git'],
    searchPlaceholder: 'ノートを検索',
    settings: '設定',
    shortcut: '⌘P',
    noteTitle: 'Building a second brain.md',
    noteTitleInput: 'Building a second brain.md',
    noteTitlePlaceholder: 'ノートタイトル',
    tags: ['pkm', 'writing', 'ideas'],
  },
};

export type HeaderTranslation = typeof en.header;
export type AppPreviewTranslation = typeof en.appPreview;
export type HeroTranslation = typeof en.hero;
export type ValuePropsTranslation = typeof en.valueProps;
export type FeatureShowcaseTranslation = typeof en.featureShowcase;
export type FeatureGridTranslation = typeof en.featureGrid;
export type PrivacyTranslation = typeof en.privacy;
export type DownloadTranslation = typeof en.download;
export type FaqTranslation = typeof en.faq;
export type FinalCtaTranslation = typeof en.finalCta;
export type FooterTranslation = typeof en.footer;

const dictionaries: Record<Lang, typeof en> = { en, ja };

export function getDictionary(lang: Lang): typeof en {
  return dictionaries[lang];
}
