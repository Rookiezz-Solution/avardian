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
  if (finePointer) all('.btn-primary, .btn-glass, .nav-cta, .chat-launch').forEach(b => {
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
  all('.page-hero, .cta-box').forEach(host => {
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
})();
