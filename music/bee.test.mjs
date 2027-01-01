import assert from "node:assert/strict";
import { test } from "node:test";
import { performanceActions, score, left, verify } from "./bee.mjs";
import { notes } from "./keyboard.mjs";
const board = { chromatic: notes.map((key, x) => ({ x, y: 10, key })) };
test("the full score fits one 64 KiB Android request with shared W3C tick durations", () => {
  const actions = performanceActions(board);
  assert.equal(actions.length, 4);
  assert(Buffer.byteLength(JSON.stringify({ actions })) < 65536);
  assert.equal(score.length, 128);
  const count = actions[3].actions.length;
  for (const source of actions) assert.equal(source.actions.length, count);
  const durations = actions[3].actions.map((_, i) =>
    Math.max(...actions.map((s) => s.actions[i].duration ?? 0)),
  );
  assert.equal(
    durations.reduce((a, b) => a + b),
    13160,
  );
  for (const source of actions.slice(0, 3))
    assert.deepEqual(
      source.actions.filter((a) => a.type !== "pause").map((a) => a.type),
      ["pointerMove", "pointerDown", "pointerUp"],
    );
});
function simulate() {
  const events = [];
  let active = 0;
  function add(id, k, time, phase) {
    active += phase === "began" ? 1 : -1;
    events.push({ ...board.chromatic[k], id, t: time / 1000, receivedMs: time, active, phase });
  }
  left.forEach((k, i) => add(i + 1, k, 0, "began"));
  score.forEach((k, i) => {
    add(i + 4, k, 200 + i * 100, "began");
    add(i + 4, k, 260 + i * 100, "ended");
  });
  left.forEach((k, i) => add(i + 1, k, 13160, "ended"));
  return events;
}
test("three sustained contacts surround all 128 independent notes", () => {
  const s = verify(simulate(), board);
  assert.equal(s.receipt.hits, 127);
  assert.equal(s.receipt.shared, 13160);
  assert.equal(s.receipt.minRest, 40);
});
test("reject a bass retrigger, cancellation, wrong pitch and missing final lift", () => {
  const events = simulate();
  const early = { ...events.at(-3), active: 2 };
  assert.throws(
    () => verify([...events.slice(0, 5), early, events[0], ...events.slice(5)], board),
    /early bass/,
  );
  assert.throws(() => verify(events.slice(0, -1), board));
  events[3].phase = "cancelled";
  assert.throws(() => verify(events, board));
  events[3] = { ...simulate()[3], ...board.chromatic[15] };
  assert.throws(() => verify(events, board), /wrong melody/);
});
