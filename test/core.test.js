// Fractions, answer checking, arithmetic drills, sequences and the market-making game.
import test from "node:test";
import assert from "node:assert/strict";
import { Q, q, parseAnswer, isCorrect, fmt, approx, choose, factorial } from "../js/frac.js";
import { rng, hashSeed } from "../js/rng.js";
import { sprintQuestion, speedQuestion, SPEED_GENERATORS, SPRINT_DEFAULTS, analyse } from "../js/arith.js";
import { FITS, FAMILIES, makeSequence, predictions } from "../js/sequences.js";
import * as M from "../js/market.js";

test("fractions: arithmetic, normal form and formatting", () => {
  assert.equal(q(6, -8).toString(), "-3/4");
  assert.ok(q(1, 6).add(q(1, 3)).eq(q(1, 2)));
  assert.ok(q(5, 6).pow(3).eq(q(125, 216)));
  assert.equal(fmt(q(17, 4)), "4.25");
  assert.equal(fmt(q(5, 36)), "5/36");
  assert.equal(fmt(q(-3)), "−3");
  assert.equal(approx(q(5, 36)), "0.1389");
  assert.equal(choose(52, 5), 2598960n);
  assert.equal(factorial(7), 5040n);
  const huge = new Q(10n ** 400n + 1n, 3n * 10n ** 400n);
  assert.ok(Math.abs(huge.toNumber() - 1 / 3) < 1e-15);
});

test("typed answers: fractions, decimals, percentages and minus signs", () => {
  assert.ok(parseAnswer("5/36").eq(q(5, 36)));
  assert.ok(parseAnswer(" 0.25 ").eq(q(1, 4)));
  assert.ok(parseAnswer(".5").eq(q(1, 2)));
  assert.ok(parseAnswer("12.5%").eq(q(1, 8)));
  assert.ok(parseAnswer("−7").eq(q(-7)));
  assert.ok(parseAnswer("1,000").eq(q(1000)));
  for (const bad of ["", "abc", "1/0", "1.2.3", "-", "/"]) assert.equal(parseAnswer(bad), null, bad);
  const p = q(671, 1296); // 0.51775…
  assert.ok(isCorrect("671/1296", p));
  assert.ok(isCorrect("0.518", p, { sig: 3 }));
  assert.ok(isCorrect("51.8%", p, { sig: 3 }));
  assert.ok(!isCorrect("0.52", p, { sig: 3 }), "2 significant figures is not enough");
  assert.ok(!isCorrect("0.518", p), "decimals need sig to count");
  assert.ok(isCorrect("4.25", q(17, 4)));
});

test("sprint questions are right and within the chosen ranges", () => {
  const r = rng(1);
  const evalText = (s) => {
    const [a, op, b] = s.split(" ");
    return { "+": +a + +b, "−": a - b, "×": a * b, "÷": a / b }[op];
  };
  for (let i = 0; i < 5000; i++) {
    const x = sprintQuestion(r, SPRINT_DEFAULTS);
    const v = evalText(x.text.en);
    assert.ok(x.answer.eq(q(v)), x.text.en);
    assert.ok(Number.isInteger(v) && v >= 0, x.text.en);
  }
  const onlyMul = { ...SPRINT_DEFAULTS, ops: ["mul"], mul: [3, 3, 10, 10] };
  assert.equal(sprintQuestion(r, onlyMul).text.en, "3 × 10");
});

test("the harder deck's answers are exact", () => {
  const r = rng(2);
  const value = (en) => {
    let m;
    if ((m = en.match(/^(\d+)\/(\d+) of (\d+)$/))) return (m[1] / m[2]) * m[3];
    if ((m = en.match(/^([\d.]+)% of (\d+)$/))) return (m[1] / 100) * m[2];
    if ((m = en.match(/^(\d+)x ([+−]) (\d+) = (−?\d+), x = \?$/))) {
      const c = Number(m[4].replace("−", "-")), b = m[2] === "+" ? +m[3] : -m[3];
      return (c - b) / m[1];
    }
    if ((m = en.match(/^(\d+)²$/))) return m[1] ** 2;
    if ((m = en.match(/^√(\d+)$/))) return Math.sqrt(m[1]);
    if ((m = en.match(/^(\d+)\/(\d+) ([+−]) (\d+)\/(\d+)$/))) return m[1] / m[2] + (m[3] === "+" ? 1 : -1) * (m[4] / m[5]);
    const [a, op, b] = en.split(" ");
    return { "+": +a + +b, "−": a - b, "×": a * b, "÷": a / b }[op];
  };
  const seen = new Set();
  for (let i = 0; i < 4000; i++) {
    const x = speedQuestion(r);
    seen.add(x.cat);
    const v = value(x.text.en);
    assert.ok(Number.isFinite(v), x.text.en);
    assert.ok(Math.abs(x.answer.toNumber() - v) < 1e-9, `${x.text.en} = ${v}, not ${x.answer}`);
    assert.ok(x.answer.cmp(0) > 0 || x.cat === "algebra", x.text.en);
  }
  assert.equal(seen.size, new Set(Object.values(SPEED_GENERATORS).map((g) => g(rng(3)).cat)).size);
});

