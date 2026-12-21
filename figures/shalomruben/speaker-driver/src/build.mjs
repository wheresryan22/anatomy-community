import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as k from "../../../../.skill/kit/iso-kit.mjs";
import * as G from "../../../../.skill/kit/lathe.mjs";
import { tubePieces, tubeSvg } from "../../../../.skill/kit/tube.mjs";
import { kitScript } from "../../../../.skill/scripts/inline-kit.mjs";
import { makeGeom, DRIVER, coneZ, spiderCentre, surroundCentre, tinsel } from "./geom.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const theme = process.argv.includes("--light") ? "light" : "dark";

const WIDTH = 600;
const HEIGHT = 330;

const BENCH = { x: -78, y: -132, w: 168, d: 206, r: 8 };
const BENCH_H = 10;
const FOOT_H = 5;
const BOX = { x: 28, y: -120, w: 50, d: 36, r: 2 };
const BOX_Z = 3;
const BOX_TOP = 37;
const FRONT = BOX.y + BOX.d;
const POSTS_FIT = [62, 72];

const P = k.fitProjection(
  [[-48.1, -48.1, 68], [-48.1, 48.1, 68], [48.1, -48.1, 68], [-31.1, 31.1, 0], [31.1, -31.1, 0], [44, -50, 0], ...k.boxCorners(BOX, 0, BOX_TOP), [POSTS_FIT[0] - 6, BOX.y + BOX.d + 22, 0]],
  WIDTH,
  HEIGHT,
  { pad: 18, azimuth: 45 },
);
const g = makeGeom(P, k.iso, k.cameraOf);
const at = (p) => k.iso(p, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (points, style) => k.dotsSvg(points, style);
const byDepth = (points) => [...points].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));

const YOKE = [[4, 0], [44, 0], [44, 5], [12, 5], [12, 25.4], [11.4, 26], [4, 26]];
const MAGNET = [[21, 5], [42, 5], [42, 20], [21, 20]];
const TOP_PLATE = [[15.8, 20], [44, 20], [44, 26], [15.8, 26]];
const FLANGE = [[28, 26], [44, 26], [44, 27.5], [28, 27.5]];
const SHELF = [[33, 38], [40.4, 38], [40.4, 39.5], [33, 39.5]];
const RIM = [[59, 62], [68, 62], [68, 64.5], [59, 64.5]];
const GASKET = [[61.5, 65.2], [67, 65.2], [67, 67.2], [61.5, 67.2]];
const COIL = [[12.55, 15], [14.95, 15], [14.95, 31], [12.55, 31]];
const FORMER = [[12.25, 13], [12.55, 13], [12.55, 41.6], [12.25, 41.6]];
const CONE = g.sheet(Array.from({ length: 31 }, (_, i) => { const r = 12.95 + (42.05 * i) / 30; return [r, coneZ(r)]; }), 0.8);
const CAP_BASE = coneZ(19) + 0.7;
const CAP = g.sheet(Array.from({ length: 25 }, (_, i) => { const r = (19 * i) / 24; return [r, CAP_BASE + 3.6 * Math.pow(Math.max(0, 1 - (r / 19) ** 2), 0.55)]; }), 0.6);
const LEG = [[41.2, 27.5], [41.2, 38.4], [42.6, 40.8], [59.6, 61.2]];

const TERM_TH = (-58 * Math.PI) / 180;
const TAB_TH = [(-61 * Math.PI) / 180, (-55 * Math.PI) / 180];
const TAB_Z = 30.6;
const KS = k.cameraOf(P).k;
const POSTS = [62, 72];
const POST_Z = 9;
const METER = { x: 31, z: 16, w: 22, h: 17 };
const PIVOT = [42, FRONT + 1, 18.5];
const NEEDLE = 11.5;
const KNOB = [67, 26];
const KNOB_R = 6;

