// Fixture generator for the Winter Seating Solver (SEATING_SOLVER_SPEC.md §9.1; DECISIONS #22, #23).
//
// Builds OFFICIAL-400 (42 tables, 400 confirmed guests) and LATE-RSVP (the Mehta household)
// deterministically from a fixed seed, and writes them as committed JSON:
//   npm run gen:fixtures
// test/fixtures.test.ts regenerates in memory and checks the committed files still match.
//
// All names are synthetic (DECISION #22): common first names and surnames combined at random,
// not modelled on any real family. The generator builds to exact targets (e.g. exactly 96
// needs-warmth guests) rather than hoping random draws add up.
//
// This file must NOT import the solver or the validator: fixtures are inputs, not answers.

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Guest, Role, Rsvp, Side, VenueTable, Zone } from '../src/types.js';
import { mulberry32, type Rng } from './prng.js';

export const OFFICIAL_SEED = 20261220;

export interface FixtureMeta {
  name: string;
  seed: number;
  description: string;
  /** Counts computed by the generator from what it built; tests re-derive them independently. */
  counts: Record<string, number>;
  /** IDs of the hand-placed key people and households, for tests and the demo. */
  key: Record<string, string>;
}

export interface Fixture {
  meta: FixtureMeta;
  tables: VenueTable[];
  guests: Guest[];
}

export interface LateRsvpFixture {
  meta: FixtureMeta;
  guests: Guest[];
}

// ---------------------------------------------------------------------------
// Venue: 7 columns × 6 rows = 42 tables of 10 units = 420 units.
// Row 0 is the back wall with heaters (WARM); row 5 is the entrance (DRAUGHT).
// Extra WARM at the centre heater (r1 c3); extra DRAUGHT by the door (r4 c3).
// Accessible tables sit on the step-free side aisles (c0 / c6), rows 0–3 and 5:
// 2 WARM + 6 STANDARD + 2 DRAUGHT = 10 accessible tables × 2 wheelchair slots = 20 slots.
// ---------------------------------------------------------------------------
const COLS = 7;
const ROWS = 6;

export function buildOfficialTables(): VenueTable[] {
  const tables: VenueTable[] = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const n = r * COLS + c + 1;
      let zone: Zone = 'STANDARD';
      if (r === 0 || (r === 1 && c === 3)) zone = 'WARM';
      if (r === ROWS - 1 || (r === ROWS - 2 && c === 3)) zone = 'DRAUGHT';
      const accessible = (c === 0 || c === COLS - 1) && (r <= 3 || r === ROWS - 1);
      tables.push({
        tableId: `T${String(n).padStart(2, '0')}`,
        label: `Table ${n}`,
        seatUnits: 10,
        zone,
        accessible,
        wheelchairSlots: accessible ? 2 : 0,
        x: c,
        y: r,
      });
    }
  }
  return tables;
}

// ---------------------------------------------------------------------------
// Synthetic names (DECISION #22). Key-family surnames (Verma, Joshi, Agarwal, Mehta) and the
// uncles' first names (Ramesh, Suresh) are excluded from the random pools so they stay unique.
// ---------------------------------------------------------------------------
const FIRST_NAMES = [
  'Aarav', 'Aditi', 'Akash', 'Ananya', 'Arjun', 'Bhavna', 'Chetan', 'Deepa', 'Farah', 'Gaurav',
  'Geeta', 'Harsh', 'Imran', 'Jaya', 'Karan', 'Lata', 'Manish', 'Naina', 'Omkar', 'Pallavi',
  'Pranav', 'Rekha', 'Rohan', 'Sanya', 'Tanvi', 'Uday', 'Vandana', 'Yash', 'Zoya', 'Abhay',
  'Bina', 'Dhruv', 'Esha', 'Faisal', 'Gita', 'Hemant', 'Indu', 'Jatin', 'Kiran', 'Lalit',
  'Maya', 'Nikhil', 'Nirmala', 'Prakash', 'Radha', 'Sameer', 'Shalini', 'Tarun', 'Usha', 'Vikram',
  'Anita', 'Balraj', 'Celine', 'Daniel', 'Gurpreet', 'Harpreet', 'Joseph', 'Meera', 'Naveen', 'Parveen',
  'Raghav', 'Sabina', 'Tejas', 'Vidya', 'Waseem', 'Alka', 'Girish', 'Kamal', 'Leena', 'Mohit',
];

