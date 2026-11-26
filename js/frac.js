// Exact fractions (BigInt), and reading the answers people type: 5/36, 0.139, 13.9%, −4.
const abs = (x) => (x < 0n ? -x : x);

export function gcd(a, b) {
  a = abs(BigInt(a));
  b = abs(BigInt(b));
  while (b) [a, b] = [b, a % b];
  return a;
}

export class Q {
  constructor(n, d = 1n) {
    n = BigInt(n);
    d = BigInt(d);
    if (d === 0n) throw new RangeError("zero denominator");
    if (d < 0n) { n = -n; d = -d; }
    const g = gcd(n, d);
    this.n = g > 1n ? n / g : n;
    this.d = g > 1n ? d / g : d;
  }
  static from(x) {
    if (x instanceof Q) return x;
    if (typeof x === "bigint") return new Q(x);
    if (Number.isInteger(x)) return new Q(BigInt(x));
    const q = parseAnswer(String(x)); // a decimal written out, such as 0.25
    if (!q) throw new RangeError(`not a number: ${x}`);
    return q;
  }
  add(o) { o = Q.from(o); return new Q(this.n * o.d + o.n * this.d, this.d * o.d); }
  sub(o) { o = Q.from(o); return new Q(this.n * o.d - o.n * this.d, this.d * o.d); }
  mul(o) { o = Q.from(o); return new Q(this.n * o.n, this.d * o.d); }
  div(o) { o = Q.from(o); return new Q(this.n * o.d, this.d * o.n); }
  pow(k) { return new Q(this.n ** BigInt(k), this.d ** BigInt(k)); }
  neg() { return new Q(-this.n, this.d); }
  cmp(o) { o = Q.from(o); const l = this.n * o.d, r = o.n * this.d; return l < r ? -1 : l > r ? 1 : 0; }
  eq(o) { return this.cmp(o) === 0; }
  isInt() { return this.d === 1n; }
  /** Nearest double, also for huge numerators and denominators. */
  toNumber() {
    let { n, d } = this;
    const bits = (x) => abs(x).toString(2).length;
    const k = Math.max(bits(n), bits(d)) - 62;
    if (k > 0) {
      n /= 1n << BigInt(k);
      d /= 1n << BigInt(k);
      if (d === 0n) return n >= 0n ? Infinity : -Infinity;
    }
    return Number(n) / Number(d);
  }
  toString() { return this.d === 1n ? `${this.n}` : `${this.n}/${this.d}`; }
}

export const q = (n, d = 1) => new Q(n, d);
export const sum = (xs) => xs.reduce((a, b) => a.add(b), new Q(0));

export function factorial(n) {
  let f = 1n;
  for (let i = 2n; i <= BigInt(n); i++) f *= i;
  return f;
}
export function choose(n, k) {
  if (k < 0 || k > n) return 0n;
  k = Math.min(k, n - k);
  let c = 1n;
  for (let i = 0; i < k; i++) c = (c * BigInt(n - i)) / BigInt(i + 1);
  return c;
}

/** True when the fraction has a finite decimal expansion (denominator of the form 2^a 5^b). */
export function isTerminating(x) {
  let d = x.d;
  while (d % 2n === 0n) d /= 2n;
  while (d % 5n === 0n) d /= 5n;
  return d === 1n;
}

/** Exact decimal string of a terminating fraction, e.g. 17/4 → "4.25". */
export function toDecimalString(x) {
  let k = 0;
  let p = 1n;
  while (p % x.d !== 0n) { p *= 10n; if (++k > 40) return null; }
  const scaled = x.n * (p / x.d);
  const digits = abs(scaled).toString().padStart(k + 1, "0");
  const body = k ? `${digits.slice(0, -k)}.${digits.slice(-k)}` : digits;
  return (scaled < 0n ? "−" : "") + body;
}

/** How to show an answer: whole numbers and short decimals as decimals, anything else as a fraction. */
export function fmt(x) {
  if (x.isInt()) return x.n < 0n ? `−${-x.n}` : `${x.n}`;
  if (isTerminating(x)) {
    const s = toDecimalString(x);
    if (s && s.replace(/^−/, "").length <= 9) return s;
  }
  return `${x.n < 0n ? "−" : ""}${abs(x.n)}/${x.d}`;
}

/** A decimal approximation to `sig` significant figures, e.g. 0.1389. */
export function approx(x, sig = 4) {
  const v = x.toNumber();
  if (v === 0) return "0";
  const s = Number(v.toPrecision(sig)).toString();
  return s.includes("e") ? v.toPrecision(sig) : s.replace(/^-/, "−");
}

/** Parse what someone typed. Accepts 12, −3, 0.25, .5, 5/36, 13.9%, 1,000. Returns a Q or null. */
export function parseAnswer(raw) {
  let s = String(raw ?? "").trim().replace(/\s+/g, "").replace(/[−–—]/g, "-").replace(/,(?=\d{3}(\D|$))/g, "").replace(/÷/g, "/");
  if (!s) return null;
  let pct = false;
  if (s.endsWith("%")) { pct = true; s = s.slice(0, -1); }
  let m;
  let out = null;
  if ((m = s.match(/^(-?)(\d+)\/(-?\d+)$/))) {
    if (/^-?0+$/.test(m[3])) return null;
    out = new Q(BigInt(m[1] + m[2]), BigInt(m[3]));
  } else if ((m = s.match(/^(-?)(\d*)(?:\.(\d*))?$/)) && (m[2] || m[3])) {
    const frac = m[3] || "";
    out = new Q(BigInt(m[1] + (m[2] || "0") + frac), 10n ** BigInt(frac.length));
  } else {
    return null;
  }
  return pct ? out.div(100) : out;
}

/** Half a unit in the `sig`-th significant figure of v (a little slack for rounding). */
export function sigTolerance(v, sig = 3) {
  if (v === 0) return 0.0005;
  const e = Math.floor(Math.log10(Math.abs(v)));
  return 0.5 * 10 ** (e - sig + 1) * 1.02;
}

/**
 * Is `input` right? Exact fractions or decimals always count. With `sig`, a decimal that matches
 * the answer to that many significant figures counts too (for answers like 671/1296).
 */
export function isCorrect(input, answer, { sig = 0 } = {}) {
  const x = parseAnswer(input);
  if (!x) return false;
  if (x.eq(answer)) return true;
  if (!sig) return false;
  const v = answer.toNumber();
  return Math.abs(x.toNumber() - v) <= sigTolerance(v, sig);
}
