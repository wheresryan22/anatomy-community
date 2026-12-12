// The engine as numbers. Everything the figure shows (positions, readout, gas) comes from here.
// Single-cylinder four-stroke, 86 mm bore x 86 mm stroke (499.6 cc), 150 mm rod, 10:1 compression.
export const E = {
  bore: 86,
  stroke: 86,
  rod: 150,
  cr: 10,
  pinToCrown: 30, // compression height
  skirt: 32, // pin to skirt bottom
  zCrank: 130, // crank centre above the base top, mm
  spark: 350, // 10 deg before TDC on the compression stroke
  intake: { open: -10, close: 220, lift: 9 }, // cycle degrees, 0 = TDC at the start of intake
  exhaust: { open: 500, close: 730, lift: 8 },
  baseCircle: 16,
  tilt: (20 * Math.PI) / 180, // each valve leans 20 deg from the bore axis
};
const r = E.stroke / 2;
export const RAD = Math.PI / 180;
export const wrap = (deg) => ((deg % 720) + 720) % 720;

// slider-crank: crank pin and gudgeon pin for a crank angle (deg, 0 = pin at the top)
export function crank(deg) {
  const t = deg * RAD;
  const pin = [r * Math.sin(t), E.zCrank + r * Math.cos(t)];
  const gz = E.zCrank + r * Math.cos(t) + Math.sqrt(E.rod * E.rod - (r * Math.sin(t)) ** 2);
  return { pin, gudgeon: [0, gz] };
}
export const TDC_PIN = E.zCrank + r + E.rod;
export const fromTDC = (deg) => TDC_PIN - crank(deg).gudgeon[1];
export const SWEPT = (Math.PI / 4) * E.bore ** 2 * E.stroke / 1000; // cc
export const CLEAR = SWEPT / (E.cr - 1);
export const volume = (deg) => CLEAR + ((Math.PI / 4) * E.bore ** 2 * fromTDC(deg)) / 1000;

export const STROKES = ["intake", "compression", "power", "exhaust"];
export const strokeOf = (deg) => STROKES[Math.floor(wrap(deg) / 180)];

// cam lobe: a convex hull of a polar lift curve. The valve lift the figure shows is the
// support function of this drawn shape under a flat bucket, not the curve it was made from.
export function lobe(valve, samples = 120) {
  const dur = (valve.close - valve.open) / 2; // cam degrees
  const pts = [];
  for (let i = 0; i < samples; i++) {
    const a = (i / samples) * 360 - 180; // cam degrees from the nose
    const u = (a + dur / 2) / dur;
    const h = u > 0 && u < 1 ? valve.lift * Math.sin(Math.PI * u) ** 2 : 0;
    const rr = E.baseCircle + h;
    pts.push([rr * Math.sin(a * RAD), rr * Math.cos(a * RAD)]); // nose along +local z
  }
  return hull(pts);
}
function hull(points) {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], up = [];
  for (const q of p) { while (lo.length > 1 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (const q of p.reverse()) { while (up.length > 1 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}
// cam rotation (rad, about +y) for a cycle angle so that the nose faces the bucket at mid-lift
export function camTurn(valve, deg, toward) {
  const mid = (valve.open + valve.close) / 2;
  const nose = Math.atan2(toward[0], toward[1]); // angle of the bucket direction from +z
  return nose + ((deg - mid) / 2) * RAD;
}
export const turn2 = ([x, z], a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)];
// lift under a flat follower whose face normal points from the cam toward the bucket
export function liftOf(poly, a, toward) {
  let best = -Infinity;
  for (const p of poly) { const q = turn2(p, a); best = Math.max(best, q[0] * toward[0] + q[1] * toward[1]); }
  return Math.max(0, best - E.baseCircle);
}
