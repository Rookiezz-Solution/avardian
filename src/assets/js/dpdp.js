/* DPDP readiness self-assessment. Answers stay in this browser (localStorage). */
(() => {
  const one = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)];
  const data = JSON.parse(one('#dpdp-data').textContent);
  const track = (n, p) => window.gtag && gtag('event', n, p);
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const KEY = 'av-dpdp', POINTS = { yes: 2, partly: 1, no: 0, unsure: 0 };
  const start = one('#assess-start'), form = one('#assess'), results = one('#assess-results');
  const areas = all('.assess-area'), navItems = all('[data-area-nav]');
  const prev = one('#assess-prev'), next = one('#assess-next'), err = one('#assess-error');
  const total = all('.aq').length;
  let cur = 0;

  const answers = () => Object.fromEntries(new FormData(form));
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(answers())); } catch { /* private mode */ } };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
  const restore = a => Object.entries(a).forEach(([n, v]) => { const i = form.querySelector(`[name="${n}"][value="${v}"]`); if (i) i.checked = true; });
  const groups = el => [...new Set([...el.querySelectorAll('input[type=radio]')].map(i => i.name))];

  const refresh = () => {
    const a = answers(), n = Object.keys(a).length;
    one('#assess-count').textContent = n;
    one('#assess-bar').style.width = `${(n / total) * 100}%`;
    navItems.forEach((li, i) => {
      const g = groups(areas[i]), done = g.filter(x => a[x]).length;
      li.classList.toggle('done', done === g.length); li.classList.toggle('part', done > 0 && done < g.length);
      li.querySelector('button').toggleAttribute('aria-current', i === cur);
      if (i === cur) li.querySelector('button').setAttribute('aria-current', 'step');
    });
  };
  const show = (i, focus = true) => {
    cur = i; err.hidden = true;
    areas.forEach((s, n) => { s.hidden = n !== i; });
    prev.style.visibility = i === 0 ? 'hidden' : 'visible';
    next.innerHTML = i === areas.length - 1 ? 'See my results <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>' : next.dataset.label;
    refresh();
    if (focus) { form.scrollIntoView({ behavior: 'smooth', block: 'start' }); areas[i].querySelector('h2').focus({ preventScroll: true }); }
  };
  next.dataset.label = next.innerHTML;

  const begin = fresh => {
    if (fresh) { form.reset(); try { localStorage.removeItem(KEY); } catch { /* ignore */ } }
    start.hidden = true; results.hidden = true; form.hidden = false; one('#assess-disclaimer').hidden = false;
    show(0);
    track('dpdp_start', { resumed: !fresh });
  };
  one('#assess-begin').addEventListener('click', () => begin(true));
  const saved = load();
  if (Object.keys(saved).length) {
    restore(saved);
    const r = one('#assess-resume'); r.hidden = false;
    r.addEventListener('click', () => {
      begin(false);
      const a = answers(); const firstOpen = areas.findIndex(s => groups(s).some(g => !a[g]));
      show(firstOpen < 0 ? areas.length - 1 : firstOpen);
    });
  }

  form.addEventListener('change', () => { save(); refresh(); if (!err.hidden && groups(areas[cur]).every(g => answers()[g])) err.hidden = true; });
  navItems.forEach((li, i) => li.querySelector('button').addEventListener('click', () => show(i)));
  prev.addEventListener('click', () => show(cur - 1));
  next.addEventListener('click', () => {
    const a = answers(), missing = groups(areas[cur]).filter(g => !a[g]);
    if (missing.length) {
      err.hidden = false;
      form.querySelector(`[name="${missing[0]}"]`).closest('fieldset').scrollIntoView({ behavior: 'smooth', block: 'center' });
      form.querySelector(`[name="${missing[0]}"]`).focus({ preventScroll: true });
      return;
    }
    if (cur < areas.length - 1) show(cur + 1); else score();
  });

  /* ---------- Results ---------- */
  const bandFor = pct => data.bands.find(b => pct >= b.min) || data.bands[data.bands.length - 1];
  const COLORS = { adv: '#10B981', dev: '#0EA5E9', early: '#DC2626' };
  let summary = '';
  function score() {
    const a = answers(); let got = 0, max = 0, unsure = 0; const gaps = [], byArea = [];
    data.areas.forEach((ar, ai) => {
      let g = 0, m = 0;
      ar.questions.forEach((q, qi) => {
        const v = a[`${ar.id}-${qi}`];
        if (!v || v === 'na') return;
        g += POINTS[v]; m += 2;
        if (v === 'unsure') unsure++;
        if (v !== 'yes') gaps.push({ prio: { no: 0, unsure: 1, partly: 2 }[v], ai, area: ar.title, q, v });
      });
      got += g; max += m;
      byArea.push({ title: ar.title, pct: m ? Math.round(g / m * 100) : null });
    });
    const pct = max ? Math.round(got / max * 100) : 0, band = bandFor(pct);
    form.hidden = true; one('#assess-disclaimer').hidden = true; results.hidden = false;

    one('#score-num').textContent = pct;
    const ring = one('#score-ring'); ring.style.setProperty('--ring', COLORS[band.id]);
    ring.style.setProperty('--p', 0); requestAnimationFrame(() => requestAnimationFrame(() => ring.style.setProperty('--p', pct)));
    one('#result-title').textContent = `You scored ${pct} out of 100`;
    const b = one('#result-band'); b.textContent = band.label; b.className = `band band-${band.id}`;
    one('#result-text').textContent = band.text;
    one('#result-unsure').textContent = unsure ? `You answered "Not sure" to ${unsure} question${unsure > 1 ? 's' : ''}. These count as gaps until you can confirm them.` : '';

    one('#area-bars').innerHTML = byArea.map(x => x.pct === null
      ? `<li><span>${esc(x.title)}</span><span class="bar"><i></i></span><b>n/a</b></li>`
      : `<li><span>${esc(x.title)}</span><span class="bar" role="img" aria-label="${x.pct}%"><i data-w="${x.pct}" style="background:${COLORS[bandFor(x.pct).id]}"></i></span><b>${x.pct}%</b></li>`).join('');
    requestAnimationFrame(() => requestAnimationFrame(() => all('#area-bars i[data-w]').forEach(i => { i.style.width = i.dataset.w + '%'; })));

    gaps.sort((x, y) => x.prio - y.prio || x.ai - y.ai);
    const LBL = { no: 'Not in place', unsure: 'Not sure', partly: 'Partly in place' };
    const recs = one('#recs'), more = one('#recs-more'), SHOW = 6;
    recs.innerHTML = gaps.length
      ? gaps.map((x, i) => `<li${i >= SHOW ? ' hidden' : ''}><span class="area">${esc(x.area)} · ${LBL[x.v]} · ${esc(x.q.ref)}</span><b>${esc(x.q.rec)}</b>${esc(x.q.q)}</li>`).join('')
      : '<li><b>No gaps reported.</b>Keep evidence of each control and review it as the remaining provisions take effect.</li>';
    more.hidden = gaps.length <= SHOW;
    more.textContent = `Show ${gaps.length - SHOW} more`;
    more.onclick = () => { all('#recs li[hidden]').forEach(l => { l.hidden = false; }); more.hidden = true; };

    summary = [`DPDP self-assessment score: ${pct}/100 (${band.label})`, ...byArea.map(x => `${x.title}: ${x.pct === null ? 'n/a' : x.pct + '%'}`),
      gaps.length ? `Top gaps: ${gaps.slice(0, 5).map(x => x.q.rec).join(' | ')}` : 'No gaps reported'].join('\n');
    results.scrollIntoView({ behavior: 'smooth', block: 'start' }); results.focus({ preventScroll: true });
    track('dpdp_complete', { score: pct, band: band.label });
  }

  one('#share-results').addEventListener('click', () => {
    track('dpdp_share');
    if (window.avOpenEnquiry) window.avOpenEnquiry({ service: 'DPDP compliance', assessment: summary, from: 'dpdp_results' });
  });
  one('#print-results').addEventListener('click', () => { all('#recs li[hidden]').forEach(l => { l.hidden = false; }); one('#recs-more').hidden = true; print(); });
  one('#edit-answers').addEventListener('click', () => { results.hidden = true; form.hidden = false; one('#assess-disclaimer').hidden = false; show(0); });
  one('#restart').addEventListener('click', () => begin(true));
})();