const SURNAMES = [
  'Sharma', 'Iyer', 'Patil', 'Khan', "D'Souza", 'Gill', 'Reddy', 'Nair', 'Banerjee', 'Das',
  'Rao', 'Pillai', 'Menon', 'Shetty', 'Kapoor', 'Malhotra', 'Sethi', 'Bhatia', 'Chopra', 'Gupta',
  'Jain', 'Shah', 'Desai', 'Pandey', 'Mishra', 'Tiwari', 'Yadav', 'Singh', 'Sandhu', 'Grewal',
  'Ahmed', 'Siddiqui', 'Qureshi', 'Fernandes', 'Pereira', 'Thomas', 'Mathew', 'Varghese', 'Bose', 'Sen',
  'Ghosh', 'Mukherjee', 'Kulkarni', 'Deshpande', 'Gokhale', 'Naidu', 'Hegde', 'Kamath', 'Bhat', 'Chauhan',
];

// ---------------------------------------------------------------------------
// Draft guests (before IDs are assigned)
// ---------------------------------------------------------------------------
interface DraftGuest {
  first: string;
  age: number;
  role?: Role;
  needsWarmth?: boolean;
  wheelchair: boolean;
  mobilityLimited: boolean;
  rsvp: Rsvp;
  incompatibleWith: DraftGuest[];
  // filled during ID assignment
  guestId?: string;
  name?: string;
}

interface DraftHousehold {
  surname: string;
  side: Side;
  members: DraftGuest[];
  tag?: string; // key household marker
  householdId?: string;
}

function g(first: string, age: number, role?: Role, extra: Partial<DraftGuest> = {}): DraftGuest {
  const d: DraftGuest = {
    first,
    age,
    wheelchair: false,
    mobilityLimited: false,
    rsvp: 'CONFIRMED',
    incompatibleWith: [],
    ...extra,
  };
  if (role !== undefined) d.role = role;
  return d;
}

const isElder = (d: DraftGuest, warmthAge: number): boolean =>
  d.role === 'GRANDPARENT' || d.age >= warmthAge;

/** Canonical key order, undefined fields omitted, so JSON output is byte-stable. */
function toGuest(d: DraftGuest, h: DraftHousehold): Guest {
  const out: Record<string, unknown> = {
    guestId: d.guestId,
    name: d.name,
    householdId: h.householdId,
    side: h.side,
    age: d.age,
  };
  if (d.role !== undefined) out.role = d.role;
  if (d.needsWarmth !== undefined) out.needsWarmth = d.needsWarmth;
  out.wheelchair = d.wheelchair;
  out.mobilityLimited = d.mobilityLimited;
  out.incompatibleWith = d.incompatibleWith.map((x) => x.guestId as string);
  out.rsvp = d.rsvp;
  return out as unknown as Guest;
}

// ---------------------------------------------------------------------------
// OFFICIAL-400
// ---------------------------------------------------------------------------
const TARGET = {
  confirmed: 400,
  needsWarmth: 96,
  wheelchair: 6,
  wheelchairWithWarmth: 3,
  mobilityLimited: 8,
  explicitWarmthFlags: 2,
  extraIncompatiblePairs: 3,
  declinedInsideConfirmedHouseholds: 2,
};
const WARMTH_AGE = 70; // spec §1.3 default; used only to build to target, not to judge plans
// Household sizes 1..8 for random households (mean ≈ 2.6 → ~150 households in total).
const SIZE_WEIGHTS = [25, 33, 18, 12, 6, 3, 2, 1];

