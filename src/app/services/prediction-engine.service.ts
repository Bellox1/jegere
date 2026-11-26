import { Injectable } from '@angular/core';
import {
  Team,
  League,
  PredictionResult,
  ScoreProbability,
  Probabilities,
  FairOdds,
  Fixture,
  ValueBet,
  MonteCarloResult
} from '../models/football.models';

@Injectable({
  providedIn: 'root'
})
export class PredictionEngineService {
  private readonly rho: number = -0.13; // Dixon-Coles low-score correlation parameter
  private factorialCache: number[] = [1, 1, 2, 6, 24, 120, 720, 5040, 40320];

  private factorial(n: number): number {
    if (n < this.factorialCache.length) return this.factorialCache[n];
    let res = this.factorialCache[this.factorialCache.length - 1];
    for (let i = this.factorialCache.length; i <= n; i++) {
      res *= i;
      this.factorialCache[i] = res;
    }
    return res;
  }

  public poissonPmf(k: number, lambda: number): number {
    if (lambda <= 0) return k === 0 ? 1.0 : 0.0;
    return (Math.exp(-lambda) * Math.pow(lambda, k)) / this.factorial(k);
  }

  private tau(x: number, y: number, lambda: number, mu: number): number {
    if (x === 0 && y === 0) return 1.0 - lambda * mu * this.rho;
    if (x === 0 && y === 1) return 1.0 + lambda * this.rho;
    if (x === 1 && y === 0) return 1.0 + mu * this.rho;
    if (x === 1 && y === 1) return 1.0 - this.rho;
    return 1.0;
  }

  public calculateXg(
    homeAttack: number,
    homeDefense: number,
    awayAttack: number,
    awayDefense: number,
    avgHomeGoals = 1.55,
    avgAwayGoals = 1.25,
    homeAdvantage = 1.15,
    neutralVenue = false
  ): { homeXg: number; awayXg: number } {
    const venueMult = neutralVenue ? 1.0 : homeAdvantage;
    const homeXg = Math.max(0.2, homeAttack * awayDefense * venueMult * (avgHomeGoals / 1.50));
    const awayXg = Math.max(0.2, awayAttack * homeDefense * (avgAwayGoals / 1.25));

    return {
      homeXg: Math.round(homeXg * 100) / 100,
      awayXg: Math.round(awayXg * 100) / 100
    };
  }

