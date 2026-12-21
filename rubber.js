"use strict";
// Rubber Ballz Web – vereinfachter Breakout: Schläger ziehen, Steinreihen rücken nach, Power-ups Multiball und Breit.
(function () {
  const COLS = 14, ROWS = 12, PAL = ['#ff4d6d', '#ff9f1c', '#f9f002', '#2ec4b6', '#4d9dff', '#c77dff'];
  let A, bricks, kind, balls, px, pw, wideT, t, rowT, parts, caps, L, R, T, cw, ch, gridTop, danger;
  function addRow() {
    for (let r = ROWS - 1; r > 0; r--) for (let c = 0; c < COLS; c++) { bricks[r * COLS + c] = bricks[(r - 1) * COLS + c]; kind[r * COLS + c] = kind[(r - 1) * COLS + c]; }
    const gap = Math.random() < 0.4 ? Math.floor(Math.random() * COLS) : -1, col = Math.floor(Math.random() * PAL.length);
    for (let c = 0; c < COLS; c++) { const on = c !== gap && c !== gap + 1; bricks[c] = on ? 1 + (t > 40 && Math.random() < 0.15 ? 1 : 0) + col * 10 : 0; kind[c] = on && Math.random() < 0.07 ? 1 + Math.floor(Math.random() * 2) : 0; }
  }
  function newBall(x, y, a) { const sp = 560; balls.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp }); }
  const g = {
    id: 'rubber', title: 'Rubber Ballz Web', howTo: 'Finger ziehen bewegt den Schläger. Kein Ball darf unten herausfallen.',
    song: { bpm: 150,
      lead: [74,0,86,0,81,0,77,0,74,0,77,81,0,0,84,0, 86,0,0,81,0,0,77,0,79,0,81,0,0,0,0,0, 70,0,82,0,77,0,74,0,70,0,74,77,0,0,81,0, 79,0,0,76,0,0,72,0,76,0,79,0,84,0,0,0],
      bass: [50,0,62,0,0,50,0,62,0,50,62,0,50,0,62,0, 50,0,62,0,0,50,0,62,0,50,62,0,50,0,62,0, 46,0,58,0,0,46,0,58,0,46,58,0,46,0,58,0, 48,0,60,0,0,48,0,60,0,48,60,0,48,0,60,0],
      kick: 'x.....x.x..x....', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.x.' },
    init(api) {
      A = api; L = 120; R = A.w - 120; T = 90; cw = (R - L) / COLS; ch = 34; gridTop = T + 80; danger = A.h * 0.78;
      bricks = new Array(ROWS * COLS).fill(0); kind = new Array(ROWS * COLS).fill(0); balls = []; parts = []; caps = [];
      px = A.w / 2; pw = 190; wideT = 0; t = 0; rowT = 0;
      for (let i = 0; i < 4; i++) addRow();
      newBall(px, A.h * 0.8, -Math.PI / 2 + 0.3);
    },
    touch(type, x) { if (type !== 'up') px = Math.max(L + pw / 2, Math.min(R - pw / 2, x)); },
    debugBalls() { return balls; },
    update(dt) {
      t += dt; rowT += dt; const speedUp = 1 + Math.min(0.8, t / 110);
      if (rowT > Math.max(3.6, 10 - t * 0.065)) { rowT = 0; addRow(); }
      if (wideT > 0) { wideT -= dt; if (wideT <= 0) pw = 190; }
      const py = A.h * 0.88, br = 14;
      for (let i = balls.length - 1; i >= 0; i--) {
        const b = balls[i]; let steps = 3;
        while (steps--) {
          b.x += b.vx * dt * speedUp / 3; b.y += b.vy * dt * speedUp / 3;
          if (b.x < L + br) { b.x = L + br; b.vx = Math.abs(b.vx); } if (b.x > R - br) { b.x = R - br; b.vx = -Math.abs(b.vx); }
          if (b.y < T + br) { b.y = T + br; b.vy = Math.abs(b.vy); }
          if (b.vy > 0 && b.y > py - br && b.y < py + 20 && Math.abs(b.x - px) < pw / 2 + br) {
            const a = -Math.PI / 2 + (b.x - px) / (pw / 2) * 1.05, sp = Math.hypot(b.vx, b.vy); b.vx = Math.cos(a) * sp; b.vy = Math.sin(a) * sp; b.y = py - br; A.sfx('hit');
          }
          const c = Math.floor((b.x - L) / cw), r = Math.floor((b.y - gridTop) / ch);
          if (c >= 0 && c < COLS && r >= 0 && r < ROWS && bricks[r * COLS + c] % 10 > 0) {
            const idx = r * COLS + c, bx = L + c * cw, by = gridTop + r * ch;
            const dx = Math.min(b.x - bx, bx + cw - b.x), dy = Math.min(b.y - by, by + ch - b.y);
            if (dx < dy) b.vx = -b.vx; else b.vy = -b.vy;
            bricks[idx] -= 1; A.sfx('brick');
            if (bricks[idx] % 10 === 0) {
              const col = PAL[Math.floor(bricks[idx] / 10)]; bricks[idx] = 0; A.addScore(10);
              for (let k = 0; k < 8; k++) parts.push({ x: bx + cw / 2, y: by + ch / 2, vx: (Math.random() - 0.5) * 500, vy: (Math.random() - 0.5) * 500, l: 0.5, c: col });
              if (kind[idx]) { caps.push({ x: bx + cw / 2, y: by + ch / 2, k: kind[idx] }); kind[idx] = 0; }
            }
            break;
          }
        }
        if (b.y > A.h + 30) balls.splice(i, 1);
      }
      for (let i = caps.length - 1; i >= 0; i--) { const c = caps[i]; c.y += 260 * dt;
        if (c.y > py - 20 && c.y < py + 30 && Math.abs(c.x - px) < pw / 2 + 20) { A.sfx('power'); A.addScore(25);
          if (c.k === 1) { const n = balls.length; for (let j = 0; j < n && balls.length < 12; j++) { newBall(balls[j].x, balls[j].y, -Math.PI / 2 + (Math.random() - 0.5)); } } else { pw = 300; wideT = 10; }
          caps.splice(i, 1); } else if (c.y > A.h + 40) caps.splice(i, 1); }
      for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 900 * dt; p.l -= dt; if (p.l <= 0) parts.splice(i, 1); }
      let low = 0; for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (bricks[r * COLS + c] % 10 > 0) low = Math.max(low, gridTop + (r + 1) * ch);
      if (balls.length === 0 || low >= danger) A.gameOver();
    },
    render(x) {
      x.fillStyle = '#0b1030'; x.fillRect(0, 0, A.w, A.h); x.fillStyle = '#05081c'; x.fillRect(L, T, R - L, A.h - T);
      x.strokeStyle = '#ff3030'; x.lineWidth = 4; x.setLineDash([18, 12]); x.beginPath(); x.moveTo(L, danger); x.lineTo(R, danger); x.stroke(); x.setLineDash([]);
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) { const v = bricks[r * COLS + c]; if (v % 10 === 0) continue;
        const bx = L + c * cw, by = gridTop + r * ch; x.fillStyle = PAL[Math.floor(v / 10)]; x.fillRect(bx + 3, by + 3, cw - 6, ch - 6);
        x.strokeStyle = v % 10 > 1 ? '#ffd700' : '#000'; x.lineWidth = v % 10 > 1 ? 4 : 2; x.strokeRect(bx + 3, by + 3, cw - 6, ch - 6);
        if (kind[r * COLS + c]) { x.fillStyle = '#000'; x.beginPath(); x.arc(bx + cw / 2, by + ch / 2, 11, 0, 7); x.fill(); x.fillStyle = kind[r * COLS + c] === 1 ? '#ff2bd6' : '#00f0ff'; x.beginPath(); x.arc(bx + cw / 2, by + ch / 2, 7, 0, 7); x.fill(); } }
      for (const p of parts) { x.globalAlpha = Math.max(0, p.l * 2); x.fillStyle = p.c; x.fillRect(p.x - 4, p.y - 4, 8, 8); } x.globalAlpha = 1;
      for (const c of caps) { x.fillStyle = c.k === 1 ? '#ff2bd6' : '#00f0ff'; x.beginPath(); x.arc(c.x, c.y, 16, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 3; x.stroke(); }
      const py = A.h * 0.88; x.fillStyle = wideT > 0 ? '#00f0ff' : '#fff'; x.fillRect(px - pw / 2, py, pw, 18);
      for (const b of balls) { x.fillStyle = '#fff'; x.beginPath(); x.arc(b.x, b.y, 14, 0, 7); x.fill(); x.strokeStyle = '#000'; x.lineWidth = 3; x.stroke(); }
      x.strokeStyle = '#4d9dff'; x.lineWidth = 6; x.strokeRect(L, T, R - L, A.h - T + 10);
    }
  };
  Arcade.register(g);
})();
