# Ecliptic

**Every known asteroid and comet in the Solar System, moving live in your browser.**

![Ecliptic: 1,602,345 asteroids and comets. One test so far.](site/og.png)

**→ [julesaitools.github.io/ecliptic](https://julesaitools.github.io/ecliptic/)**

Ecliptic puts the complete NASA/JPL catalogue of small bodies (1.6 million objects) on one live map. Every point is a real asteroid or comet, travelling along its own orbit, recomputed on your graphics card every frame.

A short story takes you from the crowd to the hazard and on to the one time we've pushed back:

1. **The crowd.** 1.49 million main-belt asteroids, the Jupiter Trojans and the Hilda triangle.
2. **The neighbours.** 43,000 near-Earth asteroids, including the 2,558 classed as potentially hazardous.
3. **The one test.** Didymos, whose moon NASA's DART spacecraft struck in 2022. ESA's Hera arrived in late 2026 to measure the result.

Then explore on your own:

- **Find any of 71,000 named and near-Earth objects**, such as Apophis, Bennu or Halley.
- **Click any of the 1.6 million points** to identify it.
- **Scrub time** from 1950 to 2100.
- **Switch to compressed scale** to see the Kuiper belt.
- **Share** a link to the exact view, or download it as an image.

## Data

| | |
|---|---|
| Source | [NASA/JPL Small-Body Database Query API](https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html) |
| Coverage | every asteroid and comet in SBDB (1,602,345 on 8 Dec 2026) |
| Drawn | 1,600,028 objects with closed orbits; comets on open, one-time paths are counted but not drawn |
| Refresh | weekly, automatically (GitHub Actions, Mondays 04:17 UTC) |
| Model | two-body Kepler orbits from JPL osculating elements |

Population groups follow JPL's orbit classes and the near-Earth (NEO) and potentially hazardous (PHA) flags. Hildas are derived by orbit (a 3.7–4.2 AU, e < 0.3, i < 20°).

Ecliptic is a visualisation, **not an impact-prediction tool**. Positions are accurate enough to look right, but they are not JPL ephemerides. For hazard assessments see [CNEOS Sentry](https://cneos.jpl.nasa.gov/sentry/) and [ESA's NEO Coordination Centre](https://neo.ssa.esa.int/).

## How it works

```
scripts/build_data.py    download SBDB (≈200 MB JSON) → 16.5 MB binary
site/js/renderer.js      WebGL2: Kepler's equation solved per object in the vertex shader,
                         additive HDR accumulation, tone-mapped so density reads as tone
site/js/astro.js         same orbital maths on the CPU, for planets, labels and selection
site/js/camera.js        orbit camera with eased flights
site/js/main.js          story, annotations, search, time, sharing
```

The orbital elements are quantised to 14 bytes per object and stored one field per plane, so the browser uploads the file to the GPU without unpacking it. Picking renders object IDs into a small off-screen region around the cursor.

## Run locally

```bash
python3 scripts/build_data.py          # needs numpy; downloads ~200 MB from JPL
cd site && python3 -m http.server 8787 # open http://localhost:8787
```

## Credits

Orbital data: NASA/JPL Solar System Dynamics, Small-Body Database. Planet positions: JPL approximate Keplerian elements (Standish). Type: Source Serif 4 and Libre Franklin (SIL Open Font License).
