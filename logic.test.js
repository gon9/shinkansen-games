const test = require('node:test');
const assert = require('node:assert');
const L = require('./logic.js');

test('風船: キノコを見せてから、縮み始める大きさまでふくらむ', () => {
  assert.equal(L.balloonIntro(0).radius, 0);
  assert.equal(L.balloonIntro(500).radius, 0);
  assert.ok(L.balloonIntro(900).blowing);
  assert.ok(L.balloonIntro(900).radius < L.balloonIntro(1300).radius);
  assert.equal(L.balloonIntro(L.balloonIntroTime).radius, L.balloonAt(L.newBalloon(), 0).radius);
});

test('風船: 100%の表記違いで同じ人が重複せず、最高点が残る', () => {
  assert.equal(L.balloonName(' たろう１００％100% '), 'たろう');
  assert.deepEqual(L.balloonPlayers([
    { name: 'たろう', best: 87 },
    { name: 'たろう100%', best: 96 },
    { name: 'たろう100％', best: 42 },
  ]), [{ name: 'たろう', best: 96 }]);
});

test('風船: 縮む速さが変わっても、キノコが見える直前は100点、境界からはOUT', () => {
  const rand = L.rng(3);
  for (let i = 0; i < 20; i++) {
    const round = L.newBalloon(rand);
    let before = L.balloonAt(round, 0);
    assert.equal(before.score, 1);
    for (let j = 1; j < 100; j++) {
      const frame = L.balloonAt(round, round.duration * j / 100);
      assert.ok(frame.radius < before.radius && frame.radius > L.mushroomRadius);
      assert.ok(frame.score >= before.score);
      assert.equal(frame.out, false);
      before = frame;
    }
    assert.equal(L.balloonAt(round, round.duration - 1).score, 100);
    const end = L.balloonAt(round, round.duration);
    assert.equal(end.radius, L.mushroomRadius);
    assert.equal(end.score, 0);
    assert.equal(end.out, true);
  }
});

test('風船: ランキングは同点を同順位にして10人まで表示する', () => {
  const players = Array.from({ length: 12 }, (_, i) => ({ name: String(i), best: i }));
  players.push({ name: '未挑戦', best: null }, { name: '同点', best: 11 });
  const list = L.balloonRanking(players);
  assert.equal(list.length, 10);
  assert.deepEqual(list.slice(0, 3).map((p) => p.rank), [1, 1, 3]);
  assert.equal(L.balloonRanking([{ name: '未挑戦', best: null }]).length, 0);
});

test('線路: どの問題も未完成で始まり、正解の向きなら全部つながる', () => {
  for (const n of [5, 7, 9]) for (let s = 0; s < 100; s++) {
    const p = L.makeRail(n, s);
    assert.equal(L.reach(p.base, n, p.src).order.length, n * n);
    assert.ok(L.reach(p.base.map((m, i) => L.turn(m, p.rot[i])), n, p.src).order.length < n * n);
  }
});

test('ロジック: 用意した絵はサイズが正しく、推理だけで解ける', () => {
  const bad = [];
  for (const n of [5, 10]) L.PICS[n].forEach(([name], i) => {
    const p = L.makeLogic(n, i);
    if (p.g.length !== n * n || !L.solvable(p.g, n)) bad.push(`${n}:${name}`);
  });
  assert.deepEqual(bad, []);
});

test('ロジック: 自動生成も解けて、待たせない', () => {
  let worst = 0;
  for (const n of [5, 10, 15]) for (let i = 20; i < 60; i++) {
    const t = performance.now(), p = L.makeLogic(n, i);
    worst = Math.max(worst, performance.now() - t);
    assert.ok(L.solvable(p.g, n));
  }
  console.log('生成の最長 ms:', worst.toFixed(0));
  assert.ok(worst < 1500);
});

test('ロジック: 答えが2つある盤面は不可と判定する', () => {
  assert.equal(L.solvable([1, 0, 0, 1], 2), false);
});

test('リバーシ: 初手は4通り、置けない場所は反転なし', () => {
  const b = L.newBoard();
  assert.equal(L.moves(b, 1).length, 4);
  assert.equal(L.flips(b, 0, 1).length, 0);
  assert.equal(L.count(L.place(b, L.moves(b, 1)[0], 1), 1), 4);
});

test('リバーシ: ふつうはやさしいに勝ち越し、つよいは合法手を時間内に返す', () => {
  const r = L.rng(1);
  let win = 0;
  for (let g = 0; g < 20; g++) {
    let b = L.newBoard(), who = 1, pass = 0;
    while (pass < 2) {
      const strong = (who === 1) === (g % 2 === 0), p = L.think(b, who, strong ? 2 : 1, r);
      if (p < 0) pass++; else { assert.ok(L.flips(b, p, who).length); b = L.place(b, p, who); pass = 0; }
      who = 3 - who;
    }
    const s = g % 2 === 0 ? 1 : 2;
    if (L.count(b, s) > L.count(b, 3 - s)) win++;
  }
  assert.ok(win >= 15, `勝ち ${win}/20`);
  const t = Date.now(), b = L.newBoard(), p = L.think(b, 1, 3);
  assert.ok(L.moves(b, 1).includes(p));
  assert.ok(Date.now() - t < 900);
});