function keyHouseholds(): DraftHousehold[] {
  // The two uncles: different households, incompatible. Ramesh needs warmth (72); Suresh doesn't (68).
  const ramesh = g('Ramesh', 72, 'OTHER');
  const suresh = g('Suresh', 68, 'OTHER');
  ramesh.incompatibleWith.push(suresh);
  suresh.incompatibleWith.push(ramesh);

  // Household containing an incompatible pair (forced split, H4/P6). Listed on one side only,
  // so the fixture also exercises the symmetric-incompatibility rule (§1.2).
  const anil = g('Anil', 48, 'PARENT');
  const vinod = g('Vinod', 45, 'OTHER');
  anil.incompatibleWith.push(vinod);

  return [
    {
      surname: 'Verma', side: 'GROOM', tag: 'uncleRamesh',
      members: [ramesh, g('Asha', 66, 'OTHER')],
    },
    {
      surname: 'Verma', side: 'GROOM', tag: 'uncleSuresh',
      members: [suresh, g('Meena', 64, 'OTHER'), g('Rahul', 38, 'OTHER'), g('Pooja', 35, 'OTHER')],
    },
    {
      surname: 'Joshi', side: 'BRIDE', tag: 'splitHousehold',
      members: [g('Leela', 76, 'GRANDPARENT'), anil, g('Kavita', 45, 'PARENT'), vinod, g('Riya', 16, 'OTHER'), g('Kabir', 12, 'OTHER')],
    },
    {
      // Oversize household (12 > 10 units): must be split across the fewest tables (H4, S6).
      surname: 'Agarwal', side: 'BRIDE', tag: 'oversizeHousehold',
      members: [
        g('Mohan', 80, 'GRANDPARENT'), g('Savitri', 74, 'GRANDPARENT'),
        g('Rakesh', 52, 'PARENT'), g('Neelam', 49, 'PARENT'), g('Dinesh', 48, 'PARENT'), g('Sarita', 46, 'PARENT'),
        g('Ankit', 24, 'OTHER'), g('Shreya', 22, 'OTHER'), g('Varun', 19, 'OTHER'), g('Isha', 17, 'OTHER'),
        g('Dev', 13, 'OTHER'), g('Tara', 9, 'OTHER'),
      ],
    },
  ];
}

function randomSide(rng: Rng): Side {
  const r = rng.next();
  return r < 0.47 ? 'BRIDE' : r < 0.94 ? 'GROOM' : 'BOTH';
}

function buildRandomHouseholds(rng: Rng, confirmedNeeded: number, eldersNeeded: number): DraftHousehold[] {
  // 1. Sizes, summing exactly to confirmedNeeded.
  const sizes: number[] = [];
  let remaining = confirmedNeeded;
  while (remaining > 0) {
    const s = Math.min(rng.weighted(SIZE_WEIGHTS) + 1, remaining);
    sizes.push(s);
    remaining -= s;
  }

  // 2. Elder slots: a single can be an elder; larger households can host up to 2 elders.
  const slots: number[] = [];
  sizes.forEach((s, i) => {
    slots.push(i);
    if (s >= 2) slots.push(i);
  });
  const elderCount = new Array<number>(sizes.length).fill(0);
  for (const i of rng.shuffle(slots).slice(0, eldersNeeded)) {
    elderCount[i] = (elderCount[i] as number) + 1;
  }

  // 3. Members.
  return sizes.map((size, i) => {
    const e = elderCount[i] as number;
    const m = size - e; // non-elders
    const members: DraftGuest[] = [];
    const hasKids = m >= 3 || (m >= 2 && e === 0 && rng.chance(0.5));
    for (let k = 0; k < m; k++) {
      if (k === 0) {
        const age = e > 0 ? rng.int(35, 60) : m === 1 ? rng.int(22, 65) : rng.int(26, 55);
        members.push(g('', age, hasKids ? 'PARENT' : 'OTHER'));
      } else if (k === 1 && m >= 2) {
        members.push(g('', rng.int(24, 58), hasKids ? 'PARENT' : 'OTHER'));
      } else {
        members.push(rng.chance(0.65) ? g('', rng.int(1, 17), 'OTHER') : g('', rng.int(18, 34), 'OTHER'));
      }
    }
    for (let k = 0; k < e; k++) {
      if (rng.chance(0.3)) {
        // Grandparent under the age threshold: needs warmth by role (§1.2).
        members.push(g('', rng.int(62, 69), 'GRANDPARENT'));
      } else {
        const age = rng.int(70, 92);
        members.push(g('', age, m > 0 && rng.chance(0.6) ? 'GRANDPARENT' : 'OTHER'));
      }
    }
    return { surname: rng.pick(SURNAMES), side: randomSide(rng), members };
  });
}

