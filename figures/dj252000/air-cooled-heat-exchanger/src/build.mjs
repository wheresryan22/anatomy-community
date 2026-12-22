import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { BASIS, solve } from "./model.mjs";
import * as k from "../../../../.skill/kit/iso-kit.mjs";
import * as G from "../../../../.skill/kit/lathe.mjs";
import { kitScript } from "../../../../.skill/scripts/inline-kit.mjs";
const HERE = dirname(fileURLToPath(import.meta.url));

const W = 1300, H = 850;
const P = k.fitProjection([[-176, 0, 195], [177, 0, 226], [-172, 84, -6], [172, 84, -6], [172, -84, -6], [-100, -30, 240]], W, H, { pad: 34, azimuth: 60 });
const S = (p, s = {}) => k.solidSvg(p, { tone: "mid", ...s }), L = (d, tone = "lo") => k.lineSvg(d, { tone }), D = (pts, size = 0.9, tone = "mid") => k.dotsSvg(pts.map((p) => k.iso(p, P)), { size, tone });
const path = (pts, close = true) => "M" + pts.map((p) => k.iso(p, P).map((v) => v.toFixed(1)).join(" ")).join("L") + (close ? "Z" : "");
const F = (d, cls, extra = "") => `<path class="${cls}" d="${d}" ${extra}/>`;
const X = (x0, x1, z0, z1, y = 0) => path([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]);   // rectangle on the cut plane
const cut = (...r) => F(X(...r), "cut");
const box = (x0, x1, y0, y1, z0, z1, s = {}) => S(k.extrude([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], z0, z1 - z0, P), s);
const circ = (x, y, r, z, n = 72) => path(Array.from({ length: n }, (_, i) => [x + r * Math.cos(i / n * 2 * Math.PI), y + r * Math.sin(i / n * 2 * Math.PI), z]));

const FANS = [-73, 73], R = 50, DECK = 103, RING0 = 66, FAN_Z = 90, YB = -65;
const ROWS = [141, 155, 174, 188], BACK = [-56, -42, -28, -14];
const COLX = [-140, 0, 140];

