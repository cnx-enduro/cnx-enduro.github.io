// Night versions of the F2 pictures (Chu 31 Dec, ChatGPT's night palette). Run again only when a day picture changes:
//   node tools/night-pics/make.mjs <folder with playwright-core>      site/img/f1/x.webp -> site/img/f1/night/x.webp
// scene = hills, roads, bikes: greens deep, sky night blue, cream paper dark, orange kept.  glyph = a drawing in dark ink: turns cream.
import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const { chromium } = await import(pathToFileURL(path.resolve(process.argv[2], 'playwright-core/index.mjs')).href);
const ROOT = path.resolve(import.meta.dirname, '../../site'), J = [];
const add = (mode, dir, names) => names.split(' ').forEach(n => J.push([mode, `${dir}/${n}.webp`]));
add('scene', 'img/f1', 'hills-band hills-footer join-hills priv-hills riders-hills ride-card safe-band lay-paper lay-streets lay-sat join/head join/foot navg/head rideg/head rideg/hero share/head');
add('sky', 'img/f1', 'safe-gpx safe-park safe-risk navg/hero share/r1 share/r2 share/r3 share/r4');  // its cream sky turns into the night sky
add('sky', 'difficulty/f1', 'l0 l1 l2 l3 l4');
add('object', 'difficulty/f1', 'bike rain');
add('cut', 'img/f1', 'navg/s1 navg/s3 rideg/s1');                  // a scene on a cream card: the cream goes, the card shows through
add('glyph', 'img/f1', 'navg/bat navg/s2 rideg/s2 rideg/s3 priv-phone priv-share priv-trash rule-rain');
add('object', 'img/f1', 'rule-bike rule-bottle rule-helmet rule-riders rule-tyre join-bike gear/g0 gear/g1 gear/g2 gear/g3 gear/g4');
add('code', 'img/f1', 'rideg/code');
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true }), p = await b.newPage();
for (const [mode, f] of J) {
  const src = path.join(ROOT, f); if (!fs.existsSync(src)) { console.log('missing', f); continue; }
  const out = await p.evaluate(async ([mode, url, url0]) => {
    const im = new Image(); im.src = url; await im.decode();
    const w = im.naturalWidth, h = im.naturalHeight, c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0); const D = g.getImageData(0, 0, w, h), d = D.data, N = w * h;
    const hsl = i => { const r = d[i] / 255, G = d[i + 1] / 255, B = d[i + 2] / 255, M = Math.max(r, G, B), m = Math.min(r, G, B), l = (M + m) / 2, C = M - m; let H = 0; if (C) H = M === r ? ((G - B) / C + 6) % 6 : M === G ? (B - r) / C + 2 : (r - G) / C + 4; return [H * 60, C, l]; };
    const ss = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
    const isCream = i => { const [H, C, l] = hsl(i); return l > .78 && C < .34 && (C < .06 || (H > 25 && H < 75)); };
    // the cream around the picture, reached from its edge
    const back = new Uint8Array(N);
    if (mode === 'cut' || mode === 'glyph' || mode === 'code') { const q = []; const push = k => { if (!back[k] && d[k * 4 + 3] > 0 && isCream(k * 4)) { back[k] = 1; q.push(k); } };
      for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); } for (let y = 0; y < h; y++) { push(y * w); push(y * w + w - 1); }
      while (q.length) { const k = q.pop(), x = k % w; if (x) push(k - 1); if (x < w - 1) push(k + 1); if (k >= w) push(k - w); if (k < N - w) push(k + w); } }
    const sky = new Uint8Array(N);
    if (mode === 'sky') { const q = []; const push = k => { if (!sky[k] && d[k * 4 + 3] > 0 && isCream(k * 4)) { sky[k] = 1; q.push(k); } };
      for (let x = 0; x < w; x++) push(x); for (let y = 0; y < h * .5; y++) { push(y * w); push(y * w + w - 1); }
      while (q.length) { const k = q.pop(), x = k % w; if (x) push(k - 1); if (x < w - 1) push(k + 1); if (k >= w) push(k - w); if (k < N - w) push(k + w); } }
    const o = new Uint8ClampedArray(d);
    for (let k = 0; k < N; k++) {
      const i = k * 4, y = (k / w | 0) / h; if (!d[i + 3]) continue;
      const [H, C, l] = hsl(i), rgb = [d[i], d[i + 1], d[i + 2]]; let n = rgb, a = d[i + 3];
      if (back[k]) { o[i + 3] = 0; continue; }
      const cream = ss(.62, .8, l) * (1 - ss(.3, .46, C)) * (C < .06 || (H > 22 && H < 80) ? 1 : 0);
      const mint = ss(.7, .82, l) * (H > 95 && H < 190 ? ss(.04, .1, C) : 0);
      const green = H > 66 && H < 190 ? ss(.05, .16, C) : 0;
      if (mode === 'object') {
        n = rgb.map(v => v * .88);
        let near = false; const x = k % w, yy = k / w | 0; for (let e = -2; e <= 2 && !near; e++) for (let q = -2; q <= 2; q++) { const X = x + q, Y = yy + e; if (X < 0 || Y < 0 || X >= w || Y >= h || d[(Y * w + X) * 4 + 3] < 40) { near = true; break; } }
        if (near && l > .6 && C < .4) a *= .15;                    // the pale rim left from the cream page
        if (green) n = rgb.map(v => v * (.88 + .3 * (1 - ss(.15, .45, l))) + 12 * (1 - ss(.15, .45, l)));     // very dark green parts would vanish on a dark card
      } else if (mode === 'glyph') {
        const ink = (H > 90 && H < 175 || C < .1) ? 1 - ss(.24, .4, l) : 0, lg = green * (1 - ink) * (1 - ss(.8, .9, l));
        n = mix(rgb.map(v => v * .92), [240, 235, 214], ink); if (lg > .3) n = mix(n, [121, 176, 137], lg * .75);
        if (l > .8 && C < .34) n = [28, 48, 47];                    // cream inside the drawing = the card
        if (H > 240 && H < 300 && C > .3) n = mix(rgb, [190, 160, 245], .55);
      } else {
        n = rgb.map(v => v * .86);
        if (green) { const t = l * .56 + .015, base = [t * 205, t * 330, t * 262]; n = mix(n, base, green); }
        n = mix(n, mix([13, 28, 36], [27, 60, 60], y), ss(.0, .55, mint));
        n = mix(n, (mode === 'cut' ? [178, 170, 142] : [150, 144, 120]).map(v => v * (.45 + .55 * l)), cream);
        if (sky[k]) n = mix([13, 28, 36], [32, 66, 64], y * 1.2);
        if (/head/.test(url0) && y < .62 && l < .27 && H > 90 && H < 175) n = mix(n, [92, 148, 112], .85);   // the pin on the night sky
        if (url0.includes('navg/hero')) { if (y < .012 || (y < .04 && l > .55)) n = [13, 28, 36]; if (y > .955 && l > .6) n = [28, 48, 47]; }
        if (mode === 'code') { if (l > .72) n = [240, 235, 214]; if (green && l < .3) n = [36, 84, 63]; const x = (k % w) / w; if (l > .6 && C < .4 && (y < .15 || y > .8 || x < .03 || x > .97)) a = 0; }
        if (mode === 'code' && H > 240 && H < 300) n = rgb.map(v => v * .85);
      }
      o[i] = n[0]; o[i + 1] = n[1]; o[i + 2] = n[2]; o[i + 3] = a;
    }
    // soften the cut edge by one dot
    if (back.some(v => v)) for (let k = 0; k < N; k++) if (!back[k] && d[k * 4 + 3]) { const x = k % w; let m = 0; if (x && back[k - 1]) m++; if (x < w - 1 && back[k + 1]) m++; if (k >= w && back[k - w]) m++; if (k < N - w && back[k + w]) m++; const l = hsl(k * 4)[2]; if (m && l > .55) o[k * 4 + 3] *= .25; else if (m) o[k * 4 + 3] *= .75; }
    D.data.set(o); g.putImageData(D, 0, 0);
    return c.toDataURL('image/webp', .86);
  }, [mode, 'data:image/webp;base64,' + fs.readFileSync(src).toString('base64'), f]);
  const dst = path.join(ROOT, 'img/f1/night', f.startsWith('difficulty') ? 'levels/' + path.basename(f) : path.relative('img/f1', f)); fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, Buffer.from(out.split(',')[1], 'base64'));
}
await b.close();
