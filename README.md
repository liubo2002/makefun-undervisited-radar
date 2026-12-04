# Undervisited Radar

[![make.fun · u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![rank](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/liubo2002/makefun-undervisited-radar/rank.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)
[![reward](https://make.fun/badge/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4/liubo2002/makefun-undervisited-radar/reward.svg)](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4?utm_source=github&utm_medium=readme&utm_campaign=u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4)

Breakout forecaster for [Undervisited Radar: Rank the Next Roblox Breakout](https://make.fun/bounty/u-janzen-madsen-2-undervisited-radar-rank-the-next-3384a9d4).

Reads a snapshot JSON from `/input/<id>.in` (or `$MAKEFUN_INPUT_DIR`) and writes a ranked shortlist of up to 10 eligible games (`visits < 25000`) predicted to pass 100,000 total visits within 30 days to `/output/<id>.out` (or `$MAKEFUN_OUTPUT_DIR`).

## Approach

1. **Platform regime estimation**: Estimates global platform drift from the log-linear daily visit slopes of established games (`visits >= 25000`).
2. **Spike rejection**: Filters out single-day transient traffic spikes followed by rapid decay.
3. **Damped growth extrapolation & probability model**: Projects 30-day visit accumulation via damped exponential extrapolation combined with bounded staying-power signals (`favorites / visits`, `avg_session_min`) into a calibrated logistic breakout probability.
4. **Expected DCG list-length optimization**: Uses a Poisson-Binomial dynamic program over candidate probabilities to select the list length `k in 0..10` maximizing expected DCG score.

## Run

```bash
MAKEFUN_INPUT_DIR=./input MAKEFUN_OUTPUT_DIR=./output node main.ts
```

---

Built for make.fun — join via [https://make.fun/r/3dypg9cb](https://make.fun/r/3dypg9cb)