function bench() {
  const out = [`<path class="iso-halo" d="${k.haloOf(BENCH, -BENCH_H - FOOT_H, BENCH_H, P)}"/>`];
  for (const [x, y] of byDepth(k.corners(BENCH, 20))) {
    out.push(S(k.cylinder(x, y, 7, -BENCH_H - FOOT_H, 1.6, P, 28), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.4, -BENCH_H - FOOT_H + 1.6, FOOT_H - 1.6, P, 28), { tone: "mid" }));
  }
  out.push(S(k.slabOf(BENCH, -BENCH_H, BENCH_H, P, 8, 1.6), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(BENCH, 5), 0, P), { tone: "lo" }));
  const screws = k.corners(BENCH, 10);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.2, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.5 }));
  const strip = { x: BENCH.x + BENCH.w - 16, y: BENCH.y + 18, w: 7, d: BENCH.d - 36, r: 1 };
  out.push(S(k.slabOf(strip, 0, 0.6, P, 3), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(strip.y + 4, strip.y + strip.d - 4, 4, 5, strip.x + 0.8, 0.6, [2, 3.6], P, "y");
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "mid" }));
  out.push(D([at([strip.x + 3.5, strip.y + 2, 0.6]), at([strip.x + 3.5, strip.y + strip.d - 2, 0.6])], { size: 0.45 }));
  const label = { x: -66, y: 50, w: 30, d: 16, r: 1.2 };
  out.push(S(k.slabOf(label, 0, 0.8, P, 4), { tone: "lo", crease: "none" }));
  out.push(L(k.planOutline(k.insetPlan(label, 1.6), 0.8, P, 4), { tone: "faint" }));
  [[4, 20], [4, 14], [4, 22]].forEach(([x0, len], i) => out.push(L(k.lineOnTop([label.x + x0, label.y + 4.5 + i * 3.5], [label.x + x0 + len, label.y + 4.5 + i * 3.5], 0.8, P), { tone: "lo", free: true })));
  out.push(D([at([label.x + 27, label.y + 3, 0.8]), at([label.x + 27, label.y + 13, 0.8])], { size: 0.4 }));
  return out.join("");
}

function supply() {
  const out = [`<path class="iso-halo" d="${k.haloOf(BOX, 0, BOX_TOP, P)}" style="opacity:.5"/>`];
  for (const [x, y] of byDepth(k.corners(BOX, 6))) out.push(S(k.cylinder(x, y, 3.2, 0, BOX_Z, P, 20), { tone: "lo" }));
  out.push(S(k.slabOf(BOX, BOX_Z, BOX_TOP - BOX_Z, P, 3, 0.8), { tone: "mid", inner: L(k.sideSeam(BOX, BOX_TOP - 5, P, 3), { tone: "faint" }) }));
  for (let i = 0; i < 6; i++) {
    const slot = { x: BOX.x + 8 + i * 5.6, y: BOX.y + 7, w: 2.2, d: 16, r: 1.1 };
    out.push(L(k.planOutline(slot, BOX_TOP, P, 3), { tone: "lo" }));
  }
  out.push(D([[BOX.x + 4, BOX.y + 4], [BOX.x + BOX.w - 4, BOX.y + 4], [BOX.x + 4, BOX.y + BOX.d - 4], [BOX.x + BOX.w - 4, BOX.y + BOX.d - 4]].map(([x, y]) => at([x, y, BOX_TOP])), { size: 0.45 }));
  const face = (x, z) => [x, FRONT + 1, z];
  out.push(g.box([METER.x, FRONT, METER.z], [1, 0, 0], [0, 1, 0], [0, 0, 1], METER.w, 1, METER.h, { tone: "mid" }));
  const win = [[METER.x + 1.6, METER.z + 1.6], [METER.x + METER.w - 1.6, METER.z + 1.6], [METER.x + METER.w - 1.6, METER.z + METER.h - 1.6], [METER.x + 1.6, METER.z + METER.h - 1.6]];
  out.push(`<path class="sp-dial" d="${g.poly(win.map(([x, z]) => face(x, z)))}"/>`);
  out.push(L(g.poly(win.map(([x, z]) => face(x, z))), { tone: "lo" }));
  const arc = [];
  for (let i = 0; i <= 40; i++) { const a = ((-50 + (100 * i) / 40) * Math.PI) / 180; arc.push(face(PIVOT[0] + 11 * Math.sin(a), PIVOT[2] + 11 * Math.cos(a))); }
  out.push(L(g.line(arc), { tone: "lo" }));
  let minor = "", major = "";
  for (let i = 0; i <= 10; i++) {
    const a = ((-50 + 10 * i) * Math.PI) / 180;
    const big = i % 5 === 0;
    const d = k.segment(face(PIVOT[0] + 11 * Math.sin(a), PIVOT[2] + 11 * Math.cos(a)), face(PIVOT[0] + (big ? 13.6 : 12.6) * Math.sin(a), PIVOT[2] + (big ? 13.6 : 12.6) * Math.cos(a)), P);
    if (big) major += d; else minor += d;
  }
  out.push(L(minor, { tone: "lo" }), L(major, { tone: "mid" }));
  out.push(D([at(face(PIVOT[0], PIVOT[2]))], { size: 0.9, tone: "mid" }));
  const KF = G.frameAlong([KNOB[0], FRONT, KNOB[1]], [0, 1, 0]);
  out.push(S(G.disc(0, 1.2, KNOB_R + 1.4, KF, P), { tone: "lo" }));
  out.push(S(G.disc(1.2, 6, KNOB_R, KF, P), { tone: "mid" }));
  out.push(k.fadedSvg(G.ribsOf(KF, 1.2, 6, KNOB_R, 36, P, { fade: [0.1, 0.55] }), { tone: "lo" }));
  out.push(S(G.disc(6, 6.3, 1.4, KF, P), { tone: "hi" })); // centre cap the pointer starts from
  for (let i = 0; i <= 10; i++) {
    const a = ((-135 + 27 * i) * Math.PI) / 180;
    const r0 = KNOB_R + 2.2, r1 = KNOB_R + (i % 5 === 0 ? 4.4 : 3.4);
    out.push(L(k.segment([KNOB[0] + r0 * Math.sin(a), FRONT, KNOB[1] + r0 * Math.cos(a)], [KNOB[0] + r1 * Math.sin(a), FRONT, KNOB[1] + r1 * Math.cos(a)], P), { tone: i % 5 === 0 ? "mid" : "lo", free: true }));
  }
  POSTS.forEach((x) => {
    const F = G.frameAlong([x, FRONT, POST_Z], [0, 1, 0]);
    out.push(S(G.solidOf([[0, 3.2], [1.4, 3.2], [1.4, 2.6], [3.6, 2.6], [3.6, 1.3], [4.6, 1.3]], F, P), { tone: "mid" }));
    out.push(L(G.circleOf(F, 3.6, 1.9, P), { tone: "faint" }));
  });
  out.push(g.box([BOX.x + 4, FRONT, 5], [1, 0, 0], [0, 1, 0], [0, 0, 1], 7, 1.2, 4.4, { tone: "mid" }));
  out.push(L(k.segment([BOX.x + 7.5, FRONT + 1.2, 5], [BOX.x + 7.5, FRONT + 1.2, 9.4], P), { tone: "faint" }));
  return out.join("");
}

