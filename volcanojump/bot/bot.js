module.exports = (game, host) => {
  let held = 0;
  return () => {
    const d = game.debug(); let best = -1, bestY = -1e9, bestDx = 0;
    const apex = d.vy > 0 ? d.py + d.vy * d.vy / (2 * d.g) : d.py;
    for (let i = 0; i < d.N; i++) {
      if (!d.plOn[i] || d.plState[i] > 0) continue;
      const top = d.plY[i]; if (top > apex - host.u * 0.01 || top < d.lavaY) continue;
      const t = (d.vy + Math.sqrt(Math.max(0, d.vy * d.vy + 2 * d.g * (d.py - top)))) / d.g;
      let dx = d.plX[i] + d.plVx[i] * t - d.px; if (dx > d.sw / 2) dx -= d.sw; if (dx < -d.sw / 2) dx += d.sw;
      if (Math.abs(dx) > host.u * 1.25 * Math.max(0, t - 0.08) + d.plW[i] / 2) continue;
      if (top > bestY) { bestY = top; best = i; bestDx = dx; }
    }
    const e = best < 0 ? 0 : bestDx - d.vx / 7;
    const want = e > host.u * 0.02 ? 1 : e < -host.u * 0.02 ? -1 : 0;
    if (want !== held) { if (held) game.touchUp(1, 0, 0); if (want) game.touchDown(1, want < 0 ? 100 : host.w - 100, 400); held = want; }
  };
};
