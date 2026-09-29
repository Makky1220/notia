# Storybook: Electron preload ブリッジのスタブが無い

- 記録日: 2026-09-29
- 発見元: `/work`（`feat/untitled-note-title-focus` の Tab バー表示テスト作成時）
- 対象: `apps/desktop/.storybook/preview.tsx`
- 影響範囲: **PR 固有ではない。`main` 時点で `Header.stories.tsx` の 3 story が red。**
- 本 PR の対応: **しない**（無題ノート機能のスコープ外。harness / story 基盤の担当）

## 症状

Storybook には Electron の preload が入らないため、`window.getUser` や
`window.api` が存在しない。一方 `AccountMenu` はマウント時に必ず
`window.getUser()` を呼ぶため、`Header` を描画する story は
**render 中に `TypeError` を出して落ちる**。

```sh
pnpm --filter @note-app/desktop exec vitest run --project storybook \
  src/renderer/src/components/layout/Header/Header.stories.tsx
```

```
TypeError: window.getUser is not a function
 ❯ src/renderer/src/components/layout/AccountMenu/AccountMenu.tsx:48:8
 ❯ ... commitHookEffectListMount ...
```

失敗するのは `With Tabs` / `Empty Tabs` / `Sidebar Closed` の 3 件。
（`git stash` して作業ツリーをクリーンに戻し、同じ 3 件が失敗することを
確認済み。＝本件由来の回帰ではない。）

## 影響

1. **`Header` を含む story が一切動かない。** タブバーのラベル表示、
   タブの開閉、`AccountMenu` の描画が全てテスト不能。
2. Storybook の `play` テストが無限に「壊れっぱなし」になるため、
   story を足すたびに「既存が red なので新規 story の成否が判定できない」
   という状態になる。実例: 無題ノート機能では `Header` に
   "Untitled" 表示の story を追加하려としたが、既存 3 件が red なので
   **新規 story が最初から red になる**ため追加を見送った
   （`TreeItem` / `NoteSidebar` / `MarkdownEditor` の story は green なので
   それらには追加できた）。

## 想定される正しい直し方（未実施）

`preview.tsx` に、preload ブリッジの no-op スタブを 1 度だけ入れる。
Storybook 起動時に本物の preload Bridge がある環境を壊さないよう、
`window.getUser` が無いときだけ代入するガードを入れる。

```tsx
// Electron preload が無い Storybook 環境用。AccountMenu などが
// マウント時に window.getUser() を呼ぶため。
if (typeof window !== 'undefined' && !('getUser' in window)) {
  const unsubscribe = () => () => {};
  const resolved =
    <T,>(value: T) =>
    () =>
      Promise.resolve(value);
  window.getUser = resolved(null);
  window.signOut = resolved(undefined);
  window.requestAuth = resolved(undefined);
  window.authenticate = resolved(undefined);
  window.onAuthenticated = unsubscribe;
  window.onUserUpdated = unsubscribe;
  window.onAuthError = unsubscribe;
  window.api = new Proxy({} as Window['api'], {
    get: (_target, prop) =>
      typeof prop === 'string' && prop.startsWith('on')
        ? unsubscribe
        : resolved(undefined),
  });
}
```

方針としては「個別に mock を書く」のではなく「Bridge 全体を no-op に
する」ほうが、story を増やしても破綻しない。ただし
`Proxy` で全メソッドを `Promise.resolve(undefined)` に倒すと
`window.api.readSettings()` などの戻り値型を壊すので、**実際に
story が必要とする戻り値だけ明示的に定義する**ほうが安全な場合がある。

## 補足

同じ根本原因で、desktop の unit プロジェクトは
`environment: 'node'` のため DOM 依存のテストを持てない。
そちらは別の tech-debt（renderer DOM テスト基盤の不在）として扱う。
