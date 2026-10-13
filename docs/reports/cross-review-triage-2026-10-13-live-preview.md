# Cross-review triage report: feat/live-preview

- Date: 2026-10-13
- Plan: `docs/plans/active/2026-10-13-live-preview.md`
- Base branch: main (`13dda1ac1f1076899c549c1d5f3a5b1d1c4bcc63`)
- Driver: opencode
- Reviewer: opencode (`opencode/nemotron-3-ultra-free` via separate `opencode run` subprocess)
- Triager: Big Pickle (opencode, main context)
- Self-review cross-ref: yes (`docs/reports/self-review-2026-10-13-live-preview.md`)
- Cycle: 1/2
- Total reviewer findings: 13（HIGH 3 / MEDIUM 5 / LOW 5）
- After triage: **ACTION_REQUIRED=0, WORTH_CONSIDERING=1, DISMISSED=12**
- Note: レビューは provider 側の `504 Upstream idle timeout` で途中終了したが、全 severity の所見を出力済みのため triage 対象とした。

## Triage context

- Active plan: `docs/plans/active/2026-10-13-live-preview.md`（Obsidian 風インライン描画、既定 OFF、`Compartment` で再マウントなし）
- Self-review report: `docs/reports/self-review-2026-10-13-live-preview.md`
  （CRITICAL/HIGH/MEDIUM なし。`eq` 型・グループ浅置換・flaky test を LOW/INFO で記録済み）
- Verify report: `docs/reports/verify-2026-10-13-live-preview.md`（AC はほぼ verified、`format:check` は既存 drift）
- Test report: `docs/reports/test-2026-10-13-live-preview.md`（unit 271 / storybook 106 pass）
- 実装の要点（triage の前提）:
  - `LivePreviewPlugin.update` は `update.docChanged || update.selectionSet || update.viewportChanged`
    のたびに `buildLivePreviewDecorations` を再構築する。**doc 変更のたびにウィジェットも作り直す**。
  - `@codemirror/state` の `Text.lineAt(pos)` は `pos < 0 || pos > length` のときのみ throw。
    つまり `lineAt(0)` と `lineAt(doc.length)` は**正当**。
  - エディタ生成 effect は `if (!view && container) { ... }` でガードされ、`view` 確定後は再実行しても no-op。
  - インラインコードの CSS 変数 `--app-syntax-inline-code-bg/fg` は全テーマ variant で定義済み。

## ACTION_REQUIRED

| #   | Reviewer finding | Triage rationale | Affected file(s) |
| --- | ---------------- | ---------------- | ---------------- |
|     | （該当なし）     |                  |                  |

## WORTH_CONSIDERING

| #   | Reviewer finding                                                                              | Triage rationale                                                                                                                                                                                                                                                                                                                                                                                                     | Affected file(s)                       |
| --- | --------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| M1  | `TaskCheckboxWidget.eq(other: TaskCheckboxWidget)` がパラメータ型を狭め Liskov 違反（MEDIUM） | 実害はない（同一レンジに同居し得るのは同じ型同士のみ。mark は `startSide=5e8`、replace は `5e8-1` で型が異なれば比較されない。仮に呼ばれても `other.checked` が `undefined` で `false` を返す）。ただし位置引数を持つウィジェットの `eq` 型としては正確でないため、`eq(other: WidgetType)` + `instanceof` ガードにする hygiene 修正は妥当。self-review でも LOW として記録済み。動作影響ゼロのため次回まとめ修正で可 | `src/renderer/src/lib/live-preview.ts` |

## DISMISSED