test("drill analysis finds the slow categories", () => {
  const a = analyse([
    { cat: "mul", ms: 4000, correct: true, text: "7 × 86" },
    { cat: "mul", ms: 2000, correct: true, text: "3 × 4" },
    { cat: "add", ms: 1000, correct: true, text: "2 + 2" },
  ]);
  assert.equal(a.cats[0].cat, "mul");
  assert.equal(a.cats[0].avg, 3000);
  assert.equal(a.slowest[0].text, "7 × 86");
});

test("sequence fits on known examples", () => {
  assert.equal(FITS.arithmetic([3, 7, 11, 15]), 19);
  assert.equal(FITS.geometric([3, -6, 12, -24]), 48);
  assert.equal(FITS.quadratic([1, 4, 9, 16, 25]), 36);
  assert.equal(FITS.cubic([1, 8, 27, 64, 125]), 216);
  assert.equal(FITS.fibonacci([2, 3, 5, 8, 13]), 21);
  assert.equal(FITS.affine([3, 7, 15, 31]), 63);
  assert.equal(FITS.interleaved([1, 10, 3, 9, 5, 8]), 7);
  assert.equal(FITS.alternating([2, 5, 10, 13, 26, 29]), 58);
  assert.equal(FITS.geomDiffs([1, 2, 4, 8, 16]), 32);
  assert.equal(FITS.factorialish([1, 1, 2, 6, 24, 120]), 720);
  assert.equal(FITS.primes([11, 13, 17, 19]), 23);
  assert.equal(FITS.arithmetic([1, 2, 4]), null);
});

test("generated sequences have exactly one sensible next term", () => {
  const r = rng(7);
  const families = new Set();
  for (let i = 0; i < 3000; i++) {
    const s = makeSequence(r, { maxLevel: 1 + (i % 3) });
    families.add(s.family);
    assert.ok(FAMILIES[s.family].level <= 1 + (i % 3));
    assert.ok(s.shown.length >= 6 && s.shown.every(Number.isInteger));
    assert.equal(FITS[s.family](s.shown), Number(s.answer.n), `${s.family}: ${s.shown}`);
    assert.deepEqual([...predictions(s.shown)], [Number(s.answer.n)]);
    assert.ok(s.rule.en && s.rule.zh);
  }
  assert.equal(families.size, Object.keys(FAMILIES).length, "every family appears");
});

test("market game: fair value and spread of the hidden total", () => {
  const prior = M.estimate(0, 6, M.deck());
  assert.equal(prior.mean, 42);
  assert.ok(Math.abs(prior.sd - Math.sqrt((6 * 14 * 46) / 51)) < 1e-12);
  const g = M.newGame(99);
  const t = g.traders.find((x) => x.kind === "informed");
  const card = g.hidden[t.knows];
  assert.ok(Math.abs(M.traderEstimate(g, t).mean - (card + (5 * (364 - card)) / 51)) < 1e-9);
  // simulated totals match the prior
  const r = rng(3);
  let s = 0, s2 = 0;
  const n = 20000;
  for (let i = 0; i < n; i++) { const x = r.shuffle(M.deck()).slice(0, 6).reduce((a, b) => a + b, 0); s += x; s2 += x * x; }
  assert.ok(Math.abs(s / n - 42) < 0.3);
  assert.ok(Math.abs(Math.sqrt(s2 / n - (s / n) ** 2) - prior.sd) < 0.2);
});

test("market game: quotes are checked, trades are accounted for and it's zero-sum", () => {
  const g = M.newGame(1234);
  assert.equal(M.checkQuote(g, 40, 39), "order");
  assert.equal(M.checkQuote(g, 30, 40), "width");
  assert.equal(M.checkQuote(g, NaN, 40), "number");
  assert.throws(() => M.quote(g, 50, 45));
  const tr = M.quote(g, 10, 12); // far too low: informed traders buy as much as they can
  assert.ok(tr.filter((x) => x.side === "buy").reduce((a, x) => a + x.qty, 0) >= 3);
  while (!g.done) { const { mean } = M.publicEstimate(g); M.quote(g, mean - 2, mean + 2); }
  assert.equal(g.revealed, 6);
  assert.equal(g.total, g.hidden.reduce((a, b) => a + b, 0));
  const theirs = Object.values(M.traderPnl(g)).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(theirs + g.pnl) < 1e-9, "your profit is the traders' loss");
});

test("market game: position limit, determinism and the benchmark", () => {
  const r = rng(8);
  for (let s = 0; s < 300; s++) {
    const g = M.newGame(s);
    while (!g.done) {
      const mid = r.int(20, 64), w = r.pick([1, 2, 3, 4]);
      M.quote(g, mid - w / 2, mid + w / 2);
      assert.ok(Math.abs(g.pos) <= g.o.limit);
    }
  }
  const play = () => { const g = M.newGame(77); while (!g.done) M.quote(g, 40, 44); return JSON.stringify(g.trades); };
  assert.equal(play(), play());
  assert.equal(M.benchmark(77), M.benchmark(77));
  assert.equal(hashSeed("a"), hashSeed("a"));
});
