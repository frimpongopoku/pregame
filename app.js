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
    cal.game = null; cal.conn = null; cal.pending = null;
    $('cal-msg').textContent = '';
    renderResults();
    show('v-res');

    const hist = store.get('history', []);
    hist.unshift({
      t: res.t, mode, isp: res.isp,
      fc: fc[0] && fc[0].stats ? { city: fc[0].city, ms: fc[0].stats.median } : null,
      fn: fn[0] && fn[0].stats ? { place: fn[0].place, ms: fn[0].stats.median } : null,
    });
    store.set('history', hist.slice(0, 12));
  }

  // 'game' shows the in-game prediction once a game has enough logged matches; 'app' shows what Pregame measured.
  let view = store.get('view', 'game');
  const entries = () => store.get('cal', []);
  const modelsFor = () => ({ fc: Calibration.fit(entries(), 'fc', res && res.isp), fn: Calibration.fit(entries(), 'fn', res && res.isp) });

  // Pregame's own figure for a server on a connection. Never changed by logged matches.
  const raw = (stats, conn) => PingEngine.estimate(stats, res.mode)[conn];
  const predicting = (g, models) => view === 'game' && models[g].ready;
  function shown(g, stats, conn, models) {
    const v = raw(stats, conn);
    return predicting(g, models) ? models[g].predict(v) : v;
  }

  // ---------- results view ----------
  const tier = (v) => (v <= 45 ? 0 : v <= 80 ? 1 : v <= 120 ? 2 : 3);
  const WORD = ['sharp', 'good', 'playable', 'going to lag'];
  const expanded = { fc: false, fn: false };

  function renderResults() {
    const models = modelsFor();
    const m = res.mode;
    const fcTop = res.fc[0] && res.fc[0].stats ? res.fc[0] : null;
    const fnTop = res.fn[0] && res.fn[0].stats ? res.fn[0] : null;
    const fcMs = fcTop && shown('fc', fcTop.stats, m, models);
    const fnMs = fnTop && shown('fn', fnTop.stats, m, models);

    $('r-when').textContent = [`Tested on ${m === 'wifi' ? 'Wi-Fi' : 'a cable'}`, res.isp, when(res.t)].filter(Boolean).join(' · ');

    const anyModel = (res.games.fc && models.fc.ready) || (res.games.fn && models.fn.ready);
    $('view-wrap').hidden = !anyModel;
    $('view-game').setAttribute('aria-pressed', view === 'game');
    $('view-app').setAttribute('aria-pressed', view === 'app');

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
        const cost = Math.max(1, ms(est.wifi - est.cable));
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

    const cardSub = (g, plain) => {
      const md = models[g];
      if (predicting(g, models)) return `In-game prediction · ±${ms(md.err)} ms`;
      if (!md.ready && md.n) return `${plain} · learning, ${md.n} of ${Calibration.MIN} matches`;
      return plain;
    };
    $('c-fc').hidden = !res.games.fc;
    $('c-fc-sub').textContent = cardSub('fc', `EA servers · ${res.fc.length} cities`);
    renderRows('fc', res.fc.map((r) => ({ stats: r.stats, name: r.city, sub: '' })), models);
    $('c-fn').hidden = !res.games.fn;
    $('c-fn-sub').textContent = cardSub('fn', 'Epic servers');
    renderRows('fn', res.fn.map((f) => ({ stats: f.stats, name: f.place, sub: f.region })), models);
    $('c-fn-note').hidden = !(fcTop && AFRICA.includes(fcTop.city));

    const predictingAny = ['fc', 'fn'].some((g) => res.games[g] && predicting(g, models));
    $('r-note').textContent = predictingAny
      ? 'In-game numbers are predicted from the matches you logged; faded ones are further from anything you have logged, so trust them less. Switch to "App measured" to see what Pregame itself measured.'
      : "These are Pregame's own measurements, not the game's number. Log a few real matches below and it will learn to predict what the game shows. Each city is tested through a public speed-test server there, using the quickest route found.";

    renderCal(models);
  }

  function renderRows(g, items, models) {
    const limit = expanded[g] ? items.length : SHOW[g];
    const pred = predicting(g, models);
    $(`c-${g}-rows`).innerHTML = items.slice(0, limit).map((it, i) => {
      if (!it.stats) {
        return `<div class="row dead"><span class="name"><span class="city">${esc(it.name)}</span>${it.sub ? `<span class="sub">${esc(it.sub)}</span>` : ''}</span><span>–</span><span>none</span></div>`;
      }
      const best = i === 0;
      const cell = (conn) => {
        const r = raw(it.stats, conn);
        const v = ms(shown(g, it.stats, conn, models));
        const unsure = pred && models[g].errAt(r) > 15 ? ' unsure' : '';
        return conn === res.mode ? `<span class="meas${unsure}">${v}</span>` : `<span class="est${unsure}">~${v}</span>`;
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

  // ---------- logging real matches ----------
  const cal = { game: null, conn: null, armReset: false, pending: null };
  const serverLabel = (g, r) => (g === 'fc' ? r.city : `${r.place} (${r.region})`);

  function renderCal(models) {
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
    sel.innerHTML = res[cal.game].filter((r) => r.stats).map((r) =>
      `<option value="${esc(r.city)}">${esc(serverLabel(cal.game, r))} · app ${ms(raw(r.stats, cal.conn))} ms</option>`).join('');
    if (keep) sel.value = keep;

    // What has been learned so far, per game
    $('cal-models').innerHTML = ['fc', 'fn'].filter((g) => res.games[g]).map((g) => {
      const md = models[g];
      if (!md.ready) {
        const dots = Array.from({ length: Calibration.MIN }, (_, i) => `<i class="${i < md.n ? 'on' : ''}"></i>`).join('');
        return `<li><span class="mname">${GAME_NAME[g]}</span><span class="mtext">Learning: ${md.n} of ${Calibration.MIN} matches logged. Predictions start at ${Calibration.MIN}.</span><span class="dots" aria-hidden="true">${dots}</span></li>`;
      }
      const sign = md.b >= 0 ? '+' : '−';
      const bits = [`In-game ≈ ${md.a.toFixed(2)} × app ${sign} ${Math.abs(ms(md.b))} ms`, `typical miss ±${ms(md.err)} ms`, `${md.n} matches${md.scope === 'isp' && res.isp ? ' on ' + esc(res.isp) : ''}`];
      const tips = [];
      if (!md.learnedSlope) tips.push('All your matches sit at about the same ping, so it can only learn the gap, not the ratio yet. Log matches on other networks or servers.');
      if (!md.confident) tips.push('Your matches disagree with each other a lot. Check the server for each one, or log a few more.');
      return `<li><span class="mname">${GAME_NAME[g]}</span><span class="mtext">${bits.join(' · ')}${tips.length ? `<span class="mtip">${tips.join(' ')}</span>` : ''}</span></li>`;
    }).join('');

    // The matches themselves, newest first, each removable
    const list = entries();
    $('cal-log-wrap').hidden = !list.length;
    $('cal-log').innerHTML = list.slice(0, 10).map((e) => {
      const meta = [`app ${ms(e.ours)} → game ${ms(e.real)}`, e.conn === 'wifi' ? 'Wi-Fi' : 'cable', e.isp, when(e.t)].filter(Boolean).map(esc).join(' · ');
      return `<li><span><span class="lname">${GAME_NAME[e.game] || ''} · ${esc(e.city)}</span><span class="small muted">${meta}</span></span><button type="button" class="x" data-t="${e.t}" aria-label="Delete this match"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></li>`;
    }).join('');
    $('cal-log-more').textContent = list.length > 10 ? `And ${list.length - 10} older.` : '';
    $('cal-reset').textContent = cal.armReset ? 'Tap again to delete all' : 'Delete all';

    const p = cal.pending;
    $('cal-suspect').hidden = !p;
    if (p) {
      $('cal-suspect-text').textContent = `${p.real} ms is far from ${p.chosenName} (app ${ms(p.chosenOurs)} ms) but close to ${p.alt.name} (app ${ms(p.alt.ours)} ms). The game may have put you on ${p.alt.name}.`;
      $('cal-yes').textContent = `Yes, log it as ${p.alt.name}`;
      $('cal-no').textContent = `No, it was ${p.chosenName}`;
    }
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
    const g = cal.game, conn = cal.conn;
    const rows = res[g].filter((r) => r.stats);
    const row = rows.find((r) => r.city === $('cal-server').value);
    if (!row) return;
    const others = rows.filter((r) => r !== row).map((r) => ({ city: r.city, name: serverLabel(g, r), ours: raw(r.stats, conn) }));
    const alt = Calibration.suspect(real, { ours: raw(row.stats, conn) }, others);
    if (alt) {
      cal.pending = { g, conn, real, city: row.city, chosenName: serverLabel(g, row), chosenOurs: raw(row.stats, conn), alt };
      msg.textContent = '';
      renderCal(modelsFor());
      $('cal-yes').focus();
      return;
    }
    commit(g, conn, row.city, real);
  }

  function commit(g, conn, city, real) {
    const row = res[g].find((r) => r.city === city && r.stats);
    if (!row) return;
    const list = entries();
    list.unshift({ t: Date.now(), game: g, mode: res.mode, conn, city, ours: raw(row.stats, conn), real, isp: res.isp || null });
    store.set('cal', list.slice(0, 60));
    cal.pending = null;
    cal.armReset = false;
    $('cal-ping').value = '';
    const md = modelsFor()[g];
    const msg = $('cal-msg');
    msg.className = 'small cal-msg ok';
    msg.textContent = md.ready
      ? `Logged. ${GAME_NAME[g]} predictions now use ${md.n} matches.`
      : `Logged. ${md.need} more ${GAME_NAME[g]} match${md.need === 1 ? '' : 'es'} and Pregame starts predicting.`;
    renderResults();
  }

  function deleteEntry(t) {
    store.set('cal', entries().filter((e) => String(e.t) !== String(t)));
    $('cal-msg').className = 'small cal-msg ok';
    $('cal-msg').textContent = 'Deleted that match.';
    renderResults();
  }

  function resetCal() {
    if (!cal.armReset) { cal.armReset = true; renderCal(modelsFor()); return; }
    store.set('cal', []);
    cal.armReset = false;
    $('cal-msg').className = 'small cal-msg ok';
    $('cal-msg').textContent = 'All logged matches deleted.';
    renderResults();
  }

  function openSaved() {
    const saved = store.get('last', null);
    if (!saved) return;
    res = saved;
    cal.game = null; cal.conn = null; cal.pending = null;
    $('cal-msg').textContent = '';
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
    const models = modelsFor();
    const lines = [['Pregame', res.mode === 'wifi' ? 'Wi-Fi' : 'Cable', res.isp, when(res.t)].filter(Boolean).join(' · ')];
    const fmt = (g, s) => (s ? `${ms(shown(g, s, 'wifi', models))} ms Wi-Fi / ${ms(shown(g, s, 'cable', models))} ms cable` : 'no answer');
    for (const g of ['fc', 'fn']) {
      if (!res[g].length) continue;
      lines.push('', GAME_NAME[g] + (predicting(g, models) ? ' (in-game prediction)' : ''));
      res[g].slice(0, g === 'fc' ? 6 : 5).forEach((r) => lines.push(`  ${g === 'fc' ? r.city : `${r.place} (${r.region})`}: ${fmt(g, r.stats)}`));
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
  $('view-game').addEventListener('click', () => { view = 'game'; store.set('view', view); renderResults(); });
  $('view-app').addEventListener('click', () => { view = 'app'; store.set('view', view); renderResults(); });
  for (const g of ['fc', 'fn']) {
    $(`c-${g}-more`).addEventListener('click', () => { expanded[g] = !expanded[g]; renderResults(); });
    $(`cal-g-${g}`).addEventListener('click', () => { cal.game = g; cal.pending = null; renderCal(modelsFor()); });
  }
  $('cal-c-wifi').addEventListener('click', () => { cal.conn = 'wifi'; cal.pending = null; renderCal(modelsFor()); });
  $('cal-c-cable').addEventListener('click', () => { cal.conn = 'cable'; cal.pending = null; renderCal(modelsFor()); });
  $('cal-server').addEventListener('change', () => { cal.pending = null; renderCal(modelsFor()); });
  $('cal-form').addEventListener('submit', saveCal);
  $('cal-yes').addEventListener('click', () => { const p = cal.pending; if (p) commit(p.g, p.conn, p.alt.city, p.real); });
  $('cal-no').addEventListener('click', () => { const p = cal.pending; if (p) commit(p.g, p.conn, p.city, p.real); });
  $('cal-log').addEventListener('click', (e) => { const b = e.target.closest('.x'); if (b) deleteEntry(b.dataset.t); });
  $('cal-reset').addEventListener('click', resetCal);

  paintStart();
  paintIsp();
}
