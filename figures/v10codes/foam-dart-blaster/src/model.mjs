// A spring-powered foam dart blaster, in SI units. Dimensions are typical of a
// single-shot toy blaster, not measured from one product. 1 drawing unit = 1 mm.
export const SPEC = {
  bore: 0.026, // plunger tube inner diameter, m
  stroke: 0.050, // plunger draw, m
  barrelBore: 0.0131, // m
  dartTravel: 0.098, // seat to clear of the muzzle, m
  dartMass: 0.0011, // kg
  plungerMass: 0.012, // kg
  rate: 300, // spring rate, N/m
  preload: 0.020, // spring compression at rest, m
  stick: 1.2, // dart breakaway friction, N
  slide: 0.6, // dart sliding friction, N
  drag: 1.5, // plunger seal friction, N
  leak: 4e-6, // effective leak area past seal and dart, m2
  dead: 0.6e-6, // clearance volume at the front of the tube, m3
};

const ATM = 101325;
const RHO = 1.2;
const GAMMA = 1.4;

export const springForce = (draw) => SPEC.rate * (SPEC.preload + draw);
export const springEnergy = () => 0.5 * SPEC.rate * ((SPEC.preload + SPEC.stroke) ** 2 - SPEC.preload ** 2);

export function shoot(s = SPEC, { flight = 0.032, every = 5e-5 } = {}) {
  const Ap = (Math.PI * s.bore ** 2) / 4;
  const Ab = (Math.PI * s.barrelBore ** 2) / 4;
  const dt = 1e-6;
  let x = 0, vx = 0, y = 0, vy = 0; // plunger advance, dart advance
  let V = Ap * s.stroke + s.dead;
  let p = ATM;
  let exit = null, home = null, peak = 0, next = 0;
  const rows = [];
  for (let t = 0; t < 0.05; t += dt) {
    if (t >= next) {
      rows.push([t * 1000, x * 1000, y * 1000, (p - ATM) / 1000, vy]);
      next += every;
    }
    const gauge = p - ATM;
    peak = Math.max(peak, gauge);
    // plunger
    if (x < s.stroke) {
      const push = s.rate * (s.preload + s.stroke - x) - gauge * Ap;
      const f = push - Math.sign(vx || push) * Math.min(s.drag, Math.abs(vx) > 1e-6 ? s.drag : Math.abs(push));
      vx += (f / s.plungerMass) * dt;
      x += vx * dt;
      if (x >= s.stroke) { x = s.stroke; vx = 0; home ??= t; }
    }
    // dart
    if (exit === null) {
      const drive = gauge * Ab;
      if (vy > 0 || drive > s.stick) {
        vy = Math.max(0, vy + ((drive - s.slide) / s.dartMass) * dt);
        y += vy * dt;
      }
      if (y >= s.dartTravel) exit = t;
    } else y += vy * dt;
    // gas: adiabatic squeeze, less what leaks out
    const nV = Ap * (s.stroke - x) + s.dead + Ab * Math.min(y, s.dartTravel);
    const area = exit === null ? s.leak : Ab;
    const flow = area * Math.sqrt((2 * Math.abs(gauge)) / RHO) * Math.sign(gauge);
    p *= (V / nV) ** GAMMA;
    p -= (GAMMA * p * flow * dt) / nV;
    if (exit !== null && Math.abs(p - ATM) < 200) p = ATM;
    V = nV;
    if (exit !== null && home !== null && y >= s.dartTravel + flight) {
      rows.push([t * 1000, x * 1000, (s.dartTravel + flight) * 1000, 0, vy]);
      break;
    }
  }
  return { rows, exit: exit * 1000, home: home === null ? null : home * 1000, peak: peak / 1000, speed: vy, energy: 0.5 * s.dartMass * vy * vy, stored: springEnergy() };
}

if (process.argv[1]?.endsWith("model.mjs")) {
  const r = shoot();
  console.log({ ...r, rows: r.rows.length, fps: r.speed / 0.3048, latch: springForce(SPEC.stroke), rest: springForce(0), ratio: r.energy / r.stored });
  for (let i = 0; i < r.rows.length; i += 16) console.log(r.rows[i].map((v) => v.toFixed(2)).join("  "));
}
