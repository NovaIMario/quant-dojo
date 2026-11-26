// Every probability template is checked against an independent method: brute-force enumeration,
// an exact distribution, or a seeded simulation (agreement within 5 standard errors).
import test from "node:test";
import assert from "node:assert/strict";
import { TEMPLATES, makeRound, conway, firstToAppear, waitFor } from "../js/prob.js";
import { Q, q, choose, fmt, approx } from "../js/frac.js";
import { rng } from "../js/rng.js";

const R = rng(20261126);
const N_SIM = 12000;

function simulate(n, f) {
  let s = 0, s2 = 0;
  for (let i = 0; i < n; i++) { const x = f(); s += x; s2 += x * x; }
  const mean = s / n;
  return { mean, se: Math.sqrt(Math.max(s2 / n - mean * mean, 1e-12) / n) };
}
function agrees(sim, exact, msg) {
  const v = exact.toNumber();
  assert.ok(Math.abs(sim.mean - v) <= 5 * sim.se + 1e-9, `${msg}: simulated ${sim.mean} vs exact ${v}`);
}
const die = (d) => 1 + Math.floor(R() * d);
const coin = () => (R() < 0.5 ? "H" : "T");
function* product(d, n) { // all n-tuples of 1..d
  const a = new Array(n).fill(1);
  while (true) {
    yield a;
    let i = n - 1;
    while (i >= 0 && a[i] === d) a[i--] = 1;
    if (i < 0) return;
    a[i]++;
  }
}
function* combos(n, k, start = 0, acc = []) {
  if (acc.length === k) { yield acc; return; }
  for (let i = start; i <= n - (k - acc.length); i++) { acc.push(i); yield* combos(n, k, i + 1, acc); acc.pop(); }
}
function* perms(arr) {
  if (arr.length <= 1) { yield arr; return; }
  for (let i = 0; i < arr.length; i++) for (const p of perms([...arr.slice(0, i), ...arr.slice(i + 1)])) yield [arr[i], ...p];
}
const rank = (c) => c >> 2, suit = (c) => c & 3; // rank 0 = 2 … 11 = K, 12 = A; suits 0,1 red

