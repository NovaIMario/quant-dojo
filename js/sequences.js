// Number sequences: "what comes next?". Each family can generate a sequence and can check whether
// it explains a list of terms. A sequence is only used when every family that explains the shown
// terms agrees on the next one, so there is a single answer.
import { Q } from "./frac.js";

const LIMIT = 10000;
const diffs = (t) => t.slice(1).map((x, i) => x - t[i]);
const signed = (n) => (n < 0 ? `− ${-n}` : `+ ${n}`);
const num = (n) => (n < 0 ? `−${-n}` : `${n}`);
const list = (xs) => xs.map(num).join(", ");
const PRIMES = (() => {
  const out = [];
  for (let n = 2; out.length < 60; n++) if (out.every((p) => n % p)) out.push(n);
  return out;
})();

/** Predicted next term if the family explains every term, else null. */
export const FITS = {
  arithmetic(t) {
    const d = t[1] - t[0];
    return diffs(t).every((x) => x === d) ? t.at(-1) + d : null;
  },
  geometric(t) {
    if (t[0] === 0) return null;
    const r = new Q(t[1], t[0]);
    for (let i = 1; i < t.length; i++) if (!new Q(t[i]).eq(r.mul(t[i - 1]))) return null;
    const next = r.mul(t.at(-1));
    return next.isInt() ? Number(next.n) : null;
  },
  quadratic(t) {
    if (t.length < 4) return null;
    const d = diffs(t), dd = diffs(d);
    return dd.every((x) => x === dd[0]) ? t.at(-1) + d.at(-1) + dd[0] : null;
  },
  cubic(t) {
    if (t.length < 5) return null;
    const d = diffs(t), dd = diffs(d), ddd = diffs(dd);
    return ddd.every((x) => x === ddd[0]) ? t.at(-1) + d.at(-1) + dd.at(-1) + ddd[0] : null;
  },
  fibonacci(t) {
    for (let i = 2; i < t.length; i++) if (t[i] !== t[i - 1] + t[i - 2]) return null;
    return t.at(-1) + t.at(-2);
  },
  affine(t) {
    if (t[1] === t[0]) return null;
    const m = new Q(t[2] - t[1], t[1] - t[0]);
    const c = new Q(t[1]).sub(m.mul(t[0]));
    for (let i = 1; i < t.length; i++) if (!new Q(t[i]).eq(m.mul(t[i - 1]).add(c))) return null;
    const next = m.mul(t.at(-1)).add(c);
    return next.isInt() ? Number(next.n) : null;
  },
  interleaved(t) {
    if (t.length < 6) return null;
    const even = t.filter((_, i) => i % 2 === 0), odd = t.filter((_, i) => i % 2 === 1);
    const fe = FITS.arithmetic(even), fo = FITS.arithmetic(odd);
    if (fe == null || fo == null) return null;
    return t.length % 2 === 0 ? fe : fo;
  },
  alternating(t) {
    // +a and ×b in turn, starting with either
    for (const addFirst of [true, false]) {
      let a, b;
      if (addFirst) { a = t[1] - t[0]; if (t[1] === 0) continue; b = new Q(t[2], t[1]); }
      else { if (t[0] === 0) continue; b = new Q(t[1], t[0]); a = t[2] - t[1]; }
      if (!b.isInt() || b.eq(1) || b.eq(0) || a === 0) continue;
      let ok = true;
      for (let i = 1; i < t.length && ok; i++) {
        const add = (i % 2 === 1) === addFirst;
        ok = add ? t[i] === t[i - 1] + a : new Q(t[i]).eq(b.mul(t[i - 1]));
      }
      if (!ok) continue;
      const add = (t.length % 2 === 1) === addFirst;
      return add ? t.at(-1) + a : Number(b.mul(t.at(-1)).n);
    }
    return null;
  },
  geomDiffs(t) {
    const d = diffs(t);
    if (d.length < 3) return null;
    const nd = FITS.geometric(d);
    return nd == null ? null : t.at(-1) + nd;
  },
  factorialish(t) {
    if (t.some((x) => x === 0)) return null;
    const ratios = [];
    for (let i = 1; i < t.length; i++) {
      const r = new Q(t[i], t[i - 1]);
      if (!r.isInt()) return null;
      ratios.push(Number(r.n));
    }
    if (ratios.length < 3) return null;
    const nr = FITS.arithmetic(ratios);
    return nr == null ? null : t.at(-1) * nr;
  },
  primes(t) {
    const i = PRIMES.indexOf(t[0]);
    if (i < 0 || i + t.length >= PRIMES.length) return null;
    return t.every((x, k) => x === PRIMES[i + k]) ? PRIMES[i + t.length] : null;
  },
};

