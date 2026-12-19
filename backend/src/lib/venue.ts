// The standard hall every new wedding gets (DECISION #50.1): the 42 tables of the OFFICIAL-400 fixture.
// Imported as JSON so esbuild bundles it into the Lambda; no file is read at runtime.
// (Only `tables` is used; a venue form for a family's own hall was passed over, +1.5 h.)

import official from '../../../shared/seating/fixtures/official-400.json' with { type: 'json' };
import type { VenueTable } from './seating.js';

export const HALL_TABLES: readonly VenueTable[] = (official.tables as unknown as VenueTable[]).map((t) => ({ ...t }));
