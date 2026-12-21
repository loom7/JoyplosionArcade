"use strict";
// Takt-Test: Ein Kreis blinkt im Takt der Musik. Tippe genau auf den Schlag; angezeigt wird, wie viele
// Millisekunden du daneben lagst. Dient zum Beurteilen der Ton-Verzögerung im Web.
(function () {
  let A, hits, last, flash;
  Arcade.register({
    id: 'takt', title: 'Takt-Test', howTo: 'Tippe 16-mal genau auf den Schlag der Bassdrum.',
    song: { bpm: 110, lead: [72,0,0,0,76,0,0,0,79,0,0,0,76,0,0,0], bass: [48,0,0,0,48,0,0,0,43,0,0,0,43,0,0,0], kick: 'x...x...x...x...', snare: '................', hat: '..x...x...x...x.' },
    init(api) { A = api; hits = []; last = null; flash = 0; },
    touch(type) { if (type !== 'down') return; const b = A.beat(); if (b < 0) return; const off = (b - Math.round(b)) * 60000 / 110; hits.push(off); last = off; flash = 1; A.sfx('tap'); A.addScore(Math.max(0, 100 - Math.round(Math.abs(off)))); if (hits.length >= 16) A.gameOver(); },
    update(dt) { flash = Math.max(0, flash - dt * 3); },
    render(x) {
      x.fillStyle = '#101820'; x.fillRect(0, 0, A.w, A.h);
      const b = A.beat(), ph = b < 0 ? 0 : b - Math.floor(b), r = 150 - 60 * ph;
      x.fillStyle = ph < 0.12 ? '#f9f002' : '#2ec4b6'; x.beginPath(); x.arc(A.w / 2, A.h * 0.5, r, 0, 7); x.fill();
      x.font = 'bold 30px monospace'; x.textAlign = 'center'; x.fillStyle = '#fff';
      x.fillText(hits.length + ' / 16 Tipps', A.w / 2, A.h * 0.2);
      if (last !== null) x.fillText('letzter Tipp: ' + (last > 0 ? '+' : '') + Math.round(last) + ' ms ' + (last > 0 ? '(zu spät)' : '(zu früh)'), A.w / 2, A.h * 0.82);
      if (hits.length) { const m = hits.reduce((a, c) => a + c, 0) / hits.length; x.fillStyle = '#f9f002'; x.fillText('Mittel: ' + (m > 0 ? '+' : '') + Math.round(m) + ' ms', A.w / 2, A.h * 0.9); }
    }
  });
})();
