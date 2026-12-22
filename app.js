{
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ms = (v) => Math.round(v);

  const store = {
    get(k, d) { try { const v = localStorage.getItem('pregame:' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem('pregame:' + k, JSON.stringify(v)); } catch {} },
  };

  const SAMPLES = 20;
  const BARS = 28;
  const SHOW = { fc: 6, fn: 5 };
  const AFRICA = ['Lagos', 'Johannesburg'];

  let games = store.get('games', { fc: true, fn: true });
  let mode = store.get('mode', 'wifi');
  let current = null;     // running test
  let last = null;        // last finished results

  // ---------- views ----------
  function show(id) {
    for (const v of ['v-start', 'v-test', 'v-res']) $(v).hidden = v !== id;
    window.scrollTo(0, 0);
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
      return `<li><span class="when">${esc(when(h.t))} · ${h.mode === 'wifi' ? 'Wi-Fi' : 'Cable'}</span><span class="vals">${parts.join('<br>')}</span></li>`;
    }).join('');
  }

  function toggleGame(key) {
    games = { ...games, [key]: !games[key] };
    store.set('games', games);
    paintStart();
  }
  function setMode(m) { mode = m; store.set('mode', m); paintStart(); }

  function when(t) {
    const d = new Date(t), now = new Date();
    const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === now.toDateString()) return 'Today ' + time;
    return d.toLocaleDateString([], { day: 'numeric', month: 'short' }) + ' ' + time;
  }

  // ---------- testing ----------
  function citiesToTest() {
    if (games.fc) return CITIES;
    const want = new Set(FORTNITE.map((f) => f.city));
    return CITIES.filter((c) => want.has(c.city));
  }

  function startTest() {
    const list = citiesToTest();
    const total = list.length * SAMPLES;
    const live = {};          // city -> rtts so far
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
        // Follow the closest city found so far.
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

    run.done.then((results) => {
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

  // ---------- results ----------
  function finish(results) {
    const byCity = Object.fromEntries(results.map((r) => [r.city, r]));
    const withEst = (r) => (r && r.stats ? { ...r, est: PingEngine.estimate(r.stats, mode) } : r);
    const fc = games.fc ? CITIES.map((c) => withEst(byCity[c.city])).filter(Boolean) : [];
    const fn = games.fn ? FORTNITE.map((f) => ({ ...f, r: withEst(byCity[f.city]) })).filter((f) => f.r) : [];
    const key = (x) => (x && x.stats ? x.stats.median : Infinity);
    fc.sort((a, b) => key(a) - key(b));
    fn.sort((a, b) => key(a.r) - key(b.r));

    last = { t: Date.now(), mode, fc, fn };
    renderResults();
    show('v-res');

    const hist = store.get('history', []);
    const fcBest = fc[0] && fc[0].stats ? { city: fc[0].city, ms: fc[0].stats.median } : null;
    const fnBest = fn[0] && fn[0].r.stats ? { place: fn[0].place, ms: fn[0].r.stats.median } : null;
    hist.unshift({ t: last.t, mode, fc: fcBest, fn: fnBest });
    store.set('history', hist.slice(0, 12));
  }

  const tier = (v) => (v <= 45 ? 0 : v <= 80 ? 1 : v <= 120 ? 2 : 3);
  const WORD = ['sharp', 'good', 'playable', 'going to lag'];

  function renderResults() {
    const { fc, fn } = last;
    const measured = mode === 'wifi' ? 'wifi' : 'cable';
    const fcTop = fc[0] && fc[0].stats ? fc[0] : null;
    const fnTop = fn[0] && fn[0].r.stats ? fn[0] : null;

    $('r-when').textContent = `Tested on ${mode === 'wifi' ? 'Wi-Fi' : 'a cable'} · ${when(last.t)}`;

    // Verdict
    const head = [];
    if (fcTop) head.push(`FC 27 is ${WORD[tier(fcTop.stats.median)]} through ${fcTop.city}.`);
    if (fnTop) head.push(`Fortnite is ${WORD[tier(fnTop.r.stats.median)]} on ${fnTop.region}.`);
    const focus = fcTop || (fnTop && fnTop.r);
    if (!focus) {
      $('r-chip').textContent = 'NO ANSWER';
      $('r-chip').className = 'chip bad';
      $('r-head').textContent = 'No servers answered.';
      $('r-sub').textContent = 'Check this device is online, then test again.';
      $('r-stab').hidden = true;
    } else {
      const worst = Math.max(fcTop ? tier(fcTop.stats.median) : 0, fnTop ? tier(fnTop.r.stats.median) : 0);
      const st = focus.stats;
      const shaky = st.loss >= 0.02 || st.spikes >= 4;
      const chipLevel = worst >= 3 || st.loss >= 0.05 ? 2 : worst === 2 || shaky ? 1 : 0;
      $('r-chip').textContent = ['GOOD TO QUEUE', 'PLAYABLE', 'LAG LIKELY'][chipLevel];
      $('r-chip').className = 'chip' + ['', ' warn', ' bad'][chipLevel];
      $('r-head').textContent = head.join(' ');

      const est = focus.est;
      let sub = 'Every nearby server, tested at once, lowest ping first. ';
      if (mode === 'wifi') {
        const cost = Math.max(1, ms(est.wifiCost));
        sub += `Your Wi-Fi adds about ${cost} ms` + (st.spikes ? ' and causes most of your lag spikes.' : '.');
      } else {
        sub += 'On Wi-Fi, expect about 3 to 12 ms more, depending on signal.';
      }
      $('r-sub').textContent = sub;

      // Stability
      $('r-stab').hidden = false;
      $('r-stab-on').textContent = `on ${focus.city}`;
      $('st-jit').textContent = `${ms(st.jitter)} ms`;
      $('st-jit').className = 'mono stat' + (st.jitter > 10 ? ' hot' : '');
      $('st-jit2').textContent = mode === 'wifi' ? `cable ~${Math.max(1, ms(est.cableJitter))}` : `Wi-Fi ~${ms(est.wifiJitter)}`;
      const spikeAt = ms(st.median + Math.max(30, st.median * 0.5));
      $('st-spk').textContent = `${st.spikes}`;
      $('st-spk').className = 'mono stat' + (st.spikes ? ' hot' : '');
      $('st-spk2').textContent = `over ${spikeAt} ms`;
      $('st-drop').textContent = `${(st.loss * 100).toFixed(st.loss && st.loss < 0.1 ? 1 : 0)}%`;
      $('st-drop').className = 'mono stat' + (st.loss >= 0.02 ? ' hot' : '');
      const unsteady = st.jitter > 15 || st.spikes >= 3 || st.loss >= 0.02;
      $('st-advice').textContent = !unsteady
        ? 'Steady. Good for ranked and FUT Champs.'
        : mode === 'wifi'
          ? 'Fine for casual games. For FUT Champs or ranked, plug in or move closer to the router.'
          : 'Your line is unsteady even on a cable. Someone may be streaming or downloading; try again in a few minutes.';
    }

    // Columns: the measured one is plain, the estimated one gets ~
    for (const g of ['fc', 'fn']) {
      $(`c-${g}-h1`).textContent = 'Wi-Fi';
      $(`c-${g}-h2`).textContent = 'Cable';
    }

    $('c-fc').hidden = !games.fc;
    $('c-fc-sub').textContent = `EA servers · ${fc.length} cities`;
    renderRows('fc', fc.map((r) => ({ r, name: r.city, sub: '' })), measured);

    $('c-fn').hidden = !games.fn;
    renderRows('fn', fn.map((f) => ({ r: f.r, name: f.place, sub: f.region })), measured);
    $('c-fn-note').hidden = !(fcTop && AFRICA.includes(fcTop.city));
  }

  const expanded = { fc: false, fn: false };

  function renderRows(g, items, measured) {
    const limit = expanded[g] ? items.length : SHOW[g];
    $(`c-${g}-rows`).innerHTML = items.slice(0, limit).map((it, i) => {
      const r = it.r;
      if (!r.stats) {
        return `<div class="row dead"><span class="name"><span class="city">${esc(it.name)}</span>${it.sub ? `<span class="sub">${esc(it.sub)}</span>` : ''}</span><span>–</span><span>none</span></div>`;
      }
      const e = r.est;
      const best = i === 0;
      const cell = (kind) => {
        const v = ms(e[kind]);
        return kind === measured ? `<span class="meas">${v}</span>` : `<span class="est">~${v}</span>`;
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

  function summary() {
    if (!last) return '';
    const lines = [`Pregame · ${mode === 'wifi' ? 'Wi-Fi' : 'Cable'} · ${when(last.t)}`];
    const fmt = (r) => (r && r.stats ? `${ms(r.est.wifi)} ms Wi-Fi / ~${ms(r.est.cable)} ms cable` : 'no answer');
    if (last.fc.length) {
      lines.push('', 'FC 27');
      last.fc.slice(0, 6).forEach((r) => lines.push(`  ${r.city}: ${fmt(r)}`));
    }
    if (last.fn.length) {
      lines.push('', 'Fortnite');
      last.fn.slice(0, 5).forEach((f) => lines.push(`  ${f.place} (${f.region}): ${fmt(f.r)}`));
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
  $('t-back').addEventListener('click', stopTest);
  $('r-back').addEventListener('click', () => { paintStart(); show('v-start'); });
  $('r-again').addEventListener('click', startTest);
  $('r-copy').addEventListener('click', copy);
  $('r-share').addEventListener('click', copy);
  for (const g of ['fc', 'fn']) {
    $(`c-${g}-more`).addEventListener('click', () => { expanded[g] = !expanded[g]; renderResults(); });
  }

  paintStart();
}
