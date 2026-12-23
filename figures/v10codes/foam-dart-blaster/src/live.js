const { P, V, STROKE, TRAVEL } = DATA;
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const readout = document.querySelector("[data-readout]");
const movers = {};
for (const node of svg.querySelectorAll("[data-move]")) (movers[node.dataset.move] ??= []).push(node);
const still = matchMedia("(prefers-reduced-motion: reduce)");
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => { t = clamp(t); return t * t * t * (t * (6 * t - 15) + 10); };

const V3 = V;

// ---- coil spring: one helix, split into the half behind the rod and the half in front
const coilNodes = {};
for (const side of ["back", "front"]) {
  const host = svg.querySelector('[data-coil="' + side + '"]');
  host.innerHTML = '<path class="coil-o"/><path class="coil-i"/>';
  coilNodes[side] = [...host.children];
}
const TURNS = 8, COIL_R = 8.6, PER = 28;
function coilAt(x0, x1) {
  const parts = { back: "", front: "" };
  let side = null;
  const n = TURNS * PER;
  for (let i = 0; i <= n; i++) {
    const a = (i / PER) * Math.PI * 2, t = i / n;
    // the end turns close up flat, like a ground spring
    const s = clamp((t - 0.06) / 0.88);
    const c = Math.cos(a), d = Math.sin(a);
    const p = iso([x0 + 1 + (x1 - x0 - 2) * s, c * COIL_R, d * COIL_R], P);
    const next = c * V3[1] + d * V3[2] >= 0 ? "front" : "back";
    const xy = p[0].toFixed(2) + " " + p[1].toFixed(2);
    if (side && next !== side) parts[side] += "L" + xy;
    parts[next] += (next === side ? "L" : "M") + xy;
    side = next;
  }
  for (const key of ["back", "front"]) for (const node of coilNodes[key]) node.setAttribute("d", parts[key]);
}

// ---- air: each dot is a fixed share of the gas, so spacing is density
const COUNT = 150;
const airHost = svg.querySelector("[data-air]");
const rand = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const DOTS = Array.from({ length: COUNT }, (_, i) => {
  const node = document.createElementNS("http://www.w3.org/2000/svg", "circle");
  node.setAttribute("r", ".8");
  airHost.append(node);
  const a = (i * 2.39996) % (Math.PI * 2), r = Math.sqrt(((i * 0.618034) % 1) * 0.94 + 0.03);
  return { node, m: (i + 0.2 + rand() * 0.6) / COUNT, u: Math.cos(a) * r, w: Math.sin(a) * r, at: 0 };
});
const Ap = DATA.RI ** 2, Ab = DATA.BI ** 2;
const GAP = DATA.DART[0] - 88; // short throat between the tube and the dart's tail
const FULL = Ap * (STROKE + 1) + Ab * GAP; // the charge of air when primed
function airAt(s) {
  const lc = STROKE - (STROKE - s.draw) + 1; // open length of tube ahead of the piston
  const vc = Ap * lc, vb = Ab * (GAP + clamp(s.dart, 0, DATA.dartTravel));
  const total = vc + vb;
  for (const dot of DOTS) {
    // while priming, air is drawn in at normal density; once caught, the charge is fixed
    const share = s.sealed ? 1 : total / FULL;
    const on = dot.m <= share ? 1 : 0;
    const q = (dot.m / share) * total;
    let x, r;
    if (q < vc) { x = DATA.PISTON[1] - s.draw + q / Ap; r = DATA.RI - 1.6; }
    else { x = 88 + (q - vc) / Ab; r = DATA.BI - 1; }
    if (x > 83.5 && x < 88.5) r = 3;
    const p = iso([x, Math.abs(dot.u) * r * 0.4, dot.w * r], P);
    dot.node.setAttribute("cx", p[0].toFixed(2));
    dot.node.setAttribute("cy", p[1].toFixed(2));
    dot.node.setAttribute("opacity", (on * s.air * 0.62).toFixed(3));
  }
}

