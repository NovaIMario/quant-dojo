// Results and preferences in localStorage. Every access is guarded: storage can be missing or
// blocked (private windows, previews), and the site still works without it.
const KEY = "quant-dojo:v1";
let cache = null;

function read() {
  if (cache) return cache;
  try { cache = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { cache = {}; }
  if (typeof cache !== "object" || Array.isArray(cache)) cache = {};
  return cache;
}
function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(cache)); } catch { /* storage unavailable */ }
}

export const list = (mode) => read()[mode] || [];
export function add(mode, rec) {
  const d = read();
  (d[mode] ||= []).push({ t: Date.now(), ...rec });
  if (d[mode].length > 2000) d[mode].splice(0, d[mode].length - 2000);
  persist();
  return d[mode];
}
export const exportAll = () => JSON.stringify({ app: "quant-dojo", version: 1, results: read() }, null, 1);
/** Merge an export into the saved results; returns how many results were added. */
export function importAll(text) {
  const data = JSON.parse(text);
  if (data?.app !== "quant-dojo" || typeof data.results !== "object") throw new Error("bad file");
  const d = read();
  let added = 0;
  for (const [mode, recs] of Object.entries(data.results)) {
    if (!Array.isArray(recs)) continue;
    const have = new Set((d[mode] ||= []).map((r) => r.t));
    for (const r of recs) if (r && Number.isFinite(r.t) && !have.has(r.t)) { d[mode].push(r); added++; }
    d[mode].sort((a, b) => a.t - b.t);
  }
  persist();
  return added;
}
export function clear() {
  cache = {};
  try { localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
}

export const pref = {
  get(k, fallback) { try { return localStorage.getItem(`quant-dojo:${k}`) ?? fallback; } catch { return fallback; } },
  set(k, v) { try { localStorage.setItem(`quant-dojo:${k}`, v); } catch { /* storage unavailable */ } },
};

export const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

/** Consecutive days with at least one finished drill, ending today (or yesterday). */
export function streak(now = new Date()) {
  const days = new Set(Object.values(read()).flat().map((r) => ymd(new Date(r.t))));
  const d = new Date(now);
  if (!days.has(ymd(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(ymd(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
