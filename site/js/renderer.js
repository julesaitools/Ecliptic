// WebGL2 renderer: 1.6M objects propagated on the GPU along their Kepler orbits,
// accumulated in a float buffer and tone-mapped so density reads as tone.

const KEPLER_GLSL = `
const float PI = 3.141592653589793;
const float TAU = 6.283185307179586;
uniform float uScaleMix;
float compressR(float r) { return r <= 1.0 ? r : 1.0 + 2.0 * (sqrt(r) - 1.0); }
vec3 scaled(vec3 p) {
  float r = length(p);
  float k = r > 1e-9 ? 1.0 + (compressR(r) / r - 1.0) * uScaleMix : 1.0;
  return p * k;
}`;

const POINT_VS = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in float qa;
layout(location=1) in float qe;
layout(location=2) in float qi;
layout(location=3) in float qo;
layout(location=4) in float qw;
layout(location=5) in float qm;
layout(location=6) in uint cls;
layout(location=7) in float qh;
uniform mat4 uViewProj;
uniform float uDays;
uniform vec2 uLogA;          // ln(amin), ln(amax)-ln(amin)
uniform vec3 uColor[10];
uniform float uAlpha[10];
uniform float uSize[10];
uniform float uGain;
uniform float uSizeBoost;
uniform float uPixelRatio;
uniform float uReveal;
uniform int uPickBase;       // >0 in the pick pass
out vec4 vColor;
out float vSize;
${KEPLER_GLSL}
void main() {
  float vis = uAlpha[cls];
  // reveal sweeps outward from the Sun in log(a)
  vis *= smoothstep(uReveal, uReveal - 0.025, qa);
  if (vis < 0.002) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vColor = vec4(0); vSize = 0.0; return; }

  float a = exp(uLogA.x + qa * uLogA.y);
  float e = qe;
  float inc = qi * PI, om = qo * TAU, w = qw * TAU;
  float n = 0.01720209895 * pow(a, -1.5);
  float M = qm * TAU + mod(n * uDays, TAU);
  M = mod(M + PI, TAU) - PI;
  float E = M + 0.85 * e * sign(sin(M));
  for (int k = 0; k < 7; k++) {
    E -= (E - e * sin(E) - M) / (1.0 - e * cos(E));
  }
  float x = a * (cos(E) - e);
  float y = a * sqrt(max(0.0, 1.0 - e * e)) * sin(E);
  float cO = cos(om), sO = sin(om), cw = cos(w), sw = sin(w), ci = cos(inc), si = sin(inc);
  vec3 p = vec3(
    (cO * cw - sO * sw * ci) * x + (-cO * sw - sO * cw * ci) * y,
    (sO * cw + cO * sw * ci) * x + (-sO * sw + cO * cw * ci) * y,
    sw * si * x + cw * si * y);
  gl_Position = uViewProj * vec4(scaled(p), 1.0);

  // brighter (lower H) objects get slightly larger points
  float H = qh > 0.999 ? 16.0 : qh * 255.0 / 8.0 - 1.0;
  float hk = clamp(1.0 + (15.0 - H) * 0.07, 0.75, 2.2);
  float size = uSize[cls] * hk * uSizeBoost * uPixelRatio;
  if (uPickBase > 0) {
    gl_PointSize = max(size, 7.0 * uPixelRatio);
    uint id = uint(gl_VertexID) + 1u;
    vColor = vec4(float(id & 255u), float((id >> 8) & 255u), float((id >> 16) & 255u), 255.0) / 255.0;
    vSize = 0.0;
    return;
  }
  float alpha = vis * uGain;
  // sub-pixel points keep their energy instead of popping to a full pixel
  if (size < 1.0) { alpha *= size * size; size = 1.0; }
  gl_PointSize = size;
  vSize = size;
  vColor = vec4(uColor[cls] * alpha, 1.0);
}`;

const POINT_FS = `#version 300 es
precision mediump float;
in vec4 vColor;
in float vSize;
out vec4 o;
void main() {
  if (vSize > 2.5) {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float r2 = dot(c, c);
    if (r2 > 1.0) discard;
    o = vec4(vColor.rgb * (1.0 - smoothstep(0.35, 1.0, r2)), 1.0);
  } else {
    o = vColor;
  }
}`;

const QUAD_VS = `#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

