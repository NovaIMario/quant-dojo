// Mental arithmetic questions: the 2-minute sprint (the classic trading-interview drill) and a
// harder mixed test of 80 questions in 8 minutes (decimals, fractions, percentages, squares).
import { Q, gcd, parseAnswer } from "./frac.js";

const D = (s) => parseAnswer(s);
const minus = (n) => (n < 0 ? `−${-n}` : `${n}`);
const same = (s) => ({ en: s, zh: s });

export const SPRINT_DEFAULTS = {
  seconds: 120,
  ops: ["add", "sub", "mul", "div"],
  add: [2, 100, 2, 100], // a in [2,100] + b in [2,100]; subtraction is the reverse
  mul: [2, 12, 2, 100], // a in [2,12] × b in [2,100]; division is the reverse
};

/** One sprint question: { text, answer (Q), cat }. */
export function sprintQuestion(r, cfg = SPRINT_DEFAULTS) {
  const op = r.pick(cfg.ops);
  if (op === "add" || op === "sub") {
    const [a0, a1, b0, b1] = cfg.add;
    const a = r.int(a0, a1), b = r.int(b0, b1);
    return op === "add"
      ? { text: same(`${a} + ${b}`), answer: new Q(a + b), cat: "add" }
      : { text: same(`${a + b} − ${a}`), answer: new Q(b), cat: "sub" };
  }
  const [a0, a1, b0, b1] = cfg.mul;
  const a = r.int(a0, a1), b = r.int(b0, b1);
  return op === "mul"
    ? { text: same(`${a} × ${b}`), answer: new Q(a * b), cat: "mul" }
    : { text: same(`${a * b} ÷ ${a}`), answer: new Q(b), cat: "div" };
}

const unitFracs = [2, 3, 4, 5, 6, 8, 10, 12];
const coprimeNum = (r, den) => { let n; do n = r.int(1, den - 1); while (gcd(n, den) !== 1n); return n; };

/** The harder mixed deck: each generator returns { text: {en, zh}, answer (Q), cat }. */
export const SPEED_GENERATORS = {
  mul2(r) {
    const a = r.int(12, 99), b = r.int(12, 99);
    return { text: same(`${a} × ${b}`), answer: new Q(a * b), cat: "mul2" };
  },
  addsub3(r) {
    const a = r.int(101, 999);
    let b; do b = r.int(101, 999); while (b === a);
    return r.chance(0.5)
      ? { text: same(`${a} + ${b}`), answer: new Q(a + b), cat: "addsub3" }
      : { text: same(`${Math.max(a, b)} − ${Math.min(a, b)}`), answer: new Q(Math.abs(a - b)), cat: "addsub3" };
  },
  decmul(r) {
    const a = r.pick(["0.2", "0.25", "0.4", "0.5", "0.75", "1.2", "1.25", "1.5", "2.5", "0.125", "0.05", "0.3"]);
    const b = r.int(3, 96);
    return { text: same(`${a} × ${b}`), answer: D(a).mul(b), cat: "decimal" };
  },
  decdiv(r) {
    const b = r.pick(["0.2", "0.25", "0.3", "0.4", "0.5", "0.6", "0.7", "0.8", "0.9", "1.2", "1.5", "2.5"]);
    const ans = r.int(2, 24);
    const a = D(b).mul(ans);
    return { text: same(`${fmtPlain(a)} ÷ ${b}`), answer: new Q(ans), cat: "decimal" };
  },
  fracOf(r) {
    const den = r.pick([3, 4, 5, 6, 8, 12, 16]);
    const num = coprimeNum(r, den);
    const k = r.int(2, 15);
    const base = den * k;
    return { text: { en: `${num}/${den} of ${base}`, zh: `${base} 的 ${num}/${den}` }, answer: new Q(num * k), cat: "fraction" };
  },
  pctOf(r) {
    const p = r.pick(["5", "10", "12.5", "15", "20", "25", "30", "35", "40", "45", "60", "75", "120"]);
    const base = p === "12.5" ? 8 * r.int(3, 40) : 20 * r.int(2, 30);
    return { text: { en: `${p}% of ${base}`, zh: `${base} 的 ${p}%` }, answer: D(p).mul(base).div(100), cat: "percent" };
  },
  fracAdd(r) {
    const b = r.pick(unitFracs), d = r.pick(unitFracs.filter((x) => x !== b));
    const a = coprimeNum(r, b), c = coprimeNum(r, d);
    const x = new Q(a, b), y = new Q(c, d);
    const plus = r.chance(0.6) || x.cmp(y) <= 0;
    const [p, s] = plus ? [x.add(y), "+"] : [x.sub(y), "−"];
    return { text: same(`${a}/${b} ${s} ${c}/${d}`), answer: p, cat: "fraction" };
  },
  square(r) {
    const a = r.int(13, 99);
    return { text: same(`${a}²`), answer: new Q(a * a), cat: "square" };
  },
  root(r) {
    const a = r.int(13, 99);
    return { text: same(`√${a * a}`), answer: new Q(a), cat: "square" };
  },
  linear(r) {
    const a = r.int(2, 12), x = r.int(-9, 20), b = r.int(-30, 40);
    const c = a * x + b;
    const lhs = `${a}x ${b < 0 ? "−" : "+"} ${Math.abs(b)} = ${minus(c)}`;
    return { text: { en: `${lhs}, x = ?`, zh: `${lhs}，x = ?` }, answer: new Q(x), cat: "algebra" };
  },
  bigdiv(r) {
    const b = r.int(12, 49), ans = r.int(12, 99);
    return { text: same(`${b * ans} ÷ ${b}`), answer: new Q(ans), cat: "division" };
  },
};

export function speedQuestion(r) {
  return SPEED_GENERATORS[r.pick(Object.keys(SPEED_GENERATORS))](r);
}

/** A decimal without the typographic minus, e.g. 4.5 (used inside question text). */
function fmtPlain(x) {
  if (x.isInt()) return `${x.n}`;
  return (x.toNumber()).toString();
}

/** Average answer time per category and the slowest questions, from a list of answered items. */
export function analyse(items) {
  const byCat = new Map();
  for (const it of items) {
    const c = byCat.get(it.cat) ?? { cat: it.cat, n: 0, correct: 0, ms: 0 };
    c.n++;
    if (it.correct) c.correct++;
    c.ms += it.ms;
    byCat.set(it.cat, c);
  }
  const cats = [...byCat.values()].map((c) => ({ ...c, avg: c.ms / c.n })).sort((a, b) => b.avg - a.avg);
  const slowest = items.filter((i) => i.correct).sort((a, b) => b.ms - a.ms).slice(0, 5);
  return { cats, slowest };
}
