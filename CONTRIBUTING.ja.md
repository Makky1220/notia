[English](CONTRIBUTING.md) | 日本語

# Notia へのコントリビュート

コントリビュートに興味を持っていただきありがとうございます。バグ報告・機能の提案・プルリクエストはいずれも歓迎です。

## Issue の報告

- 新しく Issue を立てる前に、既存の Issue を検索してください。
- バグの場合は、OS、Notia のバージョン、再現手順、期待した動作と実際の動作を書いてください。
- 個人的なノートや vault の機微な内容は含めないでください。

## 開発環境

必要なもの: Node.js、[Vite+](https://viteplus.dev/)（`vp`）、git

```sh
vp install
vp run dev:desktop   # Electron アプリ
vp run dev:www       # マーケティング / ダウンロードサイト
```

コマンドの一覧は [README](README.ja.md) を参照してください。

## プルリクエストを出す前に

リポジトリのルートで次を実行し、すべて通ることを確認してください。

```sh
vp run format:check
vp run lint
vp run typecheck:desktop
vp run test:desktop
```

## プルリクエストのガイドライン

- 1 つの PR では 1 つの変更に絞ってください。
- コミットメッセージと PR タイトルは [Conventional Commits](https://www.conventionalcommits.org/ja/) に従ってください（例: `feat: ...`、`fix: ...`、`docs: ...`）。
- 挙動を変える場合は `README.md` と `README.ja.md` も更新してください。
- 必要に応じてテストを追加・更新してください。
- 大きな変更は、先に Issue で方針を相談してください。

## ライセンス

コントリビュートした内容は [MIT License](LICENSE) のもとで公開されることに同意したものとみなします。
