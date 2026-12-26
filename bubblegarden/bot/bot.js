// Portierung von /home/claude/bots/Bot29Bubble.kt
const COLS = 13, MAXR = 12, N = COLS * MAXR;
module.exports = (g, host) => {
  let phase = 0, nextT = 1.2, aim = 1.57, swap = false, parity = 0, seed = 7;
  const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  const off = rr => ((rr + parity) & 1) === 1;
  const rowCols = rr => off(rr) ? COLS - 1 : COLS;
  const neigh = i => {
    const rr = (i / COLS) | 0, cc = i % COLS, nb = [];
    const add = (r, c) => { if (r >= 0 && r < MAXR && c >= 0 && c < rowCols(r)) nb.push(r * COLS + c); };
    add(rr, cc - 1); add(rr, cc + 1); const a = off(rr) ? cc : cc - 1;
    add(rr - 1, a); add(rr - 1, a + 1); add(rr + 1, a); add(rr + 1, a + 1); return nb;
  };
  const ev = (grid, idx, col) => {
    const gc = grid.slice(); gc[idx] = col;
    const mark = new Int32Array(N); let stack = [idx], gn = 0; mark[idx] = 1;
    while (stack.length) { const i = stack.pop(); gn++; for (const j of neigh(i)) if (!mark[j] && gc[j] === col) { mark[j] = 1; stack.push(j); } }
    const row = (idx / COLS) | 0;
    if (gn < 3) return (gn === 2 ? 12 : 0) - row * 4 - (row >= 7 ? 60 : 0);
    for (let i = 0; i < N; i++) if (mark[i] === 1) gc[i] = 0;
    mark.fill(0); stack = [];
    for (let c = 0; c < rowCols(0); c++) if (gc[c]) { mark[c] = 2; stack.push(c); }
    while (stack.length) { const i = stack.pop(); for (const j of neigh(i)) if (!mark[j] && gc[j]) { mark[j] = 2; stack.push(j); } }
    let dropped = 0; for (let i = 0; i < N; i++) if (gc[i] && !mark[i]) dropped++;
    return 100 + gn * 10 + dropped * 25;
  };
  return () => {
    const s = g.debug(); if (s.dead) return;
    const t = host.time, { R, cx, shooterY: sy } = s, d = host.h * 0.3;
    const ax = a => cx + Math.cos(a) * d, ay = a => sy - Math.sin(a) * d;
    if (phase === 0) {
      if (t >= nextT && !s.flying && s.loadAnim >= 1 && s.slide <= 0) {
        parity = s.parity;
        let best = -1e9, bestA = 1.57, bestSwap = false;
        for (let a = 0.2; a < 2.95; a += 0.035) {
          let x = cx, y = sy, vx = Math.cos(a), vy = -Math.sin(a), idx = -1; const step = R * 0.35;
          for (let k = 0; k < 700; k++) {
            x += vx * step; y += vy * step;
            if (x < s.left + R) { x = 2 * (s.left + R) - x; vx = Math.abs(vx); }
            if (x > s.right - R) { x = 2 * (s.right - R) - x; vx = -Math.abs(vx); }
            if (y - R <= s.top || s.collides(x, y)) { idx = s.findSnap(x, y); break; }
          }
          if (idx >= 0) {
            const bounce = (a < 0.6 || a > 2.54) ? 6 : 0;
            const e1 = ev(s.grid, idx, s.cur) - bounce, e2 = ev(s.grid, idx, s.next) - bounce - 5;
            if (e1 > best) { best = e1; bestA = a; bestSwap = false; }
            if (e2 > best) { best = e2; bestA = a; bestSwap = true; }
          }
        }
        aim = bestA + (rnd() - 0.5) * 0.012; swap = bestSwap;
        if (swap) { g.touchDown(1, s.nxX, s.nxY); g.touchUp(1, s.nxX, s.nxY); nextT = t + 0.25; phase = 1; }
        else { g.touchDown(1, ax(aim + 0.08), ay(aim + 0.08)); nextT = t + 0.18; phase = 2; }
      }
    } else if (phase === 1) { if (t >= nextT) { g.touchDown(1, ax(aim + 0.08), ay(aim + 0.08)); nextT = t + 0.18; phase = 2; } }
    else if (phase === 2) { if (t >= nextT) { g.touchMove(1, ax(aim), ay(aim)); nextT = t + 0.12; phase = 3; } }
    else if (t >= nextT) { g.touchUp(1, ax(aim), ay(aim)); nextT = t + 0.45; phase = 0; }
  };
};
