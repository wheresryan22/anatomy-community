export function makeGeom(P, iso, cameraOf) {
  const c = cameraOf(P);
  const V = [c.cosA * c.cosE, c.sinA * c.cosE, c.sinE];
  const L0 = [-c.sinA, c.cosA, 1.2];
  const LN = Math.hypot(L0[0], L0[1], L0[2]);
  const LIGHT = [L0[0] / LN, L0[1] / LN, L0[2] / LN];
  const BANDS = [0, 0.2, 0.42, 0.62];
  const T = [c.sinA, -c.cosA];
  const A = Math.atan2(c.sinA, c.cosA);
  const TH0 = A + Math.PI / 2;
  const TH1 = A + Math.PI * 1.5;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const unit = (a) => { const n = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const f = (n) => Math.round(n * 10) / 10;
  const band = (s) => { let t = 0; while (t < BANDS.length && s >= BANDS[t]) t++; return t; };
  const toneClass = (n) => {
    if (n[2] > 0.985) return 'class="iso-top"';
    return `class="iso-shade" data-shade="${Math.min(3, band(dot(unit(n), LIGHT)))}"`;
  };
  const at = (r, th, z) => [r * Math.cos(th), r * Math.sin(th), z];
  const cutAt = (r, z) => [r * T[0], r * T[1], z];
  const poly = (pts) => "M" + pts.map((p) => { const s = iso(p, P); return f(s[0]) + " " + f(s[1]); }).join("L") + "Z";
  const line = (pts) => "M" + pts.map((p) => { const s = iso(p, P); return f(s[0]) + " " + f(s[1]); }).join("L");

  function area(loop) {
    let s = 0;
    for (let i = 0; i < loop.length; i++) { const p = loop[i], q = loop[(i + 1) % loop.length]; s += p[0] * q[1] - q[0] * p[1]; }
    return s / 2;
  }

  function emit(facets) {
    facets.sort((a, b) => a.depth - b.depth);
    const out = [];
    let cls = null, d = "";
    for (const facet of facets) {
      if (facet.cls !== cls) { if (d) out.push(`<path ${cls} d="${d}"/>`); cls = facet.cls; d = ""; }
      d += facet.d;
    }
    if (d) out.push(`<path ${cls} d="${d}"/>`);
    return out.join("");
  }

  function rev(loop, { steps = 36, tone = "mid", lit = false, edges = null, creases = true, z = 0, rims = [], cls = "" } = {}) {
    const lp = loop.map(([r, zz]) => [r, zz + z]);
    const sign = area(lp) > 0 ? 1 : -1;
    const n = lp.length;
    const normals = lp.map((p, i) => {
      const q = lp[(i + 1) % n];
      const dr = q[0] - p[0], dz = q[1] - p[1], len = Math.hypot(dr, dz) || 1;
      return [(sign * dz) / len, (-sign * dr) / len];
    });
    const use = (i) => !(lp[i][0] === 0 && lp[(i + 1) % n][0] === 0) && (!edges || edges.includes(i));
    const visible = (i, th) => dot([normals[i][0] * Math.cos(th), normals[i][0] * Math.sin(th), normals[i][1]], V) > 1e-6;
    const facets = [];
    for (let i = 0; i < n; i++) {
      if (!use(i)) continue;
      const p = lp[i], q = lp[(i + 1) % n];
      for (let j = 0; j < steps; j++) {
        const ta = TH0 + ((TH1 - TH0) * j) / steps, tb = TH0 + ((TH1 - TH0) * (j + 1)) / steps, tm = (ta + tb) / 2;
        if (!visible(i, tm)) continue;
        const nm = [normals[i][0] * Math.cos(tm), normals[i][0] * Math.sin(tm), normals[i][1]];
        const quad = [at(p[0], ta, p[1]), at(p[0], tb, p[1]), at(q[0], tb, q[1]), at(q[0], ta, q[1])];
        const mid = at((p[0] + q[0]) / 2, tm, (p[1] + q[1]) / 2);
        facets.push({ depth: dot(mid, V), cls: toneClass(nm), d: poly(quad) });
      }
    }
    let lines = "";
    if (creases) {
      const fine = steps * 3;
      for (let i = 0; i < n; i++) {
        const prev = (i - 1 + n) % n;
        if (lp[i][0] === 0) continue;
        const a = normals[prev], b = normals[i];
        const isRim = rims.includes(i);
        if (!isRim && a[0] * b[0] + a[1] * b[1] > 0.9) continue;
        if (!isRim && !(use(prev) || use(i))) continue;
        let run = [];
        const runs = [];
        for (let j = 0; j <= fine; j++) {
          const th = TH0 + ((TH1 - TH0) * j) / fine;
          const seen = (use(prev) && visible(prev, th)) || (use(i) && visible(i, th));
          if (seen) run.push(at(lp[i][0], th, lp[i][1]));
          else { if (run.length > 1) runs.push(run); run = []; }
        }
        if (run.length > 1) runs.push(run);
        for (const r of runs) lines += line(r);
      }
    }
    return `<g class="iso-solid${cls ? " " + cls : ""}"${lit ? " data-lit" : ""} data-seamless>${emit(facets)}${lines ? `<path class="iso-line" data-tone="${tone}" d="${lines}"/>` : ""}</g>`;
  }

  function cut(loop, { mat = "steel", tone = "mid", axis = false, z = 0 } = {}) {
    let d;
    if (axis) {
      const right = loop.map(([r, zz]) => cutAt(r, zz + z));
      const left = loop.slice(1, -1).reverse().map(([r, zz]) => cutAt(-r, zz + z));
      d = poly([...right, ...left]);
    } else {
      d = poly(loop.map(([r, zz]) => cutAt(r, zz + z))) + poly(loop.map(([r, zz]) => cutAt(-r, zz + z)));
    }
    return `<path class="sp-cut" data-m="${mat}" d="${d}"/><path class="iso-line" data-tone="${tone}" d="${d}"/>`;
  }

  function sheet(centre, t) {
    const up = [], down = [];
    for (let i = 0; i < centre.length; i++) {
      const p = centre[Math.max(0, i - 1)], q = centre[Math.min(centre.length - 1, i + 1)];
      let dr = q[0] - p[0], dz = q[1] - p[1];
      const len = Math.hypot(dr, dz) || 1;
      let nr = -dz / len, nz = dr / len;
      if (nz < 0 || (nz === 0 && nr < 0)) { nr = -nr; nz = -nz; }
      if (dr < 0) { nr = -nr; nz = -nz; }
      const [r, z] = centre[i];
      up.push([Math.max(0, r + (nr * t) / 2), z + (nz * t) / 2]);
      down.push([Math.max(0, r - (nr * t) / 2), z - (nz * t) / 2]);
    }
    return [...up, ...down.reverse()];
  }

  function strip(centre, phi, width, t, { tone = "mid" } = {}) {
    const u = [-Math.sin(phi), Math.cos(phi), 0];
    const rad = [Math.cos(phi), Math.sin(phi)];
    const pts = centre.map(([r, z]) => [r * rad[0], r * rad[1], z]);
    const nrm = centre.map((_, i) => {
      const p = centre[Math.max(0, i - 1)], q = centre[Math.min(centre.length - 1, i + 1)];
      const dr = q[0] - p[0], dz = q[1] - p[1], len = Math.hypot(dr, dz) || 1;
      return [(-dz / len) * rad[0], (-dz / len) * rad[1], dr / len];
    });
    const corner = (i, su, sn) => [pts[i][0] + u[0] * su * width / 2 + nrm[i][0] * sn * t / 2, pts[i][1] + u[1] * su * width / 2 + nrm[i][1] * sn * t / 2, pts[i][2] + nrm[i][2] * sn * t / 2];
    const faces = [];
    for (let i = 0; i < pts.length - 1; i++) {
      faces.push([corner(i, -1, 1), corner(i, 1, 1), corner(i + 1, 1, 1), corner(i + 1, -1, 1)]);
      faces.push([corner(i, 1, -1), corner(i, -1, -1), corner(i + 1, -1, -1), corner(i + 1, 1, -1)]);
      faces.push([corner(i, 1, 1), corner(i, 1, -1), corner(i + 1, 1, -1), corner(i + 1, 1, 1)]);
      faces.push([corner(i, -1, -1), corner(i, -1, 1), corner(i + 1, -1, 1), corner(i + 1, -1, -1)]);
    }
    const last = pts.length - 1;
    faces.push([corner(0, -1, -1), corner(0, 1, -1), corner(0, 1, 1), corner(0, -1, 1)]);
    faces.push([corner(last, -1, 1), corner(last, 1, 1), corner(last, 1, -1), corner(last, -1, -1)]);
    return solid(faces, { tone });
  }

  function solid(faces, { tone = "mid", lit = false } = {}) {
    const facets = [];
    let edges = "";
    for (const face of faces) {
      const nrm = unit(cross(sub(face[1], face[0]), sub(face[2], face[0])));
      if (dot(nrm, V) <= 1e-6) continue;
      const mid = face.reduce((s, p) => [s[0] + p[0] / face.length, s[1] + p[1] / face.length, s[2] + p[2] / face.length], [0, 0, 0]);
      facets.push({ depth: dot(mid, V), cls: toneClass(nrm), d: poly(face) });
    }
    const fill = facets.map((x) => x.d).join("");
    for (const face of faces) {
      const nrm = unit(cross(sub(face[1], face[0]), sub(face[2], face[0])));
      if (dot(nrm, V) > 1e-6) edges += poly(face);
    }
    return `<g class="iso-solid"${lit ? " data-lit" : ""}><path class="iso-fill" d="${fill}"/>${emit(facets)}<path class="iso-line iso-edge" data-tone="${tone}" d="${edges}"/></g>`;
  }

  function box(o, ax, ay, az, sx, sy, sz, opts) {
    const p = (i, j, k) => [o[0] + ax[0] * i * sx + ay[0] * j * sy + az[0] * k * sz, o[1] + ax[1] * i * sx + ay[1] * j * sy + az[1] * k * sz, o[2] + ax[2] * i * sx + ay[2] * j * sy + az[2] * k * sz];
    const faces = [
      [p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1)],
      [p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), p(1, 0, 0)],
      [p(0, 0, 0), p(1, 0, 0), p(1, 0, 1), p(0, 0, 1)],
      [p(1, 1, 0), p(0, 1, 0), p(0, 1, 1), p(1, 1, 1)],
      [p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), p(1, 0, 1)],
      [p(0, 1, 0), p(0, 0, 0), p(0, 0, 1), p(0, 1, 1)],
    ];
    return solid(faces, opts);
  }

  return { rev, cut, sheet, strip, solid, box, at, cutAt, poly, line, V, T, A, TH0, TH1 };
}

