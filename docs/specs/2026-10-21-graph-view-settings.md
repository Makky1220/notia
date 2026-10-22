# グラフビューのレイアウト設定（リンク距離・中心引力）

- Status: Approved
- Owner: opencode
- Date: 2026-10-21
- Related request: ユーザー依頼「graph view に関する設定を追加したい」
- Type: feature
- Branch: feat/graph-view-settings

## Summary

グラフビューの力学パラメータ（リンク距離・中心引力）をアプリ設定として永続化し、設定
モーダルからスライダーで調整できるようにする。変更は開いているグラフへ即座にアニメーション
付きで反映され、次回起動後も維持される。既定値は現状の挙動と同一のため、既存利用者は何も
変わらない。

## Background and problem

### Current state

- グラフレイアウトは `src/renderer/src/lib/graph-layout.ts` のモジュール定数
  `K_FACTOR = 0.6`（理想エッジ長）と `GRAVITY = 2`（中心引力）で固定されている。
- 値はコードに埋め込まれており、UI から変更する手段がない。ノードが密に偏る／疎に
  広がる状態を、ユーザーはコード編集でしか解消できない。
- 2026-10-15 の graph-view 計画（`docs/plans/archive/2026-10-15-graph-view.md`）で
  「反発係数などのレイアウト設定 UI」は Non-goals として明示的に除外されていた。今回の
  仕様はその除外を解除する。
- 既存の設定は `AppSettings` の `appearance` / `editor` などセクション単位の
  構造で、`src/main/db/settings-model.ts` に型とサニタイズ、`src/preload/index.d.ts` に
  レンダラ用の型複製、`src/renderer/src/components/settings/SettingsModal/` に UI が
  ある。

### Desired state

- 設定モーダルの "Graph" セクションに "Link distance" / "Center gravity" の
  スライダーがあり、調整結果は即座にグラフへ反映される（ノード位置は保ったまま
  アニメーションで再平衡）。
- 値は SQLite の settings 行に保存され、アプリ再起動後も同じグラフが再現される。
- 既定値は現状の定数と同一（linkDistance 0.6 / gravity 2）のまま。

## Requirements

### Functional requirements

- [ ] `AppSettings` に `graph` セクション（`linkDistance` / `gravity` の 2 フィールド）
      を追加し、既存の `appearance` / `editor` と同じ構造（型定義 + サニタイズ + 既定値）
      で扱う。
- [ ] 設定値・範囲・刻み・既定値を単一の情報源に定義する（`src/shared/graph-settings.ts`）:
  - `linkDistance`: 既定 `0.6`、範囲 `0.1`–`2.0`、刻み `0.05`
  - `gravity`: 既定 `2`、範囲 `0`–`10`、刻み `0.1`
- [ ] 設定読み込み時、範囲外・非数値・欠落は範囲へ clamp し、既定値を外さない
      （`mergeGraphSettings` がサニタイズ責務を持つ）。
- [ ] 設定の保存は `settings:set` IPC → `repo.storeSettings` の既存経路を使い、
      SQLite の settings 行（`user_id = LOCAL_USER_ID`）へ保存する。vault 別・ユーザー別
      の保存はしない（アプリ全体で 1 つ）。
- [ ] `repo.storeSettings` の浅マージ（`{ ...current, ...partial }`）は `graph` セクション
      全体を置換してしまうため、`graph` のみ深いマージ（`{ ...current.graph, ...partial.graph }`）
      にして、1 フィールドだけの部分更新でも他フィールドが既定値へ戻らないようにする。
      他のセクションの既存挙動は変更しない。
- [ ] レンダラは保存時に `graph` セクションの 2 フィールドを常にまとめて送る
      （部分送信に依存した実装にしない）。
- [ ] レイアウト計算は `LayoutState` に `linkDistance` / `gravity` を持たせ、
      `stepLayout(state)` が state から読む（**公開関数のシグネチャは変更しない**）。
      `K_FACTOR` / `GRAVITY` 定数は共有モジュールの既定値へ移動する。
