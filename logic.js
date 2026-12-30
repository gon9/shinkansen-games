/* 画面に依存しないゲームロジック。ブラウザでは window.Logic、Node では require で読む。 */
(function (root) {
  /** シード付き乱数（同じステージ番号なら同じ問題になる） */
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ---------- せんろつなぎ ---------- */
  // 辺のビット: 上1 右2 下4 左8
  const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
  const turn = (m, r) => { r &= 3; return ((m << r) | (m >> (4 - r))) & 15; };
  const popcount = (m) => (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);

  /** 始発駅から線路でつながっているマスを、来た道（親）つきで返す */
  function reach(masks, n, src) {
    const parent = Array(n * n).fill(-1), order = [src];
    parent[src] = src;
    for (let q = 0; q < order.length; q++) {
      const c = order[q], x = c % n, y = (c / n) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d], ny = y + DY[d];
        if (!(masks[c] & (1 << d)) || nx < 0 || ny < 0 || nx >= n || ny >= n) continue;
        const o = ny * n + nx;
        if (parent[o] < 0 && masks[o] & (1 << ((d + 2) & 3))) { parent[o] = c; order.push(o); }
      }
    }
    return { parent, order };
  }

  /** 全マスを1本の木でつなぎ、ばらばらに回した問題を作る */
  function makeRail(n, seed) {
    for (let t = 0; ; t++) {
      const r = rng(seed * 7919 + n * 101 + t);
      const src = ((n / 2) | 0) * n + ((n / 2) | 0);
      const m = Array(n * n).fill(0), seen = Array(n * n).fill(false), act = [src];
      seen[src] = true;
      let count = 1;
      while (act.length) {
        const i = r() < 0.6 ? act.length - 1 : (r() * act.length) | 0;
        const c = act[i], x = c % n, y = (c / n) | 0, cand = [];
        if (popcount(m[c]) < 3) for (let d = 0; d < 4; d++) {
          const nx = x + DX[d], ny = y + DY[d];
          if (nx >= 0 && ny >= 0 && nx < n && ny < n && !seen[ny * n + nx]) cand.push(d);
        }
        if (!cand.length) { act.splice(i, 1); continue; }
        const d = cand[(r() * cand.length) | 0], o = (y + DY[d]) * n + x + DX[d];
        m[c] |= 1 << d; m[o] |= 1 << ((d + 2) & 3);
        seen[o] = true; act.push(o); count++;
      }
      if (count < n * n) continue;
      const rot = m.map(() => (r() * 4) | 0);
      if (reach(m.map((v, i) => turn(v, rot[i])), n, src).order.length < n * n) return { n, src, base: m, rot };
    }
  }

  /* ---------- お絵かきロジック ---------- */
  /** 1列ぶんのヒント数字。空の列は [0] */
  function clue(line) {
    const out = [];
    let run = 0;
    for (const v of line) { if (v === 1) run++; else if (run) { out.push(run); run = 0; } }
    if (run) out.push(run);
    return out.length ? out : [0];
  }
  const rowOf = (g, n, y) => g.slice(y * n, y * n + n);
  const colOf = (g, n, x) => Array.from({ length: n }, (_, y) => g[y * n + x]);
  const clues = (g, n) => ({
    rows: Array.from({ length: n }, (_, i) => clue(rowOf(g, n, i))),
    cols: Array.from({ length: n }, (_, i) => clue(colOf(g, n, i))),
  });

  /** 1列だけを見て確定するマスを求める（-1未定 0空き 1塗り）。矛盾なら null */
  function solveLine(line, cl) {
    const n = line.length, ks = cl[0] === 0 ? [] : cl, k = ks.length;
    const memo = new Map(), can1 = Array(n).fill(false), can0 = Array(n).fill(false);
    function go(i, j) {
      if (i >= n) return j === k;
      const key = i * 32 + j;
      if (memo.has(key)) return memo.get(key);
      let ok = false;
      if (line[i] !== 1 && go(i + 1, j)) { can0[i] = true; ok = true; }
      if (j < k) {
        const e = i + ks[j];
        let fit = e <= n && (e === n || line[e] !== 1);
        for (let p = i; fit && p < e; p++) if (line[p] === 0) fit = false;
        if (fit && go(e + 1, j + 1)) {
          for (let p = i; p < e; p++) can1[p] = true;
          if (e < n) can0[e] = true;
          ok = true;
        }
      }
      memo.set(key, ok);
      return ok;
    }
    if (!go(0, 0)) return null;
    return line.map((_, i) => (can1[i] && can0[i] ? -1 : can1[i] ? 1 : 0));
  }

  /** あてずっぽうなしで解ける問題か（＝答えが1つ） */
  function solvable(g, n) {
    const { rows, cols } = clues(g, n), s = Array(n * n).fill(-1);
    for (let changed = true; changed;) {
      changed = false;
      for (let a = 0; a < 2; a++) for (let i = 0; i < n; i++) {
        const cur = a ? colOf(s, n, i) : rowOf(s, n, i);
        if (!cur.includes(-1)) continue;
        const res = solveLine(cur, a ? cols[i] : rows[i]);
        if (!res) return false;
        res.forEach((v, j) => {
          if (v !== -1 && cur[j] === -1) { s[a ? j * n + i : i * n + j] = v; changed = true; }
        });
      }
    }
    return !s.includes(-1);
  }

  const PICS = {
    5: [
      ['ハート', '.#.#. ##### ##### .###. ..#..'],
      ['おうち', '..#.. .###. ##### .#.#. .###.'],
      ['やじるし', '..#.. .###. ##### ..#.. ..#..'],
      ['きのこ', '.###. ##### ##### ..#.. ..#..'],
      ['かさ', '.###. ##### ..#.. ..#.. .##..'],
    ],
    10: [
      ['ハート', '.##....##. ####..#### ########## ########## ########## .########. ..######.. ...####... ....##.... ..........'],
      ['富士山', '.......... ....##.... ...####... ...#..#... ..######.. ..######.. .########. .########. ########## ##########'],
      ['おにぎり', '....##.... ...####... ..######.. ..######.. .########. .###..###. ###....### ###....### ###....### .########.'],
      ['ねこ', '##......## ###....### ########## ########## ##.####.## ########## ####..#### .########. ..######.. ..........'],
      ['電車', '..######.. .########. .#......#. .#......#. .########. .##.##.##. .########. ..######.. .##....##. ##......##'],
      ['きのこ', '...####... .########. ##..##..## ##..##..## ########## .########. ...#..#... ...#..#... ...#..#... ...####...'],
      ['うさぎ', '.##....##. .##....##. .##....##. .##....##. .########. ########## ##.####.## ########## ####..#### .########.'],
      ['お茶', '..#..#.... ..#..#.... ..#..#.... .......... ########.. ########## ########.# ########## .######... ..####....'],
      ['もみの木', '....##.... ...####... ..######.. ...####... ..######.. .########. ..######.. ########## ....##.... ....##....'],
      ['ロケット', '....##.... ...####... ..######.. ..##..##.. ..##..##.. ..######.. .########. ########## ##.####.## ....##....'],
      ['さかな', '.......... ...####..# ..######.# .##.###### ########## ########## .######### ..######.# ...####..# ..........'],
      ['おうち', '....##.... ...####... ..######.. .########. ########## .########. .#..##..#. .#..##..#. .########. .########.'],
    ],
    15: [],
  };

  /** level 番目の問題。用意した絵が尽きたら、左右対称の模様を自動生成する */
  function makeLogic(n, level) {
    const pic = PICS[n][level];
    if (pic) return { n, name: pic[0], g: [...pic[1].replace(/ /g, '')].map((c) => (c === '#' ? 1 : 0)) };
    for (let t = 0; ; t++) {
      const r = rng(level * 104729 + n * 31 + t * 17), half = Math.ceil(n / 2);
      let g = Array(n * n).fill(0);
      for (let y = 0; y < n; y++) for (let x = 0; x < half; x++) g[y * n + x] = g[y * n + n - 1 - x] = r() < 0.56 ? 1 : 0;
      const src = g; // 1回ならして、つぶつぶを塊にする
      g = src.map((v, i) => {
        const x = i % n, y = (i / n) | 0;
        let s = 0, c = 0;
        for (let d = 0; d < 4; d++) {
          const nx = x + DX[d], ny = y + DY[d];
          if (nx >= 0 && ny >= 0 && nx < n && ny < n) { s += src[ny * n + nx]; c++; }
        }
        return s === 0 ? 0 : s === c ? 1 : s >= 3 ? 1 : s <= 1 && c > 2 ? 0 : v;
      });
      const fill = g.reduce((a, b) => a + b, 0) / (n * n);
      if (fill > 0.4 && fill < 0.75 && solvable(g, n)) return { n, name: `もよう ${level + 1}`, g };
    }
  }

  /* ---------- リバーシ（0空き 1黒 2白） ---------- */
  const newBoard = () => { const b = Array(64).fill(0); b[27] = b[36] = 2; b[28] = b[35] = 1; return b; };
  function flips(b, p, who) {
    if (b[p]) return [];
    const out = [], x0 = p % 8, y0 = p >> 3;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      let x = x0 + dx, y = y0 + dy, len = 0;
      while (x >= 0 && y >= 0 && x < 8 && y < 8 && b[y * 8 + x] === 3 - who) { x += dx; y += dy; len++; }
      if (len && x >= 0 && y >= 0 && x < 8 && y < 8 && b[y * 8 + x] === who)
        for (let i = 1; i <= len; i++) out.push((y0 + dy * i) * 8 + x0 + dx * i);
    }
    return out;
  }
  const moves = (b, who) => { const o = []; for (let p = 0; p < 64; p++) if (!b[p] && flips(b, p, who).length) o.push(p); return o; };
  function place(b, p, who) { const c = b.slice(); for (const f of flips(b, p, who)) c[f] = who; c[p] = who; return c; }
  const count = (b, who) => b.reduce((a, v) => a + (v === who), 0);

  const W = [100, -20, 10, 5, 5, 10, -20, 100, -20, -50, -2, -2, -2, -2, -50, -20, 10, -2, 3, 1, 1, 3, -2, 10, 5, -2, 1, 1, 1, 1, -2, 5];
  const weight = (p) => W[p < 32 ? p : (7 - (p >> 3)) * 8 + (p % 8)];
  function evaluate(b, who, mv) {
    let s = 0;
    for (let p = 0; p < 64; p++) if (b[p]) s += b[p] === who ? weight(p) : -weight(p);
    return s + 8 * (mv.length - moves(b, 3 - who).length);
  }
  const TIMEOUT = {};
  function search(b, who, depth, al, be, passed, end) {
    if (Date.now() > end) throw TIMEOUT;
    const mv = moves(b, who);
    if (!mv.length) {
      if (passed) return 10000 * Math.sign(count(b, who) - count(b, 3 - who)) + count(b, who) - count(b, 3 - who);
      return -search(b, 3 - who, depth, -be, -al, true, end);
    }
    if (depth <= 0) return evaluate(b, who, mv);
    mv.sort((p, q) => weight(q) - weight(p));
    for (const p of mv) {
      const v = -search(place(b, p, who), 3 - who, depth - 1, -be, -al, false, end);
      if (v > al) al = v;
      if (al >= be) break;
    }
    return al;
  }
  /** CPUの手。level 1やさしい 2ふつう 3つよい（3は最大0.6秒考える） */
  function think(b, who, level, rand = Math.random) {
    let mv = moves(b, who);
    if (!mv.length) return -1;
    if (level === 1 && rand() < 0.6) return mv[(rand() * mv.length) | 0];
    const end = level === 3 ? Date.now() + 600 : Infinity, max = level === 3 ? 60 : level === 2 ? 3 : 1;
    mv.sort((p, q) => weight(q) - weight(p));
    let best = mv[0];
    try {
      for (let d = max === 60 ? 3 : max; d <= max && d <= 64 - count(b, 1) - count(b, 2) + 1; d++) {
        let al = -Infinity, top = mv[0];
        for (const p of mv) {
          const v = -search(place(b, p, who), 3 - who, d - 1, -Infinity, -al, false, end);
          if (v > al) { al = v; top = p; }
        }
        best = top;
        mv = [top, ...mv.filter((p) => p !== top)];
      }
    } catch (e) { if (e !== TIMEOUT) throw e; }
    return best;
  }

  /* ---------- 駅弁マージ ---------- */
  const BOX = { w: 360, h: 500, line: 92 };
  const FOODS = [['グリーンピース', 13], ['うめぼし', 19], ['うずらの卵', 25], ['ミニトマト', 32], ['たこやき', 40],
    ['れんこん', 49], ['冷凍みかん', 59], ['コロッケ', 70], ['まるおにぎり', 82], ['釜めし', 97]].map(([name, r]) => ({ name, r }));
  const points = (k) => ((k + 1) * (k + 2)) / 2;
  const newBento = () => ({ balls: [], score: 0, over: false, best: 0 });

  /** 物理を dt 秒進める。合体した位置の配列を返す */
  function stepBento(s, dt) {
    const bs = s.balls, merged = [];
    for (const b of bs) {
      b.px = b.x; b.py = b.y;
      b.vy += 1500 * dt;
      b.x += b.vx * dt; b.y += b.vy * dt; b.t += dt;
    }
    for (let it = 0; it < 8; it++) {
      for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
        const a = bs[i], b = bs[j];
        if (a.dead || b.dead) continue;
        const ra = FOODS[a.k].r, rb = FOODS[b.k].r;
        let dx = b.x - a.x, dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.01, gap = ra + rb - d;
        if (gap <= 0) continue;
        if (a.k === b.k) {
          a.dead = b.dead = true;
          s.score += points(a.k) * (a.k === FOODS.length - 1 ? 2 : 1);
          merged.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, k: a.k + 1 });
          continue;
        }
        dx /= d; dy /= d;
        const ma = ra * ra, mb = rb * rb, wa = mb / (ma + mb);
        a.x -= dx * gap * wa; a.y -= dy * gap * wa;
        b.x += dx * gap * (1 - wa); b.y += dy * gap * (1 - wa);
      }
      for (const b of bs) {
        const r = FOODS[b.k].r;
        b.x = Math.max(r, Math.min(BOX.w - r, b.x));
        b.y = Math.min(BOX.h - r, b.y);
      }
    }
    for (const b of bs) {
      const lim = (v) => Math.max(-900, Math.min(900, v));
      b.vx = lim((b.x - b.px) / dt) * 0.985; b.vy = lim((b.y - b.py) / dt) * 0.998;
      if (Math.abs(b.vx) < 3) b.vx = 0;
      b.a += ((b.x - b.px) / FOODS[b.k].r) * 0.8;
      // 落ちた直後は数えず、線の上に居座った時間だけを見る
      b.up = b.t > 1 && b.y - FOODS[b.k].r < BOX.line ? b.up + dt : 0;
      if (b.up > 1.5) s.over = true;
    }
    if (merged.length) {
      s.balls = bs.filter((b) => !b.dead);
      for (const m of merged) if (m.k < FOODS.length) { addFood(s, m.k, m.x, m.y); s.best = Math.max(s.best, m.k); }
    }
    return merged;
  }
  function addFood(s, k, x, y) {
    const r = FOODS[k].r;
    s.balls.push({ k, x: Math.max(r, Math.min(BOX.w - r, x)), y, vx: 0, vy: 0, a: 0, t: 0, up: 0 });
  }

  /* ---------- しゃりょうきち（車庫から新幹線を出すスライドパズル） ---------- */
  // 盤は 6x6。A が主役の新幹線で、3だんめの右はしが出口。1両編成を何マス動かしても1手と数える
  const YN = 6;
  /** 36文字の盤面を、車両（向き・列・長さ）と位置に分ける */
  function yardParse(str) {
    const ps = [], pos = [];
    for (const ch of [...new Set(str.replace(/\./g, ''))].sort()) {
      const at = [...str].flatMap((c, i) => (c === ch ? [i] : [])), v = at[1] - at[0] === YN;
      ps.push({ v, line: v ? at[0] % YN : (at[0] / YN) | 0, len: at.length });
      pos.push(v ? (at[0] / YN) | 0 : at[0] % YN);
    }
    return { ps, pos };
  }
  const yardCell = (p, k) => (p.v ? k * YN + p.line : p.line * YN + k);
  const yardGrid = (ps, pos) => {
    const g = new Int8Array(YN * YN).fill(-1);
    ps.forEach((p, i) => { for (let k = 0; k < p.len; k++) g[yardCell(p, pos[i] + k)] = i; });
    return g;
  };
  /** 車両 i が動ける範囲 [最小, 最大] */
  function yardRange(ps, pos, i, g = yardGrid(ps, pos)) {
    const p = ps[i];
    let lo = pos[i], hi = pos[i];
    while (lo > 0 && g[yardCell(p, lo - 1)] < 0) lo--;
    while (hi + p.len < YN && g[yardCell(p, hi + p.len)] < 0) hi++;
    return [lo, hi];
  }
  const yardDone = (ps, pos) => pos[0] === YN - ps[0].len;
  const yardKey = (pos) => pos.reduce((a, v) => a * 5 + v, 0);
  /** いまの位置からの最短手順 [{ i, to }]。出られない盤面なら null */
  function yardSolve(ps, start) {
    const seen = new Set([yardKey(start)]), q = [{ pos: start, from: null }];
    for (let h = 0; h < q.length; h++) {
      const cur = q[h];
      if (yardDone(ps, cur.pos)) {
        const out = [];
        for (let s = cur; s.from; s = s.from) out.unshift({ i: s.i, to: s.pos[s.i] });
        return out;
      }
      const g = yardGrid(ps, cur.pos);
      for (let i = 0; i < ps.length; i++) {
        const [lo, hi] = yardRange(ps, cur.pos, i, g);
        for (let to = lo; to <= hi; to++) {
          if (to === cur.pos[i]) continue;
          const pos = cur.pos.slice(); pos[i] = to;
          const key = yardKey(pos);
          if (!seen.has(key)) { seen.add(key); q.push({ pos, from: cur, i }); }
        }
      }
    }
    return null;
  }

  const api = { yardParse, yardGrid, yardRange, yardDone, yardKey, yardSolve, rng, turn, popcount, reach, makeRail, clue, clues, rowOf, colOf, solvable, PICS, makeLogic,
    newBoard, flips, moves, place, count, think, BOX, FOODS, newBento, stepBento, addFood };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window === 'undefined' ? globalThis : window);