export function buildOfficial400(seed: number = OFFICIAL_SEED): Fixture {
  const rng = mulberry32(seed);
  const tables = buildOfficialTables();
  const keys = keyHouseholds();

  const keyGuests = keys.reduce((n, h) => n + h.members.length, 0);
  const keyElders = keys.flatMap((h) => h.members).filter((d) => isElder(d, WARMTH_AGE)).length;
  const randomElders = TARGET.needsWarmth - keyElders - TARGET.explicitWarmthFlags;
  const randoms = buildRandomHouseholds(rng, TARGET.confirmed - keyGuests, randomElders);

  const randomMembers = randoms.flatMap((h) => h.members.map((d) => ({ d, h })));
  const elders = randomMembers.filter(({ d }) => isElder(d, WARMTH_AGE));
  const adults = randomMembers.filter(({ d }) => !isElder(d, WARMTH_AGE) && d.age >= 18);

  // Explicit needsWarmth flags on 2 non-elder adults (e.g. recovering from illness).
  const flagged = rng.shuffle(adults.filter(({ d }) => d.age >= 40)).slice(0, TARGET.explicitWarmthFlags);
  for (const { d } of flagged) d.needsWarmth = true;

  // Wheelchair users: 3 who need warmth + 3 who don't, all in different households.
  const usedHouseholds = new Set<DraftHousehold>();
  const takeDistinct = (pool: { d: DraftGuest; h: DraftHousehold }[], n: number) => {
    const out: { d: DraftGuest; h: DraftHousehold }[] = [];
    for (const item of rng.shuffle(pool)) {
      if (out.length === n) break;
      if (usedHouseholds.has(item.h) || item.d.wheelchair || item.d.mobilityLimited) continue;
      usedHouseholds.add(item.h);
      out.push(item);
    }
    if (out.length !== n) throw new Error(`fixture: could not pick ${n} distinct guests`);
    return out;
  };
  const warmPool = [...elders, ...flagged];
  for (const { d } of takeDistinct(warmPool, TARGET.wheelchairWithWarmth)) d.wheelchair = true;
  const coolPool = adults.filter(({ d }) => !d.needsWarmth);
  for (const { d } of takeDistinct(coolPool, TARGET.wheelchair - TARGET.wheelchairWithWarmth)) d.wheelchair = true;

  // Mobility-limited (walker / cane), not wheelchair: 6 elders + 2 adults aged 40+.
  const mobElders = rng.shuffle(elders.filter(({ d }) => !d.wheelchair)).slice(0, 6);
  const mobAdults = rng.shuffle(adults.filter(({ d }) => !d.wheelchair && !d.needsWarmth && d.age >= 40)).slice(0, 2);
  for (const { d } of [...mobElders, ...mobAdults]) d.mobilityLimited = true;

  // A few extra incompatible pairs between adults in different random households (one-sided lists).
  const pairPool = rng.shuffle(adults.filter(({ d }) => !d.wheelchair));
  let pairs = 0;
  for (let i = 0; i + 1 < pairPool.length && pairs < TARGET.extraIncompatiblePairs; i += 2) {
    const a = pairPool[i] as { d: DraftGuest; h: DraftHousehold };
    const b = pairPool[i + 1] as { d: DraftGuest; h: DraftHousehold };
    if (a.h === b.h) continue;
    a.d.incompatibleWith.push(b.d);
    pairs++;
  }

  // Declined members inside two confirmed households (they must not be seated, H5).
  const bigHouseholds = rng.shuffle(randoms.filter((h) => h.members.length >= 3)).slice(0, TARGET.declinedInsideConfirmedHouseholds);
  for (const h of bigHouseholds) h.members.push(g('', rng.int(20, 45), 'OTHER', { rsvp: 'DECLINED' }));

  // Non-confirmed households: 8 PENDING guests (3 + 3 + 2) and one DECLINED couple.
  const nonConfirmed: DraftHousehold[] = [
    ...[3, 3, 2].map((n) => ({
      surname: rng.pick(SURNAMES),
      side: randomSide(rng),
      members: Array.from({ length: n }, (_, k) => g('', k < 2 ? rng.int(25, 60) : rng.int(3, 17), 'OTHER', { rsvp: 'PENDING' as Rsvp })),
    })),
    {
      surname: rng.pick(SURNAMES),
      side: randomSide(rng),
      members: [g('', rng.int(30, 60), 'OTHER', { rsvp: 'DECLINED' }), g('', rng.int(30, 60), 'OTHER', { rsvp: 'DECLINED' })],
    },
  ];

  // IDs: confirmed households in shuffled order (so key families are scattered), then non-confirmed.
  const ordered = [...rng.shuffle([...keys, ...randoms]), ...nonConfirmed];
  const usedNames = new Set<string>();
  let gid = 0;
  ordered.forEach((h, hi) => {
    h.householdId = `H${String(hi + 1).padStart(3, '0')}`;
    for (const d of h.members) {
      gid++;
      d.guestId = `G${String(gid).padStart(4, '0')}`;
      let first = d.first;
      if (first === '') {
        do {
          first = rng.pick(FIRST_NAMES);
        } while (usedNames.has(`${first} ${h.surname}`));
      }
      d.name = `${first} ${h.surname}`;
      usedNames.add(d.name);
    }
  });

  const guests = ordered.flatMap((h) => h.members.map((d) => toGuest(d, h)));
  const keyId = (tag: string) => {
    const h = ordered.find((x) => x.tag === tag);
    if (!h?.householdId) throw new Error(`fixture: missing key household ${tag}`);
    return h;
  };
  const rameshH = keyId('uncleRamesh');
  const sureshH = keyId('uncleSuresh');

  // Generator-side counts (tests recompute these independently from the JSON).
  const confirmed = ordered.flatMap((h) => h.members).filter((d) => d.rsvp === 'CONFIRMED');
  const needsWarmth = confirmed.filter((d) => d.needsWarmth === true || isElder(d, WARMTH_AGE));
  const wheelchairs = confirmed.filter((d) => d.wheelchair);
  const counts = {
    tables: tables.length,
    tableUnits: tables.reduce((n, t) => n + t.seatUnits, 0),
    warmUnits: tables.filter((t) => t.zone === 'WARM').reduce((n, t) => n + t.seatUnits, 0),
    wheelchairSlots: tables.reduce((n, t) => n + t.wheelchairSlots, 0),
    guestsListed: guests.length,
    confirmed: confirmed.length,
    pending: guests.filter((x) => x.rsvp === 'PENDING').length,
    declined: guests.filter((x) => x.rsvp === 'DECLINED').length,
    confirmedHouseholds: ordered.filter((h) => h.members.some((d) => d.rsvp === 'CONFIRMED')).length,
    needsWarmth: needsWarmth.length,
    wheelchair: wheelchairs.length,
    wheelchairWithWarmth: wheelchairs.filter((d) => needsWarmth.includes(d)).length,
    mobilityLimited: confirmed.filter((d) => d.mobilityLimited).length,
    unitsNeeded: confirmed.length + wheelchairs.length, // wheelchair = 2 units
  };

  const expect = (name: string, actual: number, wanted: number) => {
    if (actual !== wanted) throw new Error(`fixture: ${name} = ${actual}, spec wants ${wanted}`);
  };
  expect('confirmed', counts.confirmed, TARGET.confirmed);
  expect('needsWarmth', counts.needsWarmth, TARGET.needsWarmth);
  expect('wheelchair', counts.wheelchair, TARGET.wheelchair);
  expect('wheelchairWithWarmth', counts.wheelchairWithWarmth, TARGET.wheelchairWithWarmth);
  expect('mobilityLimited', counts.mobilityLimited, TARGET.mobilityLimited);

  return {
    meta: {
      name: 'OFFICIAL-400',
      seed,
      description:
        'Synthetic guest list (DECISION #22) for the official Winter Hacks 2026 "Shaadi Seating Solver" problem: ' +
        '42 tables (8 WARM, 26 STANDARD, 8 DRAUGHT; 10 accessible with 2 wheelchair slots each), 400 confirmed guests, ' +
        '96 needing warmth for 80 warm units, 6 wheelchair users, two incompatible uncles, an oversize household of 12 ' +
        'and a household containing an incompatible pair. Generated by fixtures/generate.ts; do not edit by hand.',
      counts,
      key: {
        uncleRameshId: rameshH.members[0]?.guestId as string,
        uncleSureshId: sureshH.members[0]?.guestId as string,
        uncleRameshHouseholdId: rameshH.householdId as string,
        uncleSureshHouseholdId: sureshH.householdId as string,
        splitHouseholdId: keyId('splitHousehold').householdId as string,
        oversizeHouseholdId: keyId('oversizeHousehold').householdId as string,
      },
    },
    tables,
    guests,
  };
}

