import assert from "node:assert/strict";

// Bessel plate 4849, p.159, rehearsal 156, bars 7–14.
// Move the treble line up an octave and replace the bass with a sustained Am.
export const title = "Flight of the Bumblebee";
export const left = [0, 4, 9];
// Each number is a semitone offset from C4. Accidentals carry within the bar.
const bars = [
  [16, 15, 14, 13, 12, 17, 16, 15],
  [16, 15, 14, 13, 12, 13, 14, 15],
  [16, 15, 14, 13, 12, 17, 16, 15],
  [16, 15, 14, 13, 12, 13, 14, 15],
  [16, 15, 14, 13, 14, 13, 12, 11],
  [12, 13, 14, 15, 16, 17, 16, 15],
  [16, 15, 14, 13, 14, 13, 12, 11],
  [12, 13, 14, 15, 16, 18, 19, 20],
];
export const score = [...bars, ...bars].flat();
export const step = 100,
  hold = 60,
  lead = 200,
  tail = 200;
export function performanceActions(board) {
  assert.equal(board.chromatic.length, 25);
  const sources = ["bass1", "bass2", "bass3", "melody"].map((id) => ({
    type: "pointer",
    id,
    parameters: { pointerType: "touch" },
    actions: [],
  }));
  // W3C ticks share the longest duration. Only the melody needs an explicit wait.
  const pause = (duration) =>
    duration === undefined ? { type: "pause" } : { type: "pause", duration };
  const move = (k) => {
    const { x, y } = board.chromatic[k];
    return { type: "pointerMove", origin: "viewport", duration: 0, x, y };
  };
  const down = { type: "pointerDown", button: 0 },
    up = { type: "pointerUp", button: 0 };
  function tick(melody, bass = left.map(() => pause())) {
    sources.forEach((s, i) => s.actions.push(i === left.length ? melody : bass[i]));
  }
  tick(pause(), left.map(move));
  tick(
    pause(),
    left.map(() => down),
  );
  tick(pause(lead));
  score.forEach((k, i) => {
    tick(move(k));
    tick(down);
    tick(pause(hold));
    tick(up);
    const gap = i === score.length - 1 ? tail : step - hold;
    tick(pause(gap));
  });
  tick(
    pause(),
    left.map(() => up),
  );
  return sources;
}
export function verify(events, board) {
  const keys = board.chromatic;
  // IDs must stay live continuously. Replaying the same pitches is insufficient.
  const active = new Map(),
    seen = new Set(),
    downs = [],
    ups = [],
    bass = [],
    lifts = [];
  let moves = 0;
  for (const e of events) {
    assert(Number.isInteger(e.id) && Number.isFinite(e.receivedMs) && Number.isFinite(e.t));
    const live = active.get(e.id);
    if (e.phase === "began") {
      assert(!seen.has(e.id), "contact ID reused");
      seen.add(e.id);
      const k = keys.findIndex((p) => p.key === e.key);
      assert(k >= 0 && keys[k].x === e.x && keys[k].y === e.y, "wrong key or coordinate");
      if (left.includes(k)) {
        assert.equal(downs.length, 0, "bass restarted");
        bass.push(e);
      } else {
        assert.equal(active.size, 3);
        assert.equal(k, score[downs.length], "wrong melody");
        assert.equal(lifts.length, 0);
        downs.push(e);
      }
      active.set(e.id, e.key);
    } else {
      assert.equal(live, e.key, "key changed");
      if (e.phase === "moved") moves++;
      else {
        assert.equal(e.phase, "ended");
        if (bass.some((b) => b.id === e.id)) {
          assert.equal(ups.length, score.length, "early bass release");
          lifts.push(e);
        } else {
          assert.equal(downs.at(-1).id, e.id);
          assert.equal(active.size, 4);
          ups.push(e);
        }
        active.delete(e.id);
      }
    }
    assert.equal(active.size, e.active);
  }
  assert.deepEqual(bass.map((e) => e.key).sort(), left.map((k) => keys[k].key).sort());
  assert.equal(ups.length, score.length);
  assert.equal(active.size, 0);
  function timing(time) {
    for (let i = 1; i < events.length; i++)
      assert(time(events[i]) >= time(events[i - 1]), "clock moved backwards");
    const onset = downs.map(time);
    const intervals = onset.slice(1).map((v, i) => v - onset[i]);
    const holds = ups.map((u, i) => time(u) - onset[i]);
    const gaps = onset.slice(1).map((v, i) => v - time(ups[i]));
    const errors = intervals.map((v) => Math.abs(v - step)).sort((a, b) => a - b);
    return {
      spanMs: time(lifts.at(-1)) - time(bass[0]),
      shared: time(lifts[0]) - time(bass[2]),
      melodySpan: onset.at(-1) - onset[0],
      hits: errors.filter((v) => v <= 5).length,
      p95: errors[Math.ceil(0.95 * errors.length) - 1],
      median: [...intervals].sort((a, b) => a - b)[Math.floor(intervals.length / 2)],
      minHold: Math.min(...holds),
      minRest: Math.min(...gaps),
      intervals,
      holds,
      gaps,
    };
  }
  return {
    notes: ups.length,
    leftIds: bass.map((e) => e.id),
    moves,
    requestedMs: lead + step * (score.length - 1) + hold + tail,
    event: timing((e) => Math.round(e.t * 1000)),
    receipt: timing((e) => e.receivedMs),
  };
}
