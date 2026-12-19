"""PROTOTYPE v2: pixel-level flood depth for Phsar Depo, styled after flood-risk maps.

What the reference maps do that v1 (one smooth polygon) did not:
  * Water runs along streets first: roads sit lower than the plots beside them.
  * Buildings stay dry: their footprints show as holes in the water.
  * Water comes in several patches with ragged edges, not one blob.
  * Depth varies pixel by pixel: shallow water is faint, deep water is strong.

How:
  1. A pixel grid in web-map coordinates (zoom 17, ~1.2 m per pixel here),
     so it lines up with map tiles exactly.
  2. Rough bare-earth height from the Copernicus 30 m model (same filter as v1),
     sampled smoothly onto that grid.
  3. OpenStreetMap roads are "burned" lower (wider and deeper for big roads);
     OpenStreetMap buildings are raised so they never flood.
  4. Each pixel's height is compared with its ~300 m neighbourhood; water
     prefers local dips and stays near Depo.
  5. For each timeline step a water line is chosen so the wet area matches
     that step's target; depth = how far below the water line a pixel sits.

Run (after fetch_dem.py and fetch_osm.py):
  uv run --no-project --with rasterio --with numpy --with scipy --with pillow python fill_v2.py
Outputs data/v2_depth_step{0..4}.png (transparent overlays), data/v2_bounds.json
and data/v2_preview.png.
"""

import json
import math
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image, ImageDraw
from scipy import ndimage

HERE = Path(__file__).resolve().parent
DATA = HERE / "data"
DEM = DATA / "depo_cop30.tif"
OSM = DATA / "osm" / "depo_osm.json"
TILES = DATA / "tiles"

SEED = (11.56383, 104.90661)  # Phsar Depot as mapped in OpenStreetMap
APP_POINT = (11.5665, 104.9055)  # where the app currently puts it, ~330 m NNW
ZOOM = 17
HALF_SPAN_DEG = 0.0072  # ~800 m each way
NEIGHBOURHOOD_M = 300
DIST_SCALE_M = 170  # every this many metres from Depo counts as 1 m higher (320 left Depo dry at Now)
STAGES_HA = [3, 8, 16, 28, 42]  # wet area per step (Now..+60), more than v1 since it's patchy
BUILDING_FILTER_CELLS = 5

# How much lower each road type sits than the land beside it, and its width.
ROAD_DROP_M = {"primary": 0.9, "secondary": 0.8, "tertiary": 0.7, "trunk": 0.9}
ROAD_DROP_DEFAULT = 0.55
ROAD_WIDTH_M = {"primary": 18, "trunk": 20, "secondary": 14, "tertiary": 11}
ROAD_WIDTH_DEFAULT = 7
SKIP_HIGHWAYS = {"footway", "path", "steps", "cycleway", "pedestrian", "track", "construction", "proposed"}
BUILDING_RAISE_M = 5.0

UA = "chrok-prototype/0.1 (one-off preview render)"


# ---------- web-map pixel grid ----------

def world_px(lat, lng):
    n = 256 * 2**ZOOM
    x = (np.asarray(lng) + 180) / 360 * n
    s = np.sin(np.radians(lat))
    y = (0.5 - np.log((1 + s) / (1 - s)) / (4 * math.pi)) * n
    return x, y


def px_to_latlng(x, y):
    n = 256 * 2**ZOOM
    lng = x / n * 360 - 180
    lat = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * y / n))))
    return lat, lng


def grid():
    x0, y0 = world_px(SEED[0] + HALF_SPAN_DEG, SEED[1] - HALF_SPAN_DEG)
    x1, y1 = world_px(SEED[0] - HALF_SPAN_DEG, SEED[1] + HALF_SPAN_DEG)
    x0, y0, x1, y1 = int(x0), int(y0), int(math.ceil(x1)), int(math.ceil(y1))
    return x0, y0, x1 - x0, y1 - y0


# ---------- inputs ----------

