# Tech debt: backend schema types (2026-09-27)

Source plan: `docs/plans/active/2026-09-27-drizzle-orm-backend-migration.md` (branch `refactor/drizzle-orm-backend-migration`)

| Debt item                                                                                                       | Impact                                                                                                       | Why deferred                                                                                                         | Trigger to pay down                                |
| --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| `backend/src/schema.ts` の `AuthUserRow` / `AuthSessionRow` / `AuthAccountRow` / `AuthVerificationRow` が未使用 | なし。コンパイルもテストも通る。同じ定義が `backend/src/db/schema.ts` にもあり、読み手が二重定義と誤読しうる | これらも `Database` と同じく、移行の**前**から参照 0 件だった。Kysely の残骸として本次差分の外に置いた               | `backend/src/schema.ts` を触る時にまとめて削除する |
| `backend/src/schema.ts` の `ChangeRow` が未使用                                                                 | なし。同上                                                                                                   | 変更前（`6a1669f`）も参照 0 件。本次で `Database` からのみ参照されていたが、外の誰からも使われていなかった           | `backend/src/schema.ts` を触る時に削除する         |
| `backend/src/schema.ts` の `SyncEntityKind` が未使用                                                            | なし                                                                                                         | 変更前から参照 0 件。`sync.ts` は従来から `Entity`（同じ働きの文字列 union）を使っており、この型は使われていなかった | `Entity` と統合するか、削除する                    |

## Notes

- 上記 3 件はいずれも「本移行の結果として未使用になったもの」ではない。変更前（`6a1669f`）に
  `git grep` で 0 参照であることを確認したうえで、そのまま残している。
- 本移行で未使用になったのは `Database` インターフェースだけで、これは削除した。
  削除時に tsc が残存参照を 1 件も指摘しなかった = 実際に参照がなかった、という証拠になっている。
- 判定は型チェッカに任せると確実。今回の移行で `Database` を消して tsc が緑のまま
  だったことが、上の表の根拠になっている。
