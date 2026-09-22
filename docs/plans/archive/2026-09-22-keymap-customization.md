# keymap-customization

- Status: Draft
- Owner: opencode
- Date: 2026-09-22
- Related request: このアプリにデフォルトキーマップを作り、ユーザーがキーマップを変更できる機能を追加する。設定は設定モーダルから行う。
- Related issue: N/A
- Type: feat
- Branch: feat/keymap-customization

## Objective

- アプリが提供する操作（アプリ全体レベル）とエディタの書式コマンド（CodeMirror レベル）に**デフォルトキーマップ**を定義する。
- ユーザーが各アクションのキーコンビネーションを**設定モーダルから自由に変更・既定へリセット**できるようにする。
- 変更内容は `settings.json` に永続化し、再起動後も復元される。

## Scope

- キーマップ対象アクションのカタログ定義（アプリ操作 + エディタ書式コマンド）
- キーコンビネーションの正規化・判定ロジック（`mod` / `ctrl` / `alt` / `shift` 対応）
- アプリ操作のキーディスパッチ（window レベルの `keydown` リスナー統一化）
- CodeMirror へのユーザーキーマップ注入（エディタ書式コマンド）
- ツールバーとキーマップの共通コマンド実装（`insertMarkdown` の共通化・重複排除）
- 設定モーダルへの「Keybindings」セクション追加（変更・リセット UI）
- `settings.json` への `keymap` フィールド追加と main でのサニタイズ
- 既存の `Cmd/Ctrl+F`（検索フォーカス）をキーマップ基盤へ置換し、挙動を維持

## Non-goals

- 各コンポーネント固有の文脈依存キー操作（リネーム/検索入力の `Enter` / `Escape`、コンテキストメニューの `Escape` など）は**変更対象にしない**（固定の挙動として維持）。
- CodeMirror の編集系既定コマンド（undo/redo、カーソル移動等）の再バインド管理は行わない（既定のまま）。
- Electron メインプロセスの `globalShortcut` / アプリケーションメニューアクセラレータの再設計は目標としない（ただし下記リスクの通り衝突回避のための最小限のメニュー調整は許容）。
- プリセット / プロファイル切替（複数セット保存）などの高度な管理機能は含めない。

## Assumptions

- アクションID はレンダラーと main の両方から参照できる共有カタログとして定義する（`src/shared/keymap-catalog.ts` を新設し、`#shared` エイリアスで両 tsconfig から参照）。
- `settings.json` には**上書き分のみ**を `Record<actionId, combo>` で保存する。実効キーマップ = デフォルト + 上書き合成。リセットは上書きエントリの削除で実現する。
- キーコンビネーションは正規化文字列（例 `mod+f`, `mod+shift+b`）で表現し、`mod` は macOS で `Cmd`、他 OS で `Ctrl` に解決する。
- 保存は現行の自動保存（500ms デバウンス）を継続し、`save-note` は保留中の自動保存を即時フラッシュする操作として実装する。
- SettingsModal は現在の「Theme / Font / Plugins」セクション構成を踏襲し、Keybindings セクションを追加する。

## Affected areas

