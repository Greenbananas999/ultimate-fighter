"""
Builds the maps for Front mode: data/regions/<id>.json, from the "region" box in data/fronts/<id>.json.
Heights are measured (Terrain Tiles), woods and towns come from satellites (ESA WorldCover), and rivers and
roads from Overture Maps (OpenStreetMap). Only needed when a new region is added:

    pip install rasterio pyarrow s3fs numpy pillow
    python scripts/regions/build.py bulge

Today's map stands in for the one of the time, so motorways are left out. The front file lists the rivers to keep and
what Overture calls them; with no list the script prints every name it finds.
"""
import base64, concurrent.futures, io, json, math, os, struct, sys, urllib.request
import numpy as np, rasterio
from rasterio.enums import Resampling
from rasterio.windows import from_bounds
from PIL import Image
import pyarrow.dataset as ds, pyarrow.fs as fs

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "data")
OVERTURE = os.environ.get("OVERTURE", "2026-12-16.0")
COLS = 320  # dots across the map


def heights(lats, lons):
    """Metres above sea level on a grid, from the free Terrain Tiles."""
    km = (lons[-1] - lons[0]) * 111.32 * math.cos(math.radians(lats.mean()))
    zoom = max(6, min(12, math.ceil(math.log2(40075 * math.cos(math.radians(lats.mean())) / (256 * km / len(lons))))))
    size = 256 * 2**zoom
    s = np.sin(np.radians(lats))
    px, py = (lons + 180) / 360 * size, (0.5 - np.log((1 + s) / (1 - s)) / (4 * math.pi)) * size
    x0, x1, y0, y1 = int(px.min() // 256), int(px.max() // 256), int(py.min() // 256), int(py.max() // 256)
    big = np.zeros(((y1 - y0 + 1) * 256, (x1 - x0 + 1) * 256))

    def one(t):
        x, y = t
        a = np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{zoom}/{x}/{y}.png", timeout=60).read())).convert("RGB")).astype(float)
        big[(y - y0) * 256:(y - y0 + 1) * 256, (x - x0) * 256:(x - x0 + 1) * 256] = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768

    with concurrent.futures.ThreadPoolExecutor(8) as ex:
        list(ex.map(one, [(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)]))
    # Shrink by averaging, so one odd reading doesn't make a spike.
    step = max(1, int((px[1] - px[0]) // 1))
    if step > 1:
        k = np.ones(step) / step
        big = np.apply_along_axis(lambda r: np.convolve(r, k, "same"), 1, np.apply_along_axis(lambda r: np.convolve(r, k, "same"), 0, big))
    return big[np.clip((py - y0 * 256).astype(int), 0, big.shape[0] - 1)][:, np.clip((px - x0 * 256).astype(int), 0, big.shape[1] - 1)]


# WorldCover classes to ours: 0 open, 1 wood, 2 buildings, 3 water, 4 marsh, 5 bare
KIND = {10: 1, 20: 0, 30: 0, 40: 0, 50: 2, 60: 5, 70: 5, 80: 3, 90: 4, 95: 4, 100: 0}


def cover(w, s, e, n, cols, rows):
    """The commonest kind of ground in each dot."""
    FINE = 4
    fine = np.zeros((rows * FINE, cols * FINE), np.uint8)
    for la in range(math.floor(s / 3) * 3, math.ceil(n), 3):
        for lo in range(math.floor(w / 3) * 3, math.ceil(e), 3):
            url = f"https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N{la:02d}E{lo:03d}_Map.tif"
            a, b, c, d = max(w, lo), max(s, la), min(e, lo + 3), min(n, la + 3)
            x0, x1 = round((a - w) / (e - w) * cols * FINE), round((c - w) / (e - w) * cols * FINE)
            y0, y1 = round((n - d) / (n - s) * rows * FINE), round((n - b) / (n - s) * rows * FINE)
            try:
                with rasterio.open(url) as src:
                    fine[y0:y1, x0:x1] = src.read(1, window=from_bounds(a, b, c, d, src.transform), out_shape=(y1 - y0, x1 - x0), resampling=Resampling.nearest)
            except rasterio.errors.RasterioIOError:
                fine[y0:y1, x0:x1] = 80  # no tile = open sea
    kinds = np.vectorize(lambda v: KIND.get(v, 0))(fine).astype(np.uint8)
    votes = np.stack([(kinds == k).reshape(rows, FINE, cols, FINE).sum((1, 3)) for k in range(6)])
    return votes.argmax(0).astype(np.uint8)


def overture(theme, kind, box, cols, extra):
    s3 = fs.S3FileSystem(anonymous=True, region="us-west-2")
    d = ds.dataset(f"overturemaps-us-west-2/release/{OVERTURE}/theme={theme}/type={kind}/", filesystem=s3, format="parquet")
    w, s, e, n = box
    f = (ds.field("bbox", "xmin") < e) & (ds.field("bbox", "xmax") > w) & (ds.field("bbox", "ymin") < n) & (ds.field("bbox", "ymax") > s) & extra
    return d.to_table(columns=cols, filter=f).to_pylist()


def lines(wkb):
    """LineStrings out of well-known binary."""
    kind = struct.unpack_from("<I", wkb, 1)[0]
    if kind == 2:
        n = struct.unpack_from("<I", wkb, 5)[0]
        v = struct.unpack_from(f"<{2 * n}d", wkb, 9)
        return [list(zip(v[::2], v[1::2]))]
    return []


def join(parts):
    """Tie pieces together end to end where exactly two of them meet."""
    parts = [list(p) for p in parts]
    ends = {}
    for i, p in enumerate(parts):
        for q in (p[0], p[-1]):
            ends.setdefault((round(q[0], 5), round(q[1], 5)), []).append(i)
    where = list(range(len(parts)))

    def find(i):
        while where[i] != i:
            i = where[i]
        return i

    key = lambda q: (round(q[0], 5), round(q[1], 5))
    for k, who in ends.items():
        if len(who) != 2:
            continue
        i, j = find(who[0]), find(who[1])
        if i == j:
            continue
        a, b = parts[i], parts[j]
        if key(a[0]) == k:
            a = a[::-1]
        if key(b[-1]) == k:
            b = b[::-1]
        if key(a[-1]) != k or key(b[0]) != k:
            continue
        parts[i], parts[j], where[j] = a + b[1:], None, i
    return [p for p in parts if p]


def simplify(p, tol):
    """Drop points that hardly bend the line (Douglas-Peucker)."""
    if len(p) < 3:
        return p
    (ax, ay), (bx, by) = p[0], p[-1]
    length = math.hypot(bx - ax, by - ay)
    off = [abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / length if length > 1e-9 else math.hypot(x - ax, y - ay) for x, y in p[1:-1]]
    k = max(range(len(off)), key=off.__getitem__)
    return [p[0], p[-1]] if off[k] < tol else simplify(p[:k + 2], tol)[:-1] + simplify(p[k + 1:], tol)


def build(name):
    front = json.load(open(f"{ROOT}/fronts/{name}.json"))
    r = front["region"]
    w, s, e, n = r["west"], r["south"], r["east"], r["north"]
    per_lon = 111.32 * math.cos(math.radians((s + n) / 2))
    wide, high = (e - w) * per_lon, (n - s) * 111.32
    rows = round(COLS * high / wide)
    lons, lats = w + (np.arange(COLS) + 0.5) * (e - w) / COLS, n - (np.arange(rows) + 0.5) * (n - s) / rows
    to_km = lambda p: ((p[0] - w) * per_lon, (n - p[1]) * 111.32)
    tol = wide / 700

    def tidy(parts, least):
        out = []
        for p in join(parts):
            q = [to_km(x) for x in p]
            if sum(math.dist(a, b) for a, b in zip(q, q[1:])) < least:
                continue
            q = simplify(q, tol)
            if any(-2 < x < wide + 2 and -2 < y < high + 2 for x, y in q):
                out.append([[round(x, 2), round(y, 2)] for x, y in q])
        return out

    water = overture("base", "water", (w, s, e, n), ["names", "subtype", "geometry"], ds.field("subtype").isin(["river", "canal"]))
    named = {}
    for x in water:
        nm = (x["names"] or {}).get("primary")
        if nm:
            named.setdefault(nm, []).extend(lines(x["geometry"]))
    listed = r.get("rivers", [])
    if not listed:
        print("  rivers here:", ", ".join(named))
    rivers = [{"name": x["name"], "big": x.get("big", False), "paths": tidy([l for nm in x["of"] for l in named.get(nm, [])], wide / 60)} for x in listed]
    roads = []
    for big, classes in ((True, ["trunk", "primary"]), (False, ["secondary"] if r.get("minorRoads", True) else [])):
        if not classes:
            continue
        got = overture("transportation", "segment", (w, s, e, n), ["class", "geometry"], (ds.field("subtype") == "road") & ds.field("class").isin(classes))
        ps = tidy([l for x in got for l in lines(x["geometry"])], wide / 50)
        roads += [{"big": big, "path": p} for p in ps]
    h, c = heights(lats, lons), cover(w, s, e, n, COLS, rows)
    b64 = lambda a: base64.b64encode(a.tobytes()).decode()
    out = {"id": name, "km": [round(wide, 2), round(high, 2)], "cols": COLS, "rows": rows, "heights": b64(np.round(h).astype("<i2")), "cover": b64(c), "rivers": rivers, "roads": roads,
           "credit": "Heights: Terrain Tiles (Mapzen). Woods and towns: ESA WorldCover 2021. Rivers and roads: Overture Maps, © OpenStreetMap contributors."}
    os.makedirs(f"{ROOT}/regions", exist_ok=True)
    with open(f"{ROOT}/regions/{name}.json", "w") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(name, f"{wide:.0f} x {high:.0f} km, {COLS} x {rows} dots, heights {h.min():.0f} to {h.max():.0f} m, {len(roads)} roads,", os.path.getsize(f"{ROOT}/regions/{name}.json") // 1024, "KB")
    print("  rivers:", ", ".join(f"{x['name']} ({len(x['paths'])} pieces)" for x in rivers))
    print("  ground:", {k: f"{(c == i).mean():.0%}" for i, k in enumerate(["open", "wood", "town", "water", "marsh", "bare"])})


for name in sys.argv[1:]:
    build(name)
