// DECISION #63 (gap "typing"): a pasted guest list becomes guests the server accepts, or line-by-line problems.
import { describe, expect, it } from 'vitest';
import { parseGuestList } from '../src/lib/importList';
import type { Guest } from '../src/lib/seating';

const existing: Guest[] = [{ guestId: 'G0001', name: 'Ramesh Verma', householdId: 'H1', side: 'GROOM', wheelchair: false, mobilityLimited: false, incompatibleWith: [], rsvp: 'CONFIRMED' }];

describe('paste a guest list', () => {
  it('a spreadsheet paste (tabs): households grouped, flags read, feuds resolved in the list and against existing guests', () => {
    const text = [
      'Name\tHousehold\tSide\tAge\tRSVP\tGrandparent\tWheelchair\tKeep apart from',
      'Asha Rao\tRao\tBride\t72\tYes\tyes\t\t',
      'Vikram Rao\tRao\tBride\t45\t\t\t\tSunil Gill',
      'Sunil Gill\t\tGroom\t50\tMaybe\t\tyes\tRamesh Verma',
      'Neha Kulkarni\t\tBoth\t\tNo\t\t\t',
    ].join('\n');
    const r = parseGuestList(text, existing);
    expect(r.errors).toEqual([]);
    expect(r.guests.map((g) => g.name)).toEqual(['Asha Rao', 'Vikram Rao', 'Sunil Gill']);
    expect(r.skipped).toBe(1);
    expect(r.households).toBe(2);
    const [asha, vikram, sunil] = r.guests as [Guest, Guest, Guest];
    expect(asha.householdId).toBe(vikram.householdId);
    expect(sunil.householdId).not.toBe(asha.householdId);
    expect(asha).toMatchObject({ side: 'BRIDE', age: 72, role: 'GRANDPARENT', rsvp: 'CONFIRMED' });
    expect(sunil).toMatchObject({ side: 'GROOM', wheelchair: true, rsvp: 'PENDING' });
    expect(vikram.incompatibleWith).toEqual([sunil.guestId]);
    expect(sunil.incompatibleWith).toEqual(['G0001']);
    for (const g of r.guests) expect(g.guestId).toMatch(/^[A-Za-z0-9_-]{1,64}$/); // the server's id rule
  });

  it('CSV text with quoted commas, a byte-order mark and Windows line ends', () => {
    const r = parseGuestList('\uFEFFName,Family,Side\r\n"Rao, Asha",Rao,Groom\r\n', []);
    expect(r.errors).toEqual([]);
    expect(r.guests[0]).toMatchObject({ name: 'Rao, Asha', side: 'GROOM' });
  });

  it('problems come back line by line and nothing is half-imported', () => {
    const text = ['Name,Side,Age,RSVP,Keep apart from', 'Asha Rao,Bride,200,Yes,', ',Bride,,Yes,', 'Asha Rao,Martian,,Yes,', 'Dev Shah,Groom,,Perhaps,Nobody Known', 'Ramesh Verma,Groom,,Yes,'].join('\n');
    const r = parseGuestList(text, existing);
    expect(r.guests).toEqual([]);
    expect(r.errors).toEqual([
      'Line 2 (Asha Rao): age "200" should be a whole number from 0 to 120.',
      'Line 3: no name.',
      'Line 4 (Asha Rao): side "Martian" should be Bride, Groom or Both.',
      'Line 5 (Dev Shah): RSVP "Perhaps" should be Yes, Maybe or No.',
      'Line 6: "Ramesh Verma" is already a guest at this wedding.',
    ]);
  });

  it('needs a header row with a Name column', () => {
    expect(parseGuestList('Asha Rao\tBride', []).errors[0]).toMatch(/header row with a "Name" column/);
    expect(parseGuestList('   \n', []).errors).toEqual(['Paste your list first.']);
  });

  it('two people with the same name, and a feud with an unknown name, are reported', () => {
    const r = parseGuestList('Name,Keep apart from\nRavi Shah,\nRavi Shah,\nAnil Das,Ravi Sha', []);
    expect(r.errors).toEqual(['Line 3: "Ravi Shah" appears twice in the list. Add something to tell them apart (a middle name or "Jr").', 'Line 4 (Anil Das): "keep apart from Ravi Sha" doesn\'t match any guest\'s name.']);
  });
});

describe('the downloadable template (#65 G3)', () => {
  it('reads back cleanly: three guests, two households, the feud resolved', async () => {
    const { TEMPLATE_ROWS } = await import('../src/components/AddGuide');
    const r = parseGuestList(TEMPLATE_ROWS.map((row) => row.join(',')).join('\r\n'), []);
    expect(r.errors).toEqual([]);
    expect(r.guests.map((g) => g.name)).toEqual(['Asha Rao', 'Vikram Rao', 'Sunil Gill']);
    expect(r.households).toBe(2);
    expect(r.guests[1]!.incompatibleWith).toEqual([r.guests[2]!.guestId]);
  });
});