// ---------------------------------------------------------------------------
// LATE-RSVP: the Mehta household (spec §9.1), arriving after the OFFICIAL-400 plan is approved.
// Dadaji 82 (wheelchair, needs warmth), Dadi 78 (needs warmth), 3 adults: 6 more units (412 of 420).
// ---------------------------------------------------------------------------
export function buildLateRsvp(official: Fixture): LateRsvpFixture {
  const maxGuest = Math.max(...official.guests.map((x) => Number(x.guestId.slice(1))));
  const maxHousehold = Math.max(...official.guests.map((x) => Number(x.householdId.slice(1))));
  const h: DraftHousehold = {
    surname: 'Mehta',
    side: 'BRIDE',
    householdId: `H${String(maxHousehold + 1).padStart(3, '0')}`,
    members: [
      g('Harish', 82, 'GRANDPARENT', { wheelchair: true }),
      g('Kamla', 78, 'GRANDPARENT'),
      g('Sanjay', 50, 'PARENT'),
      g('Nisha', 47, 'PARENT'),
      g('Arnav', 20, 'OTHER'),
    ],
  };
  h.members.forEach((d, i) => {
    d.guestId = `G${String(maxGuest + 1 + i).padStart(4, '0')}`;
    d.name = `${d.first} ${h.surname}`;
  });
  const guests = h.members.map((d) => toGuest(d, h));
  return {
    meta: {
      name: 'LATE-RSVP',
      seed: official.meta.seed,
      description:
        'Synthetic late RSVP (DECISION #22): the Mehta household of 5 (Dadaji 82, wheelchair; Dadi 78; 3 adults), ' +
        'added after the OFFICIAL-400 plan is approved. Needs 6 seat units. Generated by fixtures/generate.ts.',
      counts: { guests: guests.length, unitsNeeded: guests.length + 1, wheelchair: 1, needsWarmth: 2 },
      key: { householdId: h.householdId as string, dadajiId: h.members[0]?.guestId as string },
    },
    guests,
  };
}

