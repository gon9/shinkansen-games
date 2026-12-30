/* 画面と操作。ルールは logic.js 側にある。 */
{
  const L = window.Logic, YARD = window.YARD, $ = (id) => document.getElementById(id);
  const stage = $('stage'), panel = $('panel');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** 端末内セーブ。使えない環境でも、開いている間はメモリで動く */
  const mem = {};
  const load = (k, def) => { try { return JSON.parse(localStorage.getItem('skg.' + k)) ?? mem[k] ?? def; } catch { return mem[k] ?? def; } };
  const save = (k, v) => { mem[k] = v; try { localStorage.setItem('skg.' + k, JSON.stringify(v)); } catch { /* 保存できなくても遊べる */ } };

  function dialog(title, text, buttons) {
    $('dt').textContent = title; $('dp').textContent = text; $('db').replaceChildren();
    buttons.forEach(([label, fn], i) => {
      const b = document.createElement('button');
      b.textContent = label; if (!i) b.className = 'go';
      b.onclick = () => { $('dlg').hidden = true; fn?.(); };
      $('db').append(b);
    });
    $('dlg').hidden = false; $('db').firstChild.focus({ preventScroll: true });
  }
  /** 選択ボタンの並びを HTML にする */
  const picks = (name, opts, cur) => `<div class="row">${opts.map(([v, t]) => `<button data-${name}="${v}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div>`;
  const onPick = (name, fn) => panel.querySelectorAll(`[data-${name}]`).forEach((b) => { b.onclick = () => fn(+b.dataset[name]); });
  /** マス目の上のタッチ位置をマス番号にする */
  function cellAt(el, n, e) {
    const r = el.getBoundingClientRect(), x = Math.floor(((e.clientX - r.left) / r.width) * n), y = Math.floor(((e.clientY - r.top) / r.height) * n);
    return x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x;
  }

  /* ---------- せんろつなぎ ---------- */
  const rail = (() => {
    let st, svg, timer, held, raf, done;
    const E = [[50, 0], [100, 50], [50, 100], [0, 50]];
    function track(m) {
      const ds = [0, 1, 2, 3].filter((d) => m & (1 << d));
      if (ds.length === 2 && (ds[1] - ds[0]) !== 2) return `M${E[ds[0]]}Q50 50 ${E[ds[1]]}`;
      return ds.map((d) => `M50 50L${E[d]}`).join('');
    }
    function tile(i) {
      const { n, src, base } = st, d = track(base[i]), leaf = L.popcount(base[i]) === 1;
      const p = (w, c, x = '') => `<path d="${d}" fill="none" stroke-width="${w}" ${c} ${x}/>`;
      const mark = i === src
        ? '<circle class="st" cx="50" cy="50" r="27" stroke-width="5"/><path d="M36 60V46q0-10 14-10t14 10v14zM40 44h20v8H40z" fill="#0d56b0" fill-rule="evenodd"/>'
        : leaf ? '<rect class="st" x="29" y="40" width="42" height="28" rx="4" stroke-width="4"/><path d="M22 42L50 24L78 42Z" fill="#d8573f"/><path d="M45 52h10v16H45z" fill="#14304f"/>' : '';
      return `<svg class="t" x="${(i % n) * 100}" y="${((i / n) | 0) * 100}" width="100" height="100" viewBox="0 0 100 100"><rect class="bg" x="2" y="2" width="96" height="96" rx="8"/>
        <g class="spin">${p(34, 'stroke="#c9b48c"')}${p(26, 'stroke="#7a5638"', 'stroke-dasharray="5 8"')}${p(18, 'class="r"')}${p(11, 'stroke="#c9b48c"')}${p(11, 'stroke="#7a5638"', 'stroke-dasharray="5 8"')}</g>${mark}
        <path class="lock" d="M80 14h12v10H80zM82 14v-3q4-5 8 0v3" fill="#d8573f" stroke="#d8573f"/></svg>`;
    }
    const masks = () => st.base.map((m, i) => L.turn(m, st.rot[i]));
    function paint() {
      const r = L.reach(masks(), st.n, st.src);
      [...svg.children].forEach((t, i) => {
        if (!t.classList.contains('t')) return;
        t.querySelector('.spin').style.transform = `rotate(${st.rot[i] * 90}deg)`;
        t.classList.toggle('on', r.parent[i] >= 0); t.classList.toggle('locked', !!st.lock[i]);
      });
      $('rn').textContent = `${r.order.length} / ${st.n * st.n}`;
      return r;
    }
    function start(n, lv) { st = { ...L.makeRail(n, lv), lv, lock: {} }; keep(); draw(); }
    const keep = () => { save('rail' + st.n, st); save('railN', st.n); };
    function draw() {
      cancelAnimationFrame(raf); done = false;
      stage.innerHTML = `<svg class="rail" viewBox="0 0 ${st.n * 100} ${st.n * 100}">${st.base.map((_, i) => tile(i)).join('')}</svg>`;
      svg = stage.firstChild; size();
      panel.innerHTML = `<p>だい ${st.lv} くかん<br><span class="big" id="rn"></span><br>マス つながった</p>${picks('n', [[5, 'ちいさい'], [7, 'ふつう'], [9, 'おおきい']], st.n)}<button id="rs">べつの もんだい</button>`;
      onPick('n', (n) => { const s = load('rail' + n); s ? (st = s, save('railN', n), draw()) : start(n, 1); });
      $('rs').onclick = () => start(st.n, st.lv + 1);
      svg.onpointerdown = (e) => {
        const i = cellAt(svg, st.n, e);
        if (i < 0 || done) return;
        held = i; clearTimeout(timer);
        timer = setTimeout(() => { st.lock[i] = !st.lock[i]; held = -1; paint(); keep(); }, 450);
      };
      svg.onpointerup = (e) => {
        clearTimeout(timer);
        const i = cellAt(svg, st.n, e);
        if (done || i < 0 || i !== held || st.lock[i]) return;
        held = -1; st.rot[i]++; const r = paint(); keep();
        if (r.order.length === st.n * st.n) win(r);
      };
      svg.onpointercancel = () => clearTimeout(timer);
      const r = paint();
      if (r.order.length === st.n * st.n) win(r);
    }
    /** 始発から一番遠い駅まで電車を走らせてから、次へ */
    function win(r) {
      done = true;
      const n = st.n, path = [];
      for (let c = r.order[r.order.length - 1]; ; c = r.parent[c]) { path.unshift(c); if (c === st.src) break; }
      const pt = (c) => [(c % n) * 100 + 50, ((c / n) | 0) * 100 + 50];
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.innerHTML = '<rect x="-46" y="-17" width="92" height="34" rx="16" fill="#fff" stroke="#14304f" stroke-width="4"/><path d="M-42-4H42V5H-42Z" fill="#0d56b0"/><path d="M20-12Q38-8 38 0T20 12Z" fill="#14304f"/>';
      svg.append(g);
      const next = () => dialog('かいつう！', `だい ${st.lv} くかんが ぜんぶ つながりました。`, [['つぎの くかん', () => start(st.n, st.lv + 1)], ['ながめる']]);
      const t0 = performance.now(), dur = calm ? 1 : path.length * 170;
      const run = (t) => {
        const f = Math.max(0, Math.min(1, (t - t0) / dur)) * (path.length - 1), i = Math.min(f | 0, path.length - 2), a = pt(path[i]), b = pt(path[i + 1]), k = f - i;
        g.setAttribute('transform', `translate(${a[0] + (b[0] - a[0]) * k} ${a[1] + (b[1] - a[1]) * k}) rotate(${Math.atan2(b[1] - a[1], b[0] - a[0]) * 57.2958})`);
        if (t - t0 < dur) raf = requestAnimationFrame(run); else next();
      };
      raf = requestAnimationFrame(run);
    }
    function size() { const s = Math.min(stage.clientWidth, stage.clientHeight) - 24; svg.style.width = svg.style.height = s + 'px'; }
    return {
      name: 'せんろつなぎ', sub: 'まわして つなぐ パズル',
      help: 'マスを タップすると せんろが まわります。\nまんなかの えきから ぜんぶの マスを つなげたら かいつう！\n\nながおしすると マスを とめられます（もういちどで もどる）。',
      open() { const n = load('railN', 5), s = load('rail' + n); s ? (st = s, draw()) : start(n, 1); },
      size, close() { cancelAnimationFrame(raf); clearTimeout(timer); },
    };
  })();

  /* ---------- お絵かきロジック ---------- */
  const logic = (() => {
    let st, p, cl, box, cells, mode = 1, stroke = null, undo = [];
    const same = (a, b) => a.join() === b.join();
    const keep = () => { save('logic' + st.n, st); save('logicN', st.n); };
    const begin = (n, lv) => { st = { n, lv, g: Array(n * n).fill(-1) }; keep(); draw(); };
    function draw() {
      const n = st.n; undo = []; stroke = null;
      p = L.makeLogic(n, st.lv); cl = L.clues(p.g, n);
      const nums = (a) => a.map((v) => `<span>${v}</span>`).join('');
      let h = '<div class="corner"></div>' + cl.cols.map((c) => `<div class="cl v">${nums(c)}</div>`).join('');
      for (let y = 0; y < n; y++) {
        h += `<div class="cl h">${nums(cl.rows[y])}</div>`;
        for (let x = 0; x < n; x++) h += `<div class="c${x % 5 === 4 && x < n - 1 ? ' R' : ''}${y % 5 === 4 && y < n - 1 ? ' B' : ''}"></div>`;
      }
      stage.innerHTML = `<div class="logic">${h}</div>`;
      box = stage.firstChild; cells = [...box.querySelectorAll('.c')]; size();
      panel.innerHTML = `<p class="big">${st.lv + 1} もんめ</p>${picks('m', [[1, '■ ぬる'], [0, '× しるし']], mode)}
        <div class="row"><button id="lu">1つ もどす</button><button id="lc">まちがい さがし</button></div>
        ${picks('n', [[5, '5×5'], [10, '10×10'], [15, '15×15']], n)}<button id="ln">べつの もんだい</button>`;
      onPick('m', (m) => { mode = m; panel.querySelectorAll('[data-m]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.m === m)); });
      onPick('n', (v) => { const s = load('logic' + v); s ? (st = s, save('logicN', v), draw()) : begin(v, 0); });
      $('lu').onclick = () => { const u = undo.pop(); if (u && !box.classList.contains('done')) { st.g = u; paint(); keep(); } };
      $('ln').onclick = () => begin(n, st.lv + 1);
      $('lc').onclick = () => {
        const bad = st.g.reduce((a, v, i) => a + ((v === 1 && !p.g[i]) || (v === 0 && p.g[i] === 1)), 0);
        dialog(bad ? `まちがいが ${bad}こ` : 'まちがいなし！', bad ? 'なおしますか？ まちがいの マスだけ けします。' : 'その ちょうし！', bad
          ? [['なおす', () => { undo.push(st.g.slice()); st.g = st.g.map((v, i) => ((v === 1 && !p.g[i]) || (v === 0 && p.g[i] === 1) ? -1 : v)); paint(); keep(); }], ['じぶんで さがす']]
          : [['つづける']]);
      };
      box.onpointerdown = (e) => {
        const i = at(e);
        if (i < 0 || box.classList.contains('done') || stroke) return;
        box.setPointerCapture(e.pointerId);
        undo.push(st.g.slice());
        stroke = { id: e.pointerId, i, last: i, axis: 0, v: st.g[i] === mode ? -1 : mode, only: st.g[i] };
        put(i);
      };
      box.onpointermove = (e) => {
        if (!stroke || e.pointerId !== stroke.id) return;
        let i = at(e);
        if (i < 0 || i === stroke.last) return;
        // ゆれても はみ出さないよう、なぞる向きを たて・よこ どちらかに固定する
        let x = i % n, y = (i / n) | 0; const x0 = stroke.i % n, y0 = (stroke.i / n) | 0;
        if (!stroke.axis) stroke.axis = Math.abs(x - x0) >= Math.abs(y - y0) ? 1 : 2;
        if (stroke.axis === 1) y = y0; else x = x0;
        i = y * n + x;
        const step = stroke.axis === 1 ? Math.sign(i - stroke.last) : Math.sign(i - stroke.last) * n;
        for (let k = stroke.last; k !== i;) { k += step; put(k); }
        stroke.last = i;
      };
      box.onpointerup = box.onpointercancel = (e) => { if (stroke && e.pointerId === stroke.id) { stroke = null; keep(); check(); } };
      paint(); check();
    }
    /** なぞりで上書きするのは、最初のマスと同じ状態のマスだけ */
    function put(i) { if (st.g[i] === stroke.only) { st.g[i] = stroke.v; paint(); } }
    function at(e) {
      const a = cells[0].getBoundingClientRect(), b = cells[cells.length - 1].getBoundingClientRect(), n = st.n;
      const x = Math.floor(((e.clientX - a.left) / (b.right - a.left)) * n), y = Math.floor(((e.clientY - a.top) / (b.bottom - a.top)) * n);
      return x < 0 || y < 0 || x >= n || y >= n ? -1 : y * n + x;
    }
    const okLine = (a, i) => same(L.clue(a ? L.colOf(st.g, st.n, i) : L.rowOf(st.g, st.n, i)), (a ? cl.cols : cl.rows)[i]);
    function paint() {
      cells.forEach((c, i) => { c.classList.toggle('f', st.g[i] === 1); c.classList.toggle('x', st.g[i] === 0); });
      box.querySelectorAll('.cl.v').forEach((c, i) => c.classList.toggle('ok', okLine(1, i)));
      box.querySelectorAll('.cl.h').forEach((c, i) => c.classList.toggle('ok', okLine(0, i)));
    }
    function check() {
      if (box.classList.contains('done') || box.querySelectorAll('.cl.ok').length < st.n * 2) return;
      box.classList.add('done');
      const now = st;
      setTimeout(() => { if (st === now && box.isConnected) dialog(p.name, 'できあがり！', [['つぎの もんだい', () => begin(st.n, st.lv + 1)], ['えを みる']]); }, 700);
    }
    function size() {
      const n = st.n, rw = Math.max(...cl.rows.map((c) => c.length)), ch = Math.max(...cl.cols.map((c) => c.length));
      const c = Math.floor(Math.min((stage.clientWidth - 34 - n) / (n + rw * 0.62 + 0.3), (stage.clientHeight - 34 - n) / (n + ch * 0.62 + 0.3), 84));
      box.style.gridTemplateColumns = `${Math.round(c * (rw * 0.62 + 0.3))}px repeat(${n},${c}px)`;
      box.style.gridTemplateRows = `${Math.round(c * (ch * 0.62 + 0.3))}px repeat(${n},${c}px)`;
      box.style.fontSize = `${Math.min(26, c * 0.5)}px`;
    }
    return {
      name: 'おえかきロジック', sub: 'すうじの ヒントで えが でる',
      help: 'すうじは、その れつで つづけて ぬる マスの かず。\n「3 1」なら 3マス つづき、1マス いじょう あけて、1マスです。\n\nぬらない マスには × を つけると わかりやすい。ゆびで なぞると つづけて ぬれます。',
      open() { const n = load('logicN', 5), s = load('logic' + n); s ? (st = s, draw()) : begin(n, 0); },
      size, close() { stroke = null; },
    };
  })();

  /* ---------- リバーシ ---------- */
  const reversi = (() => {
    let st, timer, wrap;
    const fresh = (lv) => { st = { b: L.newBoard(), who: 1, lv, last: -1, hist: [] }; keep(); draw(); };
    const keep = () => save('reversi', st);
    const cpu = () => st.lv > 0 && st.who === 2;
    function draw() {
      clearTimeout(timer);
      const two = st.lv === 0;
      const sc = (w, cls) => `<div class="sc s${w} ${cls}"><span class="dot d${w}"></span><span>${two ? (w === 1 ? 'くろ' : 'しろ') : w === 1 ? 'あなた' : 'コンピューター'}</span><b></b></div>`;
      stage.innerHTML = `<div class="revwrap">${sc(2, two ? 'rot' : '')}<div class="rev">${st.b.map((_, i) => `<button aria-label="${(i >> 3) + 1}だんめ ${i % 8 + 1}れつめ"><i></i></button>`).join('')}</div>${sc(1, '')}</div>`;
      wrap = stage.firstChild;
      wrap.querySelectorAll('.rev button').forEach((b, i) => { b.onclick = () => { if (!cpu()) put(i); }; });
      panel.innerHTML = `${picks('l', [[1, 'やさしい'], [2, 'ふつう'], [3, 'つよい'], [0, '2人で']], st.lv)}<div class="row"><button id="ru">1つ もどす</button><button id="rr">さいしょから</button></div>`;
      onPick('l', (l) => ask(() => fresh(l)));
      $('rr').onclick = () => ask(() => fresh(st.lv));
      $('ru').onclick = () => {
        clearTimeout(timer);
        let h; do h = st.hist.pop(); while (h && st.lv && h.who !== 1);
        if (h) { st.b = h.b; st.who = h.who; st.last = h.last; keep(); }
        paint(); go();
      };
      size(); paint(); go();
    }
    const ask = (fn) => (st.hist.length && L.moves(st.b, st.who).length ? dialog('さいしょから？', 'いまの しょうぶは きえます。', [['はじめる', fn], ['やめる']]) : fn());
    function paint() {
      const can = cpu() ? [] : L.moves(st.b, st.who);
      wrap.querySelectorAll('.rev button').forEach((b, i) => { b.className = (st.b[i] ? 's' + st.b[i] : can.includes(i) ? 'can' : '') + (i === st.last ? ' last' : ''); });
      for (const w of [1, 2]) { const s = wrap.querySelector('.sc.s' + w); s.querySelector('b').textContent = L.count(st.b, w); s.classList.toggle('now', st.who === w); }
      $('ru').disabled = !st.hist.length;
    }
    function put(p) {
      if (p < 0 || !L.flips(st.b, p, st.who).length) return;
      st.hist.push({ b: st.b, who: st.who, last: st.last });
      st.b = L.place(st.b, p, st.who); st.last = p; st.who = 3 - st.who;
      keep(); paint(); go();
    }
    /** 手番の進行（終局・パス・CPU） */
    function go() {
      const me = L.moves(st.b, st.who).length, you = L.moves(st.b, 3 - st.who).length;
      if (!me && !you) {
        const a = L.count(st.b, 1), b = L.count(st.b, 2);
        const t = a === b ? 'ひきわけ' : st.lv ? (a > b ? 'あなたの かち！' : 'コンピューターの かち') : a > b ? 'くろの かち！' : 'しろの かち！';
        timer = setTimeout(() => dialog(t, `くろ ${a}　しろ ${b}`, [['もういちど', () => fresh(st.lv)], ['ばんを みる']]), 600);
      } else if (!me) {
        const name = st.lv ? (st.who === 1 ? 'あなた' : 'コンピューター') : st.who === 1 ? 'くろ' : 'しろ';
        timer = setTimeout(() => dialog('パス', `${name}は おける ところが ありません。`, [['つづける', () => { st.who = 3 - st.who; keep(); paint(); go(); }]]), 400);
      } else if (cpu()) timer = setTimeout(() => put(L.think(st.b, 2, st.lv)), 650);
    }
    function size() { const s = Math.min(stage.clientWidth - 24, stage.clientHeight - 144); wrap.querySelector('.rev').style.width = s + 'px'; }
    return {
      name: 'リバーシ', sub: 'ひとりでも 2人でも',
      help: 'あいての いしを はさむと じぶんの いろに なります。きいろい しるしが おける ところ。さいごに いしが おおい ほうが かち。\n\n「2人で」は iPadを あいだに おいて むかいあって あそべます。',
      open() { st = load('reversi'); st ? draw() : fresh(1); },
      size, close() { clearTimeout(timer); },
    };
  })();

  /* ---------- 駅弁マージ ---------- */
  /** 具を中心 (0,0) に描く。3番目以降は顔つき */
  function drawFood(c, k) {
    const r = L.FOODS[k].r;
    const disc = (R, col, x = 0, y = 0) => { c.fillStyle = col; c.beginPath(); c.arc(x, y, R, 0, 7); c.fill(); };
    const [base, shade] = [['#7ccb4b', '#5aa835'], ['#d63b4b', '#ab2438'], ['#f4ead2', '#dccba4'], ['#f0452f', '#c92e20'], ['#c98238', '#9d5f22'],
      ['#f3dfb8', '#d9bd86'], ['#ff9d1e', '#e57d08'], ['#d79a45', '#b1762a'], ['#ffffff', '#d9e3ec'], ['#7b4a2d', '#59321c']][k];
    disc(r, shade);
    c.save(); c.beginPath(); c.arc(0, 0, r, 0, 7); c.clip(); disc(r, base, -r * 0.08, -r * 0.1);
    if (k === 1) { c.strokeStyle = shade; c.lineWidth = 2; for (const a of [-0.5, 0.1, 0.6]) { c.beginPath(); c.arc(a * r, -r, r * 0.9, 1.1, 2); c.stroke(); } }
    if (k === 2) for (const [x, y, s] of [[-12, -10, 4], [9, -15, 3], [15, 2, 4], [-16, 8, 3], [2, 17, 4]]) disc(s, '#8b6a48', x, y);
    if (k === 4) { disc(r * 0.72, '#6d3512', 0, -r * 0.42); for (let i = 0; i < 7; i++) disc(2.4, '#6fb84a', -22 + i * 7.5, -24 + (i % 3) * 7); }
    if (k === 6) { c.fillStyle = '#e4f6ff'; c.beginPath(); c.ellipse(-8, -r * 0.8, r * 0.8, r * 0.34, -0.15, 0, 7); c.fill(); }
    if (k === 7) { c.fillStyle = shade; for (let i = 0; i < 46; i++) { const a = i * 2.4, d = r * Math.sqrt(i / 46); c.fillRect(Math.cos(a) * d, Math.sin(a) * d, 5, 3); } }
    if (k === 8) { c.fillStyle = '#1d2b2a'; c.fillRect(-r * 0.42, r * 0.42, r * 0.84, r); }
    if (k === 9) { disc(r * 0.84, '#fff6e2'); disc(20, '#ffb52e', -36, -46); disc(17, '#5f9b3f', 8, -58); disc(18, '#e8603c', 46, -36); disc(15, '#8a5a34', -64, -8); disc(13, '#f7d64a', 66, 6); }
    c.restore();
    if (k === 5) for (let i = 0; i < 8; i++) disc(6.5, '#a98a52', Math.cos(i * 0.785) * r * 0.72, Math.sin(i * 0.785) * r * 0.72);
    if (k === 3) { c.fillStyle = '#3f9a45'; c.beginPath(); for (let i = 0; i < 10; i++) { const a = i * 0.628, R = i % 2 ? 4 : 13; c.lineTo(Math.cos(a) * R, -r * 0.82 + Math.sin(a) * R * 0.6); } c.fill(); }
    const e = Math.max(3, r * 0.24), s = Math.max(1.6, r * 0.075), y = r * (k === 4 ? 0.48 : 0.1);
    disc(s, '#14304f', -e, y); disc(s, '#14304f', e, y);
    c.strokeStyle = '#14304f'; c.lineWidth = Math.max(1.3, r * 0.045); c.lineCap = 'round';
    c.beginPath(); c.arc(0, y + s * 0.6, e * 0.5, 0.3, 2.84); c.stroke();
  }
  const bento = (() => {
    const { w: BW, h: BH, line } = L.BOX, PAD = 14;
    let s, cv, c, raf, prev, acc, aim = BW / 2, cur, next, cool, pops, told, scale, drops, holding;
    const roll = () => (Math.random() * 4) | 0;
    const keep = () => save('bento', s.over ? null : { s, cur, next });
    function fresh() { s = L.newBento(); cur = roll(); next = roll(); keep(); ready(); }
    function ready() {
      cool = 0; pops = []; told = false; acc = 0; prev = 0; drops = 0; holding = false;
      stage.innerHTML = '<canvas aria-label="えきべんの はこ。ゆびを うごかして、はなすと おちます"></canvas>'; cv = stage.firstChild; c = cv.getContext('2d');
      panel.innerHTML = `<p>とくてん<br><span class="big" id="bs"></span><br>さいこう <span id="bh"></span></p><p>つぎ<br><canvas id="bn" width="120" height="120" style="width:60px;height:60px;margin:auto"></canvas></p><div class="evo" id="be"></div><button id="bz">さいしょから</button>`;
      $('be').innerHTML = L.FOODS.map((f) => `<canvas width="80" height="80" style="width:40px;height:40px" role="img" aria-label="${f.name}"></canvas>`).join('');
      [...$('be').children].forEach((e, k) => mini(e, k));
      $('bz').onclick = () => dialog('さいしょから？', 'いまの おべんとうは きえます。', [['はじめる', fresh], ['やめる']]);
      const move = (e) => { const r = cv.getBoundingClientRect(); aim = (e.clientX - r.left) / scale - PAD; };
      cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); holding = true; move(e); };
      cv.onpointermove = (e) => { if (holding || e.pointerType === 'mouse') move(e); };
      cv.onpointercancel = () => { holding = false; };
      cv.onpointerup = (e) => {
        if (!holding) return;
        holding = false; move(e);
        if (cool > 0 || s.over) return;
        L.addFood(s, cur, clampAim(), 46); cur = next; next = roll(); cool = 0.55; drops++;
        mini($('bn'), next); keep();
      };
      mini($('bn'), next); size(); score();
      cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    }
    const clampAim = () => { const r = L.FOODS[cur].r; return Math.max(r, Math.min(BW - r, aim)); };
    function mini(el, k) { const x = el.getContext('2d'), z = el.width / (L.FOODS[k].r * 2 + 4); x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, el.width, el.width); x.setTransform(z, 0, 0, z, el.width / 2, el.width / 2); drawFood(x, k); }
    function score() { const hi = Math.max(load('bentoHi', 0), s.score); save('bentoHi', hi); $('bs').textContent = s.score; $('bh').textContent = hi; }
    function loop(t) {
      raf = requestAnimationFrame(loop);
      const dt = prev ? Math.min(0.05, (t - prev) / 1000) : 0; prev = t;
      if (!$('dlg').hidden) return;
      cool -= dt; acc += dt;
      while (acc >= 1 / 120 && !s.over) {
        acc -= 1 / 120;
        const m = L.stepBento(s, 1 / 120);
        if (m.length) { for (const p of m) pops.push({ ...p, t: 0 }); score(); keep(); }
      }
      if (s.over) acc = 0;
      pops = pops.filter((p) => (p.t += dt) < 0.35);
      paint();
      if (s.over && !told) {
        told = true; keep();
        dialog('おべんとう かんせい！', `とくてん ${s.score}\nいちばん おおきい ぐ：${L.FOODS[Math.min(9, Math.max(s.best, ...s.balls.map((b) => b.k)))].name}`, [['もういちど', fresh], ['おべんとうを みる']]);
      }
    }
    function paint() {
      const d = cv.width / (BW + PAD * 2);
      c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, 500, 700);
      c.fillStyle = '#a3372c'; c.beginPath(); c.roundRect(0, line - 26, BW + PAD * 2, BH - line + 26 + PAD, 16); c.fill();
      c.fillStyle = '#fff1cf'; c.fillRect(PAD, line - 26, BW, BH - line + 26);
      c.fillStyle = '#f3dfae'; for (let y = line + 20; y < BH; y += 46) c.fillRect(PAD, y, BW, 3);
      c.translate(PAD, 0);
      c.strokeStyle = '#d8573f'; c.lineWidth = 3; c.setLineDash([10, 9]); c.beginPath(); c.moveTo(0, line); c.lineTo(BW, line); c.stroke(); c.setLineDash([]);
      if (!s.over) {
        const x = clampAim();
        c.fillStyle = '#14304f22'; c.fillRect(x - 2, 46, 4, BH - 46);
        if (cool <= 0.25) { c.save(); c.translate(x, 46); drawFood(c, cur); c.restore(); }
      }
      for (const b of s.balls) { c.save(); c.translate(b.x, b.y); c.rotate(b.a); drawFood(c, b.k); c.restore(); }
      for (const p of pops) { c.strokeStyle = '#ffd400'; c.globalAlpha = 1 - p.t / 0.35; c.lineWidth = 7; c.beginPath(); c.arc(p.x, p.y, L.FOODS[Math.min(9, p.k)].r * (1 + p.t), 0, 7); c.stroke(); c.globalAlpha = 1; }
    }
    function size() {
      scale = Math.min((stage.clientWidth - 16) / (BW + PAD * 2), (stage.clientHeight - 16) / (BH + PAD));
      const q = Math.min(2, devicePixelRatio || 1);
      cv.style.width = (BW + PAD * 2) * scale + 'px'; cv.style.height = (BH + PAD) * scale + 'px';
      cv.width = (BW + PAD * 2) * scale * q; cv.height = (BH + PAD) * scale * q;
    }
    return {
      name: 'えきべんマージ', sub: 'おなじ ぐを くっつける',
      help: 'ゆびを うごかして ばしょを きめ、はなすと ぐが おちます。\nおなじ ぐが くっつくと おおきい ぐに なります。めざせ かまめし！\n\nあかい てんせんより うえに たまると おしまい。',
      open() { const o = load('bento'); if (o) { ({ s, cur, next } = o); ready(); } else fresh(); },
      size, close() { cancelAnimationFrame(raf); if (!s.over) keep(); },
      hide() { if (!s.over) keep(); prev = 0; },
    };
  })();

  /* ---------- しゃりょうきち ---------- */
  const yard = (() => {
    const PACKS = ['むずかしい', 'げきむず', 'さいきょう'];
    const COLORS = ['#ef7d5a', '#5fae5b', '#e6a92e', '#a678c8', '#3fa9a0', '#d9688f', '#8c9a3c', '#b97a4a'];
    let st, ps, svg, cars, drag, busy, raf, timer;
    const keep = () => { save('yard' + st.k, st); save('yardK', st.k); };
    const min = () => YARD[st.k][st.lv][1];
    // 記録は盤面そのものに結びつける。問題を作り直しても、別の問題の記録と混ざらない
    const recs = () => load('yardRec', {});
    function begin(k, lv) { const s = YARD[k][lv][0]; st = { k, lv, s, pos: L.yardParse(s).pos, hist: [], hint: false }; keep(); draw(); }
    function resume(k) {
      const s = load('yard' + k);
      if (s && YARD[k][s.lv]?.[0] === s.s) { st = s; save('yardK', k); draw(); } else begin(k, 0);
    }
    function car(p, i) {
      const w = p.len * 100, mid = (x) => `<rect x="${x}" y="28" width="26" height="20" rx="5" fill="#17324f"/>`;
      const win = Array.from({ length: p.len * 2 - (i ? 0 : 1) }, (_, k) => mid(k * 46 + (i ? (w - p.len * 92 + 20) / 2 : 20))).join('');
      const body = i
        ? `<rect x="6" y="12" width="${w - 12}" height="76" rx="16" fill="${COLORS[(i - 1) % COLORS.length]}" stroke="#14304f" stroke-width="4"/>${win}<path d="M8 62H${w - 8}V72H8Z" fill="#fff" opacity=".85"/>`
        : `<path d="M22 12H120Q194 26 194 66Q194 88 172 88H22Q6 88 6 72V28Q6 12 22 12Z" fill="#fff" stroke="#14304f" stroke-width="4"/>${win}<path d="M146 30Q168 38 178 52H146Z" fill="#17324f"/><path d="M8 60H192L193 70H8Z" fill="#0d56b0"/><circle cx="176" cy="78" r="5" fill="#ffd400"/>`;
      return `<g class="car"><g ${p.v ? 'transform="translate(100 0) rotate(90)"' : ''}>${body}</g></g>`;
    }
    function put(i, at) { const p = ps[i]; cars[i].style.transform = p.v ? `translate(${p.line * 100}px,${at * 100}px)` : `translate(${at * 100}px,${p.line * 100}px)`; }
    function paint() {
      st.pos.forEach((v, i) => put(i, v));
      $('ym').textContent = st.hist.length;
      $('yu').disabled = $('yr').disabled = !st.hist.length;
    }
    function draw() {
      cancelAnimationFrame(raf); clearTimeout(timer); drag = null; busy = false;
      ps = L.yardParse(st.s).ps;
      const line = (d) => `<path d="${d}" stroke="#a79f8c" stroke-width="3"/>`;
      stage.innerHTML = `<svg class="yard" viewBox="-14 -14 690 628"><rect x="-14" y="-14" width="628" height="628" rx="18" fill="#5d6b78"/><path d="M600 200H676V300H600Z" fill="#c9c3b2"/><rect width="600" height="600" fill="#c9c3b2"/>
        ${[1, 2, 3, 4, 5].map((v) => line(`M${v * 100} 0V600`) + line(`M0 ${v * 100}H600`)).join('')}
        <path d="M0 232H676M0 268H676" stroke="#8c949c" stroke-width="6"/><path d="M622 228L650 250L622 272Z" fill="#ffd400" stroke="#14304f" stroke-width="4"/>${ps.map(car).join('')}</svg>`;
      svg = stage.firstChild; cars = [...svg.querySelectorAll('.car')]; size();
      const r = recs(), won = YARD[st.k].filter(([s]) => r[s]).length, best = r[st.s];
      panel.innerHTML = `<p>${st.lv + 1} もんめ${best ? (best.crown ? '　👑' : '　★') : ''}<br><span class="big"><span id="ym"></span> て</span><br>さいたん ${min()} て${best ? `<br>きろく ${best.m} て` : ''}</p>
        ${picks('k', PACKS.map((t, i) => [i, t]), st.k)}<button id="yl">もんだい ${won}／${YARD[st.k].length}</button>
        <div class="row"><button id="yu">1つ もどす</button><button id="yr">さいしょから</button></div><button id="yh">ヒント</button>`;
      onPick('k', resume);
      $('yl').onclick = choose;
      $('yu').onclick = () => { if (busy) return; const h = st.hist.pop(); if (h) { st.pos[h.i] = h.from; keep(); paint(); } };
      $('yr').onclick = () => begin(st.k, st.lv);
      $('yh').onclick = hint;
      cars.forEach((el, i) => {
        el.onpointerdown = (e) => {
          if (drag || busy) return;
          el.setPointerCapture(e.pointerId); el.classList.add('drag');
          const [lo, hi] = L.yardRange(ps, st.pos, i);
          drag = { id: e.pointerId, i, lo, hi, at: st.pos[i], c: ps[i].v ? e.clientY : e.clientX };
        };
        el.onpointermove = (e) => {
          if (!drag || drag.id !== e.pointerId) return;
          const d = ((ps[i].v ? e.clientY : e.clientX) - drag.c) / (svg.getBoundingClientRect().width / 690) / 100;
          drag.at = Math.max(drag.lo, Math.min(drag.hi, st.pos[i] + d)); put(i, drag.at);
        };
        el.onpointerup = el.onpointercancel = (e) => {
          if (!drag || drag.id !== e.pointerId) return;
          const to = e.type === 'pointerup' ? Math.round(drag.at) : st.pos[i];
          drag = null; el.classList.remove('drag'); move(i, to);
        };
      });
      paint();
      if (L.yardDone(ps, st.pos)) win();
    }
    /** 同じ車両を続けて動かしたぶんは1手にまとめ、元の場所に戻したら0手にする */
    function move(i, to) {
      if (to !== st.pos[i]) {
        const last = st.hist[st.hist.length - 1];
        if (!last || last.i !== i) st.hist.push({ i, from: st.pos[i] });
        else if (last.from === to) st.hist.pop();
        st.pos[i] = to; keep();
      }
      paint();
      if (L.yardDone(ps, st.pos)) win();
    }
    function hint() {
      if (busy || drag) return;
      const next = L.yardSolve(ps, st.pos)[0];
      st.hint = true; move(next.i, next.to);
    }
    function choose() {
      const r = recs();
      dialog(PACKS[st.k], '★ クリア　👑 ヒントなしで さいたん', [['とじる'], ...YARD[st.k].map(([s], i) => [`${i + 1}${r[s] ? (r[s].crown ? '👑' : '★') : ''}`, () => begin(st.k, i)])]);
    }
    function win() {
      busy = true;
      const m = st.hist.length, r = recs(), old = r[st.s], crown = !st.hint && m === min();
      r[st.s] = { m: Math.min(m, old?.m ?? Infinity), crown: crown || !!old?.crown };
      save('yardRec', r);
      timer = setTimeout(() => { cars[0].classList.add('out'); put(0, 7); }, calm ? 0 : 180);
      const { k, lv } = st, last = lv + 1 >= YARD[k].length, lastPack = k + 1 >= PACKS.length;
      const go = last ? (lastPack ? ['もんだいを えらぶ', choose] : ['つぎの むずかしさ', () => resume(k + 1)]) : ['つぎの もんだい', () => begin(k, lv + 1)];
      raf = requestAnimationFrame(function wait(t) {
        wait.t0 ??= t;
        if (t - wait.t0 < (calm ? 1 : 1000)) { raf = requestAnimationFrame(wait); return; }
        dialog(crown ? 'かんぺき！ 👑' : 'しゅっぱつ！', `${m} てで でられました。（さいたん ${min()} て）${st.hint ? '\nヒントを つかいました。' : ''}`, [go, ['もういちど', () => begin(k, lv)]]);
      });
    }
    function size() { const w = Math.min(stage.clientWidth - 16, (stage.clientHeight - 16) * (690 / 628)); svg.style.width = w + 'px'; svg.style.height = (w * 628) / 690 + 'px'; }
    return {
      name: 'しゃりょうきち', sub: 'さいきょうの むずかしさ！ 120もん',
      help: 'しろい しんかんせんを みぎの でぐちから だそう。\nでんしゃは ゆびで ひっぱると、まえと うしろにだけ うごきます。\n\nとても むずかしい パズルです。こまったら「ヒント」で 1て すすみます。\nヒントなしの さいたんで 👑 が もらえます。とちゅうでも じどうで ほぞんされます。',
      open() { resume(load('yardK', 0)); },
      size, close() { cancelAnimationFrame(raf); clearTimeout(timer); drag = null; },
    };
  })();

  /* ---------- ホームと画面の切りかえ ---------- */
  const games = { rail, logic, reversi, bento, yard };
  const food = (k, x, y, z) => ({ k, x, y, z });
  const heart = '.##.##.|#######|#######|.#####.|..###..|...#...'.split('|');
  const art = {
    rail: '<rect width="200" height="150" fill="#a9d977"/><g fill="none"><path id="tk" d="M-10 112H60Q100 112 100 72V-10M100 72Q100 112 140 112H210" stroke="#c9b48c" stroke-width="34"/><path d="M-10 112H60Q100 112 100 72V-10M100 72Q100 112 140 112H210" stroke="#7a5638" stroke-width="26" stroke-dasharray="5 8"/><path d="M-10 112H60Q100 112 100 72V-10M100 72Q100 112 140 112H210" stroke="#0d56b0" stroke-width="17"/><path d="M-10 112H60Q100 112 100 72V-10M100 72Q100 112 140 112H210" stroke="#c9b48c" stroke-width="10"/></g><path d="M136 34h42v30h-42z" fill="#fff"/><path d="M128 36l29-20 29 20z" fill="#d8573f"/><path d="M151 46h12v18h-12z" fill="#14304f"/><rect x="6" y="97" width="66" height="28" rx="13" fill="#fff" stroke="#14304f" stroke-width="3"/><path d="M8 108h62v7H8z" fill="#0d56b0"/>',
    logic: '<rect width="200" height="150" fill="#cfe5f5"/>' + heart.map((r, y) => [...r].map((v, x) => `<rect x="${31 + x * 20}" y="${16 + y * 20}" width="18" height="18" fill="${v === '#' ? '#0d56b0' : '#fff'}"/>`).join('')).join(''),
    reversi: '<rect width="200" height="150" fill="#3b8edb"/><path d="M50-1V151M100-1V151M150-1V151M-1 50H201M-1 100H201" stroke="#0b3f82" stroke-width="3"/>' + [[75, 25, 1], [75, 75, 1], [125, 75, 2], [75, 125, 2], [125, 125, 1], [25, 75, 2], [125, 25, 2]].map(([x, y, w]) => `<circle cx="${x}" cy="${y + 3}" r="20" fill="#0b3f82"/><circle cx="${x}" cy="${y}" r="20" fill="${w === 1 ? '#13263d' : '#fff'}"/>`).join('') + '<circle cx="175" cy="75" r="7" fill="#ffd400"/>',
    bento: null,
    yard: '<rect width="200" height="150" fill="#c9c3b2"/><path d="M50 0V150M100 0V150M150 0V150M0 50H200M0 100H200" stroke="#a79f8c" stroke-width="2"/><g stroke="#14304f" stroke-width="3"><rect x="4" y="6" width="92" height="38" rx="9" fill="#5fae5b"/><rect x="106" y="4" width="38" height="92" rx="9" fill="#ef7d5a"/><rect x="156" y="54" width="38" height="92" rx="9" fill="#e6a92e"/><rect x="4" y="106" width="142" height="38" rx="9" fill="#a678c8"/><path d="M12 56H60Q96 63 96 82Q96 94 86 94H12Q4 94 4 86V64Q4 56 12 56Z" fill="#fff"/></g><path d="M6 78H95V84H6Z" fill="#0d56b0"/><g fill="#17324f"><path d="M14 62h12v10H14zM34 62h12v10H34zM70 64Q82 68 87 75H70Z"/><path d="M12 16h14v10H12zM36 16h14v10H36zM60 16h14v10H60zM12 116h14v10H12zM40 116h14v10H40zM68 116h14v10H68zM96 116h14v10H96zM118 14h14v14h-14zM118 42h14v14h-14zM118 70h14v14h-14zM168 64h14v14h-14zM168 92h14v14h-14zM168 120h14v14h-14z"/></g>',
  };
  $('windows').innerHTML = Object.entries(games).map(([id, g]) => `<button data-go="${id}">${art[id] ? `<svg viewBox="0 0 200 150" aria-hidden="true">${art[id]}</svg>` : '<svg viewBox="0 0 200 150" aria-hidden="true"><image id="bi" width="200" height="150"/></svg>'}<b>${g.name}</b><small>${g.sub}</small></button>`).join('');
  { // 駅弁の窓は、ゲームと同じ絵を使う
    const k = document.createElement('canvas'); k.width = 600; k.height = 450;
    const x = k.getContext('2d'); x.scale(3, 3); x.fillStyle = '#fff1cf'; x.fillRect(0, 0, 200, 150);
    for (const f of [food(8, 52, 92, 0.62), food(6, 128, 104, 0.72), food(3, 178, 122, 0.8), food(5, 172, 66, 0.66), food(4, 108, 40, 0.7), food(1, 143, 28, 0.8)]) { x.save(); x.translate(f.x, f.y); x.scale(f.z, f.z); drawFood(x, f.k); x.restore(); }
    $('bi').setAttribute('href', k.toDataURL());
  }
  let now = null;
  function route() {
    const id = location.hash.slice(1), g = Object.hasOwn(games, id) ? games[id] : null;
    if (now) now.close();
    $('dlg').hidden = true; now = g;
    $('home').hidden = !!g; $('game').hidden = !g;
    if (!g) return;
    $('title').textContent = g.name; g.open();
    if (!load('seen.' + id)) { save('seen.' + id, 1); showHelp(); }
  }
  const showHelp = () => dialog(now.name, now.help, [['あそぶ']]);
  document.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { location.hash = b.dataset.go; }; });
  $('back').onclick = () => { location.hash = ''; };
  $('help').onclick = showHelp;
  addEventListener('hashchange', route);
  const watch = new ResizeObserver(() => { if (now && stage.firstChild) now.size(); });
  watch.observe(stage);
  document.addEventListener('visibilitychange', () => { if (document.hidden) now?.hide?.(); });
  addEventListener('pagehide', () => now?.hide?.());
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  route();

  /* 圏外で起動できるのは、Service Worker が全ファイルを保存し終えたときだけ */
  const net = (t) => { $('net').textContent = t; };
  net('この画面を とじなければ、トンネルでも あそべます。');
  if ('serviceWorker' in navigator && isSecureContext) {
    navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready)
      .then(() => net('ほぞん ずみ。電波が なくても ひらけます。')).catch(() => { /* 使えない場所では上の案内のまま */ });
  }
}
