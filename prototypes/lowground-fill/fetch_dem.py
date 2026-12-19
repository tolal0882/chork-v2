import sys
import numpy as np
import rasterio
from rasterio.windows import from_bounds

URL = "/vsicurl/https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N11_00_E104_00_DEM/Copernicus_DSM_COG_10_N11_00_E104_00_DEM.tif"
# Usage: fetch_dem.py OUT.tif [W S E N]. Default: ~4 km box around Phsar Depo.
W, S, E, N = (float(v) for v in sys.argv[2:6]) if len(sys.argv) >= 6 else (104.885, 11.548, 104.926, 11.585)
out = sys.argv[1]
with rasterio.open(URL) as src:
    win = from_bounds(W, S, E, N, src.transform).round_offsets().round_lengths()
    data = src.read(1, window=win)
    tr = src.window_transform(win)
    prof = src.profile | {"height": data.shape[0], "width": data.shape[1], "transform": tr, "driver": "GTiff"}
    prof.pop("blockxsize", None); prof.pop("blockysize", None); prof.pop("tiled", None)
    with rasterio.open(out, "w", **prof) as dst:
        dst.write(data, 1)
print(data.shape, float(np.nanmin(data)), float(np.nanmax(data)), float(np.nanmedian(data)))
