# 設定グループの浅い置換（`editor` / `appearance`）が将来の兄弟フィールドを消しうる

- Date: 2026-10-13
- Source: docs/reports/self-review-2026-10-13-live-preview.md
- Related plan: docs/plans/active/2026-10-13-live-preview.md

## What

`src/renderer/src/App.tsx` の設定永続化 effect は、グループ単位の部分更新として
`window.api.updateSettings({ editor: { livePreview } })` /
`{ appearance: { transparentBackground } }` を送る。main 側 `updateSettings` は
トップレベルの浅いマージ後に `mergeSettings` を通すため、送ったグループオブジェクトが
そのままグループ全体を置換する。

現状 `editor` も `appearance` もフィールドは 1 つだけなので実害はない。

## Impact

- 将来 `editor` や `appearance` に 2 つ目のフィールドを追加したとき、
  片方だけを送る部分更新がもう片方を既定値（`merge*Settings` のサニタイズ結果）へ
  巻き戻す。
- 実害は「設定が勝手に戻る」という分かりにくい不具合として現れる。

## Why deferred

インラインライブプレビュー機能のスコープ外であり、各グループが単一フィールドの間は
問題にならない。self-review では LOW と分類。

## Trigger to pay down

`editor` / `appearance`（または同様のグループ）に 2 つ目のフィールドを追加するとき。

## Suggested fix

- グループ内の部分更新を深いマージにする（main 側 `mergeSettings` の前段で
  `{ ...current[group], ...patch[group] }` を行う）。
- もしくはグループ送信をやめ、フィールド単位のフラットなパッチ API にする。
- 追加時には「片方のフィールドだけ更新してももう片方が保持される」テストを足す。