const TABS = TAB_TH.map((th) => [54 * Math.cos(th), 54 * Math.sin(th), TAB_Z]);
const OUT = (p, d, z) => { const th = Math.atan2(p[1], p[0]); return [p[0] + d * Math.cos(th), p[1] + d * Math.sin(th), z]; };
const WIRES = [
  [[POSTS[0], FRONT + 4.6, POST_Z], [POSTS[0], FRONT + 9, POST_Z - 1], [POSTS[0] - 6, FRONT + 16, 2.2], [OUT(TABS[0], 16, 0)[0], OUT(TABS[0], 16, 0)[1], 3.4], OUT(TABS[0], 6, TAB_Z - 4), OUT(TABS[0], 2, TAB_Z), TABS[0]],
  [[POSTS[1], FRONT + 4.6, POST_Z], [POSTS[1], FRONT + 9, POST_Z - 1], [POSTS[1] - 6, FRONT + 20, 2.2], [OUT(TABS[1], 18, 0)[0], OUT(TABS[1], 18, 0)[1], 3.4], OUT(TABS[1], 6, TAB_Z - 4), OUT(TABS[1], 2, TAB_Z), TABS[1]],
];

function leads() {
  const out = [];
  const pieces = [];
  WIRES.forEach((route) => {
    const pts = G.fillet(route, 4, 7, { P, tube: 0.7 });
    for (const piece of tubePieces(pts, 0.7, P, { maxLength: 400 })) pieces.push(piece);
  });
  pieces.sort((a, b) => G.dot3(a.mid, G.viewOf(P)) - G.dot3(b.mid, G.viewOf(P)));
  for (const piece of pieces) out.push(tubeSvg(piece, { tone: "lo" }));
  return out.join("");
}

function terminal() {
  const out = [];
  const th = TERM_TH;
  const rad = [Math.cos(th), Math.sin(th), 0];
  const tan = [-Math.sin(th), Math.cos(th), 0];
  const o = [40 * rad[0] - 5 * tan[0], 40 * rad[1] - 5 * tan[1], 27.5];
  out.push(g.box(o, rad, tan, [0, 0, 1], 10, 10, 5.4, { tone: "mid" }));
  TAB_TH.forEach((t) => {
    const r2 = [Math.cos(t), Math.sin(t), 0], t2 = [-Math.sin(t), Math.cos(t), 0];
    const o2 = [49.6 * r2[0] - 1.1 * t2[0], 49.6 * r2[1] - 1.1 * t2[1], TAB_Z - 0.3];
    out.push(g.box(o2, r2, t2, [0, 0, 1], 4.4, 2.2, 0.6, { tone: "hi" }));
  });
  out.push(D(TABS.map((p) => at([p[0], p[1], p[2] + 0.3])), { size: 1.1, tone: "mid" }));
  out.push(D([at([42 * rad[0], 42 * rad[1], 32.9])], { size: 0.5 }));
  return out.join("");
}