// ---------------------------------------------------------------------------
// Serialisation: one table / guest per line, so diffs stay readable and output is byte-stable.
// ---------------------------------------------------------------------------
function rows(items: readonly unknown[]): string {
  return `[\n${items.map((x) => `    ${JSON.stringify(x)}`).join(',\n')}\n  ]`;
}

export function serializeFixture(f: Fixture): string {
  return `{\n  "meta": ${JSON.stringify(f.meta, null, 2).replace(/\n/g, '\n  ')},\n  "tables": ${rows(f.tables)},\n  "guests": ${rows(f.guests)}\n}\n`;
}

export function serializeLateRsvp(f: LateRsvpFixture): string {
  return `{\n  "meta": ${JSON.stringify(f.meta, null, 2).replace(/\n/g, '\n  ')},\n  "guests": ${rows(f.guests)}\n}\n`;
}

export const FIXTURE_DIR = dirname(fileURLToPath(import.meta.url));
export const OFFICIAL_PATH = join(FIXTURE_DIR, 'official-400.json');
export const LATE_RSVP_PATH = join(FIXTURE_DIR, 'late-rsvp.json');

/** Load the committed fixtures (used by tests; Phase B seeding will reuse this). */
export function loadOfficial400(): Fixture {
  return JSON.parse(readFileSync(OFFICIAL_PATH, 'utf8')) as Fixture;
}
export function loadLateRsvp(): LateRsvpFixture {
  return JSON.parse(readFileSync(LATE_RSVP_PATH, 'utf8')) as LateRsvpFixture;
}

// ---------------------------------------------------------------------------
// In-code variants (DECISION #23: built by helpers, not committed)
// ---------------------------------------------------------------------------

const confirmedSorted = (f: Fixture) =>
  f.guests.filter((x) => x.rsvp === 'CONFIRMED').sort((a, b) => (a.guestId < b.guestId ? -1 : 1));

