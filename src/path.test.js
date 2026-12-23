import assert from 'node:assert';
import { keys, sample } from './path.js';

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