def bare_earth_on_grid(x0, y0, w, h):
    with rasterio.open(DEM) as src:
        dsm = src.read(1).astype("float64")
        inv = ~src.transform
    r = BUILDING_FILTER_CELLS // 2
    yy, xx = np.ogrid[-r : r + 1, -r : r + 1]
    dtm = ndimage.gaussian_filter(ndimage.grey_opening(dsm, footprint=xx**2 + yy**2 <= r * r), 1.0)
    px, py = np.meshgrid(np.arange(w) + x0 + 0.5, np.arange(h) + y0 + 0.5)
    lat, lng = px_to_latlng(px, py)
    col, row = inv * (lng, lat)
    return ndimage.map_coordinates(dtm, [row - 0.5, col - 0.5], order=3, mode="nearest")


def metres_per_px(lat):
    return 156543.03392 * math.cos(math.radians(lat)) / 2**ZOOM


def rasterise_osm(x0, y0, w, h, mpp):
    els = json.loads(OSM.read_text())["elements"]
    drop = Image.new("F", (w, h), 0.0)
    bld = Image.new("L", (w, h), 0)
    dd, bd = ImageDraw.Draw(drop), ImageDraw.Draw(bld)

    def pts(geom):
        x, y = world_px([g["lat"] for g in geom], [g["lon"] for g in geom])
        return list(zip((x - x0).tolist(), (y - y0).tolist()))

    roads = sorted(
        (e for e in els if e.get("type") == "way" and "highway" in e.get("tags", {}) and e.get("geometry")),
        key=lambda e: ROAD_DROP_M.get(e["tags"]["highway"].removesuffix("_link"), ROAD_DROP_DEFAULT),
    )
    for e in roads:
        kind = e["tags"]["highway"].removesuffix("_link")
        if kind in SKIP_HIGHWAYS:
            continue
        width = max(2, round(ROAD_WIDTH_M.get(kind, ROAD_WIDTH_DEFAULT) / mpp))
        dd.line(pts(e["geometry"]), fill=ROAD_DROP_M.get(kind, ROAD_DROP_DEFAULT), width=width, joint="curve")
    nb = 0
    for e in els:
        if e.get("type") == "way" and "building" in e.get("tags", {}) and len(e.get("geometry") or []) >= 3:
            bd.polygon(pts(e["geometry"]), fill=255)
            nb += 1
    road = np.asarray(drop, dtype="float64")
    # Soften road edges a little so channels have a gutter, not a cliff.
    road = ndimage.gaussian_filter(road, 1.2)
    return road, np.asarray(bld) > 0, nb


# ---------- model ----------

def main():
    x0, y0, w, h = grid()
    mpp = metres_per_px(SEED[0])
    z = bare_earth_on_grid(x0, y0, w, h)
    road_drop, buildings, nb = rasterise_osm(x0, y0, w, h, mpp)

    neighbourhood = ndimage.gaussian_filter(z, NEIGHBOURHOOD_M / mpp / 2)
    sx, sy = world_px(SEED[0], SEED[1])
    yy, xx = np.indices((h, w))
    dist_m = np.hypot(xx + x0 + 0.5 - sx, yy + y0 + 0.5 - sy) * mpp

    # "Effective height": below zero = a place water collects.
    eff = (z - road_drop) - neighbourhood + dist_m / DIST_SCALE_M
    eff[buildings] += BUILDING_RAISE_M
    land = ~buildings
    print(f"grid {w}x{h} px at {mpp:.2f} m/px, {nb} buildings, road px {(road_drop > 0.1).mean() * 100:.0f}%")

    px_area_ha = mpp * mpp / 1e4
    depths = []
    for step, ha in enumerate(STAGES_HA):
        n = int(ha / px_area_ha)
        level = np.partition(eff[land], n)[n]  # water line that wets exactly n land pixels
        depth = np.clip(level - eff, 0, None)
        depth[buildings] = 0
        # Drop specks smaller than ~40 m² so it reads as water, not noise.
        wet = depth > 0
        lab, k = ndimage.label(wet)
        sizes = ndimage.sum(wet, lab, range(1, k + 1))
        tiny = np.isin(lab, np.nonzero(sizes * mpp * mpp < 40)[0] + 1)
        depth[tiny] = 0
        patches = int((sizes * mpp * mpp >= 40).sum())
        depths.append(depth)
        print(f"  step {step} ({ha} ha target): {patches} patches, water line {level:+.2f}, "
              f"deepest {depth.max():.2f} (relative)")

    dmax = max(float(d.max()) for d in depths)
    for step, depth in enumerate(depths):
        overlay(depth, dmax).save(DATA / f"v2_depth_step{step}.png", optimize=True)

    lat0, lng0 = px_to_latlng(x0, y0)
    lat1, lng1 = px_to_latlng(x0 + w, y0 + h)
    (DATA / "v2_bounds.json").write_text(json.dumps({
        "zoom": ZOOM, "x0": x0, "y0": y0, "w": w, "h": h,
        "coordinates": [[lng0, lat0], [lng1, lat0], [lng1, lat1], [lng0, lat1]],
        "seed_px": [float(sx) - x0, float(sy) - y0],
        "app_px": [float(world_px(*APP_POINT)[0]) - x0, float(world_px(*APP_POINT)[1]) - y0],
    }))
    render_preview(x0, y0, w, h, depths, dmax, float(sx) - x0, float(sy) - y0)


