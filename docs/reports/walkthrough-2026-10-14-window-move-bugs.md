# Walkthrough: ノートタブがあるときもタブバーの空きでウィンドウを移動する

- Date: 2026-10-14
- Plan: `docs/plans/archive/2026-10-14-window-move-bugs.md`
- Author: OpenCode

> このPRは 687 changed lines（うち大半は plan / reports / evidence の markdown）です。実コードの変更は `Header.tsx` と `Header.stories.tsx` の 2 ファイル（+120 / -26）に限定されます。

## What changed

`Header` コンポーネントのヘッダー内ドラッグ領域を修正した。タブが 1 つ以上開いていると、タブ列ラッパーが `flex-1` かつ `no-drag` になっていたため、ヘッダーの残り幅全体がウィンドウ移動の対象外になり、タブの右側の空きをドラッグしてもウィンドウが動かなかった（`titleBarStyle: 'hidden'` のフレームレスウィンドウ）。

修正内容は次の 3 点。

1. タブ列を内容幅の `no-drag` 要素に縮める（`flex-1` を外す）。
2. その親に `min-w-0 flex-1` の明示的な `drag` ラッパーを置き、右側の空きを移動領域として残す。
3. タブが 0 件のときはタブ列自体を描画しない（空の `no-drag` を作らない）。

Story の `play` に、`-webkit-app-region` の値と DOM の祖先関係を検証する回帰アサーションを追加した。

## Key files to read first

1. `src/renderer/src/components/layout/Header/Header.tsx` — 実際の修正。`header` → メニュー `no-drag` → `drag` ラッパー → 内容幅 `no-drag` タブ列、という入れ子が要点。
2. `src/renderer/src/components/layout/Header/Header.stories.tsx` — `appRegion` / `closestNoDrag` ヘルパーと 3 つの `play`。drag / no-drag 境界の回帰テスト。

## Main control flow

```
<header drag>
├── <div no-drag>                     メニューボタン（サイドバー閉時は ml-18）
└── <div drag  min-w-0 flex-1>        空き（この領域をドラッグするとウィンドウが動く）
     └── <div no-drag max-w-full ...> タブ列（内容幅。タブ 0 件なら描画しない）
          └── タブチップ × N          （クリックで選択 / Close tab で閉じる）
```

## Risky code paths

- **`no-drag` の適用範囲**: Electron/Chromium は `no-drag` 要素の border box 全体を移動対象から外す。タブ列を `flex-1` のまま残すと再発する。ここが唯一の実質的なリスクで、story の幅比較アサーション（`tabColumn.width < dragWrapper.width`）で固定している。
- **`overflow-x: auto` を drag 領域に置かない**: 既知の Chromium 制約。スクロール容器（タブ列）は `no-drag`、drag はその親という分担を崩さないこと。
- **タブ 0 件時の条件描画**: 空の `no-drag` を残すと Chromium の「空 box は除外されない」挙動に依存してしまうため、`tabs.length > 0 &&` で明示的に省く。

## What a human reviewer should pay special attention to

- 実ウィンドウのドラッグは Storybook では再現できない。`pnpm run dev` で起動し、**DevTools を閉じた状態**で、タブあり / タブなし / サイドバー閉（macOS）を手動確認してほしい（DevTools を開いたままだと `-webkit-app-region` が不安定になる Electron の既知制限）。
- タブがヘッダー幅を超えるときの横スクロール挙動（story では未カバー。`docs/reports/verify-2026-10-14-window-move-bugs.md` の Coverage gaps 参照）。
- メニューボタンと macOS 信号機ボタンの視覚的な重なり（`ml-18` は未変更だが、視覚確認は未実施）。

## Known limitations

- Storybook の `play` は DOM レベルの `-webkit-app-region` とレイアウト幅しか検証できない。実際のウィンドウ移動は手動確認が必要。
- タブが横いっぱいで空きが無いときの移動グリップは Non-goal（サイドバー上端とヘッダー右の `pr-2` が移動領域として残る）。
- タブ横スクロール後のクリック/クローズは自動テスト未カバー。
