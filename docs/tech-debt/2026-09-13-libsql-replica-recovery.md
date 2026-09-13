# Tech debt: libsql embedded-replica recovery coupling (2026-09-13)

Self-review of `fix/settings-sync-errors` flagged two recovery paths that are
coupled to libsql internals. Both are exercised by the auto-recovery of
`Sync(InvalidLocalState("db file exists but metadata file does not"))`.

| Debt item                                                                                                                     | Impact                                                                              | Why deferred                                                       | Trigger to pay down                | Related plan/report |
| ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ---------------------------------- | ------------------- |
| `src/main/db/client.ts` の `resetLocalReplica` が libsql 製レプリカ成果物名をハードコード（`*.blob_storage`, `*-client_wal_index`, `-wal`/`-shm`/`-journal`） | libsql の成果物命名が変わると掃除が効かず復旧不能になる | 現行 libsql 0.9.30 で動作確認済み・スコープ外 | 次回 libsql メジャー更新時          | self-review-2026-09-13-fix-settings-sync |
| `isInvalidLocalStateError` がエラーメッセージの部分文字列（`InvalidLocalState` / `db file exists...`）で判定 | メッセージ変更で自動復旧が黙って無効化される | libsql に安定したエラーコードが無いため現状これが唯一の判定手段 | libsql がエラーコード/型を公開したら置換 | self-review-2026-09-13-fix-settings-sync |