// ---- state → drawing
const RIDE = DATA.ROD_R - DATA.NECK_R; // how far the rod holds the catch down
const S0 = { draw: 0, dart: 0, pull: 0, sear: 0, air: 1, sealed: false, kick: 0 };
let s = { ...S0 };
const move = (name, by) => { const t = translateAlong(P, by); for (const node of movers[name] ?? []) node.setAttribute("transform", t); };
// ---- painter's order: parts that travel re-sort against the ones they pass
const items = [...svg.querySelectorAll("[data-item]")].map((node) => ({ node, name: node.dataset.item, k: +node.dataset.k, piece: node.dataset.move, now: 0 }));
const byName = Object.fromEntries(items.map((item) => [item.name, item]));
let order = items.map((i) => i.name).join();
function restack() {
  for (const i of items) i.now = i.k + (i.piece === "plunger" ? DATA.LIFT.plunger * s.draw / STROKE : i.piece === "dart" ? DATA.LIFT.dart * s.dart / TRAVEL : 0);
  for (const [name, [side, list]] of Object.entries(DATA.FOLLOW)) {
    const keys = list.map((n) => byName[n].now);
    byName[name].now = side === "under" ? Math.min(...keys) - 0.004 : Math.max(...keys) + 0.004;
  }
  const sorted = [...items].sort((a, b) => a.now - b.now);
  const next = sorted.map((i) => i.name).join();
  if (next === order) return;
  order = next;
  const home = items[0].node.parentNode, bag = document.createDocumentFragment();
  for (const i of sorted) bag.append(i.node);
  home.append(bag);
}
function draw() {
  restack();
  move("plunger", [-s.draw, 0, 0]);
  move("dart", [s.dart, 0, 0]);
  move("bar", [-s.pull * DATA.TRIGGER_PULL, 0, 0]);
  move("sear", [0, 0, RIDE - s.sear]);
  move("paddle", [s.kick, 0, 0]);
  coilAt(0.4, DATA.PISTON[0] - s.draw);
  airAt(s);
}

// ---- the shot, read from the simulated table
const ROWS = DATA.rows, END = ROWS[ROWS.length - 1][0];
function shotAt(ms) {
  let i = 0;
  while (i < ROWS.length - 2 && ROWS[i + 1][0] < ms) i++;
  const a = ROWS[i], b = ROWS[i + 1], t = clamp((ms - a[0]) / (b[0] - a[0] || 1));
  return a.map((v, j) => v + (b[j] - v) * t);
}

