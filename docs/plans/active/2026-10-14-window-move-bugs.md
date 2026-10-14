# ノートタブがあるときもタブバーの空きでウィンドウを移動する

- Status: Approved
- Owner: OpenCode
- Date: 2026-10-14
- Related request: 「ノートタブを開いていても、タブの無いヘッダーの空きをドラッグしてウィンドウを移動したい」（Grok plan セッション `01a139df` 由来）
- Related issue: N/A
- Type: feat
- Branch: feat/window-move-bugs

## Objective

ノートタブが 1 つ以上開いていても、ヘッダーのタブが無い部分をドラッグするとウィンドウが移動するようにする。タブの選択・閉じる・横スクロール、メニューボタン、macOS の信号機ボタンまわりは現状のままにする。

## Root cause

`src/renderer/src/components/layout/Header/Header.tsx` のタブ列ラッパーが `flex-1` かつ `WebkitAppRegion: 'no-drag'` かつ `overflow-x-auto` になっている。

ウィンドウは `titleBarStyle: 'hidden'`（`src/main/index.ts`）で、移動は `<header>` の `-webkit-app-region: drag` に依存する。Electron / Chromium は `no-drag` 要素の border box 全体を移動対象から外す。

- タブ 0 件: `no-drag` のタブ列は中身が無く、ヘッダーの空きは drag のまま。ウィンドウは動く。
- タブ 1 件以上: タブ列が残り幅いっぱいの `no-drag` になり、タブの右側の空きもその中に入る。そこをドラッグしても動かない。

`overflow-x: auto` を drag 領域に置くと、その要素の中では親の drag が効かない、という既知の制約もある。

## Scope

1. `Header.tsx` のヘッダー内ドラッグ領域だけを直す。
2. タブチップ（タイトルと閉じるボタン）だけを `no-drag` にする。
3. タブ列のスクロール容器は中身の幅（上限は残り幅）にし、右側の空きは明示的な `drag` 領域に残す。
4. タブが 0 件のときはタブ列（`no-drag`）自体を描画しない（空の `no-drag` を作らない）。
5. 既存の `WithTabs` / `EmptyTabs` / `SidebarClosed` ストーリーに、領域の付け方を確認する `play` を足す。

## Non-goals

- サイドバー上端（ファイル / カレンダー / タグ / ゴミ箱）のドラッグ領域は変えない。
- タブの並べ替え、ダブルクリックでズーム、独自の `startDragging` IPC は足さない。
- 開発時の DevTools 自動オープンは変えない。
- タブが横いっぱいに埋まり、空きが無いときの移動用グリップは足さない。そのときはサイドバー上端とヘッダー右の `pr-2` が移動領域として残る。
- タブ列の高さ（`h-9`）やタブチップの見た目は変えない。

## Assumptions

- `header` 要素は `-webkit-app-region: drag` を inline style で持つ（既存どおり）。
- Storybook の `play` は chromium（`@vitest/browser-playwright`）で実行され、`element.style.getPropertyValue('-webkit-app-region')` を読める。
- タブ列を内容幅に縮めても、タブがはみ出す場合は従来どおり列内で横スクロールする。

## Affected areas

| File                                                           | 変更内容                                                                |
| -------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `src/renderer/src/components/layout/Header/Header.tsx`         | タブ列を内容幅の `no-drag` にし、残り幅を明示的な `drag` ラッパーにする |
| `src/renderer/src/components/layout/Header/Header.stories.tsx` | 3 ストーリーに `play` を追加し、drag / no-drag の範囲と操作を断言する   |

## Design decisions

Critical forks: None.

空きを drag に戻す方法は、タブ列を内容幅に縮めて `no-drag` をその箱だけに付ける。タブ列ラッパーを `flex-1` のまま `drag` に戻す案は、`overflow-x: auto` が drag を無効にする既知の不具合に再度当たるため採らない。マウスイベントでウィンドウを動かす案は、フレームレス移動の既存手段で足りるため採らない。

タブ 0 件のときはタブ列 `no-drag` を描画しない。空の `no-drag` を残すと Chromium の「空 box は除外されない」挙動に依存し、将来の実装変更で再発しやすいため。

## Acceptance criteria

- [ ] タブ 0 件のとき、メニューボタン以外のヘッダーをドラッグするとウィンドウが動く（ヘッダー内の `no-drag` はメニューボタン側だけ）。
- [ ] タブが 1 件以上で右側に空きがあるとき、その空きをドラッグするとウィンドウが動く（タブ列の `no-drag` は残り幅いっぱいではない）。
- [ ] タブ本体のクリックで選択でき、閉じるボタンでタブが閉じる。
- [ ] タブが幅を超えるときはタブ列だけ横スクロールし、タブのクリックと閉じるはスクロール後も動く。
- [ ] サイドバーを閉じた macOS で、信号機ボタンとメニューボタンが重ならず、メニューボタンは押せる。
- [ ] サイドバー上端の見た目と操作は変わらない。

