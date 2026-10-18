# Storybook インタラクションテスト `Editor > Emoji Completion` が断続的に失敗する

- Date: 2026-10-16
- Source: docs/reports/test-2026-10-15-graph-view.md
- Related plan: docs/plans/active/2026-10-15-graph-view.md（グラフビュー機能。本件とは無関係）

## What

`src/renderer/src/components/editor/Editor/Editor.stories.tsx` の `Emoji Completion` ストーリーが
断続的に失敗します。

```
AssertionError: expected { status: 'pending' } to deeply equal { status: 'active' }
```

- 発生頻度: `pnpm exec vitest run --project storybook` を繰り返すと約 3〜4 回に 1 回。
- 失敗する file はグラフビュー機能の diff（`main..HEAD`）に含まれず、editor 側は未変更。
- 再実行すると pass します（タイミング依存のフレーク）。

## Impact

- CI / ローカルで storybook テストがまれに赤落ちし、変更と無関係な再実行を強いられます。
- 失敗が本物の回帰かフレークかの切り分けに毎回コストがかかります。

## Why deferred

グラフビュー機能のスコープ外（editor は未変更）。self-review / verify / test でも
非ブロッキングと判断。テスト自体の安定化は別タスクが適切。

## Trigger to pay down

storybook テストの赤落ちが CI で頻発し、無視できないコストになったとき。
または emoji 補完（`:` → 絵文字サジェスト）まわりを触るとき。

## Suggested fix

- アサーションを `expect.poll` / `waitFor` でステータスが `active` になるまで待つ形にする。
- あるいは補完候補の表示完了を待つ `findBy*` 相当のクエリを使う。
- 失敗を再現する最小ストーリーを切り出し、fake timer / 明示的なユーザーイベント順序で安定化する。
