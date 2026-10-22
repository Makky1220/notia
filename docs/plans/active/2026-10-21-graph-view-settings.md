# グラフビューのレイアウト設定（リンク距離・中心引力）

- Status: In progress
- Owner: opencode
- Date: 2026-10-21
- Related request: ユーザー依頼「graph view に関する設定を追加したい」
- Related issue: N/A
- Related spec: docs/specs/2026-10-21-graph-view-settings.md
- Type: feat
- Branch: feat/graph-view-settings
- Worktree: /Users/masaki/Developments/gwq/github.com/Makky1220/note-app-desktop@feat-graph-view-settings

## Objective

グラフビューの力学パラメータ（リンク距離・中心引力）をアプリ設定として永続化し、設定
モーダルからスライダーで調整できるようにする。変更は開いているグラフへ即座に
アニメーション付きで反映され、次回起動後も維持される。既定値は現状の挙動と同一の
まま（linkDistance 0.6 / gravity 2.0）なので、既存利用者の表示は変わらない。

## Scope

- 共有モジュール `src/shared/graph-settings.ts` の新設（型・既定値・範囲・刻み・
  サニタイザの単一情報源）
- `AppSettings` に `graph` セクション（`linkDistance` / `gravity`）を追加
- `repo.storeSettings` の `graph` セクションだけ深いマージ（部分更新で他フィールドが
  既定値へ戻らないようにする）
- レイアウト計算の `LayoutState` に `linkDistance` / `gravity` を持たせ、
  `stepLayout(state)` が state から読む（公開関数のシグネチャは不変）
- `GraphView` が設定を受け取り、値変化で位置保持のまま `reheatLayout` 再計算
- 設定モーダルに "Graph" セクション（スライダー 2 本 + 数値表示 + Reset to defaults）
- 設定の読み込み（bootstrap）と保存（300ms デバウンス付き自動保存）
- ドキュメント更新（README / docs/architecture/data-model.md）

## Non-goals

- 反発係数を `linkDistance` と独立に公開すること（K 係数の分割は行わない）
- ノード半径・ラベル表示/非表示・色分け（次数/フォルダ別）
- フィルタ・検索・孤立ノードの非表示
- アニメーション速度（`TEMPERATURE_FACTOR`）・収束速度（`ALPHA_DECAY`）・
  摩擦（`VELOCITY_DECAY`）の設定
- グラフ内ツールバー / ポップオーバー（設定はモーダルのみ）
- vault ごとの設定、グラフ画像エクスポート、ミニマップ、ローカルグラフ
- グラフ再取得が遅延する既知 tech debt
  （docs/tech-debt/2026-10-15-graph-view-tree-staleness.md）

## Assumptions

- 力学定数は `src/renderer/src/lib/graph-layout.ts` のモジュール定数
  （`K_FACTOR = 0.6` / `GRAVITY = 2`）であり、共有モジュールの既定値へ移動しても
  同じ数値を使うため既定の挙動は変わらない。
- `LayoutState` は既に `width` / `height` / `seed` を持つため、力学パラメータも
  state に同居させるのが既存設計に沿う。`stepLayout(state)` のシグネチャを変えない。
- `repo.storeSettings` は浅マージ（`{ ...current, ...partial }`）であり、
  `graph` だけ深いマージにすることで他セクションの挙動は変えない。
- 設定はアプリ全体で 1 つ（SQLite `settings` 行の `user_id = 'local'`）。スキーマ変更・
  マイグレーションは不要。
- `#shared` エイリアスは electron-vite / vitest / storybook / tsconfig 双方に
  登録済み（`src/shared/alias-wiring.test.ts` が drift を検出する）。
- アプリ UI は英語表記（既存の "Live preview" / "Transparent background" に揃える）。
- 現在の作業ブランチ `feat/graph-view-settings` は main の tip から作成された
  クリーンベースであり、実装・レビュー・PR まで同一 worktree で行う。

## Affected areas

| Area         | Files                                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------------------- |
| 共有設定     | `src/shared/graph-settings.ts`（新規）、`src/shared/graph-settings.test.ts`（新規）                             |
| 設定モデル   | `src/main/db/settings-model.ts`、`src/main/db/settings-model.test.ts`                                           |
| 設定保存     | `src/main/db/repositories.ts`、`src/main/db/repositories.test.ts`                                               |
| 型契約       | `src/preload/index.d.ts`                                                                                        |
| レイアウト   | `src/renderer/src/lib/graph-layout.ts`、`src/renderer/src/lib/graph-layout.test.ts`                             |
| グラフ UI    | `src/renderer/src/components/graph/GraphView/GraphView.tsx`、`GraphView.stories.tsx`                            |
| 設定 UI      | `src/renderer/src/components/settings/GraphSettings/`（新規）、`SettingsModal.tsx`、`SettingsModal.stories.tsx` |
| アプリ配線   | `src/renderer/src/App.tsx`                                                                                      |
| ドキュメント | `README.md`、`docs/architecture/data-model.md`                                                                  |

