import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../../../.skill/kit/iso-kit.mjs";
import * as G from "../../../../.skill/kit/lathe.mjs";
import * as A from "../../../../.skill/kit/audit.mjs";
import { kitScript } from "../../../../.skill/scripts/inline-kit.mjs";
import { shoot, springForce, SPEC } from "./model.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));

const theme = process.argv.includes("--light") ? "light" : "dark";
const WIDTH = 640;
const HEIGHT = 440;

// ---------------------------------------------------------------- the world (1 unit = 1 mm)
const RI = (SPEC.bore * 1000) / 2; // 13
const RO = RI + 2;
const STROKE = SPEC.stroke * 1000;
const TUBE = [0, 84];
const PISTON = [72, 83]; // at home
const NOTCH = [36.4, 42.6]; // groove in the rod, at home
const SEAR = [NOTCH[0] - STROKE + 0.3, NOTCH[1] - STROKE - 0.3];
const ROD_R = 4;
const NECK_R = 2;
const ROD_END = -30;
const BARREL = [88, 190];
const BI = 6.7;
const BO = 8.7;
const DART = [92, 164];
const TRAVEL = SPEC.dartTravel * 1000 + 32; // seat to paddle
const PADDLE_X = DART[1] + TRAVEL;
const Z0 = -108; // top of the bench plate
const PLATE = { x: -58, y: -40, w: 384, d: 92, r: 9 };
// a blunt rubber tip: a rounded shoulder running into a small flat face
const TIP = Array.from({ length: 19 }, (_, i) => { const a = (i / 18) * 1.2; return [60.5 + (11.5 * Math.sin(a)) / Math.sin(1.2), 6.45 * Math.cos(a) ** 0.7]; });
const TRIGGER_PULL = 6;
const SEAR_DROP = 5;

const P = k.fitProjection(
  [...k.boxCorners(PLATE, Z0 - 17, Z0), [ROD_END - STROKE - 10, 0, 10], [PADDLE_X + 6, 0, 24], [40, -18, 34]],
  WIDTH,
  HEIGHT,
  { pad: 16, azimuth: 63, elevation: 27 },
);
const V = G.viewOf(P);
const KS = G.scaleOf(P);

const at = (point) => k.iso(point, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const poly = (points, close = true) => points.map((p, i) => { const [x, y] = at(p); return `${i ? "L" : "M"}${x.toFixed(2)} ${y.toFixed(2)}`; }).join("") + (close ? "Z" : "");
const FX = (o) => G.frameOf(o, [1, 0, 0], [0, 1, 0], [0, 0, 1]);
const FY = (o) => G.frameOf(o, [0, 1, 0], [1, 0, 0], [0, 0, 1]);
const AX = FX([0, 0, 0]);

// ---------------------------------------------------------------- recorder: painter's order comes from geometry
const ORDER = ["plunger", "dart"];
const SPRING = { stagger: 0.035, stiffness: 64, damping: 14.2, substeps: 4 };
const R = A.recorder(P, { order: ORDER, spring: SPRING, ground: (s) => (s.name ?? "").startsWith("stand.") });
const MOVES = { plunger: [-STROKE, 0, 0], dart: [TRAVEL, 0, 0] };
let slot = 0;
const put = (name, svg, shapes = [], { piece = "", attrs = "" } = {}) =>
  R.put({ name, key: slot++ * 0.5, piece, move: MOVES[piece] ?? [0, 0, 0], svg, attrs, shapes: shapes.map((s) => R.solid(s)) });

// ---------------------------------------------------------------- extrusions with real inner walls
const same = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;

/** The visible sides of a loop swept along an axis, as one SolidPaths. `to3(p, t)` places it, `normal3` lifts a 2D normal. */
function sweep(loop, t0, t1, to3, normal3, { closed = true, flip = false } = {}) {
  const n = loop.length;
  const edges = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = loop[i], b = loop[(i + 1) % n];
    if (same(a, b)) continue;
    const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz);
    const sign = flip ? -1 : 1;
    const normal = normal3([(sign * dz) / l, (-sign * dx) / l]);
    edges.push({ a, b, normal, dir: [dx / l, dz / l], seen: G.dot3(normal, V) > 1e-4, tone: G.toneOf(normal, P) });
  }
  const m = edges.length;
  let start = closed ? edges.findIndex((e, i) => e.seen && !edges[(i - 1 + m) % m].seen) : 0;
  if (start < 0) start = 0;
  const runs = [];
  for (let i = 0; i < m; i++) {
    const e = edges[(start + i) % m];
    if (!e.seen) { runs.push(null); continue; }
    const last = runs[runs.length - 1];
    if (last) last.push(e);
    else runs.push([e]);
  }
  const shades = ["", "", "", ""];
  let fill = "", outline = "", crease = "";
  for (const run of runs.filter(Boolean)) {
    const pts = [run[0].a, ...run.map((e) => e.b)];
    const ring = [...pts.map((p) => to3(p, t0)), ...[...pts].reverse().map((p) => to3(p, t1))];
    fill += poly(ring);
    outline += poly(ring);
    for (let i = 0; i < run.length; ) {
      let j = i;
      while (j < run.length && run[j].tone === run[i].tone) j++;
      const part = [run[i].a, ...run.slice(i, j).map((e) => e.b)];
      shades[run[i].tone] += poly([...part.map((p) => to3(p, t0)), ...[...part].reverse().map((p) => to3(p, t1))]);
      i = j;
    }
    for (let i = 1; i < run.length; i++) {
      const c = run[i].dir[0] * run[i - 1].dir[0] + run[i].dir[1] * run[i - 1].dir[1];
      if (c < 0.86) crease += poly([to3(run[i].a, t0), to3(run[i].a, t1)], false);
    }
  }
  return { fill, outline, crease, top: "", shades, seamless: true };
}
const face = (loops, map, normal) => {
  const d = loops.map((loop) => poly(loop.map(map))).join("");
  const shades = ["", "", "", ""];
  shades[G.toneOf(normal, P)] = d;
  return { fill: d, outline: d, crease: "", top: "", shades };
};
const evenodd = (svg) => svg.replace(/<path class="iso-(fill|shade)"/g, '<path fill-rule="evenodd" class="iso-$1"');

