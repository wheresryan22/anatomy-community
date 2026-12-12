import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../../../.skill/kit/iso-kit.mjs";
import * as G from "../../../../.skill/kit/lathe.mjs";
import { tubePieces, tubeSvg } from "../../../../.skill/kit/tube.mjs";
import { kitScript } from "../../../../.skill/scripts/inline-kit.mjs";
import * as M from "./model.mjs";
import { makeParts } from "./parts.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const THEME = process.argv.includes("--light") ? "light" : "dark";
const { E } = M;
const shadeTag = (n, d) => { const t = G.toneOf(n, P); return t > 3 ? `<path class="iso-top" d="${d}"/>` : `<path class="iso-shade" data-shade="${t}" d="${d}"/>`; };

const WIDTH = 600;
const HEIGHT = 500;

// ---- world (mm). x across the engine, y toward the viewer, z up. The cut is the plane y = 0.
const ZC = E.zCrank;
const BORE_R = E.bore / 2;
const ZB = 210; // bottom of the bore, top of the crankcase
const DECK = M.TDC_PIN + E.pinToCrown + 1; // 1 mm squish at TDC
const DOME = { c: DECK - 49.8, r: 65.8 };
const DOME_A = Math.acos((DECK - DOME.c) / DOME.r);
const HEAD_TOP = 424;
const BOX_TOP = 500;
const COVER_TOP = 508;
const PLATE = { x: -175, y: -115, w: 350, d: 190, r: 10 };

const tilt = E.tilt;
const VALVES = [
  { name: "intake", side: -1, r: 17, timing: E.intake },
  { name: "exhaust", side: 1, r: 14.5, timing: E.exhaust },
].map((v) => {
  const axis = [v.side * Math.sin(tilt), 0, Math.cos(tilt)];
  const seat = [v.side * DOME.r * Math.sin(tilt), DOME.c + DOME.r * Math.cos(tilt)];
  const seatPoint = [seat[0], 0, seat[1]];
  const cam = [seat[0] + axis[0] * 109, seat[1] + axis[2] * 109];
  return { ...v, axis, seat, seatPoint, cam, toward: [-axis[0], -axis[2]], lobe: M.lobe(v.timing) };
});
const PLUG_Z = DOME.c + DOME.r;

