// Three-way merge for JSON columns. `base` is what the writer read, `next` what it wants to store, `current` what is in
// the database now. Only what the writer changed is applied, so another writer's change to a different key survives.
// Plain objects merge key by key; lists and single values are replaced whole (last writer wins on the same key).
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export function mergeJson(base: Obj, next: Obj, current: Obj): Obj {
  const out: Obj = { ...current };
  for (const k of new Set([...Object.keys(base), ...Object.keys(next)])) {
    if (k === "__proto__" || same(base[k], next[k])) continue;
    if (!(k in next) || next[k] === undefined) delete out[k];
    else if (isObj(next[k]) && isObj(current[k])) out[k] = mergeJson(isObj(base[k]) ? (base[k] as Obj) : {}, next[k] as Obj, current[k] as Obj);
    else out[k] = next[k];
  }
  return out;
}
export const parseObj = (s: string | null | undefined): Obj => { try { const v = JSON.parse(s || "{}"); return isObj(v) ? v : {}; } catch { return {}; } };
