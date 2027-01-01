import assert from "node:assert/strict";
// Piano reduction after Pachelbel P.37, Beckmann 1919, pp. 271–274.
// C3 is index 0. The three entries follow one another at two-bar intervals.
export const title = "Canon in D · opening study";
const bass = [2, 9, 11, 6, 7, 2, 7, 9];
const line = [30, 28, 26, 25, 23, 21, 23, 25, 26, 25, 23, 21, 19, 18, 19, 16];
const division = [14, 18, 21, 19, 18, 14, 18, 16, 14, 11, 14, 9, 7, 11, 9, 7];
export const score = Array.from({ length: 32 }, (_, beat) => {
  const keys = [bass[beat % 8]];
  for (let entry = 8; entry <= 24; entry += 8) {
    const i = beat - entry;
    if (i >= 0 && i < line.length) keys.push(line[i]);
  }
  const inner = beat >= 24 ? division.slice((beat - 24) * 2, (beat - 23) * 2) : [];
  return { keys, inner, ms: 720 };
});
// Short closing chord for this excerpt.
score.push({ keys: [2, 14, 21, 30], inner: [], ms: 2160 });
export function performanceActions(board) {
  assert.equal(board.chromatic.length, 37, "Select 3 OCT first");
  const sources = Array.from({ length: 4 }, (_, i) => ({
    type: "pointer",
    id: "piano" + i,
    parameters: { pointerType: "touch" },
    actions: [],
  }));
  const pause = (duration = 0) => ({ type: "pause", duration });
  function tick(items) {
    sources.forEach((s, i) => s.actions.push(items[i] ?? pause()));
  }
  function rest(ms) {
    tick([pause(ms)]);
  }
  function press(keys) {
    tick(
      keys.map((k) => {
        const { x, y } = board.chromatic[k];
        return { type: "pointerMove", duration: 0, origin: "viewport", x, y };
      }),
    );
    tick(keys.map(() => ({ type: "pointerDown", button: 0 })));
  }
  function release(keys) {
    tick(keys.map(() => ({ type: "pointerUp", button: 0 })));
  }
  for (const { keys, inner, ms } of score) {
    if (inner.length) {
      const unison = keys.includes(inner[0]);
      press(unison ? keys : [...keys, inner[0]]);
      rest(295);
      const part = [];
      part[keys.length] = inner[1];
      if (!unison) release(part);
      rest(65);
      press(part);
      rest(295);
      release([...keys, inner[1]]);
      rest(65);
    } else {
      press(keys);
      rest(ms === 720 ? 655 : ms);
      release(keys);
      if (ms === 720) rest(65);
    }
  }
  return sources;
}
// Simultaneous contacts can arrive in different orders on UIKit and Android.
export function verify(events, board) {
  const live = new Map(),
    seen = new Set();
  let cursor = 0;
  function edge(phase, keys) {
    const expected = new Set(keys.map((k) => board.chromatic[k].key));
    for (let i = 0; i < keys.length; i++) {
      const e = events[cursor++];
      assert.equal(e?.phase, phase, "Unexpected touch transition at event " + cursor);
      assert(expected.delete(e.key), "Wrong note at event " + cursor);
      if (phase === "began") {
        assert(!seen.has(e.id));
        seen.add(e.id);
        live.set(e.id, e);
        assert(board.chromatic.some((p) => p.key === e.key && p.x === e.x && p.y === e.y));
      } else {
        const p = live.get(e.id);
        assert(p && p.key === e.key && p.x === e.x && p.y === e.y);
        live.delete(e.id);
      }
      assert.equal(e.active, live.size);
    }
  }
  for (const { keys, inner } of score) {
    edge("began", [...new Set([...keys, ...inner.slice(0, 1)])]);
    if (inner.length) {
      if (!keys.includes(inner[0])) edge("ended", [inner[0]]);
      edge("began", [inner[1]]);
    }
    edge("ended", [...keys, ...inner.slice(1)]);
  }
  assert.equal(cursor, events.length);
  assert.equal(live.size, 0);
  const spanMs = events.at(-1).receivedMs - events[0].receivedMs;
  return {
    contacts: seen.size,
    peak: Math.max(...events.map((e) => e.active)),
    receipt: { spanMs },
    requested: 25200,
  };
}
