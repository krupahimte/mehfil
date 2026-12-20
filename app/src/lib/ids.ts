// Browser-made ids for new guests and households (DECISION #50.2): short and random, so a "keep apart from" can point
// at someone added in the same submission. The server checks the format (^[A-Za-z0-9_-]{1,64}$) and duplicates.
const ALPHABET = 'abcdefghijkmnpqrstuvwxyz23456789';

function token(n: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(n));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

export const newGuestId = (): string => `G-${token(8)}`;
export const newHouseholdId = (): string => `H-${token(8)}`;
