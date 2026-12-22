const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
const { P, M, B, FANS, FAN_Z, STREAMS, STAGES, COLS } = DATA;
const lerp = (a, b, t) => a + (b - a) * t;
function hue(T) {
  let i = 0; while (i < COLS.length - 2 && T > COLS[i + 1][0]) i++;
  const [a, ca] = COLS[i], [b, cb] = COLS[i + 1], t = Math.min(1, Math.max(0, (T - a) / (b - a)));
  return "rgb(" + ca.map((v, k) => Math.round(lerp(v, cb[k], t))).join(",") + ")";
}
const table = (a, f) => { const u = Math.min(19.999, Math.max(0, f * 20)), i = Math.floor(u); return lerp(a[i], a[i + 1], u - i); };
const real = (th, tin) => B.tAir + th * (tin - B.tAir);
let tin = B.tIn, along = 0, playing = !still, spin = 0, last = 0, stage = -1, seen = true;

// position on a stream -> point, direction, stage, temperature share
function where(S, d) {
  let i = 1; while (i < S.at.length - 1 && S.at[i] < d) i++;
  const a = S.pts[i - 1], b = S.pts[i], t = (d - S.at[i - 1]) / (S.at[i] - S.at[i - 1] || 1);
  const x = lerp(a[0], b[0], t), z = lerp(a[1], b[1], t);
  let k = 0; while (k < 6 && d > S.marks[k]) k++;
  const f = (150 - x) / 300;
  const th = k < 2 ? 1 : k === 2 ? table(M.p1, f) : k === 3 ? M.turn : k === 4 ? table(M.p2, f) : M.out;
  return { x, z, dx: b[0] - a[0], dz: b[1] - a[1], k, th };
}
const beads = STREAMS.map((S, s) => $$('[data-stream="' + s + '"] path'));
const tracer = $("#tracer"), tag = $("#tag");
function chev(p, q, r) {
  const [x, y] = iso([p.x, 0, p.z], P), [u, v] = iso([p.x + p.dx, 0, p.z + p.dz], P), l = Math.hypot(u - x, v - y) || 1, c = (u - x) / l, s = (v - y) / l;
  const at = (a, b) => (x + a * c - b * s).toFixed(1) + " " + (y + a * s + b * c).toFixed(1);
  return "M" + at(-q, -r) + "L" + at(q, 0) + "L" + at(-q, r);
}
function drawFlow() {
  STREAMS.forEach((S, s) => beads[s].forEach((el, i) => el.setAttribute("d", chev(where(S, (along * S.total / STREAMS[0].total + i * S.total / beads[s].length) % S.total), 2, 2.6))));
  const w = where(STREAMS[0], along % STREAMS[0].total), [x, y] = iso([w.x, 0, w.z], P);
  tracer.setAttribute("transform", "translate(" + x.toFixed(1) + " " + y.toFixed(1) + ")");
  tag.textContent = Math.round(real(w.th, tin)) + " °C";
  $("#dot").style.fill = hue(real(w.th, tin));
  if (w.k !== stage) {
    stage = w.k;
    $$(".steps button:not(#play)").forEach((b, i) => b.setAttribute("aria-pressed", String(i === stage)));
    $("#say").textContent = STAGES[stage].text;
  }
}
function drawFans() {
  $$(".blade").forEach((el) => {
    const cx = FANS[+el.dataset.fan], a = spin + (+el.dataset.i) * Math.PI / 3, c = Math.cos(a), s = Math.sin(a);
    const at = (r, w) => { const p = iso([cx + r * c - w * s, r * s + w * c, FAN_Z - w * 0.45], P); return p[0].toFixed(1) + " " + p[1].toFixed(1); };
    el.setAttribute("d", "M" + [at(8, -3), at(20, -7), at(46, -5.5), at(47, 3), at(20, 6), at(8, 3)].join("L") + "Z");
  });
}
const air = $$(".air path");
function drawAir(t) {
  air.forEach((el) => {
    const { x, y, a, b, o } = el.dataset, f = (t * 0.45 + +o) % 1, p = iso([+x, +y, lerp(+a, +b, f)], P);
    el.setAttribute("d", "M" + (p[0] - 5).toFixed(1) + " " + (p[1] + 4).toFixed(1) + "L" + p[0].toFixed(1) + " " + p[1].toFixed(1) + "L" + (p[0] + 5).toFixed(1) + " " + (p[1] + 4).toFixed(1));
    el.style.opacity = Math.min(1, 5 * f, 5 * (1 - f)).toFixed(2);
  });
}
function drawHeat() {
  for (const [id, prof] of [["g1", M.p1], ["g2", M.p2]]) $$("#" + id + " stop").forEach((s, i) => (s.style.stopColor = hue(real(prof[i * 2], tin))));
  const set = (sel, th) => $$(sel).forEach((e) => (e.style.fill = hue(real(th, tin))));
  set(".f-in", 1); set(".f-turn", M.turn); set(".f-out", M.out);
  const out = real(M.out, tin), dT = tin - out, grow = B.alpha * B.L * 1000 * (M.m1 - M.m2) * (tin - B.tAir);
  $("#tin").textContent = tin + " °C"; $("#v-in").textContent = tin + " °C"; $("#v-out").textContent = out.toFixed(0) + " °C";
  $("#v-dt").textContent = dT.toFixed(0) + " °C"; $("#v-grow").textContent = grow.toFixed(1) + " mm";
  const need = dT > B.limit; $("#verdict").dataset.need = need;
  $("#verdict").textContent = need ? "Above 110 °C: split header, U-tubes or other restraint relief needed." : "At or below 110 °C: a one-piece header with a pass partition may be acceptable.";
}
function tick(now) {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
  if (playing && seen) { along += dt * 62; spin += dt * 2.6; clock += dt; drawFlow(); drawFans(); drawAir(clock); }
  requestAnimationFrame(tick);
}
let clock = 0.3;
const play = $("#play"), label = () => (play.textContent = playing ? "Pause" : "Play");
play.onclick = () => { playing = !playing; label(); };
$$(".steps button:not(#play)").forEach((b, i) => (b.onclick = () => { const m = STREAMS[0].marks; along = (i ? m[i - 1] : 0) + 1 + (playing ? 0 : 0.4 * ((m[i] ?? STREAMS[0].total) - (i ? m[i - 1] : 0))); drawFlow(); }));
$("#temp").oninput = (e) => { tin = +e.target.value; drawHeat(); drawFlow(); };
const mark = (n, on) => $$('[data-pin="' + n + '"]').forEach((e) => e.classList.toggle("on", on));
$$("[data-pin]").forEach((e) => { e.addEventListener("pointerenter", () => mark(e.dataset.pin, true)); e.addEventListener("pointerleave", () => mark(e.dataset.pin, false)); });
new IntersectionObserver((e) => (seen = e[e.length - 1].isIntersecting)).observe($("#fig"));
label(); drawHeat(); drawFlow(); drawFans(); drawAir(clock); requestAnimationFrame(tick);
