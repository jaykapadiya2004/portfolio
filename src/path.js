// The whole film is a function of one number, p: whole part = chapter, fraction = how far through it.
export const CHAPTER = 150; // world length of one chapter, flown along -z

// [fraction, camera x y z, target x y z, roll] in chapter-local space
const shots = [
  // 0 opening: push in, then through the legs of the A
  [[0, 0, 2.6, 8, 0, 1.6, -46, 0], [.35, .4, 2.8, -20, 0, 6, -60, 0], [.6, 0, 2.4, -45, 0, 4, -95, 0], [.8, 0, 3.2, -88, 0, 5, -150, 0]],
  // 1 chatbots: down the middle of a conversation
  [[0, 0, 3.4, 4, 0, 4.6, -50, 0], [.28, 0, 4, -44, 0, 4.6, -90, 0], [.45, -1.6, 5, -68, 1, 5, -110, .03], [.7, 1.6, 4.6, -100, 0, 5, -150, -.03]],
  // 2 recommendations: a tunnel of choices
  [[0, 0, 3.4, 4, 0, 5, -50, 0], [.28, 0, 6, -42, 0, 8, -90, 0], [.48, -1.5, 9, -74, 1, 8, -120, .16], [.72, 2, 8, -108, 0, 6, -160, -.1]],
  // 3 churn: high above the crowd, then in among it
  [[0, 0, 3.4, 4, 0, 5, -50, 0], [.26, 0, 13, -36, 0, 4, -90, 0], [.45, -2, 10.5, -58, 1, 2, -100, 0], [.68, 0, 3, -96, 0, 4, -150, 0]],
  // 4 pricing: skimming a sea of columns
  [[0, 0, 3.4, 4, 0, 5, -50, 0], [.26, 0, 13, -36, 0, 7, -90, 0], [.48, 3, 14, -70, -1, 6, -120, -.05], [.7, -2, 12, -102, 0, 7, -160, .05]],
  // 5 fraud: along the row to the one that does not belong
  [[0, 0, 3.4, 4, 0, 5, -50, 0], [.28, 0, 3, -46, 0, 4, -90, 0], [.48, -1, 3.4, -80, 1.2, 5, -112, .02], [.7, -1.4, 3.4, -90, 1.6, 5.2, -112, .03]],
  // 6 vision: frames line up, the iris opens, straight through
  [[0, 0, 3.4, 4, 0, 5, -50, 0], [.28, 0, 6.5, -44, 0, 8, -90, 0], [.5, 0, 8, -72, 0, 8, -128, .12], [.72, 0, 8, -104, 0, 8, -128, 0], [.88, 0, 8, -134, 0, 8, -170, 0]],
  // 7 Repo Blueprint: a tower assembles
  [[0, -5, 9, 6, 0, 9, -44, 0], [.35, -8, 7, -6, 0, 9.5, -44, 0], [.68, -11, 5, -20, 0, 10, -44, .02]],
  // 8 Dog-Vision: a wall of 120 tiles
  [[0, 5, 8, 4, -2, 9, -52, 0], [.35, 6, 8.5, -6, -1, 9.5, -52, 0], [.68, 9, 9.5, -20, 0, 9.5, -52, -.02]],
  // 9 about: calm among standing stones
  [[0, 0, 4, 4, 0, 6, -60, 0], [.68, 0, 3, -34, 0, 6, -110, 0]],
  // 10 closing: the figure and the sun
  [[0, 0, 2.6, 0, 0, 2, -50, 0], [.5, 0, 2, -12, 0, -.6, -60, 0], [1, 0, 2, -14, 0, -.6, -60, 0]],
];

export const keys = shots.flatMap((shot, i) =>
  shot.map(([f, x, y, z, tx, ty, tz, r]) => [i + f, x, y, z - i * CHAPTER, tx, ty, tz - i * CHAPTER, r]));

// Cubic Hermite through unevenly spaced keys: smooth velocity, no stops between shots.
export function sample(ks, p) {
  const last = ks.length - 1;
  p = Math.min(Math.max(p, ks[0][0]), ks[last][0]);
  let k = 0;
  while (k < last - 1 && p > ks[k + 1][0]) k++;
  const a = ks[k], b = ks[k + 1], h = b[0] - a[0], t = (p - a[0]) / h;
  const secant = (j, c) => (ks[j + 1][c] - ks[j][c]) / (ks[j + 1][0] - ks[j][0]);
  // Limited so the camera never overshoots a key and drifts back.
  const slope = (j, c) => {
    if (j === 0 || j === last) return 0;
    const l = secant(j - 1, c), r = secant(j, c);
    return l * r <= 0 ? 0 : Math.sign(l) * Math.min(Math.abs(l + r) / 2, 3 * Math.abs(l), 3 * Math.abs(r));
  };
  const t2 = t * t, t3 = t2 * t;
  return a.slice(1).map((_, n) => {
    const c = n + 1;
    return (2 * t3 - 3 * t2 + 1) * a[c] + (t3 - 2 * t2 + t) * h * slope(k, c)
      + (3 * t2 - 2 * t3) * b[c] + (t3 - t2) * h * slope(k + 1, c);
  });
}

export const clamp01 = (v) => Math.min(1, Math.max(0, v));
export const ease = (a, b, v) => { const t = clamp01((v - a) / (b - a)); return t * t * (3 - 2 * t); };

// Index of the nearest stop ahead of p (dir 1) or behind it (dir -1), or -1. Stops within .1 count as "here".
export const step = (stops, p, dir) => dir > 0 ? stops.findIndex((s) => s > p + .1) : stops.findLastIndex((s) => s < p - .1);

// Ease from a to b over s = 0..1, leaving at velocity v (per whole s) and arriving at rest
export const glide = (a, b, v, s) => a + (b - a) * s * s * (3 - 2 * s) + v * s * (1 - s) * (1 - s);
