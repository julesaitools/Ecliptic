---
name: Ecliptic
description: Every catalogued asteroid and comet on one live map, annotated like a newspaper graphic.
colors:
  ink: "#0b0e15"
  ink-2: "#111622"
  ink-veil: "rgb(11 14 21 / 0.84)"
  paper: "#ece8df"
  paper-2: "#aab0bd"
  paper-3: "#8a91a0"
  rule: "rgb(236 232 223 / 0.16)"
  rule-strong: "rgb(236 232 223 / 0.34)"
  neo: "#f2a93b"
  pha: "#ff5a36"
  data-main-belt: "#e9e3d5"
  data-mars-crosser: "#d9c6a6"
  data-hilda: "#97bede"
  data-trojan: "#86c2b4"
  data-centaur: "#b9a9e6"
  data-tno: "#8d9fe0"
  data-comet: "#bfe9f5"
  data-other: "#a6a6a6"
  data-earth-orbit: "#99c4ff"
typography:
  display:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "clamp(30px, 3.3vw, 48px)"
    fontWeight: 400
    lineHeight: 1.06
    letterSpacing: "-0.018em"
  headline:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "22px"
    fontWeight: 600
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "16.5px"
    fontWeight: 600
    lineHeight: 1.2
    letterSpacing: "-0.005em"
  wordmark:
    fontFamily: "Source Serif 4, Georgia, serif"
    fontSize: "19px"
    fontWeight: 600
    lineHeight: 1
    letterSpacing: "-0.005em"
  deck:
    fontFamily: "Libre Franklin, Helvetica Neue, Arial, sans-serif"
    fontSize: "15.5px"
    fontWeight: 400
    lineHeight: 1.5
  body:
    fontFamily: "Libre Franklin, Helvetica Neue, Arial, sans-serif"
    fontSize: "13.5px"
    fontWeight: 400
    lineHeight: 1.45
    fontFeature: "\"tnum\", \"lnum\""
  label:
    fontFamily: "Libre Franklin, Helvetica Neue, Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: 1
    fontFeature: "\"tnum\", \"lnum\""
  caption:
    fontFamily: "Libre Franklin, Helvetica Neue, Arial, sans-serif"
    fontSize: "12.5px"
    fontWeight: 400
    lineHeight: 1.45
  map-label:
    fontFamily: "Libre Franklin, Helvetica Neue, Arial, sans-serif"
    fontSize: "11.5px"
    fontWeight: 500
    lineHeight: 1
    letterSpacing: "0.02em"
rounded:
  hair: "1px"
  sm: "2px"
  dot: "50%"
spacing:
  edge: "clamp(16px, 2.2vw, 32px)"
  bar: "58px"
  bar-compact: "96px"
  float-gap: "20px"
  row: "6px"
  inline: "10px"
components:
  button-primary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "12px 18px 12px 20px"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    rounded: "{rounded.sm}"
    padding: "7px 12px"
  button-outline-pressed:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
  button-icon:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    rounded: "{rounded.sm}"
    size: "34px"
  button-text:
    backgroundColor: "transparent"
    textColor: "{colors.paper-2}"
    typography: "{typography.body}"
    padding: "8px 2px"
  button-text-active:
    textColor: "{colors.paper}"
  segmented-option:
    backgroundColor: "transparent"
    textColor: "{colors.paper-2}"
    padding: "7px 10px"
  segmented-option-checked:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
  chapter-tab:
    backgroundColor: "transparent"
    textColor: "{colors.paper-2}"
    padding: "9px 14px 11px"
  chapter-tab-current:
    textColor: "{colors.paper}"
  search-field:
    backgroundColor: "transparent"
    textColor: "{colors.paper}"
    height: "40px"
    width: "280px"
  object-card:
    backgroundColor: "{colors.ink-veil}"
    textColor: "{colors.paper}"
    padding: "16px 18px 14px"
    width: "300px"
  annotation-plate:
    backgroundColor: "rgb(11 14 21 / 0.9)"
    textColor: "{colors.paper-2}"
    padding: "7px 10px 8px"
    width: "236px"
  hazard-flag:
    backgroundColor: "transparent"
    textColor: "{colors.pha}"
    rounded: "{rounded.sm}"
    padding: "5px 7px"
  map-label-tag:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.map-label}"
    rounded: "{rounded.hair}"
    padding: "2px 4px 3px"
  timebar:
    backgroundColor: "{colors.ink-veil}"
    textColor: "{colors.paper}"
    height: "{spacing.bar}"