const TONEMAP_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uHdr;
uniform vec3 uBg;
uniform float uExposure;
out vec4 o;
void main() {
  vec3 c = texture(uHdr, vUv).rgb * uExposure;
  vec3 t = 1.0 - exp(-c);                      // soft shoulder: density never clips to white
  vec2 q = vUv - 0.5;
  vec3 bg = uBg * (1.0 - 0.35 * dot(q, q));     // faint falloff toward the corners
  o = vec4(1.0 - (1.0 - bg) * (1.0 - t), 1.0);  // screen over the ink ground
}`;

const LINE_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
uniform mat4 uViewProj;
${KEPLER_GLSL}
void main() { gl_Position = uViewProj * vec4(scaled(aPos), 1.0); }`;

const LINE_FS = `#version 300 es
precision mediump float;
uniform vec4 uColor;
out vec4 o;
void main() { o = uColor; }`;

const MARK_VS = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec4 aColor;
layout(location=2) in float aSize;
uniform mat4 uViewProj;
uniform float uPixelRatio;
out vec4 vColor;
${KEPLER_GLSL}
void main() {
  gl_Position = uViewProj * vec4(scaled(aPos), 1.0);
  gl_PointSize = aSize * uPixelRatio;
  vColor = aColor;
}`;

const MARK_FS = `#version 300 es
precision mediump float;
in vec4 vColor;
out vec4 o;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float r = length(c);
  float core = 1.0 - smoothstep(0.42, 0.52, r);
  float halo = (1.0 - smoothstep(0.0, 1.0, r)) * 0.35 * vColor.a;
  float a = max(core, halo);
  if (a < 0.01) discard;
  o = vec4(vColor.rgb, a);
}`;

function compile(gl, vs, fs) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let k = 0; k < n; k++) {
    const info = gl.getActiveUniform(p, k);
    const name = info.name.replace(/\[0\]$/, '');
    u[name] = gl.getUniformLocation(p, info.name);
  }
  return { p, u };
}

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl) throw new Error('webgl2');
    this.gl = gl;
    this.canvas = canvas;
    this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    gl.getExtension('EXT_float_blend');
    this.points = compile(gl, POINT_VS, POINT_FS);
    this.tonemap = compile(gl, QUAD_VS, TONEMAP_FS);
    this.lines = compile(gl, LINE_VS, LINE_FS);
    this.marks = compile(gl, MARK_VS, MARK_FS);
    this.emptyVao = gl.createVertexArray();
    this.lineSets = new Map();
    this.markVao = gl.createVertexArray();
    this.markBuf = gl.createBuffer();
    this.markCount = 0;
    this.width = this.height = 0;
    this.ranges = [];
    this.count = 0;
  }

  setCatalogue(cat) {
    const gl = this.gl, N = cat.N;
    this.count = N;
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Uint8Array(cat.buffer, 0, N * 14), gl.STATIC_DRAW);
    for (let k = 0; k < 6; k++) {
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k, 1, gl.UNSIGNED_SHORT, true, 0, k * N * 2);
    }
    gl.enableVertexAttribArray(6);
    gl.vertexAttribIPointer(6, 1, gl.UNSIGNED_BYTE, 0, 12 * N);
    gl.enableVertexAttribArray(7);
    gl.vertexAttribPointer(7, 1, gl.UNSIGNED_BYTE, true, 0, 13 * N);
    gl.bindVertexArray(null);
    this.ranges = cat.meta.classes.map((c) => [c.id, c.start, c.count]);
    this.logA = [cat.la, cat.lspan];
  }

  resize(cssW, cssH, dpr) {
    const gl = this.gl;
    const w = Math.max(1, Math.round(cssW * dpr)), h = Math.max(1, Math.round(cssH * dpr));
    if (w === this.width && h === this.height) return;
    this.width = w; this.height = h; this.dpr = dpr;
    this.canvas.width = w; this.canvas.height = h;
    const mkTarget = (internal, format, type) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return ok ? { tex, fb } : null;
    };
    for (const t of [this.hdrTarget, this.pickTarget]) if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); }
    this.hdrTarget = this.hdr ? mkTarget(gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT) : null;
    if (!this.hdrTarget) { this.hdr = false; this.hdrTarget = mkTarget(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE); }
    this.pickTarget = mkTarget(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE);
  }

  setLines(key, positions) {
    const gl = this.gl;
    let s = this.lineSets.get(key);
    if (!s) {
      s = { vao: gl.createVertexArray(), buf: gl.createBuffer(), count: 0 };
      gl.bindVertexArray(s.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, s.buf);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.bindVertexArray(null);
      this.lineSets.set(key, s);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, s.buf);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.DYNAMIC_DRAW);
    s.count = positions.length / 3;
  }

  // marks: array of {p:[x,y,z], color:[r,g,b,haloAlpha], size}
  setMarks(marks) {
    const gl = this.gl;
    const data = new Float32Array(marks.length * 8);
    marks.forEach((m, k) => data.set([m.p[0], m.p[1], m.p[2], ...m.color, m.size], k * 8));
    gl.bindVertexArray(this.markVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.markBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 12);
    gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 1, gl.FLOAT, false, 32, 28);
    gl.bindVertexArray(null);
    this.markCount = marks.length;
  }

  setPointUniforms(prog, s, pickBase) {
    const gl = this.gl, u = prog.u;
    gl.uniformMatrix4fv(u.uViewProj, false, s.viewProj);
    gl.uniform1f(u.uDays, s.days);
    gl.uniform2f(u.uLogA, this.logA[0], this.logA[1]);
    gl.uniform3fv(u.uColor, s.classColor);
    gl.uniform1fv(u.uAlpha, s.classAlpha);
    gl.uniform1fv(u.uSize, s.classSize);
    gl.uniform1f(u.uGain, s.gain);
    gl.uniform1f(u.uSizeBoost, s.sizeBoost);
    gl.uniform1f(u.uPixelRatio, this.dpr);
    gl.uniform1f(u.uReveal, s.reveal);
    gl.uniform1f(u.uScaleMix, s.scaleMix);
    gl.uniform1i(u.uPickBase, pickBase);
  }

  drawPoints(s) {
    const gl = this.gl;
    gl.bindVertexArray(this.vao);
    for (const [id, start, count] of this.ranges) {
      if (count && s.classAlpha[id] > 0.002) gl.drawArrays(gl.POINTS, start, count);
    }
  }

  // s: frame state from main.js
  render(s) {
    const gl = this.gl;
    // 1. accumulate points
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.hdrTarget.fb);
    gl.viewport(0, 0, this.width, this.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (this.vao) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(this.points.p);
      this.setPointUniforms(this.points, s, 0);
      this.drawPoints(s);
    }
    // 2. tone-map to screen
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.BLEND);
    gl.useProgram(this.tonemap.p);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.hdrTarget.tex);
    gl.uniform1i(this.tonemap.u.uHdr, 0);
    gl.uniform3fv(this.tonemap.u.uBg, s.background);
    gl.uniform1f(this.tonemap.u.uExposure, this.hdr ? s.exposure : 1.0);
    gl.bindVertexArray(this.emptyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // 3. hairline orbits
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(this.lines.p);
    gl.uniformMatrix4fv(this.lines.u.uViewProj, false, s.viewProj);
    gl.uniform1f(this.lines.u.uScaleMix, s.scaleMix);
    for (const [key, color] of s.lines) {
      const set = this.lineSets.get(key);
      if (!set || !set.count || color[3] <= 0.003) continue;
      gl.uniform4fv(this.lines.u.uColor, color);
      gl.bindVertexArray(set.vao);
      gl.drawArrays(gl.LINE_STRIP, 0, set.count);
    }
    // 4. Sun and planets
    if (this.markCount) {
      gl.useProgram(this.marks.p);
      gl.uniformMatrix4fv(this.marks.u.uViewProj, false, s.viewProj);
      gl.uniform1f(this.marks.u.uPixelRatio, this.dpr);
      gl.uniform1f(this.marks.u.uScaleMix, s.scaleMix);
      gl.bindVertexArray(this.markVao);
      gl.drawArrays(gl.POINTS, 0, this.markCount);
    }
    gl.bindVertexArray(null);
  }

  // Returns the catalogue index nearest to (x, y) in CSS px, or -1.
  pick(s, x, y, radius = 10) {
    const gl = this.gl;
    if (!this.vao) return -1;
    const px = Math.round(x * this.dpr), py = Math.round(this.height - y * this.dpr);
    const r = Math.round(radius * this.dpr), size = 2 * r + 1;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pickTarget.fb);
    gl.viewport(0, 0, this.width, this.height);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(px - r, py - r, size, size);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.BLEND);
    gl.useProgram(this.points.p);
    this.setPointUniforms(this.points, s, 1);
    this.drawPoints(s);
    const buf = new Uint8Array(size * size * 4);
    gl.readPixels(px - r, py - r, size, size, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    let best = -1, bestD = Infinity;
    for (let j = 0; j < size; j++) {
      for (let i = 0; i < size; i++) {
        const o = (j * size + i) * 4;
        const id = buf[o] | (buf[o + 1] << 8) | (buf[o + 2] << 16);
        if (!id) continue;
        const d = (i - r) ** 2 + (j - r) ** 2;
        if (d < bestD) { bestD = d; best = id - 1; }
      }
    }
    return best;
  }
}
