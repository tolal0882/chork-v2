"""PROTOTYPE: low-ground flood fill for Phsar Depo.

Throwaway experiment to see whether elevation data gives believable flood
shapes. Not wired into the app.

Steps:
  1. Load Copernicus 30 m elevation (a surface model: includes buildings/trees).
  2. Strip most buildings with a grey "opening" filter -> rough bare-earth.
  3. Upsample 4x so traced edges are smoother (~7.5 m cells).
  4. Find the lowest ground near Phsar Depo and use it as the water's start.
  5. Grow the water outward from there, always flooding next the edge cell
     that is lowest for its neighbourhood and closest to Depo, until it
     covers a target area. A fixed water
     level does not work: Phnom Penh is so flat that +0.5 m spills across
     the whole district. Each target area stands for one timeline step.
  6. Trace and smooth the outline of each stage.

Why not plain "lowest cell next": tried second; the water ran off north
along a drainage line and left Depo dry.
Why not fixed levels: tried first; every level from 0.5 m up filled the whole
1.5 km cap, because Depo's ground is no lower than its surroundings here.

Run:
  uv run --no-project --with rasterio --with numpy --with scipy --with shapely \
      --with matplotlib python fill.py
Outputs data/depo_fill.geojson and data/depo_fill.png.
"""

import heapq
import json
from pathlib import Path

import numpy as np
import rasterio
from rasterio.features import shapes
from rasterio.transform import Affine
from scipy import ndimage
from shapely.geometry import mapping, shape
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parent
DEM = HERE / "data" / "depo_cop30.tif"
OUT_GEOJSON = HERE / "data" / "depo_fill.geojson"
OUT_PNG = HERE / "data" / "depo_fill.png"

SEED = (11.5665, 104.9055)  # Phsar Depo (lat, lng), same point the app uses
SEED_SEARCH_M = 150  # look this far around the seed for the lowest ground
MAX_RADIUS_M = 1500  # never let water spread further than this
BUILDING_FILTER_CELLS = 5  # opening window; ~150 m removes most city blocks' roofs
UPSAMPLE = 4
NEIGHBOURHOOD_M = 300  # "low for its neighbourhood" is measured over this distance
DIST_SCALE_M = 250  # every 250 m from Depo counts like one typical dip deeper
# Water area per timeline step (Now, +15, +30, +45, +60 min), in hectares.
STAGES_HA = [1.5, 4, 9, 16, 26]


def load_dem() -> tuple[np.ndarray, Affine]:
    with rasterio.open(DEM) as src:
        return src.read(1).astype("float64"), src.transform


def bare_earth(dsm: np.ndarray) -> np.ndarray:
    r = BUILDING_FILTER_CELLS // 2
    yy, xx = np.ogrid[-r : r + 1, -r : r + 1]
    disk = xx**2 + yy**2 <= r * r  # round window: avoids square artefacts
    opened = ndimage.grey_opening(dsm, footprint=disk)
    return ndimage.gaussian_filter(opened, sigma=1.0)


def upsample(z: np.ndarray, tr: Affine, k: int) -> tuple[np.ndarray, Affine]:
    return ndimage.zoom(z, k, order=1), tr * Affine.scale(1 / k)


def cell_of(tr: Affine, lat: float, lng: float) -> tuple[int, int]:
    col, row = ~tr * (lng, lat)
    return int(row), int(col)


def metres_per_cell(tr: Affine, lat: float) -> float:
    return abs(tr.e) * 111_320  # north-south size; east-west is ~2% smaller here


def smooth(geom, tol_deg: float):
    # Round off pixel stair-steps: grow, shrink, then simplify.
    return geom.buffer(tol_deg, join_style=1).buffer(-tol_deg, join_style=1).simplify(tol_deg / 3)


def grow_order(z: np.ndarray, start: tuple[int, int], allowed: np.ndarray, limit: int) -> np.ndarray:
    """Cells in the order water reaches them: always the lowest edge cell next."""
    h, w = z.shape
    seen = np.zeros(z.shape, bool)
    heap = [(z[start], start[0], start[1])]
    seen[start] = True
    out = []
    while heap and len(out) < limit:
        _, r, c = heapq.heappop(heap)
        out.append((r, c))
        for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            nr, nc = r + dr, c + dc
            if 0 <= nr < h and 0 <= nc < w and not seen[nr, nc] and allowed[nr, nc]:
                seen[nr, nc] = True
                heapq.heappush(heap, (z[nr, nc], nr, nc))
    return np.array(out)


