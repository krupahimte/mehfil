// Try Mehfil: the real solver (shared/seating, bundled as vendor/mehfil-solver.js) running in the page.
// Seat → review the draft → approve (re-checked by the separate validator) → change something → minimal re-seat → approve or reject.
// Nothing leaves the browser; the guests are the made-up OFFICIAL-400 and LATE-RSVP fixtures.
(() => {
  const root = document.querySelector('[data-app]');
  const M = window.MehfilSolver;
  if (!root || !M) return;

  const $ = (s) => root.querySelector(s);
  const el = (tag, props = {}, ...kids) => {
    const n = Object.assign(document.createElement(tag), props);
    for (const k of kids) if (k != null) n.append(k);
    return n;
  };

  const TABLES = M.fixtures.official.tables;
  const BASE = M.fixtures.official.guests;
  const LATE = M.fixtures.late.guests;
  const tableById = new Map(TABLES.map((t) => [t.tableId, t]));
  const ZONE = { WARM: 'warm zone, by the heaters', STANDARD: 'standard zone', DRAUGHT: 'by the entrance' };
  const RULES = M.HARD_RULE_NAMES;

  const state = {
    guests: BASE.map((g) => ({ ...g })), // the guest list the next solve will use
    approved: [], // [{ v, assignment, guests, result, note }]
    draft: null, // { assignment, guests, result, note, v }
    view: 'all',
    table: null,
    guest: null,
  };

  const current = () => state.draft ?? state.approved.at(-1) ?? null;
  const byId = (guests) => new Map(guests.map((g) => [g.guestId, g]));
  const units = (g) => (g.wheelchair ? 2 : 1);
  const needsWarmth = (g) => g.needsWarmth === true || g.role === 'GRANDPARENT' || (g.age ?? 0) >= 70;

  // ---- solving -------------------------------------------------------------------------------
  function run(guests, previous, note) {
    const result = M.solve({ tables: TABLES, guests, ...(previous ? { previous } : {}) });
    state.draft = { guests, result, assignment: result.assignment ?? null, note, v: state.approved.length + 1 };
    state.view = 'all';
    render();
    $('[data-review-head]').focus?.();
  }

  function approve() {
    const d = state.draft;
    if (!d || d.result.status !== 'OK') return;
    const check = M.validate({ tables: TABLES, guests: d.guests }, d.assignment);
    if (check.hardViolations.length) {
      say(`The validator refused this plan: ${check.hardViolations[0].message}`);
      return;
    }
    state.approved.push({ ...d, checked: true });
    state.guests = d.guests.map((g) => ({ ...g }));
    state.draft = null;
    render();
    say(`Plan ${d.v} approved. The separate validator re-checked it: 0 rules broken.`);
  }

  function reject() {
    const d = state.draft;
    state.draft = null;
    render();
    say(state.approved.length ? `Draft ${d.v} rejected. Plan ${state.approved.length} stands, unchanged.` : 'Draft rejected. Nothing is seated yet.');
  }

  // ---- rendering -----------------------------------------------------------------------------
  const note = $('[data-note]');
  const say = (text) => { note.textContent = text; };

  function seatMap(plan) {
    const map = new Map(TABLES.map((t) => [t.tableId, []]));
    if (!plan?.assignment) return map;
    const gs = byId(plan.guests);
    for (const [gid, tid] of Object.entries(plan.assignment)) map.get(tid)?.push(gs.get(gid));
    for (const list of map.values()) list.sort((a, b) => a.householdId.localeCompare(b.householdId) || a.guestId.localeCompare(b.guestId));
    return map;
  }

  function render() {
    const plan = current();
    const isDraft = !!state.draft;
    const res = plan?.result;

    // status
    const version = $('[data-version]');
    if (!plan) version.textContent = 'No plan yet';
    else if (isDraft) version.textContent = res.status === 'OK' ? 'Draft, not approved yet' : 'Draft: no plan fits';
    else version.textContent = `Plan ${plan.v}, approved`;

    const stats = $('[data-stats]');
    stats.hidden = !res || res.status !== 'OK';
    if (res?.status === 'OK') {
      const seated = Object.keys(res.assignment).length;
      $('[data-stat="seated"]').textContent = String(seated);
      $('[data-stat="broken"]').textContent = `${res.hardViolations.length} of 7`;
      $('[data-stat="warm"]').textContent = `${res.contention.warmUnits} for ${res.contention.warmthDemand}`;
      $('[data-stat="ms"]').textContent = `${Math.round(res.stats.ms)} ms`;
    }

    // steps
    $('[data-step="seat"]').hidden = !!plan;
    const review = $('[data-step="review"]');
    review.hidden = !isDraft;
    $('[data-step="change"]').hidden = isDraft || !state.approved.length;
    $('[data-history]').hidden = !state.approved.length;
    if (isDraft) renderReview(plan);
    renderHistory();
    const lateIn = state.guests.some((g) => g.guestId === LATE[0].guestId);
    $('[data-act="late"]').disabled = lateIn;
    $('[data-act="late"]').textContent = lateIn ? 'The Mehtas are seated' : 'Seat the Mehtas';

    // views
    $('[data-view-moved]').hidden = !(isDraft && res?.diff?.length);
    if (state.view === 'moved' && !(isDraft && res?.diff?.length)) state.view = 'all';
    root.querySelectorAll('[name="view"]').forEach((r) => { r.checked = r.value === state.view; });

    renderTables(plan);
    renderDetail(plan);
    renderMissed(res);
    $('[data-find]').disabled = !res?.assignment;
    renderNames();
  }

  function renderReview(d) {
    const res = d.result;
    const head = $('[data-review-head]');
    head.tabIndex = -1;
    const text = $('[data-review-text]');
    const moves = $('[data-moves]');
    moves.replaceChildren();
    moves.hidden = true;
    const approveBtn = $('[data-act="approve"]');
    if (res.status !== 'OK') {
      head.textContent = 'No plan fits';
      text.textContent = (res.infeasibility ?? []).map((r) => r.message).join(' ') || 'The rules cannot all be met with these guests.';
      approveBtn.disabled = true;
      return;
    }
    approveBtn.disabled = false;
    head.textContent = `Draft plan ${d.v}`;
    if (!res.movement) {
      const prev = state.approved.at(-1)?.assignment;
      const changed = prev ? Object.keys(res.assignment).filter((gid) => prev[gid] && prev[gid] !== res.assignment[gid]).length : 0;
      text.textContent = prev
        ? `${d.note} ${changed} guests would change table. No rule is broken.`
        : `${d.note} Every guest has a seat and no rule is broken. Look it over, then approve it.`;
      return;
    }
    const { moved, movedByFullSolve } = res.movement;
    const fresh = movedByFullSolve != null && movedByFullSolve > moved ? ` Seating everyone from scratch would have moved ${movedByFullSolve}.` : '';
    text.textContent = `${d.note} ${moved === 0 ? 'Nobody already seated has to move.' : `${moved} already-seated ${moved === 1 ? 'guest moves' : 'guests move'}.`}${fresh}`;
    const gs = byId(d.guests);
    for (const mv of res.diff ?? []) {
      const g = gs.get(mv.guestId);
      moves.append(el('li', {}, el('strong', { textContent: g?.name ?? mv.guestId }), ` ${label(mv.from)} to ${label(mv.to)}: ${mv.reason}`));
    }
    moves.hidden = !moves.children.length;
  }

  const label = (tid) => (tid ? tableById.get(tid)?.label ?? tid : 'no seat');

  function renderHistory() {
    const list = $('[data-history-list]');
    list.replaceChildren(...state.approved.map((p) => el('li', {}, el('strong', { textContent: `Plan ${p.v}` }), ` ${p.note}`)));
  }

  function tableFlags(plan) {
    const flags = new Map();
    const seats = seatMap(plan);
    const moved = new Set((plan?.result?.diff ?? []).flatMap((m) => [m.from, m.to]).filter(Boolean));
    for (const t of TABLES) {
      const people = seats.get(t.tableId);
      flags.set(t.tableId, {
        people,
        used: people.reduce((n, g) => n + units(g), 0),
        apart: people.some((g) => g.incompatibleWith?.length),
        moved: state.draft ? moved.has(t.tableId) : false,
      });
    }
    return flags;
  }

  function renderTables(plan) {
    const wrap = $('[data-tables]');
    const flags = tableFlags(plan);
    const show = state.view;
    wrap.dataset.show = show;
    const S = window.MehfilSeats;
    const movedGuests = new Set(state.draft ? (plan?.result?.diff ?? []).map((m) => m.guestId) : []);
    wrap.replaceChildren(...TABLES.map((t) => {
      const f = flags.get(t.tableId);
      const zone = t.zone === 'WARM' ? 't--warm' : t.zone === 'DRAUGHT' ? 't--draught' : 't--std';
      const cell = el('div', { className: `seatcell sc--${t.zone.toLowerCase()}` });
      if (t.accessible) cell.classList.add('sc--acc');
      if (f.apart) cell.classList.add('sc--apart');
      if (f.moved) cell.classList.add('sc--moved');
      const b = el('button', { type: 'button', className: `t ${zone}` });
      if (t.accessible) b.classList.add('t--acc');
      if (f.moved) b.classList.add('t--moved');
      b.setAttribute('aria-pressed', state.table === t.tableId ? 'true' : 'false');
      b.dataset.table = t.tableId;
      b.textContent = t.label.replace('Table ', '');
      const bits = [t.label, ZONE[t.zone]];
      if (t.accessible) bits.push('step-free');
      if (plan?.assignment) bits.push(`${f.people.length} guests, ${f.used} of ${t.seatUnits} seats used`);
      if (f.moved) bits.push('changed in this draft');
      b.setAttribute('aria-label', bits.join(', '));
      b.disabled = !plan?.assignment;
      // Chairs: one per seat unit, coloured by who sits there. A click on a chair opens that guest;
      // the keyboard path is the table button, whose list names everyone.
      const ring = el('div', { className: 'seatcell__ring' });
      ring.setAttribute('aria-hidden', 'true');
      const seated = f.people.map((g) => ({ guest: g, units: units(g) }));
      for (const c of S.chairs(seated, t.seatUnits)) {
        const chair = S.seatEl(c, movedGuests);
        if (c.guest) chair.title = c.guest.name;
        ring.append(chair);
      }
      cell.append(ring, b);
      return cell;
    }));
  }

  function renderDetail(plan) {
    const box = $('[data-detail]');
    if (!plan?.assignment || !state.table) {
      box.replaceChildren(el('p', { className: 'muted', textContent: plan?.assignment ? 'Pick a table, or find a guest, to see who sits there and why.' : 'Seat the guests, then pick a table to see who sits there and why.' }));
      return;
    }
    const t = tableById.get(state.table);
    const people = seatMap(plan).get(t.tableId);
    const used = people.reduce((n, g) => n + units(g), 0);
    const moved = new Set((plan.result.diff ?? []).filter((m) => m.to === t.tableId || m.from === t.tableId).map((m) => m.guestId));
    const head = el('div', { className: 'detail__head' },
      el('h3', { textContent: t.label, tabIndex: -1 }),
      el('p', { className: 'muted', textContent: `${ZONE[t.zone][0].toUpperCase()}${ZONE[t.zone].slice(1)}${t.accessible ? ', step-free' : ''}. ${used} of ${t.seatUnits} seats used.` }));
    const list = el('ul', { className: 'guests' }, ...people.map((g) => {
      const tags = [];
      if (g.wheelchair) tags.push('wheelchair');
      else if (g.mobilityLimited) tags.push('walker or cane');
      if (g.role === 'GRANDPARENT') tags.push('grandparent');
      else if (needsWarmth(g)) tags.push('needs warmth');
      if (g.incompatibleWith?.length) tags.push('in a feud');
      if (moved.has(g.guestId)) tags.push('moved in this draft');
      const why = plan.result.explanations[g.guestId] ?? [];
      const d = el('details', { className: 'guest' },
        el('summary', {}, el('span', { className: 'guest__name', textContent: g.name }), tags.length ? el('span', { className: 'guest__tags', textContent: tags.join(', ') }) : null),
        el('ul', { className: 'why' }, ...why.map((w) => el('li', { textContent: w }))));
      if (state.guest === g.guestId) d.open = true;
      return el('li', {}, d);
    }));
    box.replaceChildren(head, people.length ? list : el('p', { className: 'muted', textContent: 'Nobody sits here.' }));
  }

  function renderMissed(res) {
    const box = $('[data-missed]');
    const over = res?.status === 'OK' ? res.contention.overflow : [];
    box.hidden = !over.length;
    if (!over.length) return;
    $('[data-missed-head]').textContent = `Who missed a warm seat (${over.length})`;
    $('[data-missed-list]').replaceChildren(...over.map((o) => el('li', {}, el('strong', { textContent: o.name }), ` ${o.reason ?? ''}`)));
  }

  let namesFor = null;
  function renderNames() {
    const gs = current()?.guests ?? state.guests;
    if (namesFor === gs) return;
    namesFor = gs;
    $('[data-names]').replaceChildren(...gs.map((g) => el('option', { value: g.name })));
  }

  // ---- events --------------------------------------------------------------------------------
  root.addEventListener('click', (e) => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'seat') run(state.guests.map((g) => ({ ...g })), null, 'A fresh plan for the demo wedding.');
    else if (act === 'fresh') run(state.guests.map((g) => ({ ...g })), null, 'Everyone seated again from scratch, to rebalance the warm tables.');
    else if (act === 'approve') approve();
    else if (act === 'reject') reject();
    else if (act === 'late') {
      const guests = [...state.guests.map((g) => ({ ...g })), ...LATE.map((g) => ({ ...g }))];
      run(guests, state.approved.at(-1).assignment, 'The Mehta family of five is added to the approved plan.');
    } else if (act === 'reset') {
      Object.assign(state, { guests: BASE.map((g) => ({ ...g })), approved: [], draft: null, table: null, guest: null, view: 'all' });
      say('');
      render();
    }
    const t = e.target.closest('[data-table]');
    if (t && !t.disabled) {
      state.table = t.dataset.table;
      state.guest = null;
      render();
      $('[data-detail] h3')?.focus({ preventScroll: true });
      $('[data-detail]').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    const hit = e.target.closest('[data-guest]');
    if (hit) pickGuest(hit.dataset.guest);
  });

  root.addEventListener('change', (e) => {
    if (e.target.name === 'view') { state.view = e.target.value; renderTables(current()); }
  });

  // Find a guest
  const find = $('[data-find]');
  const results = $('[data-find-results]');
  find.addEventListener('input', () => {
    const q = find.value.trim().toLowerCase();
    const plan = current();
    results.replaceChildren();
    if (q.length < 2 || !plan?.assignment) return;
    const hits = plan.guests.filter((g) => g.name.toLowerCase().includes(q) && plan.assignment[g.guestId]).slice(0, 6);
    results.replaceChildren(...(hits.length ? hits.map((g) => el('li', {}, el('button', { type: 'button', className: 'finder__hit', textContent: `${g.name}, ${label(plan.assignment[g.guestId])}` }, ))) : [el('li', { className: 'muted', textContent: 'Nobody seated by that name.' })]));
    hits.forEach((g, i) => { results.children[i].firstChild.dataset.guest = g.guestId; });
  });
  function pickGuest(gid) {
    const plan = current();
    state.table = plan.assignment[gid];
    state.guest = gid;
    results.replaceChildren();
    find.value = '';
    render();
    $('[data-detail] h3')?.focus({ preventScroll: true });
    $('[data-detail]').scrollIntoView({ block: 'nearest' });
  }

  // Change one guest
  const form = $('[data-edit]');
  const nameIn = $('[data-edit-name]');
  const err = $('[data-edit-error]');
  const findByName = (name) => state.guests.find((g) => g.name.toLowerCase() === name.trim().toLowerCase());
  nameIn.addEventListener('change', () => {
    const g = findByName(nameIn.value);
    err.hidden = true;
    if (!g) return;
    $('[data-edit-rsvp]').value = g.rsvp;
    $('[data-edit-wheelchair]').checked = g.wheelchair;
    const warmBox = $('[data-edit-warm]');
    const always = g.role === 'GRANDPARENT' || (g.age ?? 0) >= 70;
    warmBox.checked = needsWarmth(g);
    warmBox.disabled = always;
    $('[data-warm-why]').hidden = !always;
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const g = findByName(nameIn.value);
    if (!g) {
      err.textContent = 'No guest by that name. Pick one from the list.';
      err.hidden = false;
      nameIn.focus();
      return;
    }
    const rsvp = $('[data-edit-rsvp]').value;
    const wheelchair = $('[data-edit-wheelchair]').checked;
    const warm = $('[data-edit-warm]').checked;
    const changes = [];
    if (rsvp !== g.rsvp) changes.push(rsvp === 'CONFIRMED' ? 'is now coming' : rsvp === 'DECLINED' ? 'is no longer coming' : 'has not answered');
    if (wheelchair !== g.wheelchair) changes.push(wheelchair ? 'now uses a wheelchair' : 'no longer uses a wheelchair');
    if (warm !== needsWarmth(g)) changes.push(warm ? 'needs a warm seat' : 'does not need a warm seat');
    if (!changes.length) {
      err.textContent = 'Nothing changed for this guest yet.';
      err.hidden = false;
      return;
    }
    err.hidden = true;
    const guests = state.guests.map((x) => {
      if (x.guestId !== g.guestId) return { ...x };
      return { ...x, rsvp, wheelchair, needsWarmth: warm };
    });
    run(guests, state.approved.at(-1).assignment, `${g.name} ${changes.join(' and ')}.`);
    form.reset();
    $('[data-edit-warm]').disabled = false;
    $('[data-warm-why]').hidden = true;
  });

  render();
})();
