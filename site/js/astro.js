// Orbital mechanics shared by the CPU side (planets, selection, labels).
// The GPU vertex shader in renderer.js implements the same maths for all objects.

export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const AU_KM = 149597870.7;
const K = 0.01720209895; // Gaussian gravitational constant, rad/day at 1 AU

export const jdFromDate = (d) => d.getTime() / 86400000 + 2440587.5;
export const dateFromJd = (jd) => new Date((jd - 2440587.5) * 86400000);

export function solveKepler(M, e) {
  M = ((M + Math.PI) % TAU + TAU) % TAU - Math.PI;
  let E = M + 0.85 * e * Math.sign(Math.sin(M));
  for (let k = 0; k < 12; k++) {
    const f = E - e * Math.sin(E) - M;
    E -= f / (1 - e * Math.cos(E));
  }
  return E;
}

// Heliocentric ecliptic J2000 position (AU) from classical elements (radians).
export function position(a, e, i, om, w, M, out = [0, 0, 0]) {
  const E = solveKepler(M, e);
  const x = a * (Math.cos(E) - e);
  const y = a * Math.sqrt(1 - e * e) * Math.sin(E);
  return rotate(x, y, i, om, w, out);
}

function rotate(x, y, i, om, w, out) {
  const cO = Math.cos(om), sO = Math.sin(om), cw = Math.cos(w), sw = Math.sin(w), ci = Math.cos(i), si = Math.sin(i);
  out[0] = (cO * cw - sO * sw * ci) * x + (-cO * sw - sO * cw * ci) * y;
  out[1] = (sO * cw + cO * sw * ci) * x + (-sO * sw + cO * cw * ci) * y;
  out[2] = sw * si * x + cw * si * y;
  return out;
}

// Points along the full ellipse, for drawing an orbit.
export function orbitPath(a, e, i, om, w, segments = 360) {
  const pts = new Float32Array((segments + 1) * 3);
  const b = a * Math.sqrt(1 - e * e);
  const p = [0, 0, 0];
  for (let k = 0; k <= segments; k++) {
    // Sample eccentric anomaly with extra density near perihelion
    const E = (k / segments) * TAU;
    rotate(a * (Math.cos(E) - e), b * Math.sin(E), i, om, w, p);
    pts[k * 3] = p[0]; pts[k * 3 + 1] = p[1]; pts[k * 3 + 2] = p[2];
  }
  return pts;
}

export const meanMotion = (a) => K / Math.pow(a, 1.5); // rad/day
export const periodYears = (a) => Math.pow(a, 1.5);

// ---- Planets: JPL approximate elements (Standish), valid 1800–2050, fine for display beyond.
// a, e, I, L, long.peri, long.node, then rates per Julian century.
const PLANETS = [
  ["Mercury", [0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  ["Venus", [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]],
  ["Earth", [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0.0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0.0]],
  ["Mars", [1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  ["Jupiter", [5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  ["Saturn", [9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
  ["Uranus", [19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503], [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
  ["Neptune", [30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574], [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
];

export const PLANET_NAMES = PLANETS.map((p) => p[0]);

export function planetElements(index, jd) {
  const [, el, rate] = PLANETS[index];
  const T = (jd - 2451545.0) / 36525;
  const v = el.map((x, k) => x + rate[k] * T);
  const [a, e, I, L, peri, node] = v;
  const w = (peri - node) * DEG;
  const M = (L - peri) * DEG;
  return { a, e, i: I * DEG, om: node * DEG, w, M };
}

export function planetPosition(index, jd, out) {
  const p = planetElements(index, jd);
  return position(p.a, p.e, p.i, p.om, p.w, p.M, out);
}

// ---- Radial compression, mirrored in the shader. Continuous slope at 1 AU.
export function compressR(r) {
  return r <= 1 ? r : 1 + 2 * (Math.sqrt(r) - 1);
}
export function applyScale(p, mix, out = p) {
  const r = Math.hypot(p[0], p[1], p[2]);
  const k = r > 1e-9 ? 1 + (compressR(r) / r - 1) * mix : 1;
  out[0] = p[0] * k; out[1] = p[1] * k; out[2] = p[2] * k;
  return out;
}

// ---- Catalogue decoding (see scripts/build_data.py FORMAT).
export class Catalogue {
  constructor(buffer, meta) {
    const N = meta.drawn;
    this.N = N;
    this.meta = meta;
    this.buffer = buffer;
    const u16 = (k) => new Uint16Array(buffer, k * N * 2, N);
    this.qa = u16(0); this.qe = u16(1); this.qi = u16(2);
    this.qo = u16(3); this.qw = u16(4); this.qm = u16(5);
    this.cls = new Uint8Array(buffer, 12 * N, N);
    this.qh = new Uint8Array(buffer, 13 * N, N);
    const [amin, amax] = meta.aRange;
    this.la = Math.log(amin);
    this.lspan = Math.log(amax) - this.la;
    this.refJD = meta.refJD;
  }
  elements(idx) {
    const q = 1 / 65535;
    const a = Math.exp(this.la + this.qa[idx] * q * this.lspan);
    return {
      a,
      e: this.qe[idx] * q,
      i: this.qi[idx] * q * Math.PI,
      om: this.qo[idx] * q * TAU,
      w: this.qw[idx] * q * TAU,
      M0: this.qm[idx] * q * TAU,
      H: this.qh[idx] === 255 ? null : this.qh[idx] / 8 - 1,
      cls: this.cls[idx],
    };
  }
  positionAt(idx, jd, out = [0, 0, 0]) {
    const el = this.elements(idx);
    const M = el.M0 + meanMotion(el.a) * (jd - this.refJD);
    return position(el.a, el.e, el.i, el.om, el.w, M, out);
  }
}

// Diameter range (km) from absolute magnitude, for albedo 0.25 (small) to 0.05 (large).
export function diameterFromH(H) {
  const d = (p) => (1329 / Math.sqrt(p)) * Math.pow(10, -H / 5);
  return [d(0.25), d(0.05)];
}
