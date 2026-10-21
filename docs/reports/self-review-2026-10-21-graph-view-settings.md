# Self-review report: グラフビューのレイアウト設定（リンク距離・中心引力）

- Date: 2026-10-21
- Plan: `docs/plans/active/2026-10-21-graph-view-settings.md`
- Reviewer: big-pickle（opencode、メインコンテキスト inline）
- Scope: `main...HEAD`（21 files / +1420 −41。うち docs（README / data-model / plan / spec）とテスト・stories が約半分）

## Evidence reviewed

- `git diff main...HEAD`（`src/shared/graph-settings.ts` / `.test.ts`、`src/main/db/settings-model.ts` / `.test.ts`、`src/main/db/repositories.ts` / `.test.ts`、`src/preload/index.d.ts`、`src/renderer/src/lib/graph-layout.ts` / `.test.ts`、`src/renderer/src/App.tsx`、`components/graph/GraphView/GraphView.tsx` / `.stories.tsx`、`components/settings/GraphSettings/*`、`components/settings/SettingsModal/*`、`README.md`、`docs/architecture/data-model.md`）
- 実装前後の挙動差分の確認: `K_FACTOR` / `GRAVITY` の削除と `LayoutState.linkDistance` / `.gravity` への移行（`stepLayout` のシグネチャ不変）
- 保存経路の追踪: `App.tsx` → `preload.updateSettings` → `ipcMain 'settings:set'` → `repo.storeSettings` → `mergeSettings` → `clampGraphSettings`
- 依存・セキュリティ面: `git diff main...HEAD -- package.json pnpm-lock.yaml` は空（新規依存なし）。`dangerouslySetInnerHTML` / `eval` / `innerHTML` の使用なし、`console.*` / `TODO` / `FIXME` / `debugger` 残骸なし、秘密情報の埋め込みなし

## Findings

| Severity | Area               | Finding                                                                                                                                                                                        | Evidence                                                                    | Recommendation                                                                                                                                                                                   |
| -------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| LOW      | naming             | `GraphSettings` コンポーネントと `#shared/graph-settings` の `GraphSettings` 型が同名で、利用側で型を `type GraphSettings as GraphSettingsValue` へエイリアス해야 한다                         | `GraphSettings.tsx:9`、`SettingsModal.tsx:9`、`SettingsModal.tsx:36`        | 許容。型は `#shared`、コンポーネントは `components/settings/GraphSettings/` に居るためスコープは分離済み。型名を `GraphLayoutSettings` へ改名すると影響範囲が広がる割に利得が小さい              |
| LOW      | maintainability    | `App.tsx` の新しい保存 effect だけガードが `settingsReadyRef.current` のみで、兄弟の永続化 effect 5 件は `settingsReadyRef.current && !syncedSettingsRef.current` になっている                 | `App.tsx:738-766`（兄弟） vs `App.tsx:771-778`（新規）                      | 現状は挙動同一（`syncedSettingsRef.current` はコード全体で一度も `true` にならないため）。同期レイヤーが復活した場合にだけ食い違うので、揃えるか tech-debt として明示する                        |
| LOW      | null-safety        | `clampNumber` の `Number(value)` 変換は真偽値と空文字を数値扱いする（`true` → 1、`''` → 0 → 下限へクランプ）。ドキュメントコメントの「非数値は既定値へフォールバック」という説明と実態がずれる | `src/shared/graph-settings.ts:51`（`Number(value)`）、同 36-42 行のコメント | 影響は極小（DB に入るのはアプリが書く数値だけ）。コメントを実態に合わせるか、`typeof value === 'boolean'                                                                                         |     | value === ''` を弾く。**任意** |
| LOW      | docs               | `LayoutState.linkDistance` のコメントにある実測値「300 ステップ後 ≒ 137.7」は実測 142.2 とずれている                                                                                           | `src/renderer/src/lib/graph-layout.ts:41-43`                                | 既存の `K_FACTOR` 定数のコメントを移動したもので**本変更の前から**ずれていた値。別 PR で実測値に更新するのが適切                                                                                 |
| LOW      | maintainability    | `GraphView.stories.tsx` にテスト用の手書きヘルパー（`waitForSettled` の 200ms ポーリング、`parseTranslate`、`distance`）が stories ファイル内に同居している（+219 行）                         | `GraphView.stories.tsx:40-73`                                               | 許容。Storybook がこのリポジトリの結合テスト面であり、位置保持を検証するには変換の解析が要る。ただし stories が肥大化したら `src/renderer/src/lib/` 配下のテストユーティリティへの切り出しを検討 |
| INFO     | unnecessary-change | `GraphSettings/index.ts` はコンポーネントのみを再エクスポート（`GraphView/index.ts` は `GraphViewProps` も出す）。`KeymapSettings` / `PluginManager` と同じ慣習なので逸脱ではない              | `components/settings/GraphSettings/index.ts`                                | 対応不要                                                                                                                                                                                         |
| INFO     | maintainability    | bootstrap 時に保存済み `graph` 値が既定値と違うと、300ms デバウンス保存が同じ値を 1 回書き戻す（`updated_at` が更新されるだけ）                                                                | `App.tsx:271`（`settingsReadyRef.current = true` が state setter より前）   | 影響なし。`setGraphSettings` の参照保持で既定値時は回避済み。theme / font 等の兄弟 effect と同じ既存パターン                                                                                     |
| INFO     | unnecessary-change | `clampGraphSettings` は `AppSettings` の `graph` セクションだけを deep merge する特殊扱いを `storeSettings` に持ち已达ませている（他セクションは shallow merge のまま）                        | `src/main/db/repositories.ts:354-366`                                       | 意図通り（plan 設計判断 3 / 受け入れ基準「部分更新で兄弟フィールドを保持」）。`graph` 以外のセクション今後で deep merge が必要になったら、`storeSettings` のマージ方針を一般化する               |