const series = (n, f) => Array.from({ length: n }, (_, i) => f(i));

/** Generators: each returns { terms (shown + next), rule: {en, zh} }. */
export const FAMILIES = {
  arithmetic: { level: 1, gen(r) {
    const a = r.int(-20, 60);
    let d; do d = r.int(-15, 15); while (d === 0 || Math.abs(d) === 1);
    return { terms: series(7, (i) => a + i * d), rule: d > 0
      ? { en: `Add ${d} each time.`, zh: `每次加 ${d}。` }
      : { en: `Subtract ${-d} each time.`, zh: `每次减 ${-d}。` } };
  } },
  geometric: { level: 1, gen(r) {
    const ratio = r.pick([2, 3, -2, 4, -3]);
    const a = r.int(1, Math.abs(ratio) >= 4 ? 3 : 7) * (r.chance(0.2) ? -1 : 1);
    return { terms: series(7, (i) => a * ratio ** i), rule: { en: `Multiply by ${num(ratio)} each time.`, zh: `每次乘以 ${num(ratio)}。` } };
  } },
  quadratic: { level: 1, gen(r) {
    const t0 = r.int(-10, 30), d0 = r.int(-6, 10);
    let k; do k = r.int(-3, 5); while (k === 0);
    const t = [t0];
    for (let i = 0; i < 6; i++) t.push(t.at(-1) + d0 + i * k);
    const gaps = list(series(4, (i) => d0 + i * k));
    return { terms: t, rule: { en: `The gaps between terms change by ${num(k)} each time: ${gaps}, …`, zh: `相邻两项之差每次变化 ${num(k)}：${gaps}，……` } };
  } },
  cubic: { level: 2, gen(r) {
    const s = r.int(1, 4), c = r.int(-10, 10), a = r.pick([1, 1, 1, 2]);
    const f = (i) => a * (i + s) ** 3 + c;
    const desc = `${a === 1 ? "" : `${a} × `}n³ ${c ? signed(c) : ""}`.trim();
    return { terms: series(7, f), rule: { en: `Cubes: ${desc} for n = ${s}, ${s + 1}, ${s + 2}, …`, zh: `立方数：${desc}，n = ${s}, ${s + 1}, ${s + 2}, ……` } };
  } },
  fibonacci: { level: 1, gen(r) {
    const t = [r.int(1, 9), r.int(1, 12)];
    while (t.length < 7) t.push(t.at(-1) + t.at(-2));
    return { terms: t, rule: { en: "Each term is the sum of the two before it.", zh: "每一项等于前两项之和。" } };
  } },
  affine: { level: 2, gen(r) {
    const m = r.pick([2, 2, 3, -2]);
    let c; do c = r.int(-6, 6); while (c === 0);
    const t = [r.int(1, m === 3 ? 4 : 9)];
    while (t.length < 7) t.push(m * t.at(-1) + c);
    return { terms: t, rule: { en: `Multiply by ${num(m)}, then ${c > 0 ? `add ${c}` : `subtract ${-c}`}.`, zh: `乘以 ${num(m)}，再${c > 0 ? `加 ${c}` : `减 ${-c}`}。` } };
  } },
  interleaved: { level: 2, gen(r) {
    const a = r.int(1, 30), b = r.int(1, 30);
    let d1, d2;
    do { d1 = r.int(-9, 9); d2 = r.int(-9, 9); } while (d1 === 0 || d2 === 0 || d1 === d2);
    const t = series(8, (i) => (i % 2 === 0 ? a + (i / 2) * d1 : b + ((i - 1) / 2) * d2));
    const say = (d) => (d > 0 ? `adds ${d}` : `subtracts ${-d}`);
    const sayZh = (d) => (d > 0 ? `加 ${d}` : `减 ${-d}`);
    return { terms: t, rule: { en: `Two sequences take turns: one ${say(d1)} each time, the other ${say(d2)}.`, zh: `两个数列交替出现：一个每次${sayZh(d1)}，另一个每次${sayZh(d2)}。` } };
  } },
  alternating: { level: 2, gen(r) {
    const a = r.int(1, 9), b = r.pick([2, 3]), addFirst = r.chance(0.5);
    const t = [r.int(1, 9)];
    for (let i = 1; t.length < 8; i++) t.push((i % 2 === 1) === addFirst ? t.at(-1) + a : t.at(-1) * b);
    return { terms: t, rule: addFirst
      ? { en: `Add ${a}, then multiply by ${b}, and repeat.`, zh: `先加 ${a}，再乘以 ${b}，如此交替。` }
      : { en: `Multiply by ${b}, then add ${a}, and repeat.`, zh: `先乘以 ${b}，再加 ${a}，如此交替。` } };
  } },
  geomDiffs: { level: 2, gen(r) {
    const d0 = r.int(1, 5) * (r.chance(0.2) ? -1 : 1), qq = r.pick([2, 3]);
    const t = [r.int(-5, 20)];
    for (let i = 0; t.length < 7; i++) t.push(t.at(-1) + d0 * qq ** i);
    return { terms: t, rule: { en: `The gaps multiply by ${qq} each time: ${list(series(4, (i) => d0 * qq ** i))}, …`, zh: `相邻两项之差每次乘以 ${qq}：${list(series(4, (i) => d0 * qq ** i))}，……` } };
  } },
  factorialish: { level: 3, gen(r) {
    const r0 = r.int(1, 3);
    const t = [r.int(1, 3)];
    for (let i = 0; t.length < 7; i++) t.push(t.at(-1) * (r0 + i));
    return { terms: t, rule: { en: `Multiply by ${r0}, then ${r0 + 1}, then ${r0 + 2}, and so on.`, zh: `依次乘以 ${r0}、${r0 + 1}、${r0 + 2}……` } };
  } },
  primes: { level: 2, gen(r) {
    const i = r.int(0, 18);
    return { terms: PRIMES.slice(i, i + 7), rule: { en: "Consecutive prime numbers.", zh: "连续的质数。" } };
  } },
};

/** Every distinct prediction the families make for these terms. */
export function predictions(shown) {
  const out = new Set();
  for (const f of Object.values(FITS)) {
    const p = f(shown);
    if (p != null) out.add(p);
  }
  return out;
}

/** A sequence with exactly one sensible next term: { family, shown, answer, rule }. */
export function makeSequence(r, { maxLevel = 3 } = {}) {
  const names = Object.keys(FAMILIES).filter((k) => FAMILIES[k].level <= maxLevel);
  for (let tries = 0; tries < 200; tries++) {
    const family = r.pick(names);
    const { terms, rule } = FAMILIES[family].gen(r);
    if (!terms.every((x) => Number.isInteger(x) && Math.abs(x) <= LIMIT)) continue;
    const shown = terms.slice(0, -1), answer = terms.at(-1);
    if (shown.every((x) => x === shown[0]) || FITS[family](shown) !== answer) continue; // not constant; the stated rule must fit
    const p = predictions(shown);
    if (p.size !== 1 || !p.has(answer)) continue;
    return { family, shown, answer: new Q(answer), rule };
  }
  throw new Error("could not make an unambiguous sequence");
}
