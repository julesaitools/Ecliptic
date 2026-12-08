// Orbit camera around a (possibly moving) target, with eased flights and inertia.
// World space is heliocentric ecliptic, z up, units AU.

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a, b, t) => a + (b - a) * t;

export class OrbitCamera {
  constructor() {
    this.target = [0, 0, 0];
    this.yaw = -0.6;        // azimuth around z, radians
    this.pitch = 0.55;      // elevation above the ecliptic, radians
    this.distance = 14;     // AU
    this.fov = 38 * Math.PI / 180;
    this.minDistance = 0.004;
    this.maxDistance = 4000;
    this.vyaw = 0; this.vpitch = 0;
    this.flight = null;
    this.follow = null;     // () => [x,y,z]
    this.autoRotate = 0;    // rad/s
    this.view = new Float32Array(16);
    this.proj = new Float32Array(16);
    this.viewProj = new Float32Array(16);
    this.eye = [0, 0, 0];
  }

  rotate(dx, dy) {
    this.flight = null;
    this.vyaw = -dx * 0.005;
    this.vpitch = dy * 0.005;
    this.yaw += this.vyaw;
    this.pitch = clamp(this.pitch + this.vpitch, -1.53, 1.53);
  }

  zoom(factor) {
    if (this.flight) this.flight.d1 *= factor;
    else this.distance = clamp(this.distance * factor, this.minDistance, this.maxDistance);
  }

  flyTo({ target = null, follow, distance, yaw, pitch, duration = 2.6 }) {
    // target: fixed point; follow: function giving a moving point. Either may be omitted.
    const start = this.currentTarget();
    let dyaw = yaw === undefined ? 0 : yaw - this.yaw;
    dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw)); // shortest way round
    this.flight = {
      t: 0, duration,
      from: start,
      to: follow || (target ? () => target : () => start),
      d0: Math.log(this.distance), d1: distance === undefined ? this.distance : distance,
      y0: this.yaw, y1: this.yaw + dyaw,
      p0: this.pitch, p1: pitch === undefined ? this.pitch : pitch,
      follow: follow || null,
    };
    this.follow = null;
    this.vyaw = this.vpitch = 0;
  }

  currentTarget() {
    return this.follow ? this.follow() : this.target.slice();
  }

  update(dt, aspect) {
    if (this.flight) {
      const f = this.flight;
      f.t = Math.min(1, f.t + dt / f.duration);
      const k = easeInOut(f.t);
      const to = f.to();
      this.target = [lerp(f.from[0], to[0], k), lerp(f.from[1], to[1], k), lerp(f.from[2], to[2], k)];
      this.distance = Math.exp(lerp(f.d0, Math.log(f.d1), k));
      this.yaw = lerp(f.y0, f.y1, k);
      this.pitch = lerp(f.p0, f.p1, k);
      if (f.t >= 1) {
        this.follow = f.follow;
        this.flight = null;
      }
    } else {
      if (this.follow) this.target = this.follow();
      // inertia
      this.yaw += this.vyaw; this.pitch = clamp(this.pitch + this.vpitch, -1.53, 1.53);
      this.vyaw *= 0.9; this.vpitch *= 0.9;
      if (Math.abs(this.vyaw) < 1e-5) this.vyaw = 0;
      if (Math.abs(this.vpitch) < 1e-5) this.vpitch = 0;
      this.yaw += this.autoRotate * dt;
    }
    this.compute(aspect);
  }

  compute(aspect) {
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    const d = this.distance, t = this.target;
    const eye = [t[0] + d * cp * cy, t[1] + d * cp * sy, t[2] + d * sp];
    this.eye = eye;
    lookAt(this.view, eye, t, [0, 0, 1]);
    // In portrait, widen the vertical field so the horizontal view stays useful.
    const fovY = aspect < 1 ? Math.min(1.7, 2 * Math.atan(Math.tan(this.fov / 2) / Math.pow(aspect, 0.8))) : this.fov;
    perspective(this.proj, fovY, aspect, d * 0.002, d * 400 + 5000);
    multiply(this.viewProj, this.proj, this.view);
  }

  // World point -> CSS pixel coordinates. Returns null when behind the camera.
  project(p, width, height, out = [0, 0, 0]) {
    const m = this.viewProj;
    const x = m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12];
    const y = m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13];
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    if (w <= 1e-9) return null;
    out[0] = (x / w * 0.5 + 0.5) * width;
    out[1] = (1 - (y / w * 0.5 + 0.5)) * height;
    out[2] = w;
    return out;
  }

  get flying() { return !!this.flight; }
}

function lookAt(out, eye, center, up) {
  let zx = eye[0] - center[0], zy = eye[1] - center[1], zz = eye[2] - center[2];
  let len = Math.hypot(zx, zy, zz) || 1; zx /= len; zy /= len; zz /= len;
  let xx = up[1] * zz - up[2] * zy, xy = up[2] * zx - up[0] * zz, xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1; xx /= len; xy /= len; xz /= len;
  const yx = zy * xz - zz * xy, yy = zz * xx - zx * xz, yz = zx * xy - zy * xx;
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
}

function perspective(out, fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
  out.fill(0);
  out[0] = f / aspect; out[5] = f;
  out[10] = (far + near) * nf; out[11] = -1;
  out[14] = 2 * far * near * nf;
}

function multiply(out, a, b) {
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
}
