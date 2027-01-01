import * as afterglow from "./afterglow.mjs";
import * as extended from "./canon-long.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { performanceActions, score, verify } from "./canon.mjs";
import { pitches } from "./keyboard.mjs";

const board = {
  chromatic: Array.from({ length: 37 }, (_, x) => ({
    x,
    y: 100,
    key: pitches[x % 12] + (3 + Math.floor(x / 12)),
  })),
};

test("Canon needs C3–C6 and packs four synchronized touch sources", () => {
  assert.throws(() => performanceActions({ chromatic: board.chromatic.slice(12) }));
  assert.equal(score.length, 33);
  const sources = performanceActions(board);
  assert.equal(sources.length, 4);
  assert.equal(new Set(sources.map((s) => s.actions.length)).size, 1);
  assert.equal(
    sources[0].actions.reduce((sum, a) => sum + (a.duration ?? 0), 0),
    25200,
  );
});

test("Canon keeps held voices through each subdivision and shares unison keys", () => {
  checkPerformance([performanceActions(board)], verify, 90);
});

test("Extended Canon releases every key at batch boundaries", () => {
  const groups = extended.batches(board);
  assert.equal(groups.length, 8);
  checkPerformance(groups, extended.verify, 468);
});

test("Afterglow holds three notes through six treble taps", () => {
  const keyboard = { chromatic: board.chromatic.slice(12).map((p, x) => ({ ...p, x })) };
  const actions = afterglow.performanceActions(keyboard);
  const result = checkPerformance([actions], afterglow.verify, 17, keyboard);
  assert.deepEqual(
    result.holds.map((h) => h.overlapMs),
    [2000, 3000, 4000, 5000],
  );
  assert.equal(result.receipt.spanMs, 15500);
});
function checkPerformance(groups, check, expectedCount, layout = board) {
  let ms = 0;
  const live = new Map(),
    events = [];
  let id = 0;
  for (const sources of groups) {
    for (let tick = 0; tick < sources[0].actions.length; tick++) {
      for (const s of [...sources].reverse()) {
        const a = s.actions[tick];
        if (a.type === "pointerMove") {
          assert(!live.has(s));
          s.position = layout.chromatic[a.x];
        }
        if (a.type === "pointerDown") {
          assert(!live.has(s));
          assert(![...live.values()].some((v) => v.key === s.position.key));
          live.set(s, { ...s.position, id: ++id });
          events.push({ ...live.get(s), phase: "began", active: live.size, receivedMs: ms });
        }
        if (a.type === "pointerUp") {
          const contact = live.get(s);
          assert(live.delete(s));
          events.push({ ...contact, phase: "ended", active: live.size, receivedMs: ms });
        }
      }
      ms += Math.max(...sources.map((s) => s.actions[tick].duration ?? 0));
    }
    assert.equal(live.size, 0);
  }
  const result = check(events, layout);
  assert.equal(result.contacts, expectedCount);
  assert.equal(result.peak, 4);
  assert.throws(() => check(events.slice(0, -1), layout));
  return result;
}

test("Continuous Canon preserves all aligned ticks in one request", () => {
  const groups = extended.batches(board, true);
  assert.equal(groups.length, 1);
  const [sources] = groups;
  const split = extended.batches(board);
  for (const [i, source] of sources.entries())
    assert.deepEqual(
      source.actions,
      split.flatMap((group) => group[i].actions),
    );
  assert.equal(
    sources[0].actions.reduce((ms, a) => ms + (a.duration ?? 0), 0),
    84380,
  );
  checkPerformance(groups, extended.verify, 468);
});