## Design decisions

<!-- Critical forks resolved with the user. Each entry: decision, chosen option, rationale. -->

1. **公開する設定** — 決定: `linkDistance` と `gravity` の 2 パラメータのみ。
   反発係数の独立公開は行わない。`K_FACTOR` は理想エッジ長と反発強度の両方に効く
   ため、分割すると既定値の再現保証と回帰可能性が同時に悪化する。
2. **設定 UI の置き場** — 決定: 設定モーダルの "Graph" セクションのみ。
   グラフ内ツールバーは UI が 2 箇所に分散し、状態同期と Storybook 対象が増える
   ため今回は採らない。
3. **永続化の範囲** — 決定: アプリ全体で 1 つ（settings 行）。
   vault 別はスキーマを汚し、session のみは「保存したい」要件を満たさない。
4. **反映タイミング** — 決定: 即時反映（アニメーション付き・現在位置を保持）。
   位置を作り直す方式は変更の意図が分かりづらく、位置保持 + 再加熱は既存の
   ドラッグ後挙動と同一の再加熱機構で済む。
5. **既定値** — 決定: 現状の挙動（0.6 / 2.0）を既定値に保つ。
   既存利用者を壊さないことを最優先し、既定値は回帰テストで固定する。
6. **値の入力 UI** — 決定: スライダー（内部値を直接載せる）+ 数値表示。
   0-1 正規化は変換層を 1 段増やすだけで利得がない。
7. **保存方式** — 決定: 300ms デバウンス付き自動保存（他設定と同じモデル）。
   スライダーの連続操作で SQLite への書き込みが頻発しない。
8. **リセット操作** — 決定: "Reset to defaults" ボタンを置く。
   実験した設定を 1 クリックで元に戻せる。
9. **値域** — 決定: linkDistance 0.1–2.0 (step 0.05)、gravity 0–10 (step 0.1)。
   既定値を範囲内中央付近に置き、既定値から大きく外れないようにする。

Critical forks: None（spec フェーズで全て解消済み）

## Acceptance criteria

- [ ] Given 設定モーダルを開く, When "Graph" セクションを見る, Then "Link distance" と
      "Center gravity" のスライダー・現在値表示・"Reset to defaults" ボタンが表示され、
      既定値が 0.60 と 2.0 である
- [ ] Given "Link distance" スライダーを操作する, When 値を確定する, Then 開いている
      グラフのノードが位置を保ったままアニメーションで再平衡し、辺長が変化し、値が
      設定 DB に保存される
- [ ] Given "Center gravity" を大きくする, When グラフが再計算される, Then ノードが
      画面中央へより強く引き寄せられる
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
- [ ] 既存の設定セクション（Vault / Theme / Appearance / Editor / Font / Keybindings）の
      挙動が変わっていない

## Implementation outline

1. **共有設定モジュール**: `src/shared/graph-settings.ts` に型・既定値・範囲・刻み・
   `clampGraphSettings`（clamp + 刻み丸め + 非数値フォールバック）を実装し、unit
   テストを追加する。
2. **設定モデル / 保存**: `settings-model.ts` に `graph` セクションと
   `mergeGraphSettings` を追加し、`repositories.ts` の `storeSettings` で `graph` だけ
   深いマージする。`preload/index.d.ts` の `AppSettings` に `graph` を追加する
   （型は共有モジュールを参照）。
3. **レイアウト**: `LayoutState` に `linkDistance` / `gravity` を追加し、
   `createLayoutState` が options で受け取れるようにし、`stepLayout` が state から
   読むようにする。`K_FACTOR` / `GRAVITY` 定数は共有モジュールの既定値へ置き換える。
4. **グラフビュー**: `GraphView` に `settings` prop を追加し、値変化時にノード位置を
   保持したまま `reheatLayout` で再平衡する（データ変更 effect と同じ primitive 依存）。
5. **設定 UI**: `components/settings/GraphSettings/` にスライダー + リセットの
   サブコンポーネントと Storybook を作成し、`SettingsModal` に "Graph" セクションを
   追加する。
6. **配線**: `App.tsx` で設定の bootstrap 読み込み・デバウンス付き自動保存・GraphView
   への受け渡しを実装する。
7. **検証とドキュメント**: lint / typecheck / test を実行し、README と
   `docs/architecture/data-model.md` の設定一覧を更新する。

## Verify plan

