// Market-making game. Six cards are dealt face down from a normal deck (A = 1 … K = 13) and you
// make a two-way price on their total. Three traders have each seen one of the hidden cards and
// trade when your price is wrong against what they know; two more trade at random.
// After each round one card is turned over. You settle at the total when the last card is shown.
import { rng, hashSeed } from "./rng.js";

export const DEFAULTS = { cards: 6, width: 4, limit: 15, informed: 3, noise: 2, maxLot: 3 };

export function deck() {
  const d = [];
  for (let v = 1; v <= 13; v++) for (let s = 0; s < 4; s++) d.push(v);
  return d;
}

/** Mean and SD of the total of `unknown` cards drawn without replacement from `pool`, plus a known part. */
export function estimate(knownSum, unknown, pool) {
  const n = pool.length;
  if (!unknown || !n) return { mean: knownSum, sd: 0 };
  const mu = pool.reduce((a, b) => a + b, 0) / n;
  const var1 = pool.reduce((a, x) => a + (x - mu) ** 2, 0) / n;
  const sd = Math.sqrt(unknown * var1 * (n > 1 ? (n - unknown) / (n - 1) : 0));
  return { mean: knownSum + unknown * mu, sd };
}

function without(pool, cards) {
  const rest = [...pool];
  for (const c of cards) rest.splice(rest.indexOf(c), 1);
  return rest;
}

export function newGame(seed, opts = {}) {
  const o = { ...DEFAULTS, ...opts };
  const r = rng(seed);
  const hidden = r.shuffle(deck()).slice(0, o.cards);
  const order = r.shuffle([...Array(o.cards).keys()]);
  const traders = [];
  for (let i = 0; i < o.informed; i++) traders.push({ id: String.fromCharCode(65 + i), kind: "informed", knows: order[i] });
  for (let i = 0; i < o.noise; i++) traders.push({ id: String.fromCharCode(65 + o.informed + i), kind: "noise", knows: null });
  return { seed, o, hidden, revealed: 0, traders, pos: 0, cash: 0, trades: [], quotes: [], done: false, total: null, pnl: null };
}

export const shownCards = (g) => g.hidden.slice(0, g.revealed);

/** What anyone can work out from the cards turned over so far. */
export function publicEstimate(g) {
  const shown = shownCards(g);
  return estimate(shown.reduce((a, b) => a + b, 0), g.o.cards - g.revealed, without(deck(), shown));
}

/** What a trader believes: the public view plus the hidden card they saw, while it's still hidden. */
export function traderEstimate(g, t) {
  if (t.kind !== "informed" || t.knows < g.revealed) return publicEstimate(g);
  const shown = shownCards(g), card = g.hidden[t.knows];
  return estimate(shown.reduce((a, b) => a + b, 0) + card, g.o.cards - g.revealed - 1, without(deck(), [...shown, card]));
}

export function checkQuote(g, bid, ask) {
  if (!Number.isFinite(bid) || !Number.isFinite(ask)) return "number";
  if (ask <= bid) return "order";
  if (ask - bid > g.o.width + 1e-9) return "width";
  return null;
}

/** The traders' responses to a quote. Random choices depend only on the seed and the round. */
export function respond(g, bid, ask) {
  const round = g.revealed;
  const rr = rng(hashSeed(`${g.seed}:${round}`));
  const order = rr.shuffle([...g.traders]);
  const out = [];
  let pos = g.pos;
  for (const t of order) {
    let side = null;
    let qty = 0;
    if (t.kind === "noise") {
      const u = rr();
      side = u < 0.35 ? "buy" : u < 0.7 ? "sell" : null;
      qty = side ? 1 : 0;
    } else {
      const est = traderEstimate(g, t).mean;
      const up = est - ask, down = bid - est;
      if (up > 0.5) { side = "buy"; qty = Math.min(g.o.maxLot, 1 + Math.floor((up - 0.5) / 2)); }
      else if (down > 0.5) { side = "sell"; qty = Math.min(g.o.maxLot, 1 + Math.floor((down - 0.5) / 2)); }
    }
    // a trader buying means you sell; you can't go past the position limit
    if (side === "buy") qty = Math.min(qty, g.o.limit + pos);
    if (side === "sell") qty = Math.min(qty, g.o.limit - pos);
    if (!side || qty <= 0) continue;
    pos += side === "buy" ? -qty : qty;
    out.push({ round, trader: t.id, side, qty, price: side === "buy" ? ask : bid });
  }
  return out;
}

/** Quote a price for this round: traders respond, then the next card is turned over. */
export function quote(g, bid, ask) {
  const err = checkQuote(g, bid, ask);
  if (err) throw new Error(err);
  const fair = publicEstimate(g);
  const trades = respond(g, bid, ask);
  for (const tr of trades) {
    if (tr.side === "buy") { g.pos -= tr.qty; g.cash += tr.qty * tr.price; }
    else { g.pos += tr.qty; g.cash -= tr.qty * tr.price; }
  }
  g.trades.push(...trades);
  g.quotes.push({ round: g.revealed, bid, ask, fair: fair.mean, sd: fair.sd });
  g.revealed++;
  if (g.revealed === g.o.cards) settle(g);
  return trades;
}

export function settle(g) {
  g.done = true;
  g.total = g.hidden.reduce((a, b) => a + b, 0);
  g.pnl = g.cash + g.pos * g.total;
  return g.pnl;
}

/** Profit of each trader against you at settlement. */
export function traderPnl(g) {
  const out = Object.fromEntries(g.traders.map((t) => [t.id, 0]));
  for (const tr of g.trades) out[tr.trader] += (tr.side === "buy" ? g.total - tr.price : tr.price - g.total) * tr.qty;
  return out;
}

/** The same game played by a maker who always quotes the public fair value ± width/2. */
export function benchmark(seed, opts = {}) {
  const g = newGame(seed, opts);
  while (!g.done) {
    const { mean } = publicEstimate(g);
    quote(g, mean - g.o.width / 2, mean + g.o.width / 2);
  }
  return g.pnl;
}