function legs() {
  return [g.A + (Math.PI * 3) / 4, g.A + (Math.PI * 5) / 4].map((phi) => g.strip(LEG, phi, 9, 1.6, { tone: "mid" })).join("");
}

function screwsOn(r, z, angles) {
  return D(angles.map((a) => at(g.at(r, g.A + (a * Math.PI) / 180, z))), { size: 0.5 });
}

function ferrite() {
  const out = [];
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (const side of [1, -1]) for (let i = 0; i < 90; i++) { const p = at(g.cutAt(side * (21.8 + rnd() * 19.4), 5.8 + rnd() * 13.4)); out.push(`<circle class="sp-speck" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${(0.28 * KS).toFixed(2)}"/>`); }
  for (const side of [1, -1]) {
    for (const [z, letter] of [[15.4, "N"], [7.6, "S"]]) {
      const p = at(g.cutAt(side * 37.5, z));
      out.push(`<text class="sp-pole" x="${p[0].toFixed(1)}" y="${p[1].toFixed(1)}" font-size="${(4.4 * KS).toFixed(1)}">${letter}</text>`);
    }
  }
  return out.join("");
}

function coilTurns() {
  const out = [];
  for (const side of [1, -1]) for (const r of [13.15, 14.35]) for (let z = 15.6; z < 30.6; z += 1.2) {
    const p = at(g.cutAt(side * r, z));
    out.push(`<circle class="sp-turn" cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${(0.55 * KS).toFixed(2)}"/>`);
  }
  return out.join("");
}

function symbols() {
  const fs = (4.6 * KS).toFixed(1);
  const b = k.iso(g.cutAt(-19.5, 27.6), P);
  const e = k.iso(g.cutAt(0, 0), P);
  const eq = `<text class="sp-eq" x="${e[0].toFixed(1)}" y="${(e[1] + 11 * KS).toFixed(1)}" font-size="${fs}"><tspan class="sp-sym-f">F</tspan> = <tspan class="sp-sym-i">i</tspan> <tspan class="sp-sym-i">L</tspan> × <tspan class="sp-sym-b">B</tspan></text>`;
  return `<text class="sp-sym sp-sym-b" x="${b[0].toFixed(1)}" y="${b[1].toFixed(1)}" font-size="${fs}">B</text>` + eq;
}

function flux() {
  const r0 = 8, r1 = 31.5, z0 = 2.5, z1 = 23.4, rad = 3;
  const arc = (cr, cz, a0, a1) => Array.from({ length: 7 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / 6; return [cr + rad * Math.cos(a), cz + rad * Math.sin(a)]; });
  const loop = [[r1, z0 + rad], ...arc(r1 - rad, z1 - rad, 0, Math.PI / 2), ...arc(r0 + rad, z1 - rad, Math.PI / 2, Math.PI), ...arc(r0 + rad, z0 + rad, Math.PI, Math.PI * 1.5), ...arc(r1 - rad, z0 + rad, Math.PI * 1.5, Math.PI * 2)];
  // Arrowheads in the section plane: up the magnet (S to N), inward along the top plate, down the pole, outward along the back plate.
  const heads = [[r1, 12.75, 0, 1], [19.5, z1, -1, 0], [r0, 12.75, 0, -1], [19.5, z0, 1, 0]];
  const head = (side, [r, z, dr, dz]) => {
    const L = 1.5, B = 1.1, W = 1.2;
    const pts = [[r + dr * L, z + dz * L], [r - dr * B - dz * W, z - dz * B + dr * W], [r - dr * B + dz * W, z - dz * B - dr * W]];
    return `<path class="sp-flux-head" d="${g.poly(pts.map(([pr, pz]) => g.cutAt(side * pr, pz)))}"/>`;
  };
  return [1, -1].map((side) => `<path class="iso-line sp-flux" data-flow="" d="${g.poly(loop.map(([r, z]) => g.cutAt(side * r, z)))}"/>` + heads.map((h) => head(side, h)).join("")).join("");
}

const spiderNow = (x) => g.sheet(spiderCentre(x), 0.6);
const surroundNow = (x) => g.sheet(surroundCentre(x), 0.7);

