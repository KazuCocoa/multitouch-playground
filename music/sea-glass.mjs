import { notes, chordActions } from "./keyboard.mjs";
export { notes, pitches } from "./keyboard.mjs";
export const title = "Sea Glass";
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
  return chordActions(layout, score, eighth, 50);
}
