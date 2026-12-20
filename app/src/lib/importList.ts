// Paste a guest list (DECISION #63, gap "typing"): rows copied from Excel or Google Sheets (tab-separated) or a CSV
// file's text (comma-separated), with a header row naming the columns. Only Name is required. People with the same
// Household value sit together (H4); a blank Household makes that person a household of one. "Keep apart from" names
// other guests (in this list or already in the wedding), separated by ";". Returns guests ready for rsvp-late, or the
// problems line by line, never a half-read list.
import { newGuestId, newHouseholdId } from './ids';
import type { Guest, Rsvp, Side } from './seating';

export interface ImportResult {
  guests: Guest[];
  households: number;
  /** Declined rows are skipped: nobody is seated for them. */
  skipped: number;
  errors: string[];
}

type Col = 'name' | 'household' | 'side' | 'age' | 'rsvp' | 'grandparent' | 'warm' | 'wheelchair' | 'walker' | 'apart';

const HEADERS: Record<Col, string[]> = {
  name: ['name', 'guest', 'guest name', 'full name'],
  household: ['household', 'family', 'group', 'party'],
  side: ['side'],
  age: ['age'],
  rsvp: ['rsvp', 'coming', 'status'],
  grandparent: ['grandparent'],
  warm: ['warm', 'needs warmth', 'needs a warm seat', 'warm seat'],
  wheelchair: ['wheelchair'],
  walker: ['walker', 'cane', 'walker or cane', 'mobility'],
  apart: ['keep apart from', 'keep apart', 'apart from', 'not with', 'feud'],
};

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');
const YES = new Set(['yes', 'y', 'true', '1', 'x', '✓', 'haan', 'ha']);
const yes = (v: string | undefined) => YES.has(norm(v ?? ''));

function side(v: string | undefined): Side | null {
  const s = norm(v ?? '');
  if (s === '' || s.startsWith('bride') || s === 'b') return 'BRIDE';
  if (s.startsWith('groom') || s === 'g') return 'GROOM';
  if (s === 'both' || s === 'common' || s === 'mutual') return 'BOTH';
  return null;
}

function rsvp(v: string | undefined): Rsvp | 'SKIP' | null {
  const s = norm(v ?? '');
  if (s === '' || ['yes', 'y', 'coming', 'confirmed', 'attending'].includes(s)) return 'CONFIRMED';
  if (['maybe', 'not sure', 'not sure yet', 'pending', 'tbc', '?'].includes(s)) return 'PENDING';
  if (['no', 'n', 'declined', 'not coming'].includes(s)) return 'SKIP';
  return null;
}