  public predictMatch(
    homeTeam: Team,
    awayTeam: Team,
    league: League,
    neutralVenue = false,
    maxGoals = 6
  ): PredictionResult {
    const { homeXg, awayXg } = this.calculateXg(
      homeTeam.attack,
      homeTeam.defense,
      awayTeam.attack,
      awayTeam.defense,
      league.avg_home_goals,
      league.avg_away_goals,
      league.home_advantage,
      neutralVenue
    );

    const matrix: number[][] = [];
    let sum = 0;

    for (let x = 0; x <= maxGoals; x++) {
      matrix[x] = [];
      const px = this.poissonPmf(x, homeXg);
      for (let y = 0; y <= maxGoals; y++) {
        const py = this.poissonPmf(y, awayXg);
        const t = this.tau(x, y, homeXg, awayXg);
        const p = Math.max(0, px * py * t);
        matrix[x][y] = p;
        sum += p;
      }
    }

    // Normalization
    if (sum > 0) {
      for (let x = 0; x <= maxGoals; x++) {
        for (let y = 0; y <= maxGoals; y++) {
          matrix[x][y] /= sum;
        }
      }
    }

    let pHomeWin = 0;
    let pDraw = 0;
    let pAwayWin = 0;
    let pOver15 = 0;
    let pOver25 = 0;
    let pOver35 = 0;
    let pBttsYes = 0;
    let pCleanSheetHome = 0;
    let pCleanSheetAway = 0;

    const scoresList: ScoreProbability[] = [];

    for (let x = 0; x <= maxGoals; x++) {
      for (let y = 0; y <= maxGoals; y++) {
        const p = matrix[x][y];
        if (x > y) pHomeWin += p;
        else if (x === y) pDraw += p;
        else pAwayWin += p;

        if (x + y > 1.5) pOver15 += p;
        if (x + y > 2.5) pOver25 += p;
        if (x + y > 3.5) pOver35 += p;
        if (x >= 1 && y >= 1) pBttsYes += p;
        if (y === 0) pCleanSheetHome += p;
        if (x === 0) pCleanSheetAway += p;

        scoresList.push({
          score: `${x}-${y}`,
          home_goals: x,
          away_goals: y,
          probability: Math.round(p * 10000) / 100
        });
      }
    }

    scoresList.sort((a, b) => b.probability - a.probability);

    // 5x5 heatmap for UI
    const heatmap: number[][] = [];
    for (let x = 0; x < 5; x++) {
      heatmap[x] = [];
      for (let y = 0; y < 5; y++) {
        heatmap[x][y] = Math.round(matrix[x][y] * 1000) / 10;
      }
    }

    const round2 = (val: number) => Math.round(val * 10000) / 100;

    const probabilities: Probabilities = {
      home_win: round2(pHomeWin),
      draw: round2(pDraw),
      away_win: round2(pAwayWin),
      double_chance_1x: round2(pHomeWin + pDraw),
      double_chance_12: round2(pHomeWin + pAwayWin),
      double_chance_x2: round2(pDraw + pAwayWin),
      over_15: round2(pOver15),
      under_15: round2(1.0 - pOver15),
      over_25: round2(pOver25),
      under_25: round2(1.0 - pOver25),
      over_35: round2(pOver35),
      under_35: round2(1.0 - pOver35),
      btts_yes: round2(pBttsYes),
      btts_no: round2(1.0 - pBttsYes),
      clean_sheet_home: round2(pCleanSheetHome),
      clean_sheet_away: round2(pCleanSheetAway)
    };

    const toOdd = (prob: number) => (prob > 0 ? Math.round((1.0 / (prob / 100)) * 100) / 100 : 99.0);

    const fair_odds: FairOdds = {
      home: toOdd(probabilities.home_win),
      draw: toOdd(probabilities.draw),
      away: toOdd(probabilities.away_win),
      over_25: toOdd(probabilities.over_25),
      under_25: toOdd(probabilities.under_25),
      btts_yes: toOdd(probabilities.btts_yes),
      btts_no: toOdd(probabilities.btts_no)
    };

    return {
      model: 'Dixon-Coles & Poisson Hybride (Angular Client Engine)',
      expected_goals: {
        home_xg: homeXg,
        away_xg: awayXg,
        total_xg: Math.round((homeXg + awayXg) * 100) / 100
      },
      probabilities,
      fair_odds,
      top_scores: scoresList.slice(0, 6),
      heatmap_matrix: heatmap,
      elo_diff: (homeTeam.elo || 80) - (awayTeam.elo || 80)
    };
  }

  public scanValueBets(
    fixture: Fixture,
    prediction: PredictionResult,
    minEv = 0.03
  ): ValueBet[] {
    const odds = fixture.odds;
    const probs = prediction.probabilities;

    const markets = [
      { market: '1X2', selection: '1 (Victoire Domicile)', p: probs.home_win / 100, odd: odds.home },
      { market: '1X2', selection: 'X (Match Nul)', p: probs.draw / 100, odd: odds.draw },
      { market: '1X2', selection: '2 (Victoire Extérieur)', p: probs.away_win / 100, odd: odds.away },
      { market: 'Total Buts', selection: 'Plus de 2.5 Buts', p: probs.over_25 / 100, odd: odds.over25 },
      { market: 'Total Buts', selection: 'Moins de 2.5 Buts', p: probs.under_25 / 100, odd: odds.under25 },
      { market: 'Les 2 Marquent', selection: 'Oui (BTTS)', p: probs.btts_yes / 100, odd: odds.btts_yes },
      { market: 'Les 2 Marquent', selection: 'Non (BTTS)', p: probs.btts_no / 100, odd: odds.btts_no }
    ];

    const results: ValueBet[] = [];

    for (const m of markets) {
      if (!m.odd || m.odd <= 1.0 || m.p <= 0) continue;
      const ev = m.p * m.odd - 1.0;
      if (ev >= minEv) {
        const edge = Math.round((m.p - 1.0 / m.odd) * 10000) / 100;
        const b = m.odd - 1.0;
        const fullKelly = (b * m.p - (1.0 - m.p)) / b;
        const recommendedStake = Math.max(0, Math.min(5.0, Math.round(fullKelly * 0.25 * 10000) / 100));

        results.push({
          fixture_id: fixture.id,
          match: `${fixture.home_team?.name || 'Dom'} vs ${fixture.away_team?.name || 'Ext'}`,
          home_team: fixture.home_team,
          away_team: fixture.away_team,
          league: fixture.league_info?.name || fixture.league,
          date: fixture.date,
          time: fixture.time || (fixture.date && fixture.date.includes('T') ? fixture.date.split('T')[1].substring(0, 5) : '18:45'),
          market: m.market,
          selection: m.selection,
          bookmaker_odd: m.odd,
          fair_odd: Math.round((1.0 / m.p) * 100) / 100,
          model_probability: Math.round(m.p * 1000) / 10,
          implied_probability: Math.round((1.0 / m.odd) * 1000) / 10,
          expected_value_pct: Math.round(ev * 10000) / 100,
          edge_pct: edge,
          recommended_stake_pct: recommendedStake,
          confidence: ev > 0.10 ? 'Élevée' : ev > 0.05 ? 'Moyenne' : 'Modérée'
        });
      }
    }

    results.sort((a, b) => b.expected_value_pct - a.expected_value_pct);
    return results;
  }