const svg = k.figureSvg({
  width: WIDTH,
  height: HEIGHT,
  label:
    "A 5¼-inch woofer cut in half on a test bench, wired to a small bench supply. Turning the supply's voltage sends current through the voice coil in the magnet gap; the force Bl·i pushes the coil and cone out or in until the spider and surround push back equally.",
  body: [
    supply(),
    `<path data-part="needle" class="iso-line" data-tone="lit" data-free="end" d="" style="stroke-width:1"/>`,
    `<path data-part="pointer" class="iso-line" data-tone="hi" data-free="end" d="" style="stroke-width:1"/>`,
    `<path class="iso-halo" d="${k.haloOf({ x: -44, y: -44, w: 88, d: 88, r: 44 }, 0, 4, P)}"/>`,
    g.rev(YOKE, { edges: [0, 1, 2, 3, 6], tone: "mid" }),
    g.rev(MAGNET, { tone: "lo", cls: "sp-ferrite" }),
    g.rev(TOP_PLATE, { tone: "mid" }),
    g.rev(FLANGE, { tone: "mid" }),
    screwsOn(36, 27.5, [135, 180, 225]),
    terminal(),
    leads(),
    legs(),
    g.rev(SHELF, { tone: "mid" }),
    `<g data-part="spider-back">${g.rev(spiderNow(0), { steps: 30, tone: "lo", creases: false })}</g>`,
    `<path data-part="tinsel" class="iso-line sp-tinsel" d="${g.line(tinsel(0, TERM_TH))}"/>`,
    `<g data-part="moving">${g.rev(COIL, { tone: "lit", lit: true, cls: "sp-copper" })}${g.rev(FORMER, { tone: "mid" })}</g>`,
    g.rev(YOKE, { edges: [4, 5], tone: "mid" }),
    `<g data-part="moving">${g.rev(CONE, { steps: 48, tone: "hi" })}${g.rev(CAP, { steps: 40, tone: "hi" })}</g>`,
    g.rev(RIM, { tone: "mid" }),
    `<g data-part="surround-back">${g.rev(surroundNow(0), { steps: 40, tone: "mid", creases: false })}</g>`,
    g.rev(GASKET, { tone: "mid" }),
    D([135, 225].map((a) => at(g.at(64.25, g.A + (a * Math.PI) / 180, 67.2))), { size: 0.9, tone: "lo" }),
    g.cut(YOKE, { mat: "steel" }),
    g.cut(MAGNET, { mat: "ferrite", tone: "mid" }),
    ferrite(),
    g.cut(TOP_PLATE, { mat: "steel" }),
    g.cut(FLANGE, { mat: "steel" }),
    g.cut(SHELF, { mat: "steel" }),
    g.cut(RIM, { mat: "steel" }),
    g.cut(GASKET, { mat: "rubber", tone: "mid" }),
    `<g data-part="moving">${g.cut(FORMER, { mat: "paper", tone: "mid" })}${g.cut(COIL, { mat: "coil", tone: "lit" })}${coilTurns()}${g.cut(CONE, { mat: "paper", tone: "hi" })}${g.cut(CAP, { mat: "paper", tone: "hi", axis: true })}</g>`,
    flux(),
    `<g data-part="current"></g>`,
    symbols(),
    `<g data-part="spider-cut">${g.cut(spiderNow(0), { mat: "fabric", tone: "mid" })}</g>`,
    `<g data-part="surround-cut">${g.cut(surroundNow(0), { mat: "rubber", tone: "mid" })}</g>`,
  ],
});

