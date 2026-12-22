{
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ms = (v) => Math.round(v);
  const signed = (v) => (ms(v) > 0 ? '+' : ms(v) < 0 ? '−' : '±') + Math.abs(ms(v));

  const store = {
    get(k, d) { try { const v = localStorage.getItem('pregame:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('pregame:' + k, JSON.stringify(v)); } catch {} },
  };

  const SAMPLES = 20;
  const BARS = 28;
  const SHOW = { fc: 6, fn: 5 };
  const AFRICA = ['Lagos', 'Johannesburg'];
  const GAME_NAME = { fc: 'FC 27', fn: 'Fortnite' };

  let games = store.get('games', { fc: true, fn: true });
  let mode = store.get('mode', 'wifi');
  let current = null;                  // running test
  let res = null;                      // results on screen: { t, mode, isp, games, fc: [...], fn: [...] }
  let isp = null;                      // { name, city, country, asn }
  const ispReady = ISP.lookup().then((v) => { isp = v; paintIsp(); return v; });

  // ---------- views ----------
  function show(id) {
    for (const v of ['v-start', 'v-test', 'v-res']) $(v).hidden = v !== id;
    window.scrollTo(0, 0);
  }

  function when(t) {
    const d = new Date(t), now = new Date();
    const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return 'Today ' + time;
    return d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ' ' + time;
  }

  function paintIsp() {
    const el = $('isp');
    if (!isp) { el.hidden = true; return; }
    el.hidden = false;
    el.textContent = [isp.name, isp.city].filter(Boolean).join(' · ');
    el.title = isp.asn ? `Your internet provider (network AS${isp.asn})` : 'Your internet provider';
  }

  // ---------- start ----------
  function paintStart() {
    $('game-fc').setAttribute('aria-pressed', games.fc);
    $('game-fn').setAttribute('aria-pressed', games.fn);
    $('mode-wifi').setAttribute('aria-pressed', mode === 'wifi');
    $('mode-cable').setAttribute('aria-pressed', mode === 'cable');
    $('go').disabled = !games.fc && !games.fn;
    $('go').style.opacity = $('go').disabled ? 0.4 : 1;

    const hist = store.get('history', []);
    $('recent-wrap').hidden = !hist.length;
    $('recent').innerHTML = hist.slice(0, 4).map((h) => {
      const parts = [];
      if (h.fc) parts.push(`FC 27 · ${esc(h.fc.city)} <b>${ms(h.fc.ms)}</b>`);
      if (h.fn) parts.push(`Fortnite · ${esc(h.fn.place)} <b>${ms(h.fn.ms)}</b>`);
      const meta = [when(h.t), h.mode === 'wifi' ? 'Wi-Fi' : 'Cable', h.isp].filter(Boolean).map(esc).join(' · ');
      return `<li><span class="when">${meta}</span><span class="vals">${parts.map((x) => `<span>${x}</span>`).join('')}</span></li>`;
    }).join('');

    const saved = store.get('last', null);
    $('resume').hidden = !(saved && Date.now() - saved.t < 36 * 3600 * 1000);
  }

  function toggleGame(key) {
    games = { ...games, [key]: !games[key] };
    store.set('games', games);
    paintStart();
  }
  function setMode(m) { mode = m; store.set('mode', m); paintStart(); }

  // ---------- testing ----------
  function citiesToTest() {
    if (games.fc) return CITIES;
    const want = new Set(FORTNITE.map((f) => f.city));
    return CITIES.filter((c) => want.has(c.city));
  }

  function startTest() {
    const list = citiesToTest();
    const total = list.length * SAMPLES;
    const live = {};
    let done = 0, cities = 0, focus = null;
    const t0 = performance.now();

    $('t-bars').innerHTML = '<i></i>'.repeat(BARS);
    $('t-big').textContent = '--';
    $('t-label').textContent = 'Finding servers near you';
    $('t-count').textContent = 'Connecting…';
    $('t-spikes').textContent = '';
    $('t-left').textContent = 'Starting…';
    step('s1', 'run', `0 / ${list.length}`);
    step('s2', 'wait', 'next');
    step('s3', 'wait', 'next');
    show('v-test');

    let frame = 0;
    const paint = () => {
      frame = 0;
      $('t-count').textContent = `Sample ${done} / ${total}`;
      if (focus) {
        const r = live[focus].filter((v) => v != null);
        const recent = r.slice(-5).sort((a, b) => a - b);
        if (recent.length) $('t-big').textContent = ms(recent[Math.floor(recent.length / 2)]);
        $('t-label').textContent = `Talking to ${focus} servers`;
        drawBars(live[focus]);
      }
      const pct = done / total;
      step('s2', done ? (pct >= 1 ? 'done' : 'run') : 'wait', done ? Math.round(pct * 100) + '%' : 'next');
      const el = (performance.now() - t0) / 1000;
      if (pct > 0.08) {
        const left = Math.max(1, Math.round(el / pct - el));
        $('t-left').textContent = `About ${left} second${left === 1 ? '' : 's'} left`;
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(paint); };

    const run = PingEngine.run(list, {
      samples: SAMPLES,
      onSample(city, v) {
        (live[city] ||= []).push(v);
        done++;
        const best = (c) => Math.min(...live[c].filter((x) => x != null), Infinity);
        if (!focus || best(city) < best(focus)) focus = city;
        if (done === 1) step('s1', 'done', '');
        schedule();
      },
      onCity(r) {
        cities++;
        if (r.failed) done += SAMPLES - (live[r.city] || []).length;
        step('s1', 'done', `${cities} / ${list.length}`);
        schedule();
      },
    });
    current = run;

    Promise.all([run.done, Promise.race([ispReady, new Promise((r) => setTimeout(r, 1500))])]).then(([results]) => {
      if (current !== run) return;
      current = null;
      step('s2', 'done', '100%');
      step('s3', 'done', '');
      finish(results);
    });
  }

  function step(id, state, val) {
    $(id).dataset.state = state;
    $(id + 'v').textContent = val;
  }

  function drawBars(rtts) {
    const ok = rtts.filter((v) => v != null);
    if (!ok.length) return;
    const sorted = ok.slice().sort((a, b) => a - b);
    const med = sorted[Math.floor(sorted.length / 2)];
    const spikeAt = med + Math.max(30, med * 0.5);
    const top = Math.max(spikeAt * 1.4, sorted[sorted.length - 1], 20);
    const lastN = rtts.slice(-BARS);
    const bars = $('t-bars').children;
    let spikes = 0;
    for (let i = 0; i < BARS; i++) {
      const v = lastN[i];
      const b = bars[i];
      if (v === undefined) { b.style.height = '0%'; b.className = ''; continue; }
      if (v === null) { b.style.height = '100%'; b.className = 'spike'; spikes++; continue; }
      b.style.height = Math.max(4, Math.min(100, (v / top) * 100)) + '%';
      const spike = v > spikeAt;
      if (spike) spikes++;
      b.className = spike ? 'spike' : i >= lastN.length - 2 ? 'new' : 'on';
    }
    $('t-spikes').textContent = spikes ? `${spikes} spike${spikes === 1 ? '' : 's'} so far` : '';
  }

  function stopTest() {
    if (current) { current.stop(); current = null; }
    paintStart();
    show('v-start');
  }

  // ---------- results data ----------
  function finish(results) {
    const byCity = Object.fromEntries(results.map((r) => [r.city, r]));
    const key = (s) => (s ? s.median : Infinity);
    const fc = games.fc ? CITIES.map((c) => ({ city: c.city, stats: byCity[c.city] ? byCity[c.city].stats : null })) : [];
    const fn = games.fn ? FORTNITE.map((f) => ({ ...f, stats: byCity[f.city] ? byCity[f.city].stats : null })) : [];
    fc.sort((a, b) => key(a.stats) - key(b.stats));
    fn.sort((a, b) => key(a.stats) - key(b.stats));

    res = { t: Date.now(), mode, isp: isp && isp.name, ispCity: isp && isp.city, games: { ...games }, fc, fn };
    store.set('last', res);
    expanded.fc = expanded.fn = false;
    cal.game = null;
    renderResults();
    show('v-res');

    const off = offsets();
    const hist = store.get('history', []);
    hist.unshift({
      t: res.t, mode, isp: res.isp,
      fc: fc[0] && fc[0].stats ? { city: fc[0].city, ms: shown('fc', fc[0].stats, mode, off) } : null,
      fn: fn[0] && fn[0].stats ? { place: fn[0].place, ms: shown('fn', fn[0].stats, mode, off) } : null,
    });
    store.set('history', hist.slice(0, 12));
  }

  const other = (c) => (c === 'wifi' ? 'cable' : 'wifi');
  const offsets = () => Calibration.offsets(store.get('cal', []), res && res.isp);

  // Pregame's own figure for a server on a connection, before calibration.
  const raw = (stats, conn) => PingEngine.estimate(stats, res.mode)[conn];

  // The figure shown: own figure, moved by what your real matches taught it.
  function shown(game, stats, conn, off) {
    let v = raw(stats, conn) + off.game[game];
    if (conn !== res.mode) v += off.est[`${res.mode}>${conn}`];
    return Math.max(1, v);
  }

  // ---------- results view ----------
  const tier = (v) => (v <= 45 ? 0 : v <= 80 ? 1 : v <= 120 ? 2 : 3);
  const WORD = ['sharp', 'good', 'playable', 'going to lag'];
  const expanded = { fc: false, fn: false };

  function renderResults() {
    const off = offsets();
    const m = res.mode;
    const fcTop = res.fc[0] && res.fc[0].stats ? res.fc[0] : null;
    const fnTop = res.fn[0] && res.fn[0].stats ? res.fn[0] : null;
    const fcMs = fcTop && shown('fc', fcTop.stats, m, off);
    const fnMs = fnTop && shown('fn', fnTop.stats, m, off);

    $('r-when').textContent = [`Tested on ${m === 'wifi' ? 'Wi-Fi' : 'a cable'}`, res.isp, when(res.t)].filter(Boolean).join(' · ');

    const head = [];
    if (fcTop) head.push(`FC 27 is ${WORD[tier(fcMs)]} through ${fcTop.city}.`);
    if (fnTop) head.push(`Fortnite is ${WORD[tier(fnMs)]} on ${fnTop.region}.`);
    const focus = fcTop || fnTop;
    if (!focus) {
      $('r-chip').textContent = 'NO ANSWER';
      $('r-chip').className = 'chip bad';
      $('r-head').textContent = 'No servers answered.';
      $('r-sub').textContent = 'Check this device is online, then test again.';
      $('r-stab').hidden = true;
      $('c-cal').hidden = true;
    } else {
      const worst = Math.max(fcTop ? tier(fcMs) : 0, fnTop ? tier(fnMs) : 0);
      const st = focus.stats;
      const shaky = st.loss >= 0.02 || st.spikes >= 4;
      const level = worst >= 3 || st.loss >= 0.05 ? 2 : worst === 2 || shaky ? 1 : 0;
      $('r-chip').textContent = ['GOOD TO QUEUE', 'PLAYABLE', 'LAG LIKELY'][level];
      $('r-chip').className = 'chip' + ['', ' warn', ' bad'][level];
      $('r-head').textContent = head.join(' ');

      const est = PingEngine.estimate(st, m);
      let sub = 'Every nearby server, tested at once, lowest ping first. ';
      if (m === 'wifi') {
        const cost = Math.max(1, ms(shown(focus === fcTop ? 'fc' : 'fn', st, 'wifi', off) - shown(focus === fcTop ? 'fc' : 'fn', st, 'cable', off)));
        sub += `Your Wi-Fi adds about ${cost} ms` + (st.spikes ? ' and causes most of your lag spikes.' : '.');
      } else {
        sub += 'On Wi-Fi, expect about 3 to 12 ms more, depending on signal.';
      }
      $('r-sub').textContent = sub;

      $('r-stab').hidden = false;
      $('r-stab-on').textContent = `on ${focus.city}`;
      $('st-jit').textContent = `${ms(st.jitter)} ms`;
      $('st-jit').className = 'mono stat' + (st.jitter > 10 ? ' hot' : '');
      $('st-jit2').textContent = m === 'wifi' ? `cable ~${Math.max(1, ms(est.cableJitter))}` : `Wi-Fi ~${ms(est.wifiJitter)}`;
      $('st-spk').textContent = `${st.spikes}`;
      $('st-spk').className = 'mono stat' + (st.spikes ? ' hot' : '');
      $('st-spk2').textContent = `over ${ms(st.median + Math.max(30, st.median * 0.5))} ms`;
      $('st-drop').textContent = `${(st.loss * 100).toFixed(st.loss && st.loss < 0.1 ? 1 : 0)}%`;
      $('st-drop').className = 'mono stat' + (st.loss >= 0.02 ? ' hot' : '');
      const unsteady = st.jitter > 15 || st.spikes >= 3 || st.loss >= 0.02;
      $('st-advice').textContent = !unsteady
        ? 'Steady. Good for ranked and FUT Champs.'
        : m === 'wifi'
          ? 'Fine for casual games. For FUT Champs or ranked, plug in or move closer to the router.'
          : 'Your line is unsteady even on a cable. Someone may be streaming or downloading; try again in a few minutes.';
      $('c-cal').hidden = false;
    }

    $('c-fc').hidden = !res.games.fc;
    $('c-fc-sub').textContent = `EA servers · ${res.fc.length} cities`;
    renderRows('fc', res.fc.map((r) => ({ stats: r.stats, name: r.city, sub: '' })), off);
    $('c-fn').hidden = !res.games.fn;
    renderRows('fn', res.fn.map((f) => ({ stats: f.stats, name: f.place, sub: f.region })), off);
    $('c-fn-note').hidden = !(fcTop && AFRICA.includes(fcTop.city));

    const n = (off.gameN.fc || 0) + (off.gameN.fn || 0) + (off.estN['wifi>cable'] || 0) + (off.estN['cable>wifi'] || 0);
    $('r-note').textContent = n
      ? `Adjusted to match your real matches${res.isp ? ' on ' + res.isp : ''}. Each city is tested through a public speed-test server there, using the quickest route found.`
      : "These are estimates, not the game's own number. In-game ping usually lands within about 10 ms of them. Add a real match below to make them line up. Each city is tested through a public speed-test server there, using the quickest route found.";

    renderCal(off);
  }

  function renderRows(g, items, off) {
    const limit = expanded[g] ? items.length : SHOW[g];
    $(`c-${g}-rows`).innerHTML = items.slice(0, limit).map((it, i) => {
      if (!it.stats) {
        return `<div class="row dead"><span class="name"><span class="city">${esc(it.name)}</span>${it.sub ? `<span class="sub">${esc(it.sub)}</span>` : ''}</span><span>–</span><span>none</span></div>`;
      }
      const best = i === 0;
      const cell = (conn) => {
        const v = ms(shown(g, it.stats, conn, off));
        return conn === res.mode ? `<span class="meas">${v}</span>` : `<span class="est">~${v}</span>`;
      };
      const subText = [it.sub, best ? (it.sub ? 'likely pick' : 'Lowest ping, so the likely pick') : ''].filter(Boolean).join(' · ');
      const sub = subText ? `<span class="sub">${esc(subText)}</span>` : '';
      return `<div class="row${best ? ' best' : ''}"><span class="name"><span class="city">${esc(it.name)}${best ? '<span class="likely">LIKELY</span>' : ''}</span>${sub}</span>${cell('wifi')}${cell('cable')}</div>`;
    }).join('');
    const more = $(`c-${g}-more`);
    more.hidden = items.length <= SHOW[g];
    more.setAttribute('aria-expanded', expanded[g]);
    more.innerHTML = `${expanded[g] ? 'Show fewer' : `Show all ${items.length}`}<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
  }

  // ---------- calibration card ----------
  const cal = { game: null, conn: null, armReset: false };

  function renderCal(off) {
    const avail = ['fc', 'fn'].filter((g) => res.games[g] && res[g].some((r) => r.stats));
    if (!avail.includes(cal.game)) cal.game = avail[0] || 'fc';
    if (!cal.conn) cal.conn = res.mode;

    $('cal-games').hidden = avail.length < 2;
    $('cal-g-fc').setAttribute('aria-pressed', cal.game === 'fc');
    $('cal-g-fn').setAttribute('aria-pressed', cal.game === 'fn');
    $('cal-c-wifi').setAttribute('aria-pressed', cal.conn === 'wifi');
    $('cal-c-cable').setAttribute('aria-pressed', cal.conn === 'cable');

    const sel = $('cal-server');
    const keep = sel.dataset.game === cal.game ? sel.value : null;
    sel.dataset.game = cal.game;
    sel.innerHTML = res[cal.game].filter((r) => r.stats).map((r) => {
      const label = cal.game === 'fc' ? r.city : `${r.place} (${r.region})`;
      return `<option value="${esc(r.city)}">${esc(label)}</option>`;
    }).join('');
    if (keep) sel.value = keep;

    const bits = ['fc', 'fn'].filter((g) => res.games[g]).map((g) =>
      off.gameN[g] ? `${GAME_NAME[g]} ${signed(off.game[g])} ms` : `${GAME_NAME[g]} not matched yet`);
    const otherConn = other(res.mode);
    const ek = `${res.mode}>${otherConn}`;
    if (off.estN[ek]) bits.push(`${otherConn === 'cable' ? 'Cable' : 'Wi-Fi'} estimate ${signed(off.est[ek])} ms`);
    $('cal-sum').textContent = bits.join(' · ');
    const any = store.get('cal', []).length > 0;
    $('cal-reset').hidden = !any;
    $('cal-reset').textContent = cal.armReset ? 'Tap again to clear' : 'Clear matches';
  }

  function saveCal(e) {
    e.preventDefault();
    const msg = $('cal-msg');
    const real = Number($('cal-ping').value);
    if (!Number.isFinite(real) || real < 1 || real > 999) {
      msg.textContent = 'Enter the ping the game showed, between 1 and 999.';
      msg.className = 'small cal-msg err';
      $('cal-ping').focus();
      return;
    }
    const city = $('cal-server').value;
    const row = res[cal.game].find((r) => r.city === city && r.stats);
    if (!row) return;
    const entry = { t: Date.now(), game: cal.game, mode: res.mode, conn: cal.conn, city, ours: raw(row.stats, cal.conn), real, isp: res.isp || null };
    const list = store.get('cal', []);
    list.unshift(entry);
    store.set('cal', list.slice(0, 40));

    const off = offsets();
    $('cal-ping').value = '';
    msg.className = 'small cal-msg ok';
    msg.textContent = cal.conn === res.mode
      ? `Saved. ${GAME_NAME[cal.game]} numbers now shift ${signed(off.game[cal.game])} ms to match the game.`
      : `Saved. ${cal.conn === 'cable' ? 'Cable' : 'Wi-Fi'} estimates now shift ${signed(off.est[`${res.mode}>${cal.conn}`])} ms.`;
    cal.armReset = false;
    renderResults();
  }

  function resetCal() {
    if (!cal.armReset) { cal.armReset = true; renderCal(offsets()); return; }
    store.set('cal', []);
    cal.armReset = false;
    $('cal-msg').className = 'small cal-msg ok';
    $('cal-msg').textContent = 'Cleared. Numbers are back to Pregame’s own.';
    renderResults();
  }

  function openSaved() {
    const saved = store.get('last', null);
    if (!saved) return;
    res = saved;
    cal.game = null; cal.conn = null;
    expanded.fc = expanded.fn = false;
    renderResults();
    show('v-res');
    requestAnimationFrame(() => {
      $('c-cal').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    });
  }

  // ---------- copy ----------
  function summary() {
    if (!res) return '';
    const off = offsets();
    const lines = [['Pregame', res.mode === 'wifi' ? 'Wi-Fi' : 'Cable', res.isp, when(res.t)].filter(Boolean).join(' · ')];
    const fmt = (g, s) => (s ? `${ms(shown(g, s, 'wifi', off))} ms Wi-Fi / ${ms(shown(g, s, 'cable', off))} ms cable` : 'no answer');
    if (res.fc.length) {
      lines.push('', 'FC 27');
      res.fc.slice(0, 6).forEach((r) => lines.push(`  ${r.city}: ${fmt('fc', r.stats)}`));
    }
    if (res.fn.length) {
      lines.push('', 'Fortnite');
      res.fn.slice(0, 5).forEach((f) => lines.push(`  ${f.place} (${f.region}): ${fmt('fn', f.stats)}`));
    }
    return lines.join('\n');
  }

  async function copy() {
    const msg = $('r-copied');
    try { await navigator.clipboard.writeText(summary()); msg.textContent = 'Copied. Paste it anywhere.'; }
    catch { msg.textContent = "Couldn't copy on this browser."; }
    setTimeout(() => { msg.textContent = ''; }, 2500);
  }

  // ---------- wire up ----------
  $('game-fc').addEventListener('click', () => toggleGame('fc'));
  $('game-fn').addEventListener('click', () => toggleGame('fn'));
  $('mode-wifi').addEventListener('click', () => setMode('wifi'));
  $('mode-cable').addEventListener('click', () => setMode('cable'));
  $('go').addEventListener('click', () => { if (!$('go').disabled) startTest(); });
  $('resume').addEventListener('click', openSaved);
  $('t-back').addEventListener('click', stopTest);
  $('r-back').addEventListener('click', () => { paintStart(); show('v-start'); });
  $('r-again').addEventListener('click', startTest);
  $('r-copy').addEventListener('click', copy);
  $('r-share').addEventListener('click', copy);
  for (const g of ['fc', 'fn']) {
    $(`c-${g}-more`).addEventListener('click', () => { expanded[g] = !expanded[g]; renderResults(); });
    $(`cal-g-${g}`).addEventListener('click', () => { cal.game = g; renderCal(offsets()); });
  }
  $('cal-c-wifi').addEventListener('click', () => { cal.conn = 'wifi'; renderCal(offsets()); });
  $('cal-c-cable').addEventListener('click', () => { cal.conn = 'cable'; renderCal(offsets()); });
  $('cal-form').addEventListener('submit', saveCal);
  $('cal-reset').addEventListener('click', resetCal);

  paintStart();
  paintIsp();
}