def overlay(depth, dmax):
    """One blue hue: shallow = pale and see-through, deep = darker and stronger."""
    t = np.clip(depth / (dmax * 0.6), 0, 1) ** 0.7
    wet = depth > 0
    rgba = np.zeros(depth.shape + (4,), "uint8")
    light, dark = np.array([110, 190, 235]), np.array([25, 70, 160])
    rgb = light[None, None, :] * (1 - t[..., None]) + dark[None, None, :] * t[..., None]
    rgba[..., :3] = rgb.astype("uint8")
    rgba[..., 3] = np.where(wet, (95 + 140 * t), 0).astype("uint8")
    return Image.fromarray(rgba, "RGBA")


def basemap(x0, y0, w, h):
    import urllib.request

    TILES.mkdir(parents=True, exist_ok=True)
    tx0, ty0, tx1, ty1 = x0 // 256, y0 // 256, (x0 + w) // 256, (y0 + h) // 256
    mosaic = Image.new("RGB", ((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256))
    for tx in range(tx0, tx1 + 1):
        for ty in range(ty0, ty1 + 1):
            p = TILES / f"{ZOOM}_{tx}_{ty}.png"
            if not p.exists():
                req = urllib.request.Request(f"https://tile.openstreetmap.org/{ZOOM}/{tx}/{ty}.png", headers={"User-Agent": UA})
                p.write_bytes(urllib.request.urlopen(req, timeout=20).read())
            mosaic.paste(Image.open(p).convert("RGB"), ((tx - tx0) * 256, (ty - ty0) * 256))
    ox, oy = x0 - tx0 * 256, y0 - ty0 * 256
    return mosaic.crop((ox, oy, ox + w, oy + h))


def render_preview(x0, y0, w, h, depths, dmax, sx, sy):
    base = basemap(x0, y0, w, h)
    base.save(DATA / "v2_basemap.jpg", quality=85)
    frames = []
    for step in (0, 2, 4):
        img = Image.alpha_composite(base.convert("RGBA"), overlay(depths[step], dmax))
        d = ImageDraw.Draw(img)
        d.ellipse((sx - 7, sy - 7, sx + 7, sy + 7), fill=(220, 50, 50, 255), outline="white", width=2)
        ax, ay = world_px(*APP_POINT)
        ax, ay = float(ax) - x0, float(ay) - y0
        d.ellipse((ax - 6, ay - 6, ax + 6, ay + 6), outline=(220, 50, 50, 255), width=3)
        frames.append(img.convert("RGB").resize((w // 2, h // 2), Image.LANCZOS))
    sheet = Image.new("RGB", (sum(f.width for f in frames) + 20, frames[0].height), "white")
    x = 0
    for f in frames:
        sheet.paste(f, (x, 0))
        x += f.width + 10
    sheet.save(DATA / "v2_preview.png")


if __name__ == "__main__":
    main()
