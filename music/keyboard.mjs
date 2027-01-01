export const pitches = "C C♯ D D♯ E F F♯ G G♯ A A♯ B".split(" ");
export const notes = Array.from(
  { length: 25 },
  (_, i) => pitches[i % 12] + (4 + Math.floor(i / 12)),
);
export function chordActions(layout, score, stepMs, restMs) {
  if (layout.chromatic?.length !== 25) throw Error("Select 2 OCT first");
  return score[0].keys.map((_, finger) => ({
    type: "pointer",
    id: "voice" + finger,
    parameters: { pointerType: "touch" },
    actions: score.flatMap(({ keys, beats }, i) => {
      const { x, y } = layout.chromatic[keys[finger]];
      const duration = beats * stepMs;
      const hold = Math.min(250, duration - restMs);
      return [
        { type: "pointerMove", origin: "viewport", duration: 0, x, y },
        { type: "pointerDown", button: 0 },
        { type: "pause", duration: hold },
        { type: "pointerUp", button: 0 },
        ...(i === score.length - 1 ? [] : [{ type: "pause", duration: duration - hold }]),
      ];
    }),
  }));
}
