#!/usr/bin/env python3
"""Side trails at every split, for ▶ Navigate (Chu 12/8: "when the tracks split 2 or 3-way, show those ways; where I
should go is blue, the ways I'm not supposed to go stay dotted" — at every split, not only where we turn).

Every dirt track and path on the offline map (OpenStreetMap, site/offline/tiles, zoom 15) within KEEP_M of a track's
line, minus the parts that ARE the track (closer than ON_M: drawn under the blue line anyway). Each piece that leaves
the track keeps one point on it, so the dots reach the split. Roads are left out: the map already draws them solid.

Run on a computer after build.py (it reads docs/data/tracks.json) and after the offline map is cut:
    python3 tools/sidetrails.py
Writes site/offline/side/<id>.json: {"sig": "...", "w": [[[lat, lon], ...], ...]} (one file per track, loaded by
Navigate only). build.py marks t["side"] = true when the file belongs to the track's current line.
"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from turns import read_lines, tile_of, to_ll, sig, Z, TILES, ROOT

OUT = os.path.join(ROOT, "site", "offline", "side")
KEEP_M = 150   # trails this close to the track are drawn
ON_M = 25      # closer than this = the track itself (GPS lines sit up to ~20 m off the mapped trail)
STEP_M = 8     # trails are checked every 8 m
MIN_M = 25     # pieces shorter than this are left out (crumbs at tile edges)
TRAIL = {"track", "path", "bridleway"}   # not footway/cycleway: town pavements and bike lanes along roads

KX = lambda lat: 111320 * math.cos(math.radians(lat))
KY = 110540
CELL = 0.002   # ~200 m grid for finding the track's segments near a point

def seg_index(line):
    grid = {}
    for i in range(len(line) - 1):
        a, b = line[i], line[i + 1]
        for la in range(int(min(a[0], b[0]) / CELL) - 1, int(max(a[0], b[0]) / CELL) + 2):
            for lo in range(int(min(a[1], b[1]) / CELL) - 1, int(max(a[1], b[1]) / CELL) + 2):
                grid.setdefault((la, lo), []).append(i)
    return grid

def dist_to(line, grid, p):
    best = 1e9; kx = KX(p[0])
    for i in grid.get((int(p[0] / CELL), int(p[1] / CELL)), ()):
        a, b = line[i], line[i + 1]
        x1, y1 = (a[1] - p[1]) * kx, (a[0] - p[0]) * KY
        x2, y2 = (b[1] - p[1]) * kx, (b[0] - p[0]) * KY
        dx, dy = x2 - x1, y2 - y1; s = dx * dx + dy * dy
        f = max(0, min(1, (-x1 * dx - y1 * dy) / s)) if s else 0
        best = min(best, math.hypot(x1 + f * dx, y1 + f * dy))
    return best

def clip(x1, y1, x2, y2, ext):
    """The part of a segment inside the tile square 0..ext (Liang-Barsky), or None."""
    t0, t1, dx, dy = 0.0, 1.0, x2 - x1, y2 - y1
    for p, q in ((-dx, x1), (dx, ext - x1), (-dy, y1), (dy, ext - y1)):
        if p == 0:
            if q < 0: return None
        else:
            r = q / p
            if p < 0: t0 = max(t0, r)
            else: t1 = min(t1, r)
            if t0 > t1: return None
    return (x1 + t0 * dx, y1 + t0 * dy), (x1 + t1 * dx, y1 + t1 * dy)

_tiles = {}
def trails_in(k):
    """Trail lines of one tile, cut to the tile's own square (tiles overlap a little at the edges)."""
    if k in _tiles: return _tiles[k]
    p = os.path.join(TILES, str(Z), str(k[0]), f"{k[1]}.mvt"); got = []
    if os.path.exists(p):
        feats, ext = read_lines(p)
        for props, ls in feats:
            if props.get("kind") != "path" or props.get("kind_detail") not in TRAIL: continue
            for l in ls:
                # cut every segment to the square (a long straight trail can have both ends in the overlap strip)
                cur = []
                for (x1, y1), (x2, y2) in zip(l, l[1:]):
                    seg = clip(x1, y1, x2, y2, ext)
                    if not seg:
                        if len(cur) > 1: got.append(cur)
                        cur = []; continue
                    a, b = to_ll(k[0], k[1], *seg[0], ext), to_ll(k[0], k[1], *seg[1], ext)
                    if cur and cur[-1] != a:
                        if len(cur) > 1: got.append(cur)
                        cur = []
                    if not cur: cur.append(a)
                    cur.append(b)
                if len(cur) > 1: got.append(cur)
    _tiles[k] = got
    return got

