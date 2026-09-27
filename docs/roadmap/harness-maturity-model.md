# ハーネス成熟度モデル

このリポジトリの自動化ハーネスがどの段階にあるかを示す基準。レベルは「人が実行する手順」を「機械が強制するチェック」へ移す順序で定義する。現時点の判定は [docs/quality/quality-gates.md](../quality/quality-gates.md) と [docs/quality/definition-of-done.md](../quality/definition-of-done.md) を根拠とする。

## レベル定義

| レベル          | 定義                                                 | 判定方法                                                     |
| --------------- | ---------------------------------------------------- | ------------------------------------------------------------ |
| L0 手作業       | 判断も実行も人が担当する                             | 手順書があるだけ                                             |
| L1 スクリプト化 | 手順はスクリプト化されているが、人が実行する         | `scripts/` に同じ操作を行うスクリプトがある                  |
| L2 フック強制   | 逸脱を許さないチェックが、日常の操作に結び付いている | Claude Code のフックが誤りをその場で止める                   |
| L3 CI 強制      | 同じチェックが PR 上で無条件に実行される             | `.github/workflows/` の job が緑かどうかで PR の可否が決まる |
| L4 自律実行     | 複数の座席が自動で実装まで進める                     | `ralph org spawn/send/wait` が実際に使われている             |

## 現時点の判定: L3

`verify.yml` の `verify` job は 4 段を実行する。2026-09-27 時点では、2 段が壊れていて PR の CI が構造的に red になっていた（末尾の「既知のドリフト」参照）。

1. `scripts/secret-scan.sh` — 差分の secret 検出（green）
2. `scripts/check-template.sh` — スキャフォールド構造（壊れていた。修正済み）
3. `scripts/run-verify.sh` — language pack の verifier（green。`docs/evidence/` にログを残す）
4. `scripts/check-skill-sync.sh` — skill のミラー同期（green。12 skill が lock-step）

### 到達済みのもの

- フックによる強制: `SessionStart` / `UserPromptSubmit` / `PreToolUse` / `PostToolUse` / `PostToolUseFailure` / `PreCompact` / `SessionEnd` がすべて `ralph-dispatch.sh` を呼ぶ。加えて mojibake 検査、pre bash guard、prompt gate、session 要約生成が個別の hook として存在する。
- 検証の再現性: `scripts/run-verify.sh` は終了コードを `.harness/state/` に書き、`docs/evidence/verify-*.log` に証跡を残す。ログは最新 20 件に整理される。
- 記録の置き場所: plan は `docs/plans/active/`、完了した plan は `docs/plans/archive/`、報告は `docs/reports/`、計測は `docs/insights/events/`（jsonl）。`ralph insights` で集計できる。
- 書き込みの隔離: plan と work のフローは task worktree の中でだけ書き換える（`AGENTS.md` の規約）。

### 未到達のもの

- `ralph org` の座席（lead と role seat）は、このリポジトリではまだ使われていない。人が 1 セッションで実行する流れが主で、複数の判断を並行させる段階ではない。

## 既知のドリフト（2026-09-27 時点）

1. `check-template.sh` が 7 件を誤検出した。hook のコマンドは `<script> <event>` の 2 フィールド形式だが、検査は取り出した値全体を `[ -f ]` に渡していた。そのため、実在する `.claude/hooks/ralph-dispatch.sh` が 7 件すべて「未配置」と判定されていた。
2. `check-template.sh` が要求する 2 ファイルが `ralph init` では作られない。`docs/research/approach-comparison.md` と `docs/roadmap/harness-maturity-model.md` は required_files に含まれるが、`ralph init` した新規ディレクトリで確認しても生成されない。プロジェクトが自前で書く前提のファイルだが、その旨が明文化されていなかった。
3. CI に install step がなかった。`actions/checkout` だけなので `node_modules/` が存在せず、`run-verify.sh` が呼ぶ lint と typecheck は必ず失敗していた。
4. テンプレート由来の 60 path(s) が未解決の drift（`ralph status` の出力）。`ralph upgrade` との差分は把握されているが、意図的に保持しているものと意図しない差分が混在している。

1 から 3 はブランチ `fix/harness-check-template-false-positives` で修正した。4 は未着手。

## 次のレベルの条件

- L3 を維持する条件: `verify` job が PR 上で緑であること。1 段でも欠落したチェックがあると、CI は PR の内容の正しさではなくパイプラインの欠陥を報告するだけになる。 실제로そうなり、PR #15 は `verify` が FAILURE のまま merge された。
- L4 に進む条件: (a) 上記の drift を解消し、scaffold を `ralph upgrade` で再現可能にすること、(b) 同じ worktree を複数の座席が競合なく書き換えられること。競合解決が人の手作業に戻るため、満たすまで L4 へは進まない。
