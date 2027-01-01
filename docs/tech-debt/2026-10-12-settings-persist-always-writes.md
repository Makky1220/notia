# 設定の永続化 write-back が常に走る（`syncedSettingsRef` が `true` にならない）

- Date: 2026-10-12
- Source: docs/reports/self-review-2026-10-12-acrylic-transparent-background.md
- Related plan: docs/plans/active/2026-10-12-acrylic-transparent-background.md

## What

`src/renderer/src/App.tsx` の `syncedSettingsRef` は「pull で適用された設定の
エコーバック（同一内容の再 push）を防ぐフラグ」として定義されているが、
同期レイヤー削除に伴い `true` になる経路がなく、常に `false` のまま
（コード内コメントにも「現在は true にならない」と明記されている）。

その結果、`settingsReadyRef.current && !syncedSettingsRef.current` を条件とする
永続化 effect（`themeId` / `fontSettings` / `keymap` / `appearance`）は、起動時の
bootstrap 直後に同一値の `settings:set` を 1 回ずつ送信する。

## 更新（2026-12-10 / 解消）

`settingsReadyRef` を廃止し、「読み込み完了」を表す `settingsLoaded` state と
「永続化許可」を表す `persistEnabledRef` に分離した。bootstrap の値を反映した
コミットの後にだけ persist effect が書き込むため、起動直後の同一値 `settings:set`
は送信されない。`syncedSettingsRef` は他ウィンドウ（設定ウィンドウ）からの
`settings:changed` エコーバック抑止として引き続き使う。

## 更新（2027-01-01 / 解消）

フォント入力の巻き戻り・レイアウトシフト修正に伴い、メインウィンドウ `App.tsx`
の設定書き戻し effect と `syncedSettingsRef` / `persistEnabledRef` /
`settingsLoaded` を削除した。設定の永続化は設定ウィンドウに一本化し、
`settings:set` の `settings:changed` 配信は送信元ウィンドウを除く。
詳細は `fix/text-box` ブランチの変更を参照。

## Impact

- 起動ごとに同期対象フィールド数ぶん（現在 4 件）の冗長な `settings:set` IPC。
- 値は同一なので DB 内容は変わらないが、`settings:set` ハンドラは
  `appearance` を含む更新で `applyWindowBackdrop` を呼ぶため、起動時に
  ネイティブ材質の再適用が 1 回余分に走る。
- 実害は小さい（冪等）だが、意図が読めないデッドフラグとして残っている。

## Why deferred

本機能（透過背景）のスコープ外であり、`syncedSettingsRef` を削除・再設計すると
設定同期フロー全体に影響が及ぶため。self-review では LOW と分類。

## Trigger to pay down

設定の永続化レイヤーを次に改修するとき（`syncedSettingsRef` の削除、
または「bootstrap 中は persist しない」を明示的なフラグで表現し直す）。

## Suggested fix

- `settingsReadyRef` を「load 完了」と「persist 許可」の 2 段階に分け、
  bootstrap 適用中の state 更新では persist effect を skip する。
- もしくは `syncedSettingsRef` を廃止し、bootstrap 内で最後に
  `setSettingsReady(true)` する 1 回の state 更新に集約する。
