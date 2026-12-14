#!/usr/bin/env python3
"""Hill heights for the offline paper-hills map (F1 look, Chu 12/14).

Run on a computer after cut.mjs (it rewrites site/offline/tracks.json, so run this again after it):
    python3 tools/offline-tiles/elev.py
For every track, takes its saved map pieces at zoom 6-12 and downloads the same pieces of height data
(AWS Terrain Tiles, "terrarium" format, free, no key: https://registry.opendata.aws/terrain-tiles/), saved as
lossless WebP (heights are read from the exact colours, so it must stay lossless):
    site/offline/elev/{z}/{x}/{y}.webp
and adds to site/offline/tracks.json, per track: "elev": [the pieces], "elevBytes": their size.
Needs cwebp (brew install webp).
"""
import datetime, json, os, subprocess, sys, tempfile, urllib.request

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
INDEX = os.path.join(ROOT, "site", "offline", "tracks.json")
OUT = os.path.join(ROOT, "site", "offline", "elev")
SRC = "https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{}.png"
MAXZ = 12  # f1map.js reads heights at zoom 12 at most (smoother paper layers)


def main():
    idx = json.load(open(INDEX))
    need = {}
    for tid, t in idx["tracks"].items():
        t["elev"] = sorted(k for k in t["tiles"] if int(k.split("/")[0]) <= MAXZ)
        for k in t["elev"]:
            need[k] = None
    with tempfile.TemporaryDirectory() as tmp:
        for n, k in enumerate(sorted(need), 1):
            dst = os.path.join(OUT, k + ".webp")
            if not os.path.exists(dst):
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                png = os.path.join(tmp, "t.png")
                with urllib.request.urlopen(SRC.format(k), timeout=30) as r, open(png, "wb") as f:
                    f.write(r.read())
                subprocess.run(["cwebp", "-quiet", "-lossless", "-exact", "-z", "9", png, "-o", dst], check=True)
            need[k] = os.path.getsize(dst)
            if n % 20 == 0:
                print(f"{n}/{len(need)}", file=sys.stderr)
    for t in idx["tracks"].values():
        t["elevBytes"] = sum(need[k] for k in t["elev"])
    # drop height pieces no track uses any more
    for d, _, files in os.walk(OUT):
        for f in files:
            k = os.path.relpath(os.path.join(d, f), OUT)[:-5]
            if k not in need:
                os.remove(os.path.join(d, f))
    # a new date: phones that saved a track before show "A newer map is out" and fetch the heights too
    idx["made"] = datetime.date.today().isoformat()
    with open(INDEX, "w") as f:
        json.dump(idx, f, separators=(",", ":"))
    print(f"{len(need)} height pieces, {sum(need.values()) // 1024} KB")


if __name__ == "__main__":
    main()
