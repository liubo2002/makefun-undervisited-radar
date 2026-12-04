import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

interface Game {
  id: string;
  visits: number;
  favorites: number;
  avg_session_min: number;
  days_since_release: number;
  daily_visits: number[];
}

interface Snapshot {
  snapshot_date: string;
  games: Game[];
}

interface PlatformStats {
  medSlope: number;
  q75Slope: number;
  fracPos: number;
}

// Regularized logistic weights fitted on practice snapshots (bias, excessZ, youngNeg, plat, fav, sess, level)
const WEIGHTS = [-1.6188, 0.6699, 0.1858, 0.5692, 0.5392, 0.5022, 0.1133];

function sigmoid(z: number): number {
  return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
}

function olsLogSlope(act: number[], weighted: boolean): { slope: number; levelEnd: number } {
  const n = act.length;
  if (n < 2) return { slope: 0, levelEnd: act[0] ?? 0 };
  let sw = 0, swx = 0, swy = 0, swxx = 0, swxy = 0;
  for (let i = 0; i < n; i++) {
    const w = weighted ? 1 + 0.05 * i : 1;
    const y = Math.log(Math.max(1, act[i]));
    sw += w;
    swx += w * i;
    swy += w * y;
    swxx += w * i * i;
    swxy += w * i * y;
  }
  const denom = sw * swxx - swx * swx;
  const slope = denom > 0 ? (sw * swxy - swx * swy) / denom : 0;
  const intercept = (swy - slope * swx) / sw;
  return { slope, levelEnd: Math.exp(intercept + slope * (n - 1)) };
}

function activeDays(dv: number[]): number[] {
  const idx = dv.findIndex((v) => v > 0);
  return idx >= 0 ? dv.slice(idx) : [0];
}

function estimatePlatform(games: Game[]): PlatformStats {
  const inelig = games.filter((g) => g.visits >= 25000);
  const pool = inelig.length >= 5 ? inelig : games;
  const slopes = pool
    .map((g) => olsLogSlope(activeDays(g.daily_visits), false).slope)
    .sort((a, b) => a - b);
  const m = slopes.length;
  if (m === 0) return { medSlope: 0, q75Slope: 0, fracPos: 0.5 };
  return {
    medSlope: slopes[Math.floor(m / 2)],
    q75Slope: slopes[Math.floor(m * 0.75)],
    fracPos: slopes.filter((s) => s > 0).length / m,
  };
}

function breakoutProb(g: Game, plat: PlatformStats): number {
  const act = activeDays(Array.isArray(g.daily_visits) ? g.daily_visits : []);
  const n = act.length;

  let isSpike = false;
  if (n >= 4) {
    for (let i = 1; i < n; i++) {
      if (act[i - 1] >= 20 && act[i] / act[i - 1] > 2.85) {
        if (i < n - 1 && act[i + 1] < 0.78 * act[i]) isSpike = true;
        if (i === n - 1 && act[i] / act[i - 1] > 3.2) isSpike = true;
        if (act[i] / act[i - 1] > 4.0) isSpike = true;
      }
    }
  }
  if (isSpike) return 0.001;

  const { slope: rawSlope, levelEnd } = olsLogSlope(act, true);
  const last1 = act[n - 1];
  const last3 = act.slice(-Math.min(3, n)).reduce((a, b) => a + b, 0) / Math.min(3, n);
  const baseLevel = n >= 5 ? levelEnd : 0.6 * last1 + 0.4 * last3;

  const effSlope =
    n >= 6
      ? Math.max(-0.15, Math.min(0.26, rawSlope))
      : n >= 2
        ? Math.max(-0.22, Math.min(0.14, (rawSlope * (n - 1)) / (n + 5)))
        : 0;

  const favR = g.favorites / Math.max(1, g.visits);
  const favT = Math.tanh((favR - 0.05) / 0.035);
  const sessT = Math.tanh((Math.log(1 + g.avg_session_min) - 2.6) / 0.55);

  const projSlope = effSlope + 0.45 * plat.medSlope + 0.6 * (0.014 * favT + 0.011 * sessT);
  let proj30 = 0;
  let cum = 0;
  for (let t = 1; t <= 30; t++) {
    cum += projSlope * Math.exp(-t / 18);
    proj30 += baseLevel * Math.exp(Math.min(6, cum));
  }

  const req30 = Math.max(1, 100000 - g.visits);
  const sigma = n <= 5 ? 0.85 : 0.48;
  const excessZ = (Math.log(Math.max(1, proj30)) - Math.log(req30)) / sigma;
  const youngNeg = n >= 2 && n <= 6 && rawSlope < 0 ? Math.max(-0.25, rawSlope) : 0;
  const levelT = Math.tanh((Math.log(Math.max(1, baseLevel)) - 6.0) / 1.5);

  const features = [1, excessZ, youngNeg * 10, plat.medSlope * 50, favT, sessT, levelT];
  let z = 0;
  for (let j = 0; j < WEIGHTS.length; j++) z += WEIGHTS[j] * features[j];
  return sigmoid(z);
}