const COIL_FIT = 128;
const P = k.fitProjection(
  [...k.boxCorners(PLATE, -19, 0), [0, 0, 540], [-160, 0, 400], [150, 30, 60], [90, -90, COVER_TOP], [COIL_FIT, -34, 440], [0, 0, 545], [-100, 60, 470], [100, 60, 470], [0, 60, 105]],
  WIDTH,
  HEIGHT,
  { pad: 28, azimuth: 58 },
);
const V = G.viewOf(P);
const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const FY = (x, z) => G.frameOf([x, 0, z], [0, 1, 0], [1, 0, 0], [0, 0, 1]);
const FX = (y, z) => G.frameOf([0, y, z], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
const FZ = (x, y) => G.frameOf([x, y, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
const circ = (cx, cz, r, n = 48, a0 = 0, a1 = Math.PI * 2) => Array.from({ length: n }, (_, i) => {
  const a = a0 + ((a1 - a0) * i) / (a1 - a0 === Math.PI * 2 ? n : n - 1);
  return [cx + r * Math.sin(a), cz + r * Math.cos(a)];
});
const xz = (poly, y = 0) => poly.map(([x, z]) => at([x, y, z]));
const polyPath = (poly, y = 0) => k.pathOf(xz(poly, y), true);
const area = (poly) => poly.reduce((s, [x0, z0], i) => { const [x1, z1] = poly[(i + 1) % poly.length]; return s + x0 * z1 - x1 * z0; }, 0) / 2;
const ccw = (poly) => (area(poly) < 0 ? [...poly].reverse() : poly);
const halfDisc = (r, n = 40) => Array.from({ length: n + 1 }, (_, i) => { const t = Math.PI + (Math.PI * i) / n; return [r * Math.cos(t), r * Math.sin(t)]; });
// a plan that ends square on the cut (y = 0) and is rounded at the back
const backRounded = (x0, x1, depth, r, n = 6) => {
  const corner = (cx, cy, t0, t1) => Array.from({ length: n + 1 }, (_, i) => { const t = t0 + ((t1 - t0) * i) / n; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; });
  return [[x1, 0], ...corner(x1 - r, -depth + r, 0, -Math.PI / 2), ...corner(x0 + r, -depth + r, -Math.PI / 2, -Math.PI), [x0, 0]];
};

const parts = makeParts(k, G, M, P, { valves: VALVES });

// ---- openings in the section plane, as (x, z) polygons
const CASE_OPEN = ccw(G.hullOf([...circ(0, ZC, 80, 72), [-BORE_R, ZC], [BORE_R, ZC], [BORE_R, ZB], [-BORE_R, ZB]]));
const BORE_OPEN = ccw([[-BORE_R, ZB], [BORE_R, ZB], [BORE_R, DECK], [-BORE_R, DECK]]);
const DOME_OPEN = ccw([...Array.from({ length: 33 }, (_, i) => { const a = -DOME_A + (2 * DOME_A * i) / 32; return [DOME.r * Math.sin(a), DOME.c + DOME.r * Math.cos(a)]; })]);
const portLine = (v) => {
  const s = v.side;
  const p0 = [v.seat[0] - s * 3, v.seat[1] + 6];
  const p1 = [s * 44, v.name === "intake" ? 396 : 392];
  const p2 = [s * 84, v.name === "intake" ? 400 : 396];
  return Array.from({ length: 17 }, (_, i) => {
    const t = i / 16;
    const c = [s * 30, p2[1]];
    return [(1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t * t * p2[0], (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t * t * p2[1]];
  });
};
const strip = (line, r) => {
  const left = [];
  const right = [];
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const d = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(...d);
    const n = [-d[1] / l, d[0] / l];
    left.push([p[0] + n[0] * r, p[1] + n[1] * r]);
    right.push([p[0] - n[0] * r, p[1] - n[1] * r]);
  });
  return ccw([...left, ...right.reverse()]);
};
const PORTS = VALVES.map((v) => ({ v, line: portLine(v), r: v.name === "intake" ? 12 : 11 }));
PORTS.forEach((p) => (p.open = strip(p.line, p.r)));
const along = (v, s, side = 0) => [v.seat[0] + v.axis[0] * s + v.axis[2] * side, v.seat[1] + v.axis[2] * s - v.axis[0] * side];
const WELLS = VALVES.map((v) => ccw(G.hullOf([...circ(v.cam[0], v.cam[1], 28, 48), along(v, 33, -16.5), along(v, 33, 16.5), along(v, 96, -16.5), along(v, 96, 16.5)])));
const PLUG_OPEN = ccw([[-12, PLUG_Z + 17], [12, PLUG_Z + 17], [12, BOX_TOP - 6], [-12, BOX_TOP - 6]]);

// ---- recess painter: back wall, visible inner walls, clipped to the opening
let clipId = 0;
const defs = [];
function clipOf(polys, id = `pe-c${clipId++}`) {
  defs.push(`<clipPath id="${id}">${polys.map((d) => `<path d="${d}"/>`).join("")}</clipPath>`);
  return id;
}
// union of an opening and the same opening pushed toward the viewer: where a part that straddles the cut can show
function sweepPaths(poly, depth) {
  const out = [polyPath(poly, 0), polyPath(poly, depth)];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    out.push(k.pathOf([at([p[0], 0, p[1]]), at([q[0], 0, q[1]]), at([q[0], depth, q[1]]), at([p[0], depth, p[1]])], true));
  });
  return out;
}
function wallsOf(poly, depth, skip = () => false) {
  const out = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    if (skip(p, q)) return;
    const d = [q[0] - p[0], q[1] - p[1]];
    const n = G.unit3([-d[1], 0, d[0]]); // inward for a counter-clockwise (x, z) polygon
    if (G.dot3(n, V) <= 0) return;
    const quad = [at([p[0], 0, p[1]]), at([q[0], 0, q[1]]), at([q[0], -depth, q[1]]), at([p[0], -depth, p[1]])];
    out.push(shadeTag(n, k.pathOf(quad, true)));
  });
  return out.join("");
}
function recess(poly, depth, { skip, extra = "" } = {}) {
  const id = clipOf([polyPath(poly)]);
  return `<g class="pe-cav" clip-path="url(#${id})"><path class="pe-back" d="${polyPath(poly, -depth)}"/>${wallsOf(poly, depth, skip)}${extra}${L(polyPath(poly, -depth), { tone: "faint" })}</g>`;
}
// concave inside of a half cylinder about z (the bore)
function boreInside() {
  const n = 40;
  const out = [];
  for (let i = 0; i < n; i++) {
    const t0 = Math.PI + (Math.PI * i) / n;
    const t1 = Math.PI + (Math.PI * (i + 1)) / n;
    const tm = (t0 + t1) / 2;
    const nIn = [-Math.cos(tm), -Math.sin(tm), 0];
    if (G.dot3(nIn, V) <= 0) continue;
    const q = [[t0, ZB], [t1, ZB], [t1, DECK], [t0, DECK]].map(([t, z]) => at([BORE_R * Math.cos(t), BORE_R * Math.sin(t), z]));
    out.push(shadeTag(nIn, k.pathOf(q, true)));
  }
  const arc = (z) => k.pathOf(Array.from({ length: 41 }, (_, i) => { const t = Math.PI + (Math.PI * i) / 40; return at([BORE_R * Math.cos(t), BORE_R * Math.sin(t), z]); }));
  out.push(L(arc(ZB + 7), { tone: "faint" }));
  return out.join("");
}
function domeInside() {
  const out = [];
  const rows = 8;
  const cols = 24;
  const C = [0, 0, DOME.c];
  const pt = (a, f) => G.add3(C, G.mul3([Math.sin(a) * Math.cos(f), Math.sin(a) * Math.sin(f), Math.cos(a)], DOME.r));
  const cells = [];
  for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) {
    const a0 = (DOME_A * i) / rows, a1 = (DOME_A * (i + 1)) / rows;
    const f0 = Math.PI + (Math.PI * j) / cols, f1 = Math.PI + (Math.PI * (j + 1)) / cols;
    const mid = pt((a0 + a1) / 2, (f0 + f1) / 2);
    const nIn = G.unit3(G.sub3(C, mid));
    if (G.dot3(nIn, V) <= 0) continue;
    cells.push({ d: G.dot3(mid, V), svg: shadeTag(nIn, k.pathOf([pt(a0, f0), pt(a0, f1), pt(a1, f1), pt(a1, f0)].map(at), true)) });
  }
  cells.sort((a, b) => a.d - b.d);
  return cells.map((c) => c.svg).join("");
}