/** Split one line: tabs if the line has any (a spreadsheet paste), else CSV with "quoted, fields". */
function cells(line: string): string[] {
  if (line.includes('\t')) return line.split('\t').map((c) => c.trim());
  const out: string[] = [];
  let cur = '';
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') (cur += '"'), i++;
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') out.push(cur.trim()), (cur = '');
    else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

export function parseGuestList(text: string, existing: readonly Guest[]): ImportResult {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).map((l, i) => ({ n: i + 1, l })).filter((x) => x.l.trim() !== '');
  const empty: ImportResult = { guests: [], households: 0, skipped: 0, errors: [] };
  if (lines.length === 0) return { ...empty, errors: ['Paste your list first.'] };

  const head = cells(lines[0]!.l).map(norm);
  const at = {} as Record<Col, number>;
  for (const [col, names] of Object.entries(HEADERS) as [Col, string[]][]) at[col] = head.findIndex((h) => names.includes(h));
  if (at.name < 0) return { ...empty, errors: ['The first line must be a header row with a "Name" column (for example: Name, Household, Side, Age).'] };

  const errors: string[] = [];
  const rows: { n: number; name: string; hh: string; side: Side; age?: number; rsvp: Rsvp; gp: boolean; warm: boolean; wc: boolean; walker: boolean; apart: string[] }[] = [];
  let skipped = 0;
  for (const { n, l } of lines.slice(1)) {
    const c = cells(l);
    const get = (col: Col) => (at[col] >= 0 ? c[at[col]] : undefined);
    const name = (get('name') ?? '').replace(/\s+/g, ' ').trim();
    if (!name) {
      errors.push(`Line ${n}: no name.`);
      continue;
    }
    const s = side(get('side'));
    if (!s) errors.push(`Line ${n} (${name}): side "${get('side')}" should be Bride, Groom or Both.`);
    const r = rsvp(get('rsvp'));
    if (!r) errors.push(`Line ${n} (${name}): RSVP "${get('rsvp')}" should be Yes, Maybe or No.`);
    const ageText = (get('age') ?? '').trim();
    const age = ageText === '' ? undefined : Number(ageText);
    if (age !== undefined && !(Number.isInteger(age) && age >= 0 && age <= 120)) errors.push(`Line ${n} (${name}): age "${ageText}" should be a whole number from 0 to 120.`);
    if (r === 'SKIP') {
      skipped++;
      continue;
    }
    if (!s || !r) continue;
    const apart = (get('apart') ?? '').split(';').map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
    rows.push({ n, name, hh: norm(get('household') ?? ''), side: s, ...(age !== undefined ? { age } : {}), rsvp: r, gp: yes(get('grandparent')), warm: yes(get('warm')), wc: yes(get('wheelchair')), walker: yes(get('walker')), apart });
  }

  // Names must be unambiguous, or "keep apart from Ravi Shah" can't be resolved.
  const ids = new Map<string, string>();
  const taken = new Map<string, number>();
  for (const g of existing) if (g.rsvp !== 'DECLINED') taken.set(norm(g.name), (taken.get(norm(g.name)) ?? 0) + 1);
  for (const row of rows) {
    const k = norm(row.name);
    if (ids.has(k)) errors.push(`Line ${row.n}: "${row.name}" appears twice in the list. Add something to tell them apart (a middle name or "Jr").`);
    else if (taken.has(k)) errors.push(`Line ${row.n}: "${row.name}" is already a guest at this wedding.`);
    ids.set(k, newGuestId());
  }
  const existingId = new Map(existing.filter((g) => g.rsvp !== 'DECLINED').map((g) => [norm(g.name), g.guestId]));

  const households = new Map<string, string>();
  const guests: Guest[] = rows.map((row) => {
    const hid = row.hh ? (households.get(row.hh) ?? households.set(row.hh, newHouseholdId()).get(row.hh)!) : newHouseholdId();
    const apartIds: string[] = [];
    for (const other of row.apart) {
      const id = ids.get(norm(other)) ?? existingId.get(norm(other));
      if (!id) errors.push(`Line ${row.n} (${row.name}): "keep apart from ${other}" doesn't match any guest's name.`);
      else if (id === ids.get(norm(row.name))) errors.push(`Line ${row.n} (${row.name}): can't be kept apart from themselves.`);
      else apartIds.push(id);
    }
    return {
      guestId: ids.get(norm(row.name))!,
      name: row.name,
      householdId: hid,
      side: row.side,
      ...(row.age !== undefined ? { age: row.age } : {}),
      ...(row.gp ? { role: 'GRANDPARENT' as const } : {}),
      ...(row.warm ? { needsWarmth: true } : {}),
      wheelchair: row.wc,
      mobilityLimited: row.walker && !row.wc,
      incompatibleWith: apartIds,
      rsvp: row.rsvp,
    };
  });
  const unnamedHouseholds = rows.filter((r) => !r.hh).length;

  if (errors.length > 0) return { ...empty, skipped, errors };
  if (guests.length === 0) return { ...empty, skipped, errors: ['No guests to add: every line was a "No" RSVP.'] };
  return { guests, households: households.size + unnamedHouseholds, skipped, errors: [] };
}