- `src/shared/keymap-catalog.ts`（新規）: アクションカタログ（id / label / scope / defaultCombo / カテゴリ順）
- `src/renderer/src/lib/keymap/`（新規）: `combo.ts`（parse/match/normalize/format）、`resolve.ts`（デフォルト+上書き合成）
- `src/renderer/src/hooks/useKeymapDispatcher.ts`（新規）: アプリ操作の window キーディスパッチ
- `src/renderer/src/lib/markdown-commands.ts`（新規）: CodeMirror 書式コマンドの共通実装（現在 `MarkdownToolbar.tsx` の `insertMarkdown` を移設・拡張）
- `src/renderer/src/components/editor/MarkdownToolbar/MarkdownToolbar.tsx`: 共通コマンド呼び出しへ置換
- `src/renderer/src/hooks/useCodeMirror.ts`: ユーザーキーマップ拡張の注入（カスタムバインディングを既定より優先）
- `src/renderer/src/components/settings/SettingsModal/SettingsModal.tsx`: Keybindings セクション追加
- `src/renderer/src/components/settings/KeymapSettings/`（新規）: キーキャプチャ UI（録音型）
- `src/renderer/src/App.tsx`: キーマップ状態管理・ディスパッチ配線・既存 Cmd/Ctrl+F の置換・自動保存フラッシュ用シグナル
- `src/main/settings.ts` / `src/preload/index.d.ts` / `src/preload/index.ts`: `AppSettings.keymap` 追加とサニタイズ
- `electron.vite.config.ts` / `tsconfig.node.json` / `tsconfig.web.json`: `#shared` エイリアス追加
- `src/main/index.ts`: 必要ならアプリケーションメニューのアクセラレータ衝突回避（リスク参照）
- ストーリー: `SettingsModal.stories.tsx`（Keybindings セクション）、`MarkdownToolbar.stories.tsx` / `Editor.stories.tsx`（キーマップ）、必要に応じて `App` 系ストーリー

## Design decisions

<!-- Critical forks を実装前に解決済み。各エントリ: decision / chosen option / rationale -->

- **キーマップ対象範囲**:
  - chosen: アプリ操作 + エディタ書式コマンド（フルスコープ）
  - rationale: ユーザーがツールバーの書式操作（太字・斜体・リスト等）もキーボード操作したい意図があり、UI の決定を確認して採用。ツールバーとキーマップの共通コマンド化で重複実装を避ける。

- **保存スキーマ**:
  - chosen: `settings.json` に上書きのみを保存（`keymap: Record<actionId, combo>`）。`SETTINGS_VERSION` は 1 のまま（マージが加法的で、欠落フィールドはデフォルト補完されるためバンプ不要）。
  - rationale: 既存の settings 基盤（merge/sanitize/atomic write）をそのまま利用でき、リセットが「エントリ削除」で完結する。フィールド追加は既存パターンの自然な拡張。

- **ディスパッチの責務分離**:
  - chosen（実装時確定）: `app.*` と `editor.*` の両方を window レベルのディスパッチャで処理する（詳細は「Deviations recorded during implementation」参照）。
  - original: アプリ操作（`app.*`）は window レベルのディスパッチャが処理。エディタ操作（`editor.*`）は CodeMirror のキーマップ（`keymap.of(...)`）に委譲し、ディスパッチャでは処理しない。
  - rationale: CodeMirror はフォーカス時のみ自身のキー処理を行うため、エディタスコープは CodeMirror に任せるのが自然。カスタムバインディングを既定キーマップより**前**に配置して優先させる。→ 実装時の検証で `Shift+数字` の `event.key` 問題と markdown キーマップ優先順位が判明し、統一ディスパッチャ方式へ変更（レイアウト非依存マッチ・決定的優先順位）。

- **ディスパッチャのコンテキストガード**:
  - chosen: `input` / `textarea` / `contenteditable` がフォーカス中で、かつマッチしたコンビネーションが修飾キーなしの場合は発火しない。修飾キー付きコンビネーションはコンテキストに関係なく発火（ユーザーが明示的に設定した場合も同様）。
  - rationale: 入力中のタイプ文字列を横取りしないための最小ガード。アプリ操作は既定で全て修飾キー付きだが、将来ユーザーが修飾キーなしを設定した場合に備える。

## Acceptance criteria

- [ ] アプリ起動時、上書きなしならデフォルトキーマップが有効になる（下記「実効デフォルトキーマップ」参照）。
- [ ] 各アプリ操作デフォルトが期待挙動を発火する:
      `search-notes`=検索入力へフォーカス+全選択（従来の Cmd/Ctrl+F と同一） / `new-note`=新規ノート作成 / `save-note`=保留中自動保存の即時フラッシュ / `toggle-sidebar`=サイドバー開閉 / `open-settings`=設定モーダル表示 / `view-editor|split|preview`=表示モード切替。