const CSS = `<style>
.sp-cut{fill:var(--anatomy-top);stroke:none}
.sp-cut[data-m="ferrite"]{fill:var(--anatomy-shade-1)}
.sp-cut[data-m="paper"]{fill:var(--anatomy-shade-3)}
.sp-cut[data-m="rubber"]{fill:var(--anatomy-shade-0)}
.sp-cut[data-m="fabric"]{fill:var(--anatomy-shade-2)}
.sp-cut[data-m="coil"]{fill:var(--anatomy-lit-top)}
.sp-dial{fill:var(--anatomy-top);stroke:none}
.iso{--sp-cu:#c27838;--sp-cu-face:#ecc9a6;--sp-cu-line:#7a4518;--sp-fe:#505056;--sp-fe-side:#5c5c63;--sp-fe-top:#6a6a71;--sp-fe-speck:#8e8e96;--sp-fe-text:#f2f2f2;--sp-flux:#3d6fb8}
.iso[data-theme="dark"]{--sp-cu:#d98d4c;--sp-cu-face:#5b3a20;--sp-cu-line:#f0b27a;--sp-fe:#0b0b0d;--sp-fe-side:#0f0f12;--sp-fe-top:#141417;--sp-fe-speck:#4a4a52;--sp-fe-text:#9a9aa2;--sp-flux:#6f9fe6}
.sp-cut[data-m="ferrite"]{fill:var(--sp-fe)}
.sp-cut[data-m="coil"]{fill:var(--sp-cu-face)}
.sp-copper>.iso-shade,.sp-copper>.iso-top{fill:var(--sp-cu-face)!important;stroke:var(--sp-cu-face)!important}
.sp-copper>.iso-line{stroke:var(--sp-cu-line)}
.sp-ferrite>.iso-shade{fill:var(--sp-fe-side)!important;stroke:var(--sp-fe-side)!important}
.sp-ferrite>.iso-top{fill:var(--sp-fe-top)!important;stroke:var(--sp-fe-top)!important}
.sp-turn{fill:var(--sp-cu);stroke:var(--sp-cu-line);stroke-width:.3}
.sp-speck{fill:var(--sp-fe-speck)}
.sp-pole{fill:var(--sp-fe-text);font-family:ui-monospace,Menlo,monospace;font-weight:600;text-anchor:middle;dominant-baseline:central}
.sp-flux{stroke:var(--sp-flux);stroke-width:.9;fill:none;stroke-dasharray:1.6 3.2!important}
.sp-flux-head{fill:var(--sp-flux);stroke:none}
.sp-i{stroke:var(--anatomy-red);fill:none;stroke-linecap:round}
.sp-i-head{fill:var(--anatomy-red);stroke:none}
.sp-f{stroke:var(--anatomy-green);fill:none;stroke-linecap:round}
.sp-f-head{fill:var(--anatomy-green);stroke:none}
.sp-sym,.sp-eq{font-family:Georgia,"Times New Roman",serif;font-style:italic;font-weight:700;text-anchor:middle;dominant-baseline:central}
.sp-eq{fill:var(--anatomy-mid)}
.sp-sym-b{fill:var(--sp-flux)}.sp-sym-i{fill:var(--anatomy-red)}.sp-sym-f{fill:var(--anatomy-green)}
.sp-tinsel{stroke:var(--sp-cu);stroke-width:.8;fill:none}
</style>`;

const geomSrc = readFileSync(join(HERE, "geom.mjs"), "utf8").replace(/^export /gm, "");