const CHECK = {
  dice2({ s }, ans) {
    let c = 0;
    for (const [a, b] of product(6, 2)) if (a + b === s) c++;
    assert.ok(q(c, 36).eq(ans));
  },
  dice3({ s }, ans) {
    let c = 0;
    for (const t of product(6, 3)) if (t[0] + t[1] + t[2] === s) c++;
    assert.ok(q(c, 216).eq(ans));
  },
  atLeastOne({ d, n, k }, ans) {
    if (d ** n <= 2e5) {
      let c = 0;
      for (const t of product(d, n)) if (t.some((x) => (k === 1 ? x === d : x <= 2))) c++;
      assert.ok(q(c, d ** n).eq(ans));
    } else {
      agrees(simulate(N_SIM, () => +[...Array(n)].some(() => { const x = die(d); return k === 1 ? x === d : x <= 2; })), ans, "atLeastOne");
    }
  },
  waitFace({ d, k }, ans) {
    agrees(simulate(N_SIM, () => { let n = 1; while (die(d) < k) n++; return n; }), ans, "waitFace");
  },
  coupon({ d }, ans) {
    agrees(simulate(N_SIM, () => { const seen = new Set(); let n = 0; while (seen.size < d) { seen.add(die(d)); n++; } return n; }), ans, "coupon");
  },
  maxMin({ d, isMax }, ans) {
    let s = 0;
    for (const [a, b] of product(d, 2)) s += isMax ? Math.max(a, b) : Math.min(a, b);
    assert.ok(q(s, d * d).eq(ans));
  },
  reroll({ d, rolls }, ans) {
    // best of all threshold strategies, by direct enumeration
    const one = q(d + 1, 2);
    const keepAbove = (t, after) => { let s = new Q(0); for (let x = 1; x <= d; x++) s = s.add(x >= t ? q(x) : after); return s.div(d); };
    let best = new Q(0);
    if (rolls === 2) { for (let t = 1; t <= d + 1; t++) { const v = keepAbove(t, one); if (v.cmp(best) > 0) best = v; } }
    else for (let t2 = 1; t2 <= d + 1; t2++) { const v2 = keepAbove(t2, one); for (let t1 = 1; t1 <= d + 1; t1++) { const v = keepAbove(t1, v2); if (v.cmp(best) > 0) best = v; } }
    assert.ok(best.eq(ans), `${best} vs ${ans}`);
  },
  cards2({ kind }, ans) {
    const pred = {
      "both aces": (a, b) => rank(a) === 12 && rank(b) === 12,
      "both hearts": (a, b) => suit(a) === 0 && suit(b) === 0,
      "the same suit": (a, b) => suit(a) === suit(b),
      "a pair (the same rank)": (a, b) => rank(a) === rank(b),
      "the same colour": (a, b) => (suit(a) < 2) === (suit(b) < 2),
      "an ace and a king": (a, b) => (rank(a) === 12 && rank(b) === 11) || (rank(a) === 11 && rank(b) === 12),
      "at least one ace": (a, b) => rank(a) === 12 || rank(b) === 12,
    }[kind];
    let c = 0;
    for (let a = 0; a < 52; a++) for (let b = 0; b < 52; b++) if (a !== b && pred(a, b)) c++;
    assert.ok(q(c, 52 * 51).eq(ans), kind);
  },
  cardsK({ k, kind }, ans) {
    const pred = {
      "they are all hearts": (h) => h.every((c) => suit(c) === 0),
      "they are all the same suit": (h) => h.every((c) => suit(c) === suit(h[0])),
      "none of them is an ace": (h) => h.every((c) => rank(c) !== 12),
      "they are all red": (h) => h.every((c) => suit(c) < 2),
    }[kind];
    if (k <= 4) {
      let c = 0, tot = 0;
      for (const h of combos(52, k)) { tot++; if (pred(h)) c++; }
      assert.ok(q(c, tot).eq(ans), kind);
    } else {
      agrees(simulate(N_SIM, () => +pred(R.shuffle([...Array(52).keys()]).slice(0, k))), ans, kind);
    }
  },
  urn({ red, blue, k, j }, ans) {
    let c = 0, tot = 0;
    for (const h of combos(red + blue, k)) { tot++; if (h.filter((x) => x < red).length === j) c++; }
    assert.ok(q(c, tot).eq(ans));
  },
  bayes({ N, s, f }, ans) {
    const pD = q(1, N), pos = pD.mul(q(s, 100)), fpos = q(1).sub(pD).mul(q(f, 100));
    assert.ok(pos.div(pos.add(fpos)).eq(ans));
  },
  coinPattern({ pattern }, ans) {
    agrees(simulate(N_SIM, () => { let s = ""; while (!s.endsWith(pattern)) s += coin(); return s.length; }), ans, pattern);
  },
  penney({ a, b }, ans) {
    const AA = conway(a, a), AB = conway(a, b), BB = conway(b, b), BA = conway(b, a);
    assert.ok(q(BB - BA, BB - BA + AA - AB).eq(ans), `Conway vs Markov for ${a} v ${b}`);
    agrees(simulate(4000, () => { let s = ""; for (;;) { s += coin(); if (s.endsWith(a)) return 1; if (s.endsWith(b)) return 0; } }), ans, `${a} v ${b}`);
  },
  ruin({ kind, p, a, N }, ans) {
    const pw = kind === "biased" ? p.toNumber() : 0.5;
    agrees(simulate(N_SIM, () => {
      let x = a, n = 0;
      while (x > 0 && x < N) { x += R() < pw ? 1 : -1; n++; }
      return kind === "duration" ? n : +(x === N);
    }), ans, `ruin ${kind}`);
  },
  derange({ n }, ans) {
    let c = 0, tot = 0;
    for (const pm of perms([...Array(n).keys()])) { tot++; if (pm.every((x, i) => x !== i)) c++; }
    assert.ok(q(c, tot).eq(ans));
  },
  birthday({ n }, ans) {
    let all = 1;
    for (let i = 0; i < n; i++) all *= (365 - i) / 365;
    assert.ok(Math.abs(1 - all - ans.toNumber()) < 1e-12);
  },
  distinct({ d, n }, ans) {
    let s = 0;
    for (const t of product(d, n)) s += new Set(t).size;
    assert.ok(q(s, d ** n).eq(ans));
  },
  runsHH({ n }, ans) {
    let s = 0;
    for (let m = 0; m < 2 ** n; m++) for (let i = 0; i + 1 < n; i++) if ((m >> i) & 1 && (m >> (i + 1)) & 1) s++;
    assert.ok(q(s, 2 ** n).eq(ans));
  },
  stick({ kind, L }, ans) {
    const f = {
      short: () => { const u = R() * L; return Math.min(u, L - u); },
      long: () => { const u = R() * L; return Math.max(u, L - u); },
      gap: () => Math.abs(R() - R()) * L,
      triangle: () => { const [x, y] = [R(), R()].sort((a, b) => a - b); return +(Math.max(x, y - x, 1 - y) < 0.5); },
    }[kind];
    agrees(simulate(N_SIM, f), ans, `stick ${kind}`);
  },
  kelly({ p, odds }, ans) {
    const pp = p.toNumber(), b = Number(odds) - 1;
    const g = (f) => pp * Math.log(1 + f * b) + (1 - pp) * Math.log(1 - f);
    let lo = 0, hi = 0.999;
    for (let i = 0; i < 200; i++) { const m1 = lo + (hi - lo) / 3, m2 = hi - (hi - lo) / 3; if (g(m1) < g(m2)) lo = m1; else hi = m2; }
    assert.ok(Math.abs((lo + hi) / 2 - ans.toNumber()) < 1e-6);
  },
  firstCard({ k }, ans) {
    let e = new Q(0);
    for (let j = 1; j <= 52 - k + 1; j++) e = e.add(new Q(BigInt(j) * choose(52 - j, k - 1), choose(52, k)));
    assert.ok(e.eq(ans), `${e} vs ${ans}`);
  },
  beat({ d }, ans) {
    let c = 0;
    for (const [a, b] of product(d, 2)) if (a > b) c++;
    assert.ok(q(c, d * d).eq(ans));
  },
  repeat({ d }, ans) {
    agrees(simulate(N_SIM, () => { let prev = die(d), n = 1; for (;;) { const x = die(d); n++; if (x === prev) return n; prev = x; } }), ans, "repeat");
  },
  condDice({ k }, ans) {
    let s = 0, c = 0;
    for (const [a, b] of product(6, 2)) if (a === k || b === k) { s += a + b; c++; }
    assert.ok(q(s, c).eq(ans));
  },
};

