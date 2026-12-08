import { Renderer } from './renderer.js';
import { OrbitCamera } from './camera.js';
import {
  Catalogue, jdFromDate, dateFromJd, planetPosition, planetElements, orbitPath, PLANET_NAMES,
  applyScale, periodYears, diameterFromH, DEG, AU_KM,
} from './astro.js';

const $ = (s) => document.querySelector(s);
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fmtDate = (d) => `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
const isoDate = (d) => d.toISOString().slice(0, 10);

// ---------------------------------------------------------------- styling per population
const STYLE = {
  main:    { color: '#e9e3d5', alpha: 0.105, size: 1.05 },
  mars:    { color: '#d9c6a6', alpha: 0.22, size: 1.15 },
  hilda:   { color: '#97bede', alpha: 0.55, size: 1.35 },
  trojan:  { color: '#86c2b4', alpha: 0.55, size: 1.35 },
  centaur: { color: '#b9a9e6', alpha: 1.0, size: 2.2 },
  tno:     { color: '#8d9fe0', alpha: 0.85, size: 1.8 },
  other:   { color: '#a6a6a6', alpha: 0.8, size: 1.6 },
  comet:   { color: '#bfe9f5', alpha: 1.0, size: 2.2 },
  neo:     { color: '#f2a93b', alpha: 0.42, size: 1.7 },
  pha:     { color: '#ff5a36', alpha: 1.25, size: 2.6 },
};
const hexRgb = (h) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255);
const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const BG = hexRgb('#0b0e15');

// ---------------------------------------------------------------- state
const now = new Date();
const JD_MIN = jdFromDate(new Date(Date.UTC(1950, 0, 1)));
const JD_MAX = jdFromDate(new Date(Date.UTC(2100, 0, 1)));
const state = {
  jd: jdFromDate(now),
  playing: !reduceMotion,
  speed: 7,
  scaleMix: 0, scaleTarget: 0,
  reveal: 0, revealT: 0, revealing: false,
  chapter: 'intro',
  selected: -1,
  hover: -1,
  storyStarted: false,
  interacted: false,
};

let meta = null, cat = null, renderer = null, camera = new OrbitCamera();
let classKeys = [], classAlpha = new Float32Array(10), classTarget = new Float32Array(10);
const classColor = new Float32Array(30), classSize = new Float32Array(10);
let searchIndex = null, searchPromise = null;
const notable = {}; // name -> catalogue index
const detailCache = new Map();

// ---------------------------------------------------------------- boot
const statusEl = $('#status'), progressEl = $('#progress');

function setStatus(text, isError = false) {
  statusEl.classList.toggle('error', isError);
  statusEl.innerHTML = text;
}

async function boot() {
  try {
    renderer = new Renderer($('#sky'));
  } catch (err) {
    setStatus('Your browser can’t draw this map: it needs WebGL2. Try a recent Chrome, Edge, Firefox or Safari.', true);
    $('.begin').disabled = true;
    return;
  }
  resize();
  addEventListener('resize', resize);
  requestAnimationFrame(frame);
  bindUI();
  try {
    meta = await (await fetch('data/meta.json')).json();
  } catch (err) {
    return loadFailed();
  }
  applyMeta();
  loadObjects().catch(loadFailed);
}

function loadFailed() {
  setStatus('Couldn’t load the catalogue. <button type="button" id="retry">Try again</button>', true);
  $('#retry')?.addEventListener('click', () => location.reload());
}

function applyMeta() {
  classKeys = meta.classes.map((c) => c.key);
  meta.classes.forEach((c) => {
    const s = STYLE[c.key];
    const rgb = hexRgb(s.color).map(srgbToLin);
    classColor.set(rgb.map((x) => Math.pow(x, 0.75)), c.id * 3);
    classSize[c.id] = s.size;
    classTarget[c.id] = s.alpha;
  });
  $('#total').textContent = fmt(meta.catalogueTotal);
  document.title = `Ecliptic · ${fmt(meta.catalogueTotal)} asteroids and comets`;
  const built = new Date(meta.builtAt.replace('Z', ':00Z'));
  $('#keyNote').innerHTML = `${fmt(meta.drawn)} objects drawn. ${fmt(meta.skippedOpen)} comets on open, one-time paths aren’t shown. Near-Earth comets (${fmt(meta.neoComets ?? 0)}) are counted with comets.`;
  $('#aboutData').innerHTML = `This build holds <strong>${fmt(meta.catalogueTotal)}</strong> objects, fetched from JPL on ${fmtDate(built)} and refreshed every week. Orbits are given at epoch ${meta.refDate}.`;
  const prev = meta.previous;
  const delta = prev && prev.catalogueTotal ? meta.catalogueTotal - prev.catalogueTotal : 0;
  $('#dateline').innerHTML = `Live NASA/JPL data, updated ${fmtDate(built)}` +
    (delta > 0 ? ` · <span class="delta">+${fmt(delta)}</span> new since the last update` : '') +
    ` · refreshed weekly · <a href="feed.xml">Follow updates</a>`;
  buildKey();
  setStatus(`Loading ${fmt(meta.drawn)} orbits…`);
}

async function loadObjects() {
  const res = await fetch('data/objects.bin.gz');
  if (!res.ok) throw new Error(res.status);
  const total = +res.headers.get('content-length') || 0;
  const reader = res.body.getReader();
  const parts = []; let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); got += value.length;
    if (total) {
      const pct = Math.min(99, Math.round((got / total) * 100));
      progressEl.firstElementChild.style.width = pct + '%';
      progressEl.setAttribute('aria-valuenow', pct);
      setStatus(`Loading ${fmt(meta.drawn)} orbits · ${pct}%`);
    }
  }
  let bytes = new Uint8Array(got); let o = 0;
  for (const p of parts) { bytes.set(p, o); o += p.length; }
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) { // still gzipped: the server sent it as a plain file
    setStatus(`Unpacking ${fmt(meta.drawn)} orbits…`);
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  }
  cat = new Catalogue(bytes.buffer, meta);
  renderer.setCatalogue(cat);
  document.querySelector('.masthead').classList.add('ready');
  state.revealing = true; state.revealT = reduceMotion ? 1 : 0;
  $('.begin').disabled = false;
  updatePlanetOrbits(true);
  await loadSearch();
  for (const n of ['Didymos', 'Apophis', 'Ceres', 'Bennu']) {
    const hit = searchIndex.find((r) => r[2] === n);
    if (hit) notable[n] = hit[0];
  }
  setChapter('intro', { fly: false });
  applyHash();
}

function loadSearch() {
  if (!searchPromise) {
    searchPromise = fetch('data/search.json').then((r) => r.json()).then((rows) => {
      searchIndex = rows.map((r) => [r[0], r[1], r[2], fold(r[1])]);
      return searchIndex;
    });
  }
  return searchPromise;
}
const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function details(idx) {
  const shard = Math.floor(idx / meta.detailShard);
  if (!detailCache.has(shard)) {
    detailCache.set(shard, fetch(`data/details/${String(shard).padStart(2, '0')}.json`).then((r) => r.json()));
  }
  return detailCache.get(shard).then((rows) => {
    const r = rows[idx - shard * meta.detailShard];
    return { pdes: r[0], name: r[1], jplClass: r[2], diameter: r[3], pha: !!r[4] };
  });
}

// ---------------------------------------------------------------- key / populations
function buildKey() {
  const ul = $('#classes');
  ul.innerHTML = '';
  // Show hazards first: that's what the story is about.
  const order = ['pha', 'neo', 'main', 'mars', 'hilda', 'trojan', 'centaur', 'tno', 'comet', 'other'];
  for (const key of order) {
    const c = meta.classes.find((x) => x.key === key);
    if (!c || !c.count) continue;
    const li = document.createElement('li');
    li.innerHTML = `<button type="button" aria-pressed="true" title="${c.description}" data-cls="${c.id}"><span class="sw" style="--c:${STYLE[key].color}"></span><span class="lbl">${c.label}</span><span class="num">${fmt(c.count)}</span></button>`;
    li.firstChild.addEventListener('click', (e) => togglePopulation(c.id, e.currentTarget));
    ul.appendChild(li);
  }
}
const userHidden = new Set();
function togglePopulation(id, btn) {
  if (userHidden.has(id)) userHidden.delete(id); else userHidden.add(id);
  btn.setAttribute('aria-pressed', String(!userHidden.has(id)));
  applyChapterAlpha();
}

// ---------------------------------------------------------------- story
const CHAPTERS = {
  intro: {
    h1: () => `<span id="total">${fmt(meta?.catalogueTotal ?? 1602345)}</span> asteroids and comets. <em>One test so far.</em>`,
    deck: () => 'Every object in NASA’s catalogue of small bodies, each moving along its own orbit around the Sun. Drag to turn, scroll to zoom, or begin the story.',
    cam: { target: [0, 0, 0], distance: 12.5, pitch: 0.62, yaw: -0.95 },
    spin: 0.018,
    notes: () => [
      { anchors: [() => polar(2.8, jupiterAngle() + 2.4)], title: 'Main belt', text: `${fmt(count('main'))} asteroids between Mars and Jupiter.` },
      innerWidth > 860 && { anchors: [() => polar(5.2, jupiterAngle() + Math.PI / 3)], title: 'Jupiter Trojans', text: `${fmt(count('trojan'))}, sharing Jupiter’s orbit.` },
      { anchors: [() => planetPos(2)], planet: 3, title: 'Earth', text: `${fmt(count('neo') + count('pha'))} asteroids cross or approach its orbit.`, kind: 'neo' },
    ].filter(Boolean),
  },
  crowd: {
    h1: () => 'Most of them keep their distance.',
    deck: () => `<strong>${fmt(count('main'))}</strong> asteroids circle in the main belt between Mars and Jupiter. Jupiter’s gravity herds thousands more: <strong>${fmt(count('trojan'))}</strong> Trojans share its orbit, and <strong>${fmt(count('hilda'))}</strong> Hildas trace a slow triangle.`,
    cam: () => ({ target: [0, 0, 0], distance: 17, pitch: 1.3, yaw: jupiterAngle() - Math.PI / 2 - 0.5 }),
    spin: 0.012,
    notes: () => [
      { anchors: [() => polar(2.75, jupiterAngle() + 2.0)], title: 'Main belt', text: `${fmt(count('main'))} asteroids. The largest, Ceres, is 939 km across; most are a few kilometres or less.`, side: 'auto' },
      { anchors: [() => polar(5.2, jupiterAngle() + Math.PI / 3)], title: 'Jupiter Trojans', text: 'Two swarms share Jupiter’s orbit. This one leads it by 60°…', side: 'auto' },
      { anchors: [() => polar(5.2, jupiterAngle() - Math.PI / 3)], title: '…and this one trails it.', text: '', side: 'auto', kind: 'minor' },
      { anchors: [() => polar(4.35, jupiterAngle() + Math.PI)], title: 'Hildas', text: 'They orbit three times for every two of Jupiter’s, so they bunch into a triangle.', side: 'auto' },
    ],
  },
  neighbours: {
    h1: () => `<span class="hl-neo">${fmt(count('neo') + count('pha'))}</span> pass near Earth’s orbit.`,
    deck: () => `These are the near-Earth asteroids (another ${fmt(meta.neoComets ?? 0)} near-Earth comets are counted with the comets). <span class="pha">${fmt(count('pha'))}</span> of them are large enough (about 140 m or more) and come close enough (within 7.5 million km of Earth’s orbit) to be called potentially hazardous. None of the known large ones has a significant chance of hitting Earth in the next 100 years, according to NASA.`,
    cam: { target: [0, 0, 0], distance: 4.6, pitch: 0.78 },
    spin: 0.01,
    focus: ['neo', 'pha', 'comet'],
    earth: true,
    orbits: () => (notable.Apophis !== undefined ? [[notable.Apophis, STYLE.pha.color]] : []),
    notes: () => [
      notable.Apophis !== undefined && { anchors: [() => objPos(notable.Apophis)], title: '99942 Apophis', text: 'About 340 m across. On 13 April 2029 it will pass Earth closer than our geostationary satellites.', side: 'auto', kind: 'pha' },
    ].filter(Boolean),
  },
  test: {
    h1: () => 'We have moved an asteroid <em>once</em>.',
    deck: () => 'On 26 September 2022, NASA’s DART spacecraft hit Dimorphos, the 150-metre moon of asteroid Didymos, at 6 km/s and shortened its orbit by 33 minutes. ESA’s Hera arrived in late 2026 to measure exactly what that push did.',
    cam: () => {
      const p = notable.Didymos !== undefined ? objPos(notable.Didymos) : [1, 0, 0];
      // place today's Didymos left of centre, clear of the key on the right
      return { target: [0, 0, 0], distance: 4.4, pitch: 1.0, yaw: Math.atan2(p[1], p[0]) + 2.0 };
    },
    spin: 0,
    focus: ['pha'],
    dimTo: 0.12,
    earth: true,
    orbits: () => (notable.Didymos !== undefined ? [[notable.Didymos, STYLE.pha.color]] : []),
    notes: () => [
      notable.Didymos !== undefined && { anchors: [() => objPos(notable.Didymos)], title: '65803 Didymos', text: innerWidth < 500 ? '780 m across, with its moon Dimorphos.' : '780 m across, with its moon Dimorphos. The only asteroid system humans have deliberately pushed.', side: 'auto', kind: 'pha' },
      notable.Didymos !== undefined && { anchors: [() => cat.positionAt(notable.Didymos, DART_JD)], title: 'DART impact, 26 Sep 2022', text: innerWidth < 500 ? '11 million km from Earth.' : 'Didymos was here, about 11 million km from Earth.', side: 'auto', kind: 'minor' },
    ].filter(Boolean),
  },
  explore: {
    h1: () => 'Now it’s your turn.',
    deck: () => `Drag to turn, scroll to zoom and click any point to identify it. Or search ${fmt(searchIndex?.length ?? 71000)} named and near-Earth objects.`,
    cam: { target: [0, 0, 0], distance: 15, pitch: 0.6 },
    spin: 0.012,
  },
};
const STORY = ['crowd', 'neighbours', 'test', 'explore'];
const DART_JD = jdFromDate(new Date(Date.UTC(2022, 8, 26, 23, 14)));
const count = (key) => meta?.classes.find((c) => c.key === key)?.count ?? 0;
const polar = (r, ang) => [r * Math.cos(ang), r * Math.sin(ang), 0];
const jupiterAngle = () => { const p = planetPosition(4, state.jd, [0, 0, 0]); return Math.atan2(p[1], p[0]); };
const planetPos = (k) => planetPosition(k, state.jd, [0, 0, 0]);
const objPos = (idx) => cat.positionAt(idx, state.jd);
const scaledObjPos = (idx) => applyScale(objPos(idx), state.scaleMix);

let chapterOrbits = [];
function setChapter(key, { fly = true } = {}) {
  const ch = CHAPTERS[key];
  if (!ch || !meta) return;
  state.chapter = key;
  // "The one test" is about where Didymos is today: hold the clock there.
  if (key === 'test') { state.resumeAfterTest = state.playing; state.jd = jdFromDate(new Date()); setPlaying(false); }
  else if (state.resumeAfterTest) { state.resumeAfterTest = false; setPlaying(true); }
  const mast = $('.masthead');
  mast.classList.add('swap');
  setTimeout(() => {
    $('#headline').innerHTML = ch.h1();
    $('#deck').innerHTML = ch.deck();
    mast.classList.remove('swap');
  }, reduceMotion ? 0 : 280);
  if (key !== 'intro') {
    state.storyStarted = true;
    $('#chapters').classList.add('started');
    document.body.classList.toggle('story-on', key !== 'explore');
  }
  const idx = STORY.indexOf(key);
  document.querySelectorAll('#chapters ol button').forEach((b, k) => {
    b.toggleAttribute('aria-current', k === idx);
    if (k === idx) b.setAttribute('aria-current', 'step');
    b.classList.toggle('done', k < idx);
  });
  applyChapterAlpha();
  if (fly) {
    const cam = typeof ch.cam === 'function' ? ch.cam() : ch.cam;
    camera.flyTo({ ...cam, duration: reduceMotion ? 0.01 : key === 'test' || state.chapter === 'test' ? 3.4 : 2.8 });
  }
  camera.autoRotate = reduceMotion || state.interacted ? 0 : ch.spin;
  chapterOrbits = (ch.orbits ? ch.orbits() : []).map(([i, color]) => {
    const el = cat.elements(i);
    renderer.setLines('ch' + i, orbitPath(el.a, el.e, el.i, el.om, el.w, 512));
    return ['ch' + i, color];
  });
  setNotes(ch.notes ? ch.notes() : []);
  $('#key').classList.toggle('dim', !!ch.focus);
}

function applyChapterAlpha() {
  if (!meta) return;
  const ch = CHAPTERS[state.chapter];
  meta.classes.forEach((c) => {
    let a = STYLE[c.key].alpha;
    if (ch.focus && !ch.focus.includes(c.key)) a *= ch.dimTo ?? 0.22;
    if (userHidden.has(c.id)) a = 0;
    classTarget[c.id] = a;
  });
}

// ---------------------------------------------------------------- annotations
let notes = [];
const svg = $('#leaders'), notesEl = $('#notes'), labelsEl = $('#labels');
const SVGNS = 'http://www.w3.org/2000/svg';

function setNotes(list) {
  for (const n of notes) {
    n.el.classList.add('hide'); n.g.classList.add('hide');
    setTimeout(() => { n.el.remove(); n.g.remove(); }, 700);
  }
  notes = list.map((spec, k) => {
    const el = document.createElement('div');
    el.className = 'note hide' + (spec.kind ? ' ' + spec.kind : '');
    el.innerHTML = `<b>${spec.title}</b>${spec.text ? `<p>${spec.text}</p>` : ''}`;
    notesEl.appendChild(el);
    const g = document.createElementNS(SVGNS, 'g');
    g.setAttribute('class', 'g hide');
    const parts = spec.anchors.map(() => {
      const halo = document.createElementNS(SVGNS, 'line');
      halo.setAttribute('class', 'halo');
      const line = document.createElementNS(SVGNS, 'line');
      const dot = document.createElementNS(SVGNS, 'circle');
      dot.setAttribute('r', '3'); dot.setAttribute('class', 'dot');
      g.append(halo, line, dot);
      return { halo, line, dot };
    });
    svg.appendChild(g);
    const n = { spec, el, g, parts, born: performance.now() + 900 + k * 260, side: null };
    return n;
  });
}

// Screen areas annotations and labels must stay out of (UI chrome and its text).
let keepOut = [];
function measureKeepOut() {
  const bar = document.getElementById('timebar').offsetHeight;
  if (bar && bar !== measureKeepOut.bar) { measureKeepOut.bar = bar; document.documentElement.style.setProperty('--barh', bar + 'px'); }
  const els = ['.wordmark', '#headline', '#deck', '#key', '.search', '#chapters', '#timebar', '#card:not([hidden])', '#about:not([hidden])'];
  keepOut = [];
  for (const sel of els) {
    const el = document.querySelector(sel);
    if (!el) continue;
    const r = el.getBoundingClientRect();
    if (r.width && r.height) keepOut.push([r.left - 8, r.top - 8, r.right + 8, r.bottom + 8]);
  }
}
const overlap = (x, y, w, h) => {
  let s = 0;
  for (const [l, t, r, b] of keepOut) {
    const ox = Math.min(x + w, r) - Math.max(x, l), oy = Math.min(y + h, b) - Math.max(y, t);
    if (ox > 0 && oy > 0) s += ox * oy;
  }
  return s;
};
const inKeepOut = (x, y) => keepOut.some(([l, t, r, b]) => x > l && x < r && y > t && y < b);

function layoutNotes(W, H, sun, reserved = []) {
  const t = performance.now();
  const placed = reserved.slice(); // the Sun and Earth labels outrank captions
  for (const n of notes) {
    const pts = n.spec.anchors.map((f) => {
      const p = applyScale(f(), state.scaleMix, [0, 0, 0]);
      return camera.project(p, W, H);
    });
    const main = pts[0];
    const visible = !!main && main[0] > 8 && main[0] < W - 8 && main[1] > 8 && main[1] < H - 8 && !inKeepOut(main[0], main[1]) && t > n.born && !camera.flying;
    n.el.classList.toggle('hide', !visible);
    n.g.classList.toggle('hide', !visible);
    if (!main) continue;
    if (!n.size || n.size[0] === 0) n.size = [n.el.offsetWidth, n.el.offsetHeight];
    const [bw, bh] = n.size;
    // Candidate boxes: push outward from the Sun first, so text lands on quieter ground.
    const cx = sun ? sun[0] : W / 2, cy = sun ? sun[1] : H / 2;
    const ox = main[0] >= cx ? 1 : -1, oy = main[1] >= cy ? 1 : -1;
    const dirs = [[ox, oy], [ox, -oy], [-ox, oy], [-ox, -oy]];
    const cands = [30, 110, 180].flatMap((reach, far) => dirs.map(([sx, sy]) => {
      const x = sx > 0 ? main[0] + 46 : main[0] - 46 - bw;
      const y = sy > 0 ? main[1] + reach : main[1] - reach - bh;
      let score = overlap(x, y, bw, bh) * 4 + far * 600; // a longer leader costs a little
      placed.forEach((p, i) => {
        const a = Math.max(0, Math.min(x + bw, p[0] + p[2]) - Math.max(x, p[0])) * Math.max(0, Math.min(y + bh, p[1] + p[3]) - Math.max(y, p[1]));
        score += a * (i < reserved.length ? 60 : 6);
      });
      if (x < 8 || y < 8 || x + bw > W - 8 || y + bh > H - 8) score += 1e6;
      return { x, y, sx, sy, far, score };
    }));
    // keep the previous placement unless another one is clearly better (no flicker)
    let best = cands.reduce((a, b) => (b.score < a.score ? b : a));
    const prev = n.place && cands.find((c) => c.sx === n.place.sx && c.sy === n.place.sy && c.far === n.place.far);
    if (prev && prev.score <= best.score + 400) best = prev;
    n.place = best;
    const x = Math.max(8, Math.min(W - bw - 8, best.x)), y = Math.max(8, Math.min(H - bh - 8, best.y));
    if (visible) placed.push([x, y, bw, bh]);
    n.side = best.sx > 0 ? 'right' : 'left';
    n.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    n.el.classList.toggle('left', n.side === 'left');
    n.el.classList.toggle('right', n.side === 'right');
    const ax = n.side === 'right' ? x : x + bw;
    const ay = best.sy > 0 ? y + 2 : y + bh - 2;
    n.layout = { x, y, w: bw, h: bh, ax, ay, pts, visible };
    n.parts.forEach((part, k) => {
      const p = pts[k];
      const ok = !!p;
      part.halo.style.display = part.line.style.display = part.dot.style.display = ok ? '' : 'none';
      if (!ok) return;
      for (const l of [part.halo, part.line]) {
        l.setAttribute('x1', ax); l.setAttribute('y1', ay);
        l.setAttribute('x2', p[0]); l.setAttribute('y2', p[1]);
      }
      if (visible) placed.push([p[0] - 6, p[1] - 6, 12, 12]); // keep labels off the anchor
      part.dot.setAttribute('cx', p[0]); part.dot.setAttribute('cy', p[1]);
    });
  }
  return placed;
}
// Sun, Earth, Jupiter, Mars, Saturn, Venus, Mercury, Uranus, Neptune
const LABEL_PRIORITY = [0, 3, 5, 4, 6, 2, 1, 7, 8];

// planet + selection labels
const planetLabels = ['Sun', ...PLANET_NAMES].map((name) => {
  const el = document.createElement('div');
  el.className = 'plabel'; el.textContent = name;
  labelsEl.appendChild(el);
  return el;
});
const selLabel = document.createElement('div');
selLabel.className = 'plabel sel';
labelsEl.appendChild(selLabel);
const selRing = document.createElementNS(SVGNS, 'circle');
selRing.setAttribute('r', '9'); selRing.setAttribute('class', 'ring');
svg.appendChild(selRing);

// ---------------------------------------------------------------- planets
let orbitsJd = -1e9;
const PLANET_COLORS = ['#c9c2b4', '#e8d9b0', '#9cc4ff', '#e07a54', '#e2c79c', '#e6d3a1', '#a9dbe3', '#7f9ff0'];
function updatePlanetOrbits(force) {
  if (!force && Math.abs(state.jd - orbitsJd) < 3650) return;
  orbitsJd = state.jd;
  for (let k = 0; k < 8; k++) {
    const el = planetElements(k, state.jd);
    renderer.setLines('p' + k, orbitPath(el.a, el.e, el.i, el.om, el.w, 360));
  }
}

// ---------------------------------------------------------------- frame loop
let last = performance.now(), cssW = 0, cssH = 0, dpr = 1;
let captureRequest = null;
const tmp = [0, 0, 0];

function resize() {
  cssW = innerWidth; cssH = innerHeight;
  dpr = Math.min(devicePixelRatio || 1, 2);
  renderer?.resize(cssW, cssH, dpr);
  svg.setAttribute('viewBox', `0 0 ${cssW} ${cssH}`);
  buildTicks();
}

function frame(t) {
  const dt = Math.min(0.1, (t - last) / 1000); last = t;
  if (state.playing && !scrubbing) {
    state.jd += state.speed * dt;
    if (state.jd > JD_MAX) { state.jd = JD_MAX; setPlaying(false); }
  }
  const k = 1 - Math.exp(-dt * 3.2);
  for (let c = 0; c < 10; c++) classAlpha[c] += (classTarget[c] - classAlpha[c]) * k;
  state.scaleMix += (state.scaleTarget - state.scaleMix) * (1 - Math.exp(-dt * 2.6));
  if (state.revealing) {
    state.revealT = Math.min(1, state.revealT + dt / 3.2);
    const u = state.revealT;
    state.reveal = u < 0.85 ? 0.1 + 0.3 * (1 - Math.pow(1 - u / 0.85, 3)) : 0.4 + 0.66 * ((u - 0.85) / 0.15);
    if (u >= 1) { state.revealing = false; state.reveal = 1.1; }
  }
  if (!renderer) return requestAnimationFrame(frame);
  camera.update(dt, cssW / cssH);
  updatePlanetOrbits(false);

  const d = camera.distance;
  const gain = Math.min(7, Math.max(0.85, Math.pow(12 / d, 0.62)));
  const sizeBoost = Math.min(2.0, Math.max(1, Math.pow(8 / d, 0.22)));

  // Sun + planets
  const marks = [{ p: [0, 0, 0], color: [1, 0.93, 0.78, 0.9], size: 11 }];
  const pp = [];
  for (let p = 0; p < 8; p++) {
    const pos = planetPosition(p, state.jd, [0, 0, 0]);
    pp.push(pos);
    marks.push({ p: pos, color: [...hexRgb(PLANET_COLORS[p]), 0.0], size: p >= 4 ? 7 : 5.5 });
  }
  renderer.setMarks(marks);

  const ch = CHAPTERS[state.chapter];
  const lines = [];
  for (let p = 0; p < 8; p++) {
    const emph = ch.earth && p === 2;
    lines.push(['p' + p, emph ? [0.6, 0.77, 1, 0.75] : [0.92, 0.9, 0.86, p === 2 ? 0.26 : 0.16]]);
  }
  for (const [key, color] of chapterOrbits) lines.push([key, [...hexRgb(color), 0.85]]);
  if (state.selected >= 0) lines.push(['sel', [0.93, 0.91, 0.87, 0.85]]);

  const frameState = {
    viewProj: camera.viewProj, days: state.jd - (cat ? cat.refJD : 0),
    classColor, classAlpha, classSize, gain, sizeBoost,
    reveal: state.reveal, scaleMix: state.scaleMix,
    background: BG, exposure: 1.0, lines,
  };
  renderer.render(frameState);
  lastFrameState = frameState;

  if (captureRequest) { const r = captureRequest; captureRequest = null; r(); }

  const W = cssW, H = cssH;
  const sun = camera.project([0, 0, 0], W, H, [0, 0, 0]);
  if (t - lastKeepOut > 400) { measureKeepOut(); lastKeepOut = t; }
  // Planet labels: placed in priority order, each one only if it collides with
  // nothing already placed (other labels, annotation plates, UI chrome).
  // The Sun and Earth are reserved first, so captions move around them.
  const all = [[0, 0, 0], ...pp];
  const noted = new Set(notes.filter((n) => n.spec.planet !== undefined).map((n) => n.spec.planet));
  const boxes = all.map((pos, k) => {
    const sp = camera.project(applyScale(pos, state.scaleMix, tmp), W, H, [0, 0, 0]);
    const el = planetLabels[k];
    if (!el.w) el.w = el.offsetWidth || 50;
    return sp ? { sp, box: [sp[0] + 7, sp[1] - 20, el.w, 17] } : null;
  });
  const fits = (b) => b[0] > 0 && b[0] + b[2] < W && b[1] > 0 && b[1] + b[3] < H && overlap(b[0], b[1], b[2], b[3]) === 0;
  const reserved = [0, 3].filter((k) => boxes[k] && !noted.has(k) && fits(boxes[k].box)).map((k) => boxes[k].box);
  const plates = layoutNotes(W, H, sun, reserved);
  const taken = plates.slice(reserved.length);
  for (const k of LABEL_PRIORITY) {
    const el = planetLabels[k];
    const b = boxes[k];
    const sp = b && b.sp;
    const box = b && b.box;
    let show = !!b && !noted.has(k) && fits(box) &&
      !taken.some((r) => box[0] < r[0] + r[2] && box[0] + box[2] > r[0] && box[1] < r[1] + r[3] && box[1] + box[3] > r[1]);
    if (show) taken.push(box);
    el.style.display = show ? '' : 'none';
    el.classList.toggle('sel', k === 3 && !!ch.earth);
    el.classList.toggle('minor', k !== 0 && k !== 3);
    if (show) el.style.transform = `translate(${box[0].toFixed(1)}px, ${box[1].toFixed(1)}px)`;
    el.dataset.x = sp ? sp[0] : -1; el.dataset.y = sp ? sp[1] : -1; el.dataset.show = show ? 1 : 0;
  }
  if (state.selected >= 0 && cat) {
    const sp = camera.project(applyScale(objPos(state.selected), state.scaleMix, tmp), W, H, [0, 0, 0]);
    const show = !!sp && sp[0] > -20 && sp[0] < W + 20;
    selRing.style.display = selLabel.style.display = show ? '' : 'none';
    if (show) {
      selRing.setAttribute('cx', sp[0]); selRing.setAttribute('cy', sp[1]);
      selLabel.style.transform = `translate(${(sp[0] + 14).toFixed(1)}px, ${(sp[1] - 7).toFixed(1)}px)`;
      selLabel.dataset.x = sp[0]; selLabel.dataset.y = sp[1];
    }
  } else {
    selRing.style.display = selLabel.style.display = 'none';
  }
  updateTimeUI();
  requestAnimationFrame(frame);
}
let lastFrameState = null, lastKeepOut = -1e9;

// ---------------------------------------------------------------- time UI
const dateEl = $('#date'), scrubEl = $('#scrub');
let scrubbing = false, lastDateText = '';
function updateTimeUI() {
  const txt = fmtDate(dateFromJd(state.jd));
  if (txt !== lastDateText) { dateEl.textContent = txt; lastDateText = txt; }
  if (!scrubbing) scrubEl.value = String(Math.round(((state.jd - JD_MIN) / (JD_MAX - JD_MIN)) * 1000));
  scrubEl.setAttribute('aria-valuetext', txt);
}
function buildTicks() {
  const ticks = $('#ticks');
  ticks.innerHTML = '';
  const w = ticks.clientWidth || 600;
  const step = w < 360 ? 50 : 25;
  for (let y = 1950; y <= 2100; y += step) {
    const s = document.createElement('span');
    s.textContent = y;
    s.style.left = `calc(${((y - 1950) / 150) * 100}% + ${(0.5 - (y - 1950) / 150) * 3}px)`;
    ticks.appendChild(s);
  }
}
function setPlaying(on) {
  state.playing = on;
  const b = $('#play');
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', on ? 'Pause time' : 'Play time');
}

// ---------------------------------------------------------------- selection
const card = $('#card');
async function select(idx, { fly = false } = {}) {
  if (idx < 0 || !cat) { deselect(); return; }
  state.selected = idx;
  const el = cat.elements(idx);
  renderer.setLines('sel', orbitPath(el.a, el.e, el.i, el.om, el.w, 512));
  const followBtn = $('#cardFollow');
  followBtn.setAttribute('aria-pressed', 'false');
  card.hidden = false;
  $('#cardTitle').textContent = '…';
  $('#cardSub').textContent = meta.classes[el.cls].label;
  $('#cardFacts').innerHTML = '';
  document.body.classList.add('card-open');
  if (fly) followSelected();
  const d = await details(idx);
  if (state.selected !== idx) return;
  const numbered = /^\d+$/.test(d.pdes);
  const title = d.name ? (numbered ? `${d.name}` : d.name) : (numbered ? `(${d.pdes})` : d.pdes);
  $('#cardTitle').textContent = title;
  const isComet = el.cls === 7;
  const sub = [];
  if (numbered && !isComet) sub.push(`No. ${fmt(+d.pdes)}`);
  else if (d.name) sub.push(d.pdes);
  sub.push(meta.jplClasses[d.jplClass] || meta.classes[el.cls].label);
  $('#cardSub').textContent = sub.join(' · ');
  selLabel.textContent = d.name || d.pdes;
  $('#cardFlag').hidden = !d.pha;
  renderFacts(idx, el, d);
  $('#cardLink').href = `https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${encodeURIComponent(d.pdes)}`;
}
function renderFacts(idx, el, d) {
  const pos = objPos(idx), earth = planetPos(2);
  const rSun = Math.hypot(...pos);
  const rEarth = Math.hypot(pos[0] - earth[0], pos[1] - earth[1], pos[2] - earth[2]);
  let size;
  if (d.diameter) size = d.diameter >= 1 ? `${d.diameter.toLocaleString('en-US', { maximumFractionDigits: 1 })} km` : `${Math.round(d.diameter * 1000)} m`;
  else if (el.H !== null && el.cls !== 7) {
    const [lo, hi] = diameterFromH(el.H);
    const f = (km) => (km >= 1 ? `${km.toFixed(km < 10 ? 1 : 0)} km` : `${Math.round(km * 1000 / 10) * 10} m`);
    size = `${f(lo)}–${f(hi)} <small>est.</small>`;
  } else size = '<small>unknown</small>';
  const q = el.a * (1 - el.e), Q = el.a * (1 + el.e);
  const P = periodYears(el.a);
  const rows = [
    ['Size', size],
    ['From the Sun now', `${rSun.toFixed(2)} AU`],
    ['From Earth now', `${rEarth.toFixed(2)} AU <small>${fmt((rEarth * AU_KM) / 1e6)}M km</small>`],
    ['One orbit takes', P < 1 ? `${Math.round(P * 365.25)} days` : `${P < 100 ? P.toFixed(1) : fmt(P)} years`],
    ['Closest to Sun', `${q.toFixed(2)} AU`],
    ['Farthest from Sun', `${Q < 1000 ? Q.toFixed(2) : fmt(Q)} AU`],
    ['Tilt to Earth’s orbit', `${(el.i / DEG).toFixed(1)}°`],
  ];
  $('#cardFacts').innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
}
function followSelected() {
  if (state.selected < 0) return;
  const idx = state.selected;
  const el = cat.elements(idx);
  const dist = Math.min(90, Math.max(1.2, el.a * 2.4));
  camera.flyTo({ follow: () => scaledObjPos(idx), distance: dist, duration: reduceMotion ? 0.01 : 2.6 });
  camera.autoRotate = 0;
  $('#cardFollow').setAttribute('aria-pressed', 'true');
}
function deselect() {
  state.selected = -1;
  card.hidden = true;
  document.body.classList.remove('card-open');
  if (camera.follow && !CHAPTERS[state.chapter].cam?.follow) camera.follow = null;
  $('#key').classList.toggle('dim', !!CHAPTERS[state.chapter].focus);
}

// ---------------------------------------------------------------- search
const qEl = $('#q'), resultsEl = $('#results');
let results = [], active = -1;
function runSearch() {
  const q = fold(qEl.value.trim());
  if (!q || !searchIndex) { closeResults(); return; }
  const out = [];
  for (const r of searchIndex) {
    const name = fold(r[2]);
    let score = -1;
    if (name && name.startsWith(q)) score = 0;
    else if (r[3].startsWith(q)) score = 1;
    else if (r[3].includes(q)) score = 2;
    if (score >= 0) out.push([score, r[1].length, r]);
    if (out.length > 4000) break;
  }
  out.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  results = out.slice(0, 8).map((x) => x[2]);
  active = results.length ? 0 : -1;
  resultsEl.innerHTML = results.length
    ? results.map((r, k) => `<li role="option" id="opt${k}" aria-selected="${k === active}" data-k="${k}">${esc(r[1])}<span>${meta.classes[cat.cls[r[0]]].label}</span></li>`).join('')
    : `<li class="empty">No named or near-Earth object matches “${esc(qEl.value.trim())}”.</li>`;
  resultsEl.hidden = false;
  qEl.setAttribute('aria-expanded', 'true');
}
const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function closeResults() { resultsEl.hidden = true; qEl.setAttribute('aria-expanded', 'false'); }
function choose(k) {
  const r = results[k];
  if (!r) return;
  closeResults();
  qEl.value = r[1];
  qEl.blur();
  if (state.chapter !== 'explore') setChapter('explore', { fly: false });
  select(r[0], { fly: true });
}

// ---------------------------------------------------------------- share / export
function viewUrl() {
  const p = new URLSearchParams();
  p.set('t', isoDate(dateFromJd(state.jd)));
  if (state.chapter !== 'intro') p.set('c', state.chapter);
  if (state.selected >= 0) p.set('i', state.selected);
  if (state.scaleTarget) p.set('s', '1');
  p.set('v', [camera.yaw, camera.pitch, camera.distance].map((x) => x.toFixed(3)).join(','));
  return `${location.origin}${location.pathname}#${p}`;
}
async function applyHash() {
  if (!location.hash) return;
  const p = new URLSearchParams(location.hash.slice(1));
  const t = p.get('t');
  if (t && !isNaN(Date.parse(t))) state.jd = Math.min(JD_MAX, Math.max(JD_MIN, jdFromDate(new Date(t + 'T12:00:00Z'))));
  if (p.get('s') === '1') { state.scaleTarget = 1; $('#scale').setAttribute('aria-pressed', 'true'); $('#scale').textContent = 'Compressed scale'; }
  const c = p.get('c');
  if (c && CHAPTERS[c]) setChapter(c);
  const i = +p.get('i');
  if (p.has('i') && Number.isInteger(i) && i >= 0 && i < cat.N) await select(i, { fly: true });
  const v = (p.get('v') || '').split(',').map(Number);
  if (v.length === 3 && v.every(Number.isFinite) && state.selected < 0) {
    camera.flyTo({ yaw: v[0], pitch: v[1], distance: v[2], duration: 1.2 });
  }
  state.interacted = true; camera.autoRotate = 0;
}
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2200);
}
function saveImage() {
  captureRequest = () => {
    const src = $('#sky');
    const out = document.createElement('canvas');
    out.width = src.width; out.height = src.height;
    const g = out.getContext('2d');
    g.drawImage(src, 0, 0);
    const s = renderer.dpr;
    g.scale(s, s);
    drawOverlay(g, cssW, cssH);
    out.toBlob((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `ecliptic-${isoDate(dateFromJd(state.jd))}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      toast('Image saved');
    }, 'image/png');
  };
}
function wrap(g, text, maxW) {
  const words = text.split(' '); const lines = []; let line = '';
  for (const w of words) {
    const tryLine = line ? line + ' ' + w : w;
    if (g.measureText(tryLine).width > maxW && line) { lines.push(line); line = w; } else line = tryLine;
  }
  if (line) lines.push(line);
  return lines;
}
function drawOverlay(g, W, H) {
  const pad = Math.max(24, W * 0.025);
  g.textBaseline = 'alphabetic';
  // wordmark
  g.fillStyle = '#ece8df';
  g.font = '600 20px "Source Serif 4"';
  g.fillText('Ecliptic', pad, pad + 16);
  // headline
  const h1 = $('#headline').textContent;
  const size = Math.round(Math.min(48, Math.max(28, W * 0.033)));
  g.font = `400 ${size}px "Source Serif 4"`;
  wrap(g, h1, Math.min(W - pad * 2, size * 13)).forEach((l, k) => g.fillText(l, pad, pad + 30 + size * 1.08 * (k + 1)));
  // notes
  g.lineWidth = 1;
  for (const n of notes) {
    const L = n.layout;
    if (!L || !L.visible) continue;
    g.strokeStyle = 'rgba(236,232,223,0.55)';
    g.fillStyle = '#ece8df';
    for (const p of L.pts) {
      if (!p) continue;
      g.beginPath(); g.moveTo(L.ax, L.ay); g.lineTo(p[0], p[1]); g.stroke();
      g.beginPath(); g.arc(p[0], p[1], 2.6, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = n.spec.kind === 'pha' ? '#ff5a36' : '#ece8df';
    g.font = '600 16.5px "Source Serif 4"';
    g.textAlign = n.side === 'left' ? 'right' : 'left';
    const tx = n.side === 'left' ? L.x + L.w : L.x;
    g.fillText(n.spec.title, tx, L.y + 15);
    g.fillStyle = '#aab0bd';
    g.font = '400 13px "Libre Franklin"';
    wrap(g, n.spec.text, L.w).forEach((l, k) => g.fillText(l, tx, L.y + 34 + k * 18.5));
    g.textAlign = 'left';
  }
  // planet labels
  g.font = '500 11.5px "Libre Franklin"';
  g.fillStyle = '#aab0bd';
  planetLabels.forEach((el) => { if (el.dataset.show === '1') g.fillText(el.textContent, +el.dataset.x + 8, +el.dataset.y - 6); });
  if (state.selected >= 0 && selLabel.style.display !== 'none') {
    g.strokeStyle = '#ece8df'; g.lineWidth = 1.2;
    g.beginPath(); g.arc(+selLabel.dataset.x, +selLabel.dataset.y, 9, 0, Math.PI * 2); g.stroke();
    g.font = '600 13px "Libre Franklin"'; g.fillStyle = '#ece8df';
    g.fillText(selLabel.textContent, +selLabel.dataset.x + 14, +selLabel.dataset.y + 4);
  }
  // credit line
  g.font = '400 12.5px "Libre Franklin"';
  g.fillStyle = '#8a91a0';
  const credit = `${fmtDate(dateFromJd(state.jd))} · ${fmt(meta.drawn)} orbits from the NASA/JPL Small-Body Database · julesaitools.github.io/ecliptic`;
  g.fillText(credit, pad, H - pad * 0.8);
}

// ---------------------------------------------------------------- input
let hoverTip = null, hoverTimer = 0;
function bindUI() {
  const canvas = $('#sky');
  const pointers = new Map();
  let downAt = null, moved = 0, pinch = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    downAt = [e.clientX, e.clientY]; moved = 0;
    if (pointers.size === 2) { const [a, b] = [...pointers.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); }
    canvas.classList.add('dragging');
    noteInteraction();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) { scheduleHover(e.clientX, e.clientY); return; }
    const prev = pointers.get(e.pointerId);
    const dx = e.clientX - prev[0], dy = e.clientY - prev[1];
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    moved += Math.abs(dx) + Math.abs(dy);
    if (pointers.size === 1) camera.rotate(dx, dy);
    else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) camera.zoom(pinch / d);
      pinch = d;
    }
    hideTip();
  });
  const up = (e) => {
    pointers.delete(e.pointerId);
    if (!pointers.size) canvas.classList.remove('dragging');
    if (pointers.size < 2) pinch = 0;
    if (e.type === 'pointerup' && moved < 6 && downAt && cat) {
      const idx = renderer.pick(lastFrameState, e.clientX, e.clientY, e.pointerType === 'touch' ? 16 : 9);
      if (idx >= 0) select(idx); else if (state.selected >= 0) deselect();
    }
    downAt = null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('pointerleave', hideTip);
  canvas.addEventListener('dblclick', (e) => {
    if (!cat) return;
    const idx = renderer.pick(lastFrameState, e.clientX, e.clientY, 9);
    if (idx >= 0) select(idx, { fly: true });
  });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    camera.zoom(Math.exp(dy * 0.0012));
    noteInteraction();
  }, { passive: false });

  document.querySelectorAll('#chapters [data-chapter]').forEach((b) => b.addEventListener('click', () => {
    state.interacted = false;
    setChapter(b.dataset.chapter);
  }));

  $('#play').addEventListener('click', () => setPlaying(!state.playing));
  $('#today').addEventListener('click', () => { state.jd = jdFromDate(new Date()); });
  scrubEl.addEventListener('input', () => {
    scrubbing = true;
    state.jd = JD_MIN + (+scrubEl.value / 1000) * (JD_MAX - JD_MIN);
  });
  scrubEl.addEventListener('change', () => { scrubbing = false; });
  scrubEl.addEventListener('pointerup', () => { scrubbing = false; });
  document.querySelectorAll('#speed [data-speed]').forEach((b) => b.addEventListener('click', () => {
    state.speed = +b.dataset.speed;
    document.querySelectorAll('#speed [data-speed]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    if (!state.playing) setPlaying(true);
  }));
  $('#scale').addEventListener('click', (e) => {
    state.scaleTarget = state.scaleTarget ? 0 : 1;
    e.currentTarget.setAttribute('aria-pressed', String(!!state.scaleTarget));
    e.currentTarget.textContent = state.scaleTarget ? 'Compressed scale' : 'True scale';
    if (state.scaleTarget && camera.distance < 30 && !camera.follow) camera.flyTo({ distance: 34, duration: 2 });
  });

  const shareBtn = $('#shareBtn'), menu = $('#shareMenu');
  const toggleMenu = (open) => { menu.hidden = !open; shareBtn.setAttribute('aria-expanded', String(open)); };
  shareBtn.addEventListener('click', () => toggleMenu(menu.hidden));
  $('#copyLink').addEventListener('click', async () => {
    toggleMenu(false);
    try { await navigator.clipboard.writeText(viewUrl()); toast('Link copied'); }
    catch { prompt('Copy this link', viewUrl()); }
  });
  $('#saveImage').addEventListener('click', () => { toggleMenu(false); saveImage(); });

  const about = $('#about'), aboutBtn = $('#aboutBtn');
  const toggleAbout = (open) => { about.hidden = !open; aboutBtn.setAttribute('aria-expanded', String(open)); };
  aboutBtn.addEventListener('click', () => toggleAbout(about.hidden));
  $('#aboutClose').addEventListener('click', () => toggleAbout(false));

  $('#keyToggle').addEventListener('click', (e) => {
    const open = !$('#key').classList.contains('open');
    $('#key').classList.toggle('open', open);
    document.body.classList.toggle('key-open', open);
    e.currentTarget.setAttribute('aria-expanded', String(open));
  });

  $('#cardClose').addEventListener('click', deselect);
  $('#cardFollow').addEventListener('click', (e) => {
    if (e.currentTarget.getAttribute('aria-pressed') === 'true') { camera.follow = null; e.currentTarget.setAttribute('aria-pressed', 'false'); }
    else followSelected();
  });

  qEl.addEventListener('focus', () => { loadSearch(); if (qEl.value) runSearch(); });
  qEl.addEventListener('input', async () => { await loadSearch(); if (cat) runSearch(); });
  qEl.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!results.length) return;
      active = (active + (e.key === 'ArrowDown' ? 1 : results.length - 1)) % results.length;
      resultsEl.querySelectorAll('li').forEach((li, k) => li.setAttribute('aria-selected', String(k === active)));
      qEl.setAttribute('aria-activedescendant', 'opt' + active);
    } else if (e.key === 'Enter') { e.preventDefault(); choose(Math.max(0, active)); }
    else if (e.key === 'Escape') { closeResults(); qEl.blur(); }
  });
  qEl.addEventListener('blur', () => setTimeout(closeResults, 150));
  resultsEl.addEventListener('mousedown', (e) => { const li = e.target.closest('li[data-k]'); if (li) { e.preventDefault(); choose(+li.dataset.k); } });

  addEventListener('keydown', (e) => {
    if (e.target.matches('input')) return;
    if (e.key === '/') { e.preventDefault(); qEl.focus(); }
    else if (e.key === ' ' && !e.target.matches('button')) { e.preventDefault(); setPlaying(!state.playing); }
    else if (e.key === 'Escape') { deselect(); toggleMenu(false); toggleAbout(false); }
    else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && state.storyStarted && !e.target.matches('input[type=range]')) {
      const k = STORY.indexOf(state.chapter) + (e.key === 'ArrowRight' ? 1 : -1);
      if (STORY[k]) setChapter(STORY[k]);
    }
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.share')) toggleMenu(false);
  });
}
function noteInteraction() {
  state.interacted = true;
  camera.autoRotate = 0;
  if (camera.flight && !camera.flight.follow) camera.flight = null;
}
function scheduleHover(x, y) {
  clearTimeout(hoverTimer);
  hoverTimer = setTimeout(async () => {
    if (!cat || camera.flying) return;
    const idx = renderer.pick(lastFrameState, x, y, 7);
    $('#sky').classList.toggle('hovering', idx >= 0);
    if (idx < 0) { hideTip(); return; }
    state.hover = idx;
    const d = await details(idx);
    if (state.hover !== idx) return;
    if (!hoverTip) { hoverTip = document.createElement('div'); hoverTip.className = 'hover-tip'; document.body.appendChild(hoverTip); }
    hoverTip.innerHTML = `${esc(d.name || d.pdes)}<span>${meta.classes[cat.cls[idx]].label}</span>`;
    hoverTip.style.left = `${Math.min(x + 14, innerWidth - 220)}px`;
    hoverTip.style.top = `${y + 14}px`;
    hoverTip.hidden = false;
  }, 110);
}
function hideTip() { state.hover = -1; if (hoverTip) hoverTip.hidden = true; }

boot();
