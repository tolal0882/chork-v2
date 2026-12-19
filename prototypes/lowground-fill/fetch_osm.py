"""Get OpenStreetMap roads, buildings and markets around Phsar Depo.

Overpass servers were down, so this reads OpenFreeMap vector tiles (the
same OSM-based tiles the app's map uses) and writes them in Overpass's JSON
shape, so fill_v2.py doesn't care which source was used.
"""
import json
import math
import urllib.request
from pathlib import Path

import mapbox_vector_tile

import sys

# Usage: fetch_osm.py [OUT_NAME S W N E]. Default: the Phsar Depo box.
if len(sys.argv) >= 6:
    OUT_NAME = sys.argv[1]
    S, W, N, E = (float(v) for v in sys.argv[2:6])
else:
    OUT_NAME, (S, W, N, E) = "depo_osm.json", (11.5585, 104.8985, 11.5745, 104.9155)
Z = 14
UA = "chrok-prototype/0.1 (one-off preview render)"
HERE = Path(__file__).resolve().parent
OUT = HERE / "data" / "osm" / OUT_NAME
RAW = HERE / "data" / "osm" / "tiles"


def tile_xy(lat, lng):
    n = 2**Z
    s = math.sin(math.radians(lat))
    return (lng + 180) / 360 * n, (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n


def to_latlng(tx, ty, x, y, extent):
    n = 2**Z
    fx, fy = tx + x / extent, ty + y / extent
    return math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * fy / n)))), fx / n * 360 - 180


def rings(geom):
    t, c = geom["type"], geom["coordinates"]
    if t == "LineString": return [c]
    if t == "MultiLineString": return c
    if t == "Polygon": return [c[0]]
    if t == "MultiPolygon": return [p[0] for p in c]
    if t == "Point": return [[c]]
    return []


tpl = json.loads(urllib.request.urlopen(urllib.request.Request("https://tiles.openfreemap.org/planet", headers={"User-Agent": UA}), timeout=20).read())["tiles"][0]
x0, y0 = tile_xy(N, W)
x1, y1 = tile_xy(S, E)
RAW.mkdir(parents=True, exist_ok=True)
els, markets = [], []
for tx in range(int(x0), int(x1) + 1):
    for ty in range(int(y0), int(y1) + 1):
        p = RAW / f"{Z}_{tx}_{ty}.pbf"
        if not p.exists():
            p.write_bytes(urllib.request.urlopen(urllib.request.Request(tpl.format(z=Z, x=tx, y=ty), headers={"User-Agent": UA}), timeout=30).read())
        layers = mapbox_vector_tile.decode(p.read_bytes(), default_options={"y_coord_down": True})
        for lname, tag in (("transportation", "highway"), ("building", "building")):
            layer = layers.get(lname)
            if not layer: continue
            ext = layer.get("extent", 4096)
            for f in layer["features"]:
                kind = f["properties"].get("class", "yes") if tag == "highway" else "yes"
                for ring in rings(f["geometry"]):
                    geom = [dict(zip(("lat", "lon"), to_latlng(tx, ty, x, y, ext))) for x, y in ring]
                    els.append({"type": "way", "tags": {tag: kind}, "geometry": geom})
        poi = layers.get("poi")
        if poi:
            ext = poi.get("extent", 4096)
            for f in poi["features"]:
                pr = f["properties"]
                if "market" in str(pr.get("subclass", "")) + str(pr.get("class", "")) and f["geometry"]["type"] == "Point":
                    lat, lng = to_latlng(tx, ty, *f["geometry"]["coordinates"], ext)
                    markets.append((pr.get("name:en") or pr.get("name"), round(lat, 5), round(lng, 5)))
OUT.write_text(json.dumps({"elements": els}))
print(len(els), "features;", sum("highway" in e["tags"] for e in els), "road pieces;",
      sum("building" in e["tags"] for e in els), "buildings")
for m in sorted(set(markets), key=lambda m: str(m[0])): print("market:", *m)