- [ ] 各エディタ書式デフォルトが選択テキストに適用される（ツールバーと同じ出力）:
      `bold` / `italic` / `strikethrough` / `bullet-list` / `ordered-list` / `code-block` / `blockquote` / `insert-link` / `insert-image`。
- [ ] 設定モーダルに Keybindings セクションがあり、全アクションの現在キーと変更 UI を一覧表示する。
- [ ] 任意のアクションをキーキャプチャで再バインドでき、`settings.json` に保存され再起動後も復元される。
- [ ] アクション単位のリセットと全リセットが機能する（上書きエントリ削除）。
- [ ] 無効なコンビネーションは保存されず、重複コンビネーションは UI で警告表示される。
- [ ] 従来挙動の回帰がない: Cmd/Ctrl+F 検索フォーカス、CodeMirror 編集・undo/redo、ツールバー操作、ネイティブメニューの主要アクセラレータ（Cmd+Q 等）。
- [ ] `pnpm run lint` / `pnpm run typecheck` / `pnpm run build` が通る。
- [ ] ストーリーテスト（`npx vitest run`）が全て通る（新規・既存）。

### 実効デフォルトキーマップ（案）

アプリ操作（scope: app）:

| actionId             | default | 挙動                       |
| -------------------- | ------- | -------------------------- |
| `app.search-notes`   | `mod+f` | 検索入力へフォーカス       |
| `app.new-note`       | `mod+n` | 新規ノート作成             |
| `app.save-note`      | `mod+s` | 保留中自動保存をフラッシュ |
| `app.toggle-sidebar` | `mod+\` | サイドバー開閉             |
| `app.open-settings`  | `mod+,` | 設定モーダル表示           |
| `app.view-editor`    | `mod+1` | 表示モード=エディタ        |
| `app.view-split`     | `mod+2` | 表示モード=分割            |
| `app.view-preview`   | `mod+3` | 表示モード=プレビュー      |

エディタ操作（scope: editor）:

| actionId               | default       | 挙動               |
| ---------------------- | ------------- | ------------------ |
| `editor.bold`          | `mod+b`       | 太字 `**…**`       |
| `editor.italic`        | `mod+i`       | 斜体 `*…*`         |
| `editor.strikethrough` | `mod+shift+x` | 取り消し線 `~~…~~` |
| `editor.bullet-list`   | `mod+shift+8` | 箇条書き           |
| `editor.ordered-list`  | `mod+shift+7` | 番号付きリスト     |
| `editor.code-block`    | `mod+shift+k` | コードブロック     |
| `editor.blockquote`    | `mod+shift+q` | 引用               |
| `editor.insert-link`   | `mod+k`       | リンク挿入         |
| `editor.insert-image`  | `mod+shift+i` | 画像挿入           |

※ 既定値は実装時の確認で調整可（コンフリクト検証結果に従う）。ユーザーは自由に再バインド可能。

## Implementation outline

1. **共有カタログの新設**: `src/shared/keymap-catalog.ts` にアクション一覧（id/label/scope/defaultCombo/カテゴリ）を定義。`#shared` エイリアスを `electron.vite.config.ts`・両 tsconfig に追加。
2. **コンビネーション処理**: `lib/keymap/combo.ts` — 文字列 `↔` 構造の変換（parse/normalize）、`keydown` イベントとのマッチ、表示用フォーマット（`⌘⇧F` 等）。`lib/keymap/resolve.ts` — デフォルト + 上書き合成。
3. **共通コマンド化**: `lib/markdown-commands.ts` に選択テキストを Markdown で包む関数（bold/italic/… 全 9 種）を実装。`MarkdownToolbar.tsx` の `insertMarkdown` を削除して共通関数呼び出しへ置換（出力は現行と同一）。
4. **アプリディスパッチ**: `hooks/useKeymapDispatcher.ts` — window `keydown` で `app.*` コンビネーションを照合し、アクションコールバック（ref 経由）を実行。context guard を実装。`App.tsx` の既存 Cmd/Ctrl+F ハンドラを置換し、各アクションを配線。自動保存フラッシュはシグナルプロップ等で `MarkdownEditor` へ通知し保留タイマーを即時消化。
5. ~~**CodeMirror 注入**~~ → **不採用**（乖離参照）: エディタコマンドはディスパッチャが `EditorView` 参照へ適用する方式に変更。`useCodeMirror` は無変更。
6. **設定モーダル**: `KeymapSettings` コンポーネント（新設）で Keybindings セクションを描画。各行: アクション名・現在キー・「Change」ボタン（押下→次のキー入力をキャプチャ、Esc でキャンセル、Delete/Backspace で既定へ戻す）。重複は保存時に検出して警告。全リセットボタンも用意。
7. **永続化**: `AppSettings.keymap` を追加し、main の `mergeSettings` で上書きのみを検証・保存（未知アクションID は破棄、書式不正は破棄）。preload の型と API は変更不要（`updateSettings` が Partial なので）。
8. **メニュー衝突確認**: 実行時に `Cmd+N` / `Cmd+M` / `Cmd+W` 等がネイティブメニューに横取りされないか確認し、されていれば最小限のアプリケーションメニュー設定で回避（`src/main/index.ts`）。
9. **テスト**: ユニット（combo/resolve/commands）+ ストーリーインタラクション（KeymapSettings キャプチャ・リセット、エディタキー適用、ディスパッチ）+ 永続化プローブ。