- [ ] `createLayoutState` は `options.linkDistance` / `options.gravity` を受け取れる
      ようにし、未指定時は既定値を使う。
- [ ] 設定値の変更は、グラフ表示中に**即座に**反映する。ノード位置は保持したまま
      `reheatLayout` で再加熱し、アニメーションで新しい平衡点へ滑らかに移動する
      （レイアウトを作り直さない）。
- [ ] 設定モーダルに "Graph" セクションを追加し、スライダー 2 本・現在値の数値表示・
      "Reset to defaults" ボタン・各項目の説明文を配置する。スライダーは内部値
      （0.6 / 2.0 など）を直接載せる。
- [ ] 設定の変更はデバウンス（300ms）後に自動保存する。既存の他設定と同じ
      `settingsReadyRef` ガードを併用し、起動直後の既定値書き込みを避ける。
- [ ] "Reset to defaults" で両パラメータを既定値へ戻し、グラフも再計算する。
- [ ] アプリ UI の文言は既存 SettingsModal に合わせ英語表記とする
      （"Link distance" / "Center gravity" / "Reset to defaults"）。

### Non-functional requirements

- [ ] デフォルト設定では、レンダリング・レイアウト結果が変更前と同一であること
      （既存レイアウトの回帰を unit テストで保証する）。
- [ ] レイアウト計算量は変更前と同じ O(n²) 全ペア反発のままである。パラメータ設定の
      追加による計算量増加はない。
- [ ] 新規 npm 依存を追加しない。
- [ ] 既存のアクセシビリティ方針（`aria-label` を持つ操作要素、キーボード操作可能）に
      従い、スライダーはネイティブの `input[type=range]` を使う。
- [ ] 既存の設定セクション（Vault / Theme / Appearance / Editor / Font / Keybindings）の
      挙動を変更しない。

## Acceptance criteria

- [ ] Given 設定モーダルを開く, When "Graph" セクションを見る, Then "Link distance" と
      "Center gravity" のスライダー・現在値表示・"Reset to defaults" ボタンが表示され、
      既定値が 0.60 と 2.0 である
- [ ] Given "Link distance" スライダーを操作する, When 値を確定する, Then 開いている
      グラフのノードが位置を保ったままアニメーションで再平衡し、グラフの辺長が変化し、
      値が設定 DB に保存される
- [ ] Given "Center gravity" を大きくする, When グラフが再計算される, Then ノードが
      画面中央へより強く引き寄せられる（平衡半径が小さくなる）
- [ ] Given 保存済みの graph 設定がある, When アプリを再起動してグラフを開く, Then
      保存された値でグラフが初期配置・再平衡される
- [ ] Given DB に範囲外の値（例: linkDistance = 99）が入っている, When 設定を読み込む,
      Then 値は 2.0 へ clamp され、既定値を外さない
- [ ] Given `settings:set` に `{ graph: { gravity: 5 } }` だけを送る, When 保存される,
      Then `linkDistance` は保存済みの値を保つ（既定値 0.6 へ戻らない）
- [ ] Given "Reset to defaults" を押す, When 値が反映される, Then 両パラメータが 0.6 /
      2.0 に戻り、グラフが再計算され、既定値が保存される
- [ ] Given 設定を変更していない, When グラフを開く, Then 変更前と同一の配置になる
      （既存のレイアウト回帰テストが緑のまま）

## User stories

1. As ノートのつながりを俯瞰したい人, I want リンク距離を調整したい, so that ノートが
   密集しすぎずに読みやすい間隔で並ぶ
2. As グラフの構造を集中させたい人, I want 中心引力を調整したい, so that グラフ全体が
   画面の中央にまとまる
3. As 設定を読み返したい人, I want 調整結果を保存したい, so that 次の起動でも
   同じグラフフォームが再現される
4. As 実験した人, I want 既定値に戻したい, so that ワンクリックで元の表示に戻せる

