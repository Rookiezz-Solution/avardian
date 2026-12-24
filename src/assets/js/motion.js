/* Avardian motion layer: decorative effects only, layered on top of main.js.
   Nothing here carries content. All of it is skipped for visitors who ask their device for reduced motion. */
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const all = (s, r = document) => [...r.querySelectorAll(s)];
  const finePointer = matchMedia('(pointer: fine)').matches;
  const esc = t => t.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const onceVisible = (els, fn, threshold = .4) => {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { fn(e.target); io.unobserve(e.target); } }), { threshold });
    els.forEach(el => io.observe(el));
  };

  /* ---------- Decrypt: eyebrow labels resolve out of random characters ---------- */
  const GLYPHS = '01<>/{}[]#$%&*+=?ABCDEFX';
  const labels = all('.eyebrow').filter(el => !el.children.length && el.textContent.trim());
  labels.forEach(el => {
    const text = el.textContent.trim();
    el.dataset.text = text;
    // Screen readers get the real words; the scrambling copy is hidden from them.
    el.innerHTML = `<span class="sr-only">${esc(text)}</span><span class="dx" aria-hidden="true">${esc(text)}</span>`;
  });
  onceVisible(labels, el => {
    const text = el.dataset.text, out = el.querySelector('.dx');
    let frame = 0;
    const step = () => {
      frame++;
      out.textContent = [...text].map((ch, i) => ch === ' ' || frame > i * 1.2 + 6 ? ch : GLYPHS[Math.random() * GLYPHS.length | 0]).join('');
      if (frame < text.length * 1.2 + 7) setTimeout(step, 32); else out.textContent = text;
    };
    step();
  }, .6);

  /* ---------- Magnetic buttons and click ripples ---------- */
  if (finePointer) all('.btn-primary, .btn-glass, .nav-cta, .chat-launch').filter(b => !b.closest('.quiz, form, dialog, .assess-card')).forEach(b => {
    b.addEventListener('pointermove', e => {
      const r = b.getBoundingClientRect();
      b.style.translate = `${((e.clientX - r.left) / r.width - .5) * 10}px ${((e.clientY - r.top) / r.height - .5) * 8}px`;
    });
    b.addEventListener('pointerleave', () => { b.style.translate = ''; });
  });
  document.addEventListener('pointerdown', e => {
    const b = e.target.closest('.btn');
    if (!b) return;
    const r = b.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2.2, dot = document.createElement('span');
    dot.className = 'ripple';
    dot.style.cssText = `width:${s}px;height:${s}px;left:${e.clientX - r.left - s / 2}px;top:${e.clientY - r.top - s / 2}px`;
    b.appendChild(dot);
    dot.addEventListener('animationend', () => dot.remove());
  });

  /* ---------- Spotlight: a soft glow follows the pointer across cards ---------- */
  if (finePointer) all('.mini-card, .need, .outcome, .hsteps li, .faq details, .fw-card, .c-card, .panel').forEach(c =>
    c.addEventListener('pointermove', e => {
      const r = c.getBoundingClientRect();
      c.style.setProperty('--mx', `${e.clientX - r.left}px`);
      c.style.setProperty('--my', `${e.clientY - r.top}px`);
    }));

  /* ---------- Dark sections: a cyan light follows the pointer ---------- */
  if (finePointer) all('.dark').forEach(sec => {
    const glow = document.createElement('div');
    glow.className = 'cursor-glow'; glow.setAttribute('aria-hidden', 'true');
    sec.prepend(glow);
    sec.addEventListener('pointermove', e => {
      const r = sec.getBoundingClientRect();
      glow.style.setProperty('--gx', `${e.clientX - r.left}px`);
      glow.style.setProperty('--gy', `${e.clientY - r.top}px`);
      glow.classList.add('on');
    });
    sec.addEventListener('pointerleave', () => glow.classList.remove('on'));
  });

  /* ---------- Tabs: a pill slides to the selected tab ---------- */
  all('.tabs [role=tablist]').forEach(list => {
    const pill = document.createElement('span');
    pill.className = 'tab-pill'; pill.setAttribute('aria-hidden', 'true');
    list.prepend(pill); list.classList.add('has-pill');
    const place = () => {
      const t = list.querySelector('[aria-selected=true]');
      if (!t) return;
      pill.style.cssText = `width:${t.offsetWidth}px;height:${t.offsetHeight}px;transform:translate(${t.offsetLeft}px,${t.offsetTop}px)`;
    };
    new MutationObserver(place).observe(list, { attributes: true, subtree: true, attributeFilter: ['aria-selected'] });
    addEventListener('resize', place);
    document.fonts && document.fonts.ready.then(place);
    place();
  });

  /* ---------- Banner particles: drifting nodes that link up when close ---------- */
  all('.page-hero').forEach(host => {
    const cv = document.createElement('canvas');
    cv.className = 'particles'; cv.setAttribute('aria-hidden', 'true');
    host.prepend(cv);
    const ctx = cv.getContext('2d');
    let w = 0, h = 0, pts = [], running = false, raf = 0;
    const size = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      w = host.clientWidth; h = host.clientHeight;
      cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const n = Math.round(Math.min(56, w * h / 16000));
      pts = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, vx: (Math.random() - .5) * .35, vy: (Math.random() - .5) * .35, r: Math.random() * 1.6 + .6 }));
    };
    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      for (const p of pts) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > w) p.vx *= -1;
        if (p.y < 0 || p.y > h) p.vy *= -1;
      }
      for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
        const a = pts[i], b = pts[j], d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d < 130) { ctx.strokeStyle = `rgba(127,203,243,${(1 - d / 130) * .28})`; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
      }
      for (const p of pts) { ctx.fillStyle = 'rgba(127,203,243,.75)'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill(); }
      if (running) raf = requestAnimationFrame(draw);
    };
    size();
    new ResizeObserver(size).observe(host);
    new IntersectionObserver(([e]) => {
      running = e.isIntersecting && !document.hidden;
      cancelAnimationFrame(raf);
      if (running) raf = requestAnimationFrame(draw);
    }).observe(host);
  });

  /* ---------- Auto-stagger: any list gets an index, so items added in the CMS join the sequence ---------- */
  all('.stagger, .hsteps, .principles, .mp-list, [data-stagger]').forEach(list =>
    [...list.children].forEach((el, i) => el.style.setProperty('--i', Math.min(i, 12))));

  /* ---------- Word rotate (after 21st.dev / Magic UI "Word Rotate"): any [data-rotate] with .rot-item children ---------- */
  all('[data-rotate]').forEach(box => {
    const items = all('.rot-item', box);
    if (items.length < 2) return;
    const wait = Number(box.dataset.rotate) || 2600;
    let i = items.findIndex(el => el.classList.contains('is-on'));
    if (i < 0) i = 0;
    let timer = null;
    const step = () => {
      const cur = items[i];
      i = (i + 1) % items.length;
      cur.classList.remove('is-on'); cur.classList.add('is-out');
      setTimeout(() => cur.classList.remove('is-out'), 500);
      items[i].classList.add('is-on');
    };
    const start = () => { if (!timer) timer = setInterval(step, wait); };
    const stop = () => { clearInterval(timer); timer = null; };
    new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop())).observe(box);
    box.closest('a,button')?.addEventListener('pointerenter', stop);
    box.closest('a,button')?.addEventListener('pointerleave', start);
    document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
  });

  /* ---------- Meteors (after 21st.dev / Aceternity "Meteors"): any [data-meteors="n"] container ---------- */
  all('[data-meteors]').forEach(host => {
    const n = Math.min(Number(host.dataset.meteors) || 12, 30);
    const layer = document.createElement('div');
    layer.className = 'meteors';
    layer.setAttribute('aria-hidden', 'true');
    for (let k = 0; k < n; k++) {
      const m = document.createElement('span');
      m.style.left = `${Math.random() * 110 - 5}%`;
      m.style.animationDelay = `${(Math.random() * 8).toFixed(2)}s`;
      m.style.animationDuration = `${(4 + Math.random() * 6).toFixed(2)}s`;
      layer.appendChild(m);
    }
    host.prepend(layer);
  });
})();