  // Fast In-Browser Monte Carlo Simulation (5,000 runs)
  public simulateMonteCarlo(
    homeXg: number,
    awayXg: number,
    iterations = 5000
  ): MonteCarloResult {
    let homeWins = 0;
    let draws = 0;
    let awayWins = 0;
    let over15 = 0;
    let over25 = 0;
    let over35 = 0;
    let btts = 0;

    const homeGoalsCount = [0, 0, 0, 0, 0, 0];
    const awayGoalsCount = [0, 0, 0, 0, 0, 0];

    let totalHomeGoals = 0;
    let totalAwayGoals = 0;

    const samplePoisson = (lambda: number) => {
      const L = Math.exp(-lambda);
      let k = 0;
      let p = 1.0;
      do {
        k++;
        p *= Math.random();
      } while (p > L);
      return k - 1;
    };

    for (let i = 0; i < iterations; i++) {
      let hLambda = homeXg;
      let aLambda = awayXg;

      // Red card simulation (~7% chance)
      if (Math.random() < 0.07) {
        hLambda *= 0.70;
        aLambda *= 1.20;
      }
      if (Math.random() < 0.07) {
        aLambda *= 0.70;
        hLambda *= 1.20;
      }

      const hg = samplePoisson(hLambda);
      const ag = samplePoisson(aLambda);

      totalHomeGoals += hg;
      totalAwayGoals += ag;

      if (hg > ag) homeWins++;
      else if (hg === ag) draws++;
      else awayWins++;

      const sum = hg + ag;
      if (sum > 1.5) over15++;
      if (sum > 2.5) over25++;
      if (sum > 3.5) over35++;
      if (hg > 0 && ag > 0) btts++;

      if (hg < 6) homeGoalsCount[hg]++;
      if (ag < 6) awayGoalsCount[ag]++;
    }

    const pct = (count: number) => Math.round((count / iterations) * 10000) / 100;

    return {
      iterations,
      probabilities: {
        home_win: pct(homeWins),
        draw: pct(draws),
        away_win: pct(awayWins),
        over_15: pct(over15),
        over_25: pct(over25),
        over_35: pct(over35),
        btts_yes: pct(btts)
      },
      stats: {
        avg_home_goals: Math.round((totalHomeGoals / iterations) * 100) / 100,
        avg_away_goals: Math.round((totalAwayGoals / iterations) * 100) / 100,
        avg_total_goals: Math.round(((totalHomeGoals + totalAwayGoals) / iterations) * 100) / 100,
        avg_corners: 9.7,
        avg_yellow_cards: 4.2
      },
      distribution: {
        home_goals: homeGoalsCount.map(c => Math.round((c / iterations) * 1000) / 10),
        away_goals: awayGoalsCount.map(c => Math.round((c / iterations) * 1000) / 10)
      }
    };
  }
}
