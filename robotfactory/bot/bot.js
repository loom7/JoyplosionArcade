let phase = 0;
module.exports = (game, host) => (tick) => {
  const d = game.debug();
  if (d.front < 0 || d.color === 2 || d.x < host.w * 0.3 || tick % 8 !== 0) return;
  const dir = d.color === d.mapTop ? 0 : 1, x = host.w * 0.4;
  if (phase++ % 2 === 0) { const y = dir === 0 ? host.h * 0.3 : host.h * 0.8; game.touchDown(1, x, y); game.touchUp(1, x, y); }
  else { const y = host.h * 0.5, y2 = y + (dir === 0 ? -90 : 90); game.touchDown(2, x, y); game.touchMove(2, x, y2); game.touchUp(2, x, y2); }
};
