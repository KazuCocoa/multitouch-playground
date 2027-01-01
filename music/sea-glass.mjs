// Sea Glass • an original study in 6/8 for three touch sources.
// Each bar is six eighth notes. A dash extends a chord by one eighth.
export const bars = [
  "C4:G4:E5 - E4:B4:G5 A4:C5:B5 - G4:B4:A5",
  "D4:A4:F♯5 - F♯4:C5:E5 G4:B4:D5 - -",
  "E4:B4:G5 - G4:D5:B5 A4:E5:C6 - G4:C5:A5",
  "F4:C5:G5 - E4:A4:E5 D4:A4:F5 - -",
  "D4:A4:E5 F4:A4:F5 A4:C5:G5 B4:D5:A5 - F4:A4:D5",
  "G4:B4:E5 - D4:A4:F♯5 E4:B4:G5 - -",
  "A4:E5:B5 - G4:D5:A5 F♯4:C5:G5 - D4:A4:E5",
  "G4:C5:D5 - G4:B4:D5 E4:A4:C5 - -",
  "C4:G4:E5 - E4:B4:G5 A4:C5:B5 - G4:B4:A5",
  "D4:A4:F♯5 - F♯4:C5:A5 G4:D5:B5 - -",
  "F4:C5:A5 E4:B4:G5 D4:A4:F5 C4:G4:E5 - G4:B4:D5",
  "C4:G4:C5 - E4:B4:G5 G4:E5:C6 - -",
];
export const pitches = "C C♯ D D♯ E F F♯ G G♯ A A♯ B".split(" ");
export const notes = Array.from(
  { length: 25 },
  (_, i) => pitches[i % 12] + (4 + Math.floor(i / 12)),
);
export const score = bars.flatMap((bar, index) => {
  const steps = bar.split(" ");
  if (steps.length !== 6) throw Error("Invalid bar");
  const chords = [];
  for (const step of steps) {
    if (step === "-") {
      chords.at(-1).beats++;
    } else {
      const keys = step.split(":").map((n) => notes.indexOf(n));
      if (keys.length !== 3 || keys.some((k, i) => k < 0 || (i && k <= keys[i - 1])))
        throw Error(step);
      chords.push({ bar: index + 1, keys, beats: 1 });
    }
  }
  return chords;
});
export function performanceActions(layout, eighth = 165) {
  if (layout.chromatic?.length !== 25) throw Error("Select 2 OCT first");
  return [0, 1, 2].map((finger) => ({
    type: "pointer",
    id: "voice" + finger,
    parameters: { pointerType: "touch" },
    actions: score.flatMap(({ keys, beats }, i) => {
      const { x, y } = layout.chromatic[keys[finger]];
      const duration = beats * eighth;
      const hold = Math.min(250, duration - 50);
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