def main() -> None:
    dsm, tr = load_dem()
    dtm = bare_earth(dsm)
    z, ztr = upsample(dtm, tr, UPSAMPLE)
    m_per_cell = metres_per_cell(ztr, SEED[0])

    rows, cols = np.indices(z.shape)
    sr, sc = cell_of(ztr, *SEED)
    dist_m = np.hypot(rows - sr, cols - sc) * m_per_cell

    # Height compared with the surrounding ~300 m: negative = a local dip.
    rel = z - ndimage.gaussian_filter(z, sigma=NEIGHBOURHOOD_M / m_per_cell)
    # Water prefers local dips and stays near the hotspot.
    score = rel / rel.std() + dist_m / DIST_SCALE_M

    near = dist_m <= SEED_SEARCH_M
    low_idx = np.unravel_index(np.argmin(np.where(near, score, np.inf)), z.shape)
    ground = float(z[low_idx])
    within = dist_m <= MAX_RADIUS_M

    print(f"cell ~{m_per_cell:.1f} m, seed low point {ground:.2f} m "
          f"(raw surface median {np.median(dsm):.1f} m, bare-earth median {np.median(dtm):.1f} m)")

    order = grow_order(score, low_idx, within, int(max(STAGES_HA) * 1e4 / m_per_cell**2) + 1)

    features = []
    masks = []
    for step, ha in enumerate(STAGES_HA):
        n = int(ha * 1e4 / m_per_cell**2)
        region = np.zeros(z.shape, bool)
        idx = order[:n]
        region[idx[:, 0], idx[:, 1]] = True
        region = ndimage.binary_fill_holes(region)
        level = float(z[idx[:, 0], idx[:, 1]].max())
        depth_at_low = level - float(z[region].min())  # relief inside the pool
        masks.append((step, region))

        polys = [shape(g) for g, v in shapes(region.astype("uint8"), mask=region, transform=ztr) if v == 1]
        geom = smooth(unary_union(polys), tol_deg=abs(ztr.e) * 1.5)
        print(f"  step {step} ({ha:g} ha): water level {level:.2f} m, "
              f"deepest {depth_at_low * 100:.0f} cm, reach {dist_m[region].max():.0f} m")
        features.append({
            "type": "Feature",
            "properties": {"step": step, "minutes": step * 15, "area_ha": ha,
                           "deepest_cm": round(depth_at_low * 100)},
            "geometry": mapping(geom),
        })

    # Largest first so smaller stages draw on top in viewers that keep order.
    features.sort(key=lambda f: -f["properties"]["area_ha"])
    OUT_GEOJSON.write_text(json.dumps({"type": "FeatureCollection", "features": features}))
    render_png(dsm, dtm, z, ztr, tr, masks, low_idx)
    print(f"wrote {OUT_GEOJSON.name} and {OUT_PNG.name}")


def render_png(dsm, dtm, z, ztr, tr, masks, low_idx) -> None:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    def extent(arr, t):
        h, w = arr.shape
        return (t.c, t.c + t.a * w, t.f + t.e * h, t.f)

    fig, axes = plt.subplots(1, 3, figsize=(16, 5.6), constrained_layout=True)
    for ax, arr, title in ((axes[0], dsm, "Raw surface (with buildings)"), (axes[1], dtm, "Rough bare earth")):
        im = ax.imshow(arr, cmap="terrain", extent=extent(arr, tr), vmin=0, vmax=20)
        ax.set_title(title)
        ax.plot(SEED[1], SEED[0], "r*", ms=12)
    fig.colorbar(im, ax=axes[:2], shrink=0.8, label="elevation (m)")

    ax = axes[2]
    ax.imshow(z, cmap="Greys_r", extent=extent(z, ztr), vmin=5, vmax=18)
    blues = plt.cm.Blues(np.linspace(0.35, 0.95, len(masks)))
    for (step, region), color in zip(sorted(masks, key=lambda m: -m[0]), blues[::-1]):
        ax.contourf(region, levels=[0.5, 1.5], colors=[color], alpha=0.75, extent=extent(z, ztr), origin="upper")
    ax.plot(SEED[1], SEED[0], "r*", ms=12)
    ax.set_title("Water growing from Phsar Depo, Now to +60 min")
    pad = 0.006
    ax.set_xlim(SEED[1] - pad, SEED[1] + pad)
    ax.set_ylim(SEED[0] - pad, SEED[0] + pad)
    fig.savefig(OUT_PNG, dpi=110)


if __name__ == "__main__":
    main()
