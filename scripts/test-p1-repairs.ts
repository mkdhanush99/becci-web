// Unit tests for the audit's P1 repairs. Run: npm run test:p1-repairs
import { test } from "node:test";
import assert from "node:assert/strict";
import { mergeJson, parseObj } from "../src/lib/json-merge";
import { clientIp } from "../src/lib/client-ip";

test("merge: changes to different keys both survive", () => {
  assert.deepEqual(mergeJson({ a: 1 }, { a: 1, kyb: { ok: true } }, { a: 1, bdp: { saved: [1] } }), { a: 1, kyb: { ok: true }, bdp: { saved: [1] } });
  assert.deepEqual(mergeJson({ bdp: { x: 1 } }, { bdp: { x: 1, y: 2 } }, { bdp: { x: 1, z: 3 } }), { bdp: { x: 1, y: 2, z: 3 } });
});
test("merge: untouched old values never overwrite newer ones; deletions are kept", () => {
  assert.deepEqual(mergeJson({ a: 1, b: 1 }, { a: 1, b: 2 }, { a: 9, b: 1 }), { a: 9, b: 2 });
  assert.deepEqual(mergeJson({ kyc: 1, a: 1 }, { a: 1 }, { kyc: 1, a: 1, c: 3 }), { a: 1, c: 3 });
  assert.deepEqual(mergeJson({ l: [1] }, { l: [1, 2] }, { l: [1] }), { l: [1, 2] });
});
test("merge: damaged JSON counts as empty and __proto__ is ignored", () => {
  assert.deepEqual(parseObj("{bad"), {}); assert.deepEqual(parseObj("[1]"), {}); assert.deepEqual(parseObj(null), {});
  mergeJson({}, JSON.parse('{"__proto__":{"x":1}}'), {});
  assert.equal(({} as Record<string, unknown>).x, undefined);
});
test("clientIp: with trusted hops set, entries the caller adds on the left are ignored", () => {
  const h = (v: string | null) => ({ get: () => v });
  assert.equal(clientIp(h("6.6.6.6, 1.2.3.4"), 1), "1.2.3.4");
  assert.equal(clientIp(h("6.6.6.6, 7.7.7.7, 1.2.3.4, 10.0.0.1"), 2), "1.2.3.4");
  assert.equal(clientIp(h("1.2.3.4"), 2), "1.2.3.4");
  assert.equal(clientIp(h("1.2.3.4, 10.0.0.1"), NaN), "1.2.3.4");
  assert.equal(clientIp(h(null), 1), "local");
});
