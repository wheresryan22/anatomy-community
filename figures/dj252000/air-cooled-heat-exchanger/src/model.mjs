// Two-pass counter-crossflow air cooler: hot pass on top, air rising from below.
export const BASIS = { m: 12, cp: 2.4, mAir: 100, cpAir: 1.007, tAir: 35, tIn: 180, tOut: 60, L: 9, alpha: 12e-6, limit: 110 };
const N = 200;
function march(UA) {                       // dimensionless: theta = (T - Tair)/(Tin - Tair)
  const C = BASIS.m * BASIS.cp, Ca = BASIS.mAir * BASIS.cpAir, e = 1 - Math.exp(-UA / 2 / Ca);
  let t1 = new Array(N).fill(1), t2 = new Array(N).fill(0.5);       // cell means, index 0 at the nozzle end
  let out = 0;
  for (let it = 0; it < 400; it++) {
    let t = 1;
    for (let i = 0; i < N; i++) { const air = e * t2[i], d = e * (Ca / N) * (t - air) / C; t1[i] = t - d / 2; t -= d; }
    for (let i = N - 1; i >= 0; i--) { const d = e * (Ca / N) * t / C; t2[i] = t - d / 2; t -= d; }
    out = t;
  }
  return { t1, t2, out };
}
export function solve() {
  const want = (BASIS.tOut - BASIS.tAir) / (BASIS.tIn - BASIS.tAir);
  let lo = 1, hi = 400;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; march(mid).out > want ? (lo = mid) : (hi = mid); }
  const r = march(lo), mean = (a) => a.reduce((s, v) => s + v, 0) / a.length, pick = (a) => Array.from({ length: 21 }, (_, i) => +a[Math.min(N - 1, Math.round(i / 20 * (N - 1)))].toFixed(4));
  const p1 = pick(r.t1), p2 = pick(r.t2);
  p1[0] = 1; p2[0] = +r.out.toFixed(4);
  const turn = 2 * r.t1[N - 1] - r.t1[N - 2]; p1[20] = p2[20] = +turn.toFixed(4);
  return { UA: lo, p1, p2, out: r.out, turn, m1: mean(r.t1), m2: mean(r.t2) };
}
