import assert from 'node:assert';
import { keys, sample, step, glide } from './path.js';

let prev = sample(keys, 0);
for (let p = 0.005; p <= 11; p += 0.005) {
  const c = sample(keys, p);
  assert(c.every(Number.isFinite), `finite at ${p}`);
  assert(c[1] > 1, `camera goes through the floor at ${p}: y=${c[1]}`);
  assert(c[2] - prev[2] < 0.12, `camera reverses at ${p}`);
  assert(Math.abs(c[2] - prev[2]) < 3, `camera jumps at ${p}`);
  assert(c[5] < c[2] - 5, `target falls behind the camera at ${p}`);
  prev = c;
}
for (const k of keys) sample(keys, k[0]).forEach((v, i) => assert(Math.abs(v - k[i + 1]) < 1e-9, 'passes through every key'));
console.log('camera path ok');

const stops = [0, 1.54, 2.54, 3.42];
assert.equal(step(stops, 0, 1), 1);
assert.equal(step(stops, 0, -1), -1);
assert.equal(step(stops, 1.2, 1), 1); // not there yet: finish arriving, don't skip it
assert.equal(step(stops, 1.6, 1), 2); // a little past its stop still counts as here
assert.equal(step(stops, 1.6, -1), 0);
assert.equal(step(stops, 3.42, 1), -1);
console.log('tap steps ok');

assert.equal(glide(1, 3, .8, 0), 1);
assert.equal(glide(1, 3, .8, 1), 3);
assert(Math.abs((glide(1, 3, .8, 1e-6) - 1) / 1e-6 - .8) < 1e-3, 'keeps its speed when redirected');
for (let s = 0; s < 1; s += .01) assert(glide(0, 1, 1, s + .01) >= glide(0, 1, 1, s) && glide(0, 1, 1, s) <= 1, 'never overshoots');
console.log('tap flight ok');
