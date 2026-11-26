# Quant Dojo

**Practice drills for trading interviews: mental maths against the clock, number sequences, probability puzzles with worked solutions, and a market-making game.**

**▶ Live site: https://novaimario.github.io/quant-dojo/** (English and 中文)

| Mode | What you do |
| --- | --- |
| **Arithmetic sprint** | Two minutes of addition, subtraction, multiplication and division (2–100 + 2–100, 2–12 × 2–100 by default, all adjustable). A right answer moves you on without pressing Enter. A **daily challenge** gives everyone the same questions each day. Afterwards you see your average time per question type and your slowest right answers. |
| **80 in 8** | 80 harder questions in 8 minutes: 2-digit × 2-digit, decimals, fractions, percentages, squares and roots, simple equations, long division. Enter submits; you can't go back. |
| **Sequences** | Ten "what comes next?" sequences from 11 families (arithmetic, geometric, quadratic, cubic, Fibonacci-like, ×m + c, interleaved, alternating operations, geometric gaps, ×1 ×2 ×3…, primes). The rule is shown after each answer. |
| **Probability** | 24 question templates on dice, cards, coins, expected value, conditional probability, Penney's game, gambler's ruin, derangements, Kelly staking and more. Random parameters, exact answers and a worked solution for each question. Type a fraction, a decimal to 3 significant figures, or a percentage. |
| **Market making** | Six cards are dealt face down. Each round you quote a bid and an ask on their total, at most 4 apart. Three traders have each seen one hidden card and trade against prices that are wrong given what they know; two trade at random. One card is turned over per round, and you settle at the total. |
| **Progress** | Best scores, charts of every attempt, a daily streak, and export/import. Everything is stored in your browser only. |

Phones get an on-screen keypad, so the system keyboard doesn't cover the question.

## How the answers are checked

- **Exact arithmetic throughout.** Answers are fractions held as BigInts, so 671/1296 is stored exactly. A typed answer counts if it equals the answer exactly. In the probability mode it also counts if it matches to 3 significant figures.
- **Every probability template is tested against an independent method** (`test/prob.test.js`), 30 random instances each. The checks are brute-force enumeration of dice, card hands, urn draws and permutations, an exact distribution where one exists, or a seeded simulation that must agree within 5 standard errors. Conway's formula for Penney's game is checked against an exact Markov-chain solution for all 56 pairs of three-flip patterns.
- **Sequences have one answer.** A sequence is used only if every rule family that explains the shown terms predicts the same next term. 3,000 generated sequences are checked in the tests.

## The market-making game

The traders' behaviour is simple and deterministic given the seed. An informed trader buys when their estimate is more than 0.5 above your ask, and sells when it is more than 0.5 below your bid. They trade 1 to 3 lots depending on the gap. Over 4,000 simulated games:

| Strategy | Average profit | Games won |
| --- | --- | --- |
| Always quote the public fair value ± 2 | −5.5 | 59% |
| Shift the next quote up 0.8 per lot bought from you, down 0.8 per lot sold, with the shift decaying by 40% a round | **+8.7** | **71%** |

Quoting "fair" prices loses money to traders who know more (adverse selection). Reading the order flow wins it back. The end-of-game screen shows what each trader saw and how a fair-value ± 2 maker would have done in the same game.

## Run it locally

```sh
node --test          # 38 tests: fractions, drills, sequences, every probability template, the market game
npx http-server .    # or any static server, then open http://localhost:8080
```

No build step and no dependencies. Every push runs the tests on GitHub Actions and deploys the site to GitHub Pages.