function chooseListLength(probs: number[], plat: PlatformStats, totalGames: number): number {
  const m = Math.min(probs.length, 40);
  if (m === 0) return 0;

  const w = Array.from({ length: 11 }, (_, i) => (i === 0 ? 0 : 1 / Math.log2(i + 1)));
  const denom = new Float64Array(11);
  for (let i = 1; i <= 10; i++) denom[i] = denom[i - 1] + w[i];

  let dpAll = new Float64Array(11);
  dpAll[0] = 1;
  for (let idx = 0; idx < m; idx++) {
    const p = probs[idx];
    const next = new Float64Array(11);
    for (let t = 0; t <= 10; t++) {
      next[t] += dpAll[t] * (1 - p);
      next[Math.min(10, t + 1)] += dpAll[t] * p;
    }
    dpAll = next;
  }

  const maxP = probs[0] ?? 0;
  const noneLogit =
    (-0.0165 - plat.medSlope) / 0.002 +
    (-0.003 - plat.q75Slope) / 0.004 +
    (0.2 - plat.fracPos) / 0.05 +
    (0.25 - maxP) / 0.15;
  const pNone = totalGames < 20 ? 0 : sigmoid(noneLogit / 2.5);

  const maxK = Math.min(10, m);
  const dpExList: Float64Array[] = [];
  for (let i = 0; i < maxK; i++) {
    const dpEx = new Float64Array(11);
    dpEx[0] = 1;
    for (let idx = 0; idx < m; idx++) {
      if (idx === i) continue;
      const p = probs[idx];
      const next = new Float64Array(11);
      for (let t = 0; t <= 10; t++) {
        next[t] += dpEx[t] * (1 - p);
        next[Math.min(10, t + 1)] += dpEx[t] * p;
      }
      dpEx.set(next);
    }
    dpExList.push(dpEx);
  }

  let bestK = 0;
  let bestExp = pNone;
  const scale = (1 - pNone) / Math.max(1e-9, 1 - dpAll[0]);

  for (let k = 1; k <= maxK; k++) {
    let expScore = 0;
    for (let i = 0; i < k; i++) {
      const dpEx = dpExList[i];
      let cond = 0;
      for (let r = 0; r <= 10; r++) {
        cond += dpEx[r] / denom[Math.max(k, Math.min(10, r + 1))];
      }
      expScore += probs[i] * w[i + 1] * cond;
    }
    expScore *= scale;
    if (expScore > bestExp) {
      bestExp = expScore;
      bestK = k;
    }
  }
  return bestK;
}

function solveSnapshot(snap: Snapshot): string[] {
  const games = Array.isArray(snap.games) ? snap.games : [];
  const plat = estimatePlatform(games);
  const scored = games
    .filter((g) => g.visits >= 0 && g.visits < 25000)
    .map((g) => ({ id: String(g.id), p: breakoutProb(g, plat) }))
    .sort((a, b) => b.p - a.p || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const k = chooseListLength(
    scored.map((s) => s.p),
    plat,
    games.length,
  );
  return scored.slice(0, k).map((s) => s.id);
}

const inputDir = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(outputDir, { recursive: true });

for (const file of readdirSync(inputDir).sort()) {
  if (!file.endsWith('.in')) continue;
  const snap = JSON.parse(readFileSync(join(inputDir, file), 'utf8')) as Snapshot;
  const ranked = solveSnapshot(snap);
  writeFileSync(join(outputDir, file.replace(/\.in$/, '.out')), `${JSON.stringify({ ranked })}\n`);
}
