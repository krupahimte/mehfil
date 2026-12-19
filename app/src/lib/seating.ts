// The ONLY door from the browser into shared/seating (DECISION #48, #21.2): the independent validator, its config and
// the types. Imported file by file on purpose: shared/seating/src/index.ts also defines solve(), and the solver stays
// in Lambda. test/bundle.test.ts fails if solver code ever reaches the browser bundle.
export { validate } from '../../../shared/seating/src/validator.js';
export { DEFAULT_CONFIG, resolveConfig, type SolverConfig } from '../../../shared/seating/src/config.js';
export * from '../../../shared/seating/src/types.js';
