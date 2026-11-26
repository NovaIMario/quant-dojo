import { rng, hashSeed } from "./rng.js";
import { fmt, approx, isCorrect, parseAnswer } from "./frac.js";
import { SPRINT_DEFAULTS, sprintQuestion, speedQuestion, analyse } from "./arith.js";
import { makeSequence } from "./sequences.js";
import { makeRound, LEVELS, show as showExact } from "./prob.js";
import * as M from "./market.js";
import { t, L, lang, setLang, applyStatic } from "./i18n.js";
import { lineChart } from "./chart.js";
import * as store from "./store.js";

const $ = (sel, root = document) => root.querySelector(sel);
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}

const VIEWS = ["home", "sprint", "speed", "seq", "prob", "market", "progress"];
const coarse = matchMedia("(pointer: coarse)");
const randomSeed = () => (Math.random() * 2 ** 32) >>> 0;
const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
const minus = (s) => String(s).replace(/^-/, "−");
const price = (v) => minus(Number.isInteger(v) ? String(v) : v.toFixed(1));
const signed = (v, dp = 1) => (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(dp);
const best = (xs) => (xs.length ? Math.max(...xs) : null);
let view = null;

// ------------------------------------------------------------------ answer box and phone keypad
let activeInput = null;
function answerBox({ value = "", label = t("run.answer"), numeric = true, onInput, onEnter, cls = "answer" }) {
  const el = h("input", {
    class: cls, type: "text", autocomplete: "off", autocorrect: "off", autocapitalize: "off", spellcheck: "false",
    enterkeyhint: "done", "aria-label": label, placeholder: label, inputmode: coarse.matches ? "none" : numeric ? "numeric" : "decimal",
  });
  el.value = value;
  el._enter = () => onEnter?.(el.value);
  el.addEventListener("focus", () => { activeInput = el; });
  el.addEventListener("input", () => onInput?.(el.value));
  el.addEventListener("keydown", (ev) => { if (ev.key === "Enter") { ev.preventDefault(); el._enter(); } });
  return el;
}
function keypad() {
  if (!coarse.matches) return null;
  const keys = ["7", "8", "9", "del", "4", "5", "6", "/", "1", "2", "3", "−", "0", ".", "ok"];
  return h("div", { class: "keypad" }, keys.map((k) => h("button", {
    type: "button", class: `key${k === "ok" ? " key-ok" : k === "del" ? " key-del" : ""}`,
    "aria-label": k === "del" ? t("kp.del") : k === "ok" ? t("kp.ok") : k,
    onpointerdown: (ev) => { ev.preventDefault(); press(k); },
    onclick: (ev) => { if (ev.detail === 0) press(k); },
  }, k === "del" ? "⌫" : k === "ok" ? "↵" : k)));
}
function press(k) {
  const el = activeInput?.isConnected ? activeInput : $(`#${view} input.answer`);
  if (!el) return;
  if (k === "ok") { el._enter?.(); return; }
  el.value = k === "del" ? el.value.slice(0, -1) : el.value + (k === "−" ? "-" : k);
  el.dispatchEvent(new Event("input"));
}
function focusAnswer() {
  const el = $(`#${view} input.answer`);
  if (el) { activeInput = el; if (!coarse.matches) el.focus(); }
}

// ------------------------------------------------------------------ sprint and 80 in 8
const cfgKey = (c) => JSON.stringify([c.seconds, [...c.ops].sort(), c.add, c.mul]);
const STD_KEY = cfgKey(SPRINT_DEFAULTS);
const stdCfg = () => JSON.parse(JSON.stringify(SPRINT_DEFAULTS));
function loadCfg() {
  try {
    const c = JSON.parse(store.pref.get("sprint-cfg", "null"));
    if (c && Array.isArray(c.ops) && c.ops.length && c.add?.length === 4 && c.mul?.length === 4) return c;
  } catch { /* ignore */ }
  return stdCfg();
}
const D = { sprint: { mode: "sprint", status: "idle", cfg: loadCfg() }, speed: { mode: "speed", status: "idle" } };

function startDrill(st, daily = false) {
  clearInterval(st.timer);
  st.daily = daily;
  st.runCfg = st.mode === "sprint" ? (daily ? stdCfg() : JSON.parse(JSON.stringify(st.cfg))) : null;
  st.r = rng(daily ? hashSeed(`sprint:${store.ymd()}`) : randomSeed());
  Object.assign(st, { items: [], score: 0, wrong: 0, skipped: 0, value: "", status: "run", result: null });
  st.duration = (st.mode === "sprint" ? st.runCfg.seconds : 480) * 1000;
  st.startAt = performance.now();
  nextQ(st);
  st.timer = setInterval(() => tick(st), 100);
  go(st.mode);
  render();
  focusAnswer();
}
function nextQ(st) {
  st.q = st.mode === "sprint" ? sprintQuestion(st.r, st.runCfg) : speedQuestion(st.r);
  st.shownAt = performance.now();
  st.value = "";
}
function tick(st) {
  const left = st.duration - (performance.now() - st.startAt);
  if (left <= 0) { finishDrill(st); return; }
  const root = $(`#${st.mode}`);
  const c = $(".clock", root), bar = $(".timebar > i", root);
  if (c) c.textContent = clock(left);
  if (bar) bar.style.width = `${(left / st.duration) * 100}%`;
}
function record(st, correct, skipped = false) {
  st.items.push({ cat: st.q.cat, text: st.q.text, answer: fmt(st.q.answer), ms: performance.now() - st.shownAt, correct, skipped });
}
function afterAnswer(st) {
  if (st.mode === "speed" && st.items.length >= 80) { finishDrill(st); return; }
  nextQ(st);
  const root = $(`#${st.mode}`);
  $(".question", root).textContent = L(st.q.text);
  $(".score", root).textContent = t("run.score", { n: st.score });
  const qn = $(".qnum", root);
  if (qn) qn.textContent = t("run.q", { i: st.items.length + 1, n: 80 });
  const inp = $("input.answer", root);
  inp.value = "";
  inp.classList.remove("ok");
  void inp.offsetWidth;
  inp.classList.add("ok");
}
function drillInput(st, v) {
  st.value = v;
  const x = parseAnswer(v);
  if (x && x.eq(st.q.answer)) { record(st, true); st.score++; afterAnswer(st); }
}
function drillEnter(st, v) {
  if (st.mode !== "speed") return;
  if (v.trim()) { record(st, false); st.wrong++; } else { record(st, false, true); st.skipped++; }
  afterAnswer(st);
}
function finishDrill(st) {
  clearInterval(st.timer);
  if (st.status !== "run") return;
  st.status = "done";
  const key = st.mode === "sprint" ? cfgKey(st.runCfg) : "speed";
  const prevBest = best(store.list(st.mode).filter((x) => x.key === key).map((x) => x.score));
  const rec = { score: st.score, wrong: st.wrong, skipped: st.skipped, n: st.items.length, key, daily: st.daily ? store.ymd() : null };
  store.add(st.mode, rec);
  st.result = { ...rec, prevBest, analysis: analyse(st.items) };
  if (view === st.mode) render();
}
function stopDrill(st) {
  if (st.status !== "run") return;
  clearInterval(st.timer);
  st.status = "idle";
}

function sprintSettings(st) {
  const c = st.cfg;
  const save = () => { store.pref.set("sprint-cfg", JSON.stringify(c)); render(); };
  const chip = (pressed, label, onclick, extra = {}) => h("button", { type: "button", class: "chip", "aria-pressed": String(pressed), onclick, ...extra }, label);
  const range = (arr, i, name) => h("input", {
    type: "number", inputmode: "numeric", min: 1, max: 9999, value: arr[i], class: "num-in", "aria-label": name,
    onchange: (ev) => {
      const x = Math.round(+ev.target.value);
      if (x >= 1 && x <= 9999) { arr[i] = x; if (arr[0] > arr[1]) [arr[0], arr[1]] = [arr[1], arr[0]]; if (arr[2] > arr[3]) [arr[2], arr[3]] = [arr[3], arr[2]]; }
      save();
    },
  });
  const custom = cfgKey(c) !== STD_KEY;
  return h("div", { class: "settings" },
    h("div", { class: "row" }, h("span", { class: "label" }, t("set.time")),
      [60, 120, 180].map((s) => chip(c.seconds === s, t("set.min", { n: s / 60 }), () => { c.seconds = s; save(); }))),
    h("div", { class: "row" }, h("span", { class: "label" }, t("set.ops")),
      [["add", "+"], ["sub", "−"], ["mul", "×"], ["div", "÷"]].map(([k, sym]) => chip(c.ops.includes(k), sym, () => {
        const i = c.ops.indexOf(k);
        if (i < 0) c.ops.push(k); else if (c.ops.length > 1) c.ops.splice(i, 1);
        save();
      }, { "aria-label": t(`op.${k}`), title: t(`op.${k}`), class: "chip op" }))),
    h("details", { class: "ranges", open: custom || null },
      h("summary", null, t("set.ranges")),
      h("p", null, h("span", { class: "label" }, t("set.addLabel")), h("span", { class: "rangeline" }, range(c.add, 0, "a min"), "–", range(c.add, 1, "a max"), " + ", range(c.add, 2, "b min"), "–", range(c.add, 3, "b max"))),
      h("p", null, h("span", { class: "label" }, t("set.mulLabel")), h("span", { class: "rangeline" }, range(c.mul, 0, "a min"), "–", range(c.mul, 1, "a max"), " × ", range(c.mul, 2, "b min"), "–", range(c.mul, 3, "b max")))),
    custom ? h("p", { class: "note" }, t("set.custom"), " ", h("button", { type: "button", class: "link", onclick: () => { st.cfg = stdCfg(); store.pref.set("sprint-cfg", JSON.stringify(st.cfg)); render(); } }, t("set.reset"))) : null,
  );
}

function renderDrill(root, st) {
  const sprint = st.mode === "sprint";
  const head = [h("h1", null, t(sprint ? "sprint.title" : "speed.title")), h("p", { class: "lead" }, t(sprint ? "sprint.lead" : "speed.lead"))];
  if (st.status === "run") {
    const left = st.duration - (performance.now() - st.startAt);
    const box = answerBox({ value: st.value, numeric: sprint, onInput: (v) => drillInput(st, v), onEnter: (v) => drillEnter(st, v) });
    root.replaceChildren(...head, h("div", { class: "panel run" },
      h("div", { class: "runbar" },
        h("span", { class: "score" }, t("run.score", { n: st.score })),
        sprint ? null : h("span", { class: "qnum" }, t("run.q", { i: st.items.length + 1, n: 80 })),
        h("span", { class: "clock", "aria-hidden": "true" }, clock(left)),
        h("button", { type: "button", class: "link", onclick: () => { stopDrill(st); render(); } }, t("btn.quit"))),
      h("div", { class: "timebar", "aria-hidden": "true" }, h("i", { style: `width:${(left / st.duration) * 100}%` })),
      h("div", { class: "question", "aria-live": "polite" }, L(st.q.text)),
      box,
      sprint ? null : h("p", { class: "hint" }, t("run.speedHint")),
      keypad()));
    return;
  }
  if (st.status === "done") { root.replaceChildren(...head, drillResults(st)); return; }
  const key = sprint ? cfgKey(st.cfg) : "speed";
  const b = best(store.list(st.mode).filter((x) => x.key === key).map((x) => x.score));
  root.replaceChildren(...head, h("div", { class: "panel" },
    sprint ? sprintSettings(st) : null,
    h("div", { class: "actions" },
      h("button", { type: "button", class: "btn primary", onclick: () => startDrill(st) }, t("btn.start")),
      sprint ? h("button", { type: "button", class: "btn", onclick: () => startDrill(st, true) }, t("btn.daily")) : null,
      b != null ? h("span", { class: "muted" }, t("home.best", { v: b })) : null)));
}

function drillResults(st) {
  const r = st.result, sprint = st.mode === "sprint";
  const correctMs = st.items.filter((i) => i.correct).reduce((a, i) => a + i.ms, 0);
  const newBest = r.prevBest != null && r.score > r.prevBest;
  const share = r.daily ? t("done.share", { d: new Date().toLocaleDateString(lang() === "zh" ? "zh-CN" : "en-GB", { day: "numeric", month: "short", year: "numeric" }), n: r.score }) : null;
  const copyBtn = share ? h("button", { type: "button", class: "btn", onclick: async (ev) => {
    try { await navigator.clipboard.writeText(`${share}\n${location.href.split("#")[0]}`); ev.target.textContent = t("btn.copied"); } catch { /* clipboard blocked */ }
  } }, t("btn.copy")) : null;
  const chartBox = h("div", null);
  const panel = h("div", { class: "panel done" },
    h("p", { class: "eyebrow" }, t(st.items.length >= 80 ? "done.finished" : "done.timeUp")),
    h("div", { class: "hero" }, String(r.score)),
    h("p", { class: newBest ? "good strong" : "muted" }, newBest ? t("done.newBest") : t("done.best", { n: Math.max(r.prevBest ?? r.score, r.score) })),
    sprint ? null : h("p", null, t("done.counts", { c: r.score, w: r.wrong, s: r.skipped + Math.max(0, 80 - r.n) })),
    r.score ? h("p", { class: "muted" }, t("done.avg", { s: (correctMs / r.score / 1000).toFixed(1) })) : null,
    h("div", { class: "actions" },
      h("button", { type: "button", class: "btn primary", onclick: () => startDrill(st, r.daily != null) }, t("btn.again")),
      copyBtn),
    r.analysis.cats.length ? [
      h("h2", null, t("done.byType")),
      h("table", { class: "data" },
        h("thead", null, h("tr", null, h("th", null, t("th.type")), h("th", { class: "num" }, t("th.answered")), h("th", { class: "num" }, t("th.avg")))),
        h("tbody", null, r.analysis.cats.map((c) => h("tr", null, h("td", null, t(`cat.${c.cat}`)), h("td", { class: "num" }, `${c.correct}/${c.n}`), h("td", { class: "num" }, `${(c.avg / 1000).toFixed(1)} s`))))),
    ] : null,
    r.analysis.slowest.length ? [
      h("h2", null, t("done.slowest")),
      h("ul", { class: "slow" }, r.analysis.slowest.map((i) => h("li", null, h("span", { class: "mono" }, `${L(i.text)} = ${i.answer}`), h("span", { class: "muted" }, `${(i.ms / 1000).toFixed(1)} s`)))),
    ] : null,
    h("h2", null, t("done.chart")),
    chartBox);
  queueMicrotask(() => lineChart(chartBox, store.list(st.mode).filter((x) => x.key === r.key).map((x) => ({ y: x.score, date: x.t })), { label: t("done.chart") }));
  return panel;
}

// ------------------------------------------------------------------ sequences
const SQ = { status: "idle", level: +store.pref.get("seq-level", 2) || 2 };
function levelChips(cur, opts, onpick) {
  return h("div", { class: "row" }, h("span", { class: "label" }, t("level")),
    opts.map((v) => h("button", { type: "button", class: "chip", "aria-pressed": String(cur === v), onclick: () => onpick(v) }, v ? t(`lvl.${v}`) : t("lvl.mixed"))));
}
function startSeq() {
  const r = rng(randomSeed());
  Object.assign(SQ, { list: Array.from({ length: 10 }, () => makeSequence(r, { maxLevel: SQ.level })), i: 0, res: [], phase: "ask", value: "", startAt: Date.now(), status: "run" });
  render();
  focusAnswer();
}
function checkSeq(skip = false) {
  if (SQ.phase !== "ask") return;
  const s = SQ.list[SQ.i];
  if (!skip && !SQ.value.trim()) return;
  SQ.res.push({ ok: !skip && isCorrect(SQ.value, s.answer), given: SQ.value });
  SQ.phase = "fb";
  render();
  $("#seq .next")?.focus();
}
function nextSeq() {
  SQ.i++;
  SQ.value = "";
  if (SQ.i >= SQ.list.length) {
    SQ.status = "done";
    SQ.ms = Date.now() - SQ.startAt;
    store.add("seq", { score: SQ.res.filter((x) => x.ok).length, n: SQ.list.length, ms: SQ.ms, level: SQ.level });
  } else SQ.phase = "ask";
  render();
  focusAnswer();
}
function renderSeq(root) {
  const head = [h("h1", null, t("seq.title")), h("p", { class: "lead" }, t("seq.lead"))];
  if (SQ.status === "run") {
    const s = SQ.list[SQ.i], fb = SQ.phase === "fb" ? SQ.res[SQ.i] : null;
    root.replaceChildren(...head, h("div", { class: "panel run" },
      h("div", { class: "runbar" }, h("span", null, t("seq.q", { i: SQ.i + 1, n: SQ.list.length })), h("span", { class: "score" }, t("run.score", { n: SQ.res.filter((x) => x.ok).length }))),
      h("div", { class: "question seq-terms" }, `${s.shown.map(minus).join(", ")}, ?`),
      fb ? h("div", { class: `feedback ${fb.ok ? "is-ok" : "is-bad"}`, role: "status" },
        h("strong", null, fb.ok ? t("fb.right") : t("fb.wrong", { a: fmt(s.answer) })), " ", t("fb.rule"), " ", L(s.rule))
        : answerBox({ value: SQ.value, numeric: false, onInput: (v) => { SQ.value = v; }, onEnter: () => checkSeq() }),
      h("div", { class: "actions" }, fb
        ? h("button", { type: "button", class: "btn primary next", onclick: nextSeq }, SQ.i + 1 < SQ.list.length ? t("btn.next") : t("btn.results"))
        : [h("button", { type: "button", class: "btn primary", onclick: () => checkSeq() }, t("btn.check")), h("button", { type: "button", class: "btn", onclick: () => checkSeq(true) }, t("btn.skip"))]),
      fb ? null : keypad()));
    return;
  }
  const chartBox = h("div", null);
  const done = SQ.status === "done";
  root.replaceChildren(...head, h("div", { class: "panel" },
    done ? [h("div", { class: "hero" }, `${SQ.res.filter((x) => x.ok).length}/${SQ.list.length}`), h("p", { class: "muted" }, t("seq.done", { c: SQ.res.filter((x) => x.ok).length, n: SQ.list.length, t: clock(SQ.ms) }))] : null,
    levelChips(SQ.level, [1, 2, 3], (v) => { SQ.level = v; store.pref.set("seq-level", v); render(); }),
    h("div", { class: "actions" }, h("button", { type: "button", class: "btn primary", onclick: startSeq }, done ? t("btn.again") : t("btn.start"))),
    h("h2", null, t("seq.chart")), chartBox));
  lineChart(chartBox, store.list("seq").map((x) => ({ y: x.score, date: x.t })), { label: t("seq.chart") });
}

// ------------------------------------------------------------------ probability
const PQ = { status: "idle", level: +store.pref.get("prob-level", 0) || 0 };
function startProb() {
  Object.assign(PQ, { list: makeRound(rng(randomSeed()), 8, PQ.level), i: 0, res: [], phase: "ask", value: "", status: "run" });
  render();
  focusAnswer();
}
function checkProb(reveal = false) {
  if (PQ.phase !== "ask") return;
  const x = PQ.list[PQ.i];
  if (!reveal && !parseAnswer(PQ.value)) return;
  PQ.res.push({ ok: !reveal && isCorrect(PQ.value, x.answer, { sig: 3 }), given: PQ.value });
  PQ.phase = "fb";
  render();
  $("#prob .next")?.focus();
}
function nextProb() {
  PQ.i++;
  PQ.value = "";
  if (PQ.i >= PQ.list.length) {
    PQ.status = "done";
    const c = PQ.res.filter((r) => r.ok).length;
    store.add("prob", { score: c, n: PQ.list.length, pct: Math.round((100 * c) / PQ.list.length), level: PQ.level });
  } else PQ.phase = "ask";
  render();
  focusAnswer();
}
const answerText = (x) => (x.decimal ? approx(x.answer) : showExact(x.answer));
function renderProb(root) {
  const head = [h("h1", null, t("prob.title")), h("p", { class: "lead" }, t("prob.lead"))];
  if (PQ.status === "run") {
    const x = PQ.list[PQ.i], fb = PQ.phase === "fb" ? PQ.res[PQ.i] : null;
    root.replaceChildren(...head, h("div", { class: "panel run" },
      h("div", { class: "runbar" }, h("span", null, t("prob.q", { i: PQ.i + 1, n: PQ.list.length })), h("span", { class: "score" }, t("run.score", { n: PQ.res.filter((r) => r.ok).length }))),
      h("div", { class: "tags" }, h("span", { class: "tag" }, L(x.topic)), h("span", { class: "tag" }, L(LEVELS[x.level]))),
      h("p", { class: "problem" }, L(x.q)),
      fb ? [
        h("div", { class: `feedback ${fb.ok ? "is-ok" : "is-bad"}`, role: "status" }, h("strong", null, fb.ok ? t("fb.right") : t("fb.wrong", { a: answerText(x) }))),
        h("h2", null, t("prob.solution")), h("p", { class: "solution" }, L(x.solution)),
      ] : answerBox({ value: PQ.value, numeric: false, onInput: (v) => { PQ.value = v; }, onEnter: () => checkProb() }),
      h("div", { class: "actions" }, fb
        ? h("button", { type: "button", class: "btn primary next", onclick: nextProb }, PQ.i + 1 < PQ.list.length ? t("btn.next") : t("btn.results"))
        : [h("button", { type: "button", class: "btn primary", onclick: () => checkProb() }, t("btn.check")), h("button", { type: "button", class: "btn", onclick: () => checkProb(true) }, t("btn.show"))]),
      fb ? null : keypad()));
    return;
  }
  const done = PQ.status === "done";
  const chartBox = h("div", null);
  root.replaceChildren(...head, h("div", { class: "panel" },
    done ? [
      h("div", { class: "hero" }, `${PQ.res.filter((r) => r.ok).length}/${PQ.list.length}`),
      h("h2", null, t("prob.review")),
      h("ol", { class: "review" }, PQ.list.map((x, i) => h("li", { class: PQ.res[i].ok ? "is-ok" : "is-bad" },
        h("span", { class: "mark", "aria-hidden": "true" }, PQ.res[i].ok ? "✓" : "✗"), " ", L(x.q), " ", h("span", { class: "muted" }, `→ ${answerText(x)}`)))),
    ] : null,
    levelChips(PQ.level, [0, 1, 2, 3], (v) => { PQ.level = v; store.pref.set("prob-level", v); render(); }),
    h("div", { class: "actions" }, h("button", { type: "button", class: "btn primary", onclick: startProb }, done ? t("btn.again") : t("btn.start"))),
    h("h2", null, t("prob.chart")), chartBox));
  lineChart(chartBox, store.list("prob").map((x) => ({ y: x.pct, date: x.t })), { label: t("prob.chart"), fmt: (v) => `${v}%` });
}

// ------------------------------------------------------------------ market making
const MK = { status: "idle", hints: store.pref.get("mm-hints", "1") === "1", bid: "", ask: "", err: null };
const CARD = { 1: "A", 11: "J", 12: "Q", 13: "K" };
const SUITS = ["♠", "♥", "♦", "♣"];
/** Suits for display: a shuffled order of the four suits for each rank, fixed per game. */
function suitsOf(g) {
  const r = rng(hashSeed(`${g.seed}:suits`));
  const perm = {};
  const seen = {};
  return g.hidden.map((v) => {
    perm[v] ??= r.shuffle([0, 1, 2, 3]);
    seen[v] = (seen[v] ?? -1) + 1;
    return perm[v][seen[v]];
  });
}
function card(v, suit) {
  if (v == null) return h("div", { class: "card down", "aria-label": "?" });
  const red = suit === 1 || suit === 2;
  return h("div", { class: `card up${red ? " red" : ""}`, "aria-label": `${CARD[v] ?? v}${SUITS[suit]} (${v})` },
    h("span", { class: "rank" }, CARD[v] ?? v), h("span", { class: "suit" }, SUITS[suit]));
}
const cardName = (v, s) => `${CARD[v] ?? v}${SUITS[s]} (${v})`;
const toNum = (s) => { const x = parseFloat(String(s).replace(/[−–]/g, "-")); return Number.isFinite(x) ? x : NaN; };
function startMarket() {
  Object.assign(MK, { g: M.newGame(randomSeed()), status: "run", bid: "", ask: "", err: null, bench: null });
  render();
}
function doQuote() {
  const g = MK.g, bid = toNum(MK.bid), ask = toNum(MK.ask);
  const err = M.checkQuote(g, bid, ask);
  if (err) { MK.err = err; render(); return; }
  MK.err = null;
  M.quote(g, bid, ask);
  if (g.done) {
    MK.status = "done";
    MK.bench = M.benchmark(g.seed);
    store.add("market", { pnl: g.pnl, bench: MK.bench, total: g.total });
  }
  render();
}
function renderMarket(root) {
  const head = [h("h1", null, t("mm.title"))];
  const rules = h("ul", { class: "rules" }, ["mm.rule1", "mm.rule2", "mm.rule3", "mm.rule4"].map((k) => h("li", null, t(k))));
  const hintToggle = h("label", { class: "check" }, h("input", { type: "checkbox", checked: MK.hints || null, onchange: (ev) => { MK.hints = ev.target.checked; store.pref.set("mm-hints", MK.hints ? "1" : "0"); render(); } }), " ", t("mm.hints"));
  if (MK.status === "idle") {
    root.replaceChildren(...head, h("div", { class: "panel" }, rules, hintToggle,
      h("div", { class: "actions" }, h("button", { type: "button", class: "btn primary", onclick: startMarket }, t("mm.start")))));
    return;
  }
  const g = MK.g, suits = suitsOf(g), fair = M.publicEstimate(g);
  const cards = h("div", { class: "cards" }, g.hidden.map((v, i) => card(i < g.revealed ? v : null, suits[i])));
  const stat = (label, value) => h("div", { class: "stat" }, h("dt", null, label), h("dd", null, value));
  const stats = h("dl", { class: "stats" },
    stat(t("mm.pos"), signed(g.pos, 0)),
    stat(t("mm.cash"), signed(g.cash)),
    g.done ? null : stat(t("mm.mtm"), signed(g.cash + g.pos * fair.mean)),
    MK.hints && !g.done ? stat(t("mm.fair"), `${fair.mean.toFixed(1)} ± ${fair.sd.toFixed(1)}`) : null);
  const byRound = [];
  for (let i = g.quotes.length - 1; i >= 0; i--) {
    const q = g.quotes[i], trs = g.trades.filter((x) => x.round === q.round);
    byRound.push(h("li", null, h("span", { class: "muted mono" }, `${price(q.bid)} / ${price(q.ask)}`), " ",
      trs.length ? trs.map((x) => t(x.side === "buy" ? "mm.buy" : "mm.sell", { t: x.trader, q: x.qty, p: price(x.price) })).join(" · ") : t("mm.none", { i: q.round + 1 })));
  }
  const log = g.quotes.length ? [h("h2", null, t("mm.log")), h("ol", { class: "log", reversed: true }, byRound)] : null;
  if (g.done) {
    const tp = M.traderPnl(g);
    const chartBox = h("div", null);
    root.replaceChildren(...head, h("div", { class: "panel" }, cards,
      h("p", null, t("mm.total", { n: g.total })),
      h("p", { class: "eyebrow" }, t("mm.pnl")),
      h("div", { class: `hero ${g.pnl >= 0 ? "good" : "bad"}` }, signed(g.pnl)),
      h("p", { class: "muted" }, t("mm.bench", { v: signed(MK.bench) })),
      h("h2", null, t("mm.knew")),
      h("ul", { class: "knew" }, g.traders.map((tr) => h("li", null,
        tr.kind === "informed" ? t("mm.saw", { t: tr.id, c: cardName(g.hidden[tr.knows], suits[tr.knows]) }) : t("mm.random", { t: tr.id }),
        h("span", { class: "muted" }, ` · ${t("mm.theirPnl", { v: signed(tp[tr.id]) })}`)))),
      h("p", { class: "note" }, t("mm.tip")),
      h("div", { class: "actions" }, h("button", { type: "button", class: "btn primary", onclick: startMarket }, t("mm.again")), hintToggle),
      log,
      h("h2", null, t("mm.chart")), chartBox));
    lineChart(chartBox, store.list("market").map((x) => ({ y: x.pnl, date: x.t })), { label: t("mm.chart"), fmt: (v) => signed(v, 0), zero: true });
    return;
  }
  const bidIn = answerBox({ value: MK.bid, label: t("mm.bid"), numeric: false, cls: "answer price-in", onInput: (v) => { MK.bid = v; }, onEnter: doQuote });
  const askIn = answerBox({ value: MK.ask, label: t("mm.ask"), numeric: false, cls: "answer price-in", onInput: (v) => { MK.ask = v; }, onEnter: doQuote });
  const centre = () => {
    const mid = Math.round(fair.mean * 2) / 2;
    MK.bid = String(mid - 2); MK.ask = String(mid + 2);
    render();
  };
  root.replaceChildren(...head, h("div", { class: "panel run" },
    h("div", { class: "runbar" }, h("span", { class: "strong" }, t("mm.round", { i: g.revealed + 1, n: g.o.cards }))),
    cards, stats,
    h("div", { class: "quote" },
      h("label", null, h("span", { class: "label" }, t("mm.bid")), bidIn),
      h("label", null, h("span", { class: "label" }, t("mm.ask")), askIn),
      h("button", { type: "button", class: "btn primary", onclick: doQuote }, t("mm.quote")),
      MK.hints ? h("button", { type: "button", class: "btn", onclick: centre }, t("mm.centre")) : null),
    MK.err ? h("p", { class: "bad", role: "alert" }, t(`mm.err.${MK.err}`)) : null,
    keypad(),
    hintToggle,
    log));
  activeInput = bidIn;
}

// ------------------------------------------------------------------ progress and home
function summary() {
  const sprint = store.list("sprint").filter((x) => x.key === STD_KEY);
  const speed = store.list("speed"), seq = store.list("seq"), prob = store.list("prob"), market = store.list("market");
  const last5 = prob.slice(-5);
  return {
    sprint: best(sprint.map((x) => x.score)),
    speed: best(speed.map((x) => x.score)),
    seq: seq.length ? `${best(seq.map((x) => x.score))}/10` : null,
    prob: last5.length ? `${Math.round((100 * last5.reduce((a, x) => a + x.score, 0)) / last5.reduce((a, x) => a + x.n, 0))}%` : null,
    market: market.length ? signed(market.reduce((a, x) => a + x.pnl, 0) / market.length) : null,
    marketN: market.length,
    streak: store.streak(),
    sprintPts: sprint.map((x) => ({ y: x.score, date: x.t })),
    speedPts: speed.map((x) => ({ y: x.score, date: x.t })),
  };
}
function renderProgress(root) {
  const s = summary();
  const tile = (label, value, sub) => h("div", { class: "tile" }, h("div", { class: "tile-label" }, label), h("div", { class: "tile-value" }, value ?? t("pr.none")), sub ? h("div", { class: "muted small" }, sub) : null);
  const c1 = h("div"), c2 = h("div"), c3 = h("div");
  const fileIn = h("input", { type: "file", accept: "application/json,.json", hidden: true, onchange: async (ev) => {
    const f = ev.target.files[0];
    if (!f) return;
    try { const n = store.importAll(await f.text()); alert(t("pr.imported", { n })); } catch { alert(t("pr.badFile")); }
    render();
  } });
  root.replaceChildren(h("h1", null, t("pr.title")), h("p", { class: "lead" }, t("pr.lead")),
    h("div", { class: "tiles" },
      tile(t("pr.sprint"), s.sprint), tile(t("pr.speed"), s.speed), tile(t("pr.seq"), s.seq),
      tile(t("pr.prob"), s.prob), tile(t("pr.market"), s.market, s.marketN ? t("pr.rounds", { n: s.marketN }) : null), tile(t("pr.streak"), String(s.streak))),
    h("div", { class: "panel" }, h("h2", null, t("pr.sprintChart")), c1, h("h2", null, t("pr.speedChart")), c2, h("h2", null, t("mm.chart")), c3),
    h("div", { class: "actions" },
      h("button", { type: "button", class: "btn", onclick: () => {
        const a = h("a", { href: URL.createObjectURL(new Blob([store.exportAll()], { type: "application/json" })), download: `quant-dojo-${store.ymd()}.json` });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      } }, t("pr.export")),
      h("button", { type: "button", class: "btn", onclick: () => fileIn.click() }, t("pr.import")), fileIn,
      h("button", { type: "button", class: "btn danger", onclick: () => { if (confirm(t("pr.confirm"))) { store.clear(); render(); } } }, t("pr.reset"))));
  lineChart(c1, s.sprintPts, { label: t("pr.sprintChart") });
  lineChart(c2, s.speedPts, { label: t("pr.speedChart") });
  lineChart(c3, store.list("market").map((x) => ({ y: x.pnl, date: x.t })), { label: t("mm.chart"), fmt: (v) => signed(v, 0), zero: true });
}

function renderHome(root) {
  const s = summary();
  const today = store.list("sprint").filter((x) => x.daily === store.ymd());
  const card = (id, value, key = "home.best") => h("a", { class: "mode", href: `#${id}` },
    h("h2", null, t(`card.${id}`)), h("p", null, t(`card.${id}Text`)),
    h("span", { class: "muted small" }, value != null ? t(key, { v: value }) : " "));
  root.replaceChildren(
    h("h1", null, t("home.title")), h("p", { class: "lead" }, t("home.lead")),
    h("div", { class: "daily panel" },
      h("div", null,
        h("h2", null, t("home.daily"), " ", h("span", { class: "muted small" }, new Date().toLocaleDateString(lang() === "zh" ? "zh-CN" : "en-GB", { weekday: "short", day: "numeric", month: "short" }))),
        h("p", null, t("home.dailyText")),
        h("p", { class: "muted small" }, today.length ? t("home.dailyBest", { n: best(today.map((x) => x.score)) }) : t("home.dailyNone"), " · ", s.streak ? t("home.streak", { n: s.streak }) : t("home.streakNone"))),
      h("button", { type: "button", class: "btn primary", onclick: () => startDrill(D.sprint, true) }, t("btn.daily"))),
    h("div", { class: "modes" }, card("sprint", s.sprint), card("speed", s.speed), card("seq", s.seq), card("prob", s.prob, "home.recent"), card("market", s.market, "home.avg")));
}

// ------------------------------------------------------------------ routing, language and theme
const RENDER = {
  home: renderHome, sprint: (root) => renderDrill(root, D.sprint), speed: (root) => renderDrill(root, D.speed),
  seq: renderSeq, prob: renderProb, market: renderMarket, progress: renderProgress,
};
function render() {
  RENDER[view]($(`#${view}`));
  applyStatic();
  $("#langBtn").textContent = t("lang");
}
function go(id) { if (location.hash !== `#${id}`) history.replaceState(null, "", `#${id}`); show(id); }
function show(id) {
  const next = VIEWS.includes(id) ? id : "home";
  if (next === view) return;
  if (view === "sprint" || view === "speed") stopDrill(D[view]);
  view = next;
  for (const v of VIEWS) $(`#${v}`).hidden = v !== view;
  for (const a of document.querySelectorAll("#tabs a")) {
    if (a.getAttribute("href") === `#${view}`) { a.setAttribute("aria-current", "page"); a.scrollIntoView?.({ block: "nearest", inline: "nearest" }); }
    else a.removeAttribute("aria-current");
  }
  render();
  window.scrollTo(0, 0);
  focusAnswer();
}
window.addEventListener("hashchange", () => show(location.hash.slice(1)));

const initialLang = store.pref.get("lang", (navigator.language || "").toLowerCase().startsWith("zh") ? "zh" : "en");
setLang(initialLang);
$("#langBtn").addEventListener("click", () => {
  setLang(lang() === "zh" ? "en" : "zh");
  store.pref.set("lang", lang());
  render();
  focusAnswer();
});
$("#themeBtn").addEventListener("click", () => {
  const dark = document.documentElement.dataset.theme ? document.documentElement.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = dark ? "light" : "dark";
  store.pref.set("theme", document.documentElement.dataset.theme);
});
show(location.hash.slice(1));
