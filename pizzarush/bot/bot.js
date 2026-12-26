// Portierung von Bot24Pizza.kt
module.exports = (game, host) => {
  let nextThink = 0.3, target = -1, down = false, lastThrow = 0;
  const thrown = new Map();
  let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  function choose(d) {
    const { U, SY, speed, roadL, roadR, px, diff, boxes } = d;
    let best = px, bestC = Infinity; const n = 24;
    for (let ci = 0; ci <= n; ci++) {
      const cx = roadL + U * 0.045 + (roadR - roadL - U * 0.09) * ci / n;
      let cost = Math.abs(cx - px) / U * 25;
      for (let i = 0; i < d.oUse.length; i++) {
        if (!d.oUse[i]) continue;
        const tp = d.oT[i];
        if (tp === 7) continue;
        if (d.oS[i] === 2 && tp !== 9) continue;
        const v = speed + d.ovy[i];
        for (let tau = 0; tau <= 1.5; tau += 0.08) {
          const y = d.oy[i] + v * tau;
          if (Math.abs(y - SY) < d.ol[i] * 0.42 + U * 0.08) {
            let x = d.ox[i];
            if (tp === 0 || tp === 8) {
              if (d.oS[i] === 1) x = d.ox[i] + d.ovx[i] * tau;
              else if (d.oS[i] === 0 && d.oy[i] < d.oTrig[i]) x = d.ox[i] + d.ovx[i] * Math.max(0, tau - (d.oTrig[i] - d.oy[i]) / v);
            } else if (tp === 1 && d.oV[i] === 0 && d.oS[i] !== 3) {
              const t0 = d.oS[i] === 1 ? 0 : Math.max(0, (d.oTrig[i] - d.oy[i]) / v);
              x = d.ox[i] + d.ovx[i] * Math.max(0, tau - t0);
            } else if (tp === 2) x = Math.min(roadR - d.ow[i] * 0.6, Math.max(roadL + d.ow[i] * 0.6, d.oBx[i] + Math.sin((d.oA[i] + tau) * (2.2 + diff * 1.4)) * U * 0.1));
            const reach = d.ow[i] * 0.42 + U * 0.028 + U * 0.035;
            if (Math.abs(cx - x) < reach) cost += tp === 9 ? (boxes < 10 ? -300 / (tau + 0.5) : 0) : tp === 5 ? 60 / (tau + 0.3) : tp === 6 ? 150 / (tau + 0.3) : 1000 / (tau + 0.3);
          }
        }
      }
      if (cost < bestC) { bestC = cost; best = cx; }
    }
    return best;
  }
  return (tick) => {
    const t = host.time; let d = game.debug();
    if (d.ended) return;
    const { U, W, H, SY, speed } = d;
    const land = SY - U * 0.04 - speed * 0.34;
    if (t - lastThrow > 0.18 && d.boxes > 0) {
      for (let k = 0; k < d.hUse.length; k++) {
        if (!d.hUse[k] || d.hOrd[k] !== 1) continue;
        const y = d.hy[k] + d.hl[k] * 0.5;
        const err = ((k * 7919 + 13) % 100 - 50) / 50 * U * 0.035;
        const last = thrown.has(k) ? thrown.get(k) : -9;
        if (y - (land + err) > -U * 0.02 && y - land < U * 0.09 && last < t - 3) {
          if (!thrown.has(k) && rnd() < 0.04) { thrown.set(k, t); continue; }
          const x = (k < d.hUse.length / 2 ? 0.12 : 0.88) * W;
          game.touchDown(2, x, 0.55 * H); game.touchUp(2, x, 0.55 * H);
          thrown.set(k, t); lastThrow = t; break;
        }
      }
    }
    if (!down && t > 0.3) { game.touchDown(1, 0.5 * W, 0.92 * H); down = true; }
    if (t >= nextThink) { nextThink = t + 0.15; target = choose(game.debug()); }
    if (down && target > 0) {
      d = game.debug();
      let fx = (d.steerFx + (target - d.steerPx) / 1.3) / W;
      if (fx < 0.02 || fx > 0.98) { game.touchUp(1, 0.5 * W, 0.92 * H); game.touchDown(1, 0.5 * W, 0.92 * H); fx = 0.5; }
      game.touchMove(1, fx * W, 0.92 * H);
    }
  };
};
