/* Avardian Console: one place to edit the website and see subscribers, unsubscribes, PDF requests and cookie choices.
   The content forms are built from config.yml (the list of every editable section and field). */
(() => {
  'use strict';
  const API = '/cms-auth/api.php';
  const $ = (s, el = document) => el.querySelector(s);
  const h = (tag, attrs = {}, ...kids) => {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, v);
    }
    for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    return el;
  };

  let me = null, schema = null, dirty = false, current = null;
  const cache = new Map();   // path -> {sha, content}

  /* ---------- helpers ---------- */
  const toast = (msg, bad = false, ms = 4200) => {
    const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (bad ? ' bad' : ''); t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, ms);
  };
  async function api(action, { method = 'GET', body, query = {}, form } = {}) {
    const qs = new URLSearchParams({ a: action, ...query }).toString();
    const opts = { method, credentials: 'same-origin', headers: {} };
    if (me && me.csrf) opts.headers['X-AV-CSRF'] = me.csrf;
    if (form) opts.body = form;
    else if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    let res, data;
    try { res = await fetch(API + '?' + qs, opts); data = await res.json(); }
    catch { throw new Error('Could not reach the server. Check your connection and try again.'); }
    if (res.status === 401 && action !== 'login') { showLogin('Your session ended. Please sign in again.'); throw new Error('Please sign in again.'); }
    if (!res.ok) throw new Error(data && data.error || 'Something went wrong.');
    return data;
  }
  const fmtDate = v => { if (!v) return ''; const d = new Date(v); return isNaN(d) ? String(v) : d.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); };
  const ymd = d => d.toISOString().slice(0, 10);
  const slugify = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 70) || 'untitled';
  const clone = v => JSON.parse(JSON.stringify(v));

  /* ---------- front matter (news and blog posts) ---------- */
  function normalise(v) {   // dates in YAML become Date objects: keep them as YYYY-MM-DD text
    if (v instanceof Date) return ymd(v);
    if (Array.isArray(v)) return v.map(normalise);
    if (v && typeof v === 'object') { for (const k of Object.keys(v)) v[k] = normalise(v[k]); return v; }
    return v;
  }
  function parseMd(text) {
    const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(text);
    if (!m) return { body: text };
    const data = normalise(jsyaml.load(m[1]) || {});
    data.body = m[2].replace(/^\r?\n/, '');
    return data;
  }
  function dumpMd(data) {
    const d = clone(data); const body = d.body || ''; delete d.body;
    for (const k of Object.keys(d)) if (d[k] === '' || d[k] == null || (Array.isArray(d[k]) && !d[k].length)) delete d[k];
    return '---\n' + jsyaml.dump(d, { lineWidth: -1, noRefs: true }) + '---\n' + body.replace(/\s+$/, '') + '\n';
  }

  /* ---------- sign-in ---------- */
  function showLogin(msg) {
    me = null; $('#boot').hidden = true; $('#app').hidden = true; $('#login').hidden = false;
    const e = $('#login-err'); e.hidden = !msg; e.textContent = msg || '';
    setTimeout(() => $('#email').focus(), 50);
  }
  $('#login-form').addEventListener('submit', async ev => {
    ev.preventDefault();
    const btn = ev.target.querySelector('[type=submit]'), err = $('#login-err');
    const email = $('#email').value.trim(), password = $('#password').value;
    if (!email || !password) { err.textContent = 'Enter your email and password.'; err.hidden = false; return; }
    btn.disabled = true; btn.textContent = 'Signing in…'; err.hidden = true;
    try {
      const r = await api('login', { method: 'POST', body: { email, password } });
      $('#password').value = '';
      await start(r);
    } catch (e) { err.textContent = e.message; err.hidden = false; }
    finally { btn.disabled = false; btn.textContent = 'Sign in'; }
  });
  $('.pw-eye').addEventListener('click', e => {
    const i = $('#password'), show = i.type === 'password';
    i.type = show ? 'text' : 'password'; e.target.textContent = show ? 'Hide' : 'Show'; e.target.setAttribute('aria-pressed', show);
  });
  $('#logout').addEventListener('click', async () => {
    if (dirty && !confirm('You have unsaved changes. Sign out anyway?')) return;
    try { await api('logout', { method: 'POST' }); } catch {}
    dirty = false; showLogin();
  });
  $('.menu-btn').addEventListener('click', e => { const s = $('#side'), o = !s.classList.contains('open'); s.classList.toggle('open', o); e.currentTarget.setAttribute('aria-expanded', o); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && $('#side').classList.contains('open')) { $('#side').classList.remove('open'); $('.menu-btn').setAttribute('aria-expanded', 'false'); $('.menu-btn').focus(); } });
  $('.skip') && $('.skip').addEventListener('click', e => { e.preventDefault(); $('#view').focus(); });
  addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- data (Supabase) ---------- */
  const TABLES = {
    subscribers: { title: 'Subscribers', icon: '✉', desc: 'Everyone on the newsletter list, with their current status. People who unsubscribe stay here marked "unsubscribed".', order: 'subscribed_at.desc',
      cols: [['email', 'Email'], ['name', 'Name'], ['status', 'Status'], ['source', 'Signed up from'], ['subscribed_at', 'Subscribed'], ['unsubscribed_at', 'Unsubscribed'], ['unsubscribe_reason', 'Reason']], filter: ['status', ['subscribed', 'unsubscribed']] },
    newsletter_signups: { title: 'Newsletter sign-ups', icon: '＋', desc: 'Every sign-up form sent from the website, newest first.', order: 'created_at.desc',
      cols: [['created_at', 'Date'], ['email', 'Email'], ['name', 'Name'], ['source', 'Form'], ['page', 'Page']] },
    unsubscribes: { title: 'Unsubscribes', icon: '−', desc: 'People who left the newsletter, with the reason they gave.', order: 'created_at.desc',
      cols: [['created_at', 'Date'], ['email', 'Email'], ['reason', 'Reason'], ['details', 'Details'], ['page', 'Page']] },
    pdf_requests: { title: 'Blog PDF requests', icon: '⇩', desc: 'Visitors who asked for a full PDF guide. Email them the PDF, then mark the request as sent.', order: 'created_at.desc',
      cols: [['created_at', 'Date'], ['resource', 'Guide'], ['name', 'Name'], ['email', 'Email'], ['organisation', 'Organisation'], ['phone', 'Phone'], ['subscribe', 'Newsletter'], ['status', 'Status']], filter: ['status', ['new', 'sent']], markSent: true },
    cookie_consents: { title: 'Cookie consents', icon: '◐', desc: 'Every choice made on the cookie banner. Visitor IDs are random, not names.', order: 'created_at.desc',
      cols: [['created_at', 'Date'], ['action', 'Choice'], ['analytics', 'Analytics'], ['functional', 'Functional'], ['gpc', 'Privacy signal'], ['visitor_id', 'Visitor ID'], ['page', 'Page']], filter: ['action', ['accept_all', 'reject_all', 'custom', 'update']] },
  };
  async function dataToken() {
    if (me.data && me.data.expires * 1000 - Date.now() > 60000) return me.data.token;
    me.data = await api('token'); return me.data.token;
  }
  async function sb(path, opts = {}) {
    const token = await dataToken();
    const res = await fetch(me.supabaseUrl + '/rest/v1/' + path, { ...opts, headers: { apikey: me.anonKey, Authorization: 'Bearer ' + token, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
    if (!res.ok) throw new Error('Could not load the data (' + res.status + ').');
    return res.status === 204 ? null : res.json();
  }

  /* ---------- navigation ---------- */
  function buildNav() {
    const side = $('#side'); side.innerHTML = '';
    const link = (href, icon, text, extra) => h('a', { href }, h('span', { class: 'ic', 'aria-hidden': 'true' }, icon), text, extra || null);
    side.append(h('h3', {}, 'Overview'), link('#/', '⌂', 'Dashboard'), link('#/analytics', '↗', 'Website analytics'));
    side.append(h('h3', {}, 'Website'));
    for (const c of schema.collections) {
      if (c.folder) side.append(link('#/c/' + c.name, c.name === 'blog' ? '▤' : '✎', c.label));
      else side.append(link('#/c/' + c.name, c.name === 'settings' ? '⚙' : c.name === 'chat' ? '💬' : '▦', c.label));
    }
    side.append(h('h3', {}, 'Audience & requests'));
    for (const [k, t] of Object.entries(TABLES)) side.append(link('#/d/' + k, t.icon, t.title, h('span', { class: 'count', 'data-count': k, hidden: true })));
    side.append(h('h3', {}, 'Help'), link('#/help', '?', 'How the console works'));
  }
  function markNav() {
    const hash = location.hash || '#/';
    for (const a of $('#side').querySelectorAll('a')) {
      const href = a.getAttribute('href');
      const on = href === '#/' ? hash === '#/' : hash === href || hash.startsWith(href + '/');
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    }
  }
  let lastHash = location.hash;
  addEventListener('hashchange', () => {
    if (dirty && !confirm('You have unsaved changes. Leave without saving?')) { history.replaceState(null, '', lastHash || '#/'); return; }
    dirty = false; route();
  });
  function route() {
    lastHash = location.hash;
    $('#side').classList.remove('open'); $('.menu-btn').setAttribute('aria-expanded', 'false');
    markNav();
    const parts = (location.hash.replace(/^#\/?/, '') || '').split('/').map(decodeURIComponent);
    const view = $('#view'); view.innerHTML = ''; $('.savebar') && $('.savebar').remove();
    current = null;
    const go = async () => {
      if (!parts[0]) return dashboard(view);
      if (parts[0] === 'help') return help(view);
      if (parts[0] === 'analytics') return analytics(view, +parts[1] || 28);
      if (parts[0] === 'd' && TABLES[parts[1]]) return table(view, parts[1]);
      const col = schema.collections.find(c => c.name === parts[1]);
      if (parts[0] === 'c' && col) {
        if (col.folder) return parts[2] ? postEditor(view, col, parts[2]) : postList(view, col);
        if (parts[2]) { const f = col.files.find(x => x.name === parts[2]); if (f) return fileEditor(view, col, f); }
        return fileList(view, col);
      }
      view.append(h('p', { class: 'empty' }, 'Page not found.'));
    };
    go().catch(e => { view.append(h('p', { class: 'empty' }, e.message)); });
    if (route.done) view.focus({ preventScroll: true }); route.done = true; scrollTo(0, 0);
  }
  const head = (view, title, desc, crumbs, acts) => view.append(...[
    crumbs ? h('p', { class: 'crumbs' }, ...crumbs.flatMap((c, i) => [i ? ' / ' : '', c[1] ? h('a', { href: c[1] }, c[0]) : c[0]])) : null,
    h('div', { class: 'vh' }, h('div', {}, h('h1', {}, title), desc ? h('p', {}, desc) : null), acts ? h('div', { class: 'acts' }, acts) : null)].filter(Boolean));

  /* ---------- dashboard ---------- */
  async function dashboard(view) {
    head(view, 'Welcome back', 'Pick what you want to change. Every save goes live on avardian.com about 2 minutes later.');
    const stats = h('div', { class: 'cards' }); view.append(stats);
    const statCard = (k, label, hint) => { const n = h('div', { class: 'stat' }, '…'); stats.append(h('a', { class: 'card', href: '#/d/' + k }, h('p', {}, label), n, h('p', {}, hint))); return n; };
    const subs = statCard('subscribers', 'Newsletter subscribers', 'currently subscribed');
    const uns = statCard('unsubscribes', 'Unsubscribes', 'in total');
    const pdf = statCard('pdf_requests', 'PDF requests waiting', 'not yet sent');
    const ck = statCard('cookie_consents', 'Cookie choices', 'in the last 30 days');
    const count = async (path, el) => {
      try {
        const token = await dataToken();
        const r = await fetch(me.supabaseUrl + '/rest/v1/' + path, { method: 'HEAD', headers: { apikey: me.anonKey, Authorization: 'Bearer ' + token, Prefer: 'count=exact' } });
        el.textContent = (r.headers.get('content-range') || '*/0').split('/')[1];
      } catch { el.textContent = '–'; }
    };
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    count('subscribers?status=eq.subscribed&select=email', subs);
    count('unsubscribes?select=id', uns);
    count('pdf_requests?status=eq.new&select=id', pdf);
    count('cookie_consents?select=id&created_at=gte.' + since, ck);

    view.append(h('h2', { class: 'sec-title' }, 'Edit the website'));
    const grid = h('div', { class: 'cards' }); view.append(grid);
    for (const c of schema.collections) grid.append(h('a', { class: 'card', href: '#/c/' + c.name }, h('h3', {}, c.label), h('p', {}, c.description || (c.files ? c.files.map(f => f.label).join(', ') : ''))));
  }

  /* ---------- website analytics (Google Analytics, read through the console server) ---------- */
  async function analytics(view, days) {
    const pick = h('div', { class: 'seg', role: 'group', 'aria-label': 'Period' }, ...[7, 28, 90].map(d => h('a', { href: '#/analytics/' + d, 'aria-current': d === days ? 'true' : null }, 'Last ' + d + ' days')));
    head(view, 'Website analytics', 'Visitors to avardian.com, from Google Analytics. Only visitors who accept analytics cookies are counted. Figures refresh every 10 minutes.', [['Dashboard', '#/'], ['Website analytics']], pick);
    const box = h('div', {}, h('p', { class: 'empty' }, 'Loading analytics…')); view.append(box);
    let r; try { r = await api('analytics', { query: { days } }); } catch (e) { box.innerHTML = ''; box.append(h('div', { class: 'card form' }, h('h3', {}, 'Analytics could not load'), h('p', {}, e.message))); return; }
    box.innerHTML = '';
    if (!r.configured) {
      if (r.problem) { box.append(h('div', { class: 'card form' }, h('h3', {}, 'Analytics setup needs a fix'), h('p', {}, r.problem), h('p', {}, 'Change it in avardian-console-config.php on Hostinger (next to public_html), save, wait a minute and reload this page.'))); return; }
      box.append(h('div', { class: 'card form' }, h('h3', {}, 'Analytics is not connected to the console yet'),
        h('p', {}, 'The website already sends visits to Google Analytics. To see them here, your web team adds a read-only Google service account to the console\'s private config file, and gives that account Viewer access to the Analytics property.'),
        h('p', {}, 'Until then, open the full reports at analytics.google.com.'),
        h('p', {}, h('a', { class: 'btn btn-primary', href: 'https://analytics.google.com/', target: '_blank', rel: 'noopener' }, 'Open Google Analytics ↗'))));
      return;
    }
    const n = v => Math.round(v).toLocaleString('en-IN');
    const dur = s => { s = Math.round(s); return Math.floor(s / 60) + 'm ' + String(s % 60).padStart(2, '0') + 's'; };
    const t = r.totals, cards = h('div', { class: 'cards ga-cards' });
    const tile = (label, value, hint) => cards.append(h('div', { class: 'card' }, h('p', {}, label), h('div', { class: 'stat' }, value), h('p', {}, hint)));
    if (r.live !== null && r.live !== undefined) tile('On the site right now', n(r.live), 'active in the last 30 minutes');
    tile('Visitors', n(t.users), n(t.newUsers) + ' of them new');
    tile('Visits', n(t.sessions), 'sessions');
    tile('Page views', n(t.views), t.sessions ? (t.views / t.sessions).toFixed(1) + ' pages per visit' : '');
    tile('Average visit', dur(t.avgSession), Math.round(t.engagement * 100) + '% engaged visits');
    box.append(cards);
    // daily visitors: one bar per day
    const daily = r.daily || [];
    if (daily.length) {
      const max = Math.max(1, ...daily.map(d => d[1])), W = 720, H = 160, bw = W / daily.length;
      const fmt = d => new Date(d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8)).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('viewBox', `0 0 ${W} ${H + 22}`); svg.setAttribute('class', 'ga-chart'); svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', 'Visitors per day: highest ' + n(max) + ' on ' + fmt(daily.find(d => d[1] === max)[0]));
      daily.forEach((d, i) => {
        const bh = Math.max(d[1] ? 2 : 0, d[1] / max * H), rect = document.createElementNS(ns, 'rect');
        rect.setAttribute('x', i * bw + bw * .15); rect.setAttribute('width', Math.max(1, bw * .7)); rect.setAttribute('y', H - bh); rect.setAttribute('height', bh); rect.setAttribute('rx', 2);
        const tt = document.createElementNS(ns, 'title'); tt.textContent = fmt(d[0]) + ': ' + n(d[1]) + ' visitors, ' + n(d[2]) + ' page views'; rect.append(tt); svg.append(rect);
      });
      for (const [i, anchor] of [[0, 'start'], [daily.length - 1, 'end']]) { const tx = document.createElementNS(ns, 'text'); tx.setAttribute('x', anchor === 'start' ? 0 : W); tx.setAttribute('y', H + 17); tx.setAttribute('text-anchor', anchor); tx.textContent = fmt(daily[i][0]); svg.append(tx); }
      box.append(h('h2', { class: 'sec-title' }, 'Visitors per day'), h('div', { class: 'card' }, svg));
    }
    // ranked lists with a bar behind each value
    const list = (title, rows, label, unit) => {
      const max = Math.max(1, ...rows.map(x => x[1]));
      return h('div', { class: 'card ga-list' }, h('h3', {}, title), rows.length ? h('ol', {}, ...rows.map(x => h('li', { style: '--w:' + (x[1] / max * 100).toFixed(1) + '%' }, h('span', {}, label(x[0])), h('b', { title: n(x[1]) + ' ' + unit }, n(x[1]))))) : h('p', {}, 'No data for this period yet.'));
    };
    const EV = { generate_lead: 'Enquiries sent', sign_up: 'Newsletter sign-ups', job_application: 'Job applications', pdf_request: 'PDF requests', unsubscribe: 'Unsubscribes', dpdp_complete: 'DPDP assessments completed', dpdp_email: 'DPDP results emailed' };
    const DEV = { desktop: 'Computer', mobile: 'Phone', tablet: 'Tablet' };
    box.append(h('div', { class: 'ga-grid' },
      list('Most viewed pages', r.pages || [], p => p === '/' ? 'Home' : p, 'views'),
      list('How people found the site', r.channels || [], x => x, 'visits'),
      list('Countries', r.countries || [], x => x, 'visitors'),
      list('Devices', r.devices || [], x => DEV[x] || x, 'visitors'),
      list('Actions taken on the site', (r.events || []).sort((a, b) => b[1] - a[1]), x => EV[x] || x, 'times')));
    box.append(h('p', { class: 'ga-foot' }, 'Updated ' + new Date(r.fetched).toLocaleString('en-IN') + '. ', h('a', { href: 'https://analytics.google.com/', target: '_blank', rel: 'noopener' }, 'Open full reports in Google Analytics ↗')));
  }

  function help(view) {
    head(view, 'How the console works');
    const p = t => h('p', {}, t);
    view.append(h('div', { class: 'card form' },
      h('h3', {}, 'Editing the website'),
      p('Open a section on the left, change the text or pictures, and click Save at the bottom. The website updates about 2 minutes later. The badge at the top shows "Publishing…" until it is live.'),
      p('Lists (such as job positions or testimonials) have Add, Move up, Move down and Remove buttons. Click an item\'s name to open or close it.'),
      p('Pictures and files you upload are public on the website. Never upload internal documents, full paid guides or personal data.'),
      h('h3', {}, 'Audience and requests'),
      p('Subscribers, sign-ups, unsubscribes, PDF requests and cookie choices come straight from the website forms. Use Search to find someone and Download CSV to export the list.'),
      h('h3', {}, 'If something goes wrong'),
      p('If a save fails, wait a moment and try again. If someone else saved the same section at the same time, reload it and make your change again. For anything else, contact your web team.')));
  }

  /* ---------- content: loading and saving ---------- */
  async function load(path) {
    const r = await api('get', { query: { path } });
    cache.set(path, { sha: r.sha, content: r.content });
    return r;
  }
  async function save(path, content, sha) {
    const r = await api('save', { method: 'POST', body: { path, content, sha } });
    cache.set(path, { sha: r.sha, content });
    watchPublish();
    return r;
  }

  /* publishing badge */
  let pubTimer = 0;
  function watchPublish() {
    const el = $('#publish'); el.hidden = false; el.className = 'publish'; el.textContent = 'Publishing…';
    const t0 = Date.now(); clearTimeout(pubTimer);
    const tick = async () => {
      let run = null;
      try { run = (await api('status')).run; } catch {}
      const fresh = run && new Date(run.started).getTime() > t0 - 20000;
      if (fresh && run.status === 'completed') {
        // the build is done; the host copies it within about a minute
        if (run.conclusion === 'success') { el.className = 'publish ok'; el.textContent = 'Live in about a minute'; pubTimer = setTimeout(() => { el.textContent = 'Live'; }, 60000); }
        else { el.className = 'publish bad'; el.textContent = 'Publishing failed: contact your web team'; }
        return;
      }
      if (!run && Date.now() - t0 > 150000) { el.className = 'publish ok'; el.textContent = 'Saved: live within about 2 minutes'; return; }
      if (Date.now() - t0 > 600000) { el.className = 'publish bad'; el.textContent = 'Still publishing: check again later'; return; }
      pubTimer = setTimeout(tick, 8000);
    };
    pubTimer = setTimeout(tick, 8000);
  }

  /* ---------- content: lists ---------- */
  function fileList(view, col) {
    head(view, col.label, col.description, [['Dashboard', '#/'], [col.label]]);
    const list = h('div', { class: 'list' });
    for (const f of col.files) list.append(h('a', { class: 'row', href: '#/c/' + col.name + '/' + f.name }, h('div', {}, h('div', { class: 't' }, f.label), f.description ? h('div', { class: 'm' }, f.description) : null), h('span', { class: 'r' }, '›')));
    view.append(list);
  }
  async function postList(view, col) {
    const single = col.label_singular || 'item';
    head(view, col.label, col.description, [['Dashboard', '#/'], [col.label]], h('a', { class: 'btn btn-primary', href: '#/c/' + col.name + '/new' }, '+ New ' + single.toLowerCase()));
    const list = h('div', { class: 'list' }, h('p', { class: 'empty' }, 'Loading…')); view.append(list);
    const { files } = await api('list', { query: { folder: col.folder } });
    const posts = await Promise.all(files.map(async f => {
      try { const r = await load(f.path); return { f, d: parseMd(r.content) }; } catch { return { f, d: { title: f.name } }; }
    }));
    posts.sort((a, b) => String(b.d.date || '').localeCompare(String(a.d.date || '')));
    list.innerHTML = '';
    if (!posts.length) list.append(h('p', { class: 'empty' }, 'Nothing here yet.'));
    for (const { f, d } of posts) list.append(h('a', { class: 'row', href: '#/c/' + col.name + '/' + encodeURIComponent(f.name.replace(/\.md$/, '')) },
      h('div', {}, h('div', { class: 't' }, d.title || f.name), h('div', { class: 'm' }, [d.date, d.category].filter(Boolean).join(' · '))),
      h('span', { class: 'r' }, d.draft ? h('span', { class: 'pill gray' }, 'Hidden') : null, d.featured ? h('span', { class: 'pill' }, 'Featured') : null, '›')));
  }

  /* ---------- content: editors ---------- */
  async function fileEditor(view, col, file) {
    head(view, file.label, file.description, [['Dashboard', '#/'], [col.label, '#/c/' + col.name], [file.label]]);
    const box = h('div', { class: 'form' }, h('p', { class: 'empty' }, 'Loading…')); view.append(box);
    const r = await load(file.file);
    const data = JSON.parse(r.content);
    const ctx = { col, file, path: file.file, sha: r.sha, data, isNew: false };
    current = ctx;
    box.innerHTML = '';
    renderFields(box, file.fields, data, ctx);
    saveBar(view, ctx, async () => {
      const text = JSON.stringify(data, null, 2) + '\n';
      const res = await save(ctx.path, text, ctx.sha); ctx.sha = res.sha;
    });
  }
  async function postEditor(view, col, slug) {
    const single = col.label_singular || 'item', isNew = slug === 'new';
    let path = isNew ? null : col.folder + '/' + slug + '.md', sha = null, data = {};
    if (!isNew) { const r = await load(path); sha = r.sha; data = parseMd(r.content); }
    else for (const f of col.fields) if (f.default !== undefined) data[f.name] = clone(f.default);
    if (isNew && !data.date) data.date = ymd(new Date());
    head(view, isNew ? 'New ' + single.toLowerCase() : (data.title || slug), null, [['Dashboard', '#/'], [col.label, '#/c/' + col.name], [isNew ? 'New' : (data.title || slug)]],
      isNew ? null : [
        col.preview_path ? h('a', { class: 'btn', href: '/' + col.preview_path.replace('{{slug}}', slug.replace(/^\d{4}-\d{2}-\d{2}-/, '')), target: '_blank', rel: 'noopener' }, 'View on website ↗') : null,
        h('button', { class: 'btn btn-danger', type: 'button', onclick: async () => {
          if (!confirm('Delete "' + (data.title || slug) + '"? This removes it from the website.')) return;
          try { await api('delete', { method: 'POST', body: { path, sha } }); dirty = false; watchPublish(); toast('Deleted. It will disappear from the website in about 2 minutes.'); location.hash = '#/c/' + col.name; }
          catch (e) { toast(e.message, true); }
        } }, 'Delete')]);
    const box = h('div', { class: 'form' }); view.append(box);
    const ctx = { col, path, sha, data, isNew };
    current = ctx;
    renderFields(box, col.fields, data, ctx);
    saveBar(view, ctx, async () => {
      if (!ctx.path) {
        const d = String(data.date || ymd(new Date())).slice(0, 10);
        const base = (col.slug || '{{year}}-{{month}}-{{day}}-{{slug}}').replace('{{year}}', d.slice(0, 4)).replace('{{month}}', d.slice(5, 7)).replace('{{day}}', d.slice(8, 10)).replace('{{slug}}', slugify(data.title));
        ctx.path = col.folder + '/' + base + '.md';
      }
      const res = await save(ctx.path, dumpMd(data), ctx.sha); ctx.sha = res.sha;
      if (ctx.isNew) { ctx.isNew = false; history.replaceState(null, '', '#/c/' + col.name + '/' + encodeURIComponent(ctx.path.split('/').pop().replace(/\.md$/, ''))); lastHash = location.hash; }
    });
  }

  function saveBar(view, ctx, doSave) {
    const state = h('span', { class: 'state' }, 'No changes yet');
    const btn = h('button', { class: 'btn btn-primary', type: 'button' }, 'Save and publish');
    const bar = h('div', { class: 'savebar' }, btn, state);
    document.body.append(bar);
    ctx.markDirty = () => { dirty = true; state.textContent = 'Unsaved changes'; state.className = 'state dirty'; };
    btn.addEventListener('click', async () => {
      const problems = validate($('#view'));
      if (problems) { toast('Please fix the highlighted fields first.', true); return; }
      btn.disabled = true; btn.textContent = 'Saving…';
      try { await doSave(); dirty = false; state.textContent = 'Saved ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }) + '. Live in about 2 minutes.'; state.className = 'state'; toast('Saved. The website updates in about 2 minutes.'); }
      catch (e) { toast(e.message, true, 7000); }
      finally { btn.disabled = false; btn.textContent = 'Save and publish'; }
    });
  }

  function validate(root) {
    let bad = 0;
    for (const f of root.querySelectorAll('.f[data-check]')) {
      const run = f._check; const msg = run ? run() : '';
      f.classList.toggle('bad', !!msg);
      let m = f.querySelector(':scope > .msg'); if (m) m.remove();
      if (msg) { bad++; f.append(h('div', { class: 'msg' }, msg)); }
    }
    const first = root.querySelector('.f.bad'); if (first) { const it = first.closest('.item'); first.scrollIntoView({ block: 'center' }); }
    return bad;
  }

  /* ---------- field renderer ---------- */
  let uid = 0;
  const fieldLabel = f => f.label || f.name;
  function renderFields(box, fields, obj, ctx) {
    for (const f of fields || []) {
      if (f.widget === 'hidden') { if (obj[f.name] === undefined && f.default !== undefined) obj[f.name] = clone(f.default); continue; }
      box.append(renderField(f, obj, ctx));
    }
  }
  function wrap(f, control, id) {
    const required = f.required !== false && !['boolean', 'list', 'object'].includes(f.widget || 'string');
    const el = h('div', { class: 'f' },
      f.widget === 'boolean' ? null : h(id ? 'label' : 'div', id ? { for: id } : { class: 'lbl' }, fieldLabel(f), required ? h('span', { class: 'req' }, ' *') : null),
      control,
      f.hint ? h('small', { class: 'hint' }, f.hint) : null);
    return { el, required };
  }
  function renderField(f, obj, ctx) {
    const w = f.widget || 'string', id = 'f' + (++uid);
    const set = v => { obj[f.name] = v; ctx.markDirty && ctx.markDirty(); };
    const val = obj[f.name] !== undefined ? obj[f.name] : (f.default !== undefined ? clone(f.default) : undefined);
    // defaults are written for new items only (see Add); existing content is left exactly as it is until edited

    if (w === 'string' || w === 'text') {
      const input = w === 'text' ? h('textarea', { id, rows: 4 }) : h('input', { id, type: 'text' });
      input.value = val == null ? '' : String(val);
      input.addEventListener('input', () => set(input.value));
      const { el, required } = wrap(f, input, id);
      check(el, () => {
        const v = input.value.trim();
        if (required && !v) return 'This field is required.';
        if (f.pattern && v && !new RegExp(f.pattern[0]).test(v)) return f.pattern[1];
        return '';
      });
      return el;
    }
    if (w === 'markdown') {
      const ta = h('textarea', { id, class: 'md' }); ta.value = val || '';
      ta.addEventListener('input', () => set(ta.value));
      const ins = (before, after = '', ph = 'text') => () => {
        const s = ta.selectionStart, e = ta.selectionEnd, sel = ta.value.slice(s, e) || ph;
        ta.setRangeText(before + sel + after, s, e, 'select'); ta.focus(); set(ta.value);
      };
      const bar = h('div', { class: 'mdbar' },
        h('button', { type: 'button', class: 'btn btn-sm', onclick: ins('**', '**', 'bold text') }, h('b', {}, 'B')),
        h('button', { type: 'button', class: 'btn btn-sm', onclick: ins('*', '*', 'italic text') }, h('i', {}, 'I')),
        h('button', { type: 'button', class: 'btn btn-sm', onclick: ins('\n## ', '\n', 'Heading') }, 'Heading'),
        h('button', { type: 'button', class: 'btn btn-sm', onclick: ins('\n- ', '', 'List item') }, '• List'),
        h('button', { type: 'button', class: 'btn btn-sm', onclick: ins('[', '](https://)', 'link text') }, 'Link'),
        h('button', { type: 'button', class: 'btn btn-sm', onclick: ins('\n> ', '', 'Quote') }, 'Quote'),
        h('button', { type: 'button', class: 'btn btn-sm', onclick: () => pickUpload(url => ins('![', '](' + url + ')', 'image description')()) }, 'Image'));
      const { el, required } = wrap(f, h('div', {}, bar, ta), id);
      el.querySelector('.hint') || el.append(h('small', { class: 'hint' }, 'Formatting: **bold**, *italic*, "## " for a heading, "- " for a list.'));
      check(el, () => required && !ta.value.trim() ? 'This field is required.' : '');
      return el;
    }
    if (w === 'number') {
      const input = h('input', { id, type: 'number', step: f.step || (f.value_type === 'int' ? 1 : 'any'), min: f.min, max: f.max });
      input.value = val == null ? '' : val;
      input.addEventListener('input', () => set(input.value === '' ? undefined : (f.value_type === 'int' ? parseInt(input.value, 10) : parseFloat(input.value))));
      const { el, required } = wrap(f, input, id);
      check(el, () => required && input.value === '' ? 'This field is required.' : '');
      return el;
    }
    if (w === 'boolean') {
      const input = h('input', { id, type: 'checkbox' }); input.checked = !!val;
      input.addEventListener('change', () => set(input.checked));
      return wrap(f, h('label', { class: 'switch', for: id }, input, fieldLabel(f)), null).el;
    }
    if (w === 'datetime') {
      const input = h('input', { id, type: 'date' });
      input.value = val ? String(val).slice(0, 10) : '';
      input.addEventListener('input', () => set(input.value));
      const { el, required } = wrap(f, input, id);
      check(el, () => required && !input.value ? 'Pick a date.' : '');
      return el;
    }
    if (w === 'select') {
      const opts = (f.options || []).map(o => typeof o === 'object' ? o : { label: String(o), value: o });
      const sel = h('select', { id }, f.required === false ? h('option', { value: '' }, '(none)') : null, ...opts.map(o => h('option', { value: String(o.value) }, o.label)));
      sel.value = val == null ? '' : String(val);
      if (val == null && f.required !== false && opts[0]) { sel.value = String(opts[0].value); obj[f.name] = opts[0].value; }
      sel.addEventListener('change', () => { const o = opts.find(x => String(x.value) === sel.value); set(o ? o.value : undefined); });
      return wrap(f, sel, id).el;
    }
    if (w === 'image' || w === 'file') {
      const input = h('input', { id, type: 'text', class: 'path', placeholder: w === 'image' ? '/assets/uploads/picture.webp' : '/assets/uploads/file.pdf' });
      input.value = val || '';
      const img = w === 'image' ? h('img', { alt: '' }) : null;
      const show = () => { if (img) { img.hidden = !input.value; if (input.value) img.src = input.value; } };
      input.addEventListener('input', () => { set(input.value); show(); });
      const up = h('button', { type: 'button', class: 'btn' }, 'Upload…');
      up.addEventListener('click', () => pickUpload((url, local) => { input.value = url; set(url); if (img) { img.hidden = false; img.src = local || url; } }, w === 'image' ? 'image/*' : ''));
      const clear = h('button', { type: 'button', class: 'btn btn-sm', onclick: () => { input.value = ''; set(''); show(); } }, 'Remove');
      show();
      const { el, required } = wrap(f, h('div', { class: 'media' }, img, input, up, clear), id);
      check(el, () => required && !input.value.trim() ? 'Add a ' + (w === 'image' ? 'picture' : 'file') + '.' : '');
      return el;
    }
    if (w === 'relation') return relationField(f, obj, ctx, id, set, val);
    if (w === 'object') {
      if (!obj[f.name] || typeof obj[f.name] !== 'object') obj[f.name] = {};
      const fs = h('fieldset', { class: 'group' }, h('legend', {}, fieldLabel(f)));
      if (f.hint) fs.append(h('small', { class: 'hint', style: 'margin:0 0 .8rem' }, f.hint));
      renderFields(fs, f.fields, obj[f.name], ctx);
      return h('div', { class: 'f' }, fs);
    }
    if (w === 'list') return listField(f, obj, ctx, set);
    // anything else: plain text
    return renderField({ ...f, widget: 'string' }, obj, ctx);
  }
  function check(el, fn) { el.dataset.check = '1'; el._check = fn; }

  function pickUpload(done, accept = '') {
    const inp = h('input', { type: 'file', accept });
    inp.addEventListener('change', async () => {
      const file = inp.files[0]; if (!file) return;
      if (file.size > 20 * 1024 * 1024) { toast('Files must be under 20 MB.', true); return; }
      const fd = new FormData(); fd.append('file', file);
      toast('Uploading ' + file.name + '…', false, 60000);
      try { const r = await api('upload', { method: 'POST', form: fd }); toast('Uploaded. Remember to save.'); done(r.url, URL.createObjectURL(file)); }
      catch (e) { toast(e.message, true); }
    });
    inp.click();
  }

  function itemTitle(f, item, i) {
    if (item == null || typeof item !== 'object') return String(item ?? '') || (f.label_singular || 'Item') + ' ' + (i + 1);
    if (f.summary) {
      const s = f.summary.replace(/\{\{\s*fields\.([\w]+)[^}]*\}\}/g, (_, k) => item[k] ?? '').replace(/\{\{[^}]*\}\}/g, '').trim();
      if (s.replace(/[\s,·-]/g, '')) return s;
    }
    const first = Object.values(item).find(v => typeof v === 'string' && v.trim());
    return first ? first.slice(0, 90) : (f.label_singular || 'Item') + ' ' + (i + 1);
  }

  function listField(f, obj, ctx, set) {
    // an empty list is only written to the file once something is added to it
    const arr = Array.isArray(obj[f.name]) ? obj[f.name] : [];
    const attach = () => { if (obj[f.name] !== arr) obj[f.name] = arr; };
    const single = f.label_singular || (f.field ? fieldLabel(f.field) : 'item');
    const items = h('div', { class: 'items' });
    const fs = h('fieldset', { class: 'group' }, h('legend', {}, fieldLabel(f)), f.hint ? h('small', { class: 'hint', style: 'margin:0 0 .8rem' }, f.hint) : null, items);
    const isPrim = !f.fields;   // list of plain values (one field, or plain text)
    const draw = (openIdx = -1) => {
      items.innerHTML = '';
      if (!arr.length) items.append(h('p', { class: 'hint', style: 'margin:0' }, 'None yet.'));
      arr.forEach((item, i) => {
        const tools = [
          h('button', { type: 'button', class: 'icon-btn', title: 'Move up', 'aria-label': 'Move up', disabled: i === 0, onclick: () => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; ctx.markDirty(); draw(); } }, '↑'),
          h('button', { type: 'button', class: 'icon-btn', title: 'Move down', 'aria-label': 'Move down', disabled: i === arr.length - 1, onclick: () => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; ctx.markDirty(); draw(); } }, '↓'),
          h('button', { type: 'button', class: 'icon-btn del', title: 'Remove', 'aria-label': 'Remove', onclick: () => { if (!confirm('Remove "' + itemTitle(f, item, i) + '"?')) return; arr.splice(i, 1); ctx.markDirty(); draw(); } }, '✕')];
        if (isPrim) {
          const sub = f.field || { name: 'v', label: single, widget: 'string' };
          const holder = { [sub.name]: item };
          const proxyCtx = { markDirty: () => { arr[i] = holder[sub.name]; ctx.markDirty(); } };
          const el = renderField({ ...sub, label: '', hint: '', required: false }, holder, proxyCtx);
          el.style.margin = '0'; el.style.flex = '1';
          const lab = el.querySelector(':scope > label, :scope > .lbl'); if (lab) lab.remove();
          items.append(h('div', { class: 'prim-row' }, el, ...tools));
          return;
        }
        const body = h('div', { class: 'ib', hidden: i !== openIdx });
        const tbtn = h('button', { type: 'button', class: 'it', 'aria-expanded': String(i === openIdx) }, itemTitle(f, item, i));
        tbtn.addEventListener('click', () => { body.hidden = !body.hidden; tbtn.setAttribute('aria-expanded', String(!body.hidden)); if (!body.hidden && !body.childElementCount) build(); });
        const build = () => renderFields(body, f.fields, item, { ...ctx, markDirty: () => { ctx.markDirty(); tbtn.textContent = itemTitle(f, item, i); } });
        if (i === openIdx) build();
        items.append(h('div', { class: 'item' }, h('div', { class: 'ih' }, tbtn, ...tools), body));
      });
    };
    const add = h('button', { type: 'button', class: 'btn add' }, '+ Add ' + single.toLowerCase());
    add.addEventListener('click', () => {
      let item;
      if (isPrim) item = f.field && f.field.default !== undefined ? clone(f.field.default) : (f.field && f.field.widget === 'number' ? 0 : '');
      else { item = {}; for (const sf of f.fields) if (sf.default !== undefined) item[sf.name] = clone(sf.default); }
      arr.push(item); attach(); ctx.markDirty(); draw(isPrim ? -1 : arr.length - 1);
    });
    fs.append(add);
    // items hidden from the website until edited are kept, never dropped
    draw();
    return h('div', { class: 'f' }, fs);
  }

  function relationField(f, obj, ctx, id, set, val) {
    // value_field like "{{topics.*.id}}": options come from another section's list
    const holder = h('div', { class: 'f' }, h('div', { class: 'lbl' }, fieldLabel(f)), h('p', { class: 'hint' }, 'Loading options…'));
    (async () => {
      const col = schema.collections.find(c => c.name === f.collection);
      const file = col && col.files && col.files.find(x => x.name === f.file);
      const vm = /\{\{\s*([\w]+)\.\*\.([\w]+)\s*\}\}/.exec(f.value_field || ''), dm = /\{\{\s*([\w]+)\.\*\.([\w]+)\s*\}\}/.exec((f.display_fields || [])[0] || '');
      let opts = [];
      try {
        let data = (current && current.path === file.file) ? current.data : null;
        if (!data) { const r = cache.get(file.file) || await load(file.file); data = JSON.parse(r.content); }
        opts = (data[vm[1]] || []).filter(x => x && x[vm[2]]).map(x => ({ value: x[vm[2]], label: (dm && x[dm[2]]) || x[vm[2]] }));
      } catch {}
      holder.innerHTML = '';
      if (f.multiple) {
        const arr = Array.isArray(obj[f.name]) ? obj[f.name] : (val ? [].concat(val) : []);
        const chips = h('div', { class: 'chips' });
        const sel = h('select', { id });
        const draw = () => {
          chips.innerHTML = '';
          arr.forEach((v, i) => chips.append(h('span', { class: 'chip' }, (opts.find(o => o.value === v) || { label: v }).label,
            h('button', { type: 'button', 'aria-label': 'Remove', onclick: () => { arr.splice(i, 1); ctx.markDirty(); draw(); } }, '✕'))));
          sel.innerHTML = ''; sel.append(h('option', { value: '' }, '+ Add…'), ...opts.filter(o => !arr.includes(o.value)).map(o => h('option', { value: o.value }, o.label)));
        };
        sel.addEventListener('change', () => { if (sel.value) { arr.push(sel.value); obj[f.name] = arr; ctx.markDirty(); draw(); } });
        draw();
        holder.append(h('label', { for: id }, fieldLabel(f)), chips, sel, f.hint ? h('small', { class: 'hint' }, f.hint) : null);
      } else {
        const sel = h('select', { id }, h('option', { value: '' }, '(none)'), ...opts.map(o => h('option', { value: o.value }, o.label)));
        sel.value = val || '';
        sel.addEventListener('change', () => set(sel.value || undefined));
        holder.append(h('label', { for: id }, fieldLabel(f)), sel, f.hint ? h('small', { class: 'hint' }, f.hint) : null);
      }
    })();
    return holder;
  }

  /* ---------- data tables ---------- */
  async function table(view, key) {
    const t = TABLES[key];
    head(view, t.title, t.desc, [['Dashboard', '#/'], [t.title]]);
    const q = h('input', { type: 'search', placeholder: 'Search…', 'aria-label': 'Search' });
    const fsel = t.filter ? h('select', { 'aria-label': 'Filter' }, h('option', { value: '' }, 'All'), ...t.filter[1].map(v => h('option', { value: v }, v.replace(/_/g, ' ')))) : null;
    const csv = h('button', { type: 'button', class: 'btn' }, 'Download CSV');
    const refresh = h('button', { type: 'button', class: 'btn' }, 'Refresh');
    const info = h('span', { class: 'note', style: 'margin:0' });
    const wrapT = h('div', { class: 'tablewrap' }, h('p', { class: 'empty' }, 'Loading…'));
    view.append(h('div', { class: 'tools' }, q, fsel, refresh, csv, info), wrapT);
    let rows = [];
    const cell = (k, v) => {
      if (v == null || v === '') return '';
      if (typeof v === 'boolean') return v ? 'Yes' : 'No';
      if (/_at$/.test(k)) return fmtDate(v);
      return String(v).replace(/_/g, k === 'action' || k === 'status' ? ' ' : '_');
    };
    const shown = () => {
      const s = q.value.trim().toLowerCase(), fv = fsel ? fsel.value : '';
      return rows.filter(r => (!fv || String(r[t.filter[0]]) === fv) && (!s || Object.values(r).some(v => String(v ?? '').toLowerCase().includes(s))));
    };
    const draw = () => {
      const list = shown();
      info.textContent = list.length + ' of ' + rows.length + (rows.length >= 2000 ? ' (latest 2000)' : '');
      wrapT.innerHTML = '';
      if (!list.length) { wrapT.append(h('p', { class: 'empty' }, rows.length ? 'No matches.' : 'Nothing here yet.')); return; }
      const tb = h('tbody');
      for (const r of list.slice(0, 500)) {
        const tr = h('tr', {}, ...t.cols.map(([k]) => {
          const v = cell(k, r[k]);
          if (k === 'status' || k === 'action') return h('td', {}, h('span', { class: 'pill ' + (/^(subscribed|sent|accept all)$/.test(v) ? 'green' : /^(unsubscribed|reject all)$/.test(v) ? 'red' : 'gray') }, v));
          return h('td', {}, v);
        }));
        if (t.markSent) tr.append(h('td', {}, r.status === 'new' ? h('button', { type: 'button', class: 'btn btn-sm', onclick: async ev => {
          ev.target.disabled = true;
          try { await sb('pdf_requests?id=eq.' + r.id, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ status: 'sent', sent_at: new Date().toISOString() }) }); r.status = 'sent'; draw(); toast('Marked as sent.'); }
          catch (e) { toast(e.message, true); ev.target.disabled = false; }
        } }, 'Mark as sent') : ''));
        tb.append(tr);
      }
      wrapT.append(h('table', {}, h('thead', {}, h('tr', {}, ...t.cols.map(([, l]) => h('th', { scope: 'col' }, l)), t.markSent ? h('th', {}, '') : null)), tb));
      if (list.length > 500) wrapT.append(h('p', { class: 'note', style: 'padding:0 .8rem .8rem' }, 'Showing the first 500. Use Search or Download CSV for the rest.'));
    };
    const fetchRows = async () => {
      wrapT.innerHTML = ''; wrapT.append(h('p', { class: 'empty' }, 'Loading…'));
      try { rows = await sb(key + '?select=*&order=' + t.order + '&limit=2000'); draw(); }
      catch (e) { wrapT.innerHTML = ''; wrapT.append(h('p', { class: 'empty' }, e.message)); }
    };
    q.addEventListener('input', draw); fsel && fsel.addEventListener('change', draw); refresh.addEventListener('click', fetchRows);
    csv.addEventListener('click', () => {
      const list = shown(), esc = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
      const text = [t.cols.map(c => esc(c[1])).join(','), ...list.map(r => t.cols.map(([k]) => esc(typeof r[k] === 'boolean' ? (r[k] ? 'Yes' : 'No') : r[k])).join(','))].join('\r\n');
      const a = h('a', { href: URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' })), download: 'avardian-' + key.replace(/_/g, '-') + '-' + ymd(new Date()) + '.csv' });
      document.body.append(a); a.click(); a.remove();
    });
    await fetchRows();
    if (key === 'unsubscribes') { try { await sb('unsubscribes?seen=eq.false', { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ seen: true }) }); counts(); } catch {} }
  }

  async function counts() {
    try {
      const token = await dataToken();
      const c = async (path) => { const r = await fetch(me.supabaseUrl + '/rest/v1/' + path, { method: 'HEAD', headers: { apikey: me.anonKey, Authorization: 'Bearer ' + token, Prefer: 'count=exact' } }); return +((r.headers.get('content-range') || '*/0').split('/')[1]) || 0; };
      const pdf = await c('pdf_requests?status=eq.new&select=id'), un = await c('unsubscribes?seen=eq.false&select=id');
      const set = (k, n) => { const el = document.querySelector('[data-count="' + k + '"]'); if (el) { el.hidden = !n; el.textContent = n; } };
      set('pdf_requests', pdf); set('unsubscribes', un);
    } catch {}
  }

  /* ---------- start ---------- */
  async function start(session) {
    me = session;
    if (!schema) {
      const res = await fetch('config.yml', { cache: 'no-cache' });
      schema = jsyaml.load(await res.text());
    }
    $('#who').textContent = me.email;
    buildNav();
    $('#boot').hidden = true; $('#login').hidden = true; $('#app').hidden = false;
    route(); counts();
  }
  (async () => {
    try {
      const r = await api('me');
      if (r.signedIn) await start(r); else showLogin();
    } catch (e) { showLogin(e.message); }
  })();
})();
