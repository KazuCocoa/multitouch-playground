import assert from "node:assert/strict";
import { notes } from "./keyboard.mjs";

// Lower-octave labels in the original benchmark omit the octave except for C.
const label = (k) => (k > 0 && k < 12 ? notes[k].slice(0, -1) : notes[k]);

export function verifyContacts(events, chords) {
  const ids = new Set();
  let offset = 0;
  for (const keys of chords) {
    const down = events.slice(offset, offset + keys.length);
    offset += keys.length;
    const up = events.slice(offset, offset + keys.length);
    offset += keys.length;
    assert.deepEqual(down.map((e) => e.key).sort(), keys.map(label).sort(), "Unexpected notes");
    assert.deepEqual(
      up.map((e) => e.active),
      keys.map((_, i) => keys.length - i - 1),
    );
    down.forEach((e, i) => {
      assert.equal(e.phase, "began");
      assert.equal(e.active, i + 1);
      assert(!ids.has(e.id), "Reused contact ID");
      ids.add(e.id);
      assert(
        up.some((u) => u.phase === "ended" && u.id === e.id && u.key === e.key),
        "Missing paired release",
      );
    });
  }
  assert.equal(events.length, offset, "Unexpected extra events");
  return ids.size;
}

// Each span consists of chord windows (first down to last up) and silent
// intervals (last up to next first down). These are touch times, not audio.
export function timeline(times, fingers) {
  let chordsMs = 0,
    restsMs = 0,
    zeroRests = 0;
  const stride = fingers * 2;
  for (let i = 0; i < times.length; i += stride) {
    const end = times[i + stride - 1];
    chordsMs += end - times[i];
    if (i + stride < times.length) {
      const gap = times[i + stride] - end;
      restsMs += gap;
      if (gap === 0) zeroRests++;
    }
  }
  return { spanMs: chordsMs + restsMs, chordsMs, restsMs, zeroRests };
}

export function summarize(events, actions, score) {
  const contacts = verifyContacts(
    events,
    score.map((c) => c.keys),
  );
  const pauses = actions[0].actions.filter((a) => a.type === "pause");
  const requestedMs = pauses.reduce((sum, a) => sum + a.duration, 0);
  const event = timeline(
    events.map((e) => Math.round(e.t * 1000)),
    actions.length,
  );
  const receipt = events.every((e) => Number.isFinite(e.receivedMs))
    ? timeline(
        events.map((e) => e.receivedMs),
        actions.length,
      )
    : null;
  return {
    chords: score.length,
    contacts,
    events: events.length,
    requestedMs,
    event,
    receipt,
  };
}
