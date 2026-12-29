[English](README.md) | 日本語

# Notia

Electron 製の Markdown ノートアプリ。ノートはユーザーが選んだ**ローカル vault フォルダ**の中の `.md` ファイルがソース・オブ・トゥルース（真実）で、SQLite（`node:sqlite` + FTS5 全文検索）はその派生インデックス / 設定キャッシュとして動きます。クラウド同期・アカウント認証はありません。

## Storage

- ノートは選択した vault フォルダ内の `.md` ファイルとして保存されます。メタデータはすべて **frontmatter** に載ります（`id` = UUID / `tags` / `created` / `updated` / `deleted`）。本文は frontmatter の下の Markdown です
- フォルダは vault 内のディレクトリに対応し、**フォルダ id = vault ルートからの相対パス**です。空フォルダは `.gitkeep` で保持されます（`rebuildVaultIndex` は「アクティブなノートがある」または `.gitkeep` があるディレクトリだけをフォルダとして扱い、祖先も含めます）
- サイドバーのノートをフォルダの行へドラッグ＆ドロップすると、そのフォルダへ移動します（vault 内の `.md` ファイルとインデックスを同時に移動。同名ファイルがある場合は ` (2)` などの連番が付きます）
- 画像は vault 直下の `assets/` に保存されます。`assets/` は最初の画像挿入時にだけ遅延作成され、`.gitkeep` は作りません。note / folder のインデックス対象外（サイドバーのフォルダ一覧にも出ません）ですが、vault の auto-commit には画像も含まれます
- SQLite は `app.getPath('userData')/notes.db`（WAL モード）に置かれます。`notes` / `folders` / `tags` / `note_tags` は vault スキャン（`rebuildVaultIndex` / ファイルウォッチ）で再構築される**派生インデックス**です。DB を消しても vault から再構築できるため、DB 削除からの復元が可能です
- タグはフォルダとは独立した**フラット**な分類軸です。タグ変更は `.md` の frontmatter に書き戻され、DB 側はインデックスとして追従します。タグ id は `tag:<name 小文字化>`、`note_tags` の id は `${noteId}:${tagId}` です
- タグの**表示メタデータ**（色プリセットと手動並び順）は vault 内の `.notia/tags.json` に保存されます。frontmatter の `tags` が「どのノートがどのタグを持つか」の真実であるのに対し、登録簿は使用中のタグの色と並び順を保つ役割を持ちます。破損 JSON・未知色・重複 id は読み込み時に捨てて起動を継続し、書き込みは temp → rename のアトミック更新です。インデックス再構築では登録簿を整理しないため、外部編集や git checkout で一時的にタグが消えても色と並び順は保持されます。そのため、外部でノートから完全に削除したタグの登録簿エントリも自動では消えず `.notia/tags.json` に残ります（一覧には表示されず、同名タグを再追加すると色・並び順が復元されます。アプリのタグ削除操作では登録簿からも消えます）
- ノート本文は FTS5（trigram トークナイザ）で全文検索できます（3 文字未満のクエリは LIKE フォールバック）
- 設定（theme / font / plugin / keymap / `editor.livePreview` / **`vault.path`** / **`graph`**）は `settings` テーブルの `local` 行に JSON で保存されます（`trash.retentionDays`、`graph.linkDistance` / `graph.gravity` と vault 選択パスを含む）
- 外部エディタで `.md` を編集するとファイルウォッチが検出してインデックスへ反映します（アプリ自身の書き込みと `.git/` 内部の変更はエコー抑制）
- 日次ノートは vault 内の `daily/YYYY-MM-DD.md` として作成されます（カレンダータブから操作）
- 削除したノートは **ゴミ箱**（サイドバーの「ゴミ箱」タブ）に移ります。ソフト削除（frontmatter `deleted` を立て、ファイルは残す）→ **復元** / **完全削除（purge、ファイルと行を削除）** / **空にする**ができます。フォルダ削除はフォルダ内ノートの一括ゴミ箱行き + `.gitkeep` 削除で表します（ファイル自体は残る）

## Trash（ゴミ箱）

