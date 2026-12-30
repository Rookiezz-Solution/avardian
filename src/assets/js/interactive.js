/* Avardian: fixed header, Talk to Avardian form + dialog, floating button,
   chat assistant, filters, counters and tabs. No dependencies. */
(() => {
  const one = (s, r = document) => r.querySelector(s);
  const all = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const track = (name, params) => window.gtag && gtag('event', name, params);
  const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

  // Site paths ("/services/") become working links wherever the site is hosted:
  // the root, a sub-folder such as GitHub Pages, or opened from disk.
  const home = one('link[rel=home]')?.href || location.origin + '/';
  const siteUrl = p => {
    if (/^(https?:|mailto:|tel:|#)/.test(p)) return p;
    const [path, hash] = p.split('#');
    let u = new URL(path.replace(/^\//, ''), home).href;
    if (location.protocol === 'file:' && u.endsWith('/')) u += 'index.html';
    return hash ? `${u}#${hash}` : u;
  };
  window.avSiteUrl = siteUrl;

  /* ---------- Fixed header: compact once scrolled ---------- */
  const head = one('.site-head');
  const syncHead = () => {
    head.classList.toggle('compact', scrollY > 40);
    // the mobile menu opens directly under the visible part of the header
    document.documentElement.style.setProperty('--nav-bottom', `${Math.round(one('.nav', head).getBoundingClientRect().bottom)}px`);
  };
  addEventListener('scroll', syncHead, { passive: true });
  addEventListener('resize', syncHead);
  head.addEventListener('transitionend', syncHead);
  syncHead();

  /* ---------- Talk to Avardian: multi-step enquiry form ---------- */
  const LABELS = { resource: 'Resource', position: 'Position', name: 'Name', email: 'Email', phone: 'Phone', organisation: 'Organisation', region: 'Region', country: 'Country', services: 'Services',
    experience: 'Experience (years)', linkedin: 'LinkedIn / CV link', message: 'Message', reason: 'Reason', details: 'Details', subscribe: 'News updates', assessment: 'DPDP self-assessment' };

  /* Where forms go. Today every form is emailed to Avardian through FormSubmit.
     Once window.AV_BACKEND has a Supabase URL and public key (settings.json), forms with data-store
     also save a row in that table: see supabase/schema.sql and docs/SUBSCRIBERS-FLOW.md.
     data-notify="fallback" means "email only while Supabase isn't set up" (used by unsubscribe). */
  const BACKEND = window.AV_BACKEND || {};
  const COLUMNS = {
    pdf_requests: ['resource', 'name', 'email', 'organisation', 'phone', 'subscribe', 'consent', 'page'],
    newsletter_signups: ['name', 'email', 'source', 'consent', 'page'],
    unsubscribes: ['email', 'reason', 'details', 'page']
  };
  const saveRow = async (table, data) => {
    const row = Object.fromEntries((COLUMNS[table] || []).filter(k => data[k] != null).map(k => [k, k === 'subscribe' || k === 'consent' ? /^(yes|on|true)$/i.test(data[k]) : data[k]]));
    const res = await fetch(`${BACKEND.supabaseUrl.replace(/\/$/, '')}/rest/v1/${table}`, {
      method: 'POST',
      headers: { apikey: BACKEND.supabaseAnonKey, Authorization: `Bearer ${BACKEND.supabaseAnonKey}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(row)
    });
    if (!res.ok) { const out = await res.json().catch(() => ({})); const e = new Error('db ' + res.status); e.limit = out.code === '54000' || /too many/i.test(out.message || ''); throw e; }
  };
  // the failure box: the form's normal text, or a plain "please wait" note when a limit was reached
  const failBox = (f, limit) => {
    const box = one('.enq-fail', f), p = one('p', box); if (!p) return box;
    if (p._orig == null) p._orig = p.innerHTML;
    if (limit) p.textContent = "You've sent this a few times in a short while. Please wait a few minutes and try again.";
    else p.innerHTML = p._orig;
    box.hidden = false; return box;
  };
  const subjectFor = (f, d) => ({
    application: `Job application: ${d.position || 'General'} from ${d.name}`,
    pdf: `PDF request: ${d.resource} from ${d.name}`,
    subscribe: `New news subscriber: ${d.email}`,
    unsubscribe: `Unsubscribe request: ${d.email}`
  })[f.dataset.kind] || `Website enquiry: ${d.name}${d.organisation ? ' (' + d.organisation + ')' : ''}`;
  // Text sent from forms: control characters removed, spaces tidied, each field capped (messages 4000, others 500)
  const clean = (k, v) => String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/g, '').trim().slice(0, /message|details|cover|summary/.test(k) ? 4000 : 500);
  const collect = f => {
    const fd = new FormData(f), data = {};
    for (const [k, v] of fd) {
      if (k === '_honey' || v instanceof File || !String(v).trim()) continue;
      const c = clean(k, v);
      data[k] = data[k] ? `${data[k]}, ${c}`.slice(0, 2000) : c;
    }
    if (data.phone && data.phone_code && !data.phone.startsWith('+')) data.phone = `${data.phone_code} ${data.phone}`;
    delete data.phone_code;
    return data;
  };
  const summaryText = data => Object.keys(LABELS).filter(k => data[k]).map(k => `${LABELS[k]}: ${data[k]}`).join('\n');

  function initEnquiry(f) {
    f.classList.add('js');
    const steps = all('.enq-step', f), dots = all('.enq-progress li', f), status = one('.enq-status', f);
    const back = one('.enq-back', f), next = one('.enq-next', f), submit = one('.enq-submit', f);
    let cur = 0;
    const show = (i, focus) => {
      cur = i;
      steps.forEach((s, n) => s.classList.toggle('on', n === i));
      dots.forEach((d, n) => { d.classList.toggle('on', n === i); d.classList.toggle('done', n < i); });
      if (back) back.hidden = i === 0;
      if (next) next.hidden = i === steps.length - 1;
      submit.hidden = i !== steps.length - 1;
      if (status && steps.length > 1) status.textContent = `Step ${i + 1} of ${steps.length}: ${one('legend', steps[i]).firstChild.textContent.trim()}`;
      if (focus) one('input:not([type=hidden]),select,textarea', steps[i])?.focus({ preventScroll: true });
    };
    const err = (name, bad) => {
      const p = one(`[data-error-for="${name}"]`, f); if (p) p.hidden = !bad;
      all(`[name="${name}"]`, f).forEach(i => bad ? i.setAttribute('aria-invalid', 'true') : i.removeAttribute('aria-invalid'));
      if (name === 'services') one('[data-ms]', f)?.classList.toggle('has-error', bad);
      return bad;
    };
    const valid = (i, focus = true) => {
      const s = steps[i]; let ok = true;
      if (one('[name=services]', s)) ok = !err('services', !all('[name=services]:checked', f).length) && ok;
      all('input[required],select[required],textarea[required]', s).forEach(inp => {
        const v = inp.type === 'checkbox' ? inp.checked : inp.type === 'radio' ? !!one(`[name="${inp.name}"]:checked`, f) : inp.value.trim();
        let bad = !v;
        if (!bad && inp.type === 'email') bad = !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
        if (!bad && inp.type === 'tel') bad = (v.match(/\d/g) || []).length < 7;
        ok = !err(inp.name, bad) && ok;
      });
      if (!ok && focus) { const b = one('[aria-invalid=true]', s); (b?.closest('.ms.js:not(.open)') ? one('.ms-btn', s) : b)?.focus(); }
      return ok;
    };
    // errors clear as soon as a field is fixed (while typing), so the layout doesn't jump under the next click
    ['input', 'change'].forEach(t => f.addEventListener(t, e => { if (e.target.name && e.target.getAttribute('aria-invalid')) valid(cur, false); }));
    next?.addEventListener('click', () => { if (valid(cur)) { show(cur + 1, true); track('form_step', { form: f.dataset.source, step: cur + 1 }); } });
    back?.addEventListener('click', () => show(cur - 1, true));
    // Submit works only once "I agree" is ticked
    const agree = one('input[name=consent]', f), hint = one('.consent-hint', f);
    const syncAgree = () => { if (!agree) return; submit.disabled = !agree.checked; submit.setAttribute('aria-disabled', String(!agree.checked)); if (hint) hint.hidden = agree.checked; };
    agree?.addEventListener('change', syncAgree);
    // Enter in a text field moves forward instead of submitting early
    f.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT' && cur < steps.length - 1) { e.preventDefault(); next.click(); }
    });
    show(0); syncAgree();

    /* Services: a dropdown of checkboxes; picks show as removable tags under it */
    const ms = one('[data-ms]', f);
        if (ms) {
      const btn = one('.ms-btn', ms), panel = one('.ms-panel', ms), chips = one('.ms-chips', ms), txt = one('.ms-text', ms);
      ms.classList.add('js');
      const boxes = all('input[name=services]', ms);
      const setOpen = o => { ms.classList.toggle('open', o); btn.setAttribute('aria-expanded', String(o)); };
      btn.addEventListener('click', () => { setOpen(!ms.classList.contains('open')); if (ms.classList.contains('open')) boxes[0].focus({ preventScroll: true }); });
      const sync = () => {
        const on = boxes.filter(b => b.checked);
        txt.textContent = on.length ? `${on.length} service${on.length > 1 ? 's' : ''} selected` : 'Select services';
        ms.classList.toggle('has-picks', !!on.length);
        chips.replaceChildren(...on.map(b => {
          const li = document.createElement('li'), x = document.createElement('button');
          x.type = 'button'; x.className = 'ms-chip'; x.textContent = b.value; x.setAttribute('aria-label', `Remove ${b.value}`);
          x.addEventListener('click', () => { b.checked = false; b.dispatchEvent(new Event('change', { bubbles: true })); btn.focus(); });
          li.append(x); return li;
        }));
      };
      boxes.forEach(b => b.addEventListener('change', sync));
      document.addEventListener('click', e => { if (!ms.contains(e.target)) setOpen(false); });
      ms.addEventListener('keydown', e => { if (e.key === 'Escape' && ms.classList.contains('open')) { e.stopPropagation(); setOpen(false); btn.focus(); } });
      f.avSyncMs = sync; sync();
    }

    /* Region -> country list for that region -> phone country code follows the country */
    const region = one('[data-region]', f), country = one('[data-country-list]', f), code = one('.tel-code', f);
    if (region && country) {
      const groups = all('optgroup', country).map(g => ({ label: g.label, opts: all('option', g).map(o => o.cloneNode(true)) }));
      const fill = keep => {
        const g = groups.find(x => x.label === region.value) || groups[0];
        country.replaceChildren(...g.opts.map(o => o.cloneNode(true)));
        const want = keep && [...country.options].find(o => o.text === keep);
        (want || country.options[0]).selected = true;
        setCode();
      };
      const setCode = () => {
        if (!code) return;
        const o = [...code.options].find(x => x.dataset.country === country.value);
        if (o) o.selected = true;
        showCode();
      };
      const showCode = () => { const v = code && one('.tel-code-val', f); if (v) v.textContent = code.value; };
      code?.addEventListener('change', showCode);
      region.addEventListener('change', () => fill());
      country.addEventListener('change', setCode);
      f.avSyncLoc = () => fill(country.querySelector('option[selected]')?.text || 'India');
      fill(country.value);
    }

    f._avShown = performance.now();
    f.avReset = () => { f._avShown = performance.now(); f.reset(); f.avSyncMs?.(); f.avSyncLoc?.(); f.classList.remove('sent'); one('.enq-done', f).hidden = true; one('.enq-fail', f).hidden = true; all('[aria-invalid]', f).forEach(i => i.removeAttribute('aria-invalid')); all('.field-error', f).forEach(p => p.hidden = true); show(0); syncAgree(); };

    const fallbacks = data => {
      const body = summaryText(data);
      const mail = one('[data-fallback=email]', f), wa = one('[data-fallback=whatsapp]', f);
      if (mail) mail.href = `mailto:${f.dataset.email}?subject=${encodeURIComponent(subjectFor(f, data))}&body=${encodeURIComponent(body)}`;
      if (wa) wa.href = `https://wa.me/${f.dataset.whatsapp}?text=${encodeURIComponent('Hello Avardian,\n' + body)}`;
    };
    f.addEventListener('submit', async e => {
      e.preventDefault();
      for (let i = 0; i < steps.length; i++) if (!valid(i)) { show(i); valid(i); return; }
      const data = collect(f);
      if (data.first_name) data.name = [data.first_name, data.last_name].filter(Boolean).join(' ');
      one('.enq-fail', f).hidden = true;
      if (f._honey?.value) return; // bots fill the hidden field
      // bots send forms the instant a page opens; people take a few seconds
      const early = 2500 - (performance.now() - (f._avShown || 0));
      // at most 3 sends of the same form from one browser in 10 minutes
      const coolKey = 'av_sent_' + (f.dataset.source || f.dataset.kind || 'form');
      let sent = []; try { sent = JSON.parse(localStorage.getItem(coolKey) || '[]').filter(t => Date.now() - t < 600000); } catch {}
      if (sent.length >= 3) { failBox(f, true).focus(); return; }
      data._subject = subjectFor(f, data);
      data.page = location.href;
      const endpoint = f.dataset.endpoint;
      const useDb = !!(f.dataset.store && BACKEND.supabaseUrl && BACKEND.supabaseAnonKey);
      const useEmail = !useDb || f.dataset.notify !== 'fallback';
      fallbacks(data);
      if (useEmail && !endpoint && !useDb) { location.href = one('[data-fallback=email]', f).href; return; }
      submit.disabled = true; const label = submit.innerHTML; submit.textContent = 'Sending…';
      try {
        if (early > 0) await new Promise(r => setTimeout(r, early));
        const db = useDb ? saveRow(f.dataset.store, data) : null;
        const mail = useEmail && endpoint ? (async () => {
          const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(data) });
          const out = await res.json().catch(() => ({}));
          if (!res.ok || String(out.success) === 'false') throw new Error(out.message || res.status);
        })() : null;
        // the database is the record: once the row is saved, a failed email notification does not fail the form
        const [dbr, mailr] = await Promise.allSettled([db, mail]);
        if (db ? dbr.status === 'rejected' : (mail && mailr.status === 'rejected')) throw (db ? dbr.reason : mailr.reason);
        try { sent.push(Date.now()); localStorage.setItem(coolKey, JSON.stringify(sent)); } catch {}
        const sum = one('.enq-summary', f);
        if (sum) sum.innerHTML = Object.keys(LABELS).filter(k => data[k] && k !== 'assessment').map(k => `<dt>${LABELS[k]}</dt><dd>${esc(data[k])}</dd>`).join('');
        f.classList.add('sent'); one('.enq-done', f).hidden = false;
        one('.enq-done', f).focus();
        track({ application: 'job_application', pdf: 'pdf_request', subscribe: 'sign_up', unsubscribe: 'unsubscribe' }[f.dataset.kind] || 'generate_lead', { form: f.dataset.source, services: data.services, sector: data.sector, position: data.position });
      } catch (x) {
        failBox(f, x && x.limit).focus();
        track('form_error', { form: f.dataset.source });
      } finally { submit.innerHTML = label; submit.disabled = false; syncAgree(); }
    });
  }
  all('form.enquiry').forEach(initEnquiry);

  // Prefill: pick services and attach a note (used by service pages, the chat and the DPDP check)
  const prefill = (f, { service, assessment, message } = {}) => {
    if (!f) return;
    if (service) all('[name=services]', f).forEach(c => { if (c.value.toLowerCase() === String(service).toLowerCase()) { c.checked = true; c.dispatchEvent(new Event('change', { bubbles: true })); } });
    if (assessment) f.assessment.value = assessment;
    if (message && f.message && !f.message.value) f.message.value = message;
  };
  const q = new URLSearchParams(location.search);
  if (q.get('service')) all('form.enquiry').forEach(f => prefill(f, { service: q.get('service') }));
  window.avPrefillEnquiry = prefill;

  /* ---------- Careers: filters, 5 positions per page, and "Apply now" opens the form ---------- */
  const jobList = one('[data-jobs]');
  if (jobList) {
    const PER = 5, jobs = all('.job', jobList), tools = one('[data-jobs-tools]');
    const f = { q: one('[data-jf="q"]', tools), unit: one('[data-jf="unit"]', tools), level: one('[data-jf="level"]', tools) };
    const count = one('[data-jobs-count]'), none = one('[data-jobs-none]'), pager = one('[data-jobs-pages]');
    let page = 1;
    const render = (scroll) => {
      const q = f.q.value.trim().toLowerCase(), unit = f.unit.value, level = f.level.value;
      const hits = jobs.filter(j => (!unit || j.dataset.unit === unit) && (!level || j.dataset.level === level) && (!q || q.split(/\s+/).every(w => j.dataset.text.includes(w))));
      const pages = Math.max(1, Math.ceil(hits.length / PER)); page = Math.min(page, pages);
      const from = (page - 1) * PER;
      jobs.forEach(j => { j.hidden = true; });
      hits.slice(from, from + PER).forEach((j, i) => { j.hidden = false; j.style.setProperty('--d', `${i * 0.05}s`); });
      count.textContent = hits.length ? `Showing ${from + 1}–${Math.min(from + PER, hits.length)} of ${hits.length} role${hits.length === 1 ? '' : 's'}` : 'No matching roles';
      none.hidden = !!hits.length;
      all('[data-jf-clear]').forEach(b => { if (b.closest('[data-jobs-tools]')) b.hidden = !(q || unit || level); });
      pager.hidden = pages < 2; pager.innerHTML = '';
      if (pages > 1) {
        const btn = (label, p, opts = {}) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'jp' + (opts.cls ? ' ' + opts.cls : ''); b.innerHTML = label; if (opts.aria) b.setAttribute('aria-label', opts.aria); if (p === page && !opts.nav) b.setAttribute('aria-current', 'page'); b.disabled = !!opts.disabled; b.addEventListener('click', () => { page = p; render(true); }); pager.append(b); };
        btn('‹ <span>Previous</span>', page - 1, { nav: true, cls: 'jp-nav', aria: 'Previous page', disabled: page === 1 });
        for (let p = 1; p <= pages; p++) btn(String(p), p, { aria: `Page ${p}` });
        btn('<span>Next</span> ›', page + 1, { nav: true, cls: 'jp-nav', aria: 'Next page', disabled: page === pages });
      }
      if (scroll) tools.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
    };
    Object.values(f).forEach(el => el.addEventListener('input', () => { page = 1; render(false); }));
    all('[data-jf-clear]').forEach(b => b.addEventListener('click', () => { f.q.value = ''; f.unit.value = ''; f.level.value = ''; page = 1; render(false); f.q.focus(); }));
    render(false);
  }
  /* ---------- Careers: the side panel with a position's full details ---------- */
  const jd = one('[data-jd]');
  if (jd) {
    const panel = one('.jd-panel', jd), applyBtn = one('[data-jd-apply]', jd);
    let opener = null;
    const close = () => { if (jd.hidden) return; jd.classList.remove('open'); document.documentElement.style.overflow = ''; setTimeout(() => { jd.hidden = true; }, reduce ? 0 : 280); opener?.focus({ preventScroll: true }); };
    const open = (job, from) => {
      opener = from;
      one('[data-jd-title]', jd).textContent = job.querySelector('h3').textContent.trim();
      one('[data-jd-unit]', jd).textContent = job.dataset.unit || '';
      const facts = job.querySelector('.job-facts'); one('[data-jd-facts]', jd).replaceChildren(...(facts ? [facts.cloneNode(true)] : []));
      one('[data-jd-body]', jd).replaceChildren(...[...job.querySelector('.job-full').childNodes].map(n => n.cloneNode(true)));
      one('.jd-h', jd).hidden = !one('[data-jd-body]', jd).textContent.trim();
      applyBtn.dataset.apply = job.querySelector('.job-apply').dataset.apply;
      jd.hidden = false; document.documentElement.style.overflow = 'hidden'; panel.scrollTop = 0;
      requestAnimationFrame(() => jd.classList.add('open'));
      panel.focus({ preventScroll: true });
      track('job_view', { position: applyBtn.dataset.apply });
    };
    all('[data-jd-open]').forEach(b => b.addEventListener('click', () => open(b.closest('.job'), b)));
    all('[data-jd-close]', jd).forEach(b => b.addEventListener('click', close));
    // "Apply now" in the panel: close the panel first (capture runs before the apply handler scrolls to the form)
    panel.addEventListener('click', e => { if (e.target.closest('[data-jd-apply]')) { opener = null; close(); } }, true);
    document.addEventListener('keydown', e => {
      if (jd.hidden) return;
      if (e.key === 'Escape') close();
      if (e.key === 'Tab') { const f = [...panel.querySelectorAll('button,a[href]')]; const first = f[0], last = f[f.length - 1];
        if (e.shiftKey && (document.activeElement === first || document.activeElement === panel)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
    });
  }
  const applyForm = one('#enquiry-careers');
  if (applyForm) {
    const sec = one('[data-apply-sec]');
    const pick = title => { const t = String(title).toLowerCase(), opts = [...applyForm.position.options]; const o = opts.find(o => o.value.toLowerCase() === t) || opts.find(o => o.value.toLowerCase().startsWith(t + ' (job id')) || opts.find(o => o.value.toLowerCase().includes('job id ' + t + ')')); if (o) applyForm.position.value = o.value; };
    if (q.get('role')) pick(q.get('role'));
    all('[data-apply]').forEach(a => a.addEventListener('click', e => {
      e.preventDefault(); pick(a.dataset.apply);
      if (sec) sec.hidden = false;
      sec?.querySelectorAll('.reveal').forEach(el => el.classList.add('in', 'is-in', 'visible'));
      one('#apply').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      setTimeout(() => applyForm.name.focus({ preventScroll: true }), reduce ? 0 : 600);
      track('apply_click', { position: a.dataset.apply });
    }));
  }

  /* ---------- Dialog: every [data-open-enquiry] link opens the form in place ---------- */
  const dlg = one('#enquiry-dialog');
  const openEnquiry = (opts = {}) => {
    if (!dlg?.showModal) { location.href = siteUrl('/contact/'); return; }
    const f = one('form', dlg);
    if (f.classList.contains('sent')) f.avReset(); // fresh form for a second enquiry
    prefill(f, opts);
    dlg.showModal();
    track('enquiry_open', { label: opts.from || 'link' });
  };
  window.avOpenEnquiry = openEnquiry;
  document.addEventListener('click', e => {
    const a = e.target.closest('[data-open-enquiry]');
    if (!a || e.metaKey || e.ctrlKey) return;
    const inline = one('main form.enquiry');
    if (!dlg && inline) { // the contact page has the form already: go to it
      e.preventDefault();
      prefill(inline, { service: a.dataset.service });
      inline.closest('.form-card')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      one('input:not([type=hidden]):not([name=_honey])', inline)?.focus({ preventScroll: true });
      return;
    }
    if (!dlg) return;
    e.preventDefault();
    openEnquiry({ service: a.dataset.service, from: a.dataset.label });
  });
  if (dlg) {
    one('[data-close-dialog]', dlg).addEventListener('click', () => dlg.close());
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); // backdrop
  }

  /* ---------- Service orbit: show the pointed-at service in the centre; step through them while idle ---------- */
  all('[data-orbit]').forEach(o => {
    const chips = all('.orbit-chip', o), spokes = all('.orbit-spoke', o);
    const def = one('[data-default]', o), live = one('[data-live]', o);
    const [tag, title, sum] = [...live.children];
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let idx = -1, held = false, timer = null;
    const show = i => {
      idx = i;
      chips.forEach((c, k) => c.classList.toggle('is-active', k === i));
      spokes.forEach((l, k) => l.classList.toggle('is-active', k === i));
      const c = chips[i];
      tag.textContent = c.dataset.tag; title.textContent = c.dataset.title; sum.textContent = c.dataset.summary;
      def.hidden = true; live.hidden = false;
      live.classList.remove('swap'); void live.offsetWidth; live.classList.add('swap');
    };
    chips.forEach((c, i) => {
      ['mouseenter', 'focus'].forEach(ev => c.addEventListener(ev, () => { held = true; show(i); }));
      ['mouseleave', 'blur'].forEach(ev => c.addEventListener(ev, () => { held = false; }));
    });
    o.classList.add('orbit-armed');
    new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) {
        o.classList.add('is-on');
        if (!reduce && !timer) timer = setInterval(() => { if (!held && !document.hidden) show((idx + 1) % chips.length); }, 3200);
      } else { clearInterval(timer); timer = null; }
    }), { threshold: .3 }).observe(o);
  });

  /* ---------- Chat assistant ---------- */
  const chat = one('#chat'), launch = one('.chat-launch'), dataEl = one('#chat-data');
  if (chat && launch && dataEl) {
    const D = JSON.parse(dataEl.textContent), bot = D.bot, topics = bot.topics;
    const byId = Object.fromEntries(topics.map(t => [t.id, t]));
    const log = one('.chat-log', chat), quick = one('.chat-quick', chat), input = one('#chat-text', chat);
    let started = false;
    const ICON_ARROW = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
    const scroll = () => { log.scrollTop = log.scrollHeight; };
    const add = (html, who = 'bot') => { const m = document.createElement('div'); m.className = `msg msg-${who}`; m.innerHTML = html; log.appendChild(m); scroll(); return m; };
    const setQuick = ids => {
      quick.innerHTML = '';
      (ids || bot.quickReplies).filter(id => byId[id]).forEach(id => {
        const b = document.createElement('button'); b.type = 'button'; b.textContent = byId[id].label;
        b.addEventListener('click', () => ask(byId[id].label, byId[id])); quick.appendChild(b);
      });
    };
    const answer = t => {
      let text = t.answer || '', links = [...(t.links || [])];
      if (t.service && D.services[t.service]) {
        const s = D.services[t.service];
        text = text || `${s.title}: ${s.summary}`;
        links.unshift({ label: `About ${s.title}`, url: s.url });
      }
      let html = `<p>${esc(text)}</p>`;
      const btns = links.map(l => `<a href="${esc(siteUrl(l.url))}" data-track="chat_link" data-label="${esc(t.id)}">${esc(l.label)} ${ICON_ARROW}</a>`);
      if (t.action === 'enquiry') btns.push(`<button type="button" data-chat-enquiry="${esc(t.id)}">Send an enquiry ${ICON_ARROW}</button>`);
      if (t.whatsapp && D.whatsapp) btns.push(`<a href="https://wa.me/${esc(D.whatsapp)}" target="_blank" rel="noopener" data-track="contact_click" data-label="whatsapp_chat">Chat on WhatsApp ${ICON_ARROW}</a>`);
      if (btns.length) html += `<div class="msg-links">${btns.join('')}</div>`;
      return html;
    };
    const reply = (html, nextIds) => {
      const typing = add('<span class="typing" aria-label="Assistant is typing"><i></i><i></i><i></i></span>');
      typing.classList.add('is-typing');
      setTimeout(() => { typing.innerHTML = html; typing.classList.remove('is-typing'); scroll(); setQuick(nextIds); }, reduce ? 0 : 550);
    };
    const norm = s => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
    const match = text => {
      const t = ` ${norm(text)} `; let best = null, score = 0;
      for (const tp of topics) {
        let s = 0;
        for (const k of tp.keywords || []) { const nk = norm(k); if (nk && t.includes(` ${nk} `)) s += nk.split(' ').length + 1; else if (nk.length > 4 && t.includes(nk)) s += 1; }
        if (s > score) { score = s; best = tp; }
      }
      return best;
    };
    function ask(text, topic) {
      add(`<p>${esc(text)}</p>`, 'user');
      const t = topic || match(text);
      track('chat_question', { topic: t ? t.id : 'fallback' });
      if (t) reply(answer(t), t.next);
      else reply(answer({ id: 'fallback', answer: bot.fallback, action: 'enquiry' }), bot.quickReplies);
    }
    const open = state => {
      chat.hidden = !state; launch.setAttribute('aria-expanded', state); launch.setAttribute('aria-label', state ? 'Close chat assistant' : 'Open chat assistant');
      launch.classList.add('seen');
      if (state) {
        if (!started) { started = true; add(`<p>${esc(bot.greeting)}</p>`); setQuick(); }
        input.focus();
        track('chat_open');
      } else launch.focus();
    };
    launch.addEventListener('click', () => open(chat.hidden));
    one('.chat-close', chat).addEventListener('click', () => open(false));
    chat.addEventListener('keydown', e => { if (e.key === 'Escape') open(false); });
    one('.chat-input', chat).addEventListener('submit', e => {
      e.preventDefault(); const v = input.value.trim(); if (!v) return; input.value = ''; ask(v);
    });
    log.addEventListener('click', e => {
      const b = e.target.closest('[data-chat-enquiry]'); if (!b) return;
      open(false); openEnquiry({ from: 'chat' });
    });
    // Any link with data-open-chat opens the assistant
    document.addEventListener('click', e => { if (e.target.closest('[data-open-chat]')) { e.preventDefault(); open(true); } });
  }

  /* ---------- Filters: [data-filters] buttons show/hide [data-tags] items ---------- */
  all('[data-filters]').forEach(bar => {
    const scope = one(bar.dataset.filters), items = all('[data-tags]', scope), count = one('.filter-count', scope.parentElement);
    const search = one(`[data-search-for="${bar.dataset.filters}"]`);
    let tag = 'all';
    const apply = () => {
      const term = (search?.value || '').trim().toLowerCase(); let n = 0;
      items.forEach(it => {
        const show = (tag === 'all' || it.dataset.tags.split('|').includes(tag)) && (!term || term.split(/\s+/).every(w => (it.dataset.search || it.textContent).toLowerCase().includes(w)));
        it.classList.toggle('is-filtered-out', !show); if (show) n++;
      });
      if (count) count.textContent = `Showing ${n} of ${items.length}`;
      const empty = one('.no-results', scope.parentElement); if (empty) empty.hidden = n > 0;
    };
    all('button', bar).forEach(b => b.addEventListener('click', () => {
      tag = b.dataset.filter; all('button', bar).forEach(x => x.setAttribute('aria-pressed', x === b)); apply();
      track('filter', { value: tag });
    }));
    search?.addEventListener('input', apply);
    apply();
  });

  /* ---------- Three-question DPDP teaser ---------- */
  all('[data-quiz]').forEach(box => {
    const qs = all('.quiz-q', box), res = one('.quiz-result', box), dots = all('.quiz-dots i', box);
    let yes = 0;
    const go = i => {
      qs.forEach((q, n) => { q.hidden = n !== i; });
      res.hidden = i < qs.length;
      dots.forEach((d, n) => d.classList.toggle('on', n <= i));
    };
    qs.forEach((q, i) => all('[data-a]', q).forEach(b => b.addEventListener('click', () => {
      yes += +b.dataset.a;
      if (i < qs.length - 1) { go(i + 1); one('[data-a]', qs[i + 1]).focus(); return; }
      one('[data-result]', res).textContent = yes === qs.length
        ? 'A good start. The full assessment asks 10 questions on the obligations that carry the most risk, including rights, children\'s data and vendors.'
        : yes > 0 ? `You answered yes to ${yes} of ${qs.length}. There are likely gaps worth closing before May 2027.`
          : 'These are core DPDP obligations, so now is a good time to start. The full assessment gives you a prioritised plan.';
      go(qs.length); res.focus();
      track('dpdp_teaser_complete', { yes });
    })));
    one('[data-quiz-restart]', box).addEventListener('click', () => { yes = 0; go(0); one('[data-a]', qs[0]).focus(); });
    go(0);
  });

  /* ---------- Count-up numbers ---------- */
  const counters = all('[data-count]');
  if (counters.length) {
    const run = el => {
      const end = parseFloat(el.dataset.count), suffix = el.dataset.suffix || '', t0 = performance.now(), dur = 1400;
      if (reduce) { el.textContent = end + suffix; return; }
      const step = t => { const p = Math.min(1, (t - t0) / dur), v = Math.round(end * (1 - Math.pow(1 - p, 3))); el.textContent = v + suffix; if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    };
    const io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { run(x.target); io.unobserve(x.target); } }), { threshold: .5 });
    counters.forEach(c => io.observe(c));
  }

  /* ---------- Tabs ---------- */
  all('.tabs').forEach(box => {
    const tabs = all('[role=tab]', box);
    const select = t => tabs.forEach(x => {
      const on = x === t; x.setAttribute('aria-selected', on); x.tabIndex = on ? 0 : -1;
      one('#' + x.getAttribute('aria-controls')).hidden = !on;
    });
    tabs.forEach((t, i) => {
      t.addEventListener('click', () => select(t));
      t.addEventListener('keydown', e => {
        const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (d) { const n = tabs[(i + d + tabs.length) % tabs.length]; select(n); n.focus(); }
      });
    });
  });

  /* ---------- Copy link buttons ---------- */
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-copy-link]'); if (!b) return;
    try { await navigator.clipboard.writeText(location.href); b.lastChild.textContent = ' Link copied'; } catch { /* clipboard blocked */ }
  });
})();