/** Round the corners of a polygon. Each point may carry its own radius. */
function rounded(points, radius) {
  const out = [];
  const n = points.length;
  points.forEach((p, i) => {
    const a = points[(i - 1 + n) % n], b = points[(i + 1) % n];
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const cut = Math.min(p[2] ?? radius, la * 0.48, lb * 0.48);
    if (cut < 0.05) { out.push([p[0], p[1]]); return; }
    const A0 = [p[0] + ((a[0] - p[0]) / la) * cut, p[1] + ((a[1] - p[1]) / la) * cut];
    const B0 = [p[0] + ((b[0] - p[0]) / lb) * cut, p[1] + ((b[1] - p[1]) / lb) * cut];
    for (let s = 0; s <= 6; s++) {
      const t = s / 6;
      out.push([(1 - t) ** 2 * A0[0] + 2 * t * (1 - t) * p[0] + t * t * B0[0], (1 - t) ** 2 * A0[1] + 2 * t * (1 - t) * p[1] + t * t * B0[1]]);
    }
  });
  return out;
}
const area = (loop) => loop.reduce((sum, p, i) => { const q = loop[(i + 1) % loop.length]; return sum + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const ccw = (loop) => (area(loop) > 0 ? loop : [...loop].reverse());

/** A plate whose outline lies in x–z, swept along y. */
function plateY(loop, y0, y1, style = {}, { extra = "", top = "" } = {}) {
  const ring = ccw(loop);
  return S(sweep(ring, y0, y1, ([x, z], y) => [x, y, z], ([a, b]) => [a, 0, b]), style) + extra + S(face([ring], ([x, z]) => [x, y1, z], [0, 1, 0]), style) + top;
}
const plateShape = (loop, y0, y1, meta) => A.prism(FY([0, 0, 0]), ccw(loop), y0, y1, meta);

/** Half a tube, cut along its axis at y = 0: the far half, so you look into it.
 *  It is split where the wall turns edge-on to the viewer: the lip above that line is in front of
 *  whatever is inside the tube, everything below it is behind. */
const TURN_AT = Math.atan2(V[2], V[1]);
const arcPts = (r, from = 0, to = Math.PI, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const f = from + (i / n) * (to - from), q = typeof r === "function" ? r(f) : r; return [-Math.sin(f) * q, Math.cos(f) * q]; });
/** The outside of a collar let into a shell wall: behind the parting face its top falls away steeper
 *  than the line of sight, down to its round seat, so the wall above never has to hide it. */
const KEY = TURN_AT + 0.03;
const keyed = (r) => (f) => (f < 2 * KEY ? (r * Math.cos(KEY)) / Math.cos(f - KEY) : r);
function putHalf(name, x0, x1, ri, ro, style = {}, { inside = "", cutTop = "", cutLow = "", owner = "tube", key = false } = {}) {
  const rim = key ? keyed(ro) : ro;
  const to3 = ([y, z], x) => [x, y, z];
  const up = ([a, b]) => [0, a, b];
  const pick = (r, from, to) => { const flip = r === ri; const a = sweep(arcPts(r, from, to), x0, x1, to3, up, { closed: false, flip }); return a.fill ? a : sweep(arcPts(r, from, to), x0, x1, to3, up, { closed: false, flip: !flip }); };
  const end = (from, to) => { const f = face([[...arcPts(rim, from, to), ...arcPts(ri, from, to).reverse()]], (p) => to3(p, x1), [1, 0, 0]); f.outline = poly(arcPts(rim, from, to).map((p) => to3(p, x1)), false) + poly(arcPts(ri, from, to).map((p) => to3(p, x1)), false); return f; };
  const strip = (sign) => face([[[x0, sign * ri], [x1, sign * ri], [x1, sign * ro], [x0, sign * ro]]], ([x, z]) => [x, 0, z], [0, 1, 0]);
  const shape = (from, to, part) => A.prism(AX, [...arcPts(rim, from, to, 14), ...arcPts(ri, from, to, 14).reverse()], x0, x1, { name: name + part, owner });
  put(name, S(pick(ri, TURN_AT, Math.PI), style) + inside + S(end(TURN_AT, Math.PI), style) + S(strip(-1), style) + cutLow, [shape(TURN_AT, Math.PI, "")]);
  put(name + ".lip", S(end(0, TURN_AT), style) + (key ? "" : S(pick(ro, 0, TURN_AT), style)) + S(strip(1), style) + cutTop, [shape(0, TURN_AT, ".lip")]);
}
const innerArc = (x, r) => {
  const pts = arcPts(r).filter(([y, z]) => G.dot3([0, -y, -z], V) > 0).map(([y, z]) => [x, y, z]);
  return pts.length > 1 ? poly(pts, false) : "";
};
const discX = (s0, s1, r, style = {}, inner = "") => S(G.disc(s0, s1, r, AX, P), { ...style, inner });
const rect = (x, z, w, h, r = 0.8) => rounded([[x, z], [x + w, z], [x + w, z + h], [x, z + h]], r);

// ---------------------------------------------------------------- bench
const byDepth = (points) => [...points].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
const bench = [];
{
  const H = 12, F = 5;
  bench.push(`<path class="iso-halo" d="${k.haloOf(PLATE, Z0 - H - F, H, P)}"/>`);
  for (const [x, y] of byDepth([...k.corners(PLATE, 20), [PLATE.x + PLATE.w / 2, PLATE.y + PLATE.d - 20]])) {
    bench.push(S(k.cylinder(x, y, 8, Z0 - H - F, 1.6, P, 28), { tone: "lo" }));
    bench.push(S(k.cylinder(x, y, 6, Z0 - H - F + 1.6, F - 1.6, P, 28), { tone: "mid" }));
  }
  bench.push(S(k.slabOf(PLATE, Z0 - H, H, P, 8, 1.6), { tone: "mid", inner: L(k.sideSeam(PLATE, Z0 - 8.5, P, 8), { tone: "faint" }) }));
  bench.push(L(k.planOutline(k.insetPlan(PLATE, 4), Z0, P), { tone: "lo" }));
  const screws = k.corners(PLATE, 10);
  bench.push(L(screws.map(([x, y]) => k.ring(x, y, 2.4, Z0, P, 18)).join(""), { tone: "lo" }), D(screws.map(([x, y]) => at([x, y, Z0])), { size: 0.55 }));
  const strip = { x: 26, y: PLATE.y + PLATE.d - 15, w: 214, d: 8, r: 1 };
  bench.push(S(k.slabOf(strip, Z0, 0.7, P, 3), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(strip.x + 7, strip.x + strip.w - 7, 5, 5, strip.y + 0.6, Z0 + 0.7, [2.2, 4.2], P);
  bench.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  bench.push(D([at([strip.x + 3, strip.y + 4, Z0 + 0.7]), at([strip.x + strip.w - 3, strip.y + 4, Z0 + 0.7])], { size: 0.5 }));
  const tag = { x: 258, y: PLATE.y + PLATE.d - 25, w: 44, d: 17, r: 1.6 };
  bench.push(S(k.slabOf(tag, Z0, 0.9, P, 4), { tone: "mid" }), L(k.planOutline(k.insetPlan(tag, 1.8), Z0 + 0.9, P), { tone: "faint" }));
  bench.push(L([[4.6, 28], [8.4, 20], [12.2, 24]].map(([dy, w]) => k.lineOnTop([tag.x + 8, tag.y + dy], [tag.x + 8 + w, tag.y + dy], Z0 + 0.9, P)).join(""), { tone: "lo", free: true }));
  bench.push(D([at([tag.x + 4, tag.y + 8.5, Z0 + 0.9]), at([tag.x + tag.w - 4, tag.y + 8.5, Z0 + 0.9])], { size: 0.5 }));
  R.solid(A.slab(PLATE, Z0 - H, H, { name: "stand.plate" }));
}

// shoe that holds the grip, fore-end post, paddle post
{
  const shoe = { x: -46, y: -28, w: 58, d: 34, r: 3 };
  put("stand.shoe", S(k.slabOf(shoe, Z0, 6, P, 5, 0.8), { tone: "mid" }) + L(k.planOutline(k.insetPlan(shoe, 2.4), Z0 + 6, P, 5), { tone: "faint" }) + D(k.corners(shoe, 4.6).slice(0).map(([x, y]) => at([x, y, Z0 + 6])), { size: 0.5 }), [A.slab(shoe, Z0, 6, { name: "stand.shoe" })]);
  const [px, py] = [124, -9];
  const post = (x, y, top, r = 4) => [
    ["foot", S(k.cylinder(x, y, 11, Z0, 2.4, P, 40, 0.6), { tone: "mid" }) + D([0, 1, 2, 3].map((i) => at([x + Math.cos(i * 1.57 + 0.78) * 8.4, y + Math.sin(i * 1.57 + 0.78) * 8.4, Z0 + 2.4])), { size: 0.45 }), A.cylinder(x, y, 11, Z0, 2.4, { name: "stand.foot" })],
    ["collar", S(k.cylinder(x, y, r + 2.4, Z0 + 2.4, 6, P, 32), { tone: "mid" }) + L(k.knurl(x, y, r + 2.4, Z0 + 2.4, Z0 + 8.4, 26, P), { tone: "lo" }), A.cylinder(x, y, r + 2.4, Z0 + 2.4, 6, { name: "stand.collar" })],
    ["post", S(k.cylinder(x, y, r, Z0 + 8.4, top - Z0 - 8.4, P, 32), { tone: "mid", crease: "none", inner: L([-84, -70].map((z) => k.sideArc(x, y, r, z, P, 20)).join(""), { tone: "faint" }) }), A.cylinder(x, y, r, Z0 + 8.4, top - Z0 - 8.4, { name: "stand.post" })],
  ];
  for (const [name, svg, shape] of post(px, py, -24)) put(`stand.fore.${name}`, svg, [shape]);
  const saddle = { x: px - 11, y: py - 9, w: 22, d: 18, r: 2.4 };
  put("stand.saddle", S(k.slabOf(saddle, -24, 7, P, 4, 0.6), { tone: "mid" }) + D([at([px - 7, saddle.y + saddle.d, -20.5]), at([px + 7, saddle.y + saddle.d, -20.5])], { size: 0.55 }), [A.slab(saddle, -24, 7, { name: "stand.saddle" })]);
  for (const [name, svg, shape] of post(PADDLE_X + 7, 0, -26)) put(`stand.paddle.${name}`, svg, [shape]);
}

// spare darts in a rack
{
  const rack = { x: 34, y: 6, w: 84, d: 24, r: 2 };
  put("stand.rack", S(k.slabOf(rack, Z0, 4, P, 4, 0.6), { tone: "mid" }) + D(k.corners(rack, 3).map(([x, y]) => at([x, y, Z0 + 4])), { size: 0.45 }), [A.slab(rack, Z0, 4, { name: "stand.rack" })]);
  for (const y of [11, 25]) {
    const F = FX([40, y, Z0 + 4 + 6.4]);
    put(`stand.spare${y}`, dartSvg(F, "mid", false), dartShapes(F, `stand.spare${y}`));
  }
}


function dartSvg(F, tone, lit) {
  const o = F.o[0];
  const body = G.solidOf([[0, 6.35], [58, 6.35]], F, P);
  const collar = G.solidOf([[58, 6.55], [60.5, 6.55]], F, P);
  const tip = [];
  for (const [s, r] of TIP) tip.push([s, r, 1]);
  const dome = G.solidOf(tip, F, P);
  return S(body, { tone, lit, crease: "lo", inner: L([14, 44].map((s) => G.arcOf(F, s, 6.35, P)).join(""), { tone: "faint" }) }) + S(collar, { tone, lit, crease: "lo" }) + S(dome, { tone, lit, inner: L(G.arcOf(F, 64, 6.2, P, { slope: -0.1 }), { tone: "lo" }) });
}
function dartShapes(F, name) {
  const tip = [];
  tip.push(...TIP);
  return [A.disc(F, 0, 58, 6.35, { name: `${name}.foam`, owner: name }), A.disc(F, 58, 60.5, 6.55, { name: `${name}.collar`, owner: name }), A.solid(F, tip, { name: `${name}.tip`, owner: name })];
}

// ---------------------------------------------------------------- the shell: the far half of the toy, opened like a clam
const BACK = -19;
const fittingShapes = [];
const WALL = 2.6;
const OUTER = ccw(rounded([
  [-26, -20, 4], [-26, 17, 6], [-18, 24, 6], [92, 24, 6], [106, 17, 8], [146, 17, 3], [150, 13, 3], [150, -13, 3], [146, -17, 3], [104, -17, 8], [92, -34, 8],
  [58, -34, 4], [54, -58, 9], [44, -67, 8], [12, -67, 3], [6, -102, 6], [-38, -102, 6], [-30, -52, 18], [-37, -36, 5], [-33, -26, 6],
], 4));
const HOLE = ccw(rounded([[19, -37, 5], [51, -37, 4], [48, -56, 7], [42, -61, 6], [18, -61, 4], [16, -50, 8]], 4));
const CAVITY = ccw(rounded([
  [-22.6, -19, 3], [-22.6, 15.5, 4], [-16.5, 20.8, 4], [91, 20.8, 4], [105, 13.8, 7], [145.4, 13.8, 2], [146.4, 12.4, 1], [146.4, -12.4, 1], [145.4, -13.8, 2], [105.6, -13.8, 7], [93, -30.6, 7],
  [14, -30.6, 5], [10.6, -52, 10], [3, -98.6, 4], [-33.4, -98.6, 4], [-26.2, -52, 16], [-33, -36, 4], [-30, -28, 4],
], 3));
{
  const lift = ([x, z], y) => [x, y, z];
  const up = ([a, b]) => [a, 0, b];
  const outside = S(sweep(OUTER, BACK, 0, lift, up), { tone: "mid", crease: "lo" });
  const hole = S(sweep(HOLE, BACK, 0, lift, up, { flip: true }), { tone: "mid", crease: "lo" });
  const floor = S(face([CAVITY], ([x, z]) => [x, BACK + WALL, z], [0, 1, 0]), { tone: "lo" });
  const walls = S(sweep(CAVITY, BACK + WALL, 0, lift, up, { flip: true }), { tone: "lo", crease: "faint" });
  const rim = evenodd(S(face([OUTER, HOLE, CAVITY], ([x, z]) => [x, 0, z], [0, 1, 0]), { tone: "mid" }));
  // a tongue-and-groove line round the parting face
  const shrink = (loop, by) => { const n = loop.length; return loop.map((p, i) => { const a = loop[(i - 1 + n) % n], b = loop[(i + 1) % n]; const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - ((b[1] - a[1]) / l) * by, p[1] + ((b[0] - a[0]) / l) * by]; }); };
  const groove = L(poly(shrink(OUTER, 1.2).map(([x, z]) => [x, 0, z])), { tone: "faint" });
  // the keyhole joins the three loops so the audit sees one polygon
  const nearest = (loop, p) => loop.reduce((best, q, i) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(loop[best][0] - p[0], loop[best][1] - p[1]) ? i : best), 0);
  const key = (big, small) => { const j = 0; const i = nearest(big, small[j]); const s = [...small].reverse(); const from = s.findIndex((q) => same(q, small[j])); const turned = [...s.slice(from), ...s.slice(0, from)]; return [...big.slice(0, i + 1), ...turned, turned[0], ...big.slice(i)]; };
  const backLoop = key(OUTER, HOLE);
  const inside = shellFittings();
  put("shell", hole + outside + floor + inside + walls + rim + groove, [
    plateShape(backLoop, BACK, BACK + WALL, { name: "shell.back", owner: "shell" }),
    plateShape(key(backLoop, CAVITY), BACK + WALL, 0, { name: "shell.rim", owner: "shell", cut: [A.disc(AX, -40, -20, 8.4, {}), A.disc(AX, 143, 156, BO + 3.4, {})] }),
    ...fittingShapes,
  ]);
}

/** Bosses, ribs and cradles moulded into the shell, all behind the mechanism. */
function shellFittings() {
  const own = (n) => ({ name: "shell." + n, owner: "shell" });
  const y0 = BACK + WALL;
  const out = [];
  const ribs = [[-22.6, -36, 34, 1.4], [-24, -66, 30, 1.4], [-29, -84, 32, 1.4]];
  for (const [x, z, w, h] of ribs) { out.push(plateY(rect(x + 3.4, z, w - 4, h, 0.2), y0, y0 + 5, { tone: "lo" })); fittingShapes.push(plateShape(rect(x + 3.4, z, w - 4, h, 0.2), y0, y0 + 5, own("rib"))); }
  for (const x of [16, 40, 64]) { out.push(plateY(rect(x, -30.4, 1.6, 12, 0.2), y0, y0 + 6, { tone: "lo" })); fittingShapes.push(plateShape(rect(x, -30.4, 1.6, 12, 0.2), y0, y0 + 6, own("cradle"))); }
  for (const [x, z, r] of [[-12, -46, 3.6], [-15, -76, 3.6], [-22, -92, 3.2], [82, -24.6, 3.4], [-17, 16.2, 3], [97, 13.4, 2.8]]) {
    const F = FY([x, 0, z]);
    fittingShapes.push(A.disc(F, y0, -5, r, own("boss")));
    out.push(S(G.disc(y0, -5, r, F, P), { tone: "mid", inner: L(G.arcOf(F, y0 + 5, r, P), { tone: "faint" }) }));
    out.push(L(G.circleOf(F, -5, r * 0.5, P), { tone: "mid" }), D([at([x, -5, z])], { size: 0.5 }));
  }
  return out.join("");
}

// tactical rail on the top edge
{
  const y0 = -14, y1 = -4;
  put("rail.base", S(k.slabOf({ x: -8, y: y0, w: 88, d: y1 - y0, r: 0.8 }, 24, 2, P, 2), { tone: "mid" }), [A.slab({ x: -8, y: y0, w: 88, d: y1 - y0, r: 0.8 }, 24, 2, { name: "rail.base", owner: "rail" })]);
  for (let i = 0; i < 9; i++) {
    const plan = { x: -6 + i * 9.7, y: y0 - 0.8, w: 6, d: y1 - y0 + 1.6, r: 0.8 };
    put(`rail.${i}`, S(k.slabOf(plan, 26, 3.4, P, 2, 0.4), { tone: "mid" }), [A.slab(plan, 26, 3.4, { name: `rail.${i}`, owner: "rail" })]);
  }
}

// ---------------------------------------------------------------- the power plant
putHalf("rearring", -26, -21.6, ROD_R + 0.5, 8.4, { tone: "mid" }, { owner: "shell", key: true });
putHalf("tube.cap", -4, 0, ROD_R + 0.5, RO + 1.4, { tone: "mid" }, { cutTop: D([at([-2, 0, 10])], { size: 0.55 }), cutLow: D([at([-2, 0, -10])], { size: 0.55 }) });
{
  // a stroke scale moulded on the lower lip: where the piston face is, in mm of draw
  const minor = [], major = [];
  for (let i = 0; i <= 10; i++) { const x = PISTON[1] - i * 5; (i % 2 ? minor : major).push(poly([[x, 0, -RI], [x, 0, -RI - (i % 2 ? 0.9 : 1.6)]], false)); }
  putHalf("tube", TUBE[0], TUBE[1], RI, RO, { tone: "hi", crease: "none" }, {
    inside: L([8, 28, 48, 68].map((x) => innerArc(x, RI)).join(""), { tone: "faint" }),
    cutLow: L(minor.join(""), { tone: "mid" }) + L(major.join(""), { tone: "hi" }),
  });
}

// sear, its spring and the trigger bar
const REST = ROD_R - NECK_R; // the rod holds the catch down this far
const searZ = (z) => z - REST;
const searX = (SEAR[0] + SEAR[1]) / 2;
const searLoop = [[SEAR[0] - 1.6, -24, 0.8], [SEAR[1] + 1.6, -24, 0.8], [SEAR[1] + 1.6, -9, 0.6], [SEAR[1], -8, 0.4], [SEAR[1], -NECK_R - 0.1, 0.5], [SEAR[0], -NECK_R - 0.1, 0.5], [SEAR[0], -8, 0.4], [SEAR[0] - 1.6, -9, 0.6]].map(([x, z, r]) => [x, searZ(z), r]);
const searPlan = rounded(searLoop, 0.6);
put("sear", plateY(searPlan, -3.4, 3.4, { tone: "hi" }, { top: L(poly([[SEAR[0] - 1.6, 3.4, searZ(-13)], [SEAR[1] + 1.6, 3.4, searZ(-13)]], false), { tone: "faint" }) }), [plateShape(searPlan, -3.4, 3.4, { name: "sear", owner: "trigger" })], { attrs: 'data-move="sear"' });
for (const x of [8, 22]) {
  const F = FY([x, 0, -23.4]);
  put("guide" + x, S(G.disc(BACK + WALL, 4, 2.6, F, P), { tone: "mid" }), [A.disc(F, BACK + WALL, 4, 2.6, { name: "guide" + x, owner: "shell" })]);
}
{
  // the bar rides forward of the sear; its sloping slot turns the pull into a drop
  const bar = rounded([[-17, -27.6], [30, -27.6], [30, -18.6], [2, -18.6, 3], [-1, -16.6, 2], [-17, -16.6]], 1.2);
  const c = [searX, -21];
  const ang = Math.atan2(-SEAR_DROP, TRIGGER_PULL), len = Math.hypot(TRIGGER_PULL, SEAR_DROP), w = 2.2;
  const slotPts = [];
  for (let i = 0; i <= 12; i++) { const t = ang + Math.PI / 2 + (i / 12) * Math.PI; slotPts.push([c[0] + Math.cos(t) * w, c[1] + Math.sin(t) * w]); }
  for (let i = 0; i <= 12; i++) { const t = ang - Math.PI / 2 + (i / 12) * Math.PI; slotPts.push([c[0] + Math.cos(ang) * len * 0.62 + Math.cos(t) * w, c[1] + Math.sin(ang) * len * 0.62 + Math.sin(t) * w]); }
  const y0 = 4, y1 = 7;
  const slotFill = `<path class="slot" d="${poly(slotPts.map(([x, z]) => [x, y1, z]))}"/>` + L(poly(slotPts.map(([x, z]) => [x, y1, z])), { tone: "mid" });
  const blade = rounded([[20.5, -27.6, 0], [29.4, -27.6, 0], [33, -35, 6], [31, -44, 8], [35.5, -56, 2.4], [31, -57.4, 2], [25.4, -46, 8], [24.4, -35, 6]], 2);
  const barSvg = plateY(bar, y0, y1, { tone: "mid" }, { top: slotFill + L([8, 22].map((x) => G.circleOf(FY([x, 0, -23.4]), y1, 1.5, P)).join(""), { tone: "lo" }) + D([at([8, y1, -23.4]), at([22, y1, -23.4])], { size: 0.5 }) });
  const bladeSvg = plateY(blade, 1.4, 9.6, { tone: "hi" }, { top: "" });
  put("bar", barSvg, [plateShape(bar, y0, y1, { name: "bar", owner: "trigger" })], { attrs: 'data-move="bar"' });
  const PF = FY([searX, 0, searZ(-21)]);
  put("pin", S(G.disc(y1, y1 + 1, 2.8, PF, P), { tone: "hi", crease: "lo" }) + L(G.circleOf(PF, y1 + 1, 1.3, P), { tone: "mid" }), [A.disc(PF, y1, y1 + 1, 2.8, { name: "pin", owner: "trigger" })], { attrs: 'data-move="sear"' });
  put("blade", bladeSvg, [plateShape(blade, 1.4, 9.6, { name: "blade", owner: "trigger" })], { attrs: 'data-move="bar"' });
}

// plunger: handle, rod, catch groove, rod, spring seat, piston, O-ring
const pl = (name, svg, shapes) => put(`plunger.${name}`, svg, shapes, { piece: "plunger" });
{
  const F = AX, o = "plunger";
  const dx = (s0, s1, r, n) => A.disc(F, s0, s1, r, { name: `plunger.${n}`, owner: o });
  const pull = rounded([[ROD_END - 7, -13], [ROD_END, -13], [ROD_END, 13], [ROD_END - 7, 13]], 1.6);
  pl("handle", plateY(pull, -10, 10, { tone: "hi", crease: "lo" }, { top: L([-8, -4, 0, 4, 8].map((z) => poly([[ROD_END - 7, 10, z], [ROD_END, 10, z]], false)).join(""), { tone: "lo" }) }), [plateShape(pull, -10, 10, { name: "plunger.handle", owner: o })]);
  pl("nut", discX(ROD_END, ROD_END + 1.2, 6, { tone: "hi", crease: "lo" }), [dx(ROD_END, ROD_END + 1.2, 6, "nut")]);
  pl("rodA", discX(ROD_END + 1.2, NOTCH[0], ROD_R, { tone: "hi", crease: "lo" }), [dx(ROD_END + 1.2, NOTCH[0], ROD_R, "rodA")]);
  pl("neck", discX(NOTCH[0], NOTCH[1], NECK_R, { tone: "hi", crease: "none" }), [dx(NOTCH[0], NOTCH[1], NECK_R, "neck")]);
  put("coil.back", `<g data-coil="back"></g>`, []);
  pl("rodB", discX(NOTCH[1], PISTON[0] - 5, ROD_R, { tone: "hi", crease: "lo" }), [dx(NOTCH[1], PISTON[0] - 5, ROD_R, "rodB")]);
  put("coil.front", `<g data-coil="front"></g>`, []);
  pl("seat", discX(PISTON[0] - 5, PISTON[0], 5.8, { tone: "hi", crease: "lo" }), [dx(PISTON[0] - 5, PISTON[0], 5.8, "seat")]);
  pl("back", discX(PISTON[0], PISTON[0] + 3.4, RI - 0.5, { tone: "hi", crease: "lo" }), [dx(PISTON[0], PISTON[0] + 3.4, RI - 0.5, "back")]);
  const ring = [];
  for (let i = 0; i <= 10; i++) { const a = Math.PI * (i / 10); ring.push([PISTON[0] + 5.5 - Math.cos(a) * 2.1, RI - 1.6 + Math.sin(a) * 1.55, 1]); }
  pl("oring", S(G.solidOf(ring, F, P), { tone: "hi", crease: "none" }), [A.solid(F, ring.map(([s, r]) => [s, r]), { name: "plunger.oring", owner: o })]);
  pl("head", discX(PISTON[0] + 7.6, PISTON[1], RI - 0.5, { tone: "hi", crease: "lo" }, "") + L(G.circleOf(F, PISTON[1], RI - 3, P), { tone: "lo" }) + L(G.circleOf(F, PISTON[1], 3, P), { tone: "mid" }) + D([at([PISTON[1], 0, 0])], { size: 0.6 }), [dx(PISTON[0] + 7.6, PISTON[1], RI - 0.5, "head")]);
}

// front of the tube, barrel, muzzle
putHalf("bulkhead", 84, 88, 4, RO + 1.4, { tone: "mid" }, { cutTop: D([at([86, 0, 11])], { size: 0.55 }), cutLow: D([at([86, 0, -11])], { size: 0.55 }) });
putHalf("barrel", BARREL[0], BARREL[1], BI, BO, { tone: "mid", crease: "none" }, { inside: L([112, 136, 160].map((x) => innerArc(x, BI)).join(""), { tone: "faint" }) });
putHalf("stop", 88, 91.6, 3.6, BI, { tone: "mid" });
for (const [i, x] of [108, 134].entries()) putHalf("clip" + i, x, x + 5, BO, BO + 3.2, { tone: "mid" }, { owner: "shell", cutTop: D([at([x + 2.5, 0, BO + 1.6])], { size: 0.45 }), cutLow: D([at([x + 2.5, 0, -BO - 1.6])], { size: 0.45 }) });
putHalf("grommet", 146.4, 154, BO, BO + 3.4, { tone: "mid" }, { owner: "shell", key: true });
{
  const grooves = (z0, z1) => L([179, 182, 185].map((x) => poly([[x, 0, z0], [x, 0, z1]], false)).join(""), { tone: "lo" });
  putHalf("muzzle", 176, BARREL[1], BO, BO + 4.6, { tone: "mid" }, { cutTop: grooves(BO, BO + 4.6), cutLow: grooves(-BO, -BO - 4.6) });
}
put("air", `<g data-air></g>`, []);

const DF = FX([DART[0], 0, 0]);
put("dart", dartSvg(DF, "hi", true), dartShapes(DF, "dart"), { piece: "dart" });

// paddle the dart lands on
{
  const F = FX([PADDLE_X, 0, 0]);
  const m = (n) => ({ name: `paddle.${n}`, owner: "paddle" });
  put("paddle.arm", S(k.slabOf({ x: PADDLE_X + 3, y: -4, w: 8, d: 8, r: 1.4 }, -26, 9, P, 3, 0.4), { tone: "mid" }), [A.slab({ x: PADDLE_X + 3, y: -4, w: 8, d: 8, r: 1.4 }, -26, 9, m("arm"))]);
  put("paddle.disc", S(G.disc(0, 3, 20, F, P), { tone: "mid" }) + L(G.circleOf(F, 3, 17.6, P) + G.circleOf(F, 3, 11, P), { tone: "lo" }) + D(G.dotsOf(F, 3, 14.3, 8, P, { all: true }), { size: 0.5 }), [A.disc(F, 0, 3, 20, m("disc"))], { attrs: 'data-move="paddle"' });
  put("paddle.boss", S(G.disc(3, 7, 6.4, F, P), { tone: "mid" }) + L(G.circleOf(F, 7, 3, P), { tone: "mid" }) + D([at([PADDLE_X + 7, 0, 0])], { size: 0.6 }), [A.disc(F, 3, 7, 6.4, m("boss"))], { attrs: 'data-move="paddle"' });
}

if (!process.argv.includes("--raw")) A.settle(R, P);
R.items.sort((a, b) => a.key - b.key);
const RODS = ["plunger.rodA", "plunger.neck", "plunger.rodB"];
const FOLLOW = { "coil.back": ["under", RODS], "coil.front": ["over", RODS], air: ["over", ["plunger.head", "bulkhead", "barrel", "stop"]] };

// ---------------------------------------------------------------- page
const SHOT = shoot();
const DATA = {
  FOLLOW, LIFT: { plunger: -STROKE * V[0], dart: TRAVEL * V[0] },
  P, V, STROKE, TRAVEL, RI, BI, PISTON, TUBE, DART, SEAR_DROP, TRIGGER_PULL, ROD_R, NECK_R, NOTCH,
  bore: SPEC.bore, barrelBore: SPEC.barrelBore, dartTravel: SPEC.dartTravel * 1000, rate: SPEC.rate, preload: SPEC.preload,
  rows: SHOT.rows.map((r) => r.map((v) => +v.toFixed(3))), exit: SHOT.exit, home: SHOT.home, speed: SHOT.speed,
};
const fps = Math.round(SHOT.speed / 0.3048);
console.log(`peak ${SHOT.peak.toFixed(1)} kPa, exit ${SHOT.exit.toFixed(1)} ms, ${SHOT.speed.toFixed(1)} m/s (${fps} ft/s), latch ${springForce(SPEC.stroke).toFixed(0)} N, ${R.items.length} items, ${R.solids.length} solids`);

const body = R.items.map((item) => `<g data-item="${item.name}" data-k="${item.key.toFixed(4)}"${item.piece ? ` data-move="${item.piece}"` : ""} ${item.attrs}>${item.svg}</g>`).join("");
const svg = k.figureSvg({
  width: WIDTH, height: HEIGHT,
  label: "A spring-powered foam dart blaster with the near half of its shell removed, held on a bench. A plunger with a rubber ring slides in a tube behind the barrel. Pulling its handle back squeezes a coil spring until a catch drops into a groove in the rod. The trigger pulls the catch out, the spring drives the plunger forward, the squeezed air pushes the foam dart down the barrel and onto a round target.",
  body: bench.join("") + body,
});
const live = `const DATA = ${JSON.stringify(DATA)};\n${readFileSync(join(HERE, "live.js"), "utf8")}`;
const steps = [["load", "Load"], ["prime", "Prime"], ["fire", "Fire"]];
const plate = k.plateHtml({
  fig: "Fig 1", title: "Foam dart blaster", hint: "Click to prime, click to fire", readout: "ready",
  keys: [
    { mark: "lit", label: "Foam dart" },
    { mark: "edge", label: "Plunger, spring and catch" },
    { mark: "dotted", label: "Air: closer dots, higher pressure" },
  ],
  body: `<div class="iso-stage" tabindex="0" role="button" aria-label="Foam dart blaster: press Space to prime, then to fire">${svg}</div>`,
});
const explain = `<ol class="steps">
<li data-step="prime"><button type="button" data-go="prime">Prime</button><p>Pulling the handle back drags the plunger ${STROKE} mm and squeezes the spring. The tube behind the dart fills with air.</p></li>
<li data-step="hold"><button type="button" data-go="hold">Catch</button><p>A catch pops up into a groove in the rod. It holds the spring at about ${springForce(SPEC.stroke).toFixed(0)} N, roughly the weight of 2 kg.</p></li>
<li data-step="fire"><button type="button" data-go="fire">Fire</button><p>The trigger drags the catch down. The spring throws the plunger forward and squeezes the air to about ${SHOT.peak.toFixed(0)} kPa above normal.</p></li>
<li data-step="flight"><button type="button" data-go="flight">Launch</button><p>A little air leaks past the seals, but most of it shoves the dart down the barrel. The dart leaves ${SHOT.exit.toFixed(0)} ms later at about ${SHOT.speed.toFixed(0)} m/s (${fps} ft/s).</p></li>
</ol><p class="note">The spring never touches the dart: air does the pushing. The shot plays about 200 times slower than life. Numbers come from a simulation of a typical single-shot spring blaster, not a measurement of one product.</p>`;
const css = `<style>
.iso-stage{cursor:pointer;touch-action:manipulation;outline-offset:6px;-webkit-tap-highlight-color:transparent}
.iso-stage:focus-visible{outline:1px solid var(--anatomy-muted)}
.iso-plate{padding:44px 8px 40px;overflow:hidden}
.slot{fill:var(--anatomy-shade-0)}
.coil-o{fill:none;stroke:var(--anatomy-hi);stroke-linecap:round;stroke-linejoin:round;stroke-width:calc(2.7px*var(--fit,1))}
.coil-i{fill:none;stroke:var(--anatomy-shade-3);stroke-linecap:round;stroke-linejoin:round;stroke-width:calc(1.5px*var(--fit,1))}
[data-coil="back"] .coil-o{stroke:var(--anatomy-mid)}
[data-coil="back"] .coil-i{stroke:var(--anatomy-shade-1)}
[data-air] circle{fill:var(--anatomy-hi);stroke:none}
.steps{list-style:none;margin:20px 0 0;padding:0;display:grid;grid-template-columns:repeat(4,1fr);gap:16px;color:var(--anatomy-text);font-size:13px;line-height:1.5}
.steps li{border-top:1px solid var(--anatomy-lo);padding-top:10px}
.steps li[data-on]{border-top-color:var(--anatomy-lit)}
.steps p{margin:4px 0 0}
.steps button{all:unset;cursor:pointer;color:var(--anatomy-text);font-weight:600;font-size:14px;padding:4px 0}
.steps button:hover,.steps li[data-on] button{color:var(--anatomy-strong)}
.steps button:focus-visible{outline:1px solid var(--anatomy-muted);outline-offset:3px}
.note{margin:18px 0 32px;color:var(--anatomy-muted);font-size:13px;line-height:1.55}
@media (max-width:560px){.steps{grid-template-columns:1fr 1fr}.iso-plate{padding:44px 2px 56px}}
</style>`;
const name = theme === "light" ? "foam-blaster-light.html" : "foam-blaster.html";
writeFileSync(join(HERE, name), k.pageHtml({ title: "How a foam dart blaster works", theme, width: 760, body: css + plate + explain, script: kitScript() + live }));
console.log("wrote", name);
A.auditOrExit(R, P, {});
