// Probability and expected-value questions of the kind asked in trading interviews. Every
// question is generated from a template with random parameters; the answer is an exact fraction
// and each comes with a worked solution in English and Chinese.
import { Q, q, sum, choose, factorial, fmt, approx } from "./frac.js";

const SUP = "⁰¹²³⁴⁵⁶⁷⁸⁹";
const sup = (n) => String(n).split("").map((c) => SUP[+c]).join("");
const F = (x) => fmt(Q.from(x));
/** "5/36 ≈ 0.1389", or just "4.25" / "7" when exact. */
export function show(x) {
  const s = fmt(x);
  return s.includes("/") ? `${s} ≈ ${approx(x)}` : s;
}
const qmax = (a, b) => (Q.from(a).cmp(b) >= 0 ? Q.from(a) : Q.from(b));

/** Ways to roll each total with `dice` dice of `faces` sides: c[s]. */
export function sumCounts(dice, faces = 6) {
  let c = [1];
  for (let k = 0; k < dice; k++) {
    const n = new Array(c.length + faces).fill(0);
    c.forEach((v, s) => { for (let f = 1; f <= faces; f++) n[s + f] += v; });
    c = n;
  }
  return c;
}

/** Conway's correlation XY: 2^(k−1) for each k where the last k of X equal the first k of Y. */
export function conway(x, y) {
  let s = 0;
  for (let k = 1; k <= Math.min(x.length, y.length); k++) if (x.slice(x.length - k) === y.slice(0, k)) s += 2 ** (k - 1);
  return s;
}

/** Exact P(pattern a appears before pattern b) for fair coin flips, by solving the Markov chain. */
export function firstToAppear(a, b) {
  const states = [...new Set(["", ...[a, b].flatMap((p) => [...Array(p.length).keys()].map((k) => p.slice(0, k)))])];
  const idx = new Map(states.map((s, i) => [s, i]));
  const step = (s, c) => {
    const w = s + c;
    if (w.endsWith(a)) return "A";
    if (w.endsWith(b)) return "B";
    for (let k = w.length; k >= 0; k--) { const suf = w.slice(w.length - k); if (idx.has(suf)) return suf; }
    return "";
  };
  // p(s) − ½ Σ p(next) = ½ Σ [next is A]
  const n = states.length;
  const m = states.map(() => new Array(n + 1).fill(null).map(() => new Q(0)));
  states.forEach((s, i) => {
    m[i][i] = m[i][i].add(1);
    for (const c of "HT") {
      const nx = step(s, c);
      if (nx === "A") m[i][n] = m[i][n].add(q(1, 2));
      else if (nx !== "B") m[i][idx.get(nx)] = m[i][idx.get(nx)].sub(q(1, 2));
    }
  });
  for (let col = 0; col < n; col++) {
    const piv = m.findIndex((row, r) => r >= col && row[col].n !== 0n);
    [m[col], m[piv]] = [m[piv], m[col]];
    const pv = m[col][col];
    m[col] = m[col].map((x) => x.div(pv));
    for (let r = 0; r < n; r++) if (r !== col && m[r][col].n !== 0n) {
      const f = m[r][col];
      m[r] = m[r].map((x, j) => x.sub(f.mul(m[col][j])));
    }
  }
  return m[idx.get("")][n];
}

/** Expected flips of a fair coin until `p` first appears: Σ 2^k over k where prefix k = suffix k. */
export function waitFor(p) {
  const ks = [];
  for (let k = 1; k <= p.length; k++) if (p.slice(0, k) === p.slice(p.length - k)) ks.push(k);
  return { ks, value: ks.reduce((s, k) => s + 2 ** k, 0) };
}

function derangements(n) {
  const d = [1n, 0n];
  for (let i = 2; i <= n; i++) d.push(BigInt(i - 1) * (d[i - 1] + d[i - 2]));
  return d[n];
}

const T = {
  dice: { en: "Dice", zh: "骰子" }, cards: { en: "Cards", zh: "扑克牌" }, coins: { en: "Coins", zh: "硬币" },
  ev: { en: "Expected value", zh: "期望值" }, cond: { en: "Conditional probability", zh: "条件概率" },
  games: { en: "Games and betting", zh: "博弈与投注" }, geo: { en: "Continuous", zh: "连续型" },
  combo: { en: "Counting", zh: "计数" },
};