// ---------- below the deck
const plate = { x: -172, y: -84, w: 344, d: 168, r: 4 };
const column = (x, y) => S(k.slabOf({ x: x - 9, y: y - 9, w: 18, d: 18, r: 1 }, 0, 2, P, 2), {}) + D([[-7, -7], [7, -7], [-7, 7], [7, 7]].map(([a, b]) => [x + a, y + b, 2])) + box(x - 6, x + 6, y - 6, y - 4.4, 2, 90) + box(x - 0.8, x + 0.8, y - 4.4, y + 4.4, 2, 90) + box(x - 6, x + 6, y + 4.4, y + 6, 2, 90, { tone: "hi" });
let below = F(k.haloOf(plate, -6, 6, P), "iso-halo") + S(k.slabOf(plate, -6, 6, P, 4, 1)) + L(k.planOutline(k.insetPlan(plate, 5), 0, P), "faint");
for (const x of COLX) below += column(x, -62);
for (const c of FANS) {
  below += S(k.slabOf({ x: c - 20, y: -22, w: 40, d: 82, r: 2 }, 0, 7, P, 3, 0.8)) + D([[c - 16, -18, 7], [c + 16, -18, 7], [c - 16, 56, 7], [c + 16, 56, 7]]);
  below += S(k.cylinder(c, 0, 11, 7, 3, P)) + S(k.cylinder(c, 0, 7, 10, 24, P)) + L(k.sideArc(c, 0, 7, 17, P, 24) + k.sideArc(c, 0, 7, 27, P, 24), "lo");
  below += S(k.slabOf({ x: c - 13, y: 26, w: 26, d: 24, r: 2 }, 7, 2.5, P, 3));
  below += S(k.cylinder(c, 38, 10.5, 9.5, 20, P), { tone: "hi" }) + L(k.knurl(c, 38, 10.5, 11.5, 27, 34, P) + k.sideArc(c, 38, 10.5, 11.5, P) + k.sideArc(c, 38, 10.5, 27, P)) ;
  below += S(k.slabOf({ x: c + 10, y: 33, w: 6, d: 10, r: 1 }, 14, 9, P, 2), { tone: "hi" });
  const hull = []; for (let i = 0; i <= 24; i++) { const a = Math.PI + i / 24 * Math.PI; hull.push([c + 17 * Math.cos(a), 17 * Math.sin(a)]); } for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI; hull.push([c + 9 * Math.cos(a), 38 + 9 * Math.sin(a)]); }
  below += S(k.extrude(hull, 34, 9, P, { bevel: 0.8 }), { tone: "hi" }) + D([[c - 11, 2, 43], [c + 11, 2, 43], [c, 43, 43]]);
  below += S(k.cylinder(c, 0, 5, 43, 3, P)) + S(k.cylinder(c, 0, 2.6, 46, 44, P), { tone: "hi" });
}
let rings = "";
for (const c of FANS) {
  const fr = G.frameOf([c, 0, 0], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
  rings += S(G.solidOf([[RING0, 56], [RING0 + 1.5, 56], [RING0 + 8, 51], [100, 51]], fr, P), { tone: "hi", inner: L(G.arcOf(fr, 80, 51, P), "lo") });
}
let near = box(-146, 146, 62, 68, 90, 100) + box(140, 146, -68, 62, 90, 100);
for (const x of COLX) near += column(x, 62);
near += box(-146, 146, 62, 68, 90, 100, { tone: "hi" }) + L(path([[-146, 68, 92], [146, 68, 92]], false) + path([[-146, 68, 98], [146, 68, 98]], false), "lo");
for (const x of COLX) near += box(x - 8, x + 8, 68, 69, 91, 99) + D([[x - 5, 69, 93], [x + 5, 69, 93], [x - 5, 69, 97], [x + 5, 69, 97]]);

// ---------- deck with two fan openings
const holes = FANS.map((c) => circ(c, 0, R, DECK)).join("");
let deck = box(-150, 150, -70, 70, 100, DECK, { tone: "hi" });
let defs = "";
FANS.forEach((c, i) => {
  defs += `<clipPath id="hole${i}"><path d="${circ(c, 0, R, DECK)}"/></clipPath><clipPath id="throat${i}" clip-path="url(#hole${i})"><path d="${circ(c, 0, R, RING0)}"/></clipPath>`;
  deck += `<g clip-path="url(#hole${i})">${F(circ(c, 0, R, DECK), "bore")}${L(circ(c, 0, R, 80), "lo")}<g clip-path="url(#throat${i})"><use href="#below"/></g>${L(circ(c, 0, R, RING0), "mid")}`;
  deck += Array.from({ length: 6 }, (_, b) => `<path class="blade" data-fan="${i}" data-i="${b}"/>`).join("");
  deck += S(k.cylinder(c, 0, 10, FAN_Z - 4, 8, P), { tone: "hi" }) + L(k.ring(c, 0, 5, FAN_Z + 4, P), "mid") + D(Array.from({ length: 6 }, (_, b) => [c + 7.4 * Math.cos(b * 1.047), 7.4 * Math.sin(b * 1.047), FAN_Z + 4]));
  deck += `</g>` + L(circ(c, 0, R, DECK), "hi") + L(circ(c, 0, R + 4, DECK), "lo") + D(Array.from({ length: 24 }, (_, b) => [c + 52 * Math.cos(b * Math.PI / 12), 52 * Math.sin(b * Math.PI / 12), DECK]), 0.8);
});
deck += L(path([[-146, 62, DECK], [146, 62, DECK], [146, 0, DECK]], false) + path([[-146, 62, DECK], [-146, 0, DECK]], false), "lo") + D(Array.from({ length: 28 }, (_, i) => [-141 + i * 10.44, 66, DECK]), 0.7);

// ---------- plenum (near half removed), air, frame
const airMark = (x, y, a, b, o, hot) => `<path data-x="${x}" data-y="${y}" data-a="${a}" data-b="${b}" data-o="${o}" class="${hot ? "hot" : ""}"/>`;
let plenum = box(-146, -143, YB, 0, DECK, 133) + cut(-146, -143, DECK, 133);
plenum += `<g class="air">${FANS.flatMap((c) => [-30, 0, 30].flatMap((d, j) => [0, 0.5].map((o) => airMark(c + d, 0, 100, 131, o + j * 0.17)))).join("")}</g>`;
plenum += box(-1.5, 1.5, YB, 0, DECK, 133) + cut(-1.5, 1.5, DECK, 133) + box(143, 146, YB, 0, DECK, 133) + cut(143, 146, DECK, 133) + D([[146, -10, 108], [146, -30, 108], [146, -50, 108], [146, -10, 128], [146, -30, 128], [146, -50, 128]]);
let bundle = box(-150, 150, YB - 5, YB, 128, 200, { tone: "hi" });
for (const x of [-60, 60]) bundle += box(x - 4, x + 4, YB, 0, 128, 134.6) + cut(x - 4, x + 4, 128, 134.6);

// ---------- headers
const cavity = (id, x0, x1, z0, z1, rows, side) => {       // inside of a header, seen through the cut
  defs += `<clipPath id="${id}"><path d="${X(x0, x1, z0, z1)}"/></clipPath>`;
  const fr = G.frameOf([x0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  let s = F(X(x0, x1, z0, z1), "deep") + F(path([[x0, 0, z0], [x0, YB, z0], [x0, YB, z1], [x0, 0, z1]]), "wall") + F(path([[x0, 0, z0], [x1, 0, z0], [x1, YB, z0], [x0, YB, z0]]), "floor");
  for (const y of BACK) for (const z of rows) s += F(G.circleOf(G.frameOf([x0, y, z], [1, 0, 0], [0, 1, 0], [0, 0, 1]), 0, 3, P), "mouth");
  return `<g clip-path="url(#${id})">${s}</g>`;
};
const ring = (x0, x1, z0, z1, a0, a1, b0, b1) => F(X(x0, x1, z0, z1) + X(a0, a1, b0, b1), "cut", 'fill-rule="evenodd"');
const plug = (x, y, z) => S(G.disc(0, 1.2, 4.4, G.frameAlong([x, y, z], [1, 0, 0]), P)) + S(G.disc(1.2, 4.6, 3, G.frameAlong([x, y, z], [1, 0, 0]), P, { steps: 6 }), { tone: "hi" });
const nozzle = (z0, z1, zf0, zf1, cls, bolts) => {
  const c = (ro, ri) => { const p = []; for (let i = 0; i <= 30; i++) { const a = i / 30 * Math.PI; p.push([163 + ro * Math.cos(a), -ro * Math.sin(a)]); } for (let i = 30; i >= 0; i--) { const a = i / 30 * Math.PI; p.push([163 + ri * Math.cos(a), -ri * Math.sin(a)]); } return p; };
  const pipe = S(k.extrude(c(9, 6.5), z0, z1 - z0, P, { convex: false }), { tone: "hi" }) + cut(154, 156.5, z0, z1) + cut(169.5, 172, z0, z1);
  const fl = S(k.extrude(c(14.5, 6.5), zf0, zf1 - zf0, P, { convex: false }), { tone: "hi" }) + cut(148.5, 156.5, zf0, zf1) + cut(169.5, 177.5, zf0, zf1) + D([0.35, 1.13, 2.0, 2.79].map((a) => [163 + 11.8 * Math.cos(a), -11.8 * Math.sin(a), zf1]), 1.2, "hi");
  return bolts ? pipe + fl : fl + pipe;
};
const inner = F(X(156.5, 169.5, 192, 195), "deep") + `<path class="f-in fluid" d="${X(156.5, 169.5, 192, 226)}"/>`, outer = F(X(156.5, 169.5, 134, 137), "deep") + `<path class="f-out fluid" d="${X(156.5, 169.5, 104, 137)}"/>`;

const rear = box(-176, -150, YB, 0, 134, 195, { tone: "hi" }) + ring(-176, -150, 134, 195, -173, -153, 137, 192) + cavity("cvR", -173, -153, 137, 192, ROWS) + ROWS.map((z) => cut(-178, -172, z - 2.6, z + 2.6)).join("") + `<path class="f-turn fluid" d="${X(-173, -153, 137, 192)}"/>`
  + S(k.cylinder(-163, -34, 4, 195, 2, P)) + S(k.cylinder(-163, -34, 2.4, 197, 8, P), { tone: "hi" }) + S(k.cylinder(-163, -34, 4, 205, 2.5, P));
const front = (z0, z1, rows, id, cls) => {
  let s = box(150, 176, YB, 0, z0, z1, { tone: "hi" });
  for (const y of BACK) for (const z of rows) s += plug(176, y, z);
  return s + ring(150, 176, z0, z1, 153, 173, z0 + 3, z1 - 3) + cavity(id, 153, 173, z0 + 3, z1 - 3, rows) + `<path class="${cls} fluid" d="${X(153, 173, z0 + 3, z1 - 3)}"/>` + rows.map((z) => cut(172.8, 178, z - 2.6, z + 2.6)).join("");
};

// ---------- tubes: whole ones behind, sectioned ones in the cut plane
let tubes = "";
for (const y of BACK) for (const z of ROWS) {
  const fr = G.frameOf([0, y, z], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  tubes += S(G.disc(-150, 150, 3.8, fr, P), {}) + S(G.disc(-146, 146, 6.2, fr, P), { tone: "mid" });
  let d = ""; for (let x = -143; x < 146; x += 3.5) d += G.arcOf(fr, x, 6.2, P, { steps: 24 });
  tubes += `<path class="fin" d="${d}"/>`;
}
const grad = (id) => { const a = k.iso([150, 0, 0], P), b = k.iso([-150, 0, 0], P); return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${a[0].toFixed(1)}" y1="${a[1].toFixed(1)}" x2="${b[0].toFixed(1)}" y2="${b[1].toFixed(1)}">${Array.from({ length: 11 }, (_, i) => `<stop offset="${i * 10}%"/>`).join("")}</linearGradient>`; };
// iso lines run diagonally: use a gradient along the projected tube, flattened by a horizontal axis
defs += ["g1", "g2"].map(grad).join("").replace(/y1="[^"]*"/g, 'y1="0"').replace(/y2="[^"]*"/g, 'y2="0"');
let section = "";
ROWS.forEach((z, i) => {
  section += F(X(-146, 146, z - 6.2, z + 6.2), "finback");
  let d = ""; for (let x = -146; x <= 146.1; x += 3.5) d += path([[x, 0, z - 6.2], [x, 0, z + 6.2]], false);
  section += `<path class="fincut" d="${d}"/>` + cut(-153, 153, z - 4.1, z + 4.1) + `<path d="${X(-153, 153, z - 3, z + 3)}" fill="url(#${i > 1 ? "g1" : "g2"})"/>`;
});
let top = "";
for (const x of [-60, 60]) top += box(x - 4, x + 4, YB, 0, 194.4, 199, { tone: "hi" }) + cut(x - 4, x + 4, 194.4, 199) + D([[x, -8, 199], [x, -32, 199], [x, -57, 199]]);
top += `<g class="air">${[-110, -20, 20, 110].flatMap((x, j) => [0, 0.5].map((o) => airMark(x, -34, 202, 240, o + j * 0.13, true))).join("")}</g>`;

// ---------- streamlines on the cut plane
const stream = (pts) => { const f = G.fillet(pts.map(([x, z]) => [x, 0, z]), 5).map((p) => [+p[0].toFixed(2), +p[2].toFixed(2)]); const at = [0]; for (let i = 1; i < f.length; i++) at.push(+(at[i - 1] + Math.hypot(f[i][0] - f[i - 1][0], f[i][1] - f[i - 1][1])).toFixed(2)); return { pts: f, at, total: at.at(-1) }; };
const cross = (S, ax, v, nth) => { let n = 0; for (let i = 1; i < S.pts.length; i++) { const a = S.pts[i - 1][ax] - v, b = S.pts[i][ax] - v; if (a * b < 0 && n++ === nth) return +(S.at[i - 1] + (S.at[i] - S.at[i - 1]) * a / (a - b)).toFixed(1); } throw Error("no crossing"); };
const STREAMS = [[[160, 226], [160, 188], [-167, 188], [-167, 141], [160, 141], [160, 104]], [[166, 226], [166, 174], [-159, 174], [-159, 155], [166, 155], [166, 104]]].map(stream);
for (const s of STREAMS) s.marks = [cross(s, 1, 193.5, 0), cross(s, 0, 151.5, 0), cross(s, 0, -151.5, 0), cross(s, 0, -151.5, 1), cross(s, 0, 151.5, 1), cross(s, 1, 135.5, 0)];
const flow = STREAMS.map((s, i) => `<g class="bead" data-stream="${i}">${"<path/>".repeat(34)}</g>`).join("");

// ---------- labels
const PARTS = [
  ["Inlet nozzle", "Flanged connection that brings hot process fluid into the upper header box.", "R", [172, 0, 214]],
  ["Inlet header box", "Upper half of the split header. Spreads the flow over the tubes of pass 1.", "R", [174, 0, 186]],
  ["Split gap", "Physical gap between the two boxes, so each pass can grow by its own amount.", "R", [176, -20, 164.5]],
  ["Plug sheet and plugs", "Outer header wall. One threaded plug faces each tube, for cleaning, rolling and plugging.", "R", [180.6, -56, 188]],
  ["Outlet header box", "Lower half of the split header. Collects the cooled fluid leaving pass 2.", "R", [174.5, 0, 140]],
  ["Outlet nozzle", "Flanged connection that takes the cooled fluid away.", "R", [172, 0, 120]],
  ["Tubesheet", "Inner header wall that the tube ends are expanded or welded into.", "T", [151.5, 0, 193]],
  ["Finned tubes, pass 1", "Upper rows. Hottest fluid, flowing from the split header to the rear header.", "T", [15, 0, 188]],
  ["Finned tubes, pass 2", "Lower rows. Fluid returns here and meets the coldest air first.", "L", [-128, 0, 141]],
  ["Rear (return) header", "One floating box that turns the fluid from pass 1 down into pass 2.", "L", [-176, 0, 165]],
  ["Vent", "High-point connection for releasing trapped gas when filling or draining.", "L", [-165, -34, 203]],
  ["Side frame", "Channel that holds the bundle together and carries its weight. Near one removed here.", "T", [-90, -70, 200]],
  ["Tube keeper", "Cross bar that holds the tube rows down; a matching support sits underneath.", "T", [-60, -36, 199]],
  ["Plenum chamber", "Box that spreads fan air evenly under the bundle. Near half removed here.", "L", [-144.5, 0, 112]],
  ["Axial fan", "Pushes ambient air up through the bundle (forced draft).", "L", [-112, 4, 90]],
  ["Fan ring", "Close-fitting shroud with a flared inlet that limits tip leakage.", "L", [-110, 41, 71]],
  ["Motor", "Electric motor, one for each fan.", "B", [-73, 48, 18]],
  ["Belt drive", "V-belts and sheaves inside a guard. They step motor speed down to fan speed.", "B", [73, 46, 39]],
  ["Support column", "Steel leg that lifts the fans clear of grade so air can enter from below.", "B", [140, 67, 40]],
];
const place = { L: [], R: [], T: [], B: [] };
PARTS.forEach((p, i) => place[p[2]].push({ n: i + 1, name: p[0], t: k.iso(p[3], P) }));
const spread = (a, ax, from, to) => { a.sort((p, q) => p.t[ax] - q.t[ax]); a.forEach((p, i) => (p.v = a.length > 1 ? from + (to - from) * i / (a.length - 1) : (from + to) / 2)); };
spread(place.R, 1, 235, 640);
spread(place.L, 1, 60, 560); spread(place.T, 0, 500, 1080); spread(place.B, 0, 260, 960);
const posOf = { L: (p) => [232, p.v, "end", -17], R: (p) => [1112, p.v, "start", 17], T: (p) => [p.v, p.y ?? 40, "start", 17], B: (p) => [p.v, p.y ?? 815, "start", 17] };
const labels = Object.entries(place).flatMap(([side, list]) => list.map((p) => {
  const [x, y, anchor, dx] = posOf[side](p), [tx, ty] = p.t, l = Math.hypot(tx - x, ty - y), ux = x + (tx - x) / l * 12, uy = y + (ty - y) / l * 12;
  return `<g class="pin" data-pin="${p.n}"><path class="lead0" d="M${ux.toFixed(1)} ${uy.toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}"/><path class="lead" d="M${ux.toFixed(1)} ${uy.toFixed(1)}L${tx.toFixed(1)} ${ty.toFixed(1)}"/><circle class="land" cx="${tx.toFixed(1)}" cy="${ty.toFixed(1)}" r="3"/><circle class="num" cx="${x}" cy="${y.toFixed(1)}" r="12"/><text class="n" x="${x}" y="${(y + 4.5).toFixed(1)}" text-anchor="middle">${p.n}</text><text class="name" x="${x + dx}" y="${(y + 5).toFixed(1)}" text-anchor="${anchor}">${p.name}</text></g>`;
})).join("");

const M = solve();
const STAGES = [
  ["Inlet nozzle", "Hot fluid enters through the inlet nozzle on top of the upper header box."],
  ["Inlet header", "The upper box of the split header spreads the fluid across the pass 1 tubes."],
  ["Pass 1 tubes", "The fluid runs the full length of the upper tubes, giving up heat to air rising past the fins."],
  ["Rear header", "The rear header is a single box, so the fluid turns down and enters the lower tubes."],
  ["Pass 2 tubes", "The fluid returns through the lower tubes, which meet the coldest air first."],
  ["Outlet header", "The lower box of the split header collects the cooled fluid. It never touches the hot box above."],
  ["Outlet nozzle", "Cooled fluid leaves through the outlet nozzle under the lower header box."],
].map(([name, text]) => ({ name, text }));
const COLS = [[40, [38, 98, 176]], [80, [32, 140, 176]], [115, [222, 160, 30]], [145, [224, 104, 32]], [185, [200, 36, 30]]];
const DATA = { P, M, B: BASIS, FANS, FAN_Z, STREAMS, STAGES, COLS };
const lowerBox = front(134, 162, ROWS.slice(0, 2), "cvB", "f-out"), upperBox = front(167, 195, ROWS.slice(2), "cvT", "f-in");   // before defs is read
const svg = k.figureSvg({ width: W, height: H, label: "Cutaway of a forced-draft air cooled heat exchanger with a split header. Hot fluid enters the inlet nozzle, fills the upper header box, runs through the upper finned tubes to the rear header, turns down, returns through the lower tubes to a separate lower header box and leaves by the outlet nozzle. Two fans push air up through the tubes.",
  body: [`<defs>${defs}</defs>`, `<g id="below">${below}</g>`, rings, near, deck, plenum, bundle, rear, tubes, nozzle(108, 134, 104, 108, "f-out", false),
    lowerBox, outer, upperBox, nozzle(195, 222, 222, 226, "f-in", true), inner, section, top, flow,
    labels, `<g id="tracer"><circle id="dot" r="9"/><rect x="-30" y="-36" width="60" height="21" rx="4"/><text id="tag" y="-21" text-anchor="middle"></text></g>`].join("") });
const html = readFileSync(join(HERE, "page.txt"), "utf8")
  .replace("/*ISO*/", () => k.ISO_CSS).replace("<!--SVG-->", () => svg)
  .replace("<!--STEPS-->", STAGES.map((s) => `<button type="button" aria-pressed="false">${s.name}</button>`).join(""))
  .replace("<!--PARTS-->", PARTS.map((p, i) => `<li data-pin="${i + 1}"><b>${i + 1}</b><div><strong>${p[0]}</strong><span>${p[1]}</span></div></li>`).join(""))
  .replace("/*LIVE*/", () => (kitScript() + "\n{\nconst DATA=" + JSON.stringify(DATA) + ";\n" + readFileSync(join(HERE, "live.js"), "utf8") + "\n}").replace(/<\/(script)/gi, "<\\/$1"));
writeFileSync(join(HERE, "air-cooled-heat-exchanger.html"), html);
console.log("wrote", (html.length / 1024).toFixed(0) + " KB", "scale", P.scale.toFixed(2));
