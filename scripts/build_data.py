#!/usr/bin/env python3
"""
Ecliptic data build.

Downloads every asteroid and comet in the NASA/JPL Small-Body Database (SBDB)
and encodes their orbits into compact binary files the browser can draw on the
GPU.

    python3 scripts/build_data.py                 # download + build into site/data
    python3 scripts/build_data.py --raw-dir DIR   # reuse/keep the raw JSON chunks in DIR

Output (site/data/):
    objects.bin.gz   orbital elements, one plane per field (see FORMAT below)
    meta.json        counts, epoch, source, build time, class table
    search.json      named objects, near-Earth objects and comets, for search
    details/NN.json  designation, name, JPL class and diameter, sharded by index

FORMAT of objects.bin (little endian, N objects, planes back to back):
    uint16 a   log-scaled semi-major axis   a = exp(ln(A_MIN) + q*(ln(A_MAX)-ln(A_MIN)))
    uint16 e   eccentricity                 e = q
    uint16 i   inclination                  i = q * 180 deg
    uint16 om  longitude of ascending node  om = q * 360 deg
    uint16 w   argument of perihelion       w = q * 360 deg
    uint16 M   mean anomaly at REF_JD       M = q * 360 deg
    uint8  cls Ecliptic population (see CLASSES)
    uint8  H   absolute magnitude           H = q/8 - 1, 255 = unknown
(q is the stored integer divided by 65535, or 255 for uint8 fields.)
Objects are sorted by population and then by a, so each population is one
contiguous range.
"""
import argparse
import datetime as dt
import gzip
import json
import math
import os
import sys
import time
import urllib.request

import numpy as np

API = "https://ssd-api.jpl.nasa.gov/sbdb_query.api"
FIELDS = "pdes,name,prefix,kind,a,e,i,om,w,ma,tp,q,epoch,class,neo,pha,H,diameter"
PAGE = 200_000
A_MIN, A_MAX = 0.1, 2.0e6
GAUSS_K_DEG = 0.9856076686  # deg/day, mean motion at 1 AU
DETAIL_SHARD = 50_000

# Draw order matters for picking: later populations are drawn on top.
CLASSES = [
    # id, key, label, short description
    (0, "main", "Main belt", "Between Mars and Jupiter"),
    (1, "mars", "Mars-crossers", "Orbits that cross Mars's path"),
    (2, "hilda", "Hildas", "Locked in a 3:2 dance with Jupiter"),
    (3, "trojan", "Jupiter Trojans", "Sharing Jupiter's orbit, 60° ahead and behind"),
    (4, "centaur", "Centaurs", "Between Jupiter and Neptune"),
    (5, "tno", "Trans-Neptunian", "Beyond Neptune, including Pluto"),
    (6, "other", "Other asteroids", "Unusual orbits outside the main groups"),
    (7, "comet", "Comets", "Periodic and long-period comets"),
    (8, "neo", "Other near-Earth asteroids", "Near-Earth asteroids not classed as hazardous"),
    (9, "pha", "Potentially hazardous", "Near-Earth asteroids large and close enough to matter"),
]

JPL_CLASS_NAMES = {
    "MBA": "Main-belt asteroid", "IMB": "Inner main-belt asteroid", "OMB": "Outer main-belt asteroid",
    "MCA": "Mars-crossing asteroid", "APO": "Apollo (Earth-crossing)", "ATE": "Aten (Earth-crossing)",
    "AMO": "Amor (Earth-approaching)", "IEO": "Atira (inside Earth's orbit)", "TJN": "Jupiter Trojan",
    "CEN": "Centaur", "TNO": "Trans-Neptunian object", "AST": "Asteroid (other)", "HYA": "Hyperbolic asteroid",
    "PAA": "Parabolic asteroid", "JFc": "Jupiter-family comet", "JFC": "Jupiter-family comet",
    "HTC": "Halley-type comet", "ETc": "Encke-type comet", "CTc": "Chiron-type comet",
    "COM": "Comet", "PAR": "Parabolic comet", "HYP": "Hyperbolic comet",
}


