"""Big lakes and reservoirs for the paper map (site/areas/water.geojson).

The offline map pieces miss some big water surfaces (Mae Kuang Udom Thara reservoir shows only edge bits), so the
map draws these on top. Input: an Overpass JSON (out geom) of water=reservoir|lake and landuse=reservoir around
Chiang Mai. Keeps water bigger than MIN_KM2, simplified to ~20 m, coordinates to 5 decimals.
Usage: python3 tools/water/make_water.py overpass.json site/areas/water.geojson
"""
import json, math, sys

MIN_KM2, TOL_M = 0.25, 20

def km2(ring):
    lat0 = math.radians(sum(p[1] for p in ring) / len(ring))
    kx, ky = 111.32 * math.cos(lat0), 110.57
    a = sum(ring[i][0] * ring[i - 1][1] - ring[i - 1][0] * ring[i][1] for i in range(len(ring)))
    return abs(a) / 2 * kx * ky

def simplify(pts, tol):
    if len(pts) < 4: return pts
    lat0 = math.radians(pts[0][1]); kx, ky = 111320 * math.cos(lat0), 110570
    P = [(x * kx, y * ky) for x, y in pts]
    keep = [False] * len(P); keep[0] = keep[-1] = True; stack = [(0, len(P) - 1)]
    while stack:
        a, b = stack.pop(); (x1, y1), (x2, y2) = P[a], P[b]; dx, dy = x2 - x1, y2 - y1; L = math.hypot(dx, dy) or 1e-9
        best, bi = 0, None
        for i in range(a + 1, b):
            d = abs(dy * P[i][0] - dx * P[i][1] + x2 * y1 - y2 * x1) / L
            if d > best: best, bi = d, i
        if bi is not None and best > tol: keep[bi] = True; stack += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]

def stitch(ways):
    ways = [list(w) for w in ways if len(w) > 1]; rings = []
    while ways:
        r = ways.pop(0)
        while r[0] != r[-1]:
            for i, w in enumerate(ways):
                if w[0] == r[-1]: r += w[1:]; ways.pop(i); break
                if w[-1] == r[-1]: r += w[::-1][1:]; ways.pop(i); break
            else: break
        if r[0] == r[-1] and len(r) >= 4: rings.append(r)
    return rings

src, out = sys.argv[1], sys.argv[2]
polys = []
for e in json.load(open(src))["elements"]:
    if e["type"] == "way" and "geometry" in e:
        g = [(p["lon"], p["lat"]) for p in e["geometry"]]
        if g[0] == g[-1]: polys.append(([g], []))
    elif e["type"] == "relation":
        outer = stitch([[(p["lon"], p["lat"]) for p in m.get("geometry", [])] for m in e.get("members", []) if m.get("role") == "outer"])
        inner = stitch([[(p["lon"], p["lat"]) for p in m.get("geometry", [])] for m in e.get("members", []) if m.get("role") == "inner"])
        if outer: polys.append((outer, inner))
feats = []
for outer, inner in polys:
    for o in outer:
        if km2(o) < MIN_KM2: continue
        holes = [h for h in inner if km2(h) > 0.01]
        # a closed ring: simplify its two halves (the end points are the same, so one line from start to end has no length)
        half = lambda r: simplify(r[:len(r) // 2 + 1], TOL_M) + simplify(r[len(r) // 2:], TOL_M)[1:]
        rnd = lambda r: [[round(x, 5), round(y, 5)] for x, y in half(r)]
        feats.append({"type": "Feature", "properties": {}, "geometry": {"type": "Polygon", "coordinates": [rnd(o)] + [rnd(h) for h in holes]}})
json.dump({"type": "FeatureCollection", "features": feats}, open(out, "w"), separators=(",", ":"))
print(len(feats), "water areas")