/* ---------- Partners rail: arrows and gentle auto-slide appear only when the logos overflow ---------- */
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-partners]').forEach((rail) => {
    const track = rail.querySelector('.partners-track');
    const prev = rail.querySelector('.pr-prev'), next = rail.querySelector('.pr-next');
    let timer = null, paused = false;
    const step = () => { const c = track.querySelector('.partner-card'); return c ? c.getBoundingClientRect().width + 18 : 240; };
    const atEnd = () => track.scrollLeft + track.clientWidth >= track.scrollWidth - 4;
    const go = (dir) => {
      if (dir > 0 && atEnd()) track.scrollTo({ left: 0 });
      else if (dir < 0 && track.scrollLeft <= 2) track.scrollTo({ left: track.scrollWidth });
      else track.scrollBy({ left: dir * step() });
    };
    const update = () => {
      const scroll = track.scrollWidth > track.clientWidth + 2;
      rail.classList.toggle('is-scroll', scroll);
      prev.hidden = next.hidden = !scroll;
      clearInterval(timer); timer = null;
      if (scroll && !reduce) timer = setInterval(() => { if (!paused && !document.hidden) go(1); }, 3200);
    };
    prev.addEventListener('click', () => go(-1));
    next.addEventListener('click', () => go(1));
    ['pointerenter', 'focusin'].forEach((e) => rail.addEventListener(e, () => { paused = true; }));
    rail.addEventListener('pointerleave', () => { paused = false; });
    rail.addEventListener('focusout', (e) => { if (!rail.contains(e.relatedTarget)) paused = false; });
    new ResizeObserver(update).observe(track);
    update();
  });
})();

