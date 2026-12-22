// Portierung von bots/Bot27Ninja.kt
module.exports = (game, host) => {
  let want = true, pendingT = -1, pendingV = true, cur = true, started = false, seed = 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  return () => {
    const s = game.debug(); if (s.dead) return;
    const u = host.u, t = host.time, { px, py, vx, vy, attached: att, hookX: hx, hookY: hy } = s;
    const sp = Math.sqrt(vx * vx + vy * vy);
    if (!started) { game.touchDown(1, 0.5, 0.5); started = true; cur = true; }
    if (att >= 0) {
      const a = Math.atan2(-vy, vx);
      want = !(vx > 0 && vy < 0 && px > hx[att] && (a > 0.62 || (sp < u * 0.9 && px > hx[att] + u * 0.1)));
    } else {
      const tg = s.target;
      if (tg >= 0) {
        const dx = hx[tg] - px;
        want = (dx > u * 0.05 && (vy > u * 0.25 || py > hy[tg] + u * 0.38)) || py > host.h * 0.62;
      } else want = py > host.h * 0.5;
    }
    if (want !== cur && pendingT < 0) { pendingT = t + 0.10 + rnd() * 0.06; pendingV = want; }
    if (pendingT >= 0 && t >= pendingT) {
      pendingT = -1;
      if (pendingV !== cur) { cur = pendingV; if (cur) game.touchDown(1, 0.5, 0.5); else game.touchUp(1, 0.5, 0.5); }
    }
  };
};
