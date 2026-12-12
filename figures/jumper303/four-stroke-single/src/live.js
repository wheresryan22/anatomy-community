const D = __DATA__;
const P = D.P;
const K = { iso, pathOf, solidSvg, lineSvg, dotsSvg };
const PARTS = makeParts(K, G, M, P, D);
const stage = document.querySelector(".iso-stage");
const svg = stage.querySelector("svg");
const $ = (sel) => svg.querySelector(sel);
const readout = document.querySelector("[data-readout]");
const still = matchMedia("(prefers-reduced-motion: reduce)");
const el = {
  crankBack: $('[data-part="crank-back"]'),
  crankFront: $('[data-part="crank-front"]'),
  rod: $('[data-part="rod"]'),
  drive: $('[data-part="drive"]'),
  piston: $('[data-part="piston"]'),
  gas: [...svg.querySelectorAll("[data-gas]")],
  flash: $('[data-part="flash"]'),
  spark: $('[data-part="spark"]'),
  flame: svg.querySelector('#pe-flame'),
  valves: D.valves.map((v) => {
    const g = svg.querySelector(`[data-valve="${v.name}"]`);
    return { v, valve: g.querySelector('[data-part="valve"]'), top: g.querySelector('[data-part="top"]'), back: g.querySelector('[data-part="spring-back"]'), front: g.querySelector('[data-part="spring-front"]'), cam: g.querySelector('[data-part="cam"]'), flow: svg.querySelector(`[data-flow-line="${v.name}"]`), offset: 0 };
  }),
};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const VMAX = M.volume(180);
const gasPath = (deg) => {
  const top = M.TDC_PIN - M.fromTDC(deg) + M.E.pinToCrown;
  const rect = [[-D.bore, top], [D.bore, top], [D.bore, D.deck], [-D.bore, D.deck]];
  const pp = (poly) => pathOf(poly.map(([x, z]) => iso([x, 0, z], P)), true);
  return pp(rect) + pp(D.dome);
};
function gas(c) {
  const v = M.volume(c) / VMAX;
  const burn = smooth(350, 378, c);
  const out = smooth(500, 560, c);
  let fresh = 0, hot = 0, smoke = 0;
  if (c < 350 || c >= 700) fresh = c >= 700 ? 0.06 * smooth(700, 720, c) : 0.06 + 0.1 * (c < 180 ? (1 - v) * 0 + smooth(0, 180, c) : 1) + 0.16 * (c >= 180 ? 1 - v : 0);
  if (c >= 340 && c < 400) fresh = (0.32 - 0.16 * v) * (1 - burn);
  hot = burn * (1 - smooth(390, 540, c)) * 0.55;
  smoke = c >= 360 ? burn * smooth(380, 520, c) * 0.3 * (c >= 540 ? Math.max(0.15, v) : 1) : c < 40 ? 0.3 * 0.15 * (1 - smooth(0, 40, c)) : 0;
  return { fresh, hot, smoke };
}
let angle = 105, target = 105, last = 0, frame = 0, visible = false, running = !still.matches, idleTimer = 0, prevVol = M.volume(105);
function draw() {
  const c = M.wrap(angle);
  el.crankBack.innerHTML = PARTS.crankBack(angle);
  el.rod.innerHTML = PARTS.rod(angle);
  el.crankFront.innerHTML = PARTS.crankFront(angle);
  el.drive.innerHTML = PARTS.drive(angle);
  el.piston.setAttribute("transform", translateAlong(P, [0, 0, -M.fromTDC(angle)]));
  const vol = M.volume(c);
  const dV = vol - prevVol;
  prevVol = vol;
  const lifts = {};
  for (const item of el.valves) {
    const lift = PARTS.lift(item.v, c);
    lifts[item.v.name] = lift;
    const move = translateAlong(P, item.v.axis.map((a) => -a * lift));
    item.valve.setAttribute("transform", move);
    item.top.setAttribute("transform", move);
    const sp = PARTS.spring(item.v, lift);
    item.back.innerHTML = sp.back;
    item.front.innerHTML = sp.front;
    item.cam.innerHTML = PARTS.cam(item.v, c);
    const flowing = item.v.name === "intake" ? Math.max(0, dV) : Math.max(0, -dV);
    if (Math.abs(dV) < 40) item.offset += (item.v.name === "intake" ? 1 : -1) * flowing * 0.6;
    item.flow.style.opacity = (smooth(0.3, 3, lift) * 0.9).toFixed(3);
    item.flow.style.strokeDashoffset = item.offset.toFixed(2);
  }
  const g = gas(c);
  const d = gasPath(c);
  for (const path of el.gas) {
    path.setAttribute("d", d);
    path.style.opacity = g[path.dataset.gas].toFixed(3);
  }
  el.flash.setAttribute("d", d);
  const burn = smooth(350, 392, c);
  el.flame.setAttribute('r', (6 + 150 * burn).toFixed(1));
  el.flash.style.opacity = (smooth(348, 353, c) * (1 - smooth(380, 450, c)) * 0.85).toFixed(3);
  el.spark.style.opacity = (smooth(346, 350, c) * (1 - smooth(352, 358, c))).toFixed(3);
  const stroke = M.strokeOf(c);
  const fire = c >= 345 && c < 362 ? " · spark" : "";
  const text = `${stroke} · crank ${Math.round(c)}° · ${Math.round(vol)} cc${fire}`;
  const spoken = `${stroke} stroke, crank at ${Math.round(c)} degrees, piston ${M.fromTDC(c).toFixed(1)} millimetres below top centre, ${Math.round(vol)} cc in the cylinder${fire ? ", spark" : ""}`;
  if (readout.textContent !== text) readout.textContent = text;
  stage.setAttribute("aria-valuenow", String(Math.round(c)));
  stage.setAttribute("aria-valuetext", spoken);
}
function tick(now) {
  const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
  last = now;
  if (running) target += 54 * dt;
  angle += (target - angle) * (1 - Math.exp(-dt / 0.22));
  if (Math.abs(target - angle) < 0.01) angle = target;
  draw();
  frame = visible && (running || angle !== target) ? requestAnimationFrame(tick) : 0;
}
const run = () => { if (!frame && visible) { last = 0; frame = requestAnimationFrame(tick); } };
const steer = (to) => {
  running = false;
  target = to;
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => { running = !still.matches; run(); }, 4000);
  run();
};
new IntersectionObserver((entries) => { visible = entries[entries.length - 1].isIntersecting; if (visible) run(); }, { rootMargin: "120px 0px" }).observe(stage);
let lastX = null;
stage.addEventListener("pointermove", (event) => {
  const box = svg.getBoundingClientRect();
  if (lastX !== null) steer(target + ((event.clientX - lastX) / box.width) * 900);
  lastX = event.clientX;
});
stage.addEventListener("pointerleave", () => { lastX = null; });
stage.addEventListener("keydown", (event) => {
  if (event.key === "ArrowRight" || event.key === "ArrowUp") steer(target + 15);
  else if (event.key === "ArrowLeft" || event.key === "ArrowDown") steer(target - 15);
  else if (event.key === " ") { running = !running; clearTimeout(idleTimer); run(); }
  else return;
  event.preventDefault();
});
draw();