/* ---------- Scroll progress bar + services stack (depth, image ease-in, list follows) ---------- */
(() => {
  const root = document.documentElement;
  const bar = document.querySelector('.scroll-progress');
  const cards = [...document.querySelectorAll('.stack-card')];
  const links = [...document.querySelectorAll('.stack-nav a')];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let ticking = false, shown = -1;
  const frame = () => {
    ticking = false;
    const max = root.scrollHeight - innerHeight;
    if (bar) bar.style.setProperty('--sp', max > 0 ? Math.min(1, scrollY / max).toFixed(4) : 0);
    if (!cards.length) return;
    let current = 0;
    cards.forEach((c, i) => {
      const r = c.getBoundingClientRect();
      const stickTop = parseFloat(getComputedStyle(c).top) || 0;
      if (r.top <= stickTop + 2) current = i;
      if (!reduce) {
        const next = cards[i + 1];
        const p = next ? Math.max(0, Math.min(1, 1 - (next.getBoundingClientRect().top - r.top) / r.height)) : 0;
        c.style.setProperty('--p', p.toFixed(3));
        c.style.setProperty('--e', Math.max(0, Math.min(1, 1 - (r.top - stickTop) / innerHeight)).toFixed(3));
      }
    });
    links.forEach((a, i) => (i === current ? a.setAttribute('aria-current', 'step') : a.removeAttribute('aria-current')));
    // keep the current service visible inside the side list when the list is taller than its space
    const nav = links[0]?.closest('.stack-nav'), on = links[current];
    if (nav && on && current !== shown && nav.scrollHeight > nav.clientHeight + 2) {
      shown = current;
      const want = on.offsetTop - nav.offsetTop - (nav.clientHeight - on.offsetHeight) / 2;
      nav.scrollTo({ top: Math.max(0, want), behavior: reduce ? 'auto' : 'smooth' });
    }
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };
  // The list beside the stack: jump to any card, forwards or back. Pinned (sticky) cards report their pinned spot,
  // so read each card's real place on the page by unpinning them for a moment, then scroll there smoothly.
  const homeOf = i => {
    cards.forEach(c => { c.style.position = 'relative'; c.style.top = '0px'; });
    const y = cards[i].getBoundingClientRect().top + scrollY;
    cards.forEach(c => { c.style.position = ''; c.style.top = ''; });
    return y - (parseFloat(getComputedStyle(cards[i]).top) || 0);
  };
  links.forEach((a, i) => a.addEventListener('click', e => {
    if (!cards[i]) return;
    e.preventDefault();
    scrollTo({ top: Math.ceil(homeOf(i)) + 2, behavior: reduce ? 'auto' : 'smooth' });
    history.replaceState(null, '', a.hash);
    if (e.detail === 0) cards[i].querySelector('a')?.focus({ preventScroll: true }); // keyboard: move focus along too
  }));
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll);
  frame();
})();