test("every template has an independent check", () => {
  for (const t of TEMPLATES) assert.ok(CHECK[t.id], `no check for ${t.id}`);
});

for (const t of TEMPLATES) {
  test(`template ${t.id}: answers agree with an independent method`, () => {
    for (let i = 0; i < 30; i++) {
      const x = t.make(R);
      assert.ok(x.answer instanceof Q && x.answer.cmp(0) > 0, "positive exact answer");
      for (const l of ["en", "zh"]) {
        assert.ok(x.q[l].length > 20 && x.solution[l].length > 20, `${l} text`);
        const shown = x.decimal ? approx(x.answer) : fmt(x.answer);
        assert.ok(x.solution[l].includes(shown), `${t.id} ${l} solution shows the answer ${shown}: ${x.solution[l]}`);
      }
      CHECK[t.id](x.p, x.answer);
    }
  });
}

test("Conway's formula agrees with the exact Markov chain for every pair of 3-flip patterns", () => {
  const all = ["HHH", "HHT", "HTH", "HTT", "THH", "THT", "TTH", "TTT"];
  for (const a of all) for (const b of all) if (a !== b) {
    const AA = conway(a, a), AB = conway(a, b), BB = conway(b, b), BA = conway(b, a);
    assert.ok(q(BB - BA, BB - BA + AA - AB).eq(firstToAppear(a, b)), `${a} v ${b}`);
  }
  assert.ok(firstToAppear("HHH", "THH").eq(q(1, 8)), "THH beats HHH 7 times in 8");
});

test("classic waiting times", () => {
  assert.equal(waitFor("HH").value, 6);
  assert.equal(waitFor("HT").value, 4);
  assert.equal(waitFor("HHH").value, 14);
  assert.equal(waitFor("HTH").value, 10);
});

test("rounds use different templates and respect the level", () => {
  const r = rng(5);
  const round = makeRound(r, 8, 0);
  assert.equal(new Set(round.map((x) => x.id)).size, 8);
  for (const lvl of [1, 2, 3]) for (const x of makeRound(r, 8, lvl)) assert.equal(x.level, lvl);
});
