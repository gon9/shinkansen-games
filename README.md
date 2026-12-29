# しんかんせんゲーム

iPad で移動中に遊ぶ4本（せんろつなぎ / おえかきロジック / リバーシ / えきべんマージ）。
ビルド不要の静的ファイルで、外部通信はしない。進みぐあいは端末の localStorage に保存する。

- 手元で動かす: `python3 -m http.server 8571 --bind 127.0.0.1` → http://127.0.0.1:8571/
- テスト: `node --test`（ルールは `logic.js`、画面は `app.js`）
- 配信するファイルを変えたら `sw.js` の `VERSION` を上げる。上げないと iPad に古い版が残る。
- 圏外での起動（Service Worker）には HTTPS での配信が必要。`http://` の LAN 配信では効かない。
