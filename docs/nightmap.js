// 🌙 Night map (Chu 31 Dec, ChatGPT's night design): the street map's ready-made pictures are repainted piece by piece on the
// phone: dark forest, light tan roads, light names with a dark edge. The day map is never touched. If a piece can't be
// repainted (the browser says no), that piece falls back to a CSS filter.
(function () {
  // day colour on the map → night colour (palette from ChatGPT's night screens)
  const A = [
    ["f2efe9", "2c4642"], ["add19e", "18302b"], ["cdebb0", "203a34"], ["eef0d5", "2a443e"], ["c8facc", "213c36"], ["d5e8eb", "2b4450"],
    ["e0dfdf", "30474a"], ["f1f1f1", "30474a"], ["d9d0c9", "42585a"], ["c4b6ab", "5a6e6c"], ["aad3df", "28506a"], ["b5d0d0", "28506a"], ["a4c9d6", "28506a"],
    ["ffffff", "a9a892"], ["fefefe", "a9a892"], ["f7fabf", "c4bd98"], ["ffff90", "c4bd98"], ["fcd6a4", "c8b88e"], ["f9b29c", "ccb18a"], ["e892a2", "cdae8c"], ["fdc070", "c8b88e"], ["e46d71", "cdae8c"],
    ["9bbf8d", "3a5a50"], ["89b17c", "3a5a50"], ["6fae6a", "527a6c"], ["8dc56c", "527a6c"], ["55965b", "5d8576"], ["b0a07a", "a39a7c"], ["996600", "b0a585"], ["ac8327", "b0a585"], ["c39a4f", "b0a585"],
    ["bbbbbb", "4a605e"], ["a0a0a0", "546a67"], ["cfa0b8", "5b6d74"],
  ].map(p => p.map(h => [1, 3, 5].map(i => parseInt(h.slice(i - 1, i + 1), 16))));
  const TEXT = [240, 235, 214], EDGE = [25, 46, 42], seen = new Map();
  const near = c => {
    let v = seen.get(c); if (v !== undefined) return v;
    const r = c & 255, g = c >> 8 & 255, b = c >> 16 & 255; let R = 0, G = 0, B = 0, W = 0;
    for (const [d, n] of A) {
      const x = r - d[0], y = g - d[1], z = b - d[2], q = 1 / (1 + (x * x * .9 + y * y * 1.2 + z * z * .9)) ** 2;
      R += n[0] * q; G += n[1] * q; B += n[2] * q; W += q;
    }
    v = Math.round(R / W) | Math.round(G / W) << 8 | Math.round(B / W) << 16 | 0xff000000;
    if (seen.size > 60000) seen.clear();
    seen.set(c, v); return v;
  };
  // im = a map piece that may be read; gives back a canvas in night colours
  function paint(im, cv = document.createElement("canvas")) {
    const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height; cv.width = w; cv.height = h;
    const g = cv.getContext("2d", { willReadFrequently: true }); g.drawImage(im, 0, 0);
    const D = g.getImageData(0, 0, w, h), p = new Uint32Array(D.data.buffer), n = p.length, lum = new Uint8Array(n), ink = new Uint8Array(n);
    let pc = -1, pl = 0;
    for (let i = 0; i < n; i++) { const c = p[i]; if (c !== pc) { pc = c; pl = ((c & 255) * 77 + (c >> 8 & 255) * 150 + (c >> 16 & 255) * 29) >> 8; } lum[i] = pl; }
    // words and signs = the really dark dots; everything within 2 dots of them becomes light on a dark edge
    for (let i = 0; i < n; i++) if (lum[i] < 122) {
      const x = i % w, y = i / w | 0;
      for (let dy = -2; dy <= 2; dy++) { const Y = y + dy; if (Y < 0 || Y >= h) continue; for (let dx = -2; dx <= 2; dx++) { const X = x + dx; if (X >= 0 && X < w) ink[Y * w + X] = 1; } }
    }
    let lc = -1, lv = 0;
    for (let i = 0; i < n; i++) {
      const c = p[i];
      if (ink[i]) {
        const t = Math.max(0, Math.min(1, (190 - lum[i]) / 120)), u = 1 - t, r = c & 255, gg = c >> 8 & 255, b = c >> 16 & 255, m = (r + gg + b) / 3;
        const f = k => Math.max(0, Math.min(255, Math.round(TEXT[k] * t + EDGE[k] * u + ([r, gg, b][k] - m) * .35 * t)));  // a hint of the word's own colour (parks green, rivers blue)
        p[i] = f(0) | f(1) << 8 | f(2) << 16 | 0xff000000;
      } else { if (c !== lc) { lc = c; lv = near(c); } p[i] = lv; }
    }
    g.putImageData(D, 0, 0); return cv;
  }
  const FALLBACK = "invert(1) hue-rotate(180deg) grayscale(.55) sepia(.2) brightness(.92) contrast(.92)";
  const isNight = () => (h => h.classList.contains("night") && (h.classList.contains("f1lay") || !!h.dataset.p))(document.documentElement);
  // makes a street-map layer paint itself for the night, and change in place when night comes or goes.
  // At night a piece is a canvas (painted straight on it: quicker than making a new picture file); by day a plain picture, as always.
  function attach(layer) {
    const day = layer.createTile, drop = t => { if (t.cnxBlob) { URL.revokeObjectURL(t.cnxBlob); t.cnxBlob = null; } };
    const fill = (t, url, ok, bad, cors = true) => {
      const run = t.cnxRun = (t.cnxRun || 0) + 1, im = new Image(), dark = isNight(); if (cors) im.crossOrigin = "anonymous"; t.cnxIm = im;
      im.onload = () => {
        if (t.cnxRun !== run) return;
        const plain = () => { t.width = im.naturalWidth; t.height = im.naturalHeight; t.getContext("2d").drawImage(im, 0, 0); };
        t.style.filter = "";
        if (!dark) plain(); else try { if (!cors) throw 0; paint(im, t); } catch (e) { plain(); t.style.filter = FALLBACK; }
        ok();
      };
      im.onerror = () => { if (t.cnxRun !== run) return; if (cors) fill(t, url, ok, bad, false); else bad(); };
      im.src = url;
    };
    layer.createTile = function (coords, done) {
      if (!isNight()) return day.call(this, coords, done);
      const t = document.createElement("canvas"); t.width = t.height = 256;
      fill(t, this.getTileUrl(coords), () => done(null, t), () => done(new Error("map piece"), t));
      return t;
    };
    const EMPTY = "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
    // a piece no longer needed (zoomed on): stop its download too, or it holds up the pieces that are needed
    layer.on("tileunload tileabort", e => { const t = e.tile; t.cnxRun = (t.cnxRun || 0) + 1; drop(t); if (t.cnxIm) { t.cnxIm.src = EMPTY; t.cnxIm = null; } });
    addEventListener("cnxnight", () => {
      for (const k in layer._tiles || {}) {
        const { el, coords } = layer._tiles[k], url = layer.getTileUrl(coords), no = () => {};
        if (el.getContext) { fill(el, url, no, no); continue; }
        if (!isNight()) { el.cnxRun = (el.cnxRun || 0) + 1; el.style.filter = ""; el.src = url; drop(el); continue; }
        const c = document.createElement("canvas"), run = el.cnxRun = (el.cnxRun || 0) + 1;   // a day piece already on the screen
        fill(c, url, () => {
          if (el.cnxRun !== run || !isNight()) return;
          if (c.style.filter) { el.style.filter = FALLBACK; return; }
          c.toBlob(b => { if (el.cnxRun !== run) return; drop(el); el.src = el.cnxBlob = URL.createObjectURL(b); });
        }, no);
      }
    });
  }
  window.CnxNightMap = { attach, paint };
})();