def densify(l):
    out = [l[0]]
    for a, b in zip(l, l[1:]):
        d = math.hypot((b[1] - a[1]) * KX(a[0]), (b[0] - a[0]) * KY)
        n = max(1, int(d / STEP_M))
        out += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(1, n + 1)]
    return out

def length(l): return sum(math.hypot((b[1] - a[1]) * KX(a[0]), (b[0] - a[0]) * KY) for a, b in zip(l, l[1:]))

def simplify(l, tol=2.0):
    """Douglas-Peucker in metres."""
    if len(l) < 3: return l
    keep = [False] * len(l); keep[0] = keep[-1] = True; stack = [(0, len(l) - 1)]
    while stack:
        i, j = stack.pop(); a, b = l[i], l[j]; kx = KX(a[0])
        bx, by = (b[1] - a[1]) * kx, (b[0] - a[0]) * KY; s = bx * bx + by * by
        far, fk = 0, -1
        for k in range(i + 1, j):
            px, py = (l[k][1] - a[1]) * kx, (l[k][0] - a[0]) * KY
            f = max(0, min(1, (px * bx + py * by) / s)) if s else 0
            d = math.hypot(px - f * bx, py - f * by)
            if d > far: far, fk = d, k
        if far > tol: keep[fk] = True; stack += [(i, fk), (fk, j)]
    return [p for p, k in zip(l, keep) if k]

def side_for(t):
    line = [tuple(p) for p in t["line"]]; grid = seg_index(line)
    tiles = set()
    for p in line:
        fx, fy = tile_of(*p)
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1): tiles.add((int(fx) + dx, int(fy) + dy))
    pieces = []
    for k in sorted(tiles):
        for l in trails_in(k):
            pts = densify(l); d = [dist_to(line, grid, p) for p in pts]
            n, j = len(pts), 0
            while j < n:
                if not ON_M <= d[j] <= KEEP_M: j += 1; continue
                s = e = j
                while e + 1 < n and ON_M <= d[e + 1] <= KEEP_M: e += 1
                j = e + 1
                # where the trail leaves (or meets) the track: carry the dots on down to the split itself, so they
                # touch the blue line (walk towards the track while it gets closer)
                while s > 0 and d[s - 1] < ON_M and d[s - 1] <= d[s]: s -= 1
                while e + 1 < n and d[e + 1] < ON_M and d[e + 1] <= d[e]: e += 1
                pc = pts[s:e + 1]
                if len(pc) > 1 and length(pc) >= MIN_M: pieces.append(pc)
    return [[[round(a, 5), round(b, 5)] for a, b in simplify(pc)] for pc in pieces]

def main():
    data = json.load(open(os.path.join(ROOT, "docs", "data", "tracks.json")))
    os.makedirs(OUT, exist_ok=True)
    for t in data["tracks"]:
        w = side_for(t)
        path = os.path.join(OUT, f'{t["id"]}.json')
        json.dump({"sig": sig(t), "w": w}, open(path, "w"), separators=(",", ":"))
        print(f'{t["id"]} {t["name"][:32]:32s} {len(w):4d} side trails  {sum(map(length, w)) / 1000:6.1f} km  '
              f'{os.path.getsize(path) / 1024:5.0f} KB')

if __name__ == "__main__":
    main()
