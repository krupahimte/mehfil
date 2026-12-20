// Home: fly over the hall. Every chair is a seat in the solver's real plan for the demo wedding;
// the last stop re-seats the late Mehta family with the real minimal-movement re-solve.
(() => {
  const section = document.querySelector('[data-flight]');
  const floor = section?.querySelector('[data-floor]');
  const M = window.MehfilSolver;
  const S = window.MehfilSeats;
  if (!section || !floor || !M || !S) return;

  const TABLES = M.fixtures.official.tables;
  const guests1 = M.fixtures.official.guests;
  const guests2 = [...guests1, ...M.fixtures.late.guests];
  const plan1 = M.solve({ tables: TABLES, guests: guests1 });
  const plan2 = M.solve({ tables: TABLES, guests: guests2, previous: plan1.assignment });
  if (plan1.status !== 'OK' || plan2.status !== 'OK') return;

  const moved = new Set((plan2.diff ?? []).map((d) => d.guestId));
  const changed = new Set((plan2.diff ?? []).flatMap((d) => [d.from, d.to]).filter(Boolean));
  for (const g of M.fixtures.late.guests) changed.add(plan2.assignment[g.guestId]);

  const box = floor.querySelector('[data-hall-tables]');
  const cells = new Map();
  for (const t of TABLES) {
    const el = document.createElement('div');
    el.className = `tbl tbl--${t.zone === 'WARM' ? 'warm' : t.zone === 'DRAUGHT' ? 'draught' : 'std'}${t.accessible ? ' tbl--acc' : ''}${changed.has(t.tableId) ? ' tbl--changed' : ''}`;
    el.style.left = `${80 + t.x * 160}px`;
    el.style.top = `${150 + t.y * 148}px`;
    const cloth = document.createElement('span');
    cloth.className = 'tbl__cloth';
    cloth.textContent = t.label.replace('Table ', '');
    el.append(cloth);
    box.append(el);
    cells.set(t.tableId, el);
  }

  let shown = null;
  const draw = (which) => {
    if (shown === which) return;
    shown = which;
    const plan = which === 2 ? plan2 : plan1;
    const seats = S.seatsFor(plan.assignment, which === 2 ? guests2 : guests1, TABLES);
    for (const t of TABLES) {
      const el = cells.get(t.tableId);
      el.querySelectorAll('.seat').forEach((s) => s.remove());
      const list = seats.get(t.tableId);
      el.classList.toggle('tbl--apart', list.some((s) => s.guest.incompatibleWith?.length));
      for (const c of S.chairs(list, t.seatUnits)) el.append(S.seatEl(c, which === 2 ? moved : null));
    }
  };
  draw(1);
  section.classList.add('flight--3d');

  // Camera stops: [tiltX, turn, zoom, focus x, focus y] over a 1120 x 1060 floor.
  const KEYS = [
    [50, -12, 0.62, 560, 560], // the whole hall
    [63, 0, 1.0, 560, 900], // by the door
    [56, 8, 0.8, 560, 560], // step-free, along the sides
    [52, -6, 0.75, 560, 480], // the feuds
    [63, 0, 1.0, 560, 230], // by the heaters
    [54, 0, 0.8, 560, 520], // the Mehtas: Table 8 and Table 42
  ];
  const STEPS = [null, 'door', 'step-free', 'apart', 'warm', 'late'];
  const items = [...section.querySelectorAll('[data-step]')];
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);
  const fit = () => Math.min(1, Math.max(0.36, window.innerWidth / 1000));

  const camera = (t) => {
    const i = Math.min(KEYS.length - 2, Math.floor(t));
    const k = ease(Math.min(1, Math.max(0, t - i)));
    const [rx, rz, sc, fx, fy] = KEYS[i].map((v, n) => lerp(v, KEYS[i + 1][n], k));
    floor.style.setProperty('--rx', `${rx}deg`);
    floor.style.setProperty('--rz', `${rz}deg`);
    floor.style.setProperty('--sc', String(sc * fit()));
    floor.style.setProperty('--fx', `${fx}px`);
    floor.style.setProperty('--fy', `${fy}px`);
    const step = Math.round(t);
    floor.dataset.show = STEPS[step] ?? '';
    items.forEach((li, n) => li.classList.toggle('is-on', n === step - 1));
    draw(step === 5 ? 2 : 1);
  };

  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let live = false;
  let frame = 0;
  const update = () => {
    frame = 0;
    const run = section.offsetHeight - window.innerHeight;
    const p = Math.min(1, Math.max(0, -section.getBoundingClientRect().top / run));
    camera(p * (KEYS.length - 1) * 1.08);
  };
  const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
  const enable = () => {
    if (live) return;
    live = true;
    section.classList.add('flight--live');
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
  };
  const disable = () => {
    live = false;
    section.classList.remove('flight--live');
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onScroll);
    items.forEach((li) => li.classList.remove('is-on'));
    floor.dataset.show = '';
    camera(0);
  };
  if (reduce.matches) disable(); else enable();
  reduce.addEventListener('change', (e) => (e.matches ? disable() : enable()));
})();