const live = `
${geomSrc}
const P = ${JSON.stringify(P)};
const g = makeGeom(P, iso, cameraOf);
const { BL, RE, K, XMAX, VMAX } = DRIVER;
const FRONT = ${FRONT}, PIVOT = ${JSON.stringify(PIVOT)}, NEEDLE = ${NEEDLE}, KNOB = ${JSON.stringify(KNOB)}, KNOB_R = ${KNOB_R};
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const moving = [...svg.querySelectorAll('[data-part="moving"]')];
const spiderBack = svg.querySelector('[data-part="spider-back"]');
const spiderCut = svg.querySelector('[data-part="spider-cut"]');
const surroundBack = svg.querySelector('[data-part="surround-back"]');
const surroundCut = svg.querySelector('[data-part="surround-cut"]');
const tinselEl = svg.querySelector('[data-part="tinsel"]');
const currentEl = svg.querySelector('[data-part="current"]');
const KS = cameraOf(P).k;
// Current around the coil, drawn on the front (cut-away) half of its circle at mid-height.
// Positive current runs anticlockwise seen from above: out of the right-hand section toward the viewer,
// round the front and back into the left-hand section. With the field pointing inward that pushes the coil up.
function drawCurrent(amps, x) {
  const IMAX = VMAX / RE, share = Math.min(Math.abs(amps) / IMAX, 1);
  const fade = Math.min(Math.abs(amps) / 0.06, 1);
  if (fade < 0.02) { currentEl.innerHTML = ""; return; }
  const R = 13.75, z = 23 + x, T = g.T, V = [-g.T[1], g.T[0]];
  const at = (phi) => [R * (Math.cos(phi) * T[0] + Math.sin(phi) * V[0]), R * (Math.cos(phi) * T[1] + Math.sin(phi) * V[1]), z];
  const arc = Array.from({ length: 33 }, (_, i) => at(Math.PI * i / 32));
  const dir = amps > 0 ? -1 : 1;
  const mid = at(Math.PI / 2), d = [dir * T[0], dir * T[1], 0];
  const L = 1.6 + 2.2 * share, B = 0.6 + 0.8 * share, W = 0.9 + 1.4 * share;
  const head = [[mid[0] + d[0] * L, mid[1] + d[1] * L, z], [mid[0] - d[0] * B, mid[1] - d[1] * B, z + W], [mid[0] - d[0] * B, mid[1] - d[1] * B, z - W]];
  const op = fade.toFixed(2), w = ((0.35 + 1.1 * share) * KS).toFixed(2);
  // Force F = i L x B on the coil: straight up or down along the axis, drawn on both cut sections of the coil,
  // from its top edge upward or its bottom edge downward, as long as the push is strong.
  const up = amps > 0 ? 1 : -1, z0 = up > 0 ? 31.6 + x : 14.4 + x, len = 2.5 + 9 * share;
  const FL = 1.4 + 1.6 * share, FW = 0.9 + 1.1 * share, fw = ((0.45 + 1.0 * share) * KS).toFixed(2);
  let force = "";
  const fs = (4.6 * KS).toFixed(1);
  const label = (cls, p, dx, dy, ch) => { const q = iso(p, P); return '<text class="sp-sym ' + cls + '" style="opacity:' + op + '" x="' + (q[0] + dx * KS).toFixed(1) + '" y="' + (q[1] + dy * KS).toFixed(1) + '" font-size="' + fs + '">' + ch + '</text>'; };
  const labels = label("sp-sym-i", mid, 0, 4.2, "i") + label("sp-sym-f", g.cutAt(-13.75, z0 + up * len), -5.6, 0, "F");
  for (const side of [1, -1]) {
    const r = side * 13.75, tip = z0 + up * len;
    force += '<path class="sp-f" style="opacity:' + op + ';stroke-width:' + fw + '" d="' + g.line([g.cutAt(r, z0), g.cutAt(r, tip - up * FL * 0.6)]) + '"/>' +
      '<path class="sp-f-head" style="opacity:' + op + '" d="' + g.poly([g.cutAt(r, tip), g.cutAt(r - FW, tip - up * FL), g.cutAt(r + FW, tip - up * FL)]) + '"/>';
  }
  currentEl.innerHTML = '<path class="sp-i" style="opacity:' + op + ';stroke-width:' + w + '" d="' + g.line(arc) + '"/>' +
    '<path class="sp-i-head" style="opacity:' + op + '" d="' + g.poly(head) + '"/>' + force + labels;
}
const TERM_TH = ${TERM_TH};
const needle = svg.querySelector('[data-part="needle"]');
const pointer = svg.querySelector('[data-part="pointer"]');
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const model = (volts) => { const amps = volts / RE; const force = BL * amps; return { volts, amps, force, x: force / K }; };
const sign = (v, d) => (v > 0.005 ? "+" : v < -0.005 ? "−" : "") + Math.abs(v).toFixed(d);
let volts = 0, target = 0, cone = { x: 0, v: 0 }, meter = { a: 0, v: 0 }, knob = 0, drawnX = null;
let frame = 0, last = 0, clock = 0, touring = true, visible = false, idleTimer = 0;
function drawCone(x) {
  const t = translateAlong(P, [0, 0, x]);
  for (const el of moving) el.setAttribute("transform", t);
  const sp = g.sheet(spiderCentre(x), 0.6), su = g.sheet(surroundCentre(x), 0.7);
  spiderBack.innerHTML = g.rev(sp, { steps: 30, tone: "lo", creases: false });
  spiderCut.innerHTML = g.cut(sp, { mat: "fabric", tone: "mid" });
  surroundBack.innerHTML = g.rev(su, { steps: 40, tone: "mid", creases: false });
  surroundCut.innerHTML = g.cut(su, { mat: "rubber", tone: "mid" });
  tinselEl.setAttribute("d", g.line(tinsel(x, TERM_TH)));
}
function draw() {
  if (drawnX === null || Math.abs(cone.x - drawnX) > 0.01) { drawCone(cone.x); drawnX = cone.x; }
  const a = clamp(meter.a, -1.1, 1.1) * 50 * Math.PI / 180;
  needle.setAttribute("d", segment([PIVOT[0], PIVOT[1], PIVOT[2]], [PIVOT[0] + NEEDLE * Math.sin(a), PIVOT[1], PIVOT[2] + NEEDLE * Math.cos(a)], P));
  const k2 = knob / VMAX * 135 * Math.PI / 180;
  pointer.setAttribute("d", segment([KNOB[0] + 1.4 * Math.sin(k2), FRONT + 6.3, KNOB[1] + 1.4 * Math.cos(k2)], [KNOB[0] + (KNOB_R - 1) * Math.sin(k2), FRONT + 6.3, KNOB[1] + (KNOB_R - 1) * Math.cos(k2)], P));
  const m = model(volts);
  drawCurrent(m.amps, cone.x);
  const text = sign(m.volts, 1) + " V · " + sign(m.amps, 2) + " A · F " + sign(m.force, 1) + " N · cone " + sign(cone.x, 1) + " mm";
  if (readout.textContent !== text) readout.textContent = text;
  stage.setAttribute("aria-valuenow", m.volts.toFixed(1));
  stage.setAttribute("aria-valuetext", text);
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  const calm = still.matches;
  if (touring) { clock += dt; target = VMAX * 0.9 * Math.sin(clock * Math.PI * 2 / 5); }
  volts = calm ? target : volts + (target - volts) * (1 - Math.exp(-dt / 0.18));
  if (Math.abs(target - volts) < 0.002) volts = target;
  knob = volts;
  const m = model(volts);
  if (calm) { cone.x = m.x; cone.v = 0; meter.a = m.amps; meter.v = 0; }
  else {
    for (let i = 0; i < 4; i++) {
      cone.v += ((m.x - cone.x) * 34 - cone.v * 6.4) * dt / 4; cone.x += cone.v * dt / 4;
      meter.v += ((m.amps - meter.a) * 90 - meter.v * 13) * dt / 4; meter.a += meter.v * dt / 4;
    }
  }
  if (Math.abs(m.x - cone.x) < 0.003 && Math.abs(cone.v) < 0.003) { cone.x = m.x; cone.v = 0; }
  if (Math.abs(m.amps - meter.a) < 0.0005 && Math.abs(meter.v) < 0.0005) { meter.a = m.amps; meter.v = 0; }
  draw();
  const settled = !touring && volts === target && cone.v === 0 && meter.v === 0 && cone.x === m.x;
  frame = visible && !settled ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const steer = (next) => { touring = false; target = clamp(next, -VMAX, VMAX); clearTimeout(idleTimer); idleTimer = setTimeout(() => { touring = !still.matches; clock = 0; run(); }, 4000); run(); };
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
if (still.matches) touring = false;
stage.addEventListener("pointermove", (event) => {
  const box = svg.getBoundingClientRect();
  const share = clamp(((event.clientX - box.left) / box.width - 0.15) / 0.7, 0, 1);
  steer(Math.round((share * 2 - 1) * VMAX * 10) / 10);
});
stage.addEventListener("pointerleave", () => steer(target));
stage.addEventListener("keydown", (event) => {
  let to = null;
  if (event.key === "ArrowRight" || event.key === "ArrowUp") to = target + 0.6;
  if (event.key === "ArrowLeft" || event.key === "ArrowDown") to = target - 0.6;
  if (event.key === "Home" || event.key === "0") to = 0;
  if (event.key === "End") to = VMAX;
  if (to === null) return;
  event.preventDefault();
  steer(Math.round(to * 10) / 10);
});
draw();
`;