## Constraints

### In scope

- 力学パラメータ 2 つ（`linkDistance` / `gravity`）の設定化・永続化・即時反映
- 設定モーダルへの "Graph" セクション追加（スライダー + リセット）
- 共有モジュールの新設と既存レイアウト関数へのパラメータ注入

### Out of scope

- 反発係数を `linkDistance` と独立に公開すること（K 係数の分割は行わない）
- ノード半径・ラベル表示/非表示・色分け（次数/フォルダ別）
- フィルタ・検索・孤立ノードの非表示
- アニメーション速度（`TEMPERATURE_FACTOR`）・収束速度（`ALPHA_DECAY`）・摩擦
  （`VELOCITY_DECAY`）の設定
- グラフ内ツールバー / ポップオーバー（設定はモーダルのみ）
- vault ごとの設定、グラフ画像エクスポート、ミニマップ、ローカルグラフ
- 既存 graph-view 計画が Non-goals としたその他項目

## Impact

| Target                                                                                                                  | Impact                                                             | Severity |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | -------- |
| `src/shared/graph-settings.ts`（新規）                                                                                  | 既定値・範囲・刻み・型・サニタイザの単一情報源                     | High     |
| `src/main/db/settings-model.ts`                                                                                         | `AppSettings` に `graph` セクション追加、`mergeGraphSettings` 追加 | High     |
| `src/main/db/repositories.ts`                                                                                           | `storeSettings` の `graph` セクション深いマージ                    | Medium   |
| `src/preload/index.d.ts`                                                                                                | レンダラ用 `AppSettings` に `graph` 追加（共有型を参照）           | Medium   |
| `src/renderer/src/lib/graph-layout.ts`                                                                                  | `LayoutState` にパラメータ追加、`stepLayout` が state から読む     | High     |
| `src/renderer/src/components/graph/GraphView/GraphView.tsx`                                                             | `settings` prop 受信、値変更で即時再レイアウト                     | High     |
| `src/renderer/src/components/settings/GraphSettings/`（新規）                                                           | スライダー UI のサブコンポーネント                                 | Medium   |
| `src/renderer/src/components/settings/SettingsModal/SettingsModal.tsx`                                                  | "Graph" セクション追加                                             | Medium   |
| `src/renderer/src/App.tsx`                                                                                              | 設定の load / 保存（デバウンス）/ GraphView への受け渡し           | Medium   |
| `src/main/db/settings-model.test.ts` / `src/renderer/src/lib/graph-layout.test.ts` / `src/main/db/repositories.test.ts` | 新規セクションとパラメータのテスト追加                             | Medium   |

## Dependencies

- 既存の `settings:get` / `settings:set` IPC、`repo.storeSettings`、SQLite `settings` 行
  （スキーマ変更・マイグレーションは不要）
- 既存の `#shared` エイリアス（electron.vite / vitest / storybook / tsconfig 双方に
  登録済み。`src/shared/alias-wiring.test.ts` が drift を検出する）

## Research findings

### Codebase analysis

- 力学定数は `src/renderer/src/lib/graph-layout.ts` にモジュール定数として存在。
  `K_FACTOR` は `k = sqrt(area / n) * K_FACTOR` の理想エッジ長と反発強度の両方に効く
  ため、分割せず 1 つの「リンク距離」スライダーとして公開する（分割すると
  コード変更と調整難度が同時に増える）。
- `GRAVITY` は平衡半径 `k * sqrt(m / GRAVITY)` を与えるため、値を大きくすると中央へ
  寄る。0 も「中心引力なし」の正規な選択肢として範囲に含める。
- レイアウト計算は純関数で、`LayoutState` が既に `width` / `height` / `seed` を
  持つため、パラメータも state に同居させるのが既存設計に沿う。`stepLayout(state)` の
  シグネチャを変えないため、既存テスト（`graph-layout.test.ts`）への影響は小さい。
