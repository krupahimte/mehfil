document.documentElement.classList.add('js');
// Mehfil site: smooth scrolling (Lenis) on every page, the gate on Home (the one moving moment),
// and the plan's highlighted tables on How it seats.
// All of it stays off under "reduce motion"; every page is complete without this file.
(() => {
  // App links (/app/...): one site in AWS (Amplify serves the landing at / and the app at /app/, DECISION #52).
  // In local preview the landing (:5180) and the app's Vite server (:5173) are separate, so point the links there.
  if (location.port === '5180') {
    for (const a of document.querySelectorAll('a[data-app-link]')) a.href = `http://localhost:5173${a.getAttribute('href')}`;
  }
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let lenis = null;
  const startLenis = () => {
    if (lenis || !('Lenis' in window)) return;
    const l = new window.Lenis({ lerp: 0.1, smoothWheel: true, anchors: { offset: -96 } });
    lenis = l;
    const raf = (t) => { if (lenis !== l) return; l.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  };
  if (!reduce.matches) startLenis();

  // The gate: a tall section scrolls past; the doors open, then the camera walks through the arch into the hall.
  const gate = document.querySelector('[data-gate]');
  if (gate) {
    const world = gate.querySelector('.gate__world');
    const building = gate.querySelector('[data-gate-building]');
    const mirror = building.cloneNode(true);
    mirror.classList.add('gate__building--mirror');
    mirror.removeAttribute('data-gate-building');
    world.appendChild(mirror);

    const clamp = (v) => Math.min(1, Math.max(0, v));
    const ease = (t) => t * t * (3 - 2 * t);
    let live = false;
    let frame = 0;
    let need = 12;

    // How far the world must grow for the arch opening to cover the screen, and how far to slide it to the centre.
    const measure = () => {
      gate.style.setProperty('--s', '1');
      gate.style.setProperty('--zoom', '0');
      const r = building.getBoundingClientRect();
      const dx = window.innerWidth / 2 - (r.left + r.width / 2);
      const dy = window.innerHeight / 2 - (r.top + r.height * 0.669);
      need = Math.max(window.innerWidth / (r.width * 0.3), window.innerHeight / (r.height * 0.5)) * 1.3;
      gate.style.setProperty('--dx', `${dx.toFixed(1)}px`);
      gate.style.setProperty('--dy', `${dy.toFixed(1)}px`);
    };

    const update = () => {
      frame = 0;
      const run = gate.offsetHeight - window.innerHeight;
      const p = clamp(-gate.getBoundingClientRect().top / run);
      const copy = 1 - clamp(p / 0.16);
      const open = ease(clamp((p - 0.06) / 0.38));
      const zoom = ease(clamp((p - 0.36) / 0.56));
      gate.style.setProperty('--copy', copy.toFixed(3));
      gate.style.setProperty('--open', open.toFixed(3));
      gate.style.setProperty('--zoom', zoom.toFixed(3));
      gate.style.setProperty('--s', (1 + Math.pow(zoom, 2.4) * (need - 1)).toFixed(3));
      gate.style.setProperty('--veil', clamp((p - 0.8) / 0.1).toFixed(3));
      gate.classList.toggle('gate--done', copy === 0);
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    const onResize = () => { measure(); update(); };

    const enable = () => {
      if (live) return;
      live = true;
      gate.classList.add('gate--live');
      measure();
      update();
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onResize);
    };
    const disable = () => {
      if (!live) return;
      live = false;
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      gate.classList.remove('gate--live', 'gate--done');
      for (const k of ['--copy', '--open', '--zoom', '--s', '--veil', '--dx', '--dy']) gate.style.removeProperty(k);
    };
    if (!reduce.matches) enable();

    // "Open the gate": glide through it. Under reduced motion it is a plain link to the hall.
    const enter = gate.querySelector('[data-enter]');
    const hallHead = document.getElementById('pheras-head');
    enter?.addEventListener('click', (e) => {
      if (!live) return;
      e.preventDefault();
      const end = gate.offsetTop + gate.offsetHeight - window.innerHeight + 2;
      const done = () => { hallHead?.setAttribute('tabindex', '-1'); hallHead?.focus({ preventScroll: true }); };
      if (lenis) lenis.scrollTo(end, { duration: 3.2, easing: (t) => 1 - Math.pow(1 - t, 3), onComplete: done });
      else { window.scrollTo({ top: end, behavior: 'smooth' }); setTimeout(done, 1200); }
    });

    reduce.addEventListener('change', (e) => { if (e.matches) disable(); else enable(); });
  }

  // The Pheras: the camera walks toward the mandap as the section scrolls past.
  const scene = document.querySelector('[data-scene]');
  if (scene) {
    let sLive = false;
    let sFrame = 0;
    const sUpdate = () => {
      sFrame = 0;
      const run = scene.offsetHeight - window.innerHeight;
      const p = Math.min(1, Math.max(0, -scene.getBoundingClientRect().top / run));
      scene.style.setProperty('--p', p.toFixed(3));
      scene.style.setProperty('--pc', Math.min(1, (1 - p) * 3).toFixed(3));
    };
    const sScroll = () => { if (!sFrame) sFrame = requestAnimationFrame(sUpdate); };
    const sOn = () => { if (sLive) return; sLive = true; scene.classList.add('pheras--live'); sUpdate(); window.addEventListener('scroll', sScroll, { passive: true }); };
    const sOff = () => { sLive = false; scene.classList.remove('pheras--live'); window.removeEventListener('scroll', sScroll); scene.style.removeProperty('--p'); scene.style.removeProperty('--pc'); };
    if (!reduce.matches) sOn();
    reduce.addEventListener('change', (e) => (e.matches ? sOff() : sOn()));
  }

  // How it seats: the plan stays in view; each rule that scrolls into the middle of the screen lights its tables.
  const plan = document.querySelector('[data-plan]');
  const steps = document.querySelectorAll('.step[data-show]');
  const state = document.querySelector('[data-plan-state]');
  const words = { warm: 'Showing the warm tables', 'step-free': 'Showing the step-free tables', apart: 'Showing the tables of the five feuding pairs', together: 'Showing every table' };
  if (plan && steps.length && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const show = en.target.dataset.show;
        plan.dataset.show = show;
        if (state) state.textContent = words[show] || '';
      });
    }, { rootMargin: '-45% 0px -45% 0px' });
    steps.forEach((s) => io.observe(s));
  }

  reduce.addEventListener('change', (e) => {
    if (e.matches && lenis) { lenis.destroy(); lenis = null; } else if (!e.matches) startLenis();
  });
})();