test('駅弁: 同じ具は合体し、箱から飛び出さず、積み続ければ終わる', () => {
  const s = L.newBento();
  L.addFood(s, 0, 100, 480); L.addFood(s, 0, 110, 480);
  L.stepBento(s, 1 / 120);
  assert.equal(s.balls.length, 1);
  assert.equal(s.balls[0].k, 1);
  const scores = [];
  for (let seed = 1; seed < 6; seed++) {
    const r = L.rng(seed), g = L.newBento();
    let drops = 0;
    while (!g.over && drops < 2000) {
      L.addFood(g, (r() * 4) | 0, r() * 360, 40); drops++;
      for (let i = 0; i < 70 && !g.over; i++) {
        L.stepBento(g, 1 / 120);
        for (const b of g.balls) assert.ok(b.x >= 0 && b.x <= 360 && b.y <= 500 && b.y > -300, JSON.stringify(b));
      }
    }
    assert.ok(g.over);
    scores.push(`${drops}個/${g.score}点`);
  }
  console.log('でたらめに落とした結果:', scores.join(' '));
});

test('駅弁: 静かに積んだ山は揺れ続けない', () => {
  const g = L.newBento();
  [5, 3, 4, 2, 6].forEach((k, i) => { L.addFood(g, k, 60 + i * 60, 60); for (let j = 0; j < 90; j++) L.stepBento(g, 1 / 120); });
  for (let i = 0; i < 600; i++) L.stepBento(g, 1 / 120);
  const before = g.balls.map((b) => [b.x, b.y]);
  for (let i = 0; i < 120; i++) L.stepBento(g, 1 / 120);
  g.balls.forEach((b, i) => assert.ok(Math.hypot(b.x - before[i][0], b.y - before[i][1]) < 3));
});

test('しゃりょうきち: 全問が解けて、書いてある最短手数と一致し、ヒントは待たせない', () => {
  const YARD = require('./yard-levels.js'), all = YARD.flat();
  let worst = 0;
  assert.equal(new Set(all.map(([s]) => s)).size, 120);
  for (const [s, min] of all) {
    assert.match(s, /^[A-M.]{36}$/);
    const { ps, pos } = L.yardParse(s), t = performance.now(), way = L.yardSolve(ps, pos);
    worst = Math.max(worst, performance.now() - t);
    assert.equal(way.length, min);
    for (const { i, to } of way) {
      const [lo, hi] = L.yardRange(ps, pos, i);
      assert.ok(to >= lo && to <= hi);
      pos[i] = to;
    }
    assert.ok(L.yardDone(ps, pos));
  }
  console.log('ヒント計算の最長 ms:', worst.toFixed(0));
  assert.ok(worst < 1000);
});

test('しゃりょうきち: 出口がふさがれた盤面は null を返す', () => {
  const { ps, pos } = L.yardParse('...B.....B..AA.B.....C.....C.....C..');
  assert.equal(L.yardSolve(ps, pos), null);
});

