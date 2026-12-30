// 🌙 Night look on every page (Chu 31 Dec): phones, from 30 min before sunset to 30 min after sunrise. build.py puts this inside
// each page's <head>, so a page opens dark at once (no bright flash). ?night=1 always on, ?night=0 never, ?night=auto normal
// (only in this tab: the test site and the real site share one memory on the phone).
// The sun's times: Chiang Mai's latitude on the phone's own clock. While navigating, app.js uses the rider's exact place.
(() => {
  const h = document.documentElement, get = () => { try { return sessionStorage.getItem("cnx-night") || localStorage.getItem("cnx-night") || "auto"; } catch (e) { return "auto"; } };
  try { const q = new URLSearchParams(location.search); if (q.has("night")) sessionStorage.setItem("cnx-night", q.get("night") || "1"); } catch (e) {}
  window.cnxDark = (now = new Date()) => {
    const day = Math.floor((now - new Date(now.getFullYear(), 0, 0)) / 864e5), B = 2 * Math.PI * (day - 81) / 364, rad = Math.PI / 180;
    const eot = (9.87 * Math.sin(2 * B) - 7.53 * Math.cos(B) - 1.5 * Math.sin(B)) / 60, dec = 23.45 * rad * Math.sin(2 * Math.PI * (284 + day) / 365);
    const half = Math.acos((Math.sin(-.833 * rad) - Math.sin(18.8 * rad) * Math.sin(dec)) / (Math.cos(18.8 * rad) * Math.cos(dec))) / rad / 15;
    const noon = 12.4 - eot, t = now.getHours() + now.getMinutes() / 60;
    return t >= noon + half - .5 || t < noon - half + .5;
  };
  window.cnxNightWant = dark => { const s = get(); return s === "1" || (s !== "0" && matchMedia("(pointer: coarse)").matches && (dark === undefined ? cnxDark() : dark)); };
  const go = () => {
    if (window.cnxNightOwn) return;  // Navigate is running: app.js decides, from where the rider is
    const want = cnxNightWant(); if (want === h.classList.contains("night")) return;
    h.classList.toggle("night", want); dispatchEvent(new Event("cnxnight"));
  };
  go(); setInterval(go, 60000); addEventListener("pageshow", go); document.addEventListener("visibilitychange", () => { if (!document.hidden) go(); });
})();
