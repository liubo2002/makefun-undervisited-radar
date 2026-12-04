# Undervisited Radar

[![make.fun · u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![rank](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/liubo2002/makefun-undervisited-radar/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![reward](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/liubo2002/makefun-undervisited-radar/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)

Breakout forecaster for [Undervisited Radar: Rank the Next Roblox Breakout](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4).

For each snapshot in `/input/<id>.in` (or `$MAKEFUN_INPUT_DIR`), it ranks the eligible games (`visits < 25000`) by their chance of reaching 100,000 total visits within 30 days and writes `{"ranked":[...]}` with at most 10 ids to `/output/<id>.out` (or `$MAKEFUN_OUTPUT_DIR`). Deterministic: no clock, no randomness, no network; two runs produce byte-identical output.

## Approach

1. **Robust trend features.** Each game's 14 daily counts are summarized with spike-resistant statistics: a Theil–Sen log-slope and fitted level, half-window slopes (so growth must persist, not just appear at the end), trimmed trends that drop the single biggest day, peak/decay diagnostics that flag one-day spikes, and 30-day projection margins under growth rates that decay with several half-lives. Staying-power signals (favorites share, average session length) and young-game launch shape (first/max/last day levels) round out 52 features, including within-snapshot percentiles.

2. **Boosted probability model.** A small gradient-boosted ensemble (two seeds × 220 depth-3 trees over quantile-binned features, fitted on the public practice snapshots) turns those features into a breakout probability per game. The fitted trees and bin edges are embedded in `main.ts` as plain data.

3. **Week-regime calibration.** The snapshot kind (quiet / normal / viral / none) is visible in the established games: the median second-half-vs-first-half log trend of games with at least 25,000 visits separates the regimes cleanly. Probabilities are shifted so their sum blends the model's raw total with the expected breakout count for that drift regime — this is what lets the entry answer with an empty list on none-weeks instead of guessing.

4. **List-length choice by expected points.** Games are sorted by calibrated probability, and for each candidate list length 0–10 the expected number of passed score bars (0.2 / 0.4 / 0.6) is computed exactly: hit patterns of the picks are enumerated and combined with a Poisson-binomial distribution over the remaining games' breakout count. The length with the highest expected points wins.

## Run

```bash
MAKEFUN_INPUT_DIR=./input MAKEFUN_OUTPUT_DIR=./output node main.ts
```

Requires Node 22 (runs the TypeScript entry directly, standard library only).

---

Built for make.fun — join via [https://make.fun/r/3dypg9cb](https://make.fun/r/3dypg9cb)
