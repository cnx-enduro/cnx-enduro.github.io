#!/usr/bin/env python3
"""Night look for F2 (Chu 31 Dec 2026, designed by ChatGPT from the day screens: research "Design Night Mode Screens").

Every colour in the day style sheets gets a night partner, so day and night can never drift apart:
  style.css + f1*.css           -> site/f2-night.css        (home, track page, Navigate, rides)
  the pages' own <style> + paper-pages.css + f1-pages.css -> site/f2-night-pages.css   (Rules, Levels, guides, Share ...)
Each day rule is copied with html.night in front, only its colour lines, in the same order. What a colour becomes depends on
what it does: a cream card goes dark, cream words stay cream. site/f2-night-extra.css (hand written) is added at the end.
build.py runs this.
"""
import colorsys
import glob
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(ROOT, "site")

# ChatGPT's night palette
PAGE, CARD, EDGE, INK, INK2 = "#101c1c", "#1c302f", "#49635a", "#f0ebd6", "#b7c8be"
GREEN, BTN, AMBER, YELLOW, RED, ORANGE, GREY, GLOW = "#24543f", "#203a33", "#654716", "#eac45c", "#c93832", "#ff962f", "#384442", "#79bd89"

COLOURISH = re.compile(r"^(color|background.*|border(?!-(radius|collapse|spacing|image)|-(top|bottom)-(left|right)-radius).*|box-shadow|text-shadow|fill|stroke|outline(-color)?|filter|"
                       r"-webkit-text-(stroke|fill).*|-webkit-background-clip|text-decoration.*|accent-color|caret-color|color-scheme|--.*)$")
TOKEN = re.compile(r"#[0-9a-fA-F]{3,8}\b|rgba?\([^()]*\)|\b(?:white|black)\b", re.I)


def parse(tok):
    t = tok.lower()
    if t == "white":
        return 255, 255, 255, 1.0
    if t == "black":
        return 0, 0, 0, 1.0
    if t[0] == "#":
        h = t[1:]
        if len(h) in (3, 4):
            h = "".join(c * 2 for c in h)
        if len(h) not in (6, 8):
            return None
        return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), (int(h[6:8], 16) / 255 if len(h) == 8 else 1.0)
    n = re.findall(r"[\d.]+%?", t)
    if len(n) < 3 or any("%" in x for x in n[:3]):
        return None
    a = 1.0 if len(n) < 4 else (float(n[3][:-1]) / 100 if n[3].endswith("%") else float(n[3]))
    return float(n[0]), float(n[1]), float(n[2]), a


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def mix(a, b, t):
    A, B = rgb(a), rgb(b)
    return "#%02x%02x%02x" % tuple(round(A[i] + (B[i] - A[i]) * max(0, min(1, t))) for i in range(3))


def out(h, a):
    if a >= 0.995:
        return h
    r, g, b = rgb(h)
    return f"rgba({r},{g},{b},{a:.3g})"


def dim(c, k):
    return "#%02x%02x%02x" % tuple(round(max(0, min(255, v * k))) for v in c[:3])