test('圏外用: 画面が読むファイルは全部 Service Worker の保存対象に入っている', () => {
  const fs = require('node:fs'), read = (f) => fs.readFileSync(`${__dirname}/${f}`, 'utf8');
  const files = eval(read('sw.js').match(/const FILES = (\[.*?\]);/)[1]);
  const used = [...read('index.html').matchAll(/(?:src|href)="([^"#]+)"/g)].map((m) => m[1]);
  assert.ok(used.length >= 6);
  for (const f of used) assert.ok(files.includes(f), f);
});

test('マインスイーパー: 最初のマスのまわりは安全で、どの問題も推理だけで解ける', () => {
  const r = L.rng(3);
  let worst = 0;
  for (const [n, m] of [[9, 10], [12, 24], [16, 45], [16, 60]]) for (let k = 0; k < 40; k++) {
    const first = (r() * n * n) | 0, t = performance.now(), g = L.makeMines(n, m, first, r);
    worst = Math.max(worst, performance.now() - t);
    assert.equal(g.mines.reduce((a, b) => a + b, 0), m);
    assert.ok(g.fair);
    for (const j of [first, ...L.around(n)[first]]) assert.equal(g.mines[j], 0);
  }
  console.log('爆弾配置の最長 ms:', worst.toFixed(0));
  assert.ok(worst < 1500);
});

test('マインスイーパー: 運まかせの盤面は不可と判定する', () => {
  // 爆弾の壁にさえぎられて、手がかりの届かないマスがある
  const mines = [0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 1, 1, 0, 0, 0, 0];
  assert.equal(L.mineSolvable(mines, L.around(4), 12), false);
});

test('コマバトル: 必ず決着し、強い相手ほど勝ちにくい', () => {
  const r = L.rng(9);
  const wins = (k) => {
    const v = L.RIVALS[k];
    let w = 0;
    for (let i = 0; i < 40; i++) {
      const b = L.newKoma(L.komaTop(i % 4, -1, 0.8), L.komaTop(v.type, 1, 0.45 + k * 0.05, v.pow));
      let want = [null, null];
      for (let j = 0; !b.end; j++) {
        assert.ok(j < 120 * 90);
        if (j % 24 === 0) want = [L.komaThink(b, 0, 0.7, r), L.komaThink(b, 1, v.skill, r)];
        L.stepKoma(b, want, 1 / 120);
        for (const p of b.t) assert.ok(Number.isFinite(p.x) && Math.hypot(p.x, p.y) < L.KOMA.R + L.KOMA.r + 15 && p.s >= 0);
      }
      w += b.end.win === 0;
    }
    return w;
  };
  const [easy, hard] = [wins(0), wins(9)];
  console.log(`コマ 勝ち/40: そよかぜ ${easy}　だいおう ${hard}`);
  assert.ok(easy >= 32 && hard >= 1 && hard < 20);
});

test('コマバトル: ゲージが足りないと ひっさつは出ない', () => {
  const b = L.newKoma(L.komaTop(0, -1, 1), L.komaTop(0, 1, 1));
  assert.equal(L.komaDash(b, 0), false);
  b.t[0].g = 100;
  assert.equal(L.komaDash(b, 0), true);
  assert.equal(b.t[0].g, 0);
});

test('コマバトル: 3人戦は最後の1つまで続き、どの席も勝てる', () => {
  const r = L.rng(4), wins = [0, 0, 0];
  for (let i = 0; i < 90; i++) {
    const b = L.newKoma(...[0, 1, 2].map((s) => L.komaSeat(0, s, 0.8)));
    let want = [];
    for (let j = 0; !b.end; j++) {
      assert.ok(j < 120 * 90);
      if (j % 24 === 0) want = [0, 1, 2].map((k) => L.komaThink(b, k, 0.6, r));
      L.stepKoma(b, want, 1 / 120);
      if (!b.end) assert.ok(b.t.filter((t) => !t.gone).length >= 2);
    }
    if (b.end.win >= 0) { wins[b.end.win]++; assert.equal(b.t[b.end.win].gone, null); }
  }
  console.log('3人戦 席ごとの勝ち:', wins.join(' '));
  assert.ok(Math.min(...wins) >= 12);
});

test('ホームに出るバージョンは Service Worker の版と同じ', () => {
  const fs = require('node:fs'), read = (f) => fs.readFileSync(`${__dirname}/${f}`, 'utf8');
  assert.equal(read('app.js').match(/APP_VERSION = (\d+)/)[1], read('sw.js').match(/VERSION = 'skg-(\d+)'/)[1]);
});

test('コマバトル: ひっさつはタイプごとに効き目がある', () => {
  const use = (type) => {
    const b = L.newKoma(L.komaTop(type, -1, 0.5), L.komaTop(0, 1, 0.5));
    Object.assign(b.t[0], { x: -60, y: 0, vx: 0, vy: 0, g: 100 }); Object.assign(b.t[1], { x: 60, y: 0, vx: 0, vy: 0 });
    const before = b.t[1].s;
    assert.equal(L.komaDash(b, 0), true);
    assert.equal(b.fx[0].type, type);
    for (let i = 0; i < 120 && !b.end; i++) L.stepKoma(b, [null, null], 1 / 120);
    return { lost: before - b.t[1].s, me: b.t[0] };
  };
  for (const t of [0, 1, 2, 3]) assert.ok(use(t).lost > 2.5, L.KSPECIAL[t]);
});

test('圏外用: 保存対象のファイルが全部あり、img の画像に入れ忘れがない', () => {
  const fs = require('node:fs');
  const files = eval(fs.readFileSync(`${__dirname}/sw.js`, 'utf8').match(/const FILES = (\[.*?\]);/)[1]);
  for (const f of files) assert.ok(fs.existsSync(`${__dirname}/${f}`), f);
  for (const f of fs.readdirSync(`${__dirname}/img`).filter((n) => /\.(png|jpg)$/.test(n))) assert.ok(files.includes(`img/${f}`), f);
});

test('シャドーライト: 奥行きが重なる列は最大の高さだけが影になる', () => {
  assert.deepEqual(L.shadowProfile([[3, 0, 1], [1, 2, 1]]), [3, 2, 1]);
  for (const easy of [true, false]) for (let lv = 1; lv <= 200; lv++) {
    const { rows, choices, correct } = L.shadowPuzzle(lv, easy);
    assert.equal(new Set(choices.map(String)).size, easy ? 2 : 3);
    assert.deepEqual(choices[correct], L.shadowProfile(rows));
    assert.ok(choices.flat().every(h => h >= 1 && h <= 3));
  }
});