export function spiderZ(r, x) {
  const w = r <= 14.5 ? 1 : r >= 33 ? 0 : 1 - ((r - 14.5) / 18.5);
  const ww = w * w * (3 - 2 * w);
  const env = r < 15.5 || r > 32 ? 0 : Math.sin(Math.PI * (r - 15.5) / 16.5);
  return 39.8 + x * ww + 1.1 * Math.sin((2 * Math.PI * (r - 15.5)) / 4.125) * Math.pow(env, 0.35);
}

export function tinsel(x, th) {
  const pts = [[40.4, 31.2], [36.5, 33.6], [33.4, 36.4], [32.2, 38.6]];
  for (let r = 31.6; r >= 13.2; r -= 0.4) pts.push([r, spiderZ(r, x) + 0.55]);
  pts.push([12.95, 39.8 + x + 0.9], [12.6, 40.9 + x]);
  return pts.map(([r, z]) => [r * Math.cos(th), r * Math.sin(th), z]);
}

export const DRIVER = {
  BL: 6.0,
  RE: 3.6,
  K: 1.2,
  XMAX: 5,
  VMAX: 3.6,
};

export function coneZ(r) {
  return 41 + 21 * Math.pow(Math.max(0, (r - 12.95) / 42.05), 0.9);
}

export function spiderCentre(x) {
  const pts = [];
  const r0 = 12.55, r1 = 38, n = 64;
  for (let i = 0; i <= n; i++) {
    const r = r0 + ((r1 - r0) * i) / n;
    pts.push([r, spiderZ(r, x)]);
  }
  return pts;
}

export function surroundCentre(x) {
  const pts = [];
  const zi = 62.75 + x, zo = 64.85;
  for (let i = 0; i <= 4; i++) pts.push([52 + (3.5 * i) / 4, zi]);
  const p0 = [55.5, zi], p1 = [61.5, zo];
  const mid = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2];
  const half = [(p1[0] - p0[0]) / 2, (p1[1] - p0[1]) / 2];
  const hl = Math.hypot(half[0], half[1]);
  const nUp = [-half[1] / hl, half[0] / hl];
  const H = 3.2;
  const m = 20;
  for (let i = 1; i < m; i++) {
    const phi = Math.PI - (Math.PI * i) / m;
    pts.push([mid[0] + Math.cos(phi) * half[0] + Math.sin(phi) * H * nUp[0], mid[1] + Math.cos(phi) * half[1] + Math.sin(phi) * H * nUp[1]]);
  }
  for (let i = 0; i <= 4; i++) pts.push([61.5 + (3.5 * i) / 4, zo]);
  return pts;
}
