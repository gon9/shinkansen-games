/* 画面と操作。ルールは logic.js 側にある。 */
{
  const L = window.Logic, $ = (id) => document.getElementById(id);
  const stage = $('stage'), panel = $('panel');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /** 端末内セーブ。使えない環境でも、開いている間はメモリで動く */
  const mem = {};
  let easy = false;
  const load = (k, def) => { if (easy && k !== 'mode') k = 'easy.' + k; try { return JSON.parse(localStorage.getItem('skg.' + k)) ?? mem[k] ?? def; } catch { return mem[k] ?? def; } };
  const save = (k, v) => { if (easy && k !== 'mode') k = 'easy.' + k; mem[k] = v; try { localStorage.setItem('skg.' + k, JSON.stringify(v)); } catch { /* 保存できなくても遊べる */ } };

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

  /* 生成した画像。読めないときは、手描きの絵のままで遊べる */
  easy = load('mode', false);
  function updateMode() {
    $('easy').setAttribute('aria-pressed', easy);
    $('easy').textContent = 'かんたんモード　' + (easy ? 'オン' : 'オフ');
  }
  $('easy').onclick = () => {
    easy = !easy;
    save('mode', easy);
    updateMode();
  };
  updateMode();

  const IMG = {}, ART = ['balloon-0', 'balloon-1', 'balloon-2', 'koma-0', 'koma-1', 'koma-2', 'koma-3', ...L.FOODS.map((_, k) => 'food-' + k), 'train-0', 'train-2', 'train-3'];
  let artLeft = ART.length;
  for (const n of ART) {
    const e = new Image(), done = () => { if (!--artLeft) { thumbs(); now?.art?.(); } };
    e.onload = () => { if (n[0] === 'k') IMG[n + 'b'] = spinBlur(e); IMG[n] = e; done(); };
    e.onerror = done;
    e.src = `img/${n}.png`;
  }
  /** 電車の画像を色ちがいにする。明るさの模様は残す。結果は使いまわす */
  const painted = {};
  function train(len, color) {
    const e = IMG['train-' + (color ? len : 0)], id = len + (color || '');
    if (!e || painted[id]) return painted[id];
    const k = document.createElement('canvas'), x = k.getContext('2d');
    k.width = e.width; k.height = e.height; x.drawImage(e, 0, 0);
    if (color) {
      x.globalCompositeOperation = 'overlay'; x.fillStyle = color; x.fillRect(0, 0, k.width, k.height);
      x.globalCompositeOperation = 'color'; x.globalAlpha = 0.55; x.fillRect(0, 0, k.width, k.height);
      x.globalAlpha = 1; x.globalCompositeOperation = 'destination-in'; x.drawImage(e, 0, 0);
    }
    return (painted[id] = k.toDataURL());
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
    function start(n, lv) {
      st = { ...L.makeRail(n, lv), lv, lock: {} };
      if (n === 3) {
        // 黄色のマスはどれも1回で正しい向きになる
        const count = Math.min(3, Math.ceil(lv / 2));
        st.rot.fill(0);
        let left = count;
        for (let j = 0; j < 9; j++) {
          const i = (lv * 5 + j * 2) % 9;
          if (left && L.turn(st.base[i], 3) !== st.base[i]) {
            st.rot[i] = 3;
            left--;
          } else st.lock[i] = true;
        }
      } else if (easy) {
        // 一部だけを回し、残りは正しい向きで固定
        let left = n;
        st.base.forEach((m, i) => {
          if (left && L.turn(m, st.rot[i]) !== m) { left--; return; }
          st.rot[i] = 0;
          st.lock[i] = true;
        });
      }
      keep(); draw();
    }
    const keep = () => { save('rail' + st.n, st); save('railN', st.n); };
    function draw() {
      cancelAnimationFrame(raf); done = false;
      stage.innerHTML = `<svg class="rail ${st.n === 3 ? 'first' : ''}" viewBox="0 0 ${st.n * 100} ${st.n * 100}">${st.base.map((_, i) => tile(i)).join('')}</svg>`;
      svg = stage.firstChild; size();
      panel.innerHTML = `<p>${st.n === 3 ? 'きいろを タッチ！' : 'だい ' + st.lv + ' くかん'}<br><span class="big" id="rn"></span><br>マス つながった</p>${picks('n', [[3, 'はじめて'], [5, 'ちいさい'], [7, 'ふつう'], [9, 'おおきい']], st.n)}<button id="rs">べつの もんだい</button>`;
      onPick('n', (n) => { const s = load('rail' + n); s ? (st = s, save('railN', n), draw()) : start(n, 1); });
      $('rs').onclick = () => start(st.n, st.lv + 1);
      svg.onpointerdown = (e) => {
        const i = cellAt(svg, st.n, e);
        if (i < 0 || done) return;
        held = i; clearTimeout(timer);
        if (st.n === 3) return;
        timer = setTimeout(() => { st.lock[i] = !st.lock[i]; held = -1; paint(); keep(); }, 450);
      };
      svg.onpointerup = (e) => {
        clearTimeout(timer);
        const i = cellAt(svg, st.n, e);
        if (done || i < 0 || i !== held || st.lock[i]) return;
        held = -1; st.rot[i]++;
        if (st.n === 3) st.lock[i] = true;
        const r = paint(); keep();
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
      help: '「はじめて」は きいろの マスを タッチ！\n\nマスを タップすると せんろが まわります。\nまんなかの えきから ぜんぶの マスを つなげたら かいつう！\n\nながおしすると マスを とめられます（もういちどで もどる）。',
      open() { const n = load('railN', easy ? 3 : 5), s = load('rail' + n); s ? (st = s, draw()) : start(n, 1); },
      size, close() { cancelAnimationFrame(raf); clearTimeout(timer); },
    };
  })();

  /* ---------- お絵かきロジック ---------- */
  const logic = (() => {
    let st, p, cl, box, cells, mode = 1, stroke = null, undo = [];
    const same = (a, b) => a.join() === b.join();
    const keep = () => { save('logic' + st.n, st); save('logicN', st.n); };
    const begin = (n, lv) => { st = { n, lv, g: easy ? L.makeLogic(n, lv).g.map(v => v ? -1 : 0) : Array(n * n).fill(-1) }; keep(); draw(); };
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
    function randomMove() {
      const moves = L.moves(st.b, 2);
      return moves[Math.floor(Math.random() * moves.length)];
    }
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
      } else if (cpu()) timer = setTimeout(() => put(easy && st.lv === 1 ? randomMove() : L.think(st.b, 2, st.lv)), 650);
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
    const r = L.FOODS[k].r, real = IMG['food-' + k];
    if (real) { c.drawImage(real, -r, -r, r * 2, r * 2); return; }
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
    const roll = () => (Math.random() * (easy ? 2 : 4)) | 0;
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
      const lac = c.createLinearGradient(0, line, BW + PAD * 2, BH); [[0, '#c23a2c'], [0.35, '#7c1a14'], [0.6, '#a32a20'], [1, '#4d0d0a']].forEach(([p, f]) => lac.addColorStop(p, f));
      c.fillStyle = lac; c.beginPath(); c.roundRect(0, line - 26, BW + PAD * 2, BH - line + 26 + PAD, 16); c.fill();
      const wood = c.createLinearGradient(PAD, 0, PAD + BW, 0); [[0, '#c99a5e'], [0.12, '#e9c78f'], [0.5, '#f3d9a8'], [0.88, '#e6c288'], [1, '#c2915a']].forEach(([p, f]) => wood.addColorStop(p, f));
      c.fillStyle = wood; c.fillRect(PAD, line - 26, BW, BH - line + 26);
      c.fillStyle = '#8a5a2a22'; for (let y = line - 12, q = 0; y < BH; y += 9 + ((q * 7) % 11), q++) c.fillRect(PAD, y, BW, 1 + (q % 3));
      c.translate(PAD, 0);
      c.strokeStyle = '#d8573f'; c.lineWidth = 3; c.setLineDash([10, 9]); c.beginPath(); c.moveTo(0, line); c.lineTo(BW, line); c.stroke(); c.setLineDash([]);
      if (!s.over) {
        const x = clampAim();
        c.fillStyle = '#14304f22'; c.fillRect(x - 2, 46, 4, BH - 46);
        if (cool <= 0.25) { c.save(); c.translate(x, 46); drawFood(c, cur); c.restore(); }
      }
      for (const b of s.balls) { const r = L.FOODS[b.k].r; c.fillStyle = '#3a1c0a44'; c.beginPath(); c.arc(b.x + r * 0.07, b.y + r * 0.1, r, 0, 7); c.fill(); }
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
      art() { [...$('be').children].forEach((e, k) => mini(e, k)); mini($('bn'), next); },
      size, close() { cancelAnimationFrame(raf); if (!s.over) keep(); },
      hide() { if (!s.over) keep(); prev = 0; },
    };
  })();

  /* ---------- しゃりょうきち ---------- */
  const yard = (() => {
    let PACKS, YARD, suggested;
    const beginner = () => st.k === PACKS.length - 1;
    const firstBoards = [
      ['......', '......', 'AA....', '......', '......', '......'],
      ['......', '...B..', 'AA.B..', '......', '......', '......'],
      ['......', '......', '.AA.B.', '....B.', '......', '......'],
      ['......', '..B...', 'AAB.C.', '....C.', '......', '......'],
      ['......', '..B.C.', 'AAB.CD', '.....D', '......', '......'],
    ].map((rows, i) => [rows.join(''), [1, 2, 2, 3, 4][i]]);
    // 最短解の最後の数手から練習問題を作る
    function practice([board], i) {
      const { ps, pos } = L.yardParse(board);
      const steps = 2 + Math.floor(i / 2);
      for (const move of L.yardSolve(ps, pos).slice(0, -steps)) pos[move.i] = move.to;
      const cells = Array.from(L.yardGrid(ps, pos), k => k < 0 ? '.' : String.fromCharCode(65 + k));
      return [cells.join(''), steps];
    }
    const COLORS = ['#ef7d5a', '#5fae5b', '#e6a92e', '#a678c8', '#3fa9a0', '#d9688f', '#8c9a3c', '#b97a4a'];
    let st, ps, svg, cars, drag, busy, raf, timer, dirt;
    /** 砂利の地面。1回だけ描いて使いまわす */
    function ground() {
      if (dirt) return dirt;
      const k = document.createElement('canvas'), x = k.getContext('2d'), r = L.rng(3);
      k.width = k.height = 600; x.fillStyle = '#6b675f'; x.fillRect(0, 0, 600, 600);
      for (let i = 0; i < 16000; i++) { const v = 60 + r() * 95; x.fillStyle = `rgba(${v + 6},${v + 2},${v - 6},.75)`; x.beginPath(); x.ellipse(r() * 600, r() * 600, 1 + r() * 2.6, 0.8 + r() * 1.8, r() * 3, 0, 7); x.fill(); }
      return (dirt = k.toDataURL('image/jpeg', 0.8));
    }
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
      const w = p.len * 100, pic = train(p.len, i ? COLORS[(i - 1) % COLORS.length] : '');
      if (pic) return `<g ${p.v ? 'transform="translate(100 0) rotate(90)"' : ''}><rect x="${p.v ? 14 : 12}" y="${p.v ? 6 : 20}" width="${w - 14}" height="76" rx="12" fill="#000" opacity=".4"/><image href="${pic}" x="5" y="11" width="${w - 10}" height="78" preserveAspectRatio="none"/></g>`;
      const mid = (x) => `<rect x="${x}" y="28" width="26" height="20" rx="5" fill="#17324f"/>`;
      const win = Array.from({ length: p.len * 2 - (i ? 0 : 1) }, (_, k) => mid(k * 46 + (i ? (w - p.len * 92 + 20) / 2 : 20))).join('');
      const body = i
        ? `<rect x="6" y="12" width="${w - 12}" height="76" rx="16" fill="${COLORS[(i - 1) % COLORS.length]}" stroke="#14304f" stroke-width="4"/>${win}<path d="M8 62H${w - 8}V72H8Z" fill="#fff" opacity=".85"/>`
        : `<path d="M22 12H120Q194 26 194 66Q194 88 172 88H22Q6 88 6 72V28Q6 12 22 12Z" fill="#fff" stroke="#14304f" stroke-width="4"/>${win}<path d="M146 30Q168 38 178 52H146Z" fill="#17324f"/><path d="M8 60H192L193 70H8Z" fill="#0d56b0"/><circle cx="176" cy="78" r="5" fill="#ffd400"/>`;
      return `<g ${p.v ? 'transform="translate(100 0) rotate(90)"' : ''}>${body}</g>`;
    }
    function put(i, at) { const p = ps[i]; cars[i].style.transform = p.v ? `translate(${p.line * 100}px,${at * 100}px)` : `translate(${at * 100}px,${p.line * 100}px)`; }
    function paint() {
      st.pos.forEach((v, i) => put(i, v));
      suggested = beginner() ? L.yardSolve(ps, st.pos)[0] : null;
      cars.forEach((car, i) => car.classList.toggle('suggested', suggested?.i === i));
      $('ym').textContent = st.hist.length;
      $('yu').disabled = $('yr').disabled = !st.hist.length;
    }
    function draw() {
      cancelAnimationFrame(raf); clearTimeout(timer); drag = null; busy = false;
      ps = L.yardParse(st.s).ps;
      const line = (d) => `<path d="${d}" stroke="#fff" stroke-opacity=".13" stroke-width="3"/>`;
      stage.innerHTML = `<svg class="yard" viewBox="-14 -14 690 628"><rect x="-14" y="-14" width="628" height="628" rx="18" fill="#20262d"/><path d="M600 200H676V300H600Z" fill="#6b675f"/><image href="${ground()}" width="600" height="600"/>
        ${[1, 2, 3, 4, 5].map((v) => line(`M${v * 100} 0V600`) + line(`M0 ${v * 100}H600`)).join('')}
        <path d="M0 232H676M0 268H676" stroke="#8c949c" stroke-width="6"/><path d="M622 228L650 250L622 272Z" fill="#ffd400" stroke="#14304f" stroke-width="4"/>${ps.map((p, i) => `<g class="car">${car(p, i)}<rect class="guide" x="4" y="4" width="${(p.v ? 1 : p.len)*100-8}" height="${(p.v ? p.len : 1)*100-8}" rx="16"/></g>`).join('')}</svg>`;
      svg = stage.firstChild; cars = [...svg.querySelectorAll('.car')]; size();
      const r = recs(), won = YARD[st.k].filter(([s]) => r[s]).length, best = r[st.s];
      panel.innerHTML = `<p>${st.lv + 1} もんめ${best ? (best.crown ? '　👑' : '　★') : ''}<br><span class="big"><span id="ym"></span> て</span><br>${beginner() ? 'きいろの わくを タッチ！' : 'さいたん ' + min() + ' て'}${best ? `<br>きろく ${best.m} て` : ''}</p>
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
          let to = e.type === 'pointerup' ? Math.round(drag.at) : st.pos[i];
          if (e.type === 'pointerup' && suggested?.i === i && to === st.pos[i]) to = suggested.to;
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
      const { k, lv } = st, last = lv + 1 >= YARD[k].length, lastPack = k + 1 >= PACKS.length - 1;
      const go = last && beginner() && easy ? ['れんしゅうへ', () => resume(0)] : last ? (lastPack ? ['もんだいを えらぶ', choose] : ['つぎの むずかしさ', () => resume(k + 1)]) : ['つぎの もんだい', () => begin(k, lv + 1)];
      raf = requestAnimationFrame(function wait(t) {
        wait.t0 ??= t;
        if (t - wait.t0 < (calm ? 1 : 1000)) { raf = requestAnimationFrame(wait); return; }
        dialog(crown ? 'かんぺき！ 👑' : 'しゅっぱつ！', `${m} てで でられました。（さいたん ${min()} て）${st.hint ? '\nヒントを つかいました。' : ''}`, [go, ['もういちど', () => begin(k, lv)]]);
      });
    }
    function size() { const w = Math.min(stage.clientWidth - 16, (stage.clientHeight - 16) * (690 / 628)); svg.style.width = w + 'px'; svg.style.height = (w * 628) / 690 + 'px'; }
    return {
      name: 'しゃりょうきち', sub: 'さいきょうの むずかしさ！ 120もん',
      help: '「はじめて」は きいろの わくの でんしゃを タッチ！\nしろい しんかんせんを みぎの でぐちから だそう。\nでんしゃは ゆびで ひっぱると、まえと うしろにだけ うごきます。\n\nこまったら「ヒント」で 1て すすみます。\nヒントなしの さいたんで 👑 が もらえます。とちゅうでも じどうで ほぞんされます。',
      open() {
        PACKS = ['むずかしい', 'げきむず', 'さいきょう'];
        YARD = window.YARD;
        if (easy) {
          PACKS.unshift('れんしゅう');
          YARD = [YARD[0].slice(0, 12).map(practice), ...YARD];
        }
        PACKS.push('はじめて');
        YARD = [...YARD, firstBoards];
        resume(load('yardK', easy ? PACKS.length - 1 : 0));
      },
      art() { cars.forEach((e, i) => { e.innerHTML = car(ps[i], i); }); },
      size, close() { cancelAnimationFrame(raf); clearTimeout(timer); drag = null; },
    };
  })();

  /* ---------- マインスイーパー ---------- */
  const mine = (() => {
    let LV;
    const normalLevels = [ ['かんたん', 9, 10], ['ふつう', 12, 24], ['むずかしい', 16, 45], ['さいきょう', 16, 60]];
    const COL = ['', '#0d56b0', '#2e8540', '#d0342c', '#5b3a9b', '#8a4b12', '#0f7f86', '#14304f', '#5d6b78'];
    const FLAG = '<svg viewBox="0 0 20 20"><path d="M6 2v16" stroke="#14304f" stroke-width="2"/><path d="M7 2l10 4.5L7 11z" fill="#d8573f"/></svg>';
    const BOMB = '<svg viewBox="0 0 20 20"><circle cx="9" cy="12" r="6.5" fill="#14304f"/><path d="M13 7l3-3" stroke="#14304f" stroke-width="2"/><circle cx="17" cy="3" r="2" fill="#ffb52e"/><circle cx="7" cy="10" r="1.6" fill="#fff"/></svg>';
    let st, nb, nums, box, cells, mode = 1, timer, held = -1, tick, late;
    const keep = () => { save('mine' + st.d, st); save('mineD', st.d); };
    const refresh = () => { nb = L.around(st.n); nums = st.mines && L.mineNums(st.mines, nb); };
    function begin(d) { const [, n, m] = LV[d]; st = { d, n, m, mines: null, open: Array(n * n).fill(0), flag: Array(n * n).fill(0), t: 0, end: 0, hit: -1 }; keep(); draw(); }
    function resume(d) { const s = load('mine' + d); if (s && s.m === LV[d][2] && !s.end) { st = s; save('mineD', d); draw(); } else begin(d); }
    const clock = () => { if ($('mt')) $('mt').textContent = `${(st.t / 60) | 0}:${String(st.t % 60).padStart(2, '0')}`; };
    function draw() {
      clearTimeout(timer); clearTimeout(late); held = -1; refresh();
      stage.innerHTML = `<div class="mine" style="grid-template:repeat(${st.n},minmax(0,1fr))/repeat(${st.n},minmax(0,1fr))">${'<div></div>'.repeat(st.n * st.n)}</div>`;
      box = stage.firstChild; cells = [...box.children]; size();
      const best = load('mineBest', {})[st.d];
      panel.innerHTML = `<p>のこり <span class="big" id="mr"></span> こ<br>じかん <span id="mt"></span>${best !== undefined ? `<br>さいこう ${(best / 60) | 0}:${String(best % 60).padStart(2, '0')}` : ''}</p>
        ${picks('m', [[1, 'ほる'], [0, 'はた']], mode)}${picks('d', LV.map(([t], i) => [i, t]), st.d)}<button id="mn">あたらしい もんだい</button>`;
      onPick('m', (m) => { mode = m; panel.querySelectorAll('[data-m]').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.m === m)); });
      onPick('d', resume);
      $('mn').onclick = () => (st.mines && !st.end ? dialog('あたらしい もんだい？', 'いまの もんだいは きえます。', [['はじめる', () => begin(st.d)], ['やめる']]) : begin(st.d));
      box.onpointerdown = (e) => {
        if (st.end || held >= 0) return;
        const i = held = cellAt(box, st.n, e);
        if (i < 0) return;
        clearTimeout(timer);
        timer = setTimeout(() => { held = -1; flag(i); }, 400);
      };
      box.onpointerup = (e) => {
        clearTimeout(timer);
        const i = cellAt(box, st.n, e), ok = i >= 0 && i === held;
        held = -1;
        if (ok) st.open[i] || mode ? dig(i) : flag(i);
      };
      box.onpointercancel = () => { clearTimeout(timer); held = -1; };
      paint(); clock();
    }
    function flag(i) { if (st.end || st.open[i]) return; st.flag[i] = 1 - st.flag[i]; keep(); paint(); }
    function dig(i) {
      if (st.end || st.flag[i]) return;
      if (!st.mines) { st.mines = L.makeMines(st.n, st.m, i).mines; refresh(); }
      let go = [i];
      if (st.open[i]) { // 数字のぶんだけ旗が立っていたら、まわりをまとめて開く
        if (nb[i].reduce((a, j) => a + st.flag[j], 0) !== nums[i]) return;
        go = nb[i].filter((j) => !st.open[j] && !st.flag[j]);
      }
      const bad = go.find((j) => st.mines[j]);
      if (bad !== undefined) { st.end = -1; st.hit = bad; } else {
        for (const j of go) L.mineOpen(st.open, nums, nb, j);
        st.open.forEach((v, j) => { if (v) st.flag[j] = 0; });
        if (st.open.every((v, j) => v || st.mines[j])) st.end = 1;
      }
      keep(); paint();
      if (st.end) finish();
    }
    function finish() {
      const now = st, won = st.end === 1, all = load('mineBest', {}), first = won && !(all[st.d] <= st.t);
      if (first) { all[st.d] = st.t; save('mineBest', all); }
      late = setTimeout(() => {
        if (st !== now) return;
        if (won) dialog('ぜんぶ みつけた！', `じかん ${$('mt').textContent}${first ? '\nさいこう きろく！' : ''}`, [['つぎの もんだい', () => begin(st.d)], ['ばんを みる']]);
        else dialog('ドカン！', 'ばくだんを ほって しまいました。', [['1つ まえに もどす', () => { st.end = 0; st.hit = -1; keep(); paint(); }], ['あたらしい もんだい', () => begin(st.d)], ['ばんを みる']]);
      }, 700);
    }
    function paint() {
      cells.forEach((c, i) => {
        const v = st.open[i], boom = st.end && st.mines[i];
        c.className = i === st.hit ? 'o hit' : v ? 'o' : '';
        c.innerHTML = v ? nums[i] || '' : boom && !(st.end === -1 && st.flag[i]) ? BOMB : st.flag[i] ? FLAG : '';
        c.style.color = v ? COL[nums[i]] : '';
      });
      $('mr').textContent = st.m - st.flag.reduce((a, b) => a + b, 0);
    }
    function size() { const s = Math.min(stage.clientWidth, stage.clientHeight) - 20; box.style.width = box.style.height = s + 'px'; box.style.fontSize = (s / st.n) * 0.6 + 'px'; }
    return {
      name: 'マインスイーパー', sub: 'ばくだんを よける すいり',
      help: 'すうじは、まわり 8マスに ある ばくだんの かず。\nばくだんの ない マスを ぜんぶ ほれば クリア！\n\nながおしすると はたが たちます。「はた」を えらんで タップしても いいよ。\nどの もんだいも、かんに たよらず かんがえれば とけます。',
      open() {
        LV = easy ? [['はじめて', 6, 4], ...normalLevels] : normalLevels;
        resume(load('mineD', 0));
        tick = setInterval(() => { if (st.mines && !st.end && $('dlg').hidden && !document.hidden) { st.t++; clock(); } }, 1000);
      },
      size, close() { clearInterval(tick); clearTimeout(timer); clearTimeout(late); keep(); }, hide() { keep(); },
    };
  })();

  /* ---------- コマバトル ---------- */
  const KCOL = [['#0d56b0', '#ffd400'], ['#d8402f', '#ffb52e'], ['#2e8540', '#b9e27c'], ['#7a4fb5', '#8fe0ea']];
  /** コマを中心 (0,0) に描く。羽の数と形でタイプが分かる。rival は黒っぽくして見分ける */
  function drawKoma(c, type, [base, light], rival) {
    const sub = rival ? '#14304f' : light, R = 32, k = [4, 3, 8, 6][type];
    c.fillStyle = rival ? '#14304f' : '#7d8fa1'; c.beginPath();
    for (let i = 0; i < k * 2; i++) {
      const a = (i * Math.PI) / k, w = Math.PI / k;
      c.arc(0, 0, i % 2 ? R * 0.76 : R, a, a + w * (type === 1 ? 0.7 : 0.95));
    }
    c.closePath(); c.fill();
    c.fillStyle = base; c.beginPath(); c.arc(0, 0, R * 0.74, 0, 7); c.fill();
    c.fillStyle = sub;
    for (let i = 0; i < k; i++) { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, R * 0.64, (i * 2 * Math.PI) / k, ((i * 2 + 0.8) * Math.PI) / k); c.fill(); }
    c.fillStyle = rival ? light : '#fff'; c.beginPath(); c.arc(0, 0, R * 0.3, 0, 7); c.fill();
    c.fillStyle = rival ? '#14304f' : base; c.beginPath(); c.arc(R * 0.1, 0, R * 0.12, 0, 7); c.fill();
  }
  /** 高速回転の見た目。少しずつ回して重ね、模様を円に流す */
  function spinBlur(e) {
    const k = document.createElement('canvas'), z = k.width = k.height = e.width, x = k.getContext('2d');
    for (let i = 0; i < 28; i++) { x.globalAlpha = 1 / (i + 1); x.setTransform(1, 0, 0, 1, z / 2, z / 2); x.rotate(i * 0.045); x.drawImage(e, -z / 2, -z / 2); }
    return k;
  }
  /** 本物らしいコマ。速いほど流れて見え、光の反射だけは回らない。spin は 0〜1 */
  function realKoma(c, type, R, angle, spin) {
    const e = IMG['koma-' + type];
    if (!e) { c.save(); c.rotate(angle); c.scale(R / 32, R / 32); drawKoma(c, type, KCOL[type]); c.restore(); return; }
    c.save(); c.rotate(angle); c.drawImage(e, -R, -R, R * 2, R * 2); c.globalAlpha *= Math.min(0.8, spin * 1.1); c.drawImage(IMG['koma-' + type + 'b'], -R, -R, R * 2, R * 2); c.restore();
    c.save(); c.globalCompositeOperation = 'lighter';
    const g = c.createConicGradient(-0.9, 0, 0);
    for (const [p, a] of [[0, 0.3], [0.09, 0], [0.42, 0], [0.5, 0.2], [0.58, 0], [0.92, 0], [1, 0.3]]) g.addColorStop(p, `rgba(255,255,255,${a})`);
    c.fillStyle = g; c.beginPath(); c.arc(0, 0, R * 0.9, 0, 7); c.fill(); c.restore();
  }
  /** 鋼のスタジアム。削り跡と光を計算で描く */
  function makeBowl(hot) {
    const k = document.createElement('canvas'), z = k.width = k.height = 1000, x = k.getContext('2d'), m = z / 2;
    x.beginPath(); x.arc(m, m, m, 0, 7); x.clip();
    {
      const g = x.createRadialGradient(m, m, 0, m, m, m);
      [[0, '#7d8894'], [0.25, '#5a6570'], [0.6, '#38424d'], [0.88, '#222b35'], [0.94, '#66727e'], [1, '#2a333d']].forEach(([p, f]) => g.addColorStop(p, f));
      x.fillStyle = g; x.fillRect(0, 0, z, z);
      const r = L.rng(7);
      for (let i = 4; i < m; i += 2) { x.strokeStyle = r() < 0.5 ? `rgba(255,255,255,${r() * 0.1})` : `rgba(0,0,0,${r() * 0.16})`; x.lineWidth = 1 + r(); x.beginPath(); x.arc(m, m, i, 0, 7); x.stroke(); }
      for (let i = 0; i < 90; i++) { const a = r() * 6.28, q = r() * m * 0.9, b = r() * 0.16; x.strokeStyle = `rgba(235,245,255,${0.06 + r() * 0.16})`; x.lineWidth = 0.6 + r(); x.beginPath(); x.arc(m + r() * 40 - 20, m + r() * 40 - 20, q, a, a + b); x.stroke(); }
      const s = x.createConicGradient(0.6, m, m);
      for (let i = 0; i <= 4; i++) { s.addColorStop(i / 4, 'rgba(255,255,255,.2)'); if (i < 4) s.addColorStop(i / 4 + 0.125, 'rgba(0,0,0,.14)'); }
      x.fillStyle = s; x.fillRect(0, 0, z, z);
    }
    const v = x.createRadialGradient(m, m, 0, m, m, m);
    if (hot) { v.addColorStop(0, 'rgba(255,190,70,.75)'); v.addColorStop(0.45, 'rgba(255,90,20,.5)'); v.addColorStop(1, 'rgba(160,10,0,.35)'); } else { v.addColorStop(0, 'rgba(120,190,255,.16)'); v.addColorStop(0.7, 'rgba(20,60,120,.1)'); v.addColorStop(1, 'rgba(0,0,0,.45)'); }
    x.globalCompositeOperation = hot ? 'overlay' : 'source-over'; x.fillStyle = v; x.fillRect(0, 0, z, z);
    if (hot) { x.globalCompositeOperation = 'lighter'; x.globalAlpha = 0.4; x.fillRect(0, 0, z, z); }
    return k;
  }
  const koma = (() => {
    const W = 660, H = 770, CX = 330, CY = 436, { R, r: KR } = L.KOMA, WIN = 3, FONT = '"Hiragino Maru Gothic ProN",sans-serif';
    const TEAM = [['あお', '#0d56b0', '#9ed0f5', '#2f8dff'], ['あか', '#d8402f', '#ffc2a8', '#f0503a'], ['みどり', '#2e8540', '#b9e27c', '#3db35a']];
    let st, b, cv, c, raf, prev, acc, phase, clock, aim, shot, want, think, sparks, wait, scale, msg, trail, ring, shake, stop, cut, hot, bowls = [];
    const bowl = (h) => (bowls[h] ||= makeBowl(h));
    const keep = () => save('koma', st);
    const rival = () => L.RIVALS[st.foe];
    // 「3人で」では、人の数より後ろの席をコンピューターが受けもつ
    const n = () => (st.mode ? 3 : 2), human = (i) => i < (st.mode ? st.men : 1), pts = () => (st.mode ? st.pt3 : st.pt);
    const nameOf = (i) => (st.mode ? TEAM[i][0] : i ? rival().name : 'あなた');
    // 盤の上の色はチームの色。ひとりのときは自分が青、相手が赤
    const colors = (i) => (st.mode ? [TEAM[i][3], TEAM[i][2]] : i ? ['#e8452f', '#ffb52e'] : ['#2f8dff', '#9ed0f5']);
    const make = (i, p) => (st.mode ? L.komaSeat(st.types[i], i, human(i) ? p : 0.55 + Math.random() * 0.4)
      : i ? L.komaTop(rival().type, 1, 0.45 + st.foe * 0.05, rival().pow * (easy ? 0.75 : 1)) : L.komaTop(st.type, -1, p));
    /** 1本ぶんの準備。発射の前はコマを見せておくだけ */
    function round() {
      phase = 'aim'; clock = 0; aim = Array(n()).fill(null); want = Array(n()).fill(null); shot = Array(n()).fill(null);
      b = L.newKoma(...want.map((_, i) => make(i, 0))); think = 0; sparks = []; msg = ''; acc = 0; hud();
      trail = b.t.map(() => []); ring = []; shake = stop = hot = 0; cut = null;
    }
    /** 火花を飛ばす。power が大きいほど多く、速い */
    function burst(x, y, power, cols) {
      const m = Math.min(34, 6 + power * 0.04);
      for (let k = 0; k < m && sparks.length < 260; k++) {
        const a = Math.random() * 6.283, v = (0.3 + Math.random()) * (160 + power * 0.7);
        sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.25 + Math.random() * 0.35, col: cols[k % cols.length] });
      }
    }
    /** ルール側で起きたことを、火花・揺れ・一瞬の停止に変える */
    function show(hits) {
      for (const h of hits) {
        burst(h.x, h.y, h.u, ['#fff', '#ffd400', '#ff8a2a']);
        if (h.u > 260) ring.push({ x: h.x, y: h.y, t: 0, r: 40 + h.u * 0.12, col: '#fff' });
        shake = Math.max(shake, Math.min(16, h.u * 0.016));
        if (h.u > 520) stop = Math.max(stop, 0.07);
      }
      for (const f of b.fx.splice(0)) {
        const col = colors(f.i);
        cut = { t: 0, name: L.KSPECIAL[f.type], who: nameOf(f.i), col: col[0], sub: col[1] };
        stop = st.mode ? 0.3 : 0.5; shake = 10;
        ring.push({ x: f.x, y: f.y, t: 0, r: f.type === 2 ? 420 : 150, col: col[1] });
        burst(f.x, f.y, 500, col);
      }
      b.t.forEach((p, i) => { if (p.gone && !p.told) { p.told = true; shake = 18; stop = Math.max(stop, 0.14); burst(p.x, p.y, 900, ['#fff', ...colors(i)]); ring.push({ x: p.x, y: p.y, t: 0, r: 200, col: colors(i)[1] }); } });
    }
    function match() { st[st.mode ? 'pt3' : 'pt'] = Array(n()).fill(0); keep(); draw(); }
    /** 触った場所の席。3人のときは、自分の色のふちに近い側が自分の場所になる */
    function seatAt(q) {
      if (!st.mode) return 0;
      const a = Math.atan2(q.y, q.x), far = (s) => Math.abs(Math.atan2(Math.sin(a - s), Math.cos(a - s)));
      return [0, 1, 2].sort((i, j) => far(L.KSEATS[i]) - far(L.KSEATS[j]))[0];
    }
    function draw() {
      cancelAnimationFrame(raf); prev = 0; stage.classList.add('dark');
      stage.innerHTML = '<canvas aria-label="コマの スタジアム。タップで はっしゃ、ゆびで うごかします"></canvas>'; cv = stage.firstChild; c = cv.getContext('2d');
      const modes = picks('g', [[0, 'かちぬき'], [1, '3人で']], st.mode);
      panel.innerHTML = st.mode
        ? `${modes}<p>あそぶ ひと<br><small>たりない ぶんは コンピューター</small></p>${picks('h', [[1, '1人'], [2, '2人'], [3, '3人']], st.men)}
          <p>コマ（おすと かわる）</p><div class="row">${TEAM.map(([t, col], i) => `<button class="team" data-c="${i}" style="border-color:${col};color:${col}">${t}${human(i) ? '' : '（コン）'}：${L.KTYPES[st.types[i]].name}</button>`).join('')}</div>`
        : `${modes}<p>あいて ${st.foe + 1}／${L.RIVALS.length}<br><span class="big">${rival().name}</span></p>
          <button id="kd" class="go">ひっさつ！</button><p>じぶんの コマ</p>${picks('t', L.KTYPES.map((t, i) => [i, t.name]), st.type)}
          <p>あいてを えらぶ</p>${picks('f', L.RIVALS.map((_, i) => [i, i + 1]), st.foe)}`;
      onPick('g', (g) => { st.mode = g; match(); if (g && !load('seen.koma3')) { save('seen.koma3', 1); dialog('3人で あそぶ', HELP3, [['あそぶ']]); } });
      onPick('h', (h) => { st.men = h; match(); });
      onPick('c', (i) => { st.types[i] = (st.types[i] + 1) % L.KTYPES.length; match(); });
      onPick('t', (t) => { st.type = t; match(); });
      onPick('f', (f) => { st.foe = f; match(); });
      panel.querySelectorAll('[data-f]').forEach((e) => { e.disabled = +e.dataset.f > st.beat; e.classList.add('num'); });
      if ($('kd')) $('kd').onclick = () => { if (phase === 'fight') L.komaDash(b, 0); };
      const at = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) / scale - CX, y: (e.clientY - r.top) / scale - CY }; };
      cv.onpointerdown = (e) => {
        const q = at(e), i = seatAt(q);
        if (!human(i)) return;
        if (phase === 'aim') { launch(i); return; }
        if (phase !== 'fight' || aim[i]) return;
        cv.setPointerCapture(e.pointerId); aim[i] = { id: e.pointerId, ...q, sx: q.x, sy: q.y, far: 0, t: clock };
      };
      cv.onpointermove = (e) => { const a = aim.find((v) => v?.id === e.pointerId); if (a) { Object.assign(a, at(e)); a.far = Math.max(a.far, Math.hypot(a.x - a.sx, a.y - a.sy)); } };
      cv.onpointerup = cv.onpointercancel = (e) => {
        const i = aim.findIndex((v) => v?.id === e.pointerId);
        if (i < 0) return;
        // 3人のときはボタンを押しに行けないので、ちょんと触るのを ひっさつ にする
        if (st.mode && e.type === 'pointerup' && phase === 'fight' && aim[i].far < 14 && clock - aim[i].t < 0.3) L.komaDash(b, i);
        aim[i] = null;
      };
      size(); round(); raf = requestAnimationFrame(loop);
    }
    /** 3人のときは、指を置いた所からずらした向きへ動く（自分の手元だけで操作できる） */
    function goal(i) {
      const a = aim[i], p = b.t[i];
      if (!a || !st.mode) return a;
      const dx = a.x - a.sx, dy = a.y - a.sy;
      return Math.hypot(dx, dy) < 8 ? null : { x: p.x + dx * 2.5, y: p.y + dy * 2.5 };
    }
    const needle = () => Math.sin(clock * (easy ? 1.8 : 3.6)); // -1〜1。まんなかが最高
    /** 遊ぶ人がみんなタップしたら始まる */
    function launch(i) {
      if (shot[i] !== null) return;
      shot[i] = 1 - Math.abs(needle());
      if (shot.some((v, k) => human(k) && v === null)) return;
      b = L.newKoma(...shot.map((p, k) => make(k, p)));
      const p = shot[0];
      phase = 'fight'; clock = 0; msg = st.mode ? 'はっしゃ！' : p > 0.85 ? 'さいこうの はっしゃ！' : p > 0.5 ? 'いい はっしゃ！' : 'はっしゃ！';
    }
    function hud() { const e = $('kd'); if (e) e.disabled = phase !== 'fight' || b.t[0].g < 100; }
    function loop(t) {
      raf = requestAnimationFrame(loop);
      const dt = prev ? Math.min(0.05, (t - prev) / 1000) : 0; prev = t;
      if (!$('dlg').hidden) return;
      // 大きくぶつかった瞬間は、絵だけ動かして勝負を少し止める
      const real = dt, held = stop > 0;
      stop = Math.max(0, stop - real); shake = Math.max(0, shake - shake * 7 * real - real);
      if (cut && (cut.t += real) > 0.75) cut = null;
      ring = ring.filter((r) => (r.t += real) < 0.5);
      for (const p of sparks) { p.t += real; p.x += p.vx * real; p.y += p.vy * real; p.vx *= 0.94; p.vy *= 0.94; }
      sparks = sparks.filter((p) => p.t < p.life);
      if (!held || phase !== 'fight') clock += dt;
      if (phase === 'fight' || phase === 'end') b.t.forEach((p, i) => {
        if (p.gone === 'out') { p.fly = (p.fly || 0) + real; p.x += p.vx * real; p.y += p.vy * real; p.a += 14 * real; }
        if (!held) { trail[i].push([p.x, p.y, Math.hypot(p.vx, p.vy)]); if (trail[i].length > 14 || p.gone) trail[i].shift(); }
      });
      if (phase === 'fight' && !held) {
        acc += dt; think -= dt;
        const fresh = think <= 0;
        if (fresh) think = 0.2;
        b.t.forEach((p, i) => { if (human(i)) want[i] = goal(i); else if (fresh) want[i] = L.komaThink(b, i, st.mode ? 0.6 : rival().skill); });
        while (acc >= 1 / 120 && !b.end) { acc -= 1 / 120; show(L.stepKoma(b, want, 1 / 120)); if (stop > 0) { acc = 0; break; } }
        if (!hot && b.time > L.KOMA.fever) { hot = 1; stop = 0.35; shake = 12; cut = { t: 0, name: 'フィーバー！', who: 'ここから もっと はげしい', col: '#d8402f', sub: '#ffd400' }; }
        if (b.end) finish();
        hud();
      } else if (phase === 'end' && (wait -= dt) <= 0) result();
      paint();
    }
    function finish() {
      phase = 'end'; wait = 1.7; aim.fill(null);
      const { win, out } = b.end;
      if (win >= 0) pts()[win] += !st.mode && out ? 2 : 1;
      msg = win < 0 ? 'ひきわけ' : st.mode ? `${nameOf(win)}が のこった！` : out ? 'じょうがい！ 2てん' : 'スピンぎれ！ 1てん';
      keep();
    }
    function result() {
      phase = 'wait';
      const pt = pts(), w = b.end.win, sc = pt.map((v, i) => `${nameOf(i)} ${v}`).join('　');
      if (Math.max(...pt) < WIN) { dialog(w < 0 ? 'ひきわけ' : st.mode ? msg : w === 0 ? 'とった！' : 'とられた…', `${st.mode ? '' : msg + '\n'}${sc}\n${WIN}てん とったら かち。`, [['つぎの しょうぶ', round]]); return; }
      if (st.mode) { st.pt3 = [0, 0, 0]; keep(); dialog(`${nameOf(w)}の ゆうしょう！ 👑`, sc, [['もういちど', draw]]); return; }
      const won = w === 0, last = st.foe === L.RIVALS.length - 1;
      if (won) st.beat = Math.max(st.beat, st.foe + 1);
      const name = rival().name;
      st.pt = [0, 0]; if (won && !last) st.foe++;
      keep();
      dialog(won ? (last ? 'チャンピオン！ 👑' : 'かち！') : 'まけ…', `${sc}\n${won ? (last ? 'ぜんいんに かちました！' : `つぎは「${rival().name}」が あいてです。`) : `${name}は つよい！ コマの タイプを かえて みよう。`}`, [[won && !last ? 'つぎの あいて' : 'もういちど', draw]]);
    }
    function paint() {
      const d = cv.width / W, k = n(), w = k === 3 ? 196 : 290;
      c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, W, H);
      c.textBaseline = 'middle'; c.lineCap = 'butt';
      // のこり回転とゲージ
      b.t.forEach((p, i) => {
        const x = 20 + i * (k === 3 ? 212 : 330), flip = k === 2 && i === 1, col = colors(i)[0];
        c.fillStyle = '#fff'; c.font = `700 22px ${FONT}`; c.textAlign = flip ? 'right' : 'left';
        c.fillText(nameOf(i), flip ? x + w : x, 18);
        for (let q = 0; q < WIN; q++) { c.fillStyle = q < pts()[i] ? '#ffd400' : '#2b3744'; c.strokeStyle = '#93a3b3'; c.lineWidth = 2; c.beginPath(); c.arc(flip ? x + 12 + q * 26 : x + w - 12 - q * 26, 18, 9, 0, 7); c.fill(); c.stroke(); }
        c.fillStyle = '#2b3744'; c.fillRect(x, 38, w, 22); c.fillRect(x, 64, w, 10);
        const s = (w * p.s) / 100, g = (w * p.g) / 100;
        c.fillStyle = p.s > 30 || st.mode ? col : '#d0342c'; c.fillRect(flip ? x + w - s : x, 38, s, 22);
        c.fillStyle = p.g >= 100 ? '#ffb52e' : '#6b8299'; c.fillRect(flip ? x + w - g : x, 64, g, 10);
      });
      const q = calm ? 0 : shake;
      c.save(); c.translate(CX + Math.sin(clock * 91 + shake * 7) * q, CY + Math.cos(clock * 77 + shake * 5) * q);
      const disc = (q, f) => { c.fillStyle = f; c.beginPath(); c.arc(0, 0, q, 0, 7); c.fill(); };
      const arc = (q, lw, f, a0, a1) => { c.strokeStyle = f; c.lineWidth = lw; c.beginPath(); c.arc(0, 0, q, a0, a1); c.stroke(); };
      const rim = c.createLinearGradient(-R, -R, R, R); [[0, '#e8eef4'], [0.3, '#76828e'], [0.5, '#c9d3dd'], [0.75, '#4a5560'], [1, '#aab6c2']].forEach(([p, f]) => rim.addColorStop(p, f));
      disc(R + 27, '#0b1016'); disc(R + 24, rim); disc(R + 5, '#0b1016');
      if (st.mode) L.KSEATS.forEach((a, i) => { const h = Math.PI / 3 - L.KOMA.gap; arc(R + 14, 14, TEAM[i][3], a - h, a + h); if (b.t[i].g >= 100 && !b.t[i].gone) arc(R + 14, 7, '#ffe34d', a - h, a + h); });
      for (const g of L.KOMA.gaps) { arc(R + 13, 28, '#0b1016', g - L.KOMA.gap, g + L.KOMA.gap); arc(R + 3, 5, '#ff5a36', g - L.KOMA.gap, g + L.KOMA.gap); }
      c.drawImage(bowl(hot ? 1 : 0), -R, -R, R * 2, R * 2);
      if (hot && !calm) { c.globalAlpha = 0.6; arc(((clock * 0.9) % 1) * R, 6, '#ffb54a', 0, 7); c.globalAlpha = 1; }
      // 速いほど長く濃い残像
      c.lineCap = 'round';
      trail.forEach((tr, i) => { for (let k = 1; k < tr.length; k++) { const v = Math.min(1, tr[k][2] / 700); c.globalAlpha = (k / tr.length) * v * 0.75; c.strokeStyle = b.t[i].dash > 0 ? '#ff8a2a' : colors(i)[0]; c.lineWidth = 10 + (k / tr.length) * 50; c.beginPath(); c.moveTo(tr[k - 1][0], tr[k - 1][1]); c.lineTo(tr[k][0], tr[k][1]); c.stroke(); } });
      c.globalAlpha = 1; c.lineCap = 'butt';
      if (phase === 'fight') aim.forEach((a, i) => {
        if (!a) return;
        c.strokeStyle = st.mode ? TEAM[i][1] : '#0d56b0'; c.lineWidth = 4;
        if (st.mode) { c.beginPath(); c.arc(a.sx, a.sy, 34, 0, 7); c.moveTo(a.sx, a.sy); c.lineTo(a.x, a.y); c.stroke(); }
        c.beginPath(); c.arc(a.x, a.y, 20, 0, 7); c.stroke();
      });
      b.t.forEach((p, i) => {
        if (p.fly > 0.8) return;
        const tilt = p.s < 25 ? (1 - p.s / 25) * 0.22 : 0;
        c.save(); c.translate(p.x, p.y); if (p.fly) { c.globalAlpha = 1 - p.fly / 0.8; c.scale(1 + p.fly * 1.6, 1 + p.fly * 1.6); } else if (p.gone && !b.end) c.globalAlpha = 0.35;
        c.fillStyle = 'rgba(0,0,0,.45)'; c.beginPath(); c.ellipse(9, 13, KR * 1.02, KR * 0.98, 0, 0, 7); c.fill();
        // 足もとの光で、だれのコマかが分かる
        const glow = c.createRadialGradient(0, 0, KR * 0.8, 0, 0, KR * 1.5); glow.addColorStop(0, colors(i)[0]); glow.addColorStop(1, 'transparent');
        c.fillStyle = glow; c.beginPath(); c.arc(0, 0, KR * 1.5, 0, 7); c.fill(); c.strokeStyle = colors(i)[0]; c.lineWidth = 4; c.beginPath(); c.arc(0, 0, KR + 3, 0, 7); c.stroke();
        if (p.dash > 0) { c.strokeStyle = '#ffb52e'; c.lineWidth = 8; c.beginPath(); c.arc(0, 0, KR + 8, 0, 7); c.stroke(); }
        if (p.storm > 0) { c.strokeStyle = colors(i)[1]; c.lineWidth = 7; for (let k = 0; k < 3; k++) for (const z of [70, 125, 180]) { const a = clock * 9 - z * 0.02 + k * 2.09; c.globalAlpha = 1 - z / 240; c.beginPath(); c.arc(0, 0, z, a, a + 1.2); c.stroke(); } c.globalAlpha = 1; }
        c.rotate(clock * 9); c.scale(1, 1 - tilt); c.rotate(-clock * 9);
        realKoma(c, p.type, KR, p.a, phase === 'aim' ? 0 : p.s / 100); c.restore();
        if (!st.mode && i === 0) { c.fillStyle = '#fff'; c.beginPath(); c.moveTo(p.x - 10, p.y - KR - 22); c.lineTo(p.x + 10, p.y - KR - 22); c.lineTo(p.x, p.y - KR - 8); c.fill(); }
      });
      for (const r of ring) { const f = r.t / 0.5; c.globalAlpha = 1 - f; c.strokeStyle = r.col; c.lineWidth = 14 * (1 - f) + 2; c.beginPath(); c.arc(r.x, r.y, r.r * Math.sqrt(f), 0, 7); c.stroke(); }
      c.lineCap = 'round'; c.lineWidth = 5;
      for (const p of sparks) { c.globalAlpha = 1 - p.t / p.life; c.strokeStyle = p.col; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x - p.vx * 0.035, p.y - p.vy * 0.035); c.stroke(); }
      c.globalAlpha = 1; c.lineCap = 'butt';
      const say = (t, y, z = 40) => { c.textAlign = 'center'; c.font = `800 ${z}px ${FONT}`; c.lineWidth = 8; c.lineJoin = 'round'; c.strokeStyle = '#0b1016'; c.strokeText(t, 0, y); c.fillStyle = '#fff'; c.fillText(t, 0, y); };
      if (phase === 'aim') {
        say(st.mode ? 'じぶんの いろの まえを タップ！' : 'タップで はっしゃ！', st.mode ? -20 : -150, st.mode ? 28 : 44);
        const gy = st.mode ? 20 : 150; // コマと重ならない高さ
        for (const [q, f] of [[200, '#cfd8e1'], [100, '#ffd400'], [30, '#d8573f']]) { c.fillStyle = f; c.fillRect(-q, gy, q * 2, 34); }
        c.strokeStyle = '#0b1016'; c.lineWidth = 4; c.strokeRect(-200, gy, 400, 34); c.fillStyle = '#0b1016'; c.fillRect(needle() * 194 - 6, gy - 10, 12, 54);
        // それぞれの席から読める向きで、タップしたかどうかを出す
        if (st.mode) L.KSEATS.forEach((a, i) => { if (!human(i)) return; c.save(); c.rotate(a - Math.PI / 2); say(shot[i] === null ? 'ここを タップ' : 'OK！', R - 26, 26); c.restore(); });
      } else if (phase === 'end') say(msg, -90, 40 + 26 * Math.max(0, 1 - (1.7 - wait) * 4));
      else if (phase === 'fight' && clock < 1) say(msg, -90);
      if (cut && phase === 'fight') { // ひっさつの名前を、ななめの帯で見せる
        const come = calm ? 0 : (1 - Math.min(1, cut.t / 0.14)) * -700, go = calm ? 0 : Math.max(0, cut.t - 0.5) * 3600;
        c.save(); c.rotate(-0.12); c.translate(come + go, 0);
        c.fillStyle = cut.col; c.fillRect(-700, -58, 1400, 116); c.fillStyle = cut.sub; c.fillRect(-700, -66, 1400, 8); c.fillRect(-700, 58, 1400, 8);
        c.textAlign = 'center'; c.fillStyle = '#fff'; c.font = `800 50px ${FONT}`; c.fillText(cut.name, 0, 14); c.font = `700 22px ${FONT}`; c.fillText(cut.who, 0, -32);
        c.restore();
      }
      c.restore();
    }
    function size() {
      scale = Math.min((stage.clientWidth - 12) / W, (stage.clientHeight - 12) / H);
      const q = Math.min(2, devicePixelRatio || 1);
      cv.style.width = W * scale + 'px'; cv.style.height = H * scale + 'px'; cv.width = W * scale * q; cv.height = H * scale * q;
    }
    const HELP3 = 'iPadを まんなかに おいて、じぶんの いろの まえに すわろう。\n\n① みんなが タップすると はっしゃ！\n② じぶんの まえに ゆびを おいて、ずらした ほうへ コマが うごきます。\n③ ふちが きいろく ひかったら、ちょんと タップで「ひっさつ！」 わざは コマの しゅるいで ちがいます。\n\nさいごまで のこった ひとが 1てん。3てんで ゆうしょう！';
    return {
      name: 'コマバトル', sub: 'ひとりでも 3人でも',
      get help() { return st?.mode ? HELP3 : 'まんなかで タップすると、つよく はっしゃ できます。\nスタジアムを ゆびで おさえると、コマが そこへ むかいます。\n\nあいての かいてんを とめたら 1てん。あかい すきまから そとへ だしたら 2てん。3てんで かち！\nゲージが いっぱいに なったら「ひっさつ！」。コマの しゅるいで わざが ちがいます。\n10びょう たつと フィーバー！ ぶつかると もっと とびます。'; },
      open() { st = { type: 0, foe: 0, beat: 0, pt: [0, 0], mode: 0, men: 3, types: [0, 1, 2], pt3: [0, 0, 0], ...load('koma', {}) }; draw(); },
      size, close() { cancelAnimationFrame(raf); stage.classList.remove('dark'); }, hide() { prev = 0; aim.fill(null); },
    };
  })();

  /* ---------- シャドーライト ---------- */
  const shadow = (() => {
    let level, puzzle, solved, hint;
    const colors = [
      ['#8ef2ff', '#26bade', '#126cb6'],
      ['#ffed99', '#ffb731', '#eb6929'],
      ['#ffbcd9', '#ff658e', '#bd395e'],
    ];
    // x は光の進む方向、y はスクリーンの横方向、z は高さ
    function scene(rows, reveal) {
      const w = rows[0].length, d = rows.length;
      const point = (x, y, z) => [350 + (x === wall ? 70 : 0) + 55 * (x - d / 2) + 48 * (y - w / 2),
        302 + 23 * (x - d / 2) - 27 * (y - w / 2) - 68 * z];
      const face = (pts, fill, stroke = '#132754', thickness = 3) =>
        `<polygon points="${pts.map(p => point(...p)).join(' ')}" fill="${fill}" stroke="${stroke}" stroke-width="${thickness}" stroke-linejoin="round"/>`;
      const wall = d / 2 + 4.2;
      const screen = (a, b, h, color, edge) => face([[wall,a,0],[wall,b,0],[wall,b,h],[wall,a,h]], color, edge);
      const profile = L.shadowProfile(rows);
      let drawing = `<defs><linearGradient id="beam"><stop stop-color="#fff6a6" stop-opacity=".8"/><stop offset="1" stop-color="#fff6a6" stop-opacity=".08"/></linearGradient></defs>
        <path d="M119 95L780 70V465L91 165Z" fill="url(#beam)"/>
        <g transform="translate(105 130) rotate(22)"><rect x="-90" y="-21" width="75" height="42" rx="12" fill="#ffad28" stroke="#301e42" stroke-width="4"/>
        <path d="M-44-24L0-38V38L-44 24Z" fill="#ffdb51" stroke="#301e42" stroke-width="4"/>
        <ellipse rx="12" ry="38" fill="#fffde2" stroke="#ffcd32" stroke-width="4"/><circle cx="-62" r="8" fill="#26395a"/>
        <path d="M28 0H77M60-16L77 0L60 16" stroke="#fff" stroke-width="9" stroke-linecap="round" fill="none"/></g>`;
      drawing += screen(-.14, w+.14, 3.2, '#fff7d3', '#9cbde0');
      if (reveal) profile.forEach((h, y) => { drawing += screen(y,y+1,h,'#172649','#172649'); });
      else drawing += '<text x="651" y="317" fill="#c59641" font-size="76" font-weight="900" text-anchor="middle">?</text>';
      for (let x = 0; x < d; x++) for (let y = 0; y < w; y++)
        drawing += face([[x,y,0],[x+1,y,0],[x+1,y+1,0],[x,y+1,0]], '#46648e', '#8fb8e2');
      for (let x = 0; x < d; x++) for (let y = w-1; y >= 0; y--) {
        for (let z = 0; z < rows[x][y]; z++) {
          const [top, front, side] = colors[z], a=x+1, b=y+1, c=z+1;
          drawing += face([[x,y,z],[a,y,z],[a,y,c],[x,y,c]], front)
            + face([[a,y,z],[a,b,z],[a,b,c],[a,y,c]], side)
            + face([[x,y,c],[a,y,c],[a,b,c],[x,b,c]], top);
        }
      }
      return drawing;
    }
    const shape = heights => `<svg viewBox="0 0 160 118" aria-hidden="true">${heights.map((h,i) =>
      `<rect x="${80 + (i - heights.length/2)*34}" y="${110-h*34}" width="34.5" height="${h*34}" fill="#172649"/>`).join('')}</svg>`;
    function show() {
      $('lightScene').innerHTML = scene(puzzle.rows, solved || hint);
    }
    function answer(button, i) {
      if (solved) return;
      const ok = i === puzzle.correct;
      button.classList.add(ok ? 'right' : 'wrong');
      $('lightStatus').textContent = ok ? '★ せいかい！' : 'もういちど！';
      if (!ok) return;
      solved = true;
      show();
      save('shadowLevel', level + 1);
      $('lightHelp').hidden = true;
      $('lightNext').hidden = false;
    }
    function draw() {
      solved = hint = false;
      puzzle = L.shadowPuzzle(level, easy);
      stage.innerHTML = `<section class="lightGame">
        <strong id="lightStatus" aria-live="polite">かげは どれ？</strong>
        <svg id="lightScene" viewBox="0 0 820 475" role="img" aria-label="ひだりから ライトを あてた つみき"></svg>
        <div class="lightChoices">${puzzle.choices.map(h => `<button aria-label="ひだりから ${h.join('、')} だん">${shape(h)}</button>`).join('')}</div>
        </section>`;
      panel.innerHTML = `<p>${level} もんめ</p><button id="lightHelp" aria-pressed="false">ヒント</button><button class="go" id="lightNext" hidden>つぎへ ▶</button>`;
      show();
      stage.querySelectorAll('button').forEach((b,i) => { b.onclick = () => answer(b,i); });
      $('lightHelp').onclick = () => {
        hint = !hint;
        $('lightHelp').setAttribute('aria-pressed', hint);
        $('lightHelp').textContent = hint ? 'かげを かくす' : 'ヒント';
        show();
      };
      $('lightNext').onclick = () => { level++; draw(); };
    }
    return {
      name: 'シャドーライト', sub: 'つみきの かげを あてよう',
      help: 'ひだりから ピカッ！ みぎの かべに どんな かげが できるかな？\n\nしたの えを タッチしてね。こまったら「ヒント」で かげが みえるよ。',
      icon: '<rect width="200" height="150" fill="#192752"/><g transform="translate(0 16) scale(.245)">' + scene([[2,1],[1,1]], true).replaceAll("beam", "iconBeam") + '</g>',
      open() { level = load('shadowLevel', 1); stage.classList.add('lightRoom'); draw(); },
      size() {}, close() { stage.classList.remove('lightRoom'); },
    };
  })();

  /* ---------- 風船100％ ---------- */
  const balloon = (() => {
    let canvas, ctx, players, player, round, frame, raf, startTime, elapsed, phase, crouch;
    const displayName = name => (L.balloonName(name) || '') + '100%';
    function frameAt(time) {
      return time < L.balloonIntroTime ? L.balloonIntro(time) : L.balloonAt(round, time - L.balloonIntroTime);
    }
    function paint() {
      ctx.setTransform(canvas.width / 440, 0, 0, canvas.height / 470, 0, 0);
      const face = frame.out ? 2 : frame.blowing || (!frame.intro && frame.gap < 17) ? 1 : 0;
      window.drawBalloon(ctx, frame, IMG['balloon-' + face], phase === 'result', crouch);
    }
    function size() {
      const scale = Math.min(stage.clientWidth / 440, stage.clientHeight / 470);
      const pixelRatio = Math.min(devicePixelRatio, 2);
      canvas.style.width = 440 * scale + 'px';
      canvas.style.height = 470 * scale + 'px';
      canvas.width = Math.round(440 * scale * pixelRatio);
      canvas.height = Math.round(470 * scale * pixelRatio);
      paint();
    }
    function ranking() {
      const list = $('balloonRank');
      for (const item of L.balloonRanking(players)) {
        const row = document.createElement('li');
        row.classList.toggle('mine', item.name === player?.name);
        const name = document.createElement('span');
        name.textContent = displayName(item.name);
        row.append(item.rank + '位', name, item.best + '点');
        list.append(row);
      }
    }
    function ready() {
      cancelAnimationFrame(raf);
      phase = 'ready';
      frame = L.balloonIntro(0);
      crouch = 0;
      paint();
      panel.innerHTML = `<form id="balloonForm">
        <label for="balloonPlayer">なまえ</label>
        <select id="balloonPlayer"></select>
        <span id="balloonEntry"><input id="balloonName" maxlength="10" placeholder="なまえを いれてね" aria-label="あたらしい なまえ" autocomplete="off" required><span id="balloonSuffix">100%</span></span>
        <button class="go">スタート！</button>
      </form><h3>ランキング</h3><ol id="balloonRank"></ol>`;
      const select = $('balloonPlayer'), input = $('balloonName');
      for (const p of players) select.add(new Option(displayName(p.name), p.name));
      select.add(new Option('＋ あたらしい なまえ', ''));
      select.hidden = !players.length;
      select.value = player?.name ?? '';
      function choose() {
        $('balloonEntry').hidden = input.disabled = !!select.value;
        $('balloonForm').querySelector('label').htmlFor = select.hidden ? input.id : select.id;
        input.setCustomValidity('');
      }
      select.onchange = choose;
      input.oninput = () => {
        input.setCustomValidity('');
        $('balloonSuffix').hidden = L.balloonName(input.value) !== input.value.trim();
      };
      choose();
      ranking();
      $('balloonForm').onsubmit = (e) => {
        e.preventDefault();
        const name = select.value || L.balloonName(input.value);
        if (!name) {
          input.setCustomValidity('なまえを いれてね');
          input.reportValidity();
          return;
        }
        player = players.find((p) => p.name === name);
        if (!player) {
          player = { name, best: null };
          players.push(player);
        }
        save('balloon', { players, selected: player.name });
        start();
      };
    }
    function start() {
      cancelAnimationFrame(raf);
      round = L.newBalloon();
      if (easy) round.duration *= 1.5;
      frame = L.balloonIntro(0);
      crouch = elapsed = 0;
      panel.innerHTML = '<p id="balloonWho"></p><button id="balloonStop">STOP</button>';
      $('balloonWho').textContent = displayName(player.name);
      const button = $('balloonStop');
      button.onpointerdown = (e) => {
        if (e.button !== 0 || phase !== 'playing') return;
        e.preventDefault();
        stop(e.timeStamp);
      };
      resume();
    }
    function updateButton() {
      const button = $('balloonStop');
      button.disabled = !!frame.intro;
      button.textContent = frame.intro ? 'ふくらませ中…' : 'STOP';
      if (!button.disabled) button.focus({ preventScroll: true });
    }
    function resume() {
      phase = 'playing';
      const button = $('balloonStop');
      button.onclick = () => stop(performance.now());
      updateButton();
      startTime = performance.now() - elapsed;
      paint();
      raf = requestAnimationFrame(tick);
    }
    function tick(t) {
      const wasIntro = frame.intro;
      frame = frameAt(t - startTime);
      if (wasIntro && !frame.intro) updateButton();
      if (frame.out) return finish();
      paint();
      raf = requestAnimationFrame(tick);
    }
    function stop(t) {
      if (phase !== 'playing' || frame.intro) return;
      frame = frameAt(t - startTime);
      finish();
    }
    function pause() {
      if (phase !== 'playing') return;
      cancelAnimationFrame(raf);
      elapsed = performance.now() - startTime;
      frame = frameAt(elapsed);
      if (frame.out) return finish();
      phase = 'paused';
      paint();
      const button = $('balloonStop');
      button.disabled = false;
      button.textContent = 'つづける';
      button.onclick = resume;
    }
    function finish() {
      cancelAnimationFrame(raf);
      phase = 'result';
      if (player.best === null || frame.score > player.best) {
        player.best = frame.score;
        save('balloon', { players, selected: player.name });
      }
      const gap = Math.max(0.1, Math.round(frame.gap * 10) / 10).toFixed(1);
      panel.innerHTML = `<div class="balloonScore" role="status">
        <b>${frame.score}点</b><p>${frame.out ? 'キノコが みえた！' : 'あと ' + gap + ' mm！'}</p>
        <p id="balloonBest"></p></div>
        <button class="go" id="balloonAgain">もういっかい</button>
        <button id="balloonChange">ひとを かえる</button>
        <h3>ランキング</h3><ol id="balloonRank"></ol>`;
      $('balloonBest').textContent = displayName(player.name) + '　最高 ' + player.best + '点';
      $('balloonAgain').onclick = start;
      $('balloonChange').onclick = ready;
      ranking();
      paint();
      if (frame.out && !calm) {
        const began = performance.now();
        function duck(t) {
          crouch = Math.min(1, Math.max(0, (t - began - 360) / 300));
          paint();
          if (crouch < 1) raf = requestAnimationFrame(duck);
        }
        raf = requestAnimationFrame(duck);
      }
    }
    return {
      name: '風船100％！', sub: 'ギリギリで STOP！',
      help: '風船を ふくらませたら スタート！ どんどん ちいさくなるよ。キノコが みえるまえに STOP！\n\nギリギリで とめるほど 高得点。キノコが すこしでも みえたら OUTで 0点！\n\nこの 端末で あそんだ ひとの 最高点が ランキングに のるよ。',
      open() {
        const data = load('balloon', { players: [] });
        players = L.balloonPlayers(data.players);
        const selected = L.balloonName(data.selected ?? '') || data.selected;
        player = players.find((p) => p.name === selected);
        canvas = document.createElement('canvas');
        ctx = canvas.getContext('2d');
        stage.replaceChildren(canvas);
        stage.classList.add('balloon');
        panel.classList.add('balloonPanel');
        ready();
        size();
      },
      size, hide: pause, pause, art: paint,
      close() {
        cancelAnimationFrame(raf);
        stage.classList.remove('balloon');
        panel.classList.remove('balloonPanel');
      },
    };
  })();

  /* ---------- ホームと画面の切りかえ ---------- */
  const games = { rail, logic, reversi, bento, yard, koma, mine, shadow, balloon };
  const food = (k, x, y, z) => ({ k, x, y, z });
  const heart = '.##.##.|#######|#######|.#####.|..###..|...#...'.split('|');
  const art = {
    shadow: shadow.icon,
    rail: '<rect width="200" height="150" fill="#a9d977"/><g fill="none"><path id="tk" d="M-10 112H60Q100 112 100 72V-10M100 72Q100 112 140 112H210" stroke="#c9b48c" stroke-width="34"/><path d="M-10 112H60Q100 112 100 72V-10M100 72Q100 112 140 112H210" stroke="#7a5638" stroke-width="26" stroke-dasharray="5 8"/><path d="M-10 112H60Q100 112 100 72V-10M100 72Q100 112 140 112H210" stroke="#0d56b0" stroke-width="17"/><path d="M-10 112H60Q100 112 100 72V-10M100 72Q100 112 140 112H210" stroke="#c9b48c" stroke-width="10"/></g><path d="M136 34h42v30h-42z" fill="#fff"/><path d="M128 36l29-20 29 20z" fill="#d8573f"/><path d="M151 46h12v18h-12z" fill="#14304f"/><rect x="6" y="97" width="66" height="28" rx="13" fill="#fff" stroke="#14304f" stroke-width="3"/><path d="M8 108h62v7H8z" fill="#0d56b0"/>',
    logic: '<rect width="200" height="150" fill="#cfe5f5"/>' + heart.map((r, y) => [...r].map((v, x) => `<rect x="${31 + x * 20}" y="${16 + y * 20}" width="18" height="18" fill="${v === '#' ? '#0d56b0' : '#fff'}"/>`).join('')).join(''),
    reversi: '<defs><radialGradient id="rb" cx=".34" cy=".26" r=".9"><stop offset="0" stop-color="#8d98a5"/><stop offset=".3" stop-color="#2b333c"/><stop offset="1" stop-color="#05070a"/></radialGradient><radialGradient id="rw" cx=".34" cy=".26" r=".9"><stop offset=".2" stop-color="#fff"/><stop offset="1" stop-color="#a9b1b9"/></radialGradient></defs><rect width="200" height="150" fill="#177a4c"/><path d="M50-1V151M100-1V151M150-1V151M-1 50H201M-1 100H201" stroke="#0b4a2e" stroke-width="2"/>' + [[75, 25, 1], [75, 75, 1], [125, 75, 2], [75, 125, 2], [125, 125, 1], [25, 75, 2], [125, 25, 2]].map(([x, y, w]) => `<circle cx="${x + 1}" cy="${y + 4}" r="20" fill="#0007"/><circle cx="${x}" cy="${y}" r="20" fill="url(#${w === 1 ? 'rb' : 'rw'})"/>`).join('') + '<circle cx="175" cy="75" r="7" fill="#ffd400"/>',
    bento: null,
    balloon: null,
    koma: null,
    mine: '<rect width="200" height="150" fill="#8a9aa8"/>' + [...'11..1.31..2.21..1.10'].map((v, i) => { const x = (i % 5) * 38 + 6, y = ((i / 5) | 0) * 36 + 4; return `<rect x="${x}" y="${y}" width="35" height="33" rx="4" fill="${v === '.' ? '#5bb8ea' : '#fff'}"/>${v > 0 ? `<text x="${x + 17.5}" y="${y + 25}" text-anchor="middle" font-size="24" font-weight="800" fill="${['', '#0d56b0', '#2e8540', '#d0342c'][v]}">${v}</text>` : ''}`; }).join('') + '<circle cx="136" cy="59" r="11" fill="#14304f"/><path d="M143 51l6-6" stroke="#14304f" stroke-width="3"/><circle cx="150" cy="44" r="3.5" fill="#ffb52e"/><path d="M92 79v24" stroke="#14304f" stroke-width="3"/><path d="M93 79l16 7-16 7z" fill="#d8573f"/>',
    yard: '<rect width="200" height="150" fill="#c9c3b2"/><path d="M50 0V150M100 0V150M150 0V150M0 50H200M0 100H200" stroke="#a79f8c" stroke-width="2"/><g stroke="#14304f" stroke-width="3"><rect x="4" y="6" width="92" height="38" rx="9" fill="#5fae5b"/><rect x="106" y="4" width="38" height="92" rx="9" fill="#ef7d5a"/><rect x="156" y="54" width="38" height="92" rx="9" fill="#e6a92e"/><rect x="4" y="106" width="142" height="38" rx="9" fill="#a678c8"/><path d="M12 56H60Q96 63 96 82Q96 94 86 94H12Q4 94 4 86V64Q4 56 12 56Z" fill="#fff"/></g><path d="M6 78H95V84H6Z" fill="#0d56b0"/><g fill="#17324f"><path d="M14 62h12v10H14zM34 62h12v10H34zM70 64Q82 68 87 75H70Z"/><path d="M12 16h14v10H12zM36 16h14v10H36zM60 16h14v10H60zM12 116h14v10H12zM40 116h14v10H40zM68 116h14v10H68zM96 116h14v10H96zM118 14h14v14h-14zM118 42h14v14h-14zM118 70h14v14h-14zM168 64h14v14h-14zM168 92h14v14h-14zM168 120h14v14h-14z"/></g>',
  };
  $('windows').innerHTML = Object.entries(games).map(([id, g]) => `<button data-go="${id}">${art[id] ? `<svg viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${art[id]}<image id="i-${id}" width="200" height="150"/></svg>` : `<svg viewBox="0 0 200 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><image id="i-${id}" width="200" height="150"/></svg>`}<b>${g.name}</b><small>${g.sub}</small></button>`).join('');
  /** 窓の絵を、ゲームと同じ画像から作る */
  function thumbs() {
    const k = document.createElement('canvas'); k.width = 600; k.height = 450;
    const x = k.getContext('2d'); x.scale(3, 3); x.fillStyle = '#fff1cf'; x.fillRect(0, 0, 200, 150);
    for (const f of [food(8, 52, 92, 0.62), food(6, 128, 104, 0.72), food(3, 178, 122, 0.8), food(5, 172, 66, 0.66), food(4, 108, 40, 0.7), food(1, 143, 28, 0.8)]) { x.save(); x.translate(f.x, f.y); x.scale(f.z, f.z); drawFood(x, f.k); x.restore(); }
    $('i-bento').setAttribute('href', k.toDataURL());
    if (IMG['train-0'] && IMG['train-2'] && IMG['train-3']) {
      x.fillStyle = '#6b675f'; x.fillRect(0, 0, 200, 150);
      const cars = [[2, '#5fae5b', 0, 2], [2, '', 0, 53], [3, '#a678c8', 0, 103], [2, '#ef7d5a', 150, 0, 1], [2, '#e6a92e', 200, 50, 1]];
      Promise.all(cars.map(([len, col]) => { const e = new Image(); e.src = train(len, col); return e.decode().then(() => e); })).then((es) => {
        const y = document.createElement('canvas'); y.width = 600; y.height = 450;
        const g = y.getContext('2d'); g.scale(3, 3); g.fillStyle = '#6b675f'; g.fillRect(0, 0, 200, 150);
        es.forEach((e, i) => { const [len, , tx, ty, v] = cars[i]; g.save(); g.translate(tx, ty); if (v) g.rotate(Math.PI / 2); g.fillStyle = '#0006'; g.fillRect(4, 6, len * 50 - 6, 40); g.drawImage(e, 2, 3, len * 50 - 4, 41); g.restore(); });
        $('i-yard').setAttribute('href', y.toDataURL());
      }).catch(() => { /* 手描きの窓のまま */ });
    }
    x.fillStyle = '#11171e'; x.fillRect(0, 0, 200, 150); x.drawImage(makeBowl(0), 0, -25, 200, 200);
    for (const [t, cx, cy, a] of [[1, 68, 88, 0.4], [0, 133, 62, 1]]) { x.save(); x.translate(cx, cy); realKoma(x, t, 36, a, 0); x.restore(); }
    x.strokeStyle = '#ffb52e'; x.lineWidth = 4; x.beginPath(); for (let i = 0; i < 8; i++) { const a = i * 0.785 + 0.4; x.moveTo(100 + Math.cos(a) * 7, 75 + Math.sin(a) * 7); x.lineTo(100 + Math.cos(a) * 17, 75 + Math.sin(a) * 17); } x.stroke();
    $('i-koma').setAttribute('href', k.toDataURL());
    x.save();
    x.scale(200 / 440, 200 / 440);
    window.drawBalloon(x, { radius: L.balloonRadius, gap: L.balloonRadius - L.mushroomRadius }, IMG['balloon-0']);
    x.restore();
    $('i-balloon').setAttribute('href', k.toDataURL());
  }
  thumbs();
  let now = null;
  function route() {
    const id = location.hash.slice(1), g = Object.hasOwn(games, id) ? games[id] : null;
    if (now) now.close();
    $('dlg').hidden = true; now = g;
    $('home').hidden = !!g; $('game').hidden = !g;
    if (!g) return;
    $('title').textContent = g.name + (easy ? '（かんたん）' : ''); g.open();
    if (!load('seen.' + id)) { save('seen.' + id, 1); showHelp(); }
  }
  const showHelp = () => { now.pause?.(); dialog(now.name, now.help, [['あそぶ']]); };
  document.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { location.hash = b.dataset.go; }; });
  $('back').onclick = () => { location.hash = ''; };
  $('help').onclick = showHelp;
  addEventListener('hashchange', route);
  const watch = new ResizeObserver(() => { if (now && stage.firstChild) now.size(); });
  watch.observe(stage);
  document.addEventListener('visibilitychange', () => { if (document.hidden) now?.hide?.(); });
  addEventListener('pagehide', () => now?.hide?.());
  // Safari でのピンチ拡大を防ぎ、1本指のスクロールは残す。
  for (const type of ['gesturestart', 'gesturechange']) {
    document.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  }
  document.addEventListener('touchmove', (e) => {
    if (e.touches.length > 1 && e.cancelable) e.preventDefault();
  }, { passive: false });
  route();

  // いま動いている版。sw.js の VERSION と同じ番号にする（ずれるとテストが落ちる）
  const APP_VERSION = 11;
  $('ver').textContent = `バージョン ${APP_VERSION}`;

  /* 圏外で起動できるのは、Service Worker が全ファイルを保存し終えたときだけ */
  const net = (t) => { $('net').textContent = t; };
  net('この画面を とじなければ、トンネルでも あそべます。');
  if ('serviceWorker' in navigator && isSecureContext) {
    const sw = navigator.serviceWorker;
    let pressed = false;
    sw.addEventListener('controllerchange', () => { if (pressed) location.reload(); });
    sw.register('sw.js').then((reg) => {
      // 新しい版の保存が終わったら知らせる。最初の保存（まだ前の版がない）では出さない
      const offer = () => { if (reg.waiting && sw.controller) $('upd').hidden = false; };
      const follow = () => reg.installing?.addEventListener('statechange', offer);
      reg.addEventListener('updatefound', follow); follow(); offer();
      $('update').onclick = () => { pressed = true; if (reg.waiting) reg.waiting.postMessage('go'); else location.reload(); };
      // 閉じずにホーム画面から戻ってきたときも、新しい版を確かめる（圏外なら何もしない）
      document.addEventListener('visibilitychange', () => { if (!document.hidden) reg.update().catch(() => {}); });
      return sw.ready;
    }).then(() => net('ほぞん ずみ。電波が なくても ひらけます。')).catch(() => { /* 使えない場所では上の案内のまま */ });
  }
}
