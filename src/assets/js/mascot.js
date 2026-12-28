/* News mascot, played like hide-and-seek: Avi peeks out from the right edge, and jumps out
   with the news board when clicked. The board lists the newest CMS posts; a badge counts unseen ones. */
(() => {
  const root = document.getElementById('mascot');
  if (!root) return;
  const board = root.querySelector('.mascot-board');
  const peek = root.querySelector('.mascot-peek');
  const panel = document.getElementById('mascot-panel');
  const badges = [root.querySelector('.mb-badge'), root.querySelector('.pk-badge')];
  const bubble = root.querySelector('.mascot-bubble');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = matchMedia('(max-width: 640px)');
  const store = {
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { if (localStorage.getItem('av-functional') === 'granted') localStorage.setItem(k, v); } catch {} },
  };
  const times = [...panel.querySelectorAll('time[datetime]')].map((t) => Date.parse(t.dateTime));
  const newest = Math.max(...times);
  let idle = null;

  const updateBadge = () => {
    const seen = Number(store.get('av-news-seen')) || 0;
    const fresh = times.filter((t) => t > seen).length;
    badges.forEach((b) => { b.hidden = !fresh; b.textContent = fresh; });
    root.classList.toggle('has-new', fresh > 0);
    for (const el of [board, peek]) el.setAttribute('aria-label', el.getAttribute('aria-label').replace(/ \(\d+ new\)$/, '') + (fresh ? ` (${fresh} new)` : ''));
  };

  /* hide-and-seek */
  const isOut = () => root.classList.contains('is-out');
  const goHide = () => {
    clearTimeout(idle);
    close(false);
    root.classList.remove('is-out', 'greet', 'avi-talk');
    bubble.classList.remove('show');
  };
  const restartIdle = () => {
    clearTimeout(idle);
    // wander back into hiding after a while if nobody is using the board
    idle = setTimeout(() => { if (panel.hidden && !root.matches(':hover') && !root.contains(document.activeElement)) goHide(); else restartIdle(); }, 12000);
  };
  let greetedHere = false;
  const jumpOut = () => {
    if (isOut()) return;
    root.classList.add('is-out');
    root.classList.remove('avi-talk');
    if (root.dataset.board) bubble.textContent = root.dataset.board;
    restartIdle();
    let greeted = greetedHere; greetedHere = true;
    try { greeted = greeted || sessionStorage.getItem('av-mascot-greeted') === '1'; if (localStorage.getItem('av-functional') === 'granted') sessionStorage.setItem('av-mascot-greeted', '1'); } catch {}
    if (!greeted && bubble.textContent.trim()) {
      setTimeout(() => { if (isOut() && panel.hidden) { bubble.classList.add('show'); if (!reduce) root.classList.add('greet'); } }, 650);
      setTimeout(() => { bubble.classList.remove('show'); root.classList.remove('greet'); }, 5500);
    }
  };

  /* news panel */
  const open = () => {
    panel.hidden = false;
    board.setAttribute('aria-expanded', 'true');
    root.classList.add('is-open');
    requestAnimationFrame(() => panel.classList.add('is-in'));
    store.set('av-news-seen', String(newest));
    updateBadge();
    bubble.classList.remove('show');
    panel.querySelector('.mp-close').focus();
  };
  function close(returnFocus = true) {
    if (panel.hidden) return;
    panel.classList.remove('is-in');
    panel.hidden = true;
    board.setAttribute('aria-expanded', 'false');
    root.classList.remove('is-open');
    if (returnFocus) board.focus();
    restartIdle();
  }

  peek.addEventListener('click', () => { jumpOut(); requestAnimationFrame(() => board.focus({ preventScroll: true })); });
  board.addEventListener('click', () => (panel.hidden ? open() : close()));
  panel.querySelector('.mp-close').addEventListener('click', () => close());
  root.querySelector('.mascot-hide').addEventListener('click', () => { goHide(); peek.focus(); });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!panel.hidden) close();
    else if (isOut() && root.contains(document.activeElement)) { goHide(); peek.focus(); }
  });
  document.addEventListener('click', (e) => {
    if (!panel.hidden && !panel.contains(e.target) && !root.contains(e.target)) close(false);
  });
  root.addEventListener('pointerleave', () => isOut() && restartIdle());

  updateBadge();
  root.hidden = false;
  // Peek in from the edge once the page settles; on the home page after a little scrolling, so the hero stays clear
  const hero = document.querySelector('.hero');
  const lines = [root.dataset.hello, root.dataset.tip].filter(Boolean);
  let talked = false;
  const sayHello = () => {
    if (talked || !lines.length) return;
    talked = true;
    try { if (sessionStorage.getItem('av-mascot-hello') === '1') return; if (localStorage.getItem('av-functional') === 'granted') sessionStorage.setItem('av-mascot-hello', '1'); } catch {}
    let k = 0;
    const next = () => {
      if (isOut() || k >= lines.length) { root.classList.remove('avi-talk'); if (!isOut()) bubble.classList.remove('show'); return; }
      bubble.textContent = lines[k++]; root.classList.add('avi-talk'); bubble.classList.add('show');
      setTimeout(next, 3800);
    };
    setTimeout(next, 900);
  };
  const arrive = () => { root.classList.add('is-up'); sayHello(); };
  let lastY = scrollY;
  addEventListener('scroll', () => {
    if (!root.classList.contains('is-up') && (!hero || scrollY > hero.offsetHeight * .35)) arrive();
    if (small.matches && isOut() && panel.hidden && scrollY > lastY + 6) goHide(); // phones: duck back while scrolling down
    lastY = scrollY;
  }, { passive: true });
  if (!hero || scrollY > hero.offsetHeight * .35) setTimeout(arrive, 600);
})();