def night(tok, role):
    c = parse(tok)
    if not c:
        return tok
    r, g, b, a = c
    if a == 0:
        return tok
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    h *= 360
    chroma = (max(r, g, b) - min(r, g, b)) / 255
    cream = l > .72 and (chroma < .13 or (25 <= h <= 72 and chroma < (.32 if h > 50 else .36) and not (chroma > .3 and l < .8)))
    mint = l > .72 and 73 <= h <= 190 and not cream or (l > .8 and 80 <= h <= 175 and chroma >= .05)
    grey = chroma < .1 and not cream
    warm = 28 <= h < 66 and chroma >= .3
    greenish = 66 <= h < 185 and not mint
    red = (h < 16 or h > 335) and chroma >= .25
    orange = 16 <= h < 28 and chroma >= .3 or (28 <= h < 36 and chroma > .8)

    if role == "ink":
        if l < .35 and (greenish or grey or chroma < .25):
            return out(INK if l < .22 or a < 1 else mix(INK2, INK, .35), a)
        if cream or mint or l > .86:
            return out(INK, a)
        if red:
            return out("#ff9a8c" if l < .62 else "#ffb3a6", a)
        if orange or warm:
            return out(YELLOW if l < .6 or warm else ORANGE, a)
        if greenish:
            return out("#a5d8ae" if chroma > .3 else INK2, a)
        if 240 <= h <= 335:
            return out("#cdb4f8", a)
        if 185 <= h < 240 and chroma > .2:
            return out("#9cc4ef", a)
        return out(INK2, a)

    if role == "ground":
        if mint and not cream:
            return out(PAGE if l > .8 else mix(PAGE, CARD, .7), a if a > .5 else a * .5)
        if cream:
            if a < .5:
                return out(INK, a * .22)                       # a light veil: hardly any at night
            return out(mix("#182a29", "#223936", (l - .78) / .2), a)
        if grey:
            if l < .12:
                return out("#0a1212", a) if a > .9 else out("#000000", a)
            return out(GREY if l > .35 else "#263432", a)
        if red:
            return out(RED if l > .36 else "#7d2522", a)
        if orange:
            return out(dim(c, .86), a)
        if warm:
            return out(mix("#5a3f14", "#6f4f1a", (l - .4) / .4) if l > .35 else "#4a3413", a)
        if greenish:
            if l > .45:
                return out("#3c7350" if chroma > .35 else "#2b4a42", a)
            return out(mix("#1b4030", "#2b6249", (l - .12) / .3), a if a > .5 else a)
        return out(dim(c, .82), a)                             # blue, purple: a touch darker

    if role == "edge":
        if red:
            return out("#e0594f", a)
        if orange or warm and l < .75:
            return out("#b98a35", a)
        if greenish and .3 < l and chroma > .4:
            return out(GLOW, a)
        if 185 <= h <= 335 and chroma > .25:
            return out(dim(c, .95) if l > .45 else "#8f78c4", a)
        return out(EDGE, a if a > .5 else min(1, a * 1.6))

    if role == "shade":                                        # shadows
        if l > .72 and not (chroma > .5 and not cream):
            return out("#0a1413", a)                           # the paper's light under-edge: dark at night
        if greenish and chroma > .45 and l > .4:
            return out(GLOW, a * .55 if a > .5 else a)
        if a < 1:
            return f"rgba(0,0,0,{min(.7, a * 1.7):.3g})" if l < .5 else out(EDGE, a)
        return "#0a1413" if l < .72 and not (chroma > .45 and l > .4) else dim(c, .7)
    if role == "icon":                                         # drawings inside url("data:image/svg...")
        if l < .3 and (greenish or grey):
            return out(INK, a)
        if cream:
            return out(CARD, a)
        if greenish and l < .45:
            return out("#8fc79c", a)
        return tok
    return tok


def role_of(prop):
    if prop.startswith("background"):
        return "ground"
    if prop in ("color", "fill", "stroke", "accent-color", "caret-color") or prop.startswith(("text-decoration", "-webkit-text")):
        return "ink"
    if prop.startswith(("border", "outline")):
        return "edge"
    return "shade"


VAR_ROLE = [(re.compile(p), r) for p, r in [
    (r"^--(f1-|nv-)?(ink|text|muted|deep|fg|accent|link).*", "ink"), (r".*(shadow|glow).*", "shade"), (r".*(line|edge|border).*", "edge"), (r".*", "ground")]]
VARS = {}


BASE = [""]                                                    # the folder the style sheet being read lives in
HILL = {"#a9dc86": "#255a52", "#8ccb58": "#2a6552", "#7cc243": "#276049", "#5fae45": "#22563f", "#3e8f43": "#1b4a3b", "#2f8a41": "#1a4436", "#f6e7bf": "#b8ae90", "#0d3a1c": "#000000"}


def night_file(path):
    """the night twin of a picture, if there is one: site/img/f1/night/... (tools/night-pics)"""
    rel = os.path.normpath(os.path.join(BASE[0], path))
    twin = None
    if rel.startswith("img/f1/"):
        twin = "img/f1/night/" + rel[7:]
    elif rel.startswith("difficulty/f1/"):
        twin = "img/f1/night/levels/" + rel[14:]
    return twin if twin and os.path.exists(os.path.join(SITE, twin)) else rel


def night_svgs():
    os.makedirs(os.path.join(SITE, "img/f1/night"), exist_ok=True)
    for f in ("header-hills.svg", "header-hills-wide.svg"):
        s = read("img/f1/" + f)
        for a, b in HILL.items():
            s = s.replace(a, b)
        open(os.path.join(SITE, "img/f1/night", f), "w", encoding="utf-8").write(s.replace('flood-opacity=".28"', 'flood-opacity=".5"'))


