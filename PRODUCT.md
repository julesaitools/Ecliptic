# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Static HTML/CSS/JS with raw WebGL2, no build step. Hosted on GitHub Pages
(`julesaitools.github.io/ecliptic`). A GitHub Actions workflow downloads the
catalogue from NASA/JPL, encodes it, and deploys it on a weekly schedule.

## Users

Primary: professionals on LinkedIn who see a shared link or screen recording,
click through out of curiosity and spend one to three minutes in it.
They are not astronomers, so the map has to be clear without any prior
knowledge. Secondary: the owner, who shares it as a showcase product and
records video/screenshots from it.

## Product Purpose

Ecliptic shows every known asteroid and comet in the Solar System (1.6M objects
in the NASA/JPL Small-Body Database) on one live, explorable map that moves
in real time along each object's orbit. Success means a visitor understands
in seconds how crowded our neighbourhood is, finds the near-Earth and
potentially hazardous population, and understands that humanity has tested
deflection exactly once (DART at Didymos, 2022; ESA's Hera is now there).

## Positioning

The complete catalogue, not a sample: every catalogued object, propagated
on the GPU along its own Keplerian orbit, in a browser, with data refreshed
weekly from the authoritative source. The planetary-defence framing
(population → hazard → the one test) is the story.

## Capabilities and Constraints

- Data: NASA/JPL SBDB Query API (`ssd-api.jpl.nasa.gov/sbdb_query.api`), fields
  a, e, i, Ω, ω, M, epoch, JPL orbit class, NEO/PHA flags, H, diameter.
- Objects without a closed orbit (parabolic/hyperbolic comets, ~2.3k) cannot
  be drawn on an ellipse; this is stated, not hidden.
- Orbits are two-body Keplerian; no perturbations. Good for visualisation,
  not for impact prediction. Ecliptic must never present itself as a
  hazard-assessment tool.
- Interface language: English.

## Brand Commitments

- Name: **Ecliptic**.
- Narrative: planetary defence (confirmed by owner).

## Evidence on Hand

- Real catalogue counts at build time come from the data (e.g. 1,602,345
  objects, 43,527 NEOs, 2,558 PHAs on 2026-12-08). All figures in the UI are
  computed from the shipped data, never typed in.
- DART impact on Dimorphos (moon of 65803 Didymos), 26 Sept 2022; ESA Hera
  arrival at Didymos, late 2026.
- No testimonials, users, press or partnerships exist; none may be invented.

## Product Principles

1. Every point is real: nothing is decorative or simulated.
2. Clear in five seconds, rewarding over five minutes.
3. Calm authority: precise numbers, sourced, without fear-mongering.
4. Shareable by default: every view has a link and an exportable image.