- ソフト削除は frontmatter に `deleted` を立てて `.md` を残し、ゴミ箱一覧へ現れます。復元は frontmatter から `deleted` を除いて通常一覧に戻します
- 完全削除（purge）は `.md` ファイルと `notes` / `note_tags` の行を**物理削除**します（元に戻せません）。不要な `note_tags` の孤児行と、どのノートにも付かなくなったタグはノートのタグ編集や purge 時に掃除されます（`rebuildVaultIndex` は表示メタデータを守るため登録簿を整理しません）
- ゴミ箱一覧は「`deleted` を立てていて purge されていない」ノートだけを表示します（削除日時順）
- **retention**: 設定の `trash.retentionDays`（既定 30 日）を超えたゴミノートは起動時に自動 purge されます（`sweepExpiredTrash`）
- 非目標: フォルダ単位のゴミ箱・復元 / ゴミ箱内での編集・プレビュー / バージョン履歴・差分 UI

## Tags

- タグ一覧は上部タブではなく、`file` タブのノート一覧の一番下（フッターの上）に折り畳み可能な **Tags** セクションとして表示されます。開閉状態は localStorage に保存され、既定は折り畳みです。ヘッダーにはタグ件数が出て、展開すると全タグの一覧（件数バッジ付き）が表示され、行の右クリックから改名・色の変更・並べ替え・削除ができます（一覧から新しいタグは追加できません）
- タグ名の検索ボックスと並び替えセレクタ（**Manual / Name / Notes / Recent**）があり、既定は登録簿の**手動順**です。登録簿に無いタグは名前順で後ろに並びます
- タグの行をクリックすると複数選択でき、既定は選択したタグの **いずれか** に当てはまるノート（**OR**）です。タグ一覧上部の **Any / All** で **AND**（すべてのタグを持つノート）に切り替えられます
- 絞り込み中は `file` タブのリスト領域がタグフィルタ結果に置き換わり、上部に「N tagged notes」と解除ボタン（`aria-label="Clear tag filter"`）のバーが出ます。全文検索中はタグ絞り込みと検索結果を **id で交差** させ、検索スニペットも表示します
- タグの右クリックメニューから改名・色の変更・上下移動・削除ができます。色はプリセット（red / orange / amber / green / teal / blue / violet / pink / gray）から選び、hex は保存せず描画時のみ解決します。Manual 並び順では行のドラッグ＆ドロップでも並べ替えられます
- ノートエディタにはそのノートに付与されたタグのチップ行があり、チップの × で解除できます。チップの隣には常に ghost の入力欄（`Add tag…`）があり、タグ名を入力して Enter で確定すると、既存タグ（大文字小文字を区別しない）はそのまま付与、無い名前は新規タグを作成して付与します。入力中は未付与の既存タグが候補として出て、クリックでも追加できます。チップのドットはタグの色です。変更は frontmatter の `tags` に書き戻されます
- タグ名の比較は大文字小文字を区別しないため、既存タグの名前への改名は**マージ**になります（例: `work` → `Work`。残る側の色と並び順を優先し、旧タグの登録簿エントリは削除されます）
- タグの追加はノートエディタの入力欄からのみ行えます（main 側で既存タグの再利用 / 新規作成と付与を 1 操作で処理し、付与済みの名前なら「付与済み」と表示します）。タグの解除も main 側で対象タグ id だけを差分として渡し、タグ編集・改名・削除・色・並び順・インデックス再構築は vault 単位で順番に実行されます。使われていないタグ（どのノートにも付いていないタグ）はノートのタグ編集やゴミ箱からの完全削除時に自動的に削除され、DB の `tags` 行と `.notia/tags.json` の登録簿エントリの両方から消えます。インデックス再構築では登録簿を整理せず、DB に対応する行が無い登録簿エントリは一覧に表示しません（外部編集でタグが一時的に消えても色・並び順を保持し、タグが戻ると復元します。外部で完全に消したタグの登録簿エントリは残り続けます）。`.notia/` 配下の変更はインデックス再構築の対象外で、`vault:changed` の通知だけを行います
- 非目標: タグの入れ子・階層表現、説明文、ピン留め、`#tag` 入力補完、ドラッグ＆ドロップでの一括付与、専用の全画面管理画面、並び順・色の設定画面への永続化、サーバー同期

## Git autosave（クラウド不要のバージョン管理）

