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

## 更新（2026-10-21 / graph レイアウト設定）

`graph` は 2 つ目のフィールド（`linkDistance` / `gravity`）を持つ最初のグループで、
この tech-debt の「Trigger to pay down」が実際に発火した。`storeSettings` で
**`graph` だけ深いマージ**にすることで、`{ graph: { gravity } }` のような部分更新でも
兄弟の `linkDistance` が保持されるようになった（`src/main/db/repositories.ts`）。

残るのは `editor` / `appearance` など他のグループで、同様にフィールドが増えた
ときの同種の課題。`graph` で行った「グループ単位の deep merge」を一般化して
適用するか、フラットなパッチ API へ移すかは未決。

## 更新（2026-12-10 / 解消）

`storeSettings` のグループ単位 deep merge を `editor` / `appearance` / `fontSettings` /
`trash` / `vault` / `graph` に一般化した（`src/main/db/repositories.ts` の
`mergeSection`）。`{ editor: { vimMode } }` のような部分更新でも兄弟フィールドが
保持されるようになり、`repositories.test.ts` にグループ単位の部分更新テストを追加した。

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
