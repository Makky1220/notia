# CI: 依存関係のインストール手順が存在しない

- 記録日: 2026-09-27
- 発見元: `/cross-review`（drizzle-orm backend migration の PR 前確認）
- 対象: `.github/workflows/verify.yml`
- 影響範囲: **PR 固有ではない。`main` 時点から CI は構造的に失敗する。**
- 本 PR の対応: **しない**（harness audit の担当範囲。ORM migration の差分に混ぜない）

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
2. **`check-template.sh` も独立的にも red になる。** 現状 base `6a1669f` でも
   以下の 9 件が失敗する（本 PR と無関係）:
   - `docs/research/approach-comparison.md` が存在しない（git には `.gitkeep` のみ）
   - `docs/roadmap/harness-maturity-model.md` が存在しない（同上）
   - `.claude/settings.json` が参照する hook `.claude/hooks/ralph-dispatch.sh` が
     7 イベント（SessionStart / UserPromptSubmit / PreToolUse / PostToolUse /
     PostToolUseFailure / PreCompact / SessionEnd）で未配置。
     ただしこの hook は **git 管理外**（`git ls-files .claude/hooks/` は空）で、
     ローカルには存在するファイルなので、CI では「未配置」判定になる。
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

`check-template.sh` の 9 件は別系統の欠陥（harness テンプレートの未充足、
git 管理外 hook の参照）であり、`.claude/hooks/ralph-dispatch.sh` を
git 管理下に 넣るか、references 側を条件付きにするかの判断が要る。
どちらも `/audit-harness` の担当。

## 補足: この PR で `--frozen-lockfile` を気にする必要はない

drizzle-orm migration の差分には、ルート `package.json` の `"latest"` 指定により
`vitest` / `@vitest/browser-playwright` / `@vitest/coverage-v8` が
5.0.1 → 5.0.2 に lockfile のみで更新される.Property ファイル自体は未変更。
install step が無い現状では CI は lockfile を参照しないため、この bump は
CI 上のリスクにならない。install step を追加する時は
`--frozen-lockfile` で固定するのが安全（`package.json` と lockfile が
不整合になると CI が落ちるが、それは正しく検出される）。