**実装スライス分割（実行時の細分化）**: 計画上の 3 スライスを、より小さく検証可能な 4 スライスに細分化して進行する。

1. 共有基盤: `#shared` エイリアス設定（electron.vite.config / tsconfig 両方）+ `keymap-catalog.ts` + `keymap.ts`（combo parse/normalize/match/format/resolve）
2. 挙動層: `markdown-commands.ts` 共通化 + `useKeymapDispatcher`（`app.*` / `editor.*` 両スコープ）+ `App.tsx` 配線（既存 Cmd/Ctrl+F 置換・保存フラッシュ・EditorView 参照中継）。※CodeMirror 注入は乖離の通り不採用、`useCodeMirror.ts` / `src/main/index.ts` は変更なし
3. 設定 UI + 永続化: `settings.ts` の `keymap` フィールド + `SettingsModal` の Keybindings セクション（キーキャプチャ・リセット・重複警告）
4. 検証/テスト: ユニット + ストーリー + 永続化プローブ + `run-verify.sh` + ドキュメント同期

## Verify plan

- Static analysis checks: `pnpm run lint`、`pnpm run typecheck`、`pnpm run build`。
- Spec compliance criteria to confirm:
  - アクション一覧が共有カタログと UI で一致している（grep で `actionId` の重複/タイポがない）。
  - デフォルトキーマップ表（上記）と実装が一致。
  - 上書きのみ保存・リセットでエントリ削除になること。
  - 既存 Cmd/Ctrl+F の振る舞い（フォーカス+全選択）がキーマップ経由で維持されること。
- Documentation drift to check: `README.md` / `docs/` にショートカット記載がないか確認（あれば同期）。`AGENTS.md`・`CLAUDE.md` は変更不要の見込み。
- Evidence to capture:
  - `npx vitest run` の生出力（全パス）
  - 永続化プローブ（settings.json へ書き込み→再起動→復元。`docs/evidence/settings-e2e-probe.mts` のパターンを踏襲したプローブ or 手動確認）
  - Storybook での Keybindings セクション表示・キャプチャ操作の動作確認ログ

## Test plan

- Unit tests（vitest）:
  - `combo.ts`: parse（`mod+shift+b` 等）、正規化（`meta`↔`mod`、並び順正規化）、match（イベント一致/不一致、プラットフォーム別 `mod`）、format。
  - `resolve.ts`: デフォルトのみ / 上書き合成 / 未知アクション破棄 / 不正コンビネーション破棄、リセット=削除。
  - `markdown-commands.ts`: 選択あり/なし/複数行/プレースホルダ付きの出力とカーソル位置。（CodeMirror の `EditorState` を最小構成で生成して検証）