const force = (draw) => DATA.rate * (DATA.preload + draw / 1000);
const PHASES = {
  rest: { time: 1.2, set(t) { s.draw = 0; s.pull = 1 - ease(t * 3); s.sear = Math.max(RIDE, DATA.SEAR_DROP * s.pull); s.sealed = false; s.air = ease(t * 2); return "ready · spring " + force(0).toFixed(0) + " N"; } },
  prime: { time: 2.2, set(t) {
    const over = 0.6; // pull a touch past the catch, then settle back on it
    s.draw = t < 0.86 ? (STROKE + over) * ease(t / 0.86) : STROKE + over * (1 - ease((t - 0.86) / 0.14));
    s.sear = RIDE * (1 - ease((t - 0.82) / 0.07)); s.pull = 0; s.sealed = false; s.air = 1;
    return "drawn " + Math.min(STROKE, s.draw).toFixed(0) + " mm · spring " + force(Math.min(STROKE, s.draw)).toFixed(0) + " N";
  } },
  hold: { time: 1.4, set() { s.draw = STROKE; s.sear = 0; s.pull = 0; s.sealed = true; s.air = 1; return "caught · holding " + force(STROKE).toFixed(0) + " N"; } },
  pull: { time: 0.55, set(t) { s.draw = STROKE; s.pull = ease(t); s.sear = DATA.SEAR_DROP * s.pull; s.sealed = true; return "trigger pulls the catch down"; } },
  fire: { time: (END / 1000) * 200, set(t) {
    const ms = t * END, [, x, y, kPa, v] = shotAt(ms);
    s.draw = STROKE - x; s.dart = y; s.pull = 1; s.sear = DATA.SEAR_DROP; s.sealed = true;
    s.air = 1 - ease((ms - DATA.exit) / 1.6);
    return ms < DATA.exit ? ms.toFixed(1) + " ms · +" + Math.max(0, kPa).toFixed(0) + " kPa · dart " + v.toFixed(1) + " m/s" : "dart away · " + v.toFixed(1) + " m/s";
  } },
  hit: { time: 1.5, set(t, sec) { s.draw = 0; s.dart = TRAVEL; s.pull = 1 - ease((t - 0.3) * 3); s.sear = Math.max(RIDE, DATA.SEAR_DROP * s.pull); s.air = 0; s.sealed = false; s.kick = 2.4 * Math.exp(-sec * 5) * Math.sin(sec * 17); return "hit at " + DATA.speed.toFixed(1) + " m/s"; } },
  load: { time: 1.8, set(t) { s.draw = 0; s.kick = 0; s.dart = TRAVEL * (1 - ease(t)); s.pull = 0; s.sear = RIDE; s.air = ease((t - 0.7) * 3.3); s.sealed = false; return "reloading through the muzzle"; } },
};
const NEXT = { rest: "prime", prime: "hold", hold: "pull", pull: "fire", fire: "hit", hit: "load", load: "rest" };
const PARK = { rest: true, hold: true }; // where it waits for a click when you are driving
let phase = "rest", clock = 0, touring = true, frame = 0, last = 0, visible = false, idle = 0;
const lamps = [...document.querySelectorAll("[data-step]")];
function mark() {
  const ms = phase === "fire" ? (clock / PHASES.fire.time) * END : 0;
  const on = phase === "prime" ? "prime" : phase === "hold" ? "hold" : phase === "pull" ? "fire" : phase === "fire" ? (ms < 4.5 ? "fire" : "flight") : phase === "hit" ? "flight" : "";
  for (const li of lamps) li.toggleAttribute("data-on", li.dataset.step === on);
}
function enter(name) {
  phase = name; clock = 0;
  if (name !== "hit") s.kick = 0;
  if (["rest", "prime", "hold", "pull"].includes(name)) s.dart = 0;
  const say = { rest: "Ready. Press to prime.", hold: "Primed and caught. Press to fire.", hit: "Fired. The dart hit the target." }[name];
  if (say) stage.setAttribute("aria-label", "Foam dart blaster. " + say);
}
function show() {
  const p = PHASES[phase];
  const text = p.set(clamp(clock / p.time), clock);
  if (readout.textContent !== text) readout.textContent = text;
  mark(); draw();
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  clock += dt;
  if (clock >= PHASES[phase].time && (touring || !PARK[phase])) enter(NEXT[phase]);
  show();
  const parked = !touring && PARK[phase] && clock > PHASES[phase].time;
  frame = visible && !parked ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible && !still.matches) { last = 0; frame = requestAnimationFrame(tick); } };
function take() { touring = false; clearTimeout(idle); idle = setTimeout(() => { touring = !still.matches; run(); }, 9000); }
function pose(name, share = 1) { enter(name); clock = PHASES[name].time * share; show(); }
function go(name) {
  take();
  if (still.matches) return pose(name === "flight" ? "fire" : name === "prime" ? "prime" : name, name === "flight" ? 0.62 : name === "fire" ? 0.33 : name === "prime" ? 0.5 : 1);
  if (name === "prime") enter("prime");
  else if (name === "hold") enter("hold");
  else if (name === "fire") enter("pull");
  else { enter("fire"); clock = PHASES.fire.time * (4.5 / END); }
  run();
}
function press() {
  if (still.matches) { take(); return pose(phase === "hold" ? "hit" : "hold"); }
  if (phase === "rest" || phase === "load") go("prime");
  else if (phase === "hold" || phase === "prime") go("fire");
  else take();
}
stage.addEventListener("click", press);
stage.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (!e.repeat) press(); } });
for (const b of document.querySelectorAll("[data-go]")) b.addEventListener("click", () => go(b.dataset.go));
new ResizeObserver(() => svg.style.setProperty("--fit", (svg.getBoundingClientRect().width / 640).toFixed(3))).observe(svg);
new IntersectionObserver((list) => { visible = list[list.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
if (still.matches) { touring = false; pose("hold"); } else show();
