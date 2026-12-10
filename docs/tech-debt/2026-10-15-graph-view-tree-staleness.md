# グラフ表示中にノート削除・新規作成・リネームしてもグラフが再取得されない

- Date: 2026-10-15
- Source: docs/reports/self-review-2026-10-15-graph-view.md
- Related plan: docs/plans/active/2026-10-15-graph-view.md

## What

グラフビューの再取得契機は「ビューを開いたとき / 外部 `vault:changed` 受信時 /
グラフ表示中のアプリ内保存後の約 400ms デバウンス」の 3 つだけです。

アプリ内のツリー操作——ノートの削除（`handleDeleteNode`）、新規作成（`handleCreateNote`）、
リネーム（`handleRenameNode`）——は `vault:changed` を発火しません（アプリ自身の書き込みは
エコー抑止されるため）。したがってグラフ表示中にこれらを行うと、グラフは次の再取得まで
古いままになります。

## 更新（2026-12-10 / 解消）

ツリー操作の成功後に `scheduleGraphRefresh()` を呼ぶようにした
（`handleCreateDailyNote` / `handleTemplateSelect` / `handleDeleteNode` /
`handleRenameNode` / `handleImportMarkdown` / `handleRestoreTrash` /
`handlePurgeTrash` / `handlePurgeAllTrash`）。グラフ表示中のみ 400ms デバウンスで
再取得する既存ヘルパを再利用している。

## Impact

- グラフ表示中にノートを削除しても、そのノード / エッジが表示に残る。
- 新規作成したノート・変更したリンクが、ビューを切り替えるまで現れない。
- 編集（本文保存）は `scheduleGraphRefresh` で追従するため、主に「削除・作成・リネーム」が対象。

## Why deferred

グラフビューの受け入れ基準（AC）に含まれない。計画では再取得契機を上記 3 つと明記しており、
self-review では LOW と分類。実害は表示が一時的に古くなるだけで、vault を壊さない。

## Trigger to pay down

グラフ利用が増え、ツリー操作後の表示ズレが問題として認識されたとき。

## Suggested fix

- `handleDeleteNode` / `handleCreateNote` / `handleRenameNode` の成功後に
  `scheduleGraphRefresh()`（`mainView === 'graph'` のときだけ動く既存ヘルパ）を呼ぶ。
- もしくはツリー更新系の共通ハンドラから一元的に再取得をスケジュールする。
- 追加時には「グラフ表示中にノートを削除するとノードが消える」ストーリー / テストを足す。
