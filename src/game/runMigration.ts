/**
 * Brings a saved run document written by an older build up to the current layout, in memory.
 * Pure TypeScript over untrusted JSON: it never touches storage and never validates. Opening a
 * saved run doesn't write the upgrade back; the run's next action saves it as the current version.
 *
 * Upgrades are a chain of steps, each from one (schema, rulesVersion) pair to the next. A step only
 * adds what the new version needs and keeps the run's identity (`runId`, `revision`), run, bag, best
 * and terminal outcome as they were, so a document that was corrupt before is still corrupt after,
 * and the store's stale checks keep working across the upgrade. A pair with no step is left alone
 * (and then reads as unsupported).
 *
 * To change what a saved document means: bump `SCHEMA_VERSION` and/or `RULES_VERSION` in
 * `runSnapshot.ts` and append one step here.
 */
export type RawDoc = Record<string, unknown>;

interface Step {
  from: { schema: number; rulesVersion: number };
  to: { schema: number; rulesVersion: number };
  /** Returns a new document with this step's field changes; never changes its input. `upgradeDoc` stamps `to`. */
  apply(doc: RawDoc): RawDoc;
}

const isRecord = (v: unknown): v is RawDoc => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * 1/1 to 2/2: every run so far lives in its difficulty's slot and draws from a bag, so it gains
 * `mode` (its difficulty) and `rules.draw` (the bag). A `rules` that isn't an object is left as it
 * was, so the validator still rejects it.
 */
const v1ToV2: Step = {
  from: { schema: 1, rulesVersion: 1 },
  to: { schema: 2, rulesVersion: 2 },
  apply: (doc) => ({
    ...doc,
    mode: doc.difficulty,
    ...(isRecord(doc.rules) ? { rules: { ...doc.rules, draw: { kind: 'bag' } } } : {}),
  }),
};

/**
 * 2/2 to 2/3: older runs never won lives back on a solve, so their saved rules say so
 * (`livesBackOnSolve: 0`). Everything else, chips visibility included, stays as it was saved.
 */
const v2ToRules3: Step = {
  from: { schema: 2, rulesVersion: 2 },
  to: { schema: 2, rulesVersion: 3 },
  apply: (doc) => {
    const rules = doc.rules;
    if (!isRecord(rules) || !isRecord(rules.config)) return doc;
    return { ...doc, rules: { ...rules, config: { ...rules.config, livesBackOnSolve: 0 } } };
  },
};

/**
 * 2/3 to 2/4: rules 4 added Adventure's `adaptive` later rule. No field changes: a run keeps the draw it was
 * saved with, so one on the schedule stays on it.
 */
const v3ToRules4: Step = {
  from: { schema: 2, rulesVersion: 3 },
  to: { schema: 2, rulesVersion: 4 },
  apply: (doc) => doc,
};

export const MIGRATION_STEPS: readonly Step[] = [v1ToV2, v2ToRules3, v3ToRules4];

/** Upgrades a document through every step that applies, in order. Anything else comes back as it was. */
export function upgradeDoc(data: RawDoc): RawDoc {
  let doc = data;
  for (const step of MIGRATION_STEPS) {
    if (doc.schema === step.from.schema && doc.rulesVersion === step.from.rulesVersion) {
      doc = { ...step.apply(doc), schema: step.to.schema, rulesVersion: step.to.rulesVersion };
    }
  }
  return doc;
}