def fetch_chunks(raw_dir):
    os.makedirs(raw_dir, exist_ok=True)
    chunks, offset, total = [], 0, None
    while total is None or offset < total:
        path = os.path.join(raw_dir, f"chunk_{offset // PAGE:02d}.json")
        if not os.path.exists(path):
            url = f"{API}?fields={FIELDS}&limit={PAGE}&limit-from={offset}"
            for attempt in range(5):
                try:
                    print(f"  fetching rows {offset:,}…", file=sys.stderr)
                    with urllib.request.urlopen(url, timeout=300) as r:
                        body = r.read()
                    json.loads(body)  # validate before keeping
                    with open(path, "wb") as f:
                        f.write(body)
                    break
                except Exception as exc:  # network hiccup: back off and retry
                    if attempt == 4:
                        raise
                    wait = 2 ** (attempt + 1)
                    print(f"  retry in {wait}s ({exc})", file=sys.stderr)
                    time.sleep(wait)
        d = json.load(open(path))
        if d["fields"] != FIELDS.split(","):
            raise SystemExit(f"{path}: unexpected fields {d['fields']}")
        total = int(d["count"])
        chunks.append(d["data"])
        offset += PAGE
    rows = [r for c in chunks for r in c]
    if len(rows) != total:
        raise SystemExit(f"expected {total} rows, got {len(rows)}; delete {raw_dir} and retry")
    return rows, total


def f(x):
    return float(x) if x not in (None, "") else math.nan


def population(r, a, e, inc):
    kind, cls, neo, pha = r[3], r[13], r[14], r[15]
    if kind.startswith("c"):
        return 7
    if pha == "Y":
        return 9
    if neo == "Y":
        return 8
    if cls == "TJN":
        return 3
    if cls == "CEN":
        return 4
    if cls == "TNO":
        return 5
    if cls == "MCA":
        return 1
    if cls in ("MBA", "IMB", "OMB"):
        # Hildas: 3:2 mean-motion resonance with Jupiter
        if 3.7 <= a <= 4.2 and e <= 0.3 and inc <= 20:
            return 2
        return 0
    return 6


def fetch_previous(site):
    """The meta.json currently live, so each weekly build can report what changed."""
    if not site:
        return None
    try:
        with urllib.request.urlopen(site.rstrip("/") + "/data/meta.json", timeout=60) as r:
            return json.loads(r.read())
    except Exception as exc:
        print(f"  no previous build to compare with ({exc})", file=sys.stderr)
        return None