| #   | Reviewer finding                                                                                | Dismissal reason                                                                                                                                                                                                                                                                                                                                                      | Category           |
| --- | ----------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ |
| H1  | `TaskCheckboxWidget` が古い `from`/`to` で `dispatch` し文書を破壊/クラッシュ（HIGH #1）        | **false positive**。`LivePreviewPlugin.update` は `update.docChanged` のたびに装飾を再構築し、`eq` は `from`/`to`/`checked` を比較するため、位置がずれれば新 DOM + 新クロージャになる。`view.dispatch` は同期で、build〜click 間に doc が変わる隙間はない（変更は必ず view update を経由して再構築される）。ウィジェットが doc 変更をまたいで位置を持ち越すことはない | false-positive     |
| H2  | `isRangeActive` が doc 先頭（`from=0,to=0`）で `RangeError`（HIGH #2）                          | **false positive**。`lineAt` の検証は `pos<0                                                                                                                                                                                                                                                                                                                          |                    | pos>length`。`Math.max(from, to-1)`は`to<=from`のとき`from` 以上なので負にならない。`lineAt(0)` は先頭行として正当 | false-positive |
| H3  | `collectActiveLines` が `to === doc.length` で `RangeError`（HIGH #3）                          | **false positive**。`lineAt(doc.length)` は `pos>length` ではないため正当（ソース `if (pos < 0 \|\| pos > this.length)`）。末尾選択でクラッシュしない                                                                                                                                                                                                                 | false-positive     |
| M2  | 初期化 effect の依存に `props.livePreview` があり、トグルで EditorView が再生成される（MEDIUM） | **false positive**。effect 本体は `if (!view && container)` でガードされ、`view` 確定後は再実行しても何もしない。再マウントは起きない。依存追加は oxlint `exhaustive-deps` 対応のために必須だった（`props.livePreview` を create 時の初期値として参照しているため）                                                                                                   | false-positive     |
| M3  | `toDOM` の `addEventListener` がリークする（MEDIUM）                                            | **false positive**。CodeMirror はウィジェット DOM を外した時点でノードは到達不能になり、ノード + リスナ + クロージャの循環は GC される。公式 CodeMirror のチェックボックス例も同じく `toDOM` 内でリスナを張る。イベント委譲は任意の設計選択でバグではない                                                                                                             | false-positive     |
| M4  | `extendTrailingSpace` が意図的な空白（hard line break）を隠す（MEDIUM）                         | **context-aware-safe**。この関数が消費するのはマーカー**直後**の区切り空白のみで、行末の hard break（本文末尾の 2 スペース）とは位置が異なる。ATX 見出しの `#` 直後の空白は区切りであり隠すのが正しい（Obsidian 同様）                                                                                                                                                | context-aware-safe |
| M5  | `BulletWidget.eq()` が常に true で、別行の DOM が使い回されて表示が乱れる（MEDIUM）             | **false positive**。`•` は状態を持たない同一ウィジェットで、DOM 再利用は正しい。行ごとの差は装飾レンジ（別々の `ListMark`）が担うため、eq が位置を見る必要はない                                                                                                                                                                                                      | false-positive     |
| L1  | 設定グループの浅いマージで将来フィールドが消える（LOW）                                         | **already-addressed**。self-review で特定し `docs/tech-debt/2026-10-13-settings-group-shallow-replace.md` に記録済み                                                                                                                                                                                                                                                  | already-addressed  |
| L2  | `--app-syntax-inline-code-bg/fg` が全テーマにあるか未検証（LOW）                                | **false positive**。全テーマ variant（default-dark/light, light, one-dark, nord, kanagawa×3, solarized-dark）で定義を確認。未定義でも CSS フォールバックの見た目問題に留まる                                                                                                                                                                                          | false-positive     |
| L3  | チェックボックスのクリック挙動テストがない（LOW）                                               | **already-addressed**。Storybook ブラウザテスト `LivePreviewTaskCheckbox` がクリック→`[x]` 置換→`onChange` を検証（storybook 106 pass の一部）                                                                                                                                                                                                                        | already-addressed  |
| L4  | `seen` set のキー `from:to:name` 衝突（LOW）                                                    | **context-aware-safe**。衝突にはゼロ幅で同 from/to/name の別ノードが必要で、現状の markdown 構文では発生しない。`tree.iterate` のノードも反復ごとに生成され安定キーにできない                                                                                                                                                                                         | context-aware-safe |
| L5  | `buildLivePreviewDecorations` が可視範囲内の全ノードを走査（LOW）                               | **context-aware-safe**。`visibleRanges` 単位で計算しており、フルスクリーンでも現実的なノート（数千行）では問題にならない。巨大ファイルでの計測は verify の Coverage gaps に記載済み                                                                                                                                                                                   | context-aware-safe |

## Verdict

- ACTION_REQUIRED: 0
- WORTH_CONSIDERING: 1（`eq` 型の hygiene。動作影響なし。次回の同ファイル改修で対応可）
- DISMISSED: 12（うち false-positive 7、context-aware-safe 3、already-addressed 2）
- 結論: 実装の変更は不要。reviewer の HIGH/MEDIUM は CodeMirror の `lineAt` 境界仕様・`docChanged` 再構築・effect ガードという実装コンテキストによりいずれも成立しない。`/pr` へ進む。