// ---- static solids
const out = { back: [], recess: [], front: [] };
const B = out.back;

function base() {
  B.push(`<path class="iso-halo" d="${k.haloOf(PLATE, -19, 14, P)}"/>`);
  const byDepth = (pts) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));
  for (const [x, y] of byDepth(k.corners(PLATE, 24))) {
    B.push(S(k.cylinder(x, y, 8, -19, 1.6, P, 28), { tone: "lo" }));
    B.push(S(k.cylinder(x, y, 6.2, -17.4, 3.4, P, 28), { tone: "mid" }));
  }
  B.push(S(k.slabOf(PLATE, -14, 14, P, 8, 1.6), { tone: "mid" }));
  B.push(L(k.planOutline(k.insetPlan(PLATE, 6), 0, P), { tone: "lo" }));
  const screws = k.corners(PLATE, 12);
  B.push(L(screws.map(([x, y]) => k.ring(x, y, 2.6, 0, P, 16)).join(""), { tone: "lo" }));
  B.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  const label = { x: 92, y: 40, w: 64, d: 22, r: 1.5 };
  B.push(S(k.slabOf(label, 0, 0.8, P, 3), { tone: "lo", crease: "none" }));
  B.push(L(k.planOutline(k.insetPlan(label, 1.8), 0.8, P, 3), { tone: "faint" }));
  [[0, 40], [0, 30], [0, 18]].forEach(([dx, len], i) => B.push(L(k.lineOnTop([label.x + 6, label.y + 6 + i * 5], [label.x + 6 + len, label.y + 6 + i * 5], 0.8, P), { tone: "lo", free: true })));
  B.push(D([at([label.x + 3, label.y + label.d / 2, 0.8]), at([label.x + label.w - 3, label.y + label.d / 2, 0.8])], { size: 0.45 }));
  // engine mounts: rubber pad, steel block, bolt heads on the plate
  for (const x of [-62, 62]) {
    const plan = { x: x - 11, y: -64, w: 22, d: 58, r: 2 };
    B.push(S(k.slabOf(k.insetPlan(plan, -3), 0, 2, P, 3), { tone: "lo" }));
    B.push(S(k.slabOf(plan, 2, 7, P, 3, 0.4), { tone: "lo", crease: "none" }));
    B.push(S(k.slabOf(plan, 9, 17, P, 3, 0.6), { tone: "mid" }));
    for (const y of [-56, -14]) {
      for (const dx of [-17, 17]) {
        B.push(S(k.cylinder(x + dx, y, 3.4, 0, 2.4, P, 6), { tone: "mid" }));
        B.push(D([at([x + dx, y, 2.4])], { size: 0.45, tone: "lo" }));
      }
    }
  }
}

