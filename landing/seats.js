// Mehfil seats: turns a solver assignment into chairs around round tables. Used by the 3D hall (Home) and Try Mehfil.
// A table has 10 seat units; a wheelchair user takes 2, drawn as one wide chair. Families sit side by side.
(() => {
  const roleOf = (g) => {
    if (g.wheelchair) return 'wheel';
    if (g.incompatibleWith?.length) return 'feud';
    if (g.role === 'GRANDPARENT' || (g.age ?? 0) >= 70 || g.needsWarmth) return 'elder';
    return 'guest';
  };

  // tableId -> [{ guest, units }] in household order
  function seatsFor(assignment, guests, tables) {
    const byId = new Map(guests.map((g) => [g.guestId, g]));
    const map = new Map(tables.map((t) => [t.tableId, []]));
    for (const [gid, tid] of Object.entries(assignment ?? {})) {
      const g = byId.get(gid);
      if (g && map.has(tid)) map.get(tid).push({ guest: g, units: g.wheelchair ? 2 : 1 });
    }
    for (const list of map.values()) list.sort((a, b) => a.guest.householdId.localeCompare(b.guest.householdId) || a.guest.guestId.localeCompare(b.guest.guestId));
    return map;
  }

  // Chairs around one table: returns [{ angle, wide, guest|null }]
  function chairs(seated, units = 10) {
    const step = 360 / units;
    const out = [];
    let slot = 0;
    for (const s of seated) {
      const angle = (slot + (s.units - 1) / 2) * step;
      out.push({ angle, wide: s.units > 1, guest: s.guest });
      slot += s.units;
    }
    for (; slot < units; slot++) out.push({ angle: slot * step, wide: false, guest: null });
    return out;
  }

  function seatEl(c, moved) {
    const el = document.createElement('span');
    el.className = `seat${c.wide ? ' seat--wide' : ''}${c.guest ? ` seat--${moved?.has(c.guest.guestId) ? 'moved' : roleOf(c.guest)}` : ''}`;
    el.style.setProperty('--a', `${c.angle}deg`);
    if (c.guest) el.dataset.guest = c.guest.guestId;
    return el;
  }

  window.MehfilSeats = { roleOf, seatsFor, chairs, seatEl };
})();
