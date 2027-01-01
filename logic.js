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

  /* ---------- マインスイーパー ---------- */
  const around = (n) => Array.from({ length: n * n }, (_, i) => {
    const o = [], x = i % n, y = (i / n) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const a = x + dx, b = y + dy;
      if ((dx || dy) && a >= 0 && b >= 0 && a < n && b < n) o.push(b * n + a);
    }
    return o;
  });
  const mineNums = (mines, nb) => nb.map((o) => o.reduce((a, j) => a + mines[j], 0));
  /** i を開く。まわりに爆弾がなければ続けて開く。open を書きかえる */
  function mineOpen(open, nums, nb, i) {
    const q = [i];
    while (q.length) {
      const c = q.pop();
      if (open[c]) continue;
      open[c] = 1;
      if (!nums[c]) q.push(...nb[c]);
    }
  }
  /** first から始めて、あてずっぽうなしで全部開けられるか */
  function mineSolvable(mines, nb, first) {
    const N = mines.length, nums = mineNums(mines, nb), open = Array(N).fill(0), mark = Array(N).fill(0);
    const total = mines.reduce((a, b) => a + b, 0);
    mineOpen(open, nums, nb, first);
    for (;;) {
      let moved = false;
      const decide = (cells, bombs) => {
        if (bombs !== 0 && bombs !== cells.length) return;
        for (const c of cells) { if (bombs) mark[c] = 1; else mineOpen(open, nums, nb, c); moved = true; }
      };
      const rule = (i) => {
        const u = nb[i].filter((j) => !open[j] && !mark[j]);
        return { u, r: nums[i] - nb[i].reduce((a, j) => a + mark[j], 0) };
      };
      for (let i = 0; i < N; i++) if (open[i] && nums[i]) { const { u, r } = rule(i); if (u.length) decide(u, r); }
      if (moved) continue;
      const rest = [];
      for (let i = 0; i < N; i++) if (!open[i] && !mark[i]) rest.push(i);
      if (!rest.length) return true;
      decide(rest, total - mark.reduce((a, b) => a + b, 0));
      if (moved) continue;
      // 2つの数字を見くらべる（片方のマスがもう片方に全部ふくまれるとき、差の部分が決まる）
      const rs = new Map();
      for (const c of rest) for (const j of nb[c]) if (open[j] && !rs.has(j)) rs.set(j, rule(j));
      search: for (const [, a] of rs) {
        const near = new Set(nb[a.u[0]].filter((j) => rs.has(j)));
        for (const j of near) {
          const b = rs.get(j);
          if (b.u.length <= a.u.length || !a.u.every((c) => b.u.includes(c))) continue;
          decide(b.u.filter((c) => !a.u.includes(c)), b.r - a.r);
          if (moved) break search;
        }
      }
      if (!moved) return false;
    }
  }
  /** 最初に開けたマスのまわりは安全で、推理だけで解ける配置を作る。見つからなければ fair: false */
  function makeMines(n, count, first, rand = Math.random, tries = 3000) {
    const nb = around(n), free = new Set([first, ...nb[first]]);
    const cells = Array.from({ length: n * n }, (_, i) => i).filter((i) => !free.has(i));
    for (let t = 1; ; t++) {
      const mines = Array(n * n).fill(0);
      for (let k = 0; k < count; k++) {
        const j = k + ((rand() * (cells.length - k)) | 0);
        [cells[k], cells[j]] = [cells[j], cells[k]];
        mines[cells[k]] = 1;
      }
      const fair = mineSolvable(mines, nb, first);
      if (fair || t >= tries) return { mines, fair, t };
    }
  }

  /* ---------- コマバトル ---------- */
  // 中心が (0,0)、半径 R のすりばち。ふちの3か所が切れていて、勢いよく当たると場外になる
  const KOMA = { R: 300, r: 46, gaps: [-Math.PI / 2, Math.PI / 6, (Math.PI * 5) / 6], gap: 0.24, fever: 10 };
  // ひっさつはタイプごとに違う
  const KSPECIAL = ['れんぞく アタック', 'メテオ クラッシュ', 'ショック ウェーブ', 'トルネード'];
  const KTYPES = [
    { name: 'バランス', atk: 1.02, def: 1.02, sta: 1.02, spd: 1 },
    { name: 'こうげき', atk: 1.13, def: 0.97, sta: 0.94, spd: 1.12 },
    { name: 'ぼうぎょ', atk: 0.93, def: 1.15, sta: 1, spd: 0.92 },
    { name: 'じきゅう', atk: 0.92, def: 0.97, sta: 1.2, spd: 0.97 },
  ];
  const RIVALS = [['そよかぜ', 0], ['こいし', 2], ['くるりん', 3], ['いなずま', 1], ['てっぺき', 2], ['つむじ', 3], ['かざん', 1], ['ふぶき', 0], ['りゅうじん', 1], ['だいおう', 0]]
    .map(([name, type], i) => ({ name, type, pow: 0.8 + i * 0.035, skill: 0.1 + i * 0.1 }));
  /** power は発射のうまさ 0〜1、pow は強さの倍率 */
  function komaTop(type, side, power, pow = 1) {
    const k = KTYPES[type];
    return { type, atk: k.atk * pow, def: k.def * pow, sta: k.sta * pow, spd: k.spd, x: side * 170, y: -side * 60, vx: -side * 60, vy: side * (180 + 160 * power), s: 70 + 30 * power, g: 0, dash: 0, again: 0, storm: 0, a: 0, gone: null };
  }
  /** コマが1つになるまで戦う。gone には消えた理由（'stop' 回転切れ / 'out' 場外）が入る */
  const newKoma = (...t) => ({ t, time: 0, end: null, fx: [] }); // fx は画面に見せる ひっさつ の記録
  /** 3人用の置き場所。画面の下・右上・左上に、出口と出口のあいだへ1人ずつ */
  const KSEATS = [Math.PI / 2, -Math.PI / 6, (-Math.PI * 5) / 6];
  function komaSeat(type, seat, power, pow = 1) {
    const p = komaTop(type, 1, power, pow), a = KSEATS[seat], v = 180 + 160 * power;
    return Object.assign(p, { x: Math.cos(a) * 180, y: Math.sin(a) * 180, vx: -Math.sin(a) * v - Math.cos(a) * 60, vy: Math.cos(a) * v - Math.sin(a) * 60 });
  }
  /** i から一番近い、まだ回っている相手。jitter で距離をぼかすと、同じ相手ばかり狙わなくなる */
  function komaFoe(b, i, jitter = () => 1) {
    const p = b.t[i];
    let best = null, bd = Infinity;
    b.t.forEach((q, j) => { const d = Math.hypot(q.x - p.x, q.y - p.y) * jitter(); if (j !== i && !q.gone && d < bd) { bd = d; best = q; } });
    return best;
  }
  /** want は各コマの行きたい場所（なければ null）。当たった場所の配列を返す */
  function stepKoma(b, want, dt) {
    const hits = [], { R, r } = KOMA;
    if (b.end) return hits;
    b.time += dt;
    // 長引いたら回転が早く落ちるので、必ず決着する
    const tired = 1 + Math.max(0, b.time - 35) / 10, hot = b.time > KOMA.fever ? 1.3 : 1;
    b.t.forEach((p, i) => {
      if (p.gone) return;
      const w = want[i], f = p.s / 100;
      let ax = -p.x * 2.4 - p.y * 2.2 * f, ay = -p.y * 2.4 + p.x * 2.2 * f;
      if (p.again > 0 && (p.again -= dt) <= 0) komaRush(b, i, 780);
      if (p.storm > 0) {
        p.storm -= dt;
        for (const q of b.t) if (q !== p && !q.gone) { // まわりの相手を巻きこんで、回転を吸いとる
          const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 1;
          if (d < 230) { q.vx += ((dx * 0.5 - dy) / d) * 900 * dt; q.vy += ((dy * 0.5 + dx) / d) * 900 * dt; q.s -= 3 * dt; p.s = Math.min(100, p.s + 1.7 * dt); }
        }
      }
      if (w && p.dash <= 0) {
        const dx = w.x - p.x, dy = w.y - p.y, d = Math.hypot(dx, dy) || 1, k = (1150 * hot * p.spd * (0.45 + 0.55 * f) * Math.min(1, d / 70)) / d;
        ax += dx * k; ay += dy * k;
      }
      const drag = Math.exp(-(p.dash > 0 ? 0.2 : 0.95) * dt);
      p.vx = (p.vx + ax * dt) * drag; p.vy = (p.vy + ay * dt) * drag;
      p.x += p.vx * dt; p.y += p.vy * dt;
      p.dash = Math.max(0, p.dash - dt); p.g = Math.min(100, p.g + 6 * dt);
      p.s -= ((w ? 2.9 : 2.4) * tired * dt) / p.sta;
      p.a += (6 + p.s * 0.35) * dt;
      const d = Math.hypot(p.x, p.y);
      if (d > R - r) {
        const nx = p.x / d, ny = p.y / d, v = p.vx * nx + p.vy * ny, at = Math.atan2(ny, nx);
        const open = KOMA.gaps.some((g) => Math.abs(Math.atan2(Math.sin(at - g), Math.cos(at - g))) < KOMA.gap);
        if (open && (v > 330 || d > R)) { if (d > R + r) p.gone = 'out'; } else {
          p.x = nx * (R - r); p.y = ny * (R - r);
          if (v > 0) { p.vx -= 1.7 * v * nx; p.vy -= 1.7 * v * ny; if (v > 80) p.s -= v * 0.002; }
        }
      }
    });
    for (let i = 0; i < b.t.length; i++) for (let j = i + 1; j < b.t.length; j++) if (!b.t[i].gone && !b.t[j].gone) bump(b.t[i], b.t[j], hits, b.time > KOMA.fever ? 1.3 : 1);
    for (const t of b.t) { t.s = Math.max(0, t.s); if (!t.gone && t.s <= 0) t.gone = 'stop'; }
    const left = b.t.flatMap((t, i) => (t.gone ? [] : [i]));
    if (left.length <= 1) b.end = { win: left.length ? left[0] : -1, out: b.t.some((t) => t.gone === 'out') };
    return hits;
  }
  function bump(p, q, hits, hot) {
    const { r } = KOMA;
    let dx = q.x - p.x, dy = q.y - p.y;
    const d = Math.hypot(dx, dy) || 0.01;
    if (d < r * 2) {
      dx /= d; dy /= d;
      const o = (r * 2 - d) / 2, u = Math.max(0, (p.vx - q.vx) * dx + (p.vy - q.vy) * dy);
      p.x -= dx * o; p.y -= dy * o; q.x += dx * o; q.y += dy * o;
      if (u > 5) {
        const pow = (t) => t.atk * (t.dash > 0 ? (t.type === 1 ? 1.8 : 1.6) : 1), pa = pow(p), qa = pow(q), kick = (80 + u * 0.72) * hot;
        const kp = (kick * qa) / p.def, kq = (kick * pa) / q.def;
        // 横にも少しはじいて、同じ場所での押し合いを防ぐ
        p.vx += -dx * kp - dy * kp * 0.35; p.vy += -dy * kp + dx * kp * 0.35;
        q.vx += dx * kq + dy * kq * 0.35; q.vy += dy * kq - dx * kq * 0.35;
        p.s -= ((0.2 + u * 0.004) * qa) / p.def; q.s -= ((0.2 + u * 0.004) * pa) / q.def;
        p.g = Math.min(100, p.g + 4 + u * 0.02); q.g = Math.min(100, q.g + 4 + u * 0.02);
        p.dash = q.dash = 0;
        hits.push({ x: p.x + dx * r, y: p.y + dy * r, u });
      }
    }
  }
  /** 一番近い相手へ突進する */
  function komaRush(b, i, v) {
    const p = b.t[i], q = komaFoe(b, i);
    if (!q) return;
    const dx = q.x + q.vx * 0.12 - p.x, dy = q.y + q.vy * 0.12 - p.y, d = Math.hypot(dx, dy) || 1;
    p.dash = 0.6; p.vx = (dx / d) * v; p.vy = (dy / d) * v;
  }
  /** ひっさつ。ゲージがいっぱいのときだけ出る */
  function komaDash(b, i) {
    const p = b.t[i];
    if (p.g < 100 || b.end || p.gone || !komaFoe(b, i)) return false;
    p.g = 0;
    if (p.type === 0) { komaRush(b, i, 820); p.again = 0.75; }
    if (p.type === 1) komaRush(b, i, 1080);
    if (p.type === 2) for (const q of b.t) if (q !== p && !q.gone) {
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, f = Math.max(0, 1 - d / 420);
      q.vx += (dx / d) * f * 1050; q.vy += (dy / d) * f * 1050; q.s -= (f * 15 * p.atk) / q.def;
    }
    if (p.type === 3) p.storm = 2.5;
    b.fx.push({ i, type: p.type, x: p.x, y: p.y });
    return true;
  }
  /** コンピューターの行き先。skill が低いほど、ぼんやりしている時間が長い */
  function komaThink(b, i, skill, rand = Math.random) {
    const p = b.t[i], q = komaFoe(b, i, b.t.length > 2 ? () => 0.7 + rand() * 0.6 : undefined);
    if (!q || p.gone) return null;
    const near = p.type < 2 || Math.hypot(q.x - p.x, q.y - p.y) < 200;
    if (p.g >= 100 && near && rand() < 0.02 + skill * 0.15) komaDash(b, i);
    if (rand() > 0.25 + skill * 0.75) return rand() < 0.5 ? null : { x: (rand() - 0.5) * 300, y: (rand() - 0.5) * 300 };
    // 真ん中がわに回りこんでから、相手を外へ押す
    const lead = 0.12 + skill * 0.1, k = Math.hypot(p.x, p.y) > Math.hypot(q.x, q.y) + 30 ? 0.35 : 1;
    return { x: (q.x + q.vx * lead) * k, y: (q.y + q.vy * lead) * k };
  }

  // 光は x の小さい側から進む。同じ列の積み木は影が重なる。
  function shadowProfile(rows) {
    return rows[0].map((_, y) => Math.max(...rows.map(row => row[y])));
  }
  function shadowPuzzle(level, easy) {
    const rand = rng(level * 131 + (easy ? 1 : 0));
    const pick = n => Math.floor(rand() * n);
    const intro = easy ? [[[2, 1]], [[1, 2]], [[1, 2, 1]], [[2, 1], [1, 2]]]
      : [[[2, 1, 1], [1, 1, 2]], [[1, 2, 1], [2, 1, 1]]];
    const width = easy ? 3 : level < 6 ? 3 : 4;
    const rows = intro[level - 1] || Array.from({ length: easy || level < 6 ? 2 : 3 },
      () => Array(width).fill(0));
    if (level > intro.length) {
      for (let y = 0; y < width; y++) {
        const high = 1 + pick(easy ? 2 : 3);
        rows[0][y] = 1;
        const x = pick(rows.length);
        if (x === 2) rows[1][y] = 1;
        rows[x][y] = high;
        if (!easy && rand() < .5) rows[1][y] ||= 1;
      }
    }
    const answer = shadowProfile(rows);
    const choices = [answer];
    const start = pick(answer.length);
    for (let i = 0; i < (easy ? 1 : 2); i++) {
      const other = answer.slice(), y = (start + i) % other.length;
      other[y] += other[y] === 1 ? 1 : -1;
      choices.push(other);
    }
    const correct = pick(choices.length);
    [choices[0], choices[correct]] = [choices[correct], choices[0]];
    return { rows, choices, correct };
  }

  /* ---------- 風船100％ ---------- */
  const balloonRadius = 124, mushroomRadius = 56;
  const balloonIntroTime = 1900;
  function balloonIntro(elapsed) {
    const progress = Math.max(0, Math.min(1, (elapsed - 500) / (balloonIntroTime - 500)));
    const radius = balloonRadius * progress * (2 - progress);
    return { radius, gap: radius - mushroomRadius, intro: true, blowing: progress > 0 && progress < 1 };
  }
  function balloonName(name) {
    return name.trim().replace(/(?:\s*[1１][0０][0０][%％])+$/, '').trim();
  }
  function balloonPlayers(saved) {
    const players = new Map();
    for (const p of saved) {
      const name = balloonName(p.name) || p.name;
      const current = players.get(name);
      if (!current || (p.best !== null && (current.best === null || p.best > current.best))) {
        players.set(name, { name, best: p.best });
      }
    }
    return [...players.values()];
  }
  function newBalloon(rand = Math.random) {
    return { duration: 3800 + rand() * 2400, burstAt: 0.2 + rand() * 0.53, burstSize: 0.08 + rand() * 0.09 };
  }
  // 途中の「プスッ」だけ速くなる。描画間隔にかかわらず同じ時刻なら同じ大きさ。
  function balloonAt(round, elapsed) {
    const time = Math.max(0, Math.min(1, elapsed / round.duration));
    const burst = Math.max(0, Math.min(1, (time - round.burstAt) / 0.05));
    const progress = time * (1 - round.burstSize) + burst * round.burstSize;
    const gap = (balloonRadius - mushroomRadius) * (1 - progress);
    return { gap, radius: mushroomRadius + gap, out: time >= 1, puff: time >= round.burstAt && time < round.burstAt + 0.08,
      score: time >= 1 ? 0 : Math.min(100, 1 + Math.floor(100 * progress)) };
  }
  function balloonRanking(players) {
    const sorted = players.filter((p) => p.best !== null).sort((a, b) => b.best - a.best);
    return sorted.slice(0, 10).map((p) => ({ ...p, rank: sorted.findIndex((q) => q.best === p.best) + 1 }));
  }

  const api = { balloonRadius, mushroomRadius, balloonIntroTime, balloonIntro, balloonName, balloonPlayers, newBalloon, balloonAt, balloonRanking,
    shadowProfile, shadowPuzzle, around, mineNums, mineOpen, mineSolvable, makeMines, KOMA, KTYPES, KSPECIAL, RIVALS, komaTop, KSEATS, komaSeat, newKoma, stepKoma, komaDash, komaThink, yardParse, yardGrid, yardRange, yardDone, yardKey, yardSolve, rng, turn, popcount, reach, makeRail, clue, clues, rowOf, colOf, solvable, PICS, makeLogic,
    newBoard, flips, moves, place, count, think, BOX, FOODS, newBento, stepBento, addFood };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Logic = api;
})(typeof window === 'undefined' ? globalThis : window);