const body = k.plateHtml({
  fig: "Fig 1",
  title: "Speaker driver",
  hint: "Hover left and right to set the voltage",
  readout: "0.0 V · 0.00 A · F 0.0 N · cone 0.0 mm",
  keys: [
    { mark: "lit", label: "Voice coil: copper wire in 2 layers, each circle is one turn. It moves." },
    { mark: "dim", label: "Permanent magnet: dark ferrite ring, N on top, S below. It never moves." },
    { mark: "dotted", label: "The magnet's field, through the steel plates and across the gap" },
    { mark: "red", label: "Current around the coil: thicker when larger, the arrow flips when it reverses" },
    { mark: "green", label: "Force on the coil, F = i L × B (L: the coil's wire, B: the field): current across the inward field pushes the coil up, or down when the current reverses" },
    { mark: "raised", label: "Steel top plate, pole and back plate: they steer the field into the gap" },
    { mark: "flat", label: "Spider and surround: the springs that pull the cone back to rest" },
  ],
  caption: `The leads from the supply land on a terminal strip at the base of the frame, and a thin tinsel wire carries the current from there, along the spider, to the coil. The coil (drawn with thicker wire than a real 5¼-inch driver, so each turn shows) sits in a 3.8 mm gap where the magnet's field crosses from the top plate to the pole, so current through it makes a force F = Bl·i (Bl = ${DRIVER.BL} T·m) that pushes the coil, and the cone glued to it, out or in. The spider and surround stretch like springs (${DRIVER.K} N/mm), so the cone stops where they push back just as hard: x = F / k, up to ±${DRIVER.XMAX} mm here. Music is this same push, reversed thousands of times a second; the figure plays it slowed down.`,
  body: `${CSS}<div class="iso-stage" tabindex="0" role="slider" aria-label="Speaker driver: arrow keys change the voltage" aria-valuemin="${-DRIVER.VMAX}" aria-valuemax="${DRIVER.VMAX}" aria-valuenow="0">${svg}</div>`,
});

const name = theme === "light" ? "speaker-driver-light.html" : "speaker-driver.html";
writeFileSync(join(HERE, name), k.pageHtml({ title: "Speaker driver", theme, body, script: kitScript() + live }));
console.log("wrote", name);
