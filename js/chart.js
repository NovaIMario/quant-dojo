// A small single-series line chart in SVG: hairline grid, 2px line, ringed end dot with its value,
// a crosshair tooltip on hover or arrow keys, and a table view of the same numbers.
import { t } from "./i18n.js";

const NS = "http://www.w3.org/2000/svg";
const s = (tag, attrs = {}) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  return el;
};

function niceTicks(lo, hi, count = 4) {
  if (lo === hi) { lo -= 1; hi += 1; }
  const raw = (hi - lo) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((x) => x >= raw);
  const start = Math.floor(lo / step) * step;
  const ticks = [];
  for (let v = start; v <= hi + step * 0.001; v += step) ticks.push(+v.toFixed(10));
  if (ticks.at(-1) < hi) ticks.push(+(ticks.at(-1) + step).toFixed(10));
  return ticks;
}

/**
 * points: [{ y, date (ms) }]; opts: { label (accessible name), fmt (value → string), zero (include 0) }
 */
export function lineChart(container, points, { label = "", fmt = (v) => String(v), zero = false } = {}) {
  container.replaceChildren();
  container.classList.add("chart");
  if (!points.length) {
    const p = document.createElement("p");
    p.className = "muted";
    p.textContent = t("chart.empty");
    container.append(p);
    return;
  }
  const W = 640, H = 210, m = { l: 44, r: 56, t: 16, b: 28 };
  const ys = points.map((p) => p.y);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
  const ticks = niceTicks(lo, hi);
  const y0 = ticks[0], y1 = ticks.at(-1);
  const n = points.length;
  const X = (i) => (n === 1 ? (m.l + W - m.r) / 2 : m.l + (i * (W - m.l - m.r)) / (n - 1));
  const Y = (v) => m.t + ((y1 - v) * (H - m.t - m.b)) / (y1 - y0 || 1);

  const wrap = document.createElement("div");
  wrap.className = "chart-plot";
  const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": label, preserveAspectRatio: "none" });
  for (const v of ticks) {
    svg.append(s("line", { x1: m.l, x2: W - m.r, y1: Y(v), y2: Y(v), class: v === 0 && zero ? "axis" : "grid" }));
    const tx = s("text", { x: m.l - 8, y: Y(v) + 4, "text-anchor": "end", class: "tick" });
    tx.textContent = fmt(v);
    svg.append(tx);
  }
  for (const i of n > 1 ? [0, n - 1] : [0]) {
    const tx = s("text", { x: X(i), y: H - 8, "text-anchor": n > 1 ? (i ? "end" : "start") : "middle", class: "tick" });
    tx.textContent = `#${i + 1}`;
    svg.append(tx);
  }
  const d = points.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)},${Y(p.y).toFixed(1)}`).join("");
  svg.append(s("path", { d, class: "line" }));
  const last = points.at(-1);
  svg.append(s("circle", { cx: X(n - 1), cy: Y(last.y), r: 4, class: "dot" }));
  const endLabel = s("text", { x: X(n - 1) + 9, y: Y(last.y) + 4, class: "end" });
  endLabel.textContent = fmt(last.y);
  svg.append(endLabel);
  // hover layer
  const cross = s("line", { y1: m.t, y2: H - m.b, class: "cross", visibility: "hidden" });
  const hot = s("circle", { r: 5, class: "dot", visibility: "hidden" });
  svg.append(cross, hot);
  const tip = document.createElement("div");
  tip.className = "chart-tip";
  tip.hidden = true;
  wrap.append(svg, tip);
  container.append(wrap);

  let focus = -1;
  const show = (i) => {
    focus = i;
    if (i < 0) { cross.setAttribute("visibility", "hidden"); hot.setAttribute("visibility", "hidden"); tip.hidden = true; return; }
    const p = points[i];
    cross.setAttribute("x1", X(i)); cross.setAttribute("x2", X(i)); cross.setAttribute("visibility", "visible");
    hot.setAttribute("cx", X(i)); hot.setAttribute("cy", Y(p.y)); hot.setAttribute("visibility", "visible");
    tip.hidden = false;
    tip.innerHTML = "";
    const b = document.createElement("strong");
    b.textContent = fmt(p.y);
    tip.append(b, document.createTextNode(` · #${i + 1} · ${new Date(p.date).toLocaleDateString(document.documentElement.lang, { day: "numeric", month: "short" })}`));
    const rect = wrap.getBoundingClientRect();
    const px = (X(i) / W) * rect.width, py = (Y(p.y) / H) * rect.height;
    tip.style.left = `${Math.min(Math.max(px, 70), rect.width - 70)}px`;
    tip.style.top = `${Math.max(py - 12, 0)}px`;
  };
  const nearest = (ev) => {
    const rect = svg.getBoundingClientRect();
    const x = ((ev.clientX - rect.left) / rect.width) * W;
    let best = 0;
    for (let i = 1; i < n; i++) if (Math.abs(X(i) - x) < Math.abs(X(best) - x)) best = i;
    return best;
  };
  svg.addEventListener("pointermove", (ev) => show(nearest(ev)));
  svg.addEventListener("pointerleave", () => show(-1));
  wrap.tabIndex = 0;
  wrap.setAttribute("aria-label", label);
  wrap.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowRight" || ev.key === "ArrowLeft") {
      ev.preventDefault();
      show(Math.min(n - 1, Math.max(0, (focus < 0 ? n - 1 : focus) + (ev.key === "ArrowRight" ? 1 : -1))));
    } else if (ev.key === "Escape") show(-1);
  });
  wrap.addEventListener("blur", () => show(-1));

  // the same numbers as a table
  const det = document.createElement("details");
  det.className = "chart-table";
  const sum = document.createElement("summary");
  sum.textContent = t("chart.table");
  const tbl = document.createElement("table");
  tbl.innerHTML = `<thead><tr><th>${t("chart.attempt")}</th><th>${t("chart.date")}</th><th class="num">${t("chart.score")}</th></tr></thead>`;
  const tb = document.createElement("tbody");
  points.slice().reverse().forEach((p, k) => {
    const tr = document.createElement("tr");
    const cells = [`#${n - k}`, new Date(p.date).toLocaleString(document.documentElement.lang, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }), fmt(p.y)];
    cells.forEach((c, j) => { const td = document.createElement("td"); td.textContent = c; if (j === 2) td.className = "num"; tr.append(td); });
    tb.append(tr);
  });
  tbl.append(tb);
  det.append(sum, tbl);
  container.append(det);
}
