// Moving parts, drawn for a crank angle. Used by the build (rest pose) and by the page (every frame).
export function makeParts(k, G, M, P, D) {
  const { E } = M;
  const V = G.viewOf(P);
  const S = (paths, style) => k.solidSvg(paths, style);
  const L = (d, style) => k.lineSvg(d, style);
  const at = (p) => k.iso(p, P);
  const Y = [0, 1, 0];
  const FY = (x, z) => G.frameOf([x, 0, z], Y, [1, 0, 0], [0, 0, 1]);
  const circ = (cx, cz, r, n = 36) => Array.from({ length: n }, (_, i) => [cx + r * Math.sin((i / n) * Math.PI * 2), cz + r * Math.cos((i / n) * Math.PI * 2)]);
  const ZC = E.zCrank;
  const R = E.stroke / 2;

  // crank web: main boss, pin boss and a counterweight, one convex plate (local, pin toward +z)
  const WEB = G.hullOf([...circ(0, 0, 27), ...circ(0, R, 21), ...Array.from({ length: 13 }, (_, i) => {
    const a = Math.PI + ((i - 6) / 6) * 0.95;
    return [56 * Math.sin(a), 56 * Math.cos(a)];
  })]);
  const HOLES = [[-26, -34], [26, -34]]; // balance drillings in the counterweight
  const HEX = Array.from({ length: 6 }, (_, i) => [13 * Math.sin((i / 6) * Math.PI * 2 + 0.52), 13 * Math.cos((i / 6) * Math.PI * 2 + 0.52)]);
  const rot = (poly, a) => poly.map((p) => M.turn2(p, a));

  function web(deg, s0, s1, { front }) {
    const a = deg * M.RAD;
    const F = FY(0, ZC);
    let out = S(G.prismOf(F, rot(WEB, a), s0, s1, P), { tone: "mid" });
    if (front) {
      const pin = M.turn2([0, R], a);
      const inner = [];
      inner.push(L(G.circleOf(FY(pin[0], ZC + pin[1]), s1, 16.5, P), { tone: "lo" }));
      for (const h of HOLES) {
        const q = M.turn2(h, a);
        inner.push(L(G.circleOf(FY(q[0], ZC + q[1]), s1, 6, P), { tone: "faint" }));
      }
      out = `<g>${out}${inner.join("")}</g>`;
    }
    return out;
  }

  function crankBack(deg) {
    const F = FY(0, ZC);
    return S(G.disc(-56, -24, 19, F, P), { tone: "mid", crease: "none" }) + web(deg, -24, -12, { front: false });
  }

  function crankFront(deg) {
    const F = FY(0, ZC);
    const out = [web(deg, 12, 24, { front: true })];
    out.push(S(G.disc(24, 31, 19, F, P), { tone: "mid" }));
    out.push(S(G.disc(31, DR.y - 2.5, 11, F, P), { tone: "mid", crease: "none" }));
    return out.join("");
  }

  // ---- timing chain on the front: 18 teeth at the crank, 36 at each cam, so the cams turn at half speed
  const DR = { y: 53, plate: 3.6, side: 3.5 };
  const WHEELS = [{ c: [0, ZC], r: 16.1, n: 18, ratio: 1, mark: 0 }, ...(D.valves || []).map((v) => ({ c: v.cam, r: 32.2, n: 36, ratio: 0.5, mark: v.side < 0 ? Math.PI / 2 - Math.PI : -Math.PI / 2 - Math.PI }))];
  const sampled = WHEELS.flatMap(({ c, r }) => Array.from({ length: 240 }, (_, i) => { const a = (i / 240) * Math.PI * 2; return [c[0] + r * Math.sin(a), c[1] + r * Math.cos(a)]; }));
  let LOOP = G.hullOf(sampled);
  const signed = LOOP.reduce((acc, [x0, z0], i) => { const [x1, z1] = LOOP[(i + 1) % LOOP.length]; return acc + x0 * z1 - x1 * z0; }, 0);
  if (signed > 0) LOOP = LOOP.reverse(); // clockwise in (x, z): the way the crank turns
  const CUM = [0];
  LOOP.forEach((p, i) => { const q = LOOP[(i + 1) % LOOP.length]; CUM.push(CUM[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); });
  const LOOP_LEN = CUM[CUM.length - 1];
  const LINKS = Math.round(LOOP_LEN / ((2 * Math.PI * WHEELS[0].r) / WHEELS[0].n) / 2) * 2;
  const PITCH = LOOP_LEN / LINKS;
  const onLoop = (s) => {
    s = ((s % LOOP_LEN) + LOOP_LEN) % LOOP_LEN;
    let lo = 0, hi = LOOP.length;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (CUM[mid] <= s) lo = mid; else hi = mid; }
    const p = LOOP[lo], q = LOOP[(lo + 1) % LOOP.length];
    const t = (s - CUM[lo]) / (CUM[lo + 1] - CUM[lo] || 1);
    const d = [q[0] - p[0], q[1] - p[1]];
    const l = Math.hypot(...d) || 1;
    return { p: [p[0] + d[0] * t, p[1] + d[1] * t], t: [d[0] / l, d[1] / l] };
  };
  const centroid = [0, (ZC + (D.valves || [{ cam: [0, ZC] }])[0].cam[1]) / 2];
  const offsetLoop = (by) => LOOP.map((p, i) => {
    const a = LOOP[(i - 1 + LOOP.length) % LOOP.length], b = LOOP[(i + 1) % LOOP.length];
    const d = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(...d) || 1;
    let n = [-d[1] / l, d[0] / l];
    if (n[0] * (p[0] - centroid[0]) + n[1] * (p[1] - centroid[1]) < 0) n = [-n[0], -n[1]];
    return [p[0] + n[0] * by, p[1] + n[1] * by];
  });
  const OUTER = offsetLoop(DR.plate), INNER = offsetLoop(-DR.plate);
  const ringAt = (poly, y) => k.pathOf(poly.map(([x, z]) => at([x, y, z])), true);
  // where a roller sits on each wheel at crank angle 0, so the tooth gaps start under the rollers
  WHEELS.forEach((w) => {
    let best = null;
    for (let i = 0; i < LINKS; i++) {
      const { p } = onLoop(i * PITCH);
      const d = Math.abs(Math.hypot(p[0] - w.c[0], p[1] - w.c[1]) - w.r);
      if (!best || d < best.d) best = { d, a: Math.atan2(p[0] - w.c[0], p[1] - w.c[1]) };
    }
    w.phase = best.a;
  });
  function wheel(w, deg) {
    const turn = deg * M.RAD * w.ratio;
    const step = (Math.PI * 2) / w.n;
    const poly = [];
    for (let i = 0; i < w.n; i++) {
      const g = w.phase + turn + i * step;
      for (const [da, rr] of [[-0.2, w.r - 2.4], [0.2, w.r - 2.4], [0.36, w.r + 2.4], [0.64, w.r + 2.4]]) {
        const a = g + da * step;
        poly.push([w.c[0] + rr * Math.sin(a), w.c[1] + rr * Math.cos(a)]);
      }
    }
    const y0 = DR.y - 2.5, y1 = DR.y + 2.5;
    const F = FY(w.c[0], w.c[1]);
    // lightening windows in the big sprockets: kidney slots between hub and rim
    const windows = [];
    if (w.n > 20) {
      for (let i = 0; i < 4; i++) {
        const a0 = turn + (i * Math.PI) / 2 + 0.2, a1 = a0 + Math.PI / 2 - 0.4;
        const arc = (r, from, to) => Array.from({ length: 13 }, (_, j) => { const a = from + ((to - from) * j) / 12; return [w.c[0] + r * Math.sin(a), w.c[1] + r * Math.cos(a)]; });
        windows.push([...arc(w.r - 6.5, a0, a1), ...arc(13.5, a1, a0)]);
      }
    }
    const face = (y) => ringAt(poly, y) + windows.map((win) => ringAt(win, y)).join("");
    const out = [];
    out.push(`<path class="iso-shade" data-shade="1" fill-rule="evenodd" d="${face(y0)}"/>`);
    out.push(L(ringAt(poly, y0) + windows.map((win) => ringAt(win, y0)).join(""), { tone: "lo" }));
    const flank = [];
    for (let i = 0; i < poly.length; i++) flank.push(k.pathOf([at([poly[i][0], y0, poly[i][1]]), at([poly[i][0], y1, poly[i][1]])]));
    out.push(L(flank.join(""), { tone: "faint" }));
    out.push(`<path class="iso-top" fill-rule="evenodd" d="${face(y1)}"/>`);
    out.push(L(ringAt(poly, y1) + windows.map((win) => ringAt(win, y1)).join(""), { tone: "mid" }));
    out.push(L(G.circleOf(F, y1, w.n > 20 ? 9 : 8, P), { tone: "lo" }));
    if (w.n > 20) out.push(k.dotsSvg([0, 1, 2].map((i) => { const a = turn + (i * 2 * Math.PI) / 3 + 0.5; return at([w.c[0] + 6.4 * Math.sin(a), y1, w.c[1] + 6.4 * Math.cos(a)]); }), { size: 0.5, tone: "mid" }));
    const mk = turn + w.mark + (w.ratio < 1 ? 0 : 0);
    const m = [w.c[0] + (w.r - 3.6) * Math.sin(mk), w.c[1] + (w.r - 3.6) * Math.cos(mk)];
    out.push(k.dotsSvg([at([m[0], y1, m[1]])], { size: 0.75, tone: "hi" }));
    return out.join("");
  }
  function drive(deg) {
    const out = [];
    for (const w of WHEELS.slice(1)) out.push(S(G.disc(14, DR.y - 2.5, 10, FY(w.c[0], w.c[1]), P), { tone: "mid", crease: "none" }));
    // back plates, wheels, front plates
    out.push(`<path class="iso-shade" data-shade="0" fill-rule="evenodd" d="${ringAt(OUTER, DR.y - DR.side) + ringAt(INNER, DR.y - DR.side)}"/>`);
    out.push(L(ringAt(OUTER, DR.y - DR.side), { tone: "lo" }));
    for (const w of WHEELS) out.push(wheel(w, deg));
    const front = DR.y + DR.side;
    out.push(`<path class="iso-top pe-chain" fill-rule="evenodd" d="${ringAt(OUTER, front) + ringAt(INNER, front)}"/>`);
    out.push(L(ringAt(OUTER, front) + ringAt(INNER, front), { tone: "mid" }));
    const shift = deg * M.RAD * WHEELS[0].r;
    const pins = [];
    const joints = [];
    for (let i = 0; i < LINKS; i++) {
      const { p, t } = onLoop(i * PITCH + shift);
      pins.push(at([p[0], front, p[1]]));
      if (i % 2 === 0) {
        const { p: q, t: u } = onLoop((i + 0.5) * PITCH + shift);
        const n = [-u[1], u[0]];
        joints.push(k.pathOf([at([q[0] + n[0] * DR.plate, front, q[1] + n[1] * DR.plate]), at([q[0] - n[0] * DR.plate, front, q[1] - n[1] * DR.plate])]));
      }
    }
    out.push(L(joints.join(""), { tone: "lo" }));
    out.push(k.dotsSvg(pins, { size: 0.7, tone: "mid" }));
    // crank nose nut in front of its sprocket
    const F = FY(0, ZC);
    const a = deg * M.RAD;
    out.push(S(G.prismOf(F, rot(HEX.map(([x, z]) => [x * 0.72, z * 0.72]), a), DR.y + 2.5, DR.y + 8, P), { tone: "mid" }));
    out.push(L(G.circleOf(F, DR.y + 8, 5, P), { tone: "lo" }));
    return out.join("");
  }
  function rod(deg) {
    const { pin, gudgeon } = M.crank(deg);
    const d = G.unit3([gudgeon[0] - pin[0], 0, gudgeon[1] - pin[1]]);
    const n = [d[2], 0, -d[0]];
    const p3 = [pin[0], 0, pin[1]];
    const g3 = [gudgeon[0], 0, gudgeon[1]];
    const local = (p, along, side) => {
      const q = G.add3(G.add3(p, G.mul3(d, along)), G.mul3(n, side));
      return [q[0], q[2]];
    };
    const shank = [local(p3, 18, -10), local(p3, 18, 10), local(g3, -8, 7), local(g3, -8, -7)];
    const F0 = FY(0, 0);
    const out = [];
    out.push(S(G.prismOf(F0, shank, -8, 8, P), { tone: "hi" }));
    const web = [local(p3, 26, -5.5), local(p3, 26, 5.5), local(g3, -14, 3.6), local(g3, -14, -3.6)];
    out.push(L(k.pathOf(web.map(([x, z]) => at([x, 8, z])), true), { tone: "lo" }));
    const big = FY(pin[0], pin[1]);
    const cut = [local(p3, 0, -26), local(p3, 0, 26)];
    out.push(S(G.disc(-10, 10, 26, big, P), { tone: "hi", inner: L(k.pathOf(cut.map(([x, z]) => at([x, 10, z]))), { tone: "lo" }) }));
    for (const side of [-17.5, 17.5]) {
      const [x, z] = local(p3, 0, side);
      out.push(S(G.disc(10, 12.4, 3.6, FY(x, z), P, { steps: 20 }), { tone: "mid" }));
    }
    out.push(L(G.circleOf(big, 10, 17, P), { tone: "faint" }));
    return out.join("");
  }

  // piston, built once at TDC and moved straight up and down
  function piston() {
    const gz = M.TDC_PIN;
    const F = G.frameOf([0, 0, gz], [0, 0, 1], [1, 0, 0], [0, 1, 0]);
    const r = 42.6;
    const crown = E.pinToCrown;
    const grooves = [crown - 5, crown - 9.5, crown - 14];
    const inner = grooves.map((s, i) => L(G.arcOf(F, s, r, P), { tone: i === 2 ? "lo" : "mid" })).join("") + L(G.arcOf(F, -E.skirt + 4, r, P), { tone: "faint" });
    const body = S(G.disc(-E.skirt, crown, r, F, P), { tone: "hi", lit: true, inner });
    const pinF = G.frameOf([0, 0, gz], Y, [1, 0, 0], [0, 0, 1]);
    const boss = S(G.disc(40.2, 41.6, 11.5, pinF, P, { steps: 28 }), { tone: "hi", lit: true }) + L(G.circleOf(pinF, 41.6, 7.5, P), { tone: "lo" }) + L(G.circleOf(pinF, 41.6, 9.6, P), { tone: "faint" });
    return body + boss;
  }

  // valve train: one valve, built closed, slides along its own axis by its lift
  function valveFrame(v) {
    return G.frameAlong(v.seatPoint, v.axis);
  }
  function valve(v) {
    const F = valveFrame(v);
    const head = [[0, 0], [0, v.r], [1.6, v.r], [2.6, v.r - 1.8, 1], [5, v.r * 0.55, 1], [9, 5.5, 1], [13, 3.6], [80, 3.6], [80, 0]];
    const out = [];
    out.push(S(G.lathe(head, F, P, { rims: "all" }), { tone: "hi", inner: L(G.arcOf(F, 74.5, 3.6, P), { tone: "lo" }) + L(G.arcOf(F, 77, 3.6, P), { tone: "lo" }) }));
    return out.join("");
  }
  function retainer(v) {
    const F = valveFrame(v);
    return S(G.lathe([[66, 0], [66, 6.5], [68.5, 11.5], [71, 11.5], [71, 0]], F, P), { tone: "mid" });
  }
  function bucket(v) {
    const F = valveFrame(v);
    return S(G.disc(80, 93, 14.4, F, P), { tone: "mid", inner: L(G.arcOf(F, 90.6, 14.4, P), { tone: "faint" }) });
  }
  function spring(v, lift) {
    const F = valveFrame(v);
    const s0 = 36.5;
    const s1 = 66 - lift;
    const turns = 6.5;
    const n = Math.round(turns * 28);
    const back = [];
    const front = [];
    let run = null;
    let side = null;
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const angle = u * turns * Math.PI * 2;
      const s = s0 + (s1 - s0) * u;
      const p = G.pointOf(F, s, 10.2, angle);
      const facing = G.dot3(G.radialOf(F, angle), V) >= 0;
      const q = at(p);
      if (facing !== side) {
        if (run) (side ? front : back).push(run);
        run = run ? [run[run.length - 1], q] : [q];
        side = facing;
      } else run.push(q);
    }
    if (run) (side ? front : back).push(run);
    return {
      back: L(back.map((r) => k.pathOf(r)).join(""), { tone: "lo" }),
      front: L(front.map((r) => k.pathOf(r)).join(""), { tone: "hi" }),
    };
  }
  function cam(v, deg) {
    const a = M.camTurn(v.timing, deg, v.toward);
    const F = FY(v.cam[0], v.cam[1]);
    const out = [];
    out.push(S(G.prismOf(F, rot(v.lobe, a), -8, 8, P), { tone: "hi" }));
    out.push(S(G.disc(8, 16, 11, F, P), { tone: "mid" }));
    const nose = M.turn2([0, E.baseCircle + v.timing.lift - 2.5], a);
    out.push(k.dotsSvg([at([v.cam[0] + nose[0], 8, v.cam[1] + nose[1]])], { size: 0.55, tone: "hi" }));
    return out.join("");
  }
  const lift = (v, deg) => M.liftOf(v.lobe, M.camTurn(v.timing, deg, v.toward), v.toward);

  return { drive, LINKS, crankBack, crankFront, rod, piston, valve, retainer, bucket, spring, cam, lift, valveFrame };
}
