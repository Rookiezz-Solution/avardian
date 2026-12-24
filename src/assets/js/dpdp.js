/* DPDP readiness self-assessment: ten questions, one at a time. Answers stay in this browser (localStorage). */
(() => {
  const one = s => document.querySelector(s), all = s => [...document.querySelectorAll(s)];
  const D = JSON.parse(one('#dpdp-data').textContent), Q = D.questions, N = Q.length;
  const track = (n, p) => window.gtag && gtag('event', n, p);
  const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const KEY = 'av-dpdp-10';
  const start = one('#assess-start'), quiz = one('#assess'), results = one('#assess-results');
  const prev = one('#assess-prev'), next = one('#assess-next'), radios = all('#q-opts input');
  let i = 0, a = [], advanceTimer = 0;

  const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ i, a })); } catch { /* private mode */ } };
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { return null; } };
  const clear = () => { try { localStorage.removeItem(KEY); } catch { /* ignore */ } };
  const view = id => { start.hidden = id !== 'start'; quiz.hidden = id !== 'quiz'; results.hidden = id !== 'results'; };

  function render(focus = true) {
    clearTimeout(advanceTimer);
    const q = Q[i];
    one('#q-bar').style.width = `${(i / N) * 100}%`;
    one('#q-domain').textContent = q.domain;
    one('#q-count').textContent = `Question ${i + 1} of ${N}`;
    one('#q-text').textContent = q.question;
    radios.forEach(r => { r.checked = a[i] !== undefined && +r.value === a[i]; r.closest('.q-opt').classList.toggle('sel', r.checked); });
    prev.style.visibility = i ? 'visible' : 'hidden';
    next.disabled = a[i] === undefined;
    next.firstChild.textContent = i === N - 1 ? 'See my results ' : 'Next ';
    quiz.classList.remove('q-swap'); void quiz.offsetWidth; quiz.classList.add('q-swap');
    if (focus) one('#q-text').focus({ preventScroll: true });
  }
  const advance = () => { i++; save(); if (i < N) render(); else finish(); };

  // Pick an answer. With a mouse or touch the quiz moves on by itself; with the keyboard
  // (arrow keys also change a radio) it waits for the Next button.
  let pointerPick = false;
  one('#q-opts').addEventListener('pointerdown', () => { pointerPick = true; });
  one('#q-opts').addEventListener('keydown', () => { pointerPick = false; });
  radios.forEach(r => r.addEventListener('change', () => {
    a[i] = +r.value; save();
    radios.forEach(x => x.closest('.q-opt').classList.toggle('sel', x.checked));
    next.disabled = false;
    if (pointerPick) { pointerPick = false; clearTimeout(advanceTimer); advanceTimer = setTimeout(advance, 260); }
  }));
  next.addEventListener('click', () => { if (a[i] !== undefined) advance(); });
  prev.addEventListener('click', () => { if (i > 0) { i--; save(); render(); } });

  const begin = () => { i = 0; a = []; clear(); view('quiz'); render(); quiz.scrollIntoView({ behavior: 'smooth', block: 'start' }); track('dpdp_start', { resumed: false }); };
  one('#assess-begin').addEventListener('click', begin);
  const saved = load();
  if (saved && Array.isArray(saved.a) && saved.a.length && saved.a.length < N) {
    const r = one('#assess-resume'); r.hidden = false;
    r.addEventListener('click', () => {
      a = saved.a; i = Math.min(saved.i, a.length, N - 1); view('quiz'); render();
      quiz.scrollIntoView({ behavior: 'smooth', block: 'start' }); track('dpdp_start', { resumed: true });
    });
  }

  /* ---------- Results ---------- */
  let summary = '';
  function finish() {
    const sc = Math.round(a.reduce((x, y) => x + y, 0) * 10) / 10;
    const shown = Number.isInteger(sc) ? String(sc) : sc.toFixed(1);
    const band = D.bands.find(b => sc >= b.min) || D.bands[D.bands.length - 1];
    const COLORS = { adv: '#10B981', prog: '#0EA5E9', dev: '#D97706', early: '#DC2626' };
    one('#q-bar').style.width = '100%';
    view('results');

    one('#score-num').textContent = shown;
    const ring = one('#score-ring');
    ring.style.setProperty('--ring', COLORS[band.id]); ring.style.setProperty('--p', 0);
    requestAnimationFrame(() => requestAnimationFrame(() => ring.style.setProperty('--p', sc * 10)));
    one('#result-title').textContent = `You scored ${shown} out of 10`;
    const meter = one('#q-meter');
    meter.setAttribute('aria-label', `Score ${shown} out of 10`);
    meter.style.setProperty('--tone', COLORS[band.id]);
    meter.innerHTML = Array.from({ length: 10 }, (_, k) => `<i class="${k < Math.round(sc) ? 'on' : ''}" style="--k:${k}"></i>`).join('');
    const b = one('#result-band'); b.textContent = band.label; b.className = `band band-${band.id}`;
    one('#result-text').textContent = band.text;

    const gaps = [], ok = [];
    Q.forEach((q, k) => (a[k] < 1 ? gaps.push({ q, v: a[k], k }) : ok.push(q.domain)));
    gaps.sort((x, y) => x.v - y.v || x.k - y.k);
    one('#gaps-title').textContent = gaps.length ? 'Priority gaps' : 'No gaps identified';
    one('#recs').innerHTML = gaps.map(x => `<li class="${x.v ? 'gap-part' : 'gap-none'}"><span class="area">${esc(x.q.domain)} · ${x.v ? 'Partly in place' : 'Not in place'}</span><b>${esc(x.q.fix)}</b>${esc(x.q.question)}</li>`).join('');
    const okEl = one('#q-ok');
    okEl.hidden = !ok.length;
    okEl.textContent = ok.length ? `Fully in place: ${ok.join(', ')}.` : '';

    summary = [`DPDP self-assessment score: ${shown}/10 (${band.label})`,
      gaps.length ? `Priority gaps: ${gaps.map(x => `${x.q.domain} (${x.v ? 'partly in place' : 'not in place'})`).join('; ')}` : 'No gaps identified',
      ok.length ? `Fully in place: ${ok.join(', ')}` : ''].filter(Boolean).join('\n');
    one('#email-results').href = `mailto:${D.email}?subject=${encodeURIComponent(`DPDP self-assessment: ${shown}/10`)}&body=${encodeURIComponent(`Hello Avardian,\n\nI completed your DPDP self-assessment and would like to discuss the results.\n\n${summary}\n`)}`;
    clear();
    results.scrollIntoView({ behavior: 'smooth', block: 'start' }); results.focus({ preventScroll: true });
    track('dpdp_complete', { score: sc, band: band.label });
  }

  one('#share-results').addEventListener('click', () => {
    track('dpdp_share');
    if (window.avOpenEnquiry) window.avOpenEnquiry({ service: 'DPDP compliance', assessment: summary, from: 'dpdp_results' });
    else location.href = one('#email-results').href;
  });
  one('#email-results').addEventListener('click', () => track('dpdp_email'));
  one('#print-results').addEventListener('click', () => print());
  one('#restart').addEventListener('click', () => { view('start'); begin(); });
})();
