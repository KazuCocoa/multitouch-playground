import assert from "node:assert/strict";
export const title = "Afterglow";
export const score = [
  { name: "Solo", keys: [16], ms: 2000 },
  { name: "A minor", keys: [0, 4, 9], ms: 3000 },
  { name: "F major", keys: [0, 5, 9], ms: 4000, melody: [12, 16, 17, 21, 19, 16] },
  { name: "C major", keys: [0, 4, 7, 12], ms: 5000 },
];
export function performanceActions(layout) {
  assert.equal(layout.chromatic.length, 25, "Select 2 OCT first");
  const sources = Array.from({ length: 4 }, (_, i) => ({
    id: "voice" + i,
    type: "pointer",
    parameters: { pointerType: "touch" },
    actions: [],
  }));
  const pause = (duration = 0) => ({ type: "pause", duration });
  function tick(entries) {
    sources.forEach((s, i) => s.actions.push(entries[i] ?? pause()));
  }
  function wait(ms) {
    tick([pause(ms)]);
  }
  function down(keys) {
    tick(
      keys.map((k) => {
        const { x, y } = layout.chromatic[k];
        return { type: "pointerMove", origin: "viewport", duration: 0, x, y };
      }),
    );
    tick(keys.map(() => ({ type: "pointerDown", button: 0 })));
  }
  function up(keys) {
    tick(keys.map(() => ({ type: "pointerUp", button: 0 })));
  }
  for (const [i, bar] of score.entries()) {
    if (i) wait(500);
    down(bar.keys);
    if (!bar.melody) wait(bar.ms);
    else {
      wait(500);
      for (const key of bar.melody) {
        const treble = [, , , key];
        down(treble);
        wait(350);
        up(treble);
        wait(150);
      }
      wait(500);
    }
    up(bar.keys);
  }
  return sources;
}

export function verify(events, layout) {
  let cursor = 0,
    peak = 0;
  const live = new Map(),
    seen = new Set(),
    holds = [];
  function edge(phase, keys) {
    const remaining = new Set(keys);
    const times = [];
    for (const _ of keys) {
      const e = events[cursor++];
      assert.equal(e?.phase, phase);
      const index = layout.chromatic.findIndex(
        (p) => p.x === e.x && p.y === e.y && p.key === e.key,
      );
      assert(remaining.delete(index), "Unexpected key");
      if (phase === "began") {
        assert(!seen.has(e.id));
        seen.add(e.id);
        live.set(e.id, index);
      } else {
        assert.equal(live.get(e.id), index);
        live.delete(e.id);
      }
      assert.equal(e.active, live.size);
      peak = Math.max(peak, live.size);
      times.push(e.receivedMs);
    }
    return times;
  }
  for (const { name, keys, ms, melody = [] } of score) {
    const start = Math.max(...edge("began", keys));
    for (const k of melody) {
      edge("began", [k]);
      edge("ended", [k]);
    }
    const end = Math.min(...edge("ended", keys));
    holds.push({ name, targetMs: ms, overlapMs: end - start });
  }
  assert.equal(cursor, events.length);
  assert.equal(live.size, 0);
  return {
    contacts: seen.size,
    peak,
    holds,
    receipt: { spanMs: events.at(-1).receivedMs - events[0].receivedMs },
  };
}
