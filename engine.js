// Pregame measurement engine. Plain script: works in the browser and in Node 22+ (global WebSocket).
//
// How it measures: each speed-test server keeps a WebSocket open and answers "PING <t>" with "PONG <t>".
// One message there and back on an open connection is one network round trip, the same thing a game's
// ping counter shows (games use UDP, which is usually a few ms quicker than this).

const PingEngine = (() => {
  const CONNECT_TIMEOUT = 5000;
  const PING_TIMEOUT = 1500;   // a reply slower than this counts as a dropped packet
  const GAP = 40;              // ms between pings on one connection

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // Open a socket and wait for the server's HELLO. Resolves with a small wrapper, or null.
  function connect(host) {
    return new Promise((resolve) => {
      let ws;
      let waiting = null;
      const timer = setTimeout(() => finish(null), CONNECT_TIMEOUT);
      function finish(v) {
        clearTimeout(timer);
        if (!v) try { ws && ws.close(); } catch {}
        resolve(v);
      }
      try { ws = new WebSocket(`wss://${host}/ws`); } catch { return finish(null); }
      const conn = {
        host,
        ping() {
          return new Promise((res) => {
            const start = performance.now();
            const t = setTimeout(() => { waiting = null; res(null); }, PING_TIMEOUT);
            waiting = () => { clearTimeout(t); waiting = null; res(performance.now() - start); };
            try { ws.send('PING ' + Date.now()); } catch { clearTimeout(t); waiting = null; res(null); }
          });
        },
        close() { try { ws.close(); } catch {} },
      };
      ws.onopen = () => { try { ws.send('HI'); } catch { finish(null); } };
      ws.onmessage = (e) => {
        const m = String(e.data);
        if (m.startsWith('HELLO')) return finish(conn);
        if (m.startsWith('PONG') && waiting) waiting();
      };
      ws.onerror = () => finish(null);
      ws.onclose = () => { if (waiting) waiting = null; };
    });
  }

  // Try a city's servers, keep the one with the quickest route. Returns { conn, warm: [rtts] } or null.
  async function pickServer(hosts) {
    const tryHosts = async (list) => {
      const opened = (await Promise.all(list.map(connect))).filter(Boolean);
      const scored = [];
      for (const c of opened) {
        const r = [];
        for (let i = 0; i < 3; i++) { const v = await c.ping(); if (v != null) r.push(v); }
        scored.push({ conn: c, warm: r, best: r.length ? Math.min(...r) : Infinity });
      }
      scored.sort((a, b) => a.best - b.best);
      scored.slice(1).forEach((s) => s.conn.close());
      return scored.length && scored[0].best < Infinity ? scored[0] : (scored[0] && scored[0].conn.close(), null);
    };
    return (await tryHosts(hosts.slice(0, 2))) || (await tryHosts(hosts.slice(2)));
  }

  async function measureCity(entry, samples, onSample, isStopped) {
    const picked = await pickServer(entry.hosts);
    if (!picked) return { city: entry.city, cc: entry.cc, failed: true, rtts: [] };
    const rtts = [];
    for (let i = 0; i < samples && !isStopped(); i++) {
      const v = await picked.conn.ping();
      rtts.push(v);
      onSample(entry.city, v);
      await sleep(GAP);
    }
    picked.conn.close();
    return { city: entry.city, cc: entry.cc, host: picked.conn.host, rtts };
  }

  // Measure many cities, a few at a time. Calls onProgress({ city, rtt, done, total }) on every sample.
  function run(entries, { samples = 20, concurrency = 16, onSample = () => {}, onCity = () => {} } = {}) {
    let stopped = false;
    const queue = entries.slice();
    const results = [];
    const worker = async () => {
      while (queue.length && !stopped) {
        const e = queue.shift();
        const r = await measureCity(e, samples, onSample, () => stopped);
        if (stopped) return;
        r.stats = stats(r.rtts);
        results.push(r);
        onCity(r);
      }
    };
    const done = Promise.all(Array.from({ length: Math.min(concurrency, entries.length) }, worker)).then(() => results);
    return { done, stop: () => { stopped = true; } };
  }

  function stats(rtts) {
    const ok = rtts.filter((v) => v != null);
    if (!ok.length) return null;
    const s = ok.slice().sort((a, b) => a - b);
    const q = (p) => s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))];
    const median = q(0.5);
    let jit = 0;
    for (let i = 1; i < ok.length; i++) jit += Math.abs(ok[i] - ok[i - 1]);
    const jitter = ok.length > 1 ? jit / (ok.length - 1) : 0;
    const spikeAt = median + Math.max(30, median * 0.5);
    const mean = ok.reduce((a, b) => a + b, 0) / ok.length;
    return {
      min: s[0], median, mean, p90: q(0.9), jitter,
      spikes: ok.filter((v) => v > spikeAt).length,
      loss: (rtts.length - ok.length) / rtts.length,
      count: rtts.length,
    };
  }

  // Wi-Fi vs cable. On Wi-Fi your quickest round trips are close to what a cable would give every time:
  // the spread above them is mostly the radio waiting for airtime. So the cable figure is the floor plus
  // a little, and Wi-Fi's cost is the rest. Tested on a cable, Wi-Fi adds a typical 3-12 ms on top.
  function estimate(st, mode) {
    if (!st) return null;
    if (mode === 'wifi') {
      // Spikes pull the average up; a cable has far fewer of them, so part of that pull counts too.
      const spread = st.median - st.min;
      const cost = Math.min(40, 1.5 + 0.6 * spread + 0.3 * Math.max(0, st.mean - st.median));
      const cable = Math.min(st.median, Math.max(st.min + 0.5, st.median - cost));
      return { wifi: st.median, cable, wifiCost: st.median - cable, wifiJitter: st.jitter, cableJitter: Math.max(0.5, st.jitter * 0.3) };
    }
    return { cable: st.median, wifi: st.median + 5, wifiLow: st.median + 3, wifiHigh: st.median + 12, wifiCost: 5,
      cableJitter: st.jitter, wifiJitter: st.jitter + 4 };
  }

  return { run, stats, estimate, connect };
})();

if (typeof module !== 'undefined') module.exports = PingEngine;
