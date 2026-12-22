// Learning the game's real ping from matches you log.
//
// Every logged match is one data point: x = what Pregame measured for that server and connection,
// y = the ping the game showed. Nothing is predicted until a game has MIN points. Then Pregame fits
//     in-game ≈ a × app + b
// with Theil–Sen (the median of the slopes between every pair of points, then the median intercept),
// which one strange match can't drag around the way an average would. Points measured on different
// networks are what spread x out and make the slope learnable. While every point sits at about the
// same app value there is no slope to learn yet, so a is held at 1 until the spread is there.
// Matches on the same internet provider are used when there are enough of them, otherwise all.

const Calibration = (() => {
  const MIN = 3;
  const SPREAD = 10;   // two points must be at least this many ms apart (app side) to say anything about slope
  const median = (xs) => {
    const s = xs.slice().sort((p, q) => p - q);
    const m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  function fit(entries, game, isp) {
    const all = entries.filter((e) => e.game === game);
    const mine = isp ? all.filter((e) => e.isp === isp) : [];
    const pts = mine.length >= MIN ? mine : all;
    const scope = pts === mine ? 'isp' : 'all';
    const n = pts.length;
    if (n < MIN) return { ready: false, n, need: MIN - n };

    const slopes = [];
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = pts[j].ours - pts[i].ours;
        if (Math.abs(dx) >= SPREAD) slopes.push((pts[j].real - pts[i].real) / dx);
      }
    }
    const learnedSlope = slopes.length >= 2;
    const a = learnedSlope ? clamp(median(slopes), 0.5, 2.5) : 1;
    const b = median(pts.map((p) => p.real - a * p.ours));
    const misses = pts.map((p) => Math.abs(p.real - (a * p.ours + b)));
    const err = Math.max(3, 1.4826 * median(misses));
    const xs = pts.map((p) => p.ours);
    const lo = Math.min(...xs), hi = Math.max(...xs);
    const typical = median(pts.map((p) => p.real));
    const confident = err <= Math.max(8, 0.15 * typical);

    // Error grows the further a server sits outside the app values it has seen.
    const errAt = (x) => err + 0.2 * Math.max(0, lo - x, x - hi) * (learnedSlope ? 1 : 1.5);
    const predict = (x) => Math.max(1, a * x + b);
    return { ready: true, n, scope, a, b, err, lo, hi, learnedSlope, confident, predict, errAt };
  }

  // A logged ping far from the chosen server but close to another one probably came from that other one.
  function suspect(real, chosen, others) {
    if (Math.abs(real - chosen.ours) <= Math.max(25, 0.4 * real)) return null;
    let best = null;
    for (const o of others) {
      const d = Math.abs(real - o.ours);
      if (d <= Math.max(15, 0.2 * real) && (!best || d < best.d)) best = { ...o, d };
    }
    return best;
  }

  return { fit, suspect, MIN };
})();

if (typeof module !== 'undefined') module.exports = Calibration;
