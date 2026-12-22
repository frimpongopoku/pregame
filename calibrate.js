// Calibration: you tell Pregame what ping the game actually showed, and it shifts its numbers to match.
//
// Each saved match is { t, game, mode, conn, city, ours, real, isp }:
//   mode = how this device was connected for the test, conn = how the console was connected for the match,
//   ours = Pregame's own figure for that server and connection before any adjustment.
// Two kinds of correction come out of them:
//   game offset    — same connection for both: the gap between Pregame and the game itself (one per game).
//   estimate offset — different connections: how far off the Wi-Fi/cable estimate was (one per direction).
// The last 5 matches count, and matches on the same internet provider are preferred when there are any.

const Calibration = (() => {
  const KEEP = 5;
  const LIMIT = 60;
  const clamp = (v) => Math.max(-LIMIT, Math.min(LIMIT, v));
  const median = (xs) => {
    const s = xs.slice().sort((a, b) => a - b);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };

  // entries are newest first
  function pick(entries, test, isp) {
    const all = entries.filter(test);
    const mine = isp ? all.filter((e) => e.isp === isp) : [];
    return (mine.length ? mine : all).slice(0, KEEP);
  }

  function offsets(entries, isp) {
    const game = {}, gameN = {}, est = {}, estN = {};
    for (const g of ['fc', 'fn']) {
      const p = pick(entries, (e) => e.game === g && e.conn === e.mode, isp);
      game[g] = p.length ? clamp(median(p.map((e) => e.real - e.ours))) : 0;
      gameN[g] = p.length;
    }
    for (const k of ['wifi>cable', 'cable>wifi']) {
      const [m, c] = k.split('>');
      const p = pick(entries, (e) => e.mode === m && e.conn === c, isp);
      est[k] = p.length ? clamp(median(p.map((e) => e.real - e.ours - game[e.game]))) : 0;
      estN[k] = p.length;
    }
    return { game, gameN, est, estN };
  }

  return { offsets };
})();

if (typeof module !== 'undefined') module.exports = Calibration;