同期・認証のサーバー層は**すべて削除**されています。代わりに、vault の変更はシステム git で自動コミットされます（push は v1 対象外）。

- アプリは vault 変更を 2.5 秒デバウンスして auto-commit します。コミットメッセージは `chore: autosave <YYYY-MM-DD HH:mm:ss>`（repo の Conventional Commits ガードに適合）
- 初回は `git init` を実行します（既に git リポジトリのフォルダを選んだ場合はそのまま尊重）
- git がインストールされていない環境ではコミットをスキップし、起動時に git 可用性をプローブします（UI 通知は最小限）
- git の author 名が未設定の場合のみ `user.name=Notia` / `user.email=notia@localhost` をフォールバックとして使用します
- 変更の確認・ステージ・コミット・履歴の参照はアプリ内の git 管理 UI（下記）から行えます。push / pull・ブランチ操作はアプリ外（ターミナル / git GUI）で行う想定です

## Git management UI（git 管理 UI）

- サイドバーの **`git`** タブで vault の変更を管理できます（git が有効な vault のみ表示）
- **変更一覧**: `git status --porcelain -z` を NUL 区切りで解析し、日本語などの非 ASCII パスやリネーム（移動元を `originalPath` として保持）も正しく表示します。ステージ済み（index）と未ステージ（working tree）の変更は区別されます
- **ステージ / アンステージ / 破棄**: ファイル単位で操作できます。コミットのないリポジトリでもアンステージは失敗しません。破棄は未追跡ファイルや新規ステージ済みファイルにも対応します（元に戻せません）
- **コミット**: メッセージを入力して、ステージ済みの変更だけをコミットします。空メッセージや、ステージ済みの変更がない場合はコミットしません。author 未設定時は autosave と同じフォールバック identity を使います
- **履歴と diff**: 最近のコミット（既定 50 件、最大 1000 件、日付は ISO 8601）と、ファイル別の diff（未ステージ / ステージ済み）を閲覧できます
- IPC（`git:status` / `git:log` / `git:diff` / `git:commit` / `git:stage` / `git:unstage` / `git:discard`）は、渡されたパスが vault 内にあるか（`isPathInVault`）を main プロセスで検証します
- 非目標: push / pull / リモート管理、ブランチ作成・切り替え、ハンク単位のステージング、競合解決

## Migration（初回起動）

- v1 以前の SQLite ノート（旧クラウド同期時代の `notes.db`）は、初回 vault 選択時に**自動で vault へ書き出し**されます（frontmatter の `id` / `tags` / `deleted` を保持）。書き出し後は vault の `.md` が正
- サイドバー下部のインポートボタンから既存 Markdown フォルダを vault へ取り込むこともできます（`importMarkdownIntoVault`）。エクスポート（`exportMarkdownDirectory`）は DB インデックスから Markdown を書き出す補助機能として残っています

## Editor（ライブプレビュー）

