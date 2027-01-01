import { score as opening } from "./canon.mjs";
import assert from "node:assert/strict";
export const title = "Canon in D · extended piano study";
// The opening follows the Beckmann 1919 score. Original variations follow.
// Each column is a chord over one of the eight repeating bass notes.
const bass = [2, 9, 11, 6, 7, 2, 7, 9];
const tenor = [14, 13, 14, 13, 11, 14, 11, 13];
const middle = [18, 16, 18, 18, 19, 18, 19, 16];
const fifth = [21, 21, 23, 21, 23, 21, 23, 21];
const high = [26, 25, 26, 25, 26, 26, 26, 28];
const top = [30, 28, 30, 30, 31, 30, 31, 28];
const tune = [30, 28, 26, 25, 23, 21, 23, 25, 26, 25, 23, 21, 19, 18, 19, 16];
export const score = opening.slice(0, 32);
for (let cycle = 0; cycle < 10; cycle++) {
  for (let j = 0; j < 8; j++) {
    const b = bass[j],
      m = middle[j],
      f = fifth[j],
      h = high[j],
      t = top[j],
      n = tenor[j];
    const lead = tune[(cycle % 2) * 8 + j];
    const next = tune[((cycle % 2) * 8 + j + 1) % 16];
    const [keys, inner] = [
      [
        [b, lead],
        [n, m],
      ],
      [
        [b, lead],
        [m, f],
      ],
      [
        [b, n],
        [m, f, h, f],
      ],
      [
        [b, n],
        [t, h, f, m],
      ],
      [
        [b, m],
        [lead, next],
      ],
      [
        [b, n],
        [f, h, t, h],
      ],
      [
        [b, m],
        [h, f, h, t],
      ],
      [[b], [n, m, f, h]],
      [
        [b, m],
        [lead, j % 2 ? h : f],
      ],
      [[b, n, lead], []],
    ][cycle];
    // Let the moving voice play any shared pitches once.
    const held = Array.from(new Set(keys)).filter((k) => !inner.includes(k));
    score.push({ keys: held, inner, ms: cycle === 9 ? 750 + j * 25 : 720 });
  }
}
score.push({ keys: [2, 14, 21, 30], inner: [], ms: 2800 });
export function batches(board, continuous = false) {
  assert.equal(board.chromatic.length, 37);
  const output = [];
  // Bound JSON size. Commands end only at a rest with all fingers up.
  for (let first = 0; first < score.length; first += 16) {
    const sources = Array.from({ length: 4 }, (_, i) => ({
      type: "pointer",
      id: "voice" + i,
      parameters: { pointerType: "touch" },
      actions: [],
    }));
    const pause = (duration = 0) => ({ type: "pause", duration });
    const tick = (a) => sources.forEach((s, i) => s.actions.push(a[i] ?? pause()));
    const wait = (ms) => tick([pause(ms)]);
    function press(keys) {
      tick(
        keys.map((k) => {
          const { x, y } = board.chromatic[k];
          return { type: "pointerMove", duration: 0, origin: "viewport", x, y };
        }),
      );
      tick(keys.map(() => ({ type: "pointerDown", button: 0 })));
    }
    const lift = (keys) => tick(keys.map(() => ({ type: "pointerUp", button: 0 })));
    for (const { keys, inner, ms } of score.slice(first, first + 16)) {
      const segments = Math.max(1, inner.length),
        gap = segments === 4 ? 45 : 65;
      for (let i = 0; i < segments; i++) {
        const melody = [];
        if (inner.length && !keys.includes(inner[i])) melody[keys.length] = inner[i];
        const group = [...keys, ...(melody.length ? [inner[i]] : [])];
        if (!i) press(group);
        else if (melody.length) press(melody);
        wait(ms / segments - (ms === 2800 ? 0 : gap));
        if (i === segments - 1) lift(group);
        else if (melody.length) lift(melody);
        if (ms !== 2800) wait(gap);
      }
    }
    assert(Buffer.byteLength(JSON.stringify({ actions: sources })) < 65536);
    output.push(sources);
  }
  if (!continuous) return output;
  // Concatenate by source so every pause keeps its original W3C tick.
  return [
    output[0].map((source, i) => ({
      ...source,
      actions: output.flatMap((group) => group[i].actions),
    })),
  ];
}
export function verify(events, board) {
  const live = new Map(),
    seen = new Set();
  let cursor = 0;
  function edge(phase, keys) {
    const expected = new Set(keys);
    for (let i = 0; i < keys.length; i++) {
      const e = events[cursor++];
      assert.equal(e?.phase, phase);
      const k = board.chromatic.findIndex((p) => p.key === e.key && p.x === e.x && p.y === e.y);
      assert(expected.delete(k), "Wrong key at " + cursor);
      if (phase === "began") {
        assert(!seen.has(e.id));
        seen.add(e.id);
        live.set(e.id, k);
      } else {
        assert.equal(live.get(e.id), k);
        live.delete(e.id);
      }
      assert.equal(e.active, live.size);
    }
  }
  for (const { keys, inner } of score) {
    edge("began", [...new Set([...keys, ...inner.slice(0, 1)])]);
    for (let i = 1; i < inner.length; i++) {
      if (!keys.includes(inner[i - 1])) edge("ended", [inner[i - 1]]);
      if (!keys.includes(inner[i])) edge("began", [inner[i]]);
    }
    edge("ended", [...new Set([...keys, ...inner.slice(-1)])]);
  }
  assert.equal(cursor, events.length);
  assert.equal(live.size, 0);
  return {
    contacts: seen.size,
    peak: Math.max(...events.map((e) => e.active)),
    receipt: { spanMs: events.at(-1).receivedMs - events[0].receivedMs },
    requested: score.reduce((n, s) => n + s.ms, 0),
  };
}