def pictures():
    """<img> pictures swap by their address, so a page needs no change"""
    res = []
    for d, _, fs in os.walk(os.path.join(SITE, "img/f1/night")):
        for f in fs:
            rel = os.path.relpath(os.path.join(d, f), os.path.join(SITE, "img/f1/night"))
            if f.endswith(".webp"):
                day = "f1/" + rel[7:] if rel.startswith("levels/") else "img/f1/" + rel
                res.append((day, f'html.night img[src$="{day}"]{{content:url("img/f1/night/{rel}")}}'))
    return [r for _, r in sorted(res)]


def convert_value(prop, val, role=None):
    if role is None:
        role = role_of(prop)
    # the drawings inside a rule keep their shape, their dark ink turns cream
    parts = re.split(r'(url\("[^"]*"\)|url\([^)]*\))', val)
    res = []
    for p in parts:
        if p.startswith("url("):
            if "data:image/svg" in p and "mask" not in prop:
                p = re.sub(r"%23([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b", lambda m: "%23" + night("#" + m.group(1), "icon")[1:] if night("#" + m.group(1), "icon")[0] == "#" else m.group(0), p)
            elif "data:" not in p:
                p = f'url("{night_file(p[4:-1].strip(chr(34) + chr(39)))}")'
            res.append(p)
            continue
        p = re.sub(r"var\((--[\w-]+)\)", lambda m: night(VARS[m.group(1)], role) if m.group(1) in VARS else m.group(0), p)
        res.append(TOKEN.sub(lambda m: night(m.group(0), role), p))
    new = "".join(res)
    if prop == "box-shadow" and "none" not in val:
        # paper with an under-edge (0 2px 0 cream or green): at night a thin lighter rim shows where the paper ends
        layers = re.split(r",(?![^(]*\))", val)
        for la in layers:
            m = re.match(r"^\s*0(?:px)?\s+(-?[\d.]+)px\s+0(?:px)?\s+(?:0(?:px)?\s+)?(#\w+|rgba?\([^)]*\)|var\([^)]*\))", la)
            if m and "inset" not in la:
                imp = " !important" if "!important" in new else ""
                new = "inset 0 0 0 1.2px " + EDGE + ", " + new.replace("!important", "").strip() + imp
                break
    return new


def decls(body):
    """split on ; but not inside quotes or brackets"""
    res, cur, depth, q = [], "", 0, ""
    for ch in body:
        if q:
            if ch == q:
                q = ""
        elif ch in "\"'":
            q = ch
        elif ch == "(":
            depth += 1
        elif ch == ")":
            depth -= 1
        if ch == ";" and depth <= 0 and not q:
            res.append(cur); cur = ""
        else:
            cur += ch
    res.append(cur)
    return [d.split(":", 1) for d in res if ":" in d]


def split_top(sel):
    res, depth, cur = [], 0, ""
    for ch in sel:
        depth += ch in "([" ; depth -= ch in ")]"
        if ch == "," and depth == 0:
            res.append(cur); cur = ""
        else:
            cur += ch
    return res + [cur]


def night_sel(s):
    s = " ".join(s.split())
    if ".night" in s or not s:
        return None
    if s.startswith("html"):
        return "html.night" + s[4:]
    if s.startswith(":root"):
        return ":root.night" + s[5:]
    if re.match(r"^\*", s):
        return "html.night " + s
    return "html.night " + s


def blocks(css):
    """yield (prelude, body) at the top level, brackets and quotes respected"""
    i, n, start = 0, len(css), 0
    while i < n:
        ch = css[i]
        if ch in "\"'":
            i = css.index(ch, i + 1)
        elif ch == ";" :
            start = i + 1
        elif ch == "{":
            pre, depth, j = css[start:i].strip(), 1, i + 1
            while depth:
                c = css[j]
                if c in "\"'":
                    j = css.index(c, j + 1)
                elif c == "{":
                    depth += 1
                elif c == "}":
                    depth -= 1
                j += 1
            yield pre, css[i + 1:j - 1]
            i = j - 1; start = j
        i += 1


