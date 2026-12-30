/* しゃりょうきちの問題を作り直す道具。遊ぶときには使わない。
   使い方: node tools/make-yard.js [秒数]  → yard-levels.js を上書きする
   ランダムな盤から行ける全局面を調べ、「出口まで一番遠い局面」を問題にする。
   さらに車両を1つずつ差し替え、手数が伸びる方へ進める。 */
const { Worker, isMainThread, parentPort, workerData } = require('node:worker_threads');
const os = require('node:os'), fs = require('node:fs'), path = require('node:path');
const L = require('../logic.js');

const N = 6, MAX_STATES = 30000;
// 段ごとの最短手数の範囲と問題数
const PACKS = [{ min: 15, max: 24, count: 40 }, { min: 25, max: 34, count: 40 }, { min: 35, max: 99, count: 40 }];

const cells = (p, at) => Array.from({ length: p.len }, (_, k) => (p.v ? (at + k) * N + p.line : p.line * N + at + k));
const toStr = (ps, pos) => {
  const s = Array(N * N).fill('.');
  ps.forEach((p, i) => cells(p, pos[i]).forEach((c) => { s[c] = String.fromCharCode(65 + i); }));
  return s.join('');
};

function addPiece(r, ps, pos) {
  for (let t = 0; t < 30; t++) {
    const p = { v: r() < 0.55, line: (r() * N) | 0, len: r() < 0.7 ? 2 : 3 };
    if (!p.v && p.line === 2) continue; // 出口の列に横向きを置くと、出られないか無意味になる
    const at = (r() * (N - p.len + 1)) | 0, g = L.yardGrid(ps, pos);
    if (cells(p, at).every((c) => g[c] < 0)) { ps.push(p); pos.push(at); return; }
  }
}

/** 行ける全局面のうち、出口まで一番遠いもの */
function farthest(ps, start) {
  const id = new Map([[L.yardKey(start), 0]]), list = [start], adj = [];
  for (let h = 0; h < list.length; h++) {
    const cur = list[h], g = L.yardGrid(ps, cur), out = [];
    for (let i = 0; i < ps.length; i++) {
      const [lo, hi] = L.yardRange(ps, cur, i, g);
      for (let to = lo; to <= hi; to++) {
        if (to === cur[i]) continue;
        const pos = cur.slice(); pos[i] = to;
        const k = L.yardKey(pos);
        let o = id.get(k);
        if (o === undefined) { o = list.length; id.set(k, o); list.push(pos); if (o > MAX_STATES) return null; }
        out.push(o);
      }
    }
    adj.push(out);
  }
  const dist = new Int16Array(list.length).fill(-1), q = [];
  list.forEach((pos, i) => { if (L.yardDone(ps, pos)) { dist[i] = 0; q.push(i); } });
  if (!q.length) return null;
  for (let h = 0; h < q.length; h++) for (const o of adj[q[h]]) if (dist[o] < 0) { dist[o] = dist[q[h]] + 1; q.push(o); }
  const last = q[q.length - 1];
  return { d: dist[last], pos: list[last] };
}

if (!isMainThread) {
  const r = L.rng(workerData.seed), end = Date.now() + workerData.sec * 1000, found = [];
  while (Date.now() < end) {
    let ps = [{ v: false, line: 2, len: 2 }], pos = [(r() * 4) | 0];
    const want = 9 + ((r() * 5) | 0);
    while (ps.length < want) { const n = ps.length; addPiece(r, ps, pos); if (ps.length === n) break; }
    let best = farthest(ps, pos);
    if (!best) continue;
    const run = [];
    for (let miss = 0; miss < 120 && Date.now() < end;) {
      const p2 = ps.slice(), q2 = best.pos.slice(), roll = r();
      if (roll < 0.75 && p2.length > 6) { const i = 1 + ((r() * (p2.length - 1)) | 0); p2.splice(i, 1); q2.splice(i, 1); }
      if ((roll < 0.6 || roll > 0.75) && p2.length < 13) addPiece(r, p2, q2);
      const f = farthest(p2, q2);
      if (f && f.d >= best.d) { miss = f.d > best.d ? 0 : miss + 1; ps = p2; best = f; run.push({ d: f.d, s: toStr(ps, best.pos) }); } else miss++;
    }
    // 1回の探索からは、段ごとに1問だけ採る（似た問題が並ばないように）
    for (const pk of PACKS) {
      const c = run.filter((x) => x.d >= pk.min && x.d <= pk.max);
      if (c.length) found.push(pk.max === 99 ? c[c.length - 1] : c[(r() * c.length) | 0]);
    }
  }
  parentPort.postMessage(found);
} else {
  const sec = +(process.argv[2] || 300), n = os.cpus().length;
  Promise.all(Array.from({ length: n }, (_, i) => new Promise((ok, ng) => {
    new Worker(__filename, { workerData: { seed: 1000 + i, sec } }).on('message', ok).on('error', ng);
  }))).then((all) => {
    const uniq = [...new Map(all.flat().map((x) => [x.s, x])).values()];
    const packs = PACKS.map((pk) => {
      const c = uniq.filter((x) => x.d >= pk.min && x.d <= pk.max).sort((a, b) => a.d - b.d);
      if (c.length < pk.count) throw new Error(`${pk.min}手〜の問題が足りない: ${c.length}/${pk.count}`);
      // 最上段は難しい順に採り、ほかは手数が均等に伸びるよう間引く
      const pick = pk.max === 99 ? c.slice(-pk.count) : Array.from({ length: pk.count }, (_, i) => c[Math.floor((i * (c.length - 1)) / (pk.count - 1))]);
      console.log(`候補 ${c.length} → ${pick.length}問  最短 ${pick[0].d}〜${pick[pick.length - 1].d}手`);
      return pick.map((x) => [x.s, x.d]);
    });
    const body = packs.map((p) => `  [\n${p.map((x) => `    ${JSON.stringify(x)},`).join('\n')}\n  ],`).join('\n');
    fs.writeFileSync(path.join(__dirname, '..', 'yard-levels.js'), `/* tools/make-yard.js が作る。手で直さない。[盤面, 最短手数] */\n(function (root) {\nconst YARD = [\n${body}\n];\nif (typeof module !== 'undefined' && module.exports) module.exports = YARD;\nelse root.YARD = YARD;\n})(typeof window === 'undefined' ? globalThis : window);\n`);
  });
}