/** T5: OFFICIAL-400 with 25 wheelchair users for 20 slots (the 19 lowest-id non-wheelchair adults 18–69 become wheelchair users). */
export function withWheelchairOverflow(f: Fixture, total = 25): Fixture {
  const guests = f.guests.map((x) => ({ ...x }));
  const have = guests.filter((x) => x.rsvp === 'CONFIRMED' && x.wheelchair).length;
  let need = total - have;
  for (const x of guests.slice().sort((a, b) => (a.guestId < b.guestId ? -1 : 1))) {
    if (need <= 0) break;
    if (x.rsvp !== 'CONFIRMED' || x.wheelchair || (x.age ?? 0) < 18 || (x.age ?? 0) >= 70) continue;
    x.wheelchair = true;
    need--;
  }
  return { ...f, meta: { ...f.meta, name: `OFFICIAL-400+WHEELCHAIR-${total}` }, guests };
}

/** T6: OFFICIAL-400 where every confirmed guest needs warmth: demand 406 units vs 340 non-draught units. */
export function withWarmthOverflow(f: Fixture): Fixture {
  const guests = f.guests.map((x) => (x.rsvp === 'CONFIRMED' ? { ...x, needsWarmth: true } : { ...x }));
  return { ...f, meta: { ...f.meta, name: 'OFFICIAL-400+ALL-NEED-WARMTH' }, guests };
}

/**
 * T16: tiny random venue for property tests (seeds 1–50): 3–8 tables, 3–6 households of 1–3.
 * Every household fits one table and has no internal incompatible pair, so a brute force over
 * whole households is complete. Capacity is random, so some seeds are infeasible on purpose.
 */
export function buildTinyFixture(seed: number): Fixture {
  const rng = mulberry32(seed * 7919 + 17);
  const nT = rng.int(3, 8);
  const zones: Zone[] = ['WARM', 'STANDARD', 'DRAUGHT'];
  const tables: VenueTable[] = Array.from({ length: nT }, (_, i) => {
    const accessible = rng.chance(0.4);
    return {
      tableId: `T${i + 1}`,
      label: `Table ${i + 1}`,
      seatUnits: rng.int(3, 6),
      zone: i === 0 ? 'STANDARD' : (zones[rng.weighted([3, 4, 3])] as Zone),
      accessible,
      wheelchairSlots: accessible ? rng.int(1, 2) : 0,
      x: i % 4,
      y: Math.floor(i / 4),
    };
  });
  const maxSeat = Math.max(...tables.map((t) => t.seatUnits));
  const nH = rng.int(3, 6);
  const guests: Guest[] = [];
  let gid = 0;
  for (let h = 1; h <= nH; h++) {
    const size = rng.int(1, 3);
    const members: Guest[] = [];
    for (let k = 0; k < size; k++) {
      gid++;
      const elder = rng.chance(0.25);
      const wheelchair = rng.chance(0.1);
      members.push({
        guestId: `G${String(gid).padStart(2, '0')}`,
        name: `${rng.pick(FIRST_NAMES)} ${rng.pick(SURNAMES)}`,
        householdId: `H${h}`,
        side: randomSide(rng),
        age: elder ? rng.int(70, 90) : rng.int(20, 60),
        wheelchair,
        mobilityLimited: !wheelchair && rng.chance(0.15),
        incompatibleWith: [],
        rsvp: 'CONFIRMED',
      });
    }
    // Keep every household within the largest table (so it must sit together).
    while (members.reduce((n, x) => n + (x.wheelchair ? 2 : 1), 0) > maxSeat) {
      const w = members.find((x) => x.wheelchair);
      if (!w) break;
      w.wheelchair = false;
    }
    guests.push(...members);
  }
  // Cross-household incompatibilities.
  for (const x of guests) {
    if (!rng.chance(0.2)) continue;
    const others = guests.filter((o) => o.householdId !== x.householdId);
    if (others.length > 0) x.incompatibleWith.push(rng.pick(others).guestId);
  }
  return {
    meta: {
      name: `TINY-${seed}`,
      seed,
      description: 'Tiny random venue for T16 property tests (built in code, not committed).',
      counts: { tables: nT, households: nH, guests: guests.length },
      key: {},
    },
    tables,
    guests,
  };
}

// CLI: npm run gen:fixtures
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const official = buildOfficial400();
  const late = buildLateRsvp(official);
  writeFileSync(OFFICIAL_PATH, serializeFixture(official));
  writeFileSync(LATE_RSVP_PATH, serializeLateRsvp(late));
  console.log(`wrote ${OFFICIAL_PATH}`);
  console.log(`wrote ${LATE_RSVP_PATH}`);
  console.log(JSON.stringify(official.meta.counts));
  console.log(JSON.stringify(official.meta.key));
}