function crankcase() {
  const outline = ccw(G.hullOf([...circ(0, ZC, 104, 96), [-72, 26], [72, 26], [-86, ZB], [86, ZB]]));
  const F = FY(0, 0);
  const seam = L(k.pathOf(outline.filter(([x, z]) => z > 40 && x > 30).map(([x, z]) => at([x, -36, z]))), { tone: "faint" });
  B.push(S(G.prismOf(F, outline, -72, 0, P), { tone: "mid" }));
  // bolt bosses through the case halves, seen in section as bores
  const bolts = [[-92, 190], [92, 190], [-98, 92], [98, 92], [-52, 40], [52, 40]];
  B.push(bolts.map(([x, z]) => L(polyPath(circ(x, z, 3.4, 20)), { tone: "lo" })).join(""));
  // oil filler cap on the top right
  B.push(S(k.cylinder(74, -40, 7, ZB, 4, P, 28), { tone: "mid" }));
  B.push(S(k.cylinder(74, -40, 5.6, ZB + 4, 6, P, 28), { tone: "mid" }));
  B.push(L(k.knurl(74, -40, 5.6, ZB + 4, ZB + 10, 24, P), { tone: "lo" }));
}

function barrel() {
  B.push(S(k.extrude(halfDisc(62), ZB, 6, P), { tone: "mid" }));
  const fins = [];
  for (let z = ZB + 14; z + 3.2 < DECK - 4; z += 10.4) fins.push(z);
  let z = ZB + 6;
  for (const f of fins) {
    B.push(S(k.extrude(halfDisc(52), z, f - z, P), { tone: "mid", crease: "none" }));
    B.push(S(k.extrude(halfDisc(78, 56), f, 3.2, P), { tone: "mid" }));
    z = f + 3.2;
  }
  B.push(S(k.extrude(halfDisc(52), z, DECK - 2 - z, P), { tone: "mid", crease: "none" }));
  B.push(S(k.extrude(halfDisc(58), DECK - 2, 2, P), { tone: "lo" })); // head gasket
}

function head() {
  const core = backRounded(-78, 78, 78, 12);
  const fin = backRounded(-90, 90, 90, 16);
  B.push(S(k.extrude(core, DECK, 10, P), { tone: "mid" }));
  let z = DECK + 10;
  for (let f = DECK + 12; f + 3 < HEAD_TOP - 2; f += 10) {
    B.push(S(k.extrude(core, z, f - z, P), { tone: "mid", crease: "none" }));
    B.push(S(k.extrude(fin, f, 3, P), { tone: "mid" }));
    z = f + 3;
  }
  B.push(S(k.extrude(core, z, HEAD_TOP - z, P), { tone: "mid", crease: "none" }));
  // port bosses on both sides
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -92 : 78;
    B.push(S(k.extrude(backRounded(x0, x0 + 14, 26, 3), 378, 34, P), { tone: "mid" }));
  }
  const box = backRounded(-92, 92, 70, 10);
  B.push(S(k.extrude(box, HEAD_TOP, BOX_TOP - HEAD_TOP, P), { tone: "mid", inner: L(k.ringSeam(box, HEAD_TOP + 6, P), { tone: "faint" }) }));
  const cover = backRounded(-90, 90, 68, 9);
  B.push(S(k.extrude(cover, BOX_TOP, COVER_TOP - BOX_TOP, P, { bevel: 0.6 }), { tone: "mid" }));
  const bolts = [[-80, -58], [80, -58], [-80, -10], [80, -10], [-40, -60], [40, -60]];
  for (const [x, y] of bolts) {
    B.push(S(k.cylinder(x, y, 3.2, COVER_TOP, 2.2, P, 6), { tone: "mid" }));
    B.push(D([at([x, y, COVER_TOP + 2.2])], { size: 0.45, tone: "lo" }));
  }
  // grommet where the plug boot leaves the cover
  B.push(L(k.onTop(Array.from({ length: 13 }, (_, i) => { const t = Math.PI + (Math.PI * i) / 12; return [11 * Math.cos(t), 11 * Math.sin(t)]; }), COVER_TOP, P), { tone: "lo" }));
  B.push(k.faceTextSvg(k.topMatrix([-60, -36], COVER_TOP, P, "x"), "OHC 500", { size: 6, tone: "lo", anchor: "middle" }));
}