def write_feed(out, site, meta, previous):
    """Atom feed with one entry per catalogue update (keeps the last 26)."""
    from xml.sax.saxutils import escape
    site = (site or "https://julesaitools.github.io/ecliptic/").rstrip("/") + "/"
    entries = []
    if previous is not None:
        try:
            with urllib.request.urlopen(site + "feed.json", timeout=60) as r:
                entries = json.loads(r.read())
        except Exception:
            entries = []
    total, nea, pha = meta["catalogueTotal"], meta["neaTotal"], meta["phaTotal"]
    if previous and previous.get("catalogueTotal"):
        d_total = total - previous["catalogueTotal"]
        d_nea = nea - (previous.get("neaTotal") or nea)
        d_pha = pha - (previous.get("phaTotal") or pha)
        summary = (f"{total:,} asteroids and comets catalogued ({d_total:+,} since the last update). "
                   f"{nea:,} near-Earth asteroids ({d_nea:+,}), {pha:,} potentially hazardous ({d_pha:+,}).")
    else:
        summary = (f"{total:,} asteroids and comets catalogued. "
                   f"{nea:,} near-Earth asteroids, {pha:,} potentially hazardous.")
    day = meta["builtAt"][:10]
    entries = [e for e in entries if e.get("date") != day]
    entries.insert(0, {"date": day, "updated": meta["builtAt"], "summary": summary})
    entries = entries[:26]
    with open(os.path.join(out, "..", "feed.json"), "w") as fh:
        json.dump(entries, fh, indent=1)
    items = "".join(
        f"""  <entry>
    <title>Catalogue update, {e['date']}</title>
    <id>{site}#update-{e['date']}</id>
    <link href="{site}"/>
    <updated>{e['updated'].replace('Z', ':00Z')}</updated>
    <summary>{escape(e['summary'])}</summary>
  </entry>
""" for e in entries)
    feed = f"""<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Ecliptic: weekly catalogue updates</title>
  <subtitle>Every known asteroid and comet, refreshed weekly from the NASA/JPL Small-Body Database.</subtitle>
  <id>{site}</id>
  <link href="{site}"/>
  <link rel="self" href="{site}feed.xml"/>
  <updated>{entries[0]['updated'].replace('Z', ':00Z')}</updated>
  <author><name>Ecliptic</name></author>
{items}</feed>
"""
    with open(os.path.join(out, "..", "feed.xml"), "w") as fh:
        fh.write(feed)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--raw-dir", default=".cache/sbdb")
    ap.add_argument("--out", default="site/data")
    ap.add_argument("--previous", default="https://julesaitools.github.io/ecliptic/",
                    help="live site to compare against for the weekly update feed ('' to skip)")
    args = ap.parse_args()

    print("Ecliptic data build", file=sys.stderr)
    rows, catalogue_total = fetch_chunks(args.raw_dir)
    print(f"  {catalogue_total:,} objects in the catalogue", file=sys.stderr)

    # Reference epoch: the epoch most orbits are given at (JPL updates it periodically).
    epochs = {}
    for r in rows:
        epochs[r[12]] = epochs.get(r[12], 0) + 1
    ref_jd = float(max(epochs, key=epochs.get))

    keep, skipped_open, skipped_unknown = [], 0, 0
    for r in rows:
        a, e, inc = f(r[4]), f(r[5]), f(r[6])
        om, w, ma, tp, epoch = f(r[7]), f(r[8]), f(r[9]), f(r[10]), f(r[12])
        if math.isnan(e) or math.isnan(inc) or math.isnan(om) or math.isnan(w):
            skipped_unknown += 1
            continue
        if e >= 1 or math.isnan(a) or a <= 0:
            skipped_open += 1  # parabolic / hyperbolic: no ellipse to draw
            continue
        a = min(max(a, A_MIN), A_MAX)
        n = GAUSS_K_DEG / a ** 1.5
        if not math.isnan(ma) and not math.isnan(epoch):
            m_ref = ma + n * (ref_jd - epoch)
        elif not math.isnan(tp):
            m_ref = n * (ref_jd - tp)
        else:
            skipped_unknown += 1
            continue
        H = f(r[16])
        keep.append((population(r, a, e, inc), a, e, inc, om % 360, w % 360, m_ref % 360, H, r))

    keep.sort(key=lambda k: (k[0], k[1]))
    N = len(keep)
    print(f"  {N:,} closed orbits drawn, {skipped_open:,} open, {skipped_unknown:,} incomplete", file=sys.stderr)

    cls = np.array([k[0] for k in keep], dtype=np.uint8)
    a = np.array([k[1] for k in keep])
    e = np.array([k[2] for k in keep])
    inc = np.array([k[3] for k in keep])
    om = np.array([k[4] for k in keep])
    w = np.array([k[5] for k in keep])
    m = np.array([k[6] for k in keep])
    H = np.array([k[7] for k in keep])

    def q16(x):
        return np.clip(np.rint(x * 65535), 0, 65535).astype("<u2")

    la, lA = math.log(A_MIN), math.log(A_MAX)
    planes = [
        q16((np.log(a) - la) / (lA - la)),
        q16(e),
        q16(inc / 180.0),
        q16(om / 360.0),
        q16(w / 360.0),
        q16(m / 360.0),
    ]
    hq = np.where(np.isnan(H), 255, np.clip(np.rint((H + 1) * 8), 0, 254)).astype(np.uint8)
    blob = b"".join(p.tobytes() for p in planes) + cls.tobytes() + hq.tobytes()

    os.makedirs(os.path.join(args.out, "details"), exist_ok=True)
    with gzip.open(os.path.join(args.out, "objects.bin.gz"), "wb", compresslevel=9) as fh:
        fh.write(blob)

    # Class ranges and counts
    classes = []
    for cid, key, label, desc in CLASSES:
        idx = np.nonzero(cls == cid)[0]
        classes.append({
            "id": cid, "key": key, "label": label, "description": desc,
            "start": int(idx[0]) if len(idx) else 0, "count": int(len(idx)),
        })

    # Search index: named objects, every near-Earth object, every comet.
    search = []
    for i, k in enumerate(keep):
        r = k[8]
        pdes, name, prefix, kind = r[0], r[1], r[2], r[3]
        if kind.startswith("c"):
            label = f"{pdes}/{name}" if name and pdes[-1:] in "PD" and "/" not in pdes else (f"{pdes} ({name})" if name else pdes)
        else:
            label = f"{pdes} {name}" if name else pdes
        if name or k[0] in (7, 8, 9):
            search.append([i, label, name or ""])

    # Details, sharded so a click loads ~1/30th of the catalogue.
    for s in range(0, N, DETAIL_SHARD):
        shard = []
        for k in keep[s:s + DETAIL_SHARD]:
            r = k[8]
            shard.append([r[0], r[1] or "", r[13], f(r[17]) if r[17] else None, 1 if r[15] == "Y" else 0])
        with open(os.path.join(args.out, "details", f"{s // DETAIL_SHARD:02d}.json"), "w") as fh:
            json.dump(shard, fh, separators=(",", ":"))

    def jd_to_iso(jd):
        return (dt.datetime(2000, 1, 1, 12) + dt.timedelta(days=jd - 2451545.0)).strftime("%Y-%m-%d")

    meta = {
        "source": "NASA/JPL Small-Body Database (SBDB) Query API",
        "sourceUrl": "https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html",
        "builtAt": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%MZ"),
        "catalogueTotal": catalogue_total,
        "drawn": N,
        "skippedOpen": skipped_open,
        "skippedIncomplete": skipped_unknown,
        "neoTotal": int(sum(1 for r in rows if r[14] == "Y")),
        "phaTotal": int(sum(1 for r in rows if r[15] == "Y")),
        "refJD": ref_jd,
        "refDate": jd_to_iso(ref_jd),
        "aRange": [A_MIN, A_MAX],
        "detailShard": DETAIL_SHARD,
        "classes": classes,
        "jplClasses": JPL_CLASS_NAMES,
    }
    meta["neaTotal"] = classes[8]["count"] + classes[9]["count"]
    meta["neoComets"] = meta["neoTotal"] - meta["neaTotal"]
    previous = fetch_previous(args.previous)
    if previous and previous.get("builtAt") != meta["builtAt"]:
        meta["previous"] = {k: previous.get(k) for k in ("builtAt", "catalogueTotal", "neaTotal", "phaTotal")}
    with open(os.path.join(args.out, "meta.json"), "w") as fh:
        json.dump(meta, fh, indent=1)
    write_feed(args.out, args.previous, meta, previous)
    with open(os.path.join(args.out, "search.json"), "w") as fh:
        json.dump(search, fh, separators=(",", ":"), ensure_ascii=False)

    size = os.path.getsize(os.path.join(args.out, "objects.bin.gz"))
    print(f"  objects.bin.gz {size / 1e6:.1f} MB ({len(blob) / 1e6:.1f} MB raw), "
          f"{len(search):,} searchable", file=sys.stderr)
    for c in classes:
        print(f"    {c['label']:<24}{c['count']:>10,}", file=sys.stderr)


if __name__ == "__main__":
    main()