- エディタは CodeMirror 6 製で、マークダウンのシンタックスハイライト・絵文字 / スラッシュコマンド補完・タスクチェックボックスに対応します
- **コードブロック内の言語別補完**: フェンス付きコードブロックの中では、その言語に対応した入力補完を表示します。CodeMirror の言語パッケージが補完を同梱している言語（HTML / CSS / JavaScript / TypeScript / JSX / TSX / Python / Go / Ruby / C# / Shell / SQL / XML / Kotlin / Dart / R など）は組み込み候補を、補完を持たない主要言語（JSON / Rust / Java / C / C++ / PHP / YAML / TOML / Dockerfile / GraphQL / LaTeX / Swift / Mermaid）はアプリ内蔵のキーワード / スニペット辞書を表示します。型情報や LSP に基づく補完、JSON Schema に基づく JSON キー補完は対象外です
- **ライブプレビュー**: 設定 → Editor の「Live preview」トグルで、編集中のマークダウンをその場で整形表示します（既定 OFF）。カーソル・選択のある行は生の記法を表示します。見出し / 強調 / リンク / 箇条書き / 引用 / タスクのチェックボックスを整形し、打ち消し線とインラインコードは自前のスタイルを当てます
- 設定は `settings.editor.livePreview` に保存されます。トグルはエディタを再マウントせず `Compartment` で即時反映します。editor / split のエディタペインにのみ適用し、表示モードや split 右ペインの従来プレビューは変わりません
- **コードブロックの言語アイコン（プレビュー）**: split 右ペインのプレビューでは、フェンス付きコードブロックの先頭に言語アイコンのヘッダー行を表示します。言語指定のないフェンスとインラインコードにはヘッダーを付けません（`mermaid` は図として描画）。アイコンは simple-icons 由来のブランドロゴ（`apps/electron-vite/src/renderer/src/lib/language-icons.ts`、devDependencies に追加し必要なアイコンのみバンドル）を**テーマのプライマリテキスト色を 20% 黒に寄せた色**（`color-mix(in srgb, var(--app-text-primary) 80%, #000)` — ダークテーマでロゴが白熱するのを抑えるため。同梱9テーマでコントラスト 3.24:1 以上を実測）で描画し、背景チップと言語名ラベルは付けません（言語名は `<title>` としてツールチップとスクリーンリーダーにだけ出ます）。ロゴのない言語（Java / C# / Shell / SQL など）や未知の言語は同じ系統のモノグラム文字（`JV` / `FOO` など、テキストなので満亮度の `text-app-text-primary`）でフォールバックします。ライブプレビューには表示しません
- **画像の挿入と表示**: エディタへのドラッグ&ドロップ、クリップボードからの貼り付け（スクリーンショット想定）、ツールバーの画像ボタン / `Cmd+Shift+I` のファイル選択（複数選択可）で画像を挿入できます。ファイルは `<vault>/assets/` に `name.png` の形式で保存され（重複は `name (2).png`）、本文には vault ルート相対の `![name](assets/name.png)` が入ります。vault 内の既存画像をドロップした場合は複製せず、その vault 相対パスをリンクします。対応形式は png / jpg / jpeg / gif / webp / avif / bmp / svg、1 ファイル 25 MiB までです。プレビューではインライン表示され、クリック（または Enter / Space）で全画面ビューアが開きます（Esc / 背景クリック / 閉じるボタンで閉じ、元の画像へフォーカスが戻ります）
- 非目標: ライブプレビュー（CodeMirror 編集中）への画像・数式（KaTeX）・Mermaid・テーブルのインライン描画。これらは split 右ペインのプレビューで表示します（画像はクリックで全画面ビューア）
- 非目標: `[[ウィキリンク]]` をエディタ / プレビューでクリック可能なリンクとして描画すること。今回はグラフビューでの可視化に留めます

## Graph view（グラフビュー）

