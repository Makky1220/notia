# CI: 依存関係のインストール手順が存在しない

- 記録日: 2026-09-27
- 発見元: `/cross-review`（drizzle-orm backend migration の PR 前確認）
- 対象: `.github/workflows/verify.yml`
- 影響範囲: **PR 固有ではない。`main` 時点から CI は構造的に失敗する。**
- 本 PR の対応: **しない**（harness audit の担当範囲。ORM migration の差分に混ぜない）
- 状況: **2026-09-27 に `fix/harness-check-template-false-positives` で解消済み。** install step の追加、hook パス検査の修正、required 2 文書の作成を同じブランチで行った。 maturity model は `docs/roadmap/harness-maturity-model.md`、決定記録は `docs/research/approach-comparison.md`

## 症状

`.github/workflows/verify.yml` は 3 つの job step を持つが、`pnpm install` 相当の step が
存在しない。

```yaml
name: verify
on:
  pull_request:
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v6
        with:
          fetch-depth: 0
      - name: Secret scan
        run: |
          base="$(git merge-base HEAD "origin/${GITHUB_BASE_REF}")"
          ./scripts/secret-scan.sh --range "$base..HEAD"
      - name: Check template structure
        run: ./scripts/check-template.sh
      - name: Run verification
        run: ./scripts/run-verify.sh
      - name: Check skill mirror sync
        run: ./scripts/check-skill-sync.sh
```

`actions/checkout` はソースだけを取得するため、チェックアウト直後の作業ツリーには
`node_modules/` が存在しない。`scripts/run-verify.sh` と `scripts/run-test.sh` は
どちらも依存関係をインストールせず（`pnpm` / `npx` / `node_modules` を参照する
インストール処理を一切持たない）、`pnpm run typecheck` / `pnpm run lint` /
`pnpm run format:check` を呼び出す。したがって **lint / typecheck は必ず失敗する**。

## 検証方法

```sh
# CI ワークフロー内に install step が 1 つでもあれば 1 件返る
grep -rn "install\|setup-node\|pnpm/action" .github/

# verify スクリプト群が自前でインストールしていないことの確認
grep -n "install\|frozen\|pnpm" scripts/run-verify.sh scripts/run-test.sh
```

両コマンドとも結果を返さない。`.github/` 配下に install / setup-node /
`pnpm/action` への参照は 0 件、verify/test スクリプト内の install 処理も 0 件。

## 影響

1. **`main` からの PR は必ず CI red になる。** drizzle-orm migration PR も
   これを継承する（`/pr` 時に human merge 前に另行対応が必要）。
2. **`check-template.sh` also fails on its own.** 9 failures exist on base `6a1669f`
   as well, and they split into **two different defects**:
   - **2 real missing files** (genuine template drift): `docs/research/approach-comparison.md`
     and `docs/roadmap/harness-maturity-model.md` do not exist in git (only `.gitkeep`).
   - **7 false failures caused by a bug in `check-template.sh` itself.**
     `.claude/hooks/ralph-dispatch.sh` **is** tracked in git (mode 100755, blob
     `c9179f7b`), **is** present on disk, and **is** executable. The check is wrong.

3. 結果として **CI は「PR の内容の正確性」ではなく「パイプライン自体の欠陥」を
   報告するだけの状態**になっており、PR レビューに使えない。

## 想定される正しい直し方（未実施）

`verify.yml` に install step を追加する。lockfile 固定を推奨:

```yaml
- uses: pnpm/action-setup@v4
- uses: actions/setup-node@v4
  with:
    node-version-file: .nvmrc
    cache: pnpm
- run: pnpm install --frozen-lockfile
```

`check-template.sh` の 9 件は上記 2 系統の欠陥であり、`/audit-harness` の担当。

## `check-template.sh` の 7 件はスクリプトのバグ

`scripts/check-template.sh` 61-68 行目:

```sh
if [ -f .claude/settings.json ]; then
  grep -o '"\./.claude/hooks/[^"]*"' .claude/settings.json 2>/dev/null | tr -d '"' | while IFS= read -r hook_path; do
    if [ ! -f "$hook_path" ]; then
      fail "Settings file .claude/settings.json references missing hook: $hook_path"
    fi
  done
fi
```

`.claude/settings.json` の hook コマンドは `<script> <event>` という 2 フィールド形式
（例: `./.claude/hooks/ralph-dispatch.sh SessionStart`）だが、この検査は
`IFS= read -r hook_path` で**行全体**を読み空白を含む文字列をそのまま
`[ -f ]` に渡している。よって
`[ ! -f "./.claude/hooks/ralph-dispatch.sh SessionStart" ]` が常に真になり、
**実在する hook が 7 件すべて「未配置」と誤判定される**。

再現（作業ツリー内で再現可能。CI 固有ではない）:

```sh
# check が「パス」として取り出している値 = script + event 引数
grep -o '"\./.claude/hooks/[^"]*"' .claude/settings.json | tr -d '"'
#   ./.claude/hooks/ralph-dispatch.sh SessionStart      <- 空白つき。このファイルは存在しない
#   ./.claude/hooks/ralph-dispatch.sh UserPromptSubmit
#   ... (計 7 件)

# hook 本体は実在する
ls -la .claude/hooks/ralph-dispatch.sh
#   -rwxr-xr-x  .claude/hooks/ralph-dispatch.sh
git ls-tree main .claude/hooks/ralph-dispatch.sh
#   100755 blob c9179f7b0cc7cf1593f87ea527fcbc9962e398e1  .claude/hooks/ralph-dispatch.sh
```

### 修正（1 行。実測で検証済み）

引数の先頭 1 フィールドだけを取り出す:

```sh
  grep -o '"\./.claude/hooks/[^"]*"' .claude/settings.json 2>/dev/null | tr -d '"' | while IFS= read -r hook_cmd; do
    hook_path="${hook_cmd%% *}"
    if [ ! -f "$hook_path" ]; then
      fail "Settings file .claude/settings.json references missing hook: $hook_path"
    fi
  done
```

修正を 3 パターンで実測確認した:

| 入力                         | 修正後 | 期待 | 結果                   |
| ---------------------------- | ------ | ---- | ---------------------- |
| 実在 hook + event 引数 ×7 件 | ok     | ok   | **7/7 ok**（誤検出 0） |
| 実在 hook、引数なし          | ok     | ok   | **ok**                 |
| 存在しない hook              | FAIL   | FAIL | **正しく検出**         |

つまり誤検出 7 件は消え、本物の欠落は引き続き検出される。
**本 PR では適用していない。** ORM migration の差分に harness スクリプトの
修正を混ぜるのはスコープ逸脱であり、`/audit-harness` の担当とする。
なお、この 1 行を直しても残る 2 件（`approach-comparison.md` /
`harness-maturity-model.md` の実欠落）は依然として red のままなので、
CI が緑になるにはテンプレート側の充足も必要。

## 補足: この PR で `--frozen-lockfile` を気にする必要はない

drizzle-orm migration の差分には、ルート `package.json` の `"latest"` 指定により
`vitest` / `@vitest/browser-playwright` / `@vitest/coverage-v8` が
5.0.1 → 5.0.2 に lockfile のみで更新される.Property ファイル自体は未変更。
install step が無い現状では CI は lockfile を参照しないため、この bump は
CI 上のリスクにならない。install step を追加する時は
`--frozen-lockfile` で固定するのが安全（`package.json` と lockfile が
不整合になると CI が落ちるが、それは正しく検出される）。
