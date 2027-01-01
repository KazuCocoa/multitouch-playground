import { test } from "node:test";
import assert from "node:assert/strict";
import { notes, performanceActions, score } from "./sea-glass.mjs";
import { timeline, verifyContacts } from "./verify.mjs";

test("the original study uses 25-key coordinates and 43 inter-chord pauses", () => {
  const board = { chromatic: notes.map((_, x) => ({ x, y: 10 })) };
  const actions = performanceActions(board);
  assert.equal(score.length, 44);
  assert.equal(actions.length, 3);
  for (const [finger, source] of actions.entries()) {
    const moves = source.actions.filter((a) => a.type === "pointerMove");
    assert.deepEqual(
      moves.map((a) => a.x),
      score.map((c) => c.keys[finger]),
    );
    const pauses = source.actions.filter((a) => a.type === "pause");
    assert.equal(pauses.length, 87);
    assert.equal(
      pauses.reduce((ms, a) => ms + a.duration, 0),
      11635,
    );
    assert.equal(source.actions.at(-1).type, "pointerUp");
  }
  assert.throws(() => performanceActions({ chromatic: board.chromatic.slice(0, 13) }), /2 OCT/);
});

test("the clock separates a collapsed rest from a longer hold", () => {
  assert.deepEqual(timeline([0, 115, 115, 365, 445, 560], 1), {
    spanMs: 560,
    chordsMs: 480,
    restsMs: 80,
    zeroRests: 1,
  });
});

test("the log must match the score even when fingers arrive in a different order", () => {
  const events = [
    { phase: "began", active: 1, key: "F♯5", id: 7 },
    { phase: "began", active: 2, key: "C4", id: 3 },
    { phase: "ended", active: 1, key: "C4", id: 3 },
    { phase: "ended", active: 0, key: "F♯5", id: 7 },
  ];
  assert.equal(verifyContacts(events, [[0, 18]]), 2);
  assert.throws(() => verifyContacts(events, [[0, 17]]), /Unexpected notes/);
  assert.throws(() => verifyContacts(events.slice(0, -1), [[0, 18]]));
  assert.throws(
    () =>
      verifyContacts(
        [...events, ...events],
        [
          [0, 18],
          [0, 18],
        ],
      ),
    /Reused/,
  );
  events[3].phase = "cancelled";
  assert.throws(() => verifyContacts(events, [[0, 18]]), /Missing paired release/);
});

test("the Brahms study repeats eight bars with four distinct notes at each onset", async () => {
  const piece = await import("./brahms.mjs");
  const board = { chromatic: notes.map((_, x) => ({ x, y: 10 })) };
  const sources = piece.performanceActions(board);
  assert.equal(sources.length, 4);
  assert.equal(piece.score.length, 68);
  for (const { keys } of piece.score) {
    assert.equal(new Set(keys).size, 4);
    assert(keys.every((k) => notes[k]));
  }
  for (const [i, source] of sources.entries()) {
    const moves = source.actions.filter((a) => a.type === "pointerMove");
    assert.deepEqual(
      moves.map((a) => a.x),
      piece.score.map((c) => c.keys[i]),
    );
    assert.equal(
      source.actions.reduce((t, a) => t + (a.duration ?? 0), 0),
      15945,
    );
  }
});