- `GraphView` のデータ変更 effect には「同一ノード集合なら位置を保持して辺だけ張り
  替える」分岐がある。パラメータ変更も同じ effect（primitive 依存）で処理すれば、
  位置保持 + `reheatLayout` によるアニメーション再計算をそのまま再利用できる。
- `repo.storeSettings` は `mergeSettings({ ...current, ...partial })` という**浅**マージで、
  `{ editor: { livePreview } }` のようにセクション単位で置換される。現状 `editor` は
  フィールド 1 つのため問題になっていないが、`graph` を 2 フィールドにすると部分更新で
  他方が既定値へ戻る。`graph` のみ深いマージにする。
- 既存設定 UI のセクションは `SettingsModal` 内の素の markup で、特有的な共通 UI
  コンポーネントは無い（`FontInput` / `KeymapSettings` は用途特化）。スライダー 2 本 +
  リセットのため、`components/settings/GraphSettings/` に専用サブコンポーネントを
  切り出す（`KeymapSettings` と同じ規約）。
- アプリ UI は英語（"Live preview" / "Transparent background" 等）。新セクションも
  英語に揃える。

### Best practices

- 設定値・範囲・既定値は 1 か所に集約し、main（サニタイズ）・renderer（レイアウト既定・
  スライダー min/max/step）が同じ定義を参照する（`#shared` は既に 4 つの設定に
  登録済みで、`src/shared/alias-wiring.test.ts` が drift を検出する）。
- 保存はデバウンス付き自動保存（他設定と同じモデル）。スライダーの連続操作で
  SQLite へ毎回書かずに済む。
- 入力値は保存前に必ず clamp / 丸めし、壊れた DB レコードでもアプリが落ちない。

### Alternatives considered and trade-offs

| Option                                                 | Pros                           | Cons                                                                          | Adopted                      |
| ------------------------------------------------------ | ------------------------------ | ----------------------------------------------------------------------------- | ---------------------------- |
| 反発係数を `linkDistance` と分離して別スライダーにする | 調整幅が広い                   | `k` を 2 用途に使っている現行式からの分割が必要で既定値再現の保証が難しくなる | No                           |
| アニメーション速度・収束速度も設定化する               | 見た目の調整範囲が広い         | 収束性の回帰テストが増え、コスト対効果が低い                                  | No（将来候補）               |
| グラフ内ツールバーにスライダーを置く                   | グラフ表示中にすぐ調整できる   | UI が 2 箇所に分散し、状態同期と Storybook 対象が増える                       | No（今回はモーダル一本）     |
| 設定値を 0–100 に正規化して保存する                    | スライダーの刻みが均一         | 内部値への変換層が 1 段増える                                                 | No（内部値を直接保存）       |
| `storeSettings` を全セクションの深いマージに一般化する | 将来セクションを増やしても安全 | 既存セクションの保存挙動が変わる（回帰リスク）                                | No（`graph` のみ深いマージ） |

## Security considerations

None. 設定値はアプリ内 prefs（SQLite settings 行）であり、外部入力・通信・権限に
関係しない。値の検証（clamp / 型チェック）は UI クラッシュを防ぐ目的のみ。

## Open questions

なし（設計上の分岐はユーザー確認で全て解消済み）。

## References

- `docs/plans/archive/2026-10-15-graph-view.md`（graph-view 計画。Non-goals に
  「反発係数などのレイアウト設定 UI」を明記）
- `docs/reports/self-review-2026-10-15-graph-view.md` /
  `docs/reports/verify-2026-10-15-graph-view.md` /
  `docs/reports/test-2026-10-15-graph-view.md`（前回実装の検証・テスト報告）
- `docs/tech-debt/2026-10-15-graph-view-tree-staleness.md`（グラフ再取得が遅延する
  既知 tech debt。本仕様と独立）
- `src/renderer/src/lib/graph-layout.ts`（力学定数と実装の根拠）
- `src/main/db/settings-model.ts` / `src/main/db/repositories.ts`（設定モデルと保存経路）
