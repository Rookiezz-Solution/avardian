(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const one = (s, r = document) => r.querySelector(s);
  const all = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- Navigation ---------- */
  const burger = one('.burger'), menu = one('#menu');
  const setMenu = open => {
    menu.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', open);
    burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    document.body.style.overflow = open ? 'hidden' : '';
  };
  burger?.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
  addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
  // Close the mobile menu when a link jumps to a section on the same page
  menu?.addEventListener('click', e => { if (e.target.closest('a[href^="#"]')) setMenu(false); });
  // On mobile, the first tap on "Services" expands the list instead of navigating
  const dd = one('.dd'), ddTop = one('.dd-top');
  ddTop?.addEventListener('click', e => {
    if (matchMedia('(max-width:1240px)').matches && !dd.classList.contains('open')) { e.preventDefault(); dd.classList.add('open'); }
  });
    one('#yr').textContent = new Date().getFullYear();

  /* ---------- Google Analytics: consent + events ---------- */
  const banner = one('#consent');
  const store = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } };
  const stored = k => { try { return localStorage.getItem(k); } catch { return null; } };
  // A Global Privacy Control signal counts as an opt-out: no banner, nothing optional set
  if (!stored('av-consent') && navigator.globalPrivacyControl) { store('av-consent', 'denied'); store('av-functional', 'denied'); }
  if (banner && !stored('av-consent')) banner.hidden = false;
  const cats = banner && one('.cs-cats', banner), choose = banner && one('[data-consent-choose]', banner);
  const decide = (analytics, functional) => {
    store('av-consent', analytics); store('av-functional', functional);
    if (functional !== 'granted') store('av-news-seen', null);
    window.gtag && gtag('consent', 'update', { analytics_storage: analytics });
    banner.hidden = true;
    if (cats) { cats.hidden = true; choose.textContent = 'Choose'; choose.setAttribute('aria-expanded', 'false'); }
  };
  all('[data-consent]').forEach(b => b.addEventListener('click', () => decide(b.dataset.consent, b.dataset.consent)));
  choose?.addEventListener('click', () => {
    if (cats.hidden) {
      cats.hidden = false; choose.textContent = 'Save choices'; choose.setAttribute('aria-expanded', 'true');
      one('[name=functional]', cats).checked = stored('av-functional') === 'granted';
      one('[name=analytics]', cats).checked = stored('av-consent') === 'granted';
      one('[name=functional]', cats).focus();
    } else {
      decide(one('[name=analytics]', cats).checked ? 'granted' : 'denied', one('[name=functional]', cats).checked ? 'granted' : 'denied');
    }
  });
  const track = (name, params) => window.gtag && gtag('event', name, params);
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-track]');
    if (el) track(el.dataset.track, { label: el.dataset.label, link_url: el.href });
  });
  /* ---------- Blur-fade reveal on scroll ---------- */
  const io = new IntersectionObserver(es => es.forEach(x => {
    if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); }
  }), { threshold: .15, rootMargin: '0px 0px -40px 0px' });
  all('.reveal,[data-timeline]').forEach(el => reduce ? el.classList.add('in') : io.observe(el));

  /* ---------- Spotlight cards: glow follows the pointer ---------- */
  all('.card').forEach(c => c.addEventListener('pointermove', e => {
    const r = c.getBoundingClientRect();
    c.style.setProperty('--x', `${e.clientX - r.left}px`);
    c.style.setProperty('--y', `${e.clientY - r.top}px`);
  }));

  if (reduce) { all('#console .ln').forEach(l => l.classList.add('on')); return; }

  /* ---------- Word-by-word heading reveal ---------- */
  all('.split-words').forEach(h => {
    const text = h.textContent.trim(), words = text.split(/\s+/);
    const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    // Screen readers get the whole phrase once; the animated words are hidden from them.
    h.innerHTML = `<span class="sr-only">${esc(text)}</span>` +
      words.map((w, i) => `<span class="w" aria-hidden="true" style="--i:${i}">${esc(w)}</span>`).join(' ');
  });

  /* ---------- Scroll progress bar + parallax banner photos ---------- */
  const bar = document.createElement('div'); bar.className = 'progress'; bar.setAttribute('aria-hidden', 'true'); document.body.appendChild(bar);
  const plx = all('[data-parallax]');
  let ticking = false;
  const onScroll = () => {
    const h = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${h > 0 ? scrollY / h : 0})`;
    plx.forEach(img => { if (scrollY < innerHeight * 1.5) img.style.transform = `translate3d(0, ${scrollY * 0.25}px, 0)`; });
    ticking = false;
  };
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  /* ---------- 3D tilt on framed images ---------- */
  if (matchMedia('(hover:hover)').matches) {
    all('.tilt').forEach(el => {
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        el.style.transform = `perspective(900px) rotateY(${x * 8}deg) rotateX(${-y * 8}deg)`;
      });
      el.addEventListener('pointerleave', () => { el.style.transform = ''; });
    });
    /* glow that follows the pointer on primary buttons */
    all('.btn-primary').forEach(b => b.addEventListener('pointermove', e => {
      const r = b.getBoundingClientRect();
      b.style.setProperty('--mx', `${e.clientX - r.left}px`); b.style.setProperty('--my', `${e.clientY - r.top}px`);
    }));
  }

  /* ---------- Console lines appear one by one ---------- */
  all('#console .ln').forEach((l, i) => setTimeout(() => l.classList.add('on'), 600 + i * 320));

  /* ---------- Flashing grid cells ---------- */
  all('.grid-cells').forEach(box => {
    for (let i = 0; i < 14; i++) {
      const c = document.createElement('i');
      c.style.left = `${Math.floor(Math.random() * 24) * 64 + 1}px`;
      c.style.top = `${Math.floor(Math.random() * 10) * 64 + 1}px`;
      c.style.animationDelay = `${(Math.random() * 6).toFixed(2)}s`;
      c.style.animationDuration = `${(4 + Math.random() * 4).toFixed(2)}s`;
      box.appendChild(c);
    }
  });

  /* ---------- Hero network: nodes, links and travelling packets ---------- */
  const cv = one('#net'); if (!cv) return;
  const ctx = cv.getContext('2d');
  let W, H, nodes = [], packets = [], mouse = { x: -999, y: -999 }, running = true;
  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = cv.offsetWidth; H = cv.offsetHeight; cv.width = W * dpr; cv.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    nodes = Array.from({ length: Math.min(64, Math.floor(W * H / 17000)) }, () => ({
      x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .28, vy: (Math.random() - .5) * .28, r: Math.random() * 1.5 + .8
    }));
  };
  resize(); addEventListener('resize', resize);
  cv.parentElement.addEventListener('pointermove', e => { const r = cv.getBoundingClientRect(); mouse = { x: e.clientX - r.left, y: e.clientY - r.top }; });
  new IntersectionObserver(([e]) => { const was = running; running = e.isIntersecting; if (running && !was) requestAnimationFrame(frame); }).observe(cv);
  const D = 140;
  function frame() {
    if (!running) return;
    ctx.clearRect(0, 0, W, H);
    for (const p of nodes) {
      p.x += p.vx; p.y += p.vy;
      if (p.x < 0 || p.x > W) p.vx *= -1;
      if (p.y < 0 || p.y > H) p.vy *= -1;
      const md = Math.hypot(p.x - mouse.x, p.y - mouse.y);
      if (md < 120 && md > 0) { p.x += (p.x - mouse.x) / md * .6; p.y += (p.y - mouse.y) / md * .6; }
    }
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < D) {
        ctx.strokeStyle = `rgba(96,165,250,${(1 - d / D) * .3})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        if (Math.random() < .0007 && packets.length < 12) packets.push({ a, b, t: 0 });
      }
    }
    ctx.fillStyle = 'rgba(165,200,255,.8)';
    for (const p of nodes) { ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
    packets = packets.filter(k => (k.t += .014) < 1);
    ctx.shadowColor = '#0EA5E9'; ctx.shadowBlur = 12; ctx.fillStyle = '#38BDF8';
    for (const k of packets) { ctx.beginPath(); ctx.arc(k.a.x + (k.b.x - k.a.x) * k.t, k.a.y + (k.b.y - k.a.y) * k.t, 2.2, 0, 7); ctx.fill(); }
    ctx.shadowBlur = 0;
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