def convert(css):
    res = []
    for pre, body in blocks(css):
        if pre.startswith(("@media", "@supports")):
            if "print" in pre:
                continue
            inner = convert(body)
            if inner:
                res.append(pre + "{" + "".join(inner) + "}")
            continue
        if pre.startswith("@"):
            continue
        sels = [x for x in (night_sel(s) for s in split_top(pre)) if x]
        if not sels:
            continue
        keep, letters = [], bool(re.search(r"background-clip\s*:\s*text", body))   # a gradient seen through letters is ink
        for p, v in decls(body):
            p, v = p.strip().lower(), " ".join(v.split())
            if not COLOURISH.match(p):
                continue
            if p == "color-scheme":
                keep.append("color-scheme:dark"); continue
            if p.startswith("--"):
                if not TOKEN.search(v) or "url(" in v:
                    continue
                role = next(r for rx, r in VAR_ROLE if rx.match(p))
                keep.append(f"{p}:{convert_value(p, v, role)}"); continue
            keep.append(f"{p}:{convert_value(p, v, 'ink' if letters and p.startswith('background') else None)}")
        if "layers-toggle" in pre:                             # the map-type stack is cream in the design
            keep = [re.sub(r"%23(?:[0-9a-f]{6})(?=')", "%23f0ebd6", k) for k in keep]
        if keep:
            res.append(",".join(sels) + "{" + ";".join(keep) + "}")
    return res


def clean(css):
    return re.sub(r"/\*.*?\*/", "", css, flags=re.S)


def read(name):
    return open(os.path.join(SITE, name), encoding="utf-8").read()


def write(name, parts, extra):
    head = "/* GENERATED by tools/night2.py - do not edit by hand. The F2 night look: every day colour's night partner. */\n"
    open(os.path.join(SITE, name), "w", encoding="utf-8").write(head + "\n".join(parts) + "\n" + extra)
    return len(parts)


def every(css):
    for pre, body in blocks(css):
        if pre.startswith("@media") and "print" not in pre:
            yield from every(body)
        else:
            yield pre, body + ";"


def learn(css):
    """named colours (--green ...): the last day value wins, names that point to other names are followed"""
    VARS.clear()
    raw = {}
    roots = " ".join(b for pre, b in every(css) if re.search(r":root|^html|^body\.f1p$", pre))   # page-wide names only
    for m in re.finditer(r"(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8}|var\(--[\w-]+\))\s*(?=[;}]|$)", roots):
        raw[m.group(1)] = m.group(2)
    for k in raw:
        v, n = raw[k], 0
        while v.startswith("var(") and n < 9:
            v, n = raw.get(v[4:-1], ""), n + 1
        if v.startswith("#"):
            VARS[k] = v
    for k in ("--c", "--t", "--h", "--i"):                     # set per card on the page itself
        VARS.pop(k, None)


def main():
    home = ["style.css", "f1.css", "f1-sos.css", "f1-nav.css", "f1-ride.css"]
    learn("\n".join(clean(read(f)) for f in home))
    extra = clean(read("f2-night-extra.css"))
    both, _, rest = extra.partition("@charset \"home\";")
    only, _, rest = rest.partition("@charset \"pages\";")
    night_svgs()
    pics = pictures()
    n1 = write("f2-night.css", [r for f in home for r in convert(clean(read(f)))] + [r for r in pics if "/lay-" in r], both + only)
    # each page has its own <style>: its night copy only counts on that page (body data-p, put there by build.py)
    parts = []
    for f in sorted(glob.glob(os.path.join(SITE, "*", "index.html")) + glob.glob(os.path.join(SITE, "difficulty", "*", "index.html"))):
        page = os.path.relpath(os.path.dirname(f), SITE)
        BASE[0] = page
        page_html = open(f, encoding="utf-8").read()
        css = "\n".join(re.findall(r"<style[^>]*>(.*?)</style>", page_html, flags=re.S))
        learn("\n".join([clean(css)] + [clean(read(n)) for n in ("paper-pages.css", "f1-pages.css") if n in page_html]))
        parts += [r.replace("html.night", f'html.night[data-p="{page}"]').replace(":root.night", f':root.night[data-p="{page}"]') for r in convert(clean(css))]
    BASE[0] = ""
    learn(clean(read("paper-pages.css")) + clean(read("f1-pages.css")))
    for f in ("paper-pages.css", "f1-pages.css"):
        mark = f'[data-css~="{f[:-4]}"]'                       # only on the pages that load this sheet
        parts += [r.replace("html.night", "html.night" + mark).replace(":root.night", ":root.night" + mark) for r in convert(clean(read(f)))]
    parts += [r.replace("html.night", "html.night[data-p]") for r in pics if "/lay-" not in r]
    n2 = write("f2-night-pages.css", parts, both.replace("html.night", "html.night[data-p]") + rest)
    print(f"f2-night.css: {n1} rules, f2-night-pages.css: {n2} rules")


if __name__ == "__main__":
    main()
