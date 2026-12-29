// Zielt auf die unterste lebende Figur (mit Vorhalt), weicht Blasen aus.
module.exports = (game, host) => (tick) => {
  if (tick % 4) return;
  const d = game.debug(), u = host.u;
  let goal = d.subX, best = 1e9;
  for (let c = 0; c < d.cols; c++) for (let r = 4; r >= 0; r--) if (d.alive[r * d.cols + c]) {
    const y = d.fy + r * d.sy, x = d.fx + c * d.sx + d.dir * u * 0.14 * (d.subY - y) / (u * 1.35);
    const s = Math.abs(x - d.subX) - r * u * 0.05;
    if (s < best) { best = s; goal = x; }
    break;
  }
  if (d.mOn) { const x = d.mx + d.mDir * u * 0.38 * 0.55; if (x > d.left && x < d.right) goal = x; }
  const danger = (x) => d.bon.some((on, j) => on && d.by[j] > d.subY - u * 0.3 && d.by[j] < d.subY + u * 0.03 && Math.abs(d.bx[j] - x) < u * 0.11);
  if (danger(goal) || danger(d.subX)) {
    for (let k = 1; k < 20; k++) {
      const a = d.subX + k * u * 0.04, b = d.subX - k * u * 0.04;
      if (a < d.right && !danger(a)) { goal = a; break; }
      if (b > d.left && !danger(b)) { goal = b; break; }
    }
  }
  game.touchDown(1, 800, 600);
  game.touchMove(1, 800 + (goal - d.subX) / 1.25, 600);
  game.touchUp(1, 800, 600);
};