---

# Design System: Ecliptic

## Overview

**Creative North Star: "The Graphics Desk at Night"**

Ecliptic is a single full-bleed chart. The live field of 1.6 million points is the page; everything else is furniture a newspaper graphics desk would put on top of a chart: a serif headline with a live number in it, hairline leader lines that end in small dots, short captions on dark plates, a key with exact counts, and a time axis along the bottom. The interface never competes with the data. It is printed in one light ink (warm paper) on one dark ground (blue-cast ink), with hierarchy carried by three steps of text tone rather than by size or colour.

The field itself reads as tone, not colour. The main belt is drawn in pale newsprint white at very low alpha and accumulated additively, so where objects crowd the map gets lighter, the way ink density reads on newsprint. Colour is spent on meaning: amber and vermilion mark the near-Earth and hazardous populations, and the outer populations sit in cool, muted inks. Depth comes from translucent ink plates and one soft drop shadow on floating panels; there is no glass, blur or glow on the UI.

The system rejects the sci-fi HUD and mission-control costume: no neon, no glowing chrome, no monospace telemetry, no corner brackets.

**Key Characteristics:**
- One dark ground (#0b0e15 ink, blue-cast, never pure black) and one light ink (#ece8df paper) for all chrome.
- Source Serif 4 speaks (headline, object names, annotation leads); Libre Franklin labels and counts, with tabular lining figures everywhere.
- 1px hairlines at two strengths are the only structural lines.
- Square furniture: 2px corners on controls, none on panels.
- Warm colour means hazard.
- The active, pressed or checked state is a solid paper fill with ink text.

## Colors

A two-ink newsprint palette for the chrome, plus a set of data inks whose only job is to tell populations apart.

### Primary
- **Newsprint Paper** (paper): All primary text, headline, active states, the primary button fill, leader lines, slider thumb and focus outline. It is the single ink of the interface.

### Secondary
- **Hazard Vermilion** (pha): Potentially hazardous asteroids, wherever they appear: their points, the key swatch, the hazard flag on the object card, the annotation lead for hazard notes, the hazard highlight in the headline and deck. It also dots the wordmark's orbit and colours the search caret, the two places the mark borrows it.
- **Near-Earth Amber** (neo): Near-Earth asteroids that are not flagged hazardous: their points, key swatch, annotation leads and deck highlight.

### Tertiary (data inks)
- **Belt Newsprint** (data-main-belt): The main belt, drawn at alpha 0.105 so density becomes value.
- **Mars Sand** (data-mars-crosser): Mars-crossers, alpha 0.22; a desaturated warm grey, not a hazard hue.
- **Hilda Slate Blue** (data-hilda) and **Trojan Sea Green** (data-trojan): the two resonant swarms at alpha 0.55.
- **Centaur Lilac** (data-centaur), **Kuiper Periwinkle** (data-tno), **Comet Ice** (data-comet), **Unclassed Grey** (data-other): sparse outer populations drawn larger and near full alpha so they stay findable.
- **Earth Orbit Blue** (data-earth-orbit): Earth's orbit line when a chapter puts Earth in focus; otherwise planet orbits are paper at 16% (Earth 26%).

Planet marks carry their own small reference inks (Mercury #c9c2b4, Venus #e8d9b0, Earth #9cc4ff, Mars #e07a54, Jupiter #e2c79c, Saturn #e6d3a1, Uranus #a9dbe3, Neptune #7f9ff0); the Sun is a warm white core with a soft halo. These are canvas-only and never used in chrome.

### Neutral
- **Night Ink** (ink): The ground of the canvas and the page, text on paper fills, the backing of map labels, and the halo stroke behind leader lines.
- **Raised Ink** (ink-2): Opaque floating panels: search results, share menu, About panel, hover tip, mobile key.
- **Ink Veil** (ink-veil): Translucent panels that sit over the live field: the object card, the time bar, mobile search and key toggle. Annotation plates use the same ink at 0.9, the desktop key at 0.93.
- **Second Ink** (paper-2): Secondary text: deck, datelines, dt labels, inactive controls, unselected chapters.
- **Third Ink** (paper-3): Tertiary text: placeholders, counts in result rows, key notes, axis tick labels, toggled-off populations.
- **Hairline** (rule) and **Strong Hairline** (rule-strong): Dividers, panel borders, tick marks, struck-through text decoration, scrollbars.

### Named Rules
**The Warm Means Hazard Rule.** Amber and vermilion are the only saturated warm colours in the chrome and the asteroid field, and they mean near-Earth and hazardous. Never use them for emphasis, links, buttons or decoration.

**The One Ink Rule.** All chrome is paper on ink. Hierarchy comes from paper, paper-2 and paper-3, not from new hues.

**The Density Is Value Rule.** The field is accumulated additively into a float buffer, tone-mapped with a soft shoulder (1 - e^-x) and screened over the ink ground with a faint corner falloff. Crowding reads as lightness and never clips to white. Common populations get low alpha; rare ones get size and full alpha.

## Typography

**Display Font:** Source Serif 4 (with Georgia, serif), variable 300–700, roman and italic
**Body Font:** Libre Franklin (with Helvetica Neue, Arial, sans-serif), variable 300–700

**Character:** A newspaper pairing. The serif carries the editorial voice and the names of things; the grotesque carries every number, label and control. Figures are tabular lining throughout (`font-variant-numeric: tabular-nums lining-nums` on body) so counts align in the key and the card.

### Hierarchy
- **Display** (400, clamp(30px, 3.3vw, 48px), 1.06, -0.018em): The masthead headline only, balanced, max 15em. The second sentence turns italic. On compact screens it drops to clamp(24px, 6.4vw, 32px).
- **Headline** (600, 22px, 1.15): Object names on the card. The About title uses the same voice at 20px.
- **Title** (600, 16.5px, 1.2): Annotation leads on the map; 14.5px for minor notes. Inline numbers in a lead switch to Libre Franklin 600 14px.
- **Wordmark** (600, 19px, 1): "Ecliptic" beside the orbit mark.
- **Deck** (400, 15.5px, 1.5): The masthead standfirst, max 31rem, in paper-2 with paper or hazard-coloured strong words.
- **Body** (400, 13.5–14px, 1.45): Key rows, About text (1.55), menus, text buttons.
- **Label** (600, 13–15px, 1): Buttons, the date readout (15px), key heading, card actions.
- **Caption** (400, 12–12.5px): Datelines, status, key notes, result counts.
- **Map label** (500, 11.5px, 0.02em): Planet and object tags on the canvas; 13px 600 when selected.

### Named Rules
**The Serif Names, Sans Counts Rule.** Serif is for headlines, names and annotation leads. Every number, unit, label and control is Libre Franklin with tabular figures.

**The Sentence Case Rule.** All type is sentence case. No uppercase labels, no letter-spaced small caps, no text above headings.

## Layout

The canvas is fixed and fills the viewport; the document never scrolls. Chrome floats over the field at fixed positions, inset by the edge margin (clamp(16px, 2.2vw, 32px)):

- **Top left:** the masthead (wordmark, headline, dateline, deck, load progress), up to 40rem wide, on a radial ink scrim so it stays legible over any part of the field.
- **Top right:** the search field (280px), with the population key (304px) below it.
- **Bottom left:** the chapter rail, sitting 20px above the time bar.
- **Bottom right:** the object card (300px) or About panel, also 20px above the bar. On desktop the key hides while the card is open.
- **Bottom edge:** the time bar (58px): play, date, scrubber with year ticks, speed segmented control, then text buttons separated by a hairline.

Spacing is tight and irregular in the way a print graphic is: small internal gaps (6–10px) inside panels, rows separated by hairlines rather than by space.

Below 1100px the speed unit hides. At 860px wide or 620px tall the system goes compact: the bar grows to 96px and wraps with the scrubber on its own full-width row; the key collapses to a "Key" toggle that opens a dropdown panel; search moves to sit above the bar on an ink-veil backing; the card spans the width between the edges (max 60vh, scrolls); the deck and dateline hide in compact masthead state; annotation plates narrow to 180px. While a story chapter runs on narrow screens, search hides.

## Elevation & Depth

Flat, layered with ink. Depth is tonal: an opaque raised ink (ink-2) for menus and dialogs, a translucent veil (0.84–0.93) for panels that must let the field show through, and a radial scrim behind the masthead. Floating panels that detach from an edge carry one soft, low drop shadow; nothing else has a shadow. Glow exists only in the data (the Sun and planet halos, the hazard points); it never appears on UI.

### Shadow Vocabulary
- **Panel drop** (`box-shadow: 0 18px 40px -12px rgb(0 0 0 / 0.6)`): The object card. Menus and the About panel use the same shape at 0.7.
- **Thumb focus ring** (`box-shadow: 0 0 0 3px var(--ink), 0 0 0 5px var(--paper)`): Keyboard focus on the scrubber thumb.
- **Leader halo** (SVG stroke, ink at 0.85, 4px, round caps): Under every 1.2px leader line so it reads over dense field.

### Named Rules
**The No Glass Rule.** Panels are tinted ink, never blurred. No backdrop-filter, no glow, no gradient borders.

**The Step Back By Tone Rule.** When chrome must recede (the key during story chapters), it dims its text to paper-2 and paper-3. Never lower panel opacity.

## Shapes

Square and ruled. Controls take a 2px corner (buttons, segmented control, flag, toggle, kbd, toast); map label tags and the focus outline take 1px; panels, menus, the time bar and annotation plates are square. The only round forms are data: key swatches (9px circles, hollow when a population is hidden), leader-line end dots, and the selection ring around a chosen object. Lines are 1px hairlines; the one heavier line is the 2px paper bar on the current chapter tab. Icons are drawn as thin-stroke inline SVG (1.2–1.8px strokes) in currentColor.

## Components

### Buttons
Quiet and printed: outlines and text, with a single solid paper fill reserved for the one primary action and for selected states.
- **Shape:** Slightly squared corners (2px).
- **Primary:** "Begin the story": paper fill, ink text, Libre Franklin 600 15px, padding 12px 18px 12px 20px, with a thin arrow that nudges 3px right on hover and a 1px press on active.
- **Outline:** Transparent with a strong hairline border (rule-strong), 600 13px, padding 7px 12px; the border turns paper on hover. Pressed (Follow) inverts to paper fill with ink text.
- **Icon:** 34px square, strong hairline border, 14px stroke icon; play/pause and the card close.
- **Text:** paper-2 13.5px with no box; paper on hover, when expanded, or when pressed.
- **Focus:** 2px paper outline, 3px offset, everywhere.

### Segmented control
- **Style:** A hairline box divided by hairlines; options paper-2 13px, padding 7px 10px.
- **State:** The checked option is a paper fill with ink 600 text. A trailing "per second" unit sits in paper-3.

### Chapter rail
- **Style:** Named tabs (The crowd, The neighbours, The one test, Explore) in Libre Franklin 500 14px paper-2, each with a hairline on top.
- **State:** The current tab turns paper and a 2px paper bar wipes across its top edge (0.6s, ease-out); completed chapters keep the bar in rule-strong, so the rail doubles as progress. Before the story starts only the primary button shows on compact screens.

### Search
- **Style:** No box: a 16px magnifier, a 15px input on a strong hairline underline, and a `/` key hint in a 2px hairline box. The underline turns paper on focus and the hint disappears. The caret is vermilion.
- **Results:** An opaque ink-2 dropdown with a hairline border; rows 8px 12px with the match in paper 600 and a paper-3 descriptor on the right; the active row gets a 7% paper wash.

### Population key
- **Style:** Ink panel at 0.93, heading in 600 13px with a paper-3 hint. Rows are full-width buttons on hairline dividers: swatch, label, right-aligned tabular count.
- **State:** Toggled off, the swatch goes hollow and the label and count turn paper-3 with a strike-through in rule-strong.

### Object card
- **Corner Style:** Square.
- **Background:** Ink veil with a hairline border and the panel drop shadow; enters with an 8px rise and fade (0.45s).
- **Content:** Serif headline name, paper-2 subline, optional hazard flag, a two-column fact table (paper-2 terms, right-aligned paper values, paper-3 secondary units) ruled with hairlines, then Follow and an external "JPL record" link.
- **Internal Padding:** 16px 18px 14px.

### Hazard flag
A small outlined label in vermilion: 1px vermilion border, vermilion 600 12px text, 2px corners. Used only for "Potentially hazardous asteroid".

### Annotation (signature component)
The graphics-desk caption. A 236px ink plate at 0.9 with a serif lead (paper, or amber/vermilion for near-Earth and hazard notes) and a 13px paper-2 sentence. It is tied to its anchor by a 1.2px paper leader line over an ink halo, ending in a small paper dot with an ink stroke (or a ring for a selected object). Text aligns toward the line: left-hand plates are right-aligned. Plates fade over 0.6s as chapters change.

### Time bar
- **Style:** Full-width ink veil with a top hairline. The scrubber is a 1px strong hairline track with a 3px by 18px paper thumb; year ticks are 5px hairlines with paper-3 labels, today's tick taller in paper-2.

### Map labels
Planet and object names on the canvas: Libre Franklin 500 11.5px paper on a tight solid ink tag (1px corner), paper-2 for minor bodies, 600 13px when selected.

## Do's and Don'ts

### Do:
- **Do** keep every chrome element in paper on ink, and express hierarchy with paper, paper-2 and paper-3.
- **Do** reserve amber (#f2a93b) and vermilion (#ff5a36) for near-Earth and hazardous objects.
- **Do** draw structure with 1px hairlines at 16% or 34% paper, and separate rows with rules rather than space.
- **Do** set names and headlines in Source Serif 4 and every number in Libre Franklin with tabular lining figures.
- **Do** annotate the field with plates and leader lines (1.2px paper over a 4px ink halo, dot at the end).
- **Do** show selected, pressed and checked states as a paper fill with ink text.
- **Do** let common populations fade to low alpha so the field reads as density; give rare populations size instead.
- **Do** use cubic-bezier(0.16, 1, 0.3, 1) for interface motion and honour reduced motion.

### Don't:
- **Don't** use pure black; the ground is blue-cast ink (#0b0e15).
- **Don't** add glow, neon, blur, glass or gradient borders to any UI element.
- **Don't** use rounded cards or pill buttons; corners stop at 2px.
- **Don't** add uppercase labels, letter-spaced eyebrows or text above headings.
- **Don't** dim chrome by lowering panel opacity; dim its text.
- **Don't** introduce a new hue for chrome emphasis, links or buttons.
- **Don't** dress the interface as a HUD or mission-control console (monospace telemetry, corner brackets, scanlines).