base();
const carbSvg = [];
function intakeSide() {
  // carburettor on a rubber stub, bell mouth facing away
  const y0 = 0;
  const z0 = 400;
  carbSvg.push(S(G.disc(0, 5, 15, G.frameOf([-92, y0, z0], [-1, 0, 0], [0, 1, 0], [0, 0, 1]), P), { tone: "mid" }));
  carbSvg.push(S(G.disc(5, 16, 13, G.frameOf([-92, y0, z0], [-1, 0, 0], [0, 1, 0], [0, 0, 1]), P), { tone: "lo", inner: L(G.arcOf(G.frameOf([-92, y0, z0], [-1, 0, 0], [0, 1, 0], [0, 0, 1]), 10.5, 13, P), { tone: "faint" }) }));
  carbSvg.push(S(k.slabOf({ x: -138, y: -15, w: 30, d: 30, r: 3 }, z0 - 17, 34, P, 3, 0.5), { tone: "mid" }));
  carbSvg.push(S(k.cylinder(-123, 0, 12, z0 - 40, 23, P, 32), { tone: "mid", inner: L(k.sideArc(-123, 0, 12, z0 - 31, P, 24), { tone: "faint" }) }));
  carbSvg.push(S(k.cylinder(-123, 0, 7, z0 + 17, 14, P, 28), { tone: "mid" }));
  carbSvg.push(S(k.cylinder(-123, 0, 8.5, z0 + 31, 3, P, 28), { tone: "mid" }));
  const bell = G.frameOf([-138, y0, z0], [-1, 0, 0], [0, 1, 0], [0, 0, 1]);
  carbSvg.push(S(G.lathe([[0, 0], [0, 13], [8, 14, 1], [13, 17, 1], [16, 21], [17.5, 21], [17.5, 0]], bell, P), { tone: "mid" }));
}
intakeSide();
B.push(...carbSvg);
crankcase();
barrel();
head();

// recesses
const R = out.recess;
R.push(recess(CASE_OPEN, 56, { skip: (p, q) => p[1] > ZB - 0.1 && q[1] > ZB - 0.1 }));
R.push(`<g class="pe-cav" clip-path="url(#${clipOf([polyPath(BORE_OPEN)])})"><path class="pe-back" d="${polyPath(BORE_OPEN)}"/>${boreInside()}</g>`);
R.push(`<g class="pe-cav" clip-path="url(#${clipOf([polyPath(DOME_OPEN)])})"><path class="pe-back" d="${polyPath(DOME_OPEN)}"/>${domeInside()}</g>`);
for (const p of PORTS) R.push(recess(p.open, p.r, { skip: (a, b) => Math.abs(a[0]) < 30 && Math.abs(b[0]) < 30 && false }));
for (const w of WELLS) R.push(recess(w, 24));
R.push(recess(PLUG_OPEN, 13));
const OPEN_LINES = [CASE_OPEN, BORE_OPEN, DOME_OPEN, ...PORTS.map((p) => p.open), ...WELLS, PLUG_OPEN];

// clips for parts that straddle the cut
const CLIP = {
  case: clipOf([polyPath(CASE_OPEN)], "pe-case"),
  piston: clipOf([...sweepPaths(BORE_OPEN, 44), ...sweepPaths(DOME_OPEN, 44), ...sweepPaths(CASE_OPEN, 44)], "pe-piston"),
  valves: clipOf([...WELLS.flatMap((w) => sweepPaths(w, 30)), ...sweepPaths(DOME_OPEN, 30), ...PORTS.flatMap((p) => sweepPaths(p.open, 30)), ...VALVES.flatMap((v) => sweepPaths(ccw([along(v, -2, -v.r - 1), along(v, -2, v.r + 1), along(v, 100, v.r + 1), along(v, 100, -v.r - 1)]), 30))], "pe-valves"),
  plug: clipOf([...sweepPaths(PLUG_OPEN, 20), ...sweepPaths(DOME_OPEN, 20), ...sweepPaths(ccw([[-9, PLUG_Z - 4], [9, PLUG_Z - 4], [9, COVER_TOP + 40], [-9, COVER_TOP + 40]]), 20)], "pe-plug"),
  gas: clipOf([polyPath(BORE_OPEN), polyPath(DOME_OPEN)], "pe-gas"),
};

