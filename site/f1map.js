// F1 "paper hills" map, TEST ONLY (f1-map-test.html; the real map doesn't use this yet).
// Hills: real height data (free AWS Terrarium elevation tiles, no key) cut into height bands, each band painted
// with a paper texture in its shade of green (img/f1/map/tex1-5), lit from the top left: every higher layer
// throws a soft shadow down-right and has a light cut edge, like stacked paper.
// On top: rivers, roads and village names from the saved offline map pieces (offline/tiles), drawn in the
// F1 palette (cream roads with a brown edge, cream name chips).
(function () {
  const PAL = {
    water: "#65BCBA", roadFill: "#FFD579", roadEdge: "#B67924", small: "#FFF1BC", smallEdge: "#C9A96A",
    town: "#ECD7AD", chip: "#FFF2CB", chipEdge: "#BFA86A", chipText: "#073D20",
  };
  const DPR = 2, T = 256 * DPR;                           // drawn at 2x for sharp phones
  const ELEV = "https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png";

  // ---- textures: 5 land shades (low → high) ----
  const texP = Promise.all([1, 2, 3, 4, 5].map(i => new Promise((ok, bad) => {
    const im = new Image(); im.onload = () => {
      const c = document.createElement("canvas"); c.width = im.width; c.height = im.height;
      const g = c.getContext("2d"); g.drawImage(im, 0, 0); ok({ w: im.width, d: g.getImageData(0, 0, im.width, im.height).data });
    }; im.onerror = bad; im.src = `img/f1/map/tex${i}.webp`;
  })));

  // ---- elevation tiles, decoded once ----
  // A track's heights are saved with its offline map (site/offline/elev, tools/offline-tiles/elev.py): read those first
  // (with no signal they come from the phone), anything else straight from AWS. A failed piece is tried again later.
  const cache = new Map();
  const decode = url => fetch(url).then(r => { if (!r.ok) throw 0; return r.blob(); })
    .then(b => { if (!b.size) throw 0; return createImageBitmap(b, { premultiplyAlpha: "none", colorSpaceConversion: "none" }); })
    .then(bm => {
      const c = document.createElement("canvas"); c.width = c.height = 256;
      const g = c.getContext("2d", { willReadFrequently: true }); g.drawImage(bm, 0, 0);
      const d = g.getImageData(0, 0, 256, 256).data, e = new Float32Array(65536);
      for (let i = 0; i < 65536; i++) e[i] = d[i * 4] * 256 + d[i * 4 + 1] + d[i * 4 + 2] / 256 - 32768;
      return e;
    });
  const elevTile = (z, x, y) => {
    const n = 2 ** z; x = ((x % n) + n) % n;
    const k = `${z}/${x}/${y}`;
    if (!cache.has(k)) cache.set(k, (async () => {
      const ix = window.cnxOfflineIndex ? await window.cnxOfflineIndex() : null;
      if (ix && ix.elev.has(k)) try { return await decode(`offline/elev/${k}.webp`); } catch (e) {}
      return await decode(ELEV.replace("{z}", z).replace("{x}", x).replace("{y}", y));
    })().catch(() => { setTimeout(() => cache.delete(k), 30000); return new Float32Array(65536); }));
    return cache.get(k);
  };

  // height step between paper layers, by zoom: ~8-12 layers across a phone screen in the hills
  const stepFor = z => z >= 17 ? 10 : z >= 16 ? 15 : z >= 15 ? 20 : z >= 14 ? 40 : z >= 13 ? 75 : z >= 12 ? 120 : z >= 11 ? 180 : z >= 10 ? 250 : 350;
  // shade order: valley → top, then back down, so neighbouring layers always differ (the mockup's stripes)
  const SHADE = [0, 1, 2, 3, 4, 3, 2, 1];

  const PaperHills = L.GridLayer.extend({
    options: { tileSize: 256, maxZoom: 19, updateWhenZooming: false, keepBuffer: 3 },
    createTile(coords, done) {
      const c = document.createElement("canvas"); c.width = c.height = T;
      this._draw(c, coords).then(() => done(null, c), e => done(e, c));
      return c;
    },
    async _draw(c, { x, y, z }) {
      const zs = Math.max(6, Math.min(z - 2, 12));         // smooth source: 2+ zoom levels coarser = soft paper curves
      const sc = 2 ** (z - zs), PAD = 14;                  // PAD canvas px around the tile for shadows
      // the tile (plus padding) in source-zoom pixels
      const px0 = (x * 256 - PAD / DPR) / sc, py0 = (y * 256 - PAD / DPR) / sc;
      const px1 = ((x + 1) * 256 + PAD / DPR) / sc, py1 = ((y + 1) * 256 + PAD / DPR) / sc;
      const tx0 = Math.floor((px0 - 1) / 256), ty0 = Math.floor((py0 - 1) / 256);
      const tx1 = Math.floor((px1 + 1) / 256), ty1 = Math.floor((py1 + 1) / 256);
      const cols = tx1 - tx0 + 1, rows = ty1 - ty0 + 1, MW = cols * 256;
      const parts = [];
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) parts.push(elevTile(zs, tx0 + i, ty0 + j));
      const [tiles, tex] = await Promise.all([Promise.all(parts), texP]);
      const mos = new Float32Array(MW * rows * 256);
      tiles.forEach((e, k) => {
        const ox = (k % cols) * 256, oy = Math.floor(k / cols) * 256;
        for (let r = 0; r < 256; r++) mos.set(e.subarray(r * 256, r * 256 + 256), (oy + r) * MW + ox);
      });
      const step = stepFor(z), N = T + PAD * 2, band = new Int16Array(N * N);
      for (let j = 0; j < N; j++) {
        const sy = (y * 256 + (j - PAD + 0.5) / DPR) / sc - ty0 * 256 - 0.5;
        const y0 = Math.max(0, Math.floor(sy)), fy = sy - y0;
        for (let i = 0; i < N; i++) {
          const sx = (x * 256 + (i - PAD + 0.5) / DPR) / sc - tx0 * 256 - 0.5;
          const x0 = Math.max(0, Math.floor(sx)), fx = sx - x0, o = y0 * MW + x0;
          const e = (mos[o] * (1 - fx) + mos[o + 1] * fx) * (1 - fy) + (mos[o + MW] * (1 - fx) + mos[o + MW + 1] * fx) * fy;
          band[j * N + i] = Math.floor(Math.max(e, 0) / step);
        }
      }
      const g = c.getContext("2d"), img = g.createImageData(T, T), out = img.data;
      const gx0 = x * T, gy0 = y * T;
      for (let j = 0; j < T; j++) for (let i = 0; i < T; i++) {
        const bi = (j + PAD) * N + (i + PAD), b = band[bi];
        // shadow from higher layers up-left of here (soft: further = lighter)
        let sh = 0;
        for (let k = 2; k <= 12; k += 2) if (band[bi - k * N - k] > b) { sh = 1 - (k - 2) / 12; break; }
        const rim = band[bi - 2 * N - 2] < b ? 1 : 0;        // lit cut edge facing the light
        const low = band[bi + 2 * N + 2] < b ? 1 : 0;        // this layer's own edge on the shadow side
        const t = tex[SHADE[((b % 8) + 8) % 8]];
        const ti = (((gy0 + j) % t.w) * t.w + ((gx0 + i) % t.w)) * 4;
        let f = 1 - 0.30 * sh;
        if (rim) f *= 1.16; else if (low) f *= 0.9;
        // fine paper fibre noise
        const h = Math.sin((gx0 + i) * 12.9898 + (gy0 + j) * 78.233) * 43758.5453;
        f *= 0.97 + 0.06 * (h - Math.floor(h));
        const o = (j * T + i) * 4;
        out[o] = Math.min(255, t.d[ti] * f); out[o + 1] = Math.min(255, t.d[ti + 1] * f); out[o + 2] = Math.min(255, t.d[ti + 2] * f); out[o + 3] = 255;
      }
      g.putImageData(img, 0, 0);
    },
  });

  // ---- roads, rivers and village names from the offline map pieces ----
  function paperRoads(P) {
    const roads = (kinds, w, fill, edge, extra = {}) => [
      { dataLayer: "roads", filter: (z, f) => kinds.includes(f.props.kind), symbolizer: new P.LineSymbolizer({ color: edge, width: z => w(z) + 2.2, lineCap: "round", lineJoin: "round" }) },
      { dataLayer: "roads", filter: (z, f) => kinds.includes(f.props.kind), symbolizer: new P.LineSymbolizer({ color: fill, width: z => w(z), lineCap: "round", lineJoin: "round", ...extra }) },
    ];
    const paint = [
      { dataLayer: "landuse", filter: (z, f) => ["residential", "urban_area"].includes(f.props.kind), symbolizer: new P.PolygonSymbolizer({ fill: PAL.town, opacity: 0.55 }) },
      { dataLayer: "water", filter: (z, f) => f.geomType === 3, symbolizer: new P.PolygonSymbolizer({ fill: PAL.water, stroke: "#3f8f8c", width: 1.2 }) },
      { dataLayer: "water", filter: (z, f) => f.geomType === 2, symbolizer: new P.LineSymbolizer({ color: PAL.water, width: z => (z < 13 ? 1.5 : 2.5) }) },
      { dataLayer: "roads", filter: (z, f) => f.props.kind === "path", symbolizer: new P.LineSymbolizer({ color: PAL.small, width: z => (z < 14 ? 1.2 : 2), dash: [5, 4], lineCap: "round" }) },
      ...roads(["minor_road", "other"], z => (z < 13 ? 1.4 : z < 15 ? 2.6 : 4), PAL.small, PAL.smallEdge),
      ...roads(["major_road", "highway"], z => (z < 11 ? 2 : z < 13 ? 3.4 : z < 15 ? 5 : 7), PAL.roadFill, PAL.roadEdge),
    ];
    // village / town names in cream rounded chips
    const font = (z, f) => `800 ${f.props.kind === "locality" && f.props.population > 50000 ? 14 : 12}px "Nunito F1", ui-rounded, sans-serif`;
    const text = new P.CenteredTextSymbolizer({ labelProps: ["name:en", "name"], font, fill: PAL.chipText, maxLineChars: 40 });
    const chip = {
      place(layout, geom, feature) {
        const r = text.place(layout, geom, feature);
        if (!r) return r;
        return r.map(l => {
          const bb = l.bboxes[0], a = l.anchor, draw = l.draw;
          const x0 = bb.minX - a.x - 7, y0 = bb.minY - a.y - 3, w = bb.maxX - bb.minX + 14, h = bb.maxY - bb.minY + 6;
          return { ...l, bboxes: [{ minX: a.x + x0, minY: a.y + y0, maxX: a.x + x0 + w, maxY: a.y + y0 + h }], draw: ctx => {
            ctx.save();
            ctx.fillStyle = "rgba(19,61,36,.25)"; ctx.beginPath(); ctx.roundRect(x0 + 1, y0 + 2, w, h, h / 2); ctx.fill();
            ctx.fillStyle = PAL.chip; ctx.strokeStyle = PAL.chipEdge; ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.roundRect(x0, y0, w, h, h / 2); ctx.fill(); ctx.stroke(); ctx.restore();
            draw(ctx);
          } };
        });
      },
    };
    const labels = [
      { dataLayer: "places", filter: (z, f) => ["locality", "neighbourhood"].includes(f.props.kind) && (z >= 12 || f.props.kind === "locality"), symbolizer: chip },
    ];
    return P.leafletLayer({ url: "offline/tiles/{z}/{x}/{y}.mvt", maxDataZoom: 15, maxZoom: 19, paintRules: paint, labelRules: labels,
      attribution: 'Heights: <a href="https://registry.opendata.aws/terrain-tiles/">AWS Terrain Tiles</a> · <a href="https://protomaps.com">Protomaps</a> &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' });
  }

  window.F1Map = { PaperHills, paperRoads };
})();
