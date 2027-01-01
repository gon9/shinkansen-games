# しんかんせんゲーム

iPad で移動中に遊ぶ9本（せんろつなぎ / おえかきロジック / リバーシ / えきべんマージ / しゃりょうきち / コマバトル / マインスイーパー / シャドーライト / 風船100％）。
ビルド不要の静的ファイルで、外部通信はしない。進みぐあいは端末の localStorage に保存する。

- 手元で動かす: `python3 -m http.server 8571 --bind 127.0.0.1` → http://127.0.0.1:8571/
- テスト: `node --test`（ルールは `logic.js`、画面は `app.js`、風船の描画は `balloon.js`）
- `img/` の画像は Gemini で生成し、`node tools/cutout.js` で背景を抜いたもの。画像を足したら `sw.js` の `FILES` にも足す。
- しゃりょうきちの問題を作り直す: `node tools/make-yard.js 60`（`yard-levels.js` を上書き。全コアを60秒使う）
- 公開先: https://gon9.github.io/shinkansen-games/ （GitHub Pages。`main` に push すると反映される）
- 配信するファイルを変えたら `sw.js` の `VERSION` と `app.js` の `APP_VERSION`（ホームに出る番号）を同じ番号に上げる。上げないと iPad に古い版が残る。
- 新しい版の保存が終わると、ホームに「きりかえる」ボタンが出る。押すまでは前の版のまま動く。
- 圏外での起動（Service Worker）には HTTPS での配信が必要。`http://` の LAN 配信では効かない。