- Integration tests（Storybook `play` / vitest story モード）:
  - SettingsModal：Keybindings 一覧表示、Change→キーキャプチャ→表示更新、Esc キャンセル、リセット。
  - Editor/MarkdownToolbar：フォーカス中に `mod+b` 等を dispatch し、doc に `**…**` が挿入されることを確認。
  - ディスパッチャ：window に `keydown` を発行して対応アクション（検索フォーカス/新規作成等）が発火。
- Regression tests: 既存ストーリー全件（NoteSidebar / Header / SettingsModal / Editor / MarkdownToolbar / PluginManager 等）が通ること。
- Edge cases:
  - `input`/`textarea` フォーカス中の修飾キーなしコンビネーションで発火しない。
  - 重複コンビネーション設定時の警告表示と保存可否。
  - 不正コンビネーション（未知修飾キー、空、修飾キーのみ等）のサニタイズ。
  - サイドバー折りたたみ時（`md:w-0` / モバイル非表示）の `toggle-sidebar`・`open-settings` 挙動。
  - views モード切替が activeTab なし時も安全（no-op）。
- Evidence to capture: vitest 出力、プローブログ、Storybook 操作ログ。

## Risks and mitigations

- **ネイティブメニューのアクセラレータ横取り**（HIGH）: 未設定メニューの既定ロール（Cmd+N 新規ウィンドウ、Cmd+M 最小化、Cmd+W 閉じる等）がレンダラーより先に消費しうる。
  mitigations: 実装時に実機確認し、必要なら `src/main/index.ts` で最小メニュー（`autoHideMenuBar` 維持・衝突ロール除外）を設定。検証項目として AC に含める。
- **CodeMirror 既定キーマップとの衝突**（MEDIUM）: `defaultKeymap` / `historyKeymap` / markdown の `addKeymap` が同一コンビネーションを持つと、どちらが勝つか曖昧になる。
  mitigations: カスタムバインディングを優先（配列の先頭配置）。実装時に実効マッチ優先順を Storybook で確認。衝突があればデフォルト値を調整。
- **自動保存フラッシュのセマンティクス**（LOW/MEDIUM）: デバウンス中の保存を「即時実行」する結合が複雑になる可能性。
  mitigations: `MarkdownEditor` にフラッシュ信号を渡し、保留タイマーをクリアして即時 `onSave` する実装に統一。タブ切替時の既存フラッシュ経路と同じ関数を使う。
- **プラットフォーム差**（LOW）: `mod` の解決と表示（⌘/Ctrl）が OS で異なる。
  mitigations: 表示フォーマット関数で `navigator.platform` を見て出し分け。テストで両系を項目化。
- **スコープ肥大**（LOW）: エディタ書式コマンド 9 種 + アプリ 8 種の一括実装はスライス分割が必要。
  mitigations: 実装は「基盤（1〜5）→ UI/永続化（6〜7）→ 検証/テスト（8〜9）」の 3 スライスに分割して進行管理。

## Rollout or rollback notes

- `settings.json` は加法的拡張（`keymap` フィールド追加）のため、旧バージョンへ戻しても既存キーは無視され破壊しない。不要になったフィールドは後のメジャーで整理可。
- キーマップ基盤はイベントハンドラの差し替えのみで、ON/OFF フラグを設ける必要はない（無効化したい場合は全リセットでデフォルト動作に戻る）。
- 失敗時に `updateSettings({ keymap: {} })` を書き込めば即座に初期状態へ復帰できる。

## Open questions

- 自動保存フラッシュの「保存済み」フィードバック表示（トースト等）は今回のスコープに含めるか（現状 UI フィードバックなし。含めない前提で計画）。
- アプリ操作のサイドバータブ切替（file/git/calendar）やディレクトリ変更のショートカットは今回のデフォルトセットに含めない（ユーザー追加以外はカタログに含めない）。
- 修飾キーなしコンビネーションの許可：既定では禁止せず、設定時のみ警告表示とする方針。妥当か実装時に確認。