## Checks performed

- 命名: 新規シンボル（`GraphSettings` 型 / `clampGraphSettings` / `DEFAULT_GRAPH_SETTINGS` / `MIN_*` / `MAX_*` / `*_STEP`）は grep 可能で、共有モジュールに一元化されている
- 読みやすさ: `clampGraphSettings` は副作用なし・純関数。`GraphView` のデータ変更 effect は 1 箇所だけパラメータ適用点を持つ（`sameNodes` 分岐で `current.linkDistance` / `current.gravity` を更新してから `reheatLayout`）
- typos: 差分内に明らかな誤字なし（UI 文字列 "Link distance" / "Center gravity" / "Reset to defaults" は story の `getByRole` / `getByText` と一致）
- null-safety: `partial.graph` が非オブジェクト（null / 文字列 / 数値）の場合は `partialGraph = {}` へ退避し、既存値を維持。`clampGraphSettings` は非オブジェクトを `{}` として扱う
- デバッグ残骸 / 秘密情報 / 例外握りつぶし: なし。新規 try-catch なし（`clampGraphSettings` は例外を投げない純粋な変換）
- セキュリティ: IPC 入力は `unknown` として受け、main 側で `mergeSettings` → `clampGraphSettings` により必ず数値へ正規化。SQL はプレースホルダ経由（既存）
- 不要な変更: 既存テスト・既存 story の改変なし。`stepLayout(state)` のシグネチャ不変。`package.json` / `pnpm-lock.yaml` 差分なし

## Positive notes

- 既定値 0.6 / 2.0 を共有モジュールへ移すことで「既定値」の単一情報源を実現した。`graph-layout.test.ts` に「省略時と明示指定時で座標が完全一致する」回帰テストがあり、既定の挙動が変わっていないことを決定的に担保している
- `storeSettings` の `graph` だけ deep merge という例外を、コメントで理由を明示したうえで局所的に閉じ込めている（他セクションの挙動を変えていない）
- `GraphView` の effect 依存を `settings` オブジェクトではなく `linkDistance` / `gravity` の primitive にしている（plan のリスク表どおり）。同一値の親再描画でレイアウトを作り直さない
- 位置保持 + `reheatLayout` という既存のドラッグ後挙動と同じ再加熱機構を流用しており、新しいアニメーション実装を持ち込まなかった

## Tech debt identified

| Debt item                                                                                                                                              | Impact | Why deferred                                                            | Trigger to pay down                                                   | Related plan/report                                                                                                    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | ----------------------------------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `syncedSettingsRef` が常に `false`（同期レイヤー削除の名残）で、5 つの永続化 effect のガードが実質無効。bootstrap 直後に同一値の `settings:set` が走る | 低     | 既存コード。本 PR の `graph` 保存 effect も同じ方式を踏襲した           | 設定同期（pull 反映）を復活させる、または永続化レイヤーを再設計する時 | **既存エントリ**: `docs/tech-debt/2026-10-12-settings-persist-always-writes.md`                                        |
| 設定グループの shallow replace が、2 つ目のフィールドを持つグループで兄弟を巻き戻す                                                                    | 低     | `graph` だけ既に deep merge で解消。他グループは単一フィールドのまま    | `editor` / `appearance` などに 2 つ目のフィールドを追加する時         | **既存エントリ**: `docs/tech-debt/2026-10-13-settings-group-shallow-replace.md`（本 PR で `graph` 分の解消を追記済み） |
| `vault-service.test.ts > ignores .git writes` が full-suite 実行時に時折失敗（並列負荷下での `fs.watch` タイミング）                                   | 低     | 本 PR と無関係（vault watcher の既存フレーク）。docs 差分では再現しない | CI で断続的に失敗し始めたら                                           | **既存エントリ**: `docs/tech-debt/2026-10-13-vault-service-fs-watcher-flaky.md`                                        |
| `LayoutState.linkDistance` / `.gravity` のコメント内の実測値が古い（137.7 / 3940px）                                                                   | 低     | 移動した既存コメント。実測値の再計測は別 PR                             | レイアウト定数を再去する時                                            | 新規エントリ不要（コードコメントの追随で解消可能）                                                                     |

_(新規の tech-debt ファイルは追加せず、既存の 3 エントリ와의重複を確認したうえで `2026-10-13-settings-group-shallow-replace.md` のみ本 PR での解消内容を追記した。)_

## Recommendation

- Merge: **可**。CRITICAL / HIGH / MEDIUM の指摘なし。LOW 5 件はいずれも「任意で直す」派生的な指摘、または既存コード由来であり、blocking ではない。LOW 2（`App.tsx` のガード不整合・`clampNumber` の真偽値変換）は本 PR 内で直す判断もありえるが、修正すると保存の副作用が増減する（挙動が変わる）ため、次回 settings 永続化 reducer を触る時にまとめて扱うのが安全
- Follow-ups:
  1. `clampNumber` の真偽値 / 空文字の扱いをコメントかコードで実態に合わせる
  2. `App.tsx` の永続化 effect のガード形式を 6 件で統一する
  3. `LayoutState` のコメント内の実測値を再計測して更新する