- メイン領域はヘッダーの切替ボタン（lucide `Network`、`aria-label="Graph view"`、`aria-pressed` が状態を反映）でノートビューと**グラフビュー**を行き来できます。既定はノート（エディタ）ビューです
- エッジはノート本文に書いた **`[[ウィキリンク]]`** から作られます。記法は `[[target]]` / `[[target|label]]` / `[[target#section]]` / `![[target]]` で、グラフ上はすべて同じ扱いです
- リンクは**派生データで、保存しません**。main プロセスが読み取り専用の `graph:get` IPC でリクエストのたびに各ノート本文（`notes.content`）から再計算します。frontmatter にも SQLite スキーマにも書かず、スキーマ変更・マイグレーションはありません（パス解決には v5 の `notes.rel_path` を使います）
- 解決規則（決定的）: (1) 相対パス一致（末尾の `.md` を除き、大文字小文字を無視）→ (2) タイトル一致（大文字小文字を無視）。複数一致は `rel_path` 昇順 → `id` 昇順で 1 件に絞ります。未解決リンクと自己リンクは破棄し（ghost ノードは作りません）、同じペアへの複数リンクは 1 本の無向エッジに集約します
- コードは除外します: フェンス付きコードブロック（3 連バッククォートまたは `~~~`）内やインラインコード（`…`）内の `[[…]]` はエッジになりません。ただしフェンス判定は行頭のフェンス記号のみを見るため、リスト項目内などにネストしたフェンスはコードブロックとして認識されず、その中の `[[…]]` がエッジになりえます（正攻法の解消には Markdown パーサ導入が必要なため現状は許容）
- 描画は **canvas + 自前の力指向（force-directed）レイアウト**で、**新規依存は追加していません**。色は `--app-*` テーマトークンから解決し、テーマ変更に追従します
- **レイアウト設定**: 設定モーダルの **"Graph"** セクションに「Link distance」（0.1–2.0、刻み 0.05）と「Center gravity」（0–10、刻み 0.1）のスライダーがあります。「Link distance」が大きいほどリンクしたノートが離れ、「Center gravity」が大きいほどビュー中央へ引き寄せられます。「Reset to defaults」ボタンで既定値（0.6 / 2.0）へ戻せます。変更は即座に適用され、力指向レイアウトが再加熱（`reheatLayout`）して**現在のノード位置を保ったまま**新しい平衡状態へアニメーションします。値は `settings` 行の `graph.linkDistance` / `graph.gravity` に保存され、既定値（0.6 / 2.0）は従来どおりの挙動を再現します
- 操作: ホイールでズーム（カーソル中心）/ 背景ドラッグでパン / ノードドラッグで移動 / ホバーでそのノードと隣接ノードをハイライト（非隣接は減光）/ クリックでそのノートのタブを開いてノートビューに戻ります
- 再取得: グラフを開いたとき / 外部の vault 変更（`vault:changed`）受信時 / グラフ表示中のアプリ内ノート保存後（約 400ms デバウンス）
- 空状態: ノートが無いときは「ノートがありません」、ノートはあるがエッジが 0 件のときは「本文に `[[ノート名]]` を書くとつながります」を表示します
- 対応規模の目安: **数百ノート程度まで**。全ペア反発が O(n²) のため、それ以上では遅くなります
- 非目標: preview / ライブプレビューやエディタでの `[[…]]` のリンク化・クリック遷移、エディタの `[[` 補完 / 自動リンク、未解決リンクの ghost ノード表示、エッジの重み（多重リンク本数）、タグ・フォルダをエッジにすること（色分け・クラスタ表示も含む）、ローカルグラフ / フィルタ / 検索、ミニマップ・画像エクスポート、グラフ切替のキーマップアクション

## UI / Theme

- レイアウトは macOS ネイティブ風（角丸・ハイラインの区切り線・システムフォント準拠）。ウィンドウ上部のタブバーとサイドバー上部は連続したドラッグ領域で、macOS のトラフィックライトと整合します。起動直後の白フラッシュを避けるため、透過オフ時のみ `BrowserWindow` に `backgroundColor`（既定ダーク色）を設定します（透過オン時は Electron が WebContents 背景を透明化するため指定しません）
- Windows / Linux では非表示のタイトルバーを置き換えるカスタムウィンドウコントロール（最小化 / 最大化 / 復元 / 閉じる）をヘッダー右端に表示します。main プロセスの IPC（`window:*`）で操作し、最大化・復元イベントに追従します（Linux のウィンドウマネージャー向けにフルスクリーン・resize もフォールバックとして監視）。設定ウィンドウはネイティブフレームのままです
- サイドバーは右端のハンドルをドラッグしてリサイズできます（200–420px にクランプ、ハンドルをダブルクリックで既定 256px に戻る）。幅はセッション内の React state のみで、設定には永続化しません
- テーマは `plugins/theme-defaults/` の `default-dark` / `default-light` が macOS のシステム配色（systemBlue など）を持ちます。他の同梱テーマ（nord / kanagawa×3 / solarized / one-dark）の配色は変更していません
- テーマトークンは `--app-*` CSS 変数として定義し、`apps/electron-vite/src/renderer/src/index.css` の `@theme` ブロックで Tailwind の `bg-app-*` / `text-app-*` / `border-app-*` / `ring-app-*` ユーティリティに対応付けています（`@theme` を外すとこれらのユーティリティが生成されません）。新トークンは `:root` で既存トークンを `var()` 参照するため、未対応テーマでも自動的にフォールバックします
- 主なトークン: `--app-window` / `--app-bg` / `--app-surface` / `--app-sidebar` / `--app-border` / `--app-text-*` / `--app-accent*` / `--app-selection` / `--app-editor-*` / `--app-syntax-*`
- **透過背景（Transparent background）**: 設定 → Appearance のトグルで、macOS は vibrancy（`under-window`）、Windows は acrylic（`backgroundMaterial: 'acrylic'`）を有効にします（Windows は 11 22H2+、Linux は非対応でトグル無効）。設定は `settings.appearance.transparentBackground` に保存され、実行時に `setVibrancy` / `setBackgroundMaterial` + `setBackgroundColor` で即時反映されます。レンダラー側は `<html data-transparent="true">` を付与するだけで、注入済みの `[data-theme][data-transparent='true']` ルールが各テーマの面トークン（`--app-window` / `--app-surface` / `--app-editor-bg` 等）を `color-mix(in srgb, <元の値> <alpha>, transparent)` で半透明化します。文字色・ボーダーは不透明のまま、可読性優先でクローム 55% / 面 72%、ライトテーマはより高め（68% / 80%）です
- UI コンポーネントは Storybook で確認できます（`pnpm run storybook` / ビルドは `pnpm run build-storybook`）

