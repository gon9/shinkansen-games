/* 風船100％の絵。ホームの窓とプレイ画面で同じ絵を使う。 */
window.drawBalloon = function (c, frame, head, result = false, crouch = 0) {
  const { balloonRadius, mushroomRadius } = window.Logic;
  const ink = '#131a3d', skin = '#ffc698';
  const { gap, out } = frame;
  const stress = out ? 1 : frame.intro ? 0 : Math.max(0, 1 - gap / 42);
  const radius = out ? 39 + 46 * crouch : frame.radius;
  const grip = frame.intro ? Math.max(mushroomRadius + 16, radius) : radius;
  const y = 310 + 38 * crouch;
  c.save();
  c.lineCap = c.lineJoin = 'round';
  function paint(shape, fill, line = 0) {
    if (fill) { c.fillStyle = fill; c.fill(shape); }
    if (line) { c.lineWidth = line; c.strokeStyle = ink; c.stroke(shape); }
  }
  const path = (d, fill, line) => paint(new Path2D(d), fill, line);
  function oval(x, y, w, h, fill, line) {
    const p = new Path2D();
    p.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    paint(p, fill, line);
  }
  function label(text, x, y, size, color) {
    c.font = '900 ' + size + 'px "Hiragino Maru Gothic ProN", "Hiragino Sans", sans-serif';
    c.textAlign = 'center';
    c.strokeStyle = '#fff';
    c.lineWidth = 8;
    c.strokeText(text, x, y);
    c.fillStyle = color;
    c.fillText(text, x, y);
  }
  const sky = c.createLinearGradient(0, 0, 0, 470);
  sky.addColorStop(0, '#85dcff');
  sky.addColorStop(1, '#fff5c1');
  c.fillStyle = sky;
  c.fillRect(0, 0, 440, 470);
  for (let i = 0; i < 24; i++) {
    c.save();
    c.translate(220, 250);
    c.rotate(i * Math.PI / 12);
    path('M0 0L-52 400H52Z', '#ffffff38');
    c.restore();
  }
  oval(220, 444, 150, 15, '#56395732');
  c.translate(220, 0);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    path('M16 337Q68 331 76 371L87 416Q119 447 67 447Q31 447 30 422L15 385Z', skin, 5);
    path('M40 418Q57 426 85 416', null, 3);
    c.restore();
  }
  c.save();
  c.translate(0, 38 * crouch);
  path('M-65 180Q-96 193 -86 255L-67 347Q-62 390 0 384Q62 390 67 347L86 255Q96 193 65 180Z', skin, 5);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    path('M57 189Q100 181 110 235L139 290Q152 318 121 333L86 310L64 247', skin, 5);
    const hand = grip - 2;
    path(`M122 281Q106 275 ${hand} 294L${hand} 340Q${hand + 26} 351 133 324`, skin, 5);
    c.restore();
  }
  c.restore();
  c.save();
  c.translate(0, 103 + 61 * crouch);
  c.rotate(out ? -0.09 * crouch : 0);
  if (head) {
    c.drawImage(head, -91, -95, 182, 190);
  } else {
    oval(0, 0, 89, 87, out ? '#ff7868' : skin, 5);
    path('M-86 -12Q-90 -90 0 -90Q90 -90 86 -12L38 -45L-10 -27L-45 -45Z', ink);
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      if (out) path('M51 1L20 12L49 21', null, 6);
      else if (stress > 0.6) oval(34, 9, 6, 9, ink);
      else path('M18 10Q33 -13 49 10', null, 6);
      c.restore();
    }
    path(out ? 'M-30 49Q-15 36 0 49Q15 36 30 49' : 'M-39 34Q0 44 39 34Q34 74 0 74Q-34 74 -39 34Z', out ? null : '#7b2935', 4);
  }
  c.restore();

  function mushroom(line = 4) {
    // 傘の頂点が半径 mushroomRadius の位置。輪郭もこの円の内側に収める。
    const top = -mushroomRadius + line / 2;
    path('M-25 -9L-27 28Q-25 46 0 46Q25 46 27 28L25 -9Z', '#ffefbe', 4);
    path(`M-49 -8C-49 -35 -27 ${top} 0 ${top}S49 -35 49 -8Q48 4 0 3Q-48 4 -49 -8Z`, '#fc4139', line);
    oval(0, -40, 10, 8, '#fff');
    for (const side of [-1, 1]) {
      oval(side * 27, -21, 8, 7, '#fff');
      oval(side * 11, 15, 3, 5, ink);
    }
    path('M-6 26Q0 33 6 26', null, 3);
  }
  function balloon(r) {
    const gloss = c.createRadialGradient(-r * .32, -r * .46, 0, 0, 0, r);
    gloss.addColorStop(0, '#ffb6be');
    gloss.addColorStop(.6, '#ff466c');
    gloss.addColorStop(1, '#cc164d');
    path(`M-7 ${r - 3}l-6 14h26l-6 -14Z`, '#d82050', 4);
    oval(0, 0, r - 2, r - 2, gloss, 4);
    c.save();
    c.rotate(-.65);
    oval(0, -r * .71, r * .29, r * .1, '#fff9ef');
    oval(r * .38, -r * .62, r * .075, r * .075, '#fff9ef');
    c.restore();
  }
  c.save();
  c.translate(0, y);
  if (out || frame.intro) mushroom();
  if (frame.blowing) {
    const tube = new Path2D(`M0 -150Q-18 ${-75 - radius / 2} 0 ${-radius + 5}`);
    paint(tube, null, 13);
    c.strokeStyle = '#fff6bb';
    c.lineWidth = 8;
    c.stroke(tube);
    oval(0, -150, 40, 21, skin);
    oval(0, -150, 12, 9, '#ed7762', 3);
    oval(0, -150, 6, 5, ink);
    label('ぷーっ', -135, -110, 30, '#18669b');
  }
  if (radius >= 2) balloon(radius);
  for (const side of [-1, 1]) {
    c.save();
    c.scale(side, 1);
    c.translate(grip - 2, 8);
    path('M-6 -20Q15 -41 24 -21Q39 1 18 20Q2 35 -13 16L-20 5Q-21 -1 -14 -4Q-22 -14 -6 -20Z', skin, 4);
    path('M-14 -4L3 -8M-17 6L2 4M-11 16L5 13', null, 3);
    c.restore();
  }
  c.restore();
  if (frame.puff && !result) {
    label('プスッ', 137, y - radius - 12, 28, '#18669b');
    oval(110, y - radius + 16, 10, 8, '#ffffffcc');
    oval(124, y - radius + 10, 5, 4, '#ffffffcc');
  }
  if (result) {
    label(out ? 'OUT！' : 'セーフ！', 0, 53, 46, out ? '#e62e47' : '#0870c8');
    if (!out) {
      // 上端のすき間を拡大。ここだけ風船の内側が透けて見える。
      c.save();
      c.translate(141, 127);
      const lens = new Path2D();
      lens.arc(0, 0, 65, 0, Math.PI * 2);
      c.clip(lens);
      c.fillStyle = '#fff';
      c.fillRect(-66, -66, 132, 132);
      const scale = Math.min(16, 88 / gap);
      c.translate(0, mushroomRadius * scale + gap * scale / 2);
      c.scale(scale, scale);
      mushroom(2 / scale);
      oval(0, 0, radius, radius, '#ff91bd44');
      oval(0, 0, radius, radius, null, 2 / scale);
      c.restore();
      // 拡大後の上下の輪郭に目印をつける。
      const offset = gap * scale / 2;
      c.save();
      c.translate(141, 127);
      c.strokeStyle = '#145297';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(0, -offset);
      c.lineTo(0, offset);
      for (const edge of [-offset, offset]) {
        c.moveTo(-8, edge);
        c.lineTo(8, edge);
      }
      c.stroke();
      c.restore();
      oval(141, 127, 65, 65, null, 5);
    }
  }
  c.restore();
};