## Implementation outline

1. `Header.tsx` の構造を次のようにする。
   - `<header>` は今どおり `drag`。
   - メニューボタンのラッパーは今どおり `no-drag`（サイドバーを閉じた macOS の `ml-18` も維持）。
   - その右に `min-w-0 flex-1` の空き用ラッパーを置き、`WebkitAppRegion: 'drag'` を明示する。子要素が drag 親のヒットを塞がないようにするため。
   - その中のタブ列だけ `no-drag`。クラスは `flex max-w-full min-w-0 items-center gap-1 overflow-x-auto py-1`。`flex-1` は付けない。幅はタブの合計、はみ出すときはこの箱の中だけ横スクロールする。
   - タブが 0 件のときはタブ列を描画しない（`tabs.length > 0` で条件描画）。
   - 各タブのクリックと「Close tab」はその `no-drag` 箱の中に残す。
2. `Header.stories.tsx` の既存 3 ストーリーに `play` を足し、次を断言する。
   - `header` の `WebkitAppRegion` は `drag`。
   - メニューボタンの祖先に `no-drag` がある。
   - タブがあるとき、タブ要素の祖先に `no-drag` があり、その `no-drag` 要素は空き用ラッパーより狭い（残り幅いっぱいではない）。
   - タブが無いとき、ヘッダー内の `no-drag` はメニューボタン側だけ。
   - タブのクリックで `onSelectTab`、閉じるボタンで `onCloseTab` が呼ばれる。
   - サイドバー閉時はメニューボタンをクリックすると `onMenuClick` が呼ばれる。
3. 実装後、DevTools を閉じた Electron ウィンドウでドラッグを確認する。DevTools を開いたままだと `-webkit-app-region` 自体が不安定になる（Electron の既知の制限）。

## Verify plan

- Static analysis checks: `pnpm run typecheck` / `pnpm run lint`（`./scripts/run-static-verify.sh` 経由）。
- Spec compliance criteria to confirm: 上記 Acceptance criteria を 1 件ずつ、diff と story の `play` で確認する。
- Documentation drift to check: `Header.tsx` のドラッグ領域はドキュメント化されていないため、`README.md` / `AGENTS.md` / `.claude/rules/` の更新は不要と判断する。差分があれば記録する。
- Evidence to capture: `./scripts/run-static-verify.sh` の生ログを `docs/evidence/verify-<date>-window-move-bugs.log` に保存する。

## Test plan

- Unit tests: `Header.tsx` に DOM 環境を持つ unit テストは無い（`vitest.config.ts` の `unit` プロジェクトは `environment: 'node'`、`include: ['src/**/*.test.ts']`）。既存 unit が壊れていないことを `./scripts/run-test.sh` で確認する。
- Integration tests: 該当なし。
- Regression tests: Storybook `play`（`vitest --project storybook`）で drag / no-drag の範囲とタブ操作を回帰確認する。実行できない場合は「未実行」と記録する。
- Edge cases: タブ 0 件、タブ 1 件、タブ多数（横スクロール）、サイドバー閉（macOS `ml-18`）。
- 手動: Electron の開発ウィンドウで、DevTools を閉じた状態でウィンドウドラッグを確認する。
- Evidence to capture: `./scripts/run-test.sh` の生ログを `docs/evidence/test-<date>-window-move-bugs.log` に保存する。storybook を実行できた場合はその出力も同ファイルに残す。

## Risks and mitigations

- タブ列を縮めた結果、1 件のときだけ横スクロールや高さ（`h-9`）がずれる可能性がある。story の `play` と実ウィンドウで見る。
- `drag` を子に明示し忘れると、ラッパーが親の drag を再び塞ぐ。実装時に空き用ラッパーへ明示する。
- DevTools を開いたまま確認すると、修正後も動かないように見える。確認手順で DevTools を閉じる。
- 実ウィンドウのドラッグはブラウザや Storybook では再現できない。Electron 開発ウィンドウでの手動確認が必要で、CI では担保できない（Known gap として PR に記録する）。

## Rollout or rollback notes

`Header.tsx` と `Header.stories.tsx` の変更だけを戻せば元の挙動に戻る。データやウィンドウ生成オプションは触らない。

## Open questions

- なし（タブが横いっぱいで空きが無いときの移動グリップは Non-goal として据え置き）。

## Evidence targets

- `docs/evidence/verify-<date>-window-move-bugs.log` — 静的検証の生ログ
- `docs/evidence/test-<date>-window-move-bugs.log` — unit / storybook テストの生ログ

## Progress checklist

- [x] Plan reviewed
- [x] Branch created (`feat/window-move-bugs`)
- [x] Implementation started
- [x] Review artifact created
- [x] Verification artifact created
- [x] Test artifact created
- [ ] PR created
