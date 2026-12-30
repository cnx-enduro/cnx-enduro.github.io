// 🔎 Bigger text on the phone (Chu 30 Dec, on the Poco: "Share is cut off"). Android's font size setting makes every word
// in the app bigger than the page was drawn for, and one-line things then ran off the screen or into a picture.
// Each line below shrinks, only as much as it needs (never under 65 %), until it fits. Nothing changes where it already fits.
(() => {
  if (!CSS.supports("zoom", "0.9")) return;
  const W = () => document.documentElement.clientWidth;
  const end = el => { const r = document.createRange(); r.selectNodeContents(el); return r.getBoundingClientRect().right; };
  const inside = el => el.scrollWidth <= el.clientWidth + 1;
  const upTo = share => el => end(el) <= W() * share;   // share = where the picture beside the title starts
  const NAV = [".navmini .nm-cells", el => [...el.children].every(inside) && el.lastElementChild.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1];
  const RULES = [
    ["#topLinks", el => inside(el) && el.lastElementChild.getBoundingClientRect().right <= W() - 8],
    ["#subtitle", el => end(el) <= W() - 8],
    [".topnav", el => inside(el) && el.lastElementChild.getBoundingClientRect().right <= el.getBoundingClientRect().right - 3 && el.getBoundingClientRect().right <= W() - 4],
    ["body.guide:not(.ride) .f1head h1", upTo(0.835)],
    ["body.ride .f1head h1", upTo(0.555)],
    ["body.riders h1, .joinpage h1, body.f1p:has(.pv) h1", el => end(el) <= W() - 10],
    [".f1head h1:has(.sh-h1)", upTo(0.775)],
    [".sh-keep", el => end(el) <= W() - 10],
    [".sitecard .sc-r", el => [...el.children].every(c => c.getBoundingClientRect().right <= el.parentElement.getBoundingClientRect().right - 10)],
    [".f1strikes", el => end(el.firstElementChild) <= el.firstElementChild.getBoundingClientRect().right - 38 && [...el.children].every(c => inside(c) && c.getBoundingClientRect().right <= el.getBoundingClientRect().right + 1)],
    [".rtile .rn", inside],
    ["#list .card .num:not(.mylock)", el => { const n = el.nextSibling; if (!n) return true; const r = document.createRange(); r.selectNode(n); return end(el) <= r.getBoundingClientRect().left - 12; }],
    [".lvfold > summary, #readFirst", el => inside(el) && el.lastElementChild.getBoundingClientRect().right <= el.getBoundingClientRect().right - 8 && el.getBoundingClientRect().right <= W() - 8],
  ];
  const fit = (rules = RULES) => {
    if (matchMedia("(min-width: 821px)").matches) return;
    for (const [sel, ok] of rules) for (const el of document.querySelectorAll(sel)) {
      el.style.zoom = "";
      if (!el.getClientRects().length) continue;
      for (let z = 98; z >= 65 && !ok(el); z -= 2) el.style.zoom = z / 100;
    }
  };
  // the facts under each track name (km · hours · climb · one way) stay on one row; one size for every card
  const facts = () => {
    const L = document.getElementById("list"); if (!L) return;
    L.style.removeProperty("--sz");
    if (matchMedia("(min-width: 821px)").matches) return;
    const rows = [...L.querySelectorAll(".card .stats")].map(r => [...r.children].slice(1).filter(e => e.getClientRects().length)).filter(r => r.length > 1);
    const one = () => rows.every(r => r[r.length - 1].getBoundingClientRect().top - r[0].getBoundingClientRect().top < 8);
    for (let z = 98; z >= 75 && !one(); z -= 2) L.style.setProperty("--sz", z / 100);
  };
  // Walk's cards ("Find my bike", "110 m to your bike", "Finding your bike…"): their words change as you walk
  const walk = () => {
    const B = document.body; B.style.removeProperty("--wf");
    if (!B.classList.contains("walking")) return;
    const boxes = [".walkst", ".findbike"].map(s => document.querySelector(s)).filter(e => e && e.getClientRects().length);
    const ok = () => boxes.every(e => { const r = e.getBoundingClientRect(); return [...e.children].filter(c => c.textContent.trim() && c.getClientRects().length).every(c => { const g = document.createRange(); g.selectNodeContents(c); const q = g.getBoundingClientRect(); return q.right <= r.right - 9 && q.left >= r.left + 9; }); });
    for (let z = 98; z >= 65 && !ok(); z -= 3) B.style.setProperty("--wf", z / 100);
  };
  let t = 0;
  const all = () => { fit(); facts(); walk(); }, soon = () => { clearTimeout(t); t = setTimeout(all, 60); };
  all(); addEventListener("load", all); addEventListener("resize", soon);
  if (document.fonts) { document.fonts.ready.then(all); document.fonts.addEventListener("loadingdone", soon); }
  if (document.getElementById("map")) new MutationObserver(m => { if (m.some(x => /walk/.test((x.oldValue || "") + document.body.className))) requestAnimationFrame(walk); }).observe(document.body, { attributes: true, attributeFilter: ["class"], attributeOldValue: true });
  if (document.getElementById("map")) setInterval(() => { if (document.body.classList.contains("navmode") && !document.hidden) { fit([NAV]); walk(); } }, 3000);  // its numbers change as you ride
  const sub = document.getElementById("subtitle");  // its words arrive with the track list
  if (sub) new MutationObserver(soon).observe(sub, { childList: true, characterData: true, subtree: true });
  const list = document.getElementById("list"); if (list) new MutationObserver(soon).observe(list, { childList: true });
})();
