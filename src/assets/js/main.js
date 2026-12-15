(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const one = (s, r = document) => r.querySelector(s);
  const all = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  one('#yr').textContent = new Date().getFullYear();

  /* ---------- Navigation: solid on scroll, hides when scrolling down ---------- */
  const nav = one('.nav'), burger = one('.burger'), menu = one('#menu');
  let lastY = scrollY;
  const navState = () => {
    const y = scrollY;
    nav.classList.toggle('solid', y > 60 && !menu.classList.contains('open'));
    nav.classList.toggle('hide', y > 400 && y > lastY + 4 && !menu.classList.contains('open'));
    if (y < lastY - 4) nav.classList.remove('hide');
    lastY = y;
  };
  addEventListener('scroll', navState, { passive: true }); navState();
  const setMenu = open => {
    menu.classList.toggle('open', open); nav.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', open); burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    document.body.style.overflow = open ? 'hidden' : ''; navState();
  };
  burger.addEventListener('click', () => setMenu(!menu.classList.contains('open')));
  addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
  const dd = one('.dd');
  one('.dd-top')?.addEventListener('click', e => {
    if (matchMedia('(max-width:1100px)').matches && !dd.classList.contains('open')) { e.preventDefault(); dd.classList.add('open'); }
  });

  /* ---------- Google Analytics: consent + events ---------- */
  const banner = one('#consent');
  if (banner && !localStorage.getItem('av-consent')) banner.hidden = false;
  all('[data-consent]').forEach(b => b.addEventListener('click', () => {
    const v = b.dataset.consent;
    localStorage.setItem('av-consent', v);
    window.gtag && gtag('consent', 'update', { analytics_storage: v });
    banner.hidden = true;
  }));
  const track = (name, params) => window.gtag && gtag('event', name, params);
  document.addEventListener('click', e => {
    const el = e.target.closest('[data-track]');
    if (el) track(el.dataset.track, { label: el.dataset.label, link_url: el.href });
  });
  one('#contact-form')?.addEventListener('submit', e =>
    track('form_submit', { form: 'contact', service: e.target.service?.value, sector: e.target.sector?.value }));
  const pre = new URLSearchParams(location.search).get('service'), sel = one('#service');
  if (pre && sel) [...sel.options].forEach(o => { if (o.text === pre) sel.value = o.value; });

  if (reduce) {
    all('.reveal,[data-lines],[data-photo],.scribble').forEach(el => el.classList.add('in', 'drawn'));
  } else {
    /* ---------- Page transitions: curtain drops before leaving ---------- */
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href]');
      if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || a.target || a.hasAttribute('download')) return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || (url.pathname === location.pathname && url.hash) || url.protocol === 'mailto:' || url.protocol === 'tel:') return;
      e.preventDefault();
      document.body.classList.add('leaving');
      setTimeout(() => { location.href = a.href; }, 420);
    });
    addEventListener('pageshow', e => { if (e.persisted) document.body.classList.remove('leaving'); });

    /* ---------- Headline word-mask reveal ---------- */
    all('[data-lines]').forEach(h => {
      let i = 0;
      const wrapWord = w => `<span class="ln"><span style="--i:${i++}">${w}</span></span>`;
      const out = [...h.childNodes].map(n => {
        if (n.nodeType === 3) return n.textContent.split(/(\s+)/).map(t => /^\s+$/.test(t) || !t ? t : wrapWord(t)).join('');
        return `<span class="ln" style="overflow:visible"><span style="--i:${i++}">${n.outerHTML}</span></span>`;
      }).join('');
      h.innerHTML = out;
    });

    /* ---------- Fill-on-scroll statements ---------- */
    const fills = all('[data-fill]').map(p => {
      p.innerHTML = p.textContent.trim().split(/\s+/).map(w => `<span class="fw">${w}</span>`).join(' ');
      return { p, words: all('.fw', p) };
    });

    /* ---------- Reveal on view ---------- */
    const io = new IntersectionObserver(es => es.forEach(x => {
      if (!x.isIntersecting) return;
      x.target.classList.add('in');
      x.target.querySelectorAll('.scribble').forEach(s => s.classList.add('drawn'));
      io.unobserve(x.target);
    }), { threshold: .2, rootMargin: '0px 0px -60px 0px' });
    all('.reveal,[data-lines],[data-photo]').forEach(el => io.observe(el));

    /* ---------- Scroll-linked effects ---------- */
    const plx = all('[data-parallax]');
    const stack = all('[data-stack] > li');
    let ticking = false;
    const onScroll = () => {
      ticking = false;
      const vh = innerHeight;
      plx.forEach(img => {
        const r = img.parentElement.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        const f = parseFloat(img.dataset.parallax) || 0.2;
        img.style.transform = `translate3d(0, ${(r.top + r.height / 2 - vh / 2) * -f}px, 0)`;
      });
      fills.forEach(({ p, words }) => {
        const r = p.getBoundingClientRect();
        const prog = clamp((vh * 0.85 - r.top) / (r.height + vh * 0.35), 0, 1);
        const n = Math.round(prog * words.length);
        words.forEach((w, i) => w.classList.toggle('on', i < n));
      });
      if (matchMedia('(min-width:601px)').matches) stack.forEach((li, i) => {
        const next = stack[i + 1]; if (!next) return;
        const covered = clamp(1 - (next.getBoundingClientRect().top - li.getBoundingClientRect().top) / li.offsetHeight, 0, 1);
        li.style.transform = `scale(${1 - covered * 0.06})`;
        li.style.filter = `brightness(${1 - covered * 0.25})`;
      });
    };
    addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
    addEventListener('resize', onScroll); onScroll();

    /* ---------- Drag-to-scroll sector cards ---------- */
    all('[data-drag]').forEach(sc => {
      let down = false, startX = 0, startL = 0, moved = false;
      sc.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse') return; down = true; moved = false; startX = e.clientX; startL = sc.scrollLeft; });
      addEventListener('pointermove', e => { if (!down) return; const dx = e.clientX - startX; if (Math.abs(dx) > 4) { moved = true; sc.classList.add('drag'); } sc.scrollLeft = startL - dx; });
      addEventListener('pointerup', () => { if (!down) return; down = false; sc.classList.remove('drag'); });
      sc.addEventListener('click', e => { if (moved) e.preventDefault(); }, true);
    });
  }

  /* scroller buttons work with or without motion */
  all('[data-scroll]').forEach(b => b.addEventListener('click', () => {
    const sc = b.closest('.wrap').querySelector('.scroller'), tile = sc.querySelector('.tile');
    sc.scrollBy({ left: (tile.offsetWidth + 19) * +b.dataset.scroll, behavior: reduce ? 'auto' : 'smooth' });
  }));

  if (reduce || !fine) return;

  /* ---------- Custom cursor + cursor-following service image ---------- */
  const cur = one('.cursor'), follow = one('.follow');
  let mx = innerWidth / 2, my = innerHeight / 2, cx = mx, cy = my, fx = mx, fy = my;
  addEventListener('pointermove', e => { mx = e.clientX; my = e.clientY; cur.classList.add('show'); }, { passive: true });
  document.addEventListener('pointerleave', () => cur.classList.remove('show'));
  document.addEventListener('pointerover', e => {
    const view = e.target.closest('.tile,.other,.post-feature');
    const link = e.target.closest('a,button,select,input,textarea,label');
    cur.classList.toggle('big', !!(view || link));
    cur.classList.toggle('view', !!view);
  });
  const list = one('[data-follow]');
  if (list && follow) {
    const imgs = all('img', follow);
    list.addEventListener('pointerover', e => {
      const row = e.target.closest('.svc-row'); if (!row) return;
      follow.classList.add('show'); cur.classList.remove('big');
      imgs.forEach(im => im.classList.toggle('on', im.dataset.src === row.dataset.img));
    });
    list.addEventListener('pointerleave', () => follow.classList.remove('show'));
  }
  (function loop() {
    cx = lerp(cx, mx, .35); cy = lerp(cy, my, .35);
    fx = lerp(fx, mx, .12); fy = lerp(fy, my, .12);
    cur.style.transform = `translate3d(${cx}px, ${cy}px, 0)`;
    if (follow) follow.style.translate = `${fx}px ${fy}px`;
    requestAnimationFrame(loop);
  })();

  /* ---------- Magnetic buttons ---------- */
  all('[data-magnet]').forEach(el => {
    el.addEventListener('pointermove', e => {
      const r = el.getBoundingClientRect();
      el.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * .25}px, ${(e.clientY - r.top - r.height / 2) * .35}px)`;
    });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
})();