// spark plug: thread, hex, insulator, terminal, long boot
function plug() {
  const F = G.frameOf([0, 0, PLUG_Z], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
  const o = [];
  o.push(S(G.disc(-2.4, 0, 1.2, F, P, { steps: 12 }), { tone: "hi" }));
  o.push(S(G.disc(0, 19, 7, F, P), { tone: "mid", inner: [4, 8, 12, 16].map((s) => L(G.arcOf(F, s, 7, P), { tone: "lo" })).join("") }));
  o.push(S(G.disc(19, 21, 9.5, F, P), { tone: "lo" }));
  const hex = Array.from({ length: 6 }, (_, i) => [10.4 * Math.cos((i * Math.PI) / 3 + 0.3), 10.4 * Math.sin((i * Math.PI) / 3 + 0.3)]);
  o.push(S(G.prismOf(F, hex, 21, 33, P), { tone: "mid" }));
  o.push(S(G.lathe([[33, 0], [33, 6], [36, 6], [38, 5.2, 1], [60, 5.2], [60, 0]], F, P), { tone: "hi", inner: [44, 48, 52].map((s) => L(G.arcOf(F, s, 5.2, P), { tone: "faint" })).join("") }));
  o.push(S(G.lathe([[56, 0], [56, 8.4], [62, 9.2, 1], [COVER_TOP - PLUG_Z, 9.2], [COVER_TOP - PLUG_Z + 4, 9.2], [COVER_TOP - PLUG_Z + 9, 7, 1], [COVER_TOP - PLUG_Z + 22, 6.4], [COVER_TOP - PLUG_Z + 22, 0]], F, P), { tone: "lo", inner: L(G.arcOf(F, COVER_TOP - PLUG_Z + 14, 6.6, P), { tone: "faint" }) }));
  return o.join("");
}

// exhaust: flange, header pipe, silencer on a bracket
function exhaust() {
  const o = [];
  const z0 = 396;
  const FL = G.frameOf([92, 0, z0], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  o.push(S(G.disc(0, 5, 16, FL, P), { tone: "mid" }));
  o.push(D(G.dotsOf(FL, 5, 12.5, 2, P, { all: true, phase: Math.PI / 2 }), { size: 0.5, tone: "mid" }));
  const route = G.fillet([[97, 0, z0], [124, 0, z0], [128, 0, 182]], 22, 9);
  for (const piece of tubePieces(route, 9, P, { maxLength: 400 })) o.push(tubeSvg(piece, { tone: "hi" }));
  const can = FZ(128, 0);
  o.unshift(S(k.slabOf({ x: 120, y: -46, w: 16, d: 14, r: 1.5 }, 0, 4, P, 3), { tone: "lo" }), S(k.slabOf({ x: 125, y: -40, w: 6, d: 16, r: 0.8 }, 4, 80, P, 2), { tone: "mid" }), D([at([128, -42, 4])], { size: 0.45, tone: "lo" }));
  o.push(S(G.disc(176, 182, 12, can, P), { tone: "mid" }));
  const body = [[56, 0], [56, 19], [58, 22.5, 1], [61, 24, 1], [171, 24, 1], [174, 22.5, 1], [176, 19], [176, 0]];
  const tail = G.frameOf([150.5, 0, 74], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  o.push(S(G.lathe(body, can, P), { tone: "hi", inner: [61, 171].map((s) => L(G.arcOf(can, s, 24, P), { tone: "lo" })).join("") + [82.4, 85.6, 146.4, 149.6].map((s) => L(G.arcOf(can, s, 24, P), { tone: "mid" })).join("") }));
  o.push(S(G.disc(-3, 12, 6, tail, P), { tone: "mid", inner: L(G.arcOf(tail, 4, 6, P), { tone: "faint" }) }));
  o.push(`<path class="pe-void" d="${G.circleOf(tail, 12, 4.4, P)}"/>`);
  return o.join("");
}

// ignition coil on a strap at the right of the cam box, and the HT lead to the plug boot
const BOOT_TOP = COVER_TOP + 22;
const COIL = [114, -34];
function ignition() {
  const o = [];
  o.push(S(k.slabOf({ x: 92, y: -40, w: 10, d: 12, r: 1 }, 456, 22, P, 2, 0.4), { tone: "mid" }));
  o.push(D([at([97, -28, 462]), at([97, -28, 472])], { size: 0.45, tone: "lo" }));
  o.push(S(k.cylinder(COIL[0], COIL[1], 14, 440, 50, P, 40, 0.6), { tone: "mid", inner: L([452, 467, 469, 478].map((z) => k.sideArc(COIL[0], COIL[1], 14, z, P, 32)).join(""), { tone: "faint" }) }));
  o.push(S(k.cylinder(COIL[0], COIL[1], 5, 490, 8, P, 24), { tone: "hi" }));
  o.push(L(k.ring(COIL[0], COIL[1], 9, 490, P, 32), { tone: "lo" }));
  const route = G.fillet([[0, 0, BOOT_TOP], [0, 0, BOOT_TOP + 10], [70, -14, BOOT_TOP + 10], [COIL[0], COIL[1], BOOT_TOP + 4], [COIL[0], COIL[1], 498]], 12, 8);
  for (const piece of tubePieces(route, 2.2, P, { maxLength: 400 })) o.push(tubeSvg(piece, { tone: "hi" }));
  return o.join("");
}

// ---- assemble
const pose = 105;
const MOVING = {
  crankBack: `<g clip-path="url(#${CLIP.case})"><g data-part="crank-back">${parts.crankBack(pose)}</g></g>`,
  rod: `<g data-part="rod">${parts.rod(pose)}</g>`,
  crankFront: `<g data-part="crank-front">${parts.crankFront(pose)}</g>`,
  piston: `<g clip-path="url(#${CLIP.piston})"><g data-part="piston" transform="${k.translateAlong(P, [0, 0, -M.fromTDC(pose)])}">${parts.piston()}</g></g>`,
};
const valveSvg = VALVES.map((v) => {
  const lift = parts.lift(v, pose);
  const move = k.translateAlong(P, G.mul3(v.axis, -lift));
  const sp = parts.spring(v, lift);
  const F = parts.valveFrame(v);
  const seatWasher = S(G.disc(34, 36.5, 12.5, F, P), { tone: "lo" });
  return `<g data-valve="${v.name}">${seatWasher}<g data-part="spring-back">${sp.back}</g><g data-part="valve" transform="${move}">${parts.valve(v)}</g><g data-part="spring-front">${sp.front}</g><g data-part="top" transform="${move}">${parts.retainer(v)}${parts.bucket(v)}</g><g data-part="cam">${parts.cam(v, pose)}</g></g>`;
}).join("");

const gasPath = (deg) => {
  const top = M.TDC_PIN - M.fromTDC(deg) + E.pinToCrown;
  return polyPath([[-BORE_R, top], [BORE_R, top], [BORE_R, DECK], [-BORE_R, DECK]]) + polyPath(DOME_OPEN);
};
const flowLine = (p) => k.pathOf(p.line.map(([x, z]) => at([x, -2, z])));

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label:
    "A single-cylinder air-cooled four-stroke engine cut in half down the bore. The piston slides in the finned cylinder, a connecting rod joins it to the crankshaft, and two overhead cams turning at half crank speed open the intake valve on the left and the exhaust valve on the right. The spark plug sits between them in the dome of the combustion chamber.",
  body: [
    `<defs>${defs.join("")}<radialGradient id="pe-flame" gradientUnits="userSpaceOnUse" cx="${at([0, 0, PLUG_Z - 3])[0]}" cy="${at([0, 0, PLUG_Z - 3])[1]}" r="10"><stop offset="0" stop-color="var(--pe-core)"/><stop offset="0.35" stop-color="var(--pe-hot)" stop-opacity="0.85"/><stop offset="1" stop-color="var(--pe-hot)" stop-opacity="0"/></radialGradient></defs>`,
    ...out.back,
    ...out.recess,
    OPEN_LINES.map((poly) => L(polyPath(poly), { tone: "mid" })).join(""),
    ...PORTS.map((p) => `<path class="iso-line pe-flow" data-flow-line="${p.v.name}" d="${flowLine(p)}"/>`),
    MOVING.crankBack,
    MOVING.rod,
    MOVING.crankFront,
    MOVING.piston,
    `<g clip-path="url(#${CLIP.gas})">${["fresh", "hot", "smoke"].map((kind) => `<path class="pe-gas" data-gas="${kind}" d="${gasPath(pose)}"/>`).join("")}<path class="pe-flash" data-part="flash" fill="url(#pe-flame)" d="${gasPath(pose)}"/></g>`,
    `<g clip-path="url(#${CLIP.valves})">${valveSvg}</g>`,
    `<g clip-path="url(#${CLIP.plug})">${plug()}</g>`,
    D([at([0, 0, PLUG_Z - 2.6]), at([1.2, 1, PLUG_Z - 3.4]), at([-1, 0.6, PLUG_Z - 3.2])], { size: 0.8, tone: "hi" }).replace("<g", '<g data-part="spark"'),
    exhaust(),
    ignition(),
    `<g data-part="drive">${parts.drive(pose)}</g>`,
  ],
});

const CSS = `
.pe-cav{--anatomy-top:#141414;--anatomy-shade-0:#0a0a0a;--anatomy-shade-1:#0c0c0c;--anatomy-shade-2:#0e0e0e;--anatomy-shade-3:#111}
.pe-back{fill:#080808}
.iso[data-theme="light"] .pe-cav{--anatomy-top:#e4e4e0;--anatomy-shade-0:#c9c9c5;--anatomy-shade-1:#d1d1cd;--anatomy-shade-2:#d8d8d4;--anatomy-shade-3:#dfdfdb}
.iso[data-theme="light"] .pe-back{fill:#c2c2be}
.pe-gas{opacity:0}.pe-gas[data-gas="fresh"]{fill:var(--pe-fresh)}.pe-gas[data-gas="hot"]{fill:var(--pe-hot)}.pe-gas[data-gas="smoke"]{fill:var(--pe-smoke)}
.pe-flash{opacity:0;pointer-events:none}.pe-void{fill:var(--anatomy-shade-0);stroke:var(--anatomy-lo);stroke-width:var(--anatomy-weight)}
.pe-flow{stroke:var(--anatomy-lit);stroke-dasharray:2 7;opacity:0;stroke-width:1}
.iso{--pe-core:#fff3d6;--pe-hot:#ff9a3c;--pe-fresh:#8fb3ff;--pe-smoke:#9a9a9a}
.iso[data-theme="light"]{--pe-core:#ffd27a;--pe-hot:#e8771a;--pe-fresh:#3e63dd;--pe-smoke:#5a5a5e}
`;

const DATA = {
  P,
  E,
  valves: VALVES.map(({ name, side, r, timing, axis, seat, seatPoint, cam, toward, lobe }) => ({ name, side, r, timing, axis, seat, seatPoint, cam, toward, lobe })),
  bore: BORE_R,
  deck: DECK,
  dome: DOME_OPEN,
  ports: PORTS.map((p) => p.line),
};
const strip2 = (src) => src.replace(/^import .*$/gm, "").replace(/^export /gm, "");
const latheSource = strip2(readFileSync(new URL("../../../../.skill/kit/lathe.mjs", import.meta.url), "utf8"));
const latheScript = `const G = (() => {${latheSource}\nreturn { viewOf, scaleOf, frameAlong, frameOf, pointOf, disc, lathe, prismOf, circleOf, arcOf, hullOf, dot3, add3, sub3, mul3, unit3, cross3, len3, lightOf, toneOf, radialOf };})();\n`;
const modelScript = `const M = (() => {${strip2(readFileSync(join(HERE, "model.mjs"), "utf8"))}\nreturn { E, RAD, wrap, crank, TDC_PIN, fromTDC, SWEPT, CLEAR, volume, STROKES, strokeOf, lobe, camTurn, turn2, liftOf };})();\n`;
const partsScript = strip2(readFileSync(join(HERE, "parts.mjs"), "utf8"));
const LIVE = readFileSync(join(HERE, "live.js"), "utf8").replace("__DATA__", JSON.stringify(DATA));

const body =
  `<style>${CSS}</style>` +
  k.plateHtml({
    fig: "Fig 1",
    title: "Four-stroke single, cut in half",
    hint: "Hover or ← → to turn · space",
    readout: "intake · crank 105° · 404 cc",
    keys: [
      { mark: "lit", label: "Piston: what the gas pushes, and what pushes the gas" },
      { mark: "raised", label: "Cam drive: a chain from an 18-tooth crank sprocket to two 36-tooth cam sprockets" },
      { mark: "dotted", label: "Charge entering and exhaust leaving through the ports" },
    ],
    caption:
      "A 500 cc air-cooled single, cut down the middle of the bore: 86 mm bore, 86 mm stroke, a 150 mm rod and 10:1 compression. One power stroke takes two turns of the crank. Intake: the piston falls and draws charge past the open intake valve. Compression: both valves shut, the charge is squeezed to a tenth of its volume. Power: the plug fires 10° before top centre and the burning gas drives the piston down. Exhaust: the piston rises and pushes the spent gas out past the exhaust valve. A roller chain on the front carries the drive from an 18-tooth sprocket on the crank nose to a 36-tooth sprocket on each camshaft, so the cams turn once for every two crank turns; at top centre on the compression stroke the three timing marks line up. Each valve's lift is read off its own lobe under a flat bucket.",
    body: `<div class="iso-stage" tabindex="0" role="slider" aria-label="Engine: arrow keys turn the crank, space starts or stops it" aria-valuemin="0" aria-valuemax="720" aria-valuenow="${pose}">${svg}</div>`,
  });

const page = k.pageHtml({ title: "Four-stroke engine", theme: THEME, body, script: kitScript() + latheScript + modelScript + partsScript + LIVE });
const name = THEME === "light" ? "piston-engine-light.html" : "piston-engine.html";
writeFileSync(join(HERE, name), page);
console.log("wrote", name, `${(page.length / 1024).toFixed(0)} KB`);
