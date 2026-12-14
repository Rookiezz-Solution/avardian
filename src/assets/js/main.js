(() => {
  // Mobile menu
  const burger = document.querySelector('.burger'), menu = document.getElementById('menu');
  burger?.addEventListener('click', () => {
    const open = menu.classList.toggle('open');
    burger.setAttribute('aria-expanded', open);
  });
  menu?.querySelectorAll('a').forEach(a => a.addEventListener('click', () => { menu.classList.remove('open'); burger.setAttribute('aria-expanded', false); }));
  document.getElementById('yr').textContent = new Date().getFullYear();

  // Google Analytics: consent banner + event tracking
  const banner = document.getElementById('consent');
  if (banner && !localStorage.getItem('av-consent')) banner.hidden = false;
  banner?.querySelectorAll('[data-consent]').forEach(b => b.addEventListener('click', () => {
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
  document.getElementById('contact-form')?.addEventListener('submit', e => {
    track('form_submit', { form: 'contact', service: e.target.service?.value });
  });
  // Preselect academic topic on the contact form
  if (new URLSearchParams(location.search).get('topic') === 'academic') {
    const s = document.getElementById('service'); if (s) s.value = 'Academic partnership';
  }

  // Scroll reveal
  const io = 'IntersectionObserver' in window && new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } }), { threshold: .12 });
  if (io) document.querySelectorAll('.card,.why-item,.process li,.svc,.sector-grid li,.mv-card,.post-card,.sec-head').forEach(el => { el.classList.add('reveal'); io.observe(el); });

  // Hero network animation (nodes + links + travelling packets)
  const c = document.getElementById('net');
  if (!c || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = c.getContext('2d'); let W, H, nodes = [], packets = [];
  const resize = () => {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    W = c.offsetWidth; H = c.offsetHeight; c.width = W * dpr; c.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = Math.min(70, Math.floor(W * H / 16000));
    nodes = Array.from({ length: n }, () => ({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - .5) * .3, vy: (Math.random() - .5) * .3, r: Math.random() * 1.6 + .8 }));
  };
  resize(); addEventListener('resize', resize);
  const D = 150;
  (function frame() {
    ctx.clearRect(0, 0, W, H);
    for (const p of nodes) { p.x += p.vx; p.y += p.vy; if (p.x < 0 || p.x > W) p.vx *= -1; if (p.y < 0 || p.y > H) p.vy *= -1; }
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j], d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < D) {
        ctx.strokeStyle = `rgba(14,165,233,${(1 - d / D) * .35})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        if (Math.random() < .0008 && packets.length < 14) packets.push({ a, b, t: 0 });
      }
    }
    for (const p of nodes) { ctx.fillStyle = 'rgba(147,197,253,.85)'; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
    packets = packets.filter(k => (k.t += .015) < 1);
    for (const k of packets) {
      const x = k.a.x + (k.b.x - k.a.x) * k.t, y = k.a.y + (k.b.y - k.a.y) * k.t;
      ctx.fillStyle = '#0EA5E9'; ctx.shadowColor = '#0EA5E9'; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    }
    requestAnimationFrame(frame);
  })();
})();