## Development commands

- **Install**: `pnpm install`
- **Dev**: `pnpm run dev`
- **Build**: `pnpm run build`
- **Format**: `pnpm run format`
- **Format:Check**: `pnpm run format:check`
- **Lint**: `pnpm run lint`
- **Typecheck**: `pnpm run typecheck`
- **Test**: `pnpm run test`

`pnpm run test` は vitest の `unit` プロジェクトのみを実行します。Playwright ブラウザを要する `storybook` プロジェクトは意図的に除外しています（Storybook は `pnpm run storybook` で手動確認）。

## Development loop

Repository changes start as a plan under `docs/plans/active/`, then pass through
review and quality gates before a PR is opened.

1. `plan` - write the plan and create a clean task worktree
2. `work` - implement the plan in slices
3. `self-review` - review your own diff and fix what you find
4. `verify` - check acceptance criteria and static analysis
5. `test` - run the test suites and record the results
6. `sync-docs` - push behavior changes into the docs
7. `cross-review` - second opinion from another model
8. `pr` - open the pull request

`scripts/check-pipeline-sync.sh` verifies that README, AGENTS.md, the skills and the
rules all still describe this loop.

## Architecture

pnpm workspace のモノレポ構成。ルートは Vite+（`vite-plus`）の lint / fmt / check / staged とワークスペース全体のスクリプトを持つツールチェーン専用パッケージで、Electron アプリ本体は `apps/electron-vite`（`@notia/desktop`）、マーケティング / ダウンロードサイトは `apps/www` に置く。main / renderer 双方から使うキーマップ純関数はアプリ内の `src/shared/` に同居させ、`#shared/keymap` エイリアスで参照する。

- `apps/electron-vite/src/main/db/` — SQLite（スキーマ / 読み取り専用インデックスリポジトリ）
- `apps/electron-vite/src/main/vault/` — vault 層の本体（frontmatter パーサ、`.md` 読み書き、インデックス再構築、ファイルウォッチ、vault サービス、system git `git.ts`、移行・インポート）
- `apps/electron-vite/src/main/graph/` — ウィキリンク解析（`wikilink.ts`）とグラフ構築（`graph-data.ts`）の純関数。読み取り専用の `graph:get` IPC から使います
- `apps/electron-vite/src/main/import-export.ts` — インデックス → Markdown 書き出し（補助）
- `apps/electron-vite/src/preload/` — `window.api` ブリッジ（IPC サーフェス + 型）
- `apps/electron-vite/src/renderer/` — React UI（NoteSidebar / MarkdownEditor / DailyCalendar / TagList / TrashList / SettingsModal / vault 選択 UI / グラフビュー `components/graph/GraphView/` / git 管理 UI `components/git/`）
- `apps/electron-vite/src/shared/keymap/` — キーマップ純関数（`#shared/keymap`）
- `apps/www/` — マーケティング / ダウンロードサイト（React + Vite + Tailwind CSS v4、Cloudflare Pages 配信）

ルートの `pnpm run <task>:desktop` は `vp -C apps/electron-vite run <task>`、`<task>:www` は `vp -C apps/www run <task>` で各アプリへ委譲します。単体の作業は `vp -C apps/<app> <command>`（例: `vp -C apps/www dev`）でも実行できます。