## Deviations recorded during implementation

- **ディスパッチの責務分離（変更）**: 計画当初は `editor.*` を CodeMirror キーマップ注入（`useCodeMirror` の `keymap.of` 先頭配置）で処理する方針だったが、**`editor.*` も window レベルのディスパッチャで処理**する方式に変更した。
  rationale: (1) `mod+shift+7/8`（リスト）は標準レイアウトで `event.key` が `&`/`*` 等の句読点になるため、CodeMirror のキー文字列マッチ（`event.key` 依存）では既定コンビネーションが発火しない。共有 `matchesCombo` は `event.code`（物理キー）も照合するためレイアウト非依存で確実にマッチする。(2) markdown 拡張の `addKeymap`（`Mod-b`/`Mod-i` 等）より優先順位を決定的にするため、`preventDefault` で CodeMirror の処理を抑止する方式が単純。(3) マッチング経路が 1 本になり `useCodeMirror.ts` と CodeMirror 既定キーマップは無変更で済む。
  → 結果: `useCodeMirror.ts` は変更対象外。`App.tsx` のディスパッチャが `app.*` と `editor.*` の両方を扱い、editor コマンドは `App` が保持する `EditorView` 参照（`MarkdownEditor` の `onEditorViewReady` 経由）へ適用する。
- **共有モジュール配置（変更）**: `lib/keymap/combo.ts` + `lib/keymap/resolve.ts` の 2 分割案は、`src/shared/keymap.ts` 1 モジュールに集約した（main と renderer の両方から利用するため `#shared` 配下に配置）。
- **ネイティブメニュー衝突（検査で解決・変更不要）**: `src/main/index.ts` に明示メニューは無く、Electron 既定メニューを利用。コード検査の結果、既定メニューは macOS で `Cmd+W`（閉じる）/`Cmd+M`（最小化）/`Cmd+Q`（終了）と編集ロール（`Cmd+Z/Y/X/C/V/A`）、Windows/Linux は File=quit と標準 Edit のみで、本カタログの既定（`mod+f/n/s/k/b/i/,/1/2/3/backslash` と `mod+shift+7/8/k/q/x/i`）とは衝突しない。`optimizer.watchWindowShortcuts` は F12 と `CmdOrCtrl+R` のみ。よってメニュー調整は不要。
- **Storybook 用 `#shared` エイリアス（範囲拡張・インフラ）**: テスト基盤として `.storybook/main.ts` の vite エイリアスに `#shared → src/shared` を追加した（`KeymapSettings` が初めて `#shared` を import するストーリー描画コンポーネントになったため、Storybook テストサーバーが解決できない問題を解消。スライス 4 の story/unit テストもこれに依存）。

## Progress checklist

- [x] Plan reviewed
- [x] Branch created
- [x] Implementation started

### 実装スライス進捗（4 スライス分割）

- [x] 1. 共有基盤 — `a3071c4 feat(keymap): add keymap catalog and combo utilities`
- [x] 2. 挙動層 — `905ecbd feat(keymap): dispatch keymap actions and extract markdown commands`
- [x] 3. 設定 UI + 永続化 — `ce161f1 feat(keymap): add keymap settings ui and persistence`
- [x] 4. 検証/テスト — `99ccc5 test(keymap): add keymap unit, story, and persistence tests`（unit 49 + storybook 77 = 126 tests 全パス、Electron 永続化プローブ 3 フェーズ全パス、run-verify exit 0）
- [x] Review artifact created — `docs/reports/self-review-2026-09-22-keymap-customization.md`（merge: Yes、LOW 3 件の follow-up のみ）
- [x] Verification artifact created — `docs/reports/verify-2026-09-22-keymap-customization.md`（AC 10 件全達成、静的分析 3 コマンド pass）
- [x] Test artifact created — `docs/reports/test-2026-09-22-keymap-customization.md`（126/126 tests + プローブ 3/3 フェーズ pass）
- [ ] PR created
