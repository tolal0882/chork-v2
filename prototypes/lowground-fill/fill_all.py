"""PROTOTYPE v2 for every hotspot: street-level flood depth on one shared grid.

Same model as fill_v2.py (roads sit lower, buildings stay dry, water prefers
local dips near the hotspot), run for all six of the app's flood hotspots at once:

  * One grid covers every hotspot, so neighbouring floods line up.
  * Each hotspot grows its own water; where two overlap the deeper one wins,
    so they merge into one sheet instead of stacking two layers of colour.
  * Every pixel belongs to its nearest hotspot. Each hotspot's images only hold
    its own pixels, so the app can still show or hide hotspots one by one.
  * How far water spreads scales with each hotspot's +60 min forecast depth.

Run (after fetch_dem.py data/all_cop30.tif ... and fetch_osm.py all_osm.json ...):
  uv run --no-project --with rasterio --with numpy --with scipy --with pillow python fill_all.py
Writes data/all/{slug}-step{0..4}.png and data/all/sets.json.
"""

import json
import math
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

import sys

sys.path.insert(0, str(Path(__file__).resolve().parent))  # reuse fill_v2's model
import fill_v2 as v2  # noqa: E402

HERE = Path(__file__).resolve().parent
OUT = HERE / "data" / "all"
v2.DEM = HERE / "data" / "all_cop30.tif"
v2.OSM = HERE / "data" / "osm" / "all_osm.json"

# Must match frontend/src/data/floodSpots.ts names; seed = where the water starts.
HOTSPOTS = [
    # name, slug, seed (lat, lng), +60 min depth in cm (from floodSpots.ts)
    ("Phsar Depo", "phsar-depot", (11.56383, 104.90661), 46),  # seed moved to the market as mapped in OSM
    ("Olympic Stadium St.", "olympic-stadium", (11.5600, 104.9120), 41),
    ("St. 63 × Sihanouk", "st63-sihanouk", (11.5560, 104.9200), 36),
    ("St. 182 (Depo market)", "st182", (11.5680, 104.9120), 37),
    ("Mao Tse Toung × 155", "mao-tse-toung-155", (11.5490, 104.9120), 43),
    ("Tuol Tompoung", "tuol-tompoung", (11.5425, 104.9150), 42),
]
GRID = (11.5762, 104.8975, 11.5343, 104.9282)  # north, west, south, east
STAGES_HA = [3, 8, 16, 28, 42]  # Phsar Depo's areas; others scale by their depth
REFERENCE_DEPTH_CM = 46
MAX_REACH_M = 900


def grid():
    n, w, s, e = GRID
    x0, y0 = v2.world_px(n, w)
    x1, y1 = v2.world_px(s, e)
    x0, y0 = int(x0), int(y0)
    return x0, y0, int(math.ceil(x1)) - x0, int(math.ceil(y1)) - y0


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    x0, y0, w, h = grid()
    mpp = v2.metres_per_px((GRID[0] + GRID[2]) / 2)
    z = v2.bare_earth_on_grid(x0, y0, w, h)
    road_drop, buildings, nb = v2.rasterise_osm(x0, y0, w, h, mpp)
    neighbourhood = ndimage.gaussian_filter(z, v2.NEIGHBOURHOOD_M / mpp / 2)
    base = (z - road_drop) - neighbourhood
    base[buildings] += v2.BUILDING_RAISE_M
    land = ~buildings
    print(f"grid {w}x{h} px at {mpp:.2f} m/px, {nb} buildings")

    yy, xx = np.indices((h, w))
    dists = []
    for _, _, (lat, lng), _ in HOTSPOTS:
        sx, sy = v2.world_px(lat, lng)
        dists.append(np.hypot(xx + x0 + 0.5 - sx, yy + y0 + 0.5 - sy) * mpp)
    dists = np.stack(dists).astype("float32")
    owner = np.argmin(dists, axis=0)
    del xx, yy

    px_ha = mpp * mpp / 1e4
    depth = np.zeros((len(HOTSPOTS), 5, h, w), "float32")
    for k, (name, slug, _, peak) in enumerate(HOTSPOTS):
        eff = base + dists[k] / v2.DIST_SCALE_M
        reach = land & (dists[k] <= MAX_REACH_M)
        vals = np.sort(eff[reach])
        for step, ha in enumerate(STAGES_HA):
            n = min(len(vals) - 1, int(ha * peak / REFERENCE_DEPTH_CM / px_ha))
            d = np.clip(vals[n] - eff, 0, None)
            d[~reach] = 0
            depth[k, step] = d
        print(f"  {name}: water areas {[round(a * peak / REFERENCE_DEPTH_CM, 1) for a in STAGES_HA]} ha")

    sets = []
    for step in range(5):
        merged = depth[:, step].max(axis=0)
        # Drop specks under ~40 m² so it reads as water, not noise.
        wet = merged > 0
        lab, cnt = ndimage.label(wet)
        sizes = ndimage.sum(wet, lab, range(1, cnt + 1))
        merged[np.isin(lab, np.nonzero(sizes * mpp * mpp < 40)[0] + 1)] = 0
        depth[0, step] = merged  # reuse memory: slot 0 now holds the merged depth for this step
    merged_all = depth[0]
    dmax = float(merged_all.max())

    for k, (name, slug, (lat, lng), _) in enumerate(HOTSPOTS):
        mine = owner == k
        ever = mine & (merged_all[4] > 0)
        if not ever.any():
            print(f"  {name}: no water, skipped")
            continue
        rows, cols = np.nonzero(ever)
        r0, r1 = max(0, rows.min() - 4), min(h, rows.max() + 5)
        c0, c1 = max(0, cols.min() - 4), min(w, cols.max() + 5)
        for step in range(5):
            d = np.where(mine, merged_all[step], 0)[r0:r1, c0:c1]
            v2.overlay(d, dmax).save(OUT / f"{slug}-step{step}.png", optimize=True)
        nlat, wlng = v2.px_to_latlng(x0 + c0, y0 + r0)
        slat, elng = v2.px_to_latlng(x0 + c1, y0 + r1)
        sets.append({
            "spotName": name, "slug": slug,
            "coordinates": [[float(wlng), float(nlat)], [float(elng), float(nlat)],
                            [float(elng), float(slat)], [float(wlng), float(slat)]],
            "px": [int(c1 - c0), int(r1 - r0)],
        })
        print(f"  {name}: image {c1 - c0}x{r1 - r0} px")
    (OUT / "sets.json").write_text(json.dumps(sets, ensure_ascii=False, indent=1))

    # One overview at +60 min for checking, at quarter size.
    full = v2.overlay(merged_all[4], dmax)
    full.resize((w // 4, h // 4), Image.LANCZOS).save(OUT / "overview_step4.png")


if __name__ == "__main__":
    main()