/* ---------- Service tunnel: cards fly out of the distance while you scroll (home page) ---------- */
(() => {
  const sec = document.querySelector('[data-tunnel]');
  if (!sec || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const cards = [...sec.querySelectorAll('.tunnel-card')];
  const n = cards.length; if (!n) return;
  sec.classList.add('is-3d');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  // u runs from 0 (first card up front) to n - 0.25 (last card resting up front); later cards queue behind in the distance
  const span = n - 0.25, toU = p => p * span, toP = u => u / span;
  const progress = () => {
    const total = sec.offsetHeight - innerHeight;
    return total > 0 ? clamp(-sec.getBoundingClientRect().top / total, 0, 1) : 0;
  };
  let raf = 0;
  const draw = () => {
    raf = 0;
    const u = toU(progress()), w = innerWidth, phone = w < 641;
    const k = phone ? .28 : Math.min(1, w / 1240);
    cards.forEach((c, i) => {
      const t = u - i, side = c.dataset.side === 'l' ? -1 : 1;
      const fade = phone ? 0.8 : 0.95, out = phone ? 0.3 : 0.55;
      const op = t < -5 || t > fade + out ? 0 : t < -4 ? t + 5 : t > fade ? 1 - (t - fade) / out : 1;
      const s = c.style;
      s.setProperty('--z', ((t - 0.75) * 900).toFixed(0) + 'px');
      s.setProperty('--x', (side * (40 + (t + 5) * 72) * k).toFixed(0) + 'px');
      s.setProperty('--y', ((((i % 3) - 1) * 22) - (phone ? 0 : t * 14)).toFixed(0) + 'px');
      s.setProperty('--ry', (-side * 12).toFixed(1) + 'deg');
      s.opacity = clamp(op, 0, 1).toFixed(3);
      s.zIndex = Math.round((t + 6) * 100);
      c.classList.toggle('is-gone', op < .15);
    });
  };
  const ask = () => { if (!raf) raf = requestAnimationFrame(draw); };
  addEventListener('scroll', ask, { passive: true });
  addEventListener('resize', ask);
  draw();
  // keyboard users: bring a focused card to the front
  sec.addEventListener('focusin', e => {
    const c = e.target.closest('.tunnel-card'); if (!c) return;
    const total = sec.offsetHeight - innerHeight;
    const top = sec.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top + clamp(toP(cards.indexOf(c)), 0, 1) * total, behavior: 'instant' });
  });
})();
