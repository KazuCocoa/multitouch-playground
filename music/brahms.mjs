// J. Brahms, Hungarian Dance No. 5, opening eight measures.
// Source: Brahms–Moszkowski, Augener 1911, p. 22. Two-octave study
// transposed to A minor. Rearticulate the tune above moving inner voices.
// Two players share the register, each taking two notes per attack.
import { notes, chordActions } from "./keyboard.mjs";
export const title = "Hungarian Dance No. 5";
// Semitones from C4. Rotate the accompaniment below the melody on each pass.
const A = [0, 4, 9],
  E = [2, 4, 8],
  D = [2, 5, 9];
const bars = [
  [
    [16, 3, A],
    [21, 1, A],
    [21, 2, A],
    [21, 2, A],
  ],
  [
    [24, 3, A],
    [21, 1, A],
    [21, 2, A],
    [21, 2, A],
  ],
  [
    [20, 4, E],
    [20, 2, E],
    [21, 1, E],
    [23, 1, E],
  ],
  [
    [21, 2, A],
    [21, 2, A],
    [21, 2, A],
    [21, 2, A],
  ],
  [
    [17, 4, D],
    [17, 2, D],
    [19, 1, D],
    [21, 1, D],
  ],
  [
    [16, 2, A],
    [16, 2, A],
    [16, 2, A],
    [16, 2, A],
  ],
  [
    [14, 1, E],
    [12, 1, E],
    [12, 1, E],
    [11, 1, E],
    [11, 3, E],
    [16, 1, E],
  ],
  [
    [9, 2, A],
    [12, 2, A],
    [16, 2, A],
    [21, 2, A],
  ],
];
export const score = [];
for (let pass = 0; pass < 2; pass++) {
  for (const [bar, steps] of bars.entries()) {
    if (steps.reduce((a, [, b]) => a + b, 0) !== 8) throw Error("Invalid bar");
    for (const [j, [melody, beats, triad]] of steps.entries()) {
      let backing = [...triad];
      if (melody === 9) backing = [0, 4, 7];
      else if (melody > triad[0] + 12 && (j + pass) % 2)
        backing = [...triad.slice(1), triad[0] + 12];
      if (pass && melody > triad[1] + 12 && !(j % 2)) backing = [triad[0], triad[2], triad[1] + 12];
      const keys = [...backing, melody];
      if (keys.some((k, i) => !notes[k] || (i && k <= keys[i - 1]))) throw Error(keys);
      score.push({ keys, beats, bar: bar + 1 });
    }
  }
}
export function performanceActions(layout) {
  return chordActions(layout, score, 125, 55);
}