export const TEMPLATES = [
  { id: "dice2", level: 1, topic: T.dice, make(r) {
    const s = r.int(2, 12), ways = sumCounts(2)[s];
    const pairs = [];
    for (let a = 1; a <= 6; a++) if (s - a >= 1 && s - a <= 6) pairs.push(`(${a},${s - a})`);
    const ans = q(ways, 36);
    return {
      q: { en: `Two fair six-sided dice are rolled. What is the probability that they total ${s}?`, zh: `掷两枚均匀的六面骰子，点数之和为 ${s} 的概率是多少？` },
      answer: ans,
      p: { s },
      solution: { en: `There are 6 × 6 = 36 equally likely outcomes, and ${ways} of them total ${s}: ${pairs.join(" ")}. So the probability is ${ways}/36 = ${show(ans)}.`, zh: `共有 6 × 6 = 36 种等可能的结果，其中和为 ${s} 的有 ${ways} 种：${pairs.join(" ")}。所以概率是 ${ways}/36 = ${show(ans)}。` },
    };
  } },
  { id: "dice3", level: 2, topic: T.dice, make(r) {
    const s = r.int(4, 17), c2 = sumCounts(2), ways = sumCounts(3)[s];
    const parts = [];
    for (let a = 1; a <= 6; a++) if (s - a >= 2 && s - a <= 12) parts.push(`${a} → ${c2[s - a]}`);
    const ans = q(ways, 216);
    return {
      q: { en: `Three fair six-sided dice are rolled. What is the probability that they total ${s}?`, zh: `掷三枚均匀的六面骰子，点数之和为 ${s} 的概率是多少？` },
      answer: ans,
      p: { s },
      solution: { en: `Split by the first die: if it shows a, the other two must total ${s} − a. Ways for each a (first die → ways): ${parts.join(", ")}. That's ${ways} of the 6³ = 216 outcomes, so ${ways}/216 = ${show(ans)}.`, zh: `按第一枚骰子分类：若它为 a，另两枚之和须为 ${s} − a。各情况的种数（第一枚 → 种数）：${parts.join("，")}。共 ${ways} 种，总数为 6³ = 216，所以概率是 ${ways}/216 = ${show(ans)}。` },
    };
  } },
  { id: "atLeastOne", level: 1, topic: T.dice, make(r) {
    const d = r.pick([6, 6, 8, 10, 20]), n = r.int(2, d === 6 ? 6 : 5), k = r.pick([1, 1, 2]);
    const target = k === 1 ? { en: `a ${d}`, zh: `${d} 点` } : { en: "a 1 or a 2", zh: "1 点或 2 点" };
    const miss = q(d - k, d), none = miss.pow(n), ans = q(1).sub(none);
    return {
      q: { en: `You roll a fair ${d}-sided die ${n} times. What is the probability of rolling ${target.en} at least once?`, zh: `将一枚均匀的 ${d} 面骰子掷 ${n} 次，至少掷出一次 ${target.zh} 的概率是多少？` },
      answer: ans,
      p: { d, n, k },
      solution: { en: `Work out the chance of never rolling it. Each roll misses with probability ${F(miss)}, so ${n} misses in a row has probability (${F(miss)})${sup(n)} = ${show(none)}. The answer is 1 − ${F(none)} = ${show(ans)}.`, zh: `先算一次都没掷出的概率：每次没掷出的概率是 ${F(miss)}，连续 ${n} 次都没掷出的概率是 (${F(miss)})${sup(n)} = ${show(none)}。所以答案是 1 − ${F(none)} = ${show(ans)}。` },
    };
  } },
  { id: "waitFace", level: 1, topic: T.ev, make(r) {
    const d = r.pick([6, 8, 10, 12, 20]), k = r.int(2, d);
    const p = q(d - k + 1, d), ans = q(d, d - k + 1);
    const what = k === d ? { en: `a ${d}`, zh: `${d} 点` } : { en: `${k} or more`, zh: `${k} 点或以上` };
    return {
      q: { en: `On average, how many times do you roll a fair ${d}-sided die until you first roll ${what.en}?`, zh: `平均要掷多少次均匀的 ${d} 面骰子，才会第一次掷出${what.zh}？` },
      answer: ans,
      p: { d, k },
      solution: { en: `Each roll succeeds with probability ${d - k + 1}/${d} = ${F(p)}. The number of rolls until the first success is geometric, with mean 1/p = ${show(ans)}.`, zh: `每次成功的概率是 ${d - k + 1}/${d} = ${F(p)}。到第一次成功所需的次数服从几何分布，期望为 1/p = ${show(ans)}。` },
    };
  } },
  { id: "coupon", level: 2, topic: T.ev, make(r) {
    const d = r.int(2, 6);
    const terms = [...Array(d).keys()].map((i) => q(d, d - i));
    const ans = sum(terms);
    return {
      q: d === 2
        ? { en: "On average, how many times do you flip a fair coin until you have seen both heads and tails?", zh: "平均要抛多少次均匀硬币，才能正面和反面都至少出现一次？" }
        : { en: `On average, how many times do you roll a fair ${d}-sided die until every face has appeared at least once?`, zh: `平均要掷多少次均匀的 ${d} 面骰子，才能让每一面都至少出现一次？` },
      answer: ans,
      p: { d },
      solution: { en: `Once you have seen i different faces, each roll shows a new one with probability (${d} − i)/${d}, so you wait ${d}/(${d} − i) rolls on average. Add these up: ${terms.map(F).join(" + ")} = ${show(ans)}.`, zh: `已经见过 i 个不同的面之后，每次出现新面的概率是 (${d} − i)/${d}，平均要等 ${d}/(${d} − i) 次。全部相加：${terms.map(F).join(" + ")} = ${show(ans)}。` },
    };
  } },
  { id: "maxMin", level: 2, topic: T.ev, make(r) {
    const d = r.pick([4, 6, 8, 10, 12, 20]), isMax = r.chance(0.5);
    let s = 0;
    for (let k = 1; k <= d; k++) s += k * (2 * k - 1);
    const eMax = q(s, d * d), eMin = q(d + 1).sub(eMax);
    return {
      q: isMax
        ? { en: `Two fair ${d}-sided dice are rolled. What is the expected value of the larger number? (If they're equal, that number counts.)`, zh: `掷两枚均匀的 ${d} 面骰子，较大点数的期望是多少？（若两者相同，就取该点数。）` }
        : { en: `Two fair ${d}-sided dice are rolled. What is the expected value of the smaller number? (If they're equal, that number counts.)`, zh: `掷两枚均匀的 ${d} 面骰子，较小点数的期望是多少？（若两者相同，就取该点数。）` },
      answer: isMax ? eMax : eMin,
      p: { d, isMax },
      solution: isMax
        ? { en: `The larger number is at most k with probability (k/${d})², so it equals k with probability (k² − (k − 1)²)/${d}² = (2k − 1)/${d}². So E = Σ k(2k − 1)/${d}² = ${s}/${d * d} = ${show(eMax)}.`, zh: `较大点数不超过 k 的概率是 (k/${d})²，所以它恰好等于 k 的概率是 (k² − (k − 1)²)/${d}² = (2k − 1)/${d}²。因此 E = Σ k(2k − 1)/${d}² = ${s}/${d * d} = ${show(eMax)}。` }
        : { en: `By symmetry, E[smaller] + E[larger] = E[first] + E[second] = ${d + 1}. The larger averages Σ k(2k − 1)/${d}² = ${F(eMax)}, so the smaller averages ${d + 1} − ${F(eMax)} = ${show(eMin)}.`, zh: `由对称性，E[较小] + E[较大] = E[第一枚] + E[第二枚] = ${d + 1}。较大值的期望是 Σ k(2k − 1)/${d}² = ${F(eMax)}，所以较小值的期望是 ${d + 1} − ${F(eMax)} = ${show(eMin)}。` },
    };
  } },
  { id: "reroll", level: 3, topic: T.games, make(r) {
    const d = r.pick([4, 6, 8, 10, 12, 20]), rolls = r.pick([2, 2, 3]);
    const V = [q(d + 1, 2)];
    for (let i = 1; i < rolls; i++) {
      let s = new Q(0);
      for (let x = 1; x <= d; x++) s = s.add(qmax(x, V[i - 1]));
      V.push(s.div(d));
    }
    const stepsEn = V.slice(1).map((v, i) => `With ${i + 2} rolls left, keep a roll above ${F(V[i])} and reroll otherwise, so it's worth (1/${d}) Σ max(x, ${F(V[i])}) = ${show(v)}.`);
    const stepsZh = V.slice(1).map((v, i) => `剩 ${i + 2} 次时，点数大于 ${F(V[i])} 就保留，否则重掷，所以价值为 (1/${d}) Σ max(x, ${F(V[i])}) = ${show(v)}。`);
    return {
      q: { en: `You roll a fair ${d}-sided die and are paid its value in pounds. After each roll you may roll again, up to ${rolls} rolls in total, and you're paid the last roll. What is the game worth if you play it well?`, zh: `掷一枚均匀的 ${d} 面骰子，按点数获得同样多的英镑。每次掷完后可以选择重掷，总共最多 ${rolls} 次，按最后一次的点数付钱。按最优策略，这个游戏值多少钱？` },
      answer: V.at(-1),
      p: { d, rolls },
      solution: { en: `Work backwards. With one roll left, the game is worth the average roll, ${F(V[0])}. ${stepsEn.join(" ")}`, zh: `倒推。只剩一次时，游戏的价值是平均点数 ${F(V[0])}。${stepsZh.join("")}` },
    };
  } },
  { id: "cards2", level: 1, topic: T.cards, make(r) {
    const kinds = [
      { en: "both aces", zh: "两张都是 A", ans: q(12, 2652), how: { en: "4/52 × 3/51", zh: "4/52 × 3/51" } },
      { en: "both hearts", zh: "两张都是红桃", ans: q(156, 2652), how: { en: "13/52 × 12/51", zh: "13/52 × 12/51" } },
      { en: "the same suit", zh: "两张花色相同", ans: q(12, 51), how: { en: "The first card can be anything; the second must be one of the 12 cards left in that suit: 12/51", zh: "第一张任意；第二张必须是该花色剩下的 12 张之一：12/51" } },
      { en: "a pair (the same rank)", zh: "两张点数相同（成对）", ans: q(3, 51), how: { en: "The first card can be anything; the second must be one of the 3 cards left of that rank: 3/51", zh: "第一张任意；第二张必须是该点数剩下的 3 张之一：3/51" } },
      { en: "the same colour", zh: "两张颜色相同", ans: q(25, 51), how: { en: "The second card must be one of the 25 cards left of the first card's colour: 25/51", zh: "第二张必须是与第一张同色的剩余 25 张之一：25/51" } },
      { en: "an ace and a king", zh: "一张 A 和一张 K", ans: q(32, 2652), how: { en: "Ace then king, or king then ace: 2 × 4/52 × 4/51", zh: "先 A 后 K，或先 K 后 A：2 × 4/52 × 4/51" } },
      { en: "at least one ace", zh: "至少有一张 A", ans: q(1).sub(q(48 * 47, 2652)), how: { en: "1 − P(no ace) = 1 − 48/52 × 47/51", zh: "1 − P(没有 A) = 1 − 48/52 × 47/51" } },
    ];
    const k = r.pick(kinds);
    return {
      q: { en: `Two cards are dealt from a shuffled 52-card deck. What is the probability that they are ${k.en}?`, zh: `从一副洗好的 52 张扑克牌中发两张，${k.zh}的概率是多少？` },
      answer: k.ans,
      p: { kind: k.en },
      solution: { en: `${k.how.en} = ${show(k.ans)}.`, zh: `${k.how.zh} = ${show(k.ans)}。` },
    };
  } },
  { id: "cardsK", level: 2, topic: T.cards, make(r) {
    const k = r.int(3, 5), total = choose(52, k);
    const kinds = [
      { en: "they are all hearts", zh: "全部是红桃", fav: choose(13, k), how: `C(13, ${k})` },
      { en: "they are all the same suit", zh: "全部同一花色", fav: 4n * choose(13, k), how: `4 × C(13, ${k})` },
      { en: "none of them is an ace", zh: "一张 A 都没有", fav: choose(48, k), how: `C(48, ${k})` },
      { en: "they are all red", zh: "全部是红色", fav: choose(26, k), how: `C(26, ${k})` },
    ];
    const kd = r.pick(kinds), ans = new Q(kd.fav, total);
    return {
      q: { en: `${k} cards are dealt from a shuffled 52-card deck. What is the probability that ${kd.en}?`, zh: `从一副洗好的 52 张扑克牌中发 ${k} 张，${kd.zh}的概率是多少？` },
      answer: ans,
      p: { k, kind: kd.en },
      solution: { en: `There are C(52, ${k}) = ${total} equally likely hands, and ${kd.how} = ${kd.fav} of them qualify. So the probability is ${kd.fav}/${total} = ${show(ans)}.`, zh: `共有 C(52, ${k}) = ${total} 种等可能的牌组合，其中符合条件的有 ${kd.how} = ${kd.fav} 种。所以概率是 ${kd.fav}/${total} = ${show(ans)}。` },
    };
  } },
  { id: "urn", level: 2, topic: T.combo, make(r) {
    const red = r.int(3, 8), blue = r.int(3, 8), k = r.int(2, 4);
    const j = r.int(Math.max(0, k - blue), Math.min(k, red));
    const a = choose(red, j), b = choose(blue, k - j), tot = choose(red + blue, k);
    const ans = new Q(a * b, tot);
    return {
      q: { en: `A bag holds ${red} red and ${blue} blue balls. You draw ${k} without replacement. What is the probability that exactly ${j} ${j === 1 ? "is" : "are"} red?`, zh: `袋中有 ${red} 个红球和 ${blue} 个蓝球，不放回地取出 ${k} 个。恰好有 ${j} 个红球的概率是多少？` },
      answer: ans,
      p: { red, blue, k, j },
      solution: { en: `Choose the balls: C(${red}, ${j}) × C(${blue}, ${k - j}) = ${a} × ${b} = ${a * b} of the C(${red + blue}, ${k}) = ${tot} equally likely draws. So ${a * b}/${tot} = ${show(ans)}.`, zh: `选球的方法有 C(${red}, ${j}) × C(${blue}, ${k - j}) = ${a} × ${b} = ${a * b} 种，总共 C(${red + blue}, ${k}) = ${tot} 种等可能的取法。所以概率是 ${a * b}/${tot} = ${show(ans)}。` },
    };
  } },
  { id: "bayes", level: 2, topic: T.cond, make(r) {
    const N = r.pick([50, 100, 200, 500, 1000]), s = r.pick([90, 95, 98, 99]), f = r.pick([1, 2, 5, 10]);
    const fp = f * (N - 1), ans = q(s, s + fp);
    return {
      q: { en: `A condition affects 1 in ${N} people. A test detects it ${s}% of the time when it's present, and gives a false positive ${f}% of the time when it isn't. You test positive. What is the probability you have the condition?`, zh: `某种疾病的患病率为 ${N} 分之一。患者检测呈阳性的概率为 ${s}%，未患病者有 ${f}% 的概率出现假阳性。你的检测结果为阳性，你真正患病的概率是多少？` },
      answer: ans,
      p: { N, s, f },
      solution: { en: `Picture ${100 * N} people: 100 have the condition and ${s} of them test positive. Of the other ${100 * (N - 1)}, ${f}% test positive, which is ${fp} people. So P = ${s}/(${s} + ${fp}) = ${show(ans)}.`, zh: `设想有 ${100 * N} 人：其中 100 人患病，${s} 人检测阳性。其余 ${100 * (N - 1)} 人中有 ${f}%，即 ${fp} 人呈假阳性。所以 P = ${s}/(${s} + ${fp}) = ${show(ans)}。` },
    };
  } },
  { id: "coinPattern", level: 2, topic: T.coins, make(r) {
    const p = r.pick(["HH", "HT", "HHH", "HTH", "HHT", "HTT", "THH", "HTHT", "HHTT", "HHHH"]);
    const { ks, value } = waitFor(p);
    const noteEn = p === "HH" ? " For comparison, HT takes only 4: while waiting for HT, an extra H still leaves you one flip away, but while waiting for HH a T sends you back to the start." : "";
    const noteZh = p === "HH" ? " 作为对比，HT 平均只需 4 次：等待 HT 时多出的 H 仍让你只差一步，而等待 HH 时一个 T 就让你从头开始。" : "";
    return {
      q: { en: `You flip a fair coin until the sequence ${p} first appears (H = heads, T = tails). On average, how many flips does that take?`, zh: `不断抛一枚均匀硬币，直到第一次出现序列 ${p}（H 为正面，T 为反面）。平均需要抛多少次？` },
      answer: q(value),
      p: { pattern: p },
      solution: { en: `Use the overlap rule: add 2^k for every k where the first k flips of ${p} equal its last k flips. Here k = ${ks.join(", ")}, so the answer is ${ks.map((k) => `2${sup(k)}`).join(" + ")} = ${value}.${noteEn}`, zh: `用重叠法则：对每个满足“${p} 的前 k 位等于后 k 位”的 k，加上 2^k。这里 k = ${ks.join(", ")}，所以答案是 ${ks.map((k) => `2${sup(k)}`).join(" + ")} = ${value}。${noteZh}` },
    };
  } },
  { id: "penney", level: 3, topic: T.coins, make(r) {
    const all = ["HHH", "HHT", "HTH", "HTT", "THH", "THT", "TTH", "TTT"];
    const a = r.pick(all);
    const b = r.pick(all.filter((x) => x !== a));
    const AA = conway(a, a), AB = conway(a, b), BB = conway(b, b), BA = conway(b, a);
    const ans = firstToAppear(a, b);
    return {
      q: { en: `A fair coin is flipped until either ${a} or ${b} appears. What is the probability that ${a} appears first?`, zh: `不断抛一枚均匀硬币，直到出现 ${a} 或 ${b} 为止。${a} 先出现的概率是多少？` },
      answer: ans,
      p: { a, b },
      solution: { en: `Conway's algorithm. For patterns X and Y, the number XY adds 2^(k−1) for each k where the last k flips of X equal the first k of Y. With A = ${a} and B = ${b}: AA = ${AA}, AB = ${AB}, BB = ${BB}, BA = ${BA}. The odds that A comes first are (BB − BA) : (AA − AB) = ${BB - BA} : ${AA - AB}, so P = ${show(ans)}.`, zh: `用康威算法。对序列 X 和 Y，数 XY 的算法是：对每个满足“X 的后 k 位等于 Y 的前 k 位”的 k，加上 2^(k−1)。设 A = ${a}，B = ${b}：AA = ${AA}，AB = ${AB}，BB = ${BB}，BA = ${BA}。A 先出现对 B 先出现的赔率是 (BB − BA) : (AA − AB) = ${BB - BA} : ${AA - AB}，所以 P = ${show(ans)}。` },
    };
  } },
  { id: "ruin", level: 2, topic: T.games, make(r) {
    const kind = r.pick(["fair", "fair", "biased", "duration"]);
    if (kind === "biased") {
      const p = r.pick([q(2, 5), q(1, 3), q(3, 5), q(2, 3)]), a = r.int(1, 5), N = r.int(a + 1, 8);
      const rho = q(1).sub(p).div(p), ans = q(1).sub(rho.pow(a)).div(q(1).sub(rho.pow(N)));
      return {
        q: { en: `You have £${a} and bet £1 at a time on a coin that lands heads (you win) with probability ${F(p)}. You stop when you reach £${N} or go broke. What is the probability you reach £${N}?`, zh: `你有 ${a} 英镑，每次押 1 英镑，硬币正面（你赢）的概率为 ${F(p)}。达到 ${N} 英镑或输光时停止。达到 ${N} 英镑的概率是多少？` },
        answer: ans,
        p: { kind, p, a, N },
      solution: { en: `Gambler's ruin with r = q/p = ${F(rho)}: P = (1 − r${sup(a)})/(1 − r${sup(N)}) = ${show(ans)}.`, zh: `赌徒破产问题，r = q/p = ${F(rho)}：P = (1 − r${sup(a)})/(1 − r${sup(N)}) = ${show(ans)}。` },
      };
    }
    const a = r.int(1, 8), N = r.int(a + 2, 12);
    if (kind === "duration") {
      const ans = q(a * (N - a));
      return {
        q: { en: `You have £${a} and bet £1 at a time on fair coin flips until you reach £${N} or go broke. On average, how many flips does the game last?`, zh: `你有 ${a} 英镑，每次在公平的抛硬币上押 1 英镑，直到达到 ${N} 英镑或输光。平均会抛多少次？` },
        answer: ans,
        p: { kind, a, N },
      solution: { en: `For a fair game the expected length is a(N − a) = ${a} × ${N - a} = ${a * (N - a)}. It solves D(a) = 1 + ½D(a − 1) + ½D(a + 1) with D(0) = D(N) = 0.`, zh: `公平游戏的期望次数是 a(N − a) = ${a} × ${N - a} = ${a * (N - a)}。它是 D(a) = 1 + ½D(a − 1) + ½D(a + 1)、D(0) = D(N) = 0 的解。` },
      };
    }
    const ans = q(a, N);
    return {
      q: { en: `You have £${a} and bet £1 at a time on fair coin flips, stopping when you reach £${N} or go broke. What is the probability you reach £${N}?`, zh: `你有 ${a} 英镑，每次在公平的抛硬币上押 1 英镑，达到 ${N} 英镑或输光时停止。达到 ${N} 英镑的概率是多少？` },
      answer: ans,
      p: { kind, a, N },
      solution: { en: `A fair game keeps your expected money constant. If p is the chance of reaching £${N}, then ${N}p + 0 × (1 − p) = ${a}, so p = ${a}/${N} = ${show(ans)}.`, zh: `公平游戏中你的期望资金保持不变。设达到 ${N} 英镑的概率为 p，则 ${N}p + 0 × (1 − p) = ${a}，所以 p = ${a}/${N} = ${show(ans)}。` },
    };
  } },
  { id: "derange", level: 3, topic: T.combo, make(r) {
    const n = r.int(3, 7), dn = derangements(n), nf = factorial(n), ans = new Q(dn, nf);
    return {
      q: { en: `${n} people put their hats in a pile and each takes one back at random. What is the probability that nobody gets their own hat?`, zh: `${n} 个人把帽子放成一堆，再每人随机取回一顶。没有人拿到自己帽子的概率是多少？` },
      answer: ans,
      p: { n },
      solution: { en: `Count derangements with D(n) = (n − 1)(D(n − 1) + D(n − 2)), D(1) = 0, D(2) = 1, which gives D(${n}) = ${dn}. Divide by ${n}! = ${nf}: ${show(ans)}. As n grows this tends to 1/e ≈ 0.368.`, zh: `用错排递推 D(n) = (n − 1)(D(n − 1) + D(n − 2))，D(1) = 0，D(2) = 1，得 D(${n}) = ${dn}。除以 ${n}! = ${nf}：${show(ans)}。n 越大，这个概率越接近 1/e ≈ 0.368。` },
    };
  } },
  { id: "birthday", level: 2, topic: T.combo, make(r) {
    const n = r.pick([10, 15, 20, 23, 25, 30, 40, 50]);
    let all = q(1);
    for (let i = 0; i < n; i++) all = all.mul(q(365 - i, 365));
    const ans = q(1).sub(all);
    return {
      decimal: true,
      q: { en: `In a group of ${n} people, what is the probability that at least two share a birthday? Assume 365 equally likely birthdays, and give a decimal.`, zh: `${n} 个人中，至少两人生日相同的概率是多少？假设一年 365 天且每天等可能，请给出小数。` },
      answer: ans,
      p: { n },
      solution: { en: `P(all different) = 365/365 × 364/365 × … × ${365 - n + 1}/365 ≈ ${approx(all)}, so P(at least one shared birthday) ≈ 1 − ${approx(all)} = ${approx(ans)}.`, zh: `P(全都不同) = 365/365 × 364/365 × … × ${365 - n + 1}/365 ≈ ${approx(all)}，所以 P(至少两人同一天生日) ≈ 1 − ${approx(all)} = ${approx(ans)}。` },
    };
  } },
  { id: "distinct", level: 2, topic: T.ev, make(r) {
    const d = r.pick([4, 6, 8]), n = r.int(2, 6);
    const hit = q(1).sub(q(d - 1, d).pow(n)), ans = hit.mul(d);
    return {
      q: { en: `You roll a fair ${d}-sided die ${n} times. What is the expected number of different faces you see?`, zh: `将一枚均匀的 ${d} 面骰子掷 ${n} 次，平均能看到多少个不同的点数？` },
      answer: ans,
      p: { d, n },
      solution: { en: `Linearity of expectation: each face shows up at least once with probability 1 − (${d - 1}/${d})${sup(n)} = ${F(hit)}. Add this over the ${d} faces: ${d} × ${F(hit)} = ${show(ans)}.`, zh: `用期望的线性性：每个点数至少出现一次的概率是 1 − (${d - 1}/${d})${sup(n)} = ${F(hit)}。对 ${d} 个点数求和：${d} × ${F(hit)} = ${show(ans)}。` },
    };
  } },
  { id: "runsHH", level: 1, topic: T.coins, make(r) {
    const n = r.int(3, 20), ans = q(n - 1, 4);
    return {
      q: { en: `You flip a fair coin ${n} times. What is the expected number of times a head is immediately followed by another head? (HHH counts twice.)`, zh: `抛一枚均匀硬币 ${n} 次。“正面紧接着正面”出现次数的期望是多少？（HHH 算两次。）` },
      answer: ans,
      p: { n },
      solution: { en: `There are ${n - 1} neighbouring pairs of flips, and each is HH with probability 1/4. By linearity of expectation the answer is ${n - 1}/4 = ${show(ans)}, even though the pairs overlap.`, zh: `共有 ${n - 1} 对相邻的抛掷，每对是 HH 的概率是 1/4。由期望的线性性，答案是 ${n - 1}/4 = ${show(ans)}，即使这些对相互重叠也成立。` },
    };
  } },
  { id: "stick", level: 2, topic: T.geo, make(r) {
    const L = r.pick([1, 2, 3, 4, 6, 10, 12]);
    const kind = r.pick(["short", "long", "triangle", "gap"]);
    if (kind === "triangle") return {
      q: { en: "A stick is broken at two points chosen independently and uniformly along its length. What is the probability that the three pieces can form a triangle?", zh: "在一根木棍上独立、均匀地随机选两个点把它折成三段。这三段能组成三角形的概率是多少？" },
      answer: q(1, 4),
      p: { kind },
      solution: { en: "The pieces form a triangle exactly when every piece is shorter than half the stick. Plot the two break points in the unit square: the region where that holds is two small triangles with total area 1/4 = 0.25.", zh: "三段能组成三角形，当且仅当每段都短于木棍的一半。把两个断点画在单位正方形中，满足条件的区域是两个小三角形，总面积为 1/4 = 0.25。" },
    };
    if (kind === "gap") return {
      q: { en: `Two points are chosen independently and uniformly on a stick of length ${L}. What is the expected distance between them?`, zh: `在长度为 ${L} 的木棍上独立、均匀地随机选两个点。两点间距离的期望是多少？` },
      answer: q(L, 3),
      p: { kind, L },
      solution: { en: `For two independent uniform points on [0, 1], E|X − Y| = ∫∫|x − y| dx dy = 1/3. Scale by the length: ${L}/3 = ${show(q(L, 3))}.`, zh: `对 [0, 1] 上两个独立均匀的点，E|X − Y| = ∫∫|x − y| dx dy = 1/3。乘以长度：${L}/3 = ${show(q(L, 3))}。` },
    };
    const short = q(L, 4);
    return kind === "short" ? {
      q: { en: `A stick of length ${L} is broken at a point chosen uniformly along it. What is the expected length of the shorter piece?`, zh: `在长度为 ${L} 的木棍上均匀地随机选一点把它折断。较短一段长度的期望是多少？` },
      answer: short,
      p: { kind, L },
      solution: { en: `The shorter piece is uniform on [0, ${L}/2], so its mean is ${L}/4 = ${show(short)}.`, zh: `较短一段在 [0, ${L}/2] 上均匀分布，所以期望是 ${L}/4 = ${show(short)}。` },
    } : {
      q: { en: `A stick of length ${L} is broken at a point chosen uniformly along it. What is the expected length of the longer piece?`, zh: `在长度为 ${L} 的木棍上均匀地随机选一点把它折断。较长一段长度的期望是多少？` },
      answer: q(L).sub(short),
      p: { kind, L },
      solution: { en: `The shorter piece is uniform on [0, ${L}/2] with mean ${L}/4, so the longer one averages ${L} − ${L}/4 = ${show(q(L).sub(short))}.`, zh: `较短一段在 [0, ${L}/2] 上均匀分布，期望为 ${L}/4，所以较长一段的期望是 ${L} − ${L}/4 = ${show(q(L).sub(short))}。` },
    };
  } },
  { id: "kelly", level: 1, topic: T.games, make(r) {
    const options = [];
    for (const p of [q(2, 5), q(9, 20), q(1, 2), q(11, 20), q(3, 5)]) {
      for (const o of ["2", "2.5", "3", "4"]) if (p.mul(Q.from(o)).cmp(1) > 0) options.push([p, o]);
    }
    const [p, o] = r.pick(options);
    const odds = Q.from(o), edge = p.mul(odds).sub(1), ans = edge.div(odds.sub(1));
    return {
      q: { en: `A bet at decimal odds of ${o} (a £1 stake returns £${o} if it wins) wins with probability ${F(p)}. What fraction of your bankroll does the Kelly criterion say to stake?`, zh: `某投注的小数赔率为 ${o}（押 1 英镑，赢了返还 ${o} 英镑），获胜概率为 ${F(p)}。按凯利公式，应投入资金的多大比例？` },
      answer: ans,
      p: { p, odds: o },
      solution: { en: `Kelly stakes edge ÷ (odds − 1). The edge is p × odds − 1 = ${F(p)} × ${o} − 1 = ${F(edge)}, so the stake is ${F(edge)} ÷ ${F(odds.sub(1))} = ${show(ans)} of your bankroll.`, zh: `凯利比例 = 优势 ÷ (赔率 − 1)。优势为 p × 赔率 − 1 = ${F(p)} × ${o} − 1 = ${F(edge)}，所以应投入 ${F(edge)} ÷ ${F(odds.sub(1))} = ${show(ans)} 的资金。` },
    };
  } },
  { id: "firstCard", level: 2, topic: T.cards, make(r) {
    const kinds = [
      { k: 4, en: "ace", zh: "A", pl: { en: "aces", zh: "A" } },
      { k: 13, en: "heart", zh: "红桃", pl: { en: "hearts", zh: "红桃" } },
      { k: 8, en: "king or queen", zh: "K 或 Q", pl: { en: "kings and queens", zh: "K 和 Q" } },
      { k: 12, en: "picture card (J, Q or K)", zh: "人头牌（J、Q 或 K）", pl: { en: "picture cards", zh: "人头牌" } },
      { k: 2, en: "red ace", zh: "红色的 A", pl: { en: "red aces", zh: "红色的 A" } },
    ];
    const kd = r.pick(kinds), k = kd.k, ans = q(53, k + 1);
    return {
      q: { en: `Cards are turned over one at a time from a shuffled 52-card deck. On average, how many cards are turned over up to and including the first ${kd.en}?`, zh: `从一副洗好的 52 张扑克牌中逐张翻牌。平均要翻多少张（含这一张），才会翻到第一张${kd.zh}？` },
      answer: ans,
      p: { k },
      solution: { en: `The ${k} ${kd.pl.en} split the other ${52 - k} cards into ${k + 1} gaps, and by symmetry each gap holds ${52 - k}/${k + 1} cards on average. The first one comes straight after the first gap: 1 + ${52 - k}/${k + 1} = 53/${k + 1} = ${show(ans)}.`, zh: `${k} 张${kd.pl.zh}把其余 ${52 - k} 张牌分成 ${k + 1} 段，由对称性每段平均有 ${52 - k}/${k + 1} 张。第一张紧接在第一段之后：1 + ${52 - k}/${k + 1} = 53/${k + 1} = ${show(ans)}。` },
    };
  } },
  { id: "beat", level: 1, topic: T.dice, make(r) {
    const d = r.pick([4, 6, 8, 10, 12, 20]), ans = q(d - 1, 2 * d);
    return {
      q: { en: `You and a friend each roll a fair ${d}-sided die. What is the probability that your number is strictly higher?`, zh: `你和朋友各掷一枚均匀的 ${d} 面骰子。你的点数严格大于对方的概率是多少？` },
      answer: ans,
      p: { d },
      solution: { en: `You tie with probability 1/${d}. Otherwise one of you is higher, and by symmetry it's equally likely to be either of you: (1 − 1/${d})/2 = ${show(ans)}.`, zh: `平局的概率是 1/${d}。否则总有一人更大，由对称性两人机会相等：(1 − 1/${d})/2 = ${show(ans)}。` },
    };
  } },
  { id: "repeat", level: 1, topic: T.ev, make(r) {
    const d = r.pick([2, 4, 6, 8, 10, 20]);
    return {
      q: d === 2
        ? { en: "You flip a fair coin until you get the same result twice in a row. On average, how many flips does that take?", zh: "不断抛一枚均匀硬币，直到连续两次结果相同。平均需要抛多少次？" }
        : { en: `You roll a fair ${d}-sided die until two consecutive rolls are the same. On average, how many rolls does that take?`, zh: `不断掷一枚均匀的 ${d} 面骰子，直到连续两次点数相同。平均需要掷多少次？` },
      answer: q(d + 1),
      p: { d },
      solution: { en: `After the first roll, each new roll matches the one before it with probability 1/${d}, so you wait ${d} more rolls on average. In total: 1 + ${d} = ${d + 1}.`, zh: `第一次之后，每次与上一次相同的概率是 1/${d}，平均还要 ${d} 次。合计 1 + ${d} = ${d + 1}。` },
    };
  } },
  { id: "condDice", level: 2, topic: T.cond, make(r) {
    const k = r.int(1, 6), tot = 10 * k + 42, ans = q(tot, 11);
    return {
      q: { en: `Two fair six-sided dice are rolled, and you're told that at least one shows a ${k}. What is the expected total?`, zh: `掷两枚均匀的六面骰子，已知至少有一枚是 ${k} 点。两枚点数之和的期望是多少？` },
      answer: ans,
      p: { k },
      solution: { en: `11 of the 36 outcomes have at least one ${k}: (${k}, j) for j = 1…6, and (j, ${k}) for j ≠ ${k}. Their totals add up to (6 × ${k} + 21) + (5 × ${k} + 21 − ${k}) = ${tot}, so the expected total is ${tot}/11 = ${show(ans)}.`, zh: `36 种结果中有 11 种至少有一个 ${k}：(${k}, j)（j = 1…6）和 (j, ${k})（j ≠ ${k}）。它们的点数和合计为 (6 × ${k} + 21) + (5 × ${k} + 21 − ${k}) = ${tot}，所以期望为 ${tot}/11 = ${show(ans)}。` },
    };
  } },
];

export const LEVELS = { 1: { en: "Easy", zh: "简单" }, 2: { en: "Medium", zh: "中等" }, 3: { en: "Hard", zh: "困难" } };

/** A round of `n` problems at the chosen level (0 = mixed), using each template at most once where possible. */
export function makeRound(r, n = 8, level = 0) {
  const pool = TEMPLATES.filter((t) => !level || t.level === level);
  const order = r.shuffle([...pool]);
  const out = [];
  for (let i = 0; i < n; i++) {
    const tpl = order[i % order.length];
    out.push({ id: tpl.id, level: tpl.level, topic: tpl.topic, ...tpl.make(r) });
  }
  return out;
}