- Static analysis checks:
  - `pnpm run lint`
  - `pnpm run typecheck`
  - `pnpm run format:check`
- Spec compliance criteria to confirm:
  - `docs/specs/2026-10-21-graph-view-settings.md` の Acceptance criteria を 1 項目ずつ
    確認する（clamp / 部分更新 / リセット / 再起動復元 / 既定値での同一挙動）
  - 既存設定セクションに回帰がないこと（`settings-model.test.ts` 緑）
- Documentation drift to check:
  - README の設定一覧・Graph view 節に新設定が反映されているか
  - `docs/architecture/data-model.md` の settings JSON 説明が実装と一致しているか
  - `docs/specs/2026-10-21-graph-view-settings.md` と実装の範囲が一致しているか
  - `.claude/rules/ralph/` の規約（TypeScript / testing / documentation）に反しないか
- Evidence to capture:
  - `docs/reports/self-review-2026-10-21-graph-view-settings.md`
  - `docs/reports/verify-2026-10-21-graph-view-settings.md`
  - `docs/reports/test-2026-10-21-graph-view-settings.md`

## Test plan

- Unit tests:
  - `src/shared/graph-settings.test.ts`: clamp（範囲外 / 非数値 / 欠落）、既定値、
    刻み丸め
  - `src/main/db/settings-model.test.ts`: `graph` セクションの既定値・往復・他セクション
    非干渉
  - `src/main/db/repositories.test.ts`: `storeSettings` の部分更新で `graph` の他
    フィールドが保持されること
  - `src/renderer/src/lib/graph-layout.test.ts`: `linkDistance` / `gravity` が結果に
    影響すること（大きい linkDistance → 長い辺、大きい gravity → 中心寄り）、既定値で
    従来と同一の配置になること
- Integration tests:
  - Storybook: `GraphSettings` のスライダー操作・数値表示・リセットボタン
  - Storybook: `SettingsModal` に "Graph" セクションがあること
  - Storybook: `GraphView` に異なる settings を渡すと再平衡する（位置保持）
- Regression tests:
  - 既存の `graph-layout.test.ts` 全体が緑（既定値 → 同一配置）
  - 既存の `settings-model.test.ts` / `repositories.test.ts` が緑
  - `pnpm run test`（unit project）が緑
- Edge cases:
  - 値 0（gravity = 0）、最小/最大境界、DB 内の壊れた JSON、settings 行が無い初期状態
  - グラフ表示中に設定を変えた直後の再平衡（alpha の再加熱が収束へ戻ること）
- Evidence to capture:
  - `pnpm run test` の出力（unit project）
  - `pnpm run lint` / `pnpm run typecheck` / `pnpm run format:check` の出力
  - Storybook interaction test の結果

## Risks and mitigations

| Risk                                                                   | Impact | Mitigation                                                                                     |
| ---------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------- |
| 既定値でレイアウト結果が変わる（回帰）                                 | 高     | 既定値を現状の定数と同一にし、既存のレイアウト回帰テストをそのまま残して緑を保つ               |
| `storeSettings` の浅マージで `graph` の他フィールドが既定値へ戻る      | 中     | `graph` のみ深いマージし、部分更新の unit テストを追加する                                     |
| パラメータ変更のたびにレイアウトが作り直され位置が飛ぶ                 | 中     | 同一ノード集合の分岐で位置を保持し `reheatLayout` のみ行う（primitive 依存で effect を再実行） |
| スライダー操作で DB 書き込みが頻発する                                 | 低     | 300ms デバウンス付き自動保存                                                                   |
| `GraphView` の effect が settings オブジェクトの同一性で無限再描画する | 中     | 依存は `linkDistance` / `gravity` の primitive にする                                          |
| 壊れた DB 値でアプリが落ちる                                           | 中     | 共有モジュールのサニタイザで clamp / フォールバック                                            |

## Rollout or rollback notes

- 設定は SQLite settings 行の JSON に追加されるだけなので、古いバージョンのアプリは
  未知キーを無視して従来どおり動作する（前方互換）。
- ロールバックは本ブランチの revert で可能。DB に残る `graph` キーは古いアプリでは
  読み飛ばされる。
- 段階的 rollout は不要（単一デスクトップアプリ）。

## Open questions

- なし

## Progress checklist

- [x] Plan reviewed
- [x] Branch created
- [x] Implementation started
- [x] Review artifact created (`docs/reports/self-review-2026-10-21-graph-view-settings.md`)
- [x] Verification artifact created (`docs/reports/verify-2026-10-21-graph-view-settings.md`)
- [x] Test artifact created (`docs/reports/test-2026-10-21-graph-view-settings.md`)
- [ ] PR created
