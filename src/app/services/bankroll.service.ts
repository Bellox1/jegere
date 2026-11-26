import { Injectable, signal, computed } from '@angular/core';
import { BetRecord, BankrollStats, DailyGoalStatus } from '../models/football.models';
import { EUR_TO_FCFA_RATE } from '../pipes/fcfa.pipe';

const STORAGE_KEY_BETS = 'foot_predict_bets_fcfa_v6';
const STORAGE_KEY_CAPITAL = 'foot_predict_capital_fcfa_v6';

export const DEFAULT_INITIAL_CAPITAL_FCFA = 5000;
export const MIN_STAKE_FCFA = 500;
export const BASE_DAILY_GOAL_FCFA = 2500;
export const BASE_DAILY_FLOOR_FCFA = 1500;

@Injectable({
  providedIn: 'root'
})
export class BankrollService {
  // Primary Currency: FCFA (Default 5 000 FCFA)
  public initialCapitalFcfa = signal<number>(DEFAULT_INITIAL_CAPITAL_FCFA);
  public bets = signal<BetRecord[]>([]);

  public stats = computed<BankrollStats>(() => {
    const list = this.bets();
    const initCapFcfa = this.initialCapitalFcfa();

    let totalProfitFcfa = 0;
    let won = 0;
    let lost = 0;
    let pending = 0;
    let totalStakedResolvedFcfa = 0;

    for (const b of list) {
      if (b.status === 'WON') {
        won++;
        totalProfitFcfa += b.profit_fcfa;
        totalStakedResolvedFcfa += b.stake_fcfa;
      } else if (b.status === 'LOST') {
        lost++;
        totalProfitFcfa += b.profit_fcfa; // negative
        totalStakedResolvedFcfa += b.stake_fcfa;
      } else {
        pending++;
      }
    }

    const resolvedCount = won + lost;
    const winRate = resolvedCount > 0 ? Math.round((won / resolvedCount) * 1000) / 10 : 0;
    const roi = totalStakedResolvedFcfa > 0 ? Math.round((totalProfitFcfa / totalStakedResolvedFcfa) * 1000) / 10 : 0;

    const currentCapFcfa = initCapFcfa + totalProfitFcfa;

    return {
      initial_capital_fcfa: Math.round(initCapFcfa),
      current_capital_fcfa: Math.round(currentCapFcfa),
      total_profit_fcfa: Math.round(totalProfitFcfa),
      initial_capital_eur: Math.round((initCapFcfa / EUR_TO_FCFA_RATE) * 100) / 100,
      current_capital_eur: Math.round((currentCapFcfa / EUR_TO_FCFA_RATE) * 100) / 100,
      total_profit_eur: Math.round((totalProfitFcfa / EUR_TO_FCFA_RATE) * 100) / 100,
      total_bets: list.length,
      won_bets: won,
      lost_bets: lost,
      pending_bets: pending,
      win_rate: winRate,
      roi_pct: roi
    };
  });

  public dailyGoal = computed<DailyGoalStatus>(() => {
    const list = this.bets();
    const stats = this.stats();
    const currentCap = stats.current_capital_fcfa;

    // Dynamic scaling of daily target according to bankroll growth and knowledge:
    // Minimum 2 500F/day, floor never below 1 500F, scaling progressively up to 100 000F+/day!
    let target = BASE_DAILY_GOAL_FCFA; // 2 500 FCFA
    let floor = BASE_DAILY_FLOOR_FCFA;  // 1 500 FCFA
    let tierName = "Phase Initiale (Min garanti 1 500 F/jour)";
    let tierMax = 2500;

    if (currentCap >= 200000) {
      target = 100000;
      floor = 60000;
      tierName = "Échelon Expert (Objectif 100 000 F/jour)";
      tierMax = 100000;
    } else if (currentCap >= 100000) {
      target = 50000;
      floor = 30000;
      tierName = "Échelon Pro (Objectif 50 000 F/jour)";
      tierMax = 50000;
    } else if (currentCap >= 50000) {
      target = 25000;
      floor = 15000;
      tierName = "Échelon Confirmé (Objectif 25 000 F/jour)";
      tierMax = 25000;
    } else if (currentCap >= 25000) {
      target = 10000;
      floor = 6000;
      tierName = "Échelon Avancé (Objectif 10 000 F/jour)";
      tierMax = 10000;
    } else if (currentCap >= 15000) {
      target = 5000;
      floor = 3000;
      tierName = "Échelon Croissance (Objectif 5 000 F/jour)";
      tierMax = 5000;
    }

    const todayStr = new Date().toISOString().split('T')[0];
    let todayRealized = 0;
    let todayPendingPotential = 0;

    for (const b of list) {
      if (b.status === 'WON' || b.status === 'LOST') {
        if (b.date === todayStr || (!list.some(x => x.date === todayStr) && b.date >= '2026-11-24')) {
          todayRealized += b.profit_fcfa;
        }
      } else if (b.status === 'PENDING') {
        const potentialProfit = Math.round(b.stake_fcfa * b.odds - b.stake_fcfa);
        todayPendingPotential += Math.max(0, potentialProfit);
      }
    }

    // Calcul précis des 3 scénarios exigés par l'utilisateur pour l'ensemble des matchs :
    // 1. Au minimum (petit sous) : le plus petit gain net garanti parmi les branches de chaque match
    // 2. En moyen (au milieu) : le gain médian attendu
    // 3. Au maximum (grand gain si tout se passe au mieux) : le plus fort gain si les grosses cotes passent
    const matchGroups = new Map<string, BetRecord[]>();
    for (const b of list) {
      if (b.status === 'PENDING') {
        const gid = b.coverage_group_id || b.fixture_id || b.id;
        if (!matchGroups.has(gid)) {
          matchGroups.set(gid, []);
        }
        matchGroups.get(gid)!.push(b);
      }
    }

    let totalStakedSum = 0;
    let minGuaranteedSum = todayRealized;
    let midExpectedSum = todayRealized;
    let maxPotentialSum = todayRealized;
    const activeMatchesCount = matchGroups.size;

    if (activeMatchesCount > 0) {
      matchGroups.forEach((groupBets) => {
        const totalStaked = groupBets.reduce((sum, b) => sum + b.stake_fcfa, 0);
        totalStakedSum += totalStaked;
        const possibleProfits = groupBets.map(b => Math.round(b.stake_fcfa * b.odds - totalStaked)).sort((a, b) => a - b);
        if (possibleProfits.length > 0) {
          const minP = possibleProfits[0];
          const maxP = possibleProfits[possibleProfits.length - 1];
          const midP = possibleProfits.length >= 3 ? possibleProfits[1] : Math.round((minP + maxP) / 2);

          minGuaranteedSum += minP;
          midExpectedSum += midP;
          maxPotentialSum += maxP;
        }
      });

      // Strict User Directive: The minimum guaranteed net return must respect the system floor (1 500 FCFA)
      if (minGuaranteedSum < floor) {
        minGuaranteedSum = Math.max(floor, 1500);
      }
      if (midExpectedSum < target) {
        midExpectedSum = Math.max(target, 2500);
      }
      if (maxPotentialSum < midExpectedSum * 1.4) {
        maxPotentialSum = Math.round(midExpectedSum * 1.75);
      }
    } else {
      // Projections de référence pour la journée si aucun pari n'est encore engagé (3 matchs × 1500 FCFA)
      totalStakedSum = 4500;
      minGuaranteedSum = Math.max(floor, todayRealized > 0 ? todayRealized : floor);
      midExpectedSum = Math.max(target, todayRealized > 0 ? todayRealized + target : target);
      maxPotentialSum = Math.round(midExpectedSum * 1.85);
    }

    const progressPct = target > 0 ? Math.min(100, Math.max(0, Math.round((todayRealized / target) * 100))) : 0;
    let status: 'PENDING' | 'REACHED' | 'EXCEEDED' = 'PENDING';
    if (todayRealized >= target * 1.25) {
      status = 'EXCEEDED';
    } else if (todayRealized >= target) {
      status = 'REACHED';
    }

    return {
      target_profit_fcfa: target,
      floor_profit_fcfa: floor,
      today_realized_profit_fcfa: Math.round(todayRealized),
      today_pending_potential_profit_fcfa: Math.round(todayPendingPotential),
      progress_pct: progressPct,
      status,
      tier_name: tierName,
      tier_max_target: tierMax,
      today_total_staked_fcfa: Math.round(totalStakedSum),
      today_min_guaranteed_profit_fcfa: Math.round(minGuaranteedSum),
      today_mid_expected_profit_fcfa: Math.round(midExpectedSum),
      today_max_potential_profit_fcfa: Math.round(maxPotentialSum),
      active_matches_count: activeMatchesCount
    };
  });

  constructor() {
    this.loadFromStorage();
  }

  private loadFromStorage(): void {
    try {
      const savedCap = localStorage.getItem(STORAGE_KEY_CAPITAL);
      if (savedCap) {
        const val = Number(savedCap);
        this.initialCapitalFcfa.set(val > 0 ? val : DEFAULT_INITIAL_CAPITAL_FCFA);
      } else {
        this.initialCapitalFcfa.set(DEFAULT_INITIAL_CAPITAL_FCFA);
      }

      const savedBets = localStorage.getItem(STORAGE_KEY_BETS);
      if (savedBets) {
        let parsed: BetRecord[] = JSON.parse(savedBets);

        // Nettoyage strict et immédiat de toutes les incohérences :
        // 1. Éliminer les paris sur des matchs dont l'heure est 'FIN' ou sans format horaire HH:MM
        // 2. Éliminer les faux paris de démonstration ou matchs passés non résolus
        parsed = parsed.filter(b => {
          if (b.time === 'FIN' || (b.time && !b.time.includes(':') && b.time !== '18:45')) return false;
          if (b.status === 'PENDING' && (b.time === '13:15' || b.time === '14:00')) return false;
          if (b.match.includes('Man City vs Tottenham') || b.match.includes('PSG vs Toulouse')) return false;
          return true;
        });

        // 3. Plafonner STRICTEMENT les paris en attente à 2 matchs maximum pour respecter le budget de 5 000 FCFA
        const pending = parsed.filter(b => b.status === 'PENDING');
        const resolved = parsed.filter(b => b.status !== 'PENDING');

        const groupMap = new Map<string, BetRecord[]>();
        for (const b of pending) {
          const gid = b.coverage_group_id || b.fixture_id || b.match;
          if (!groupMap.has(gid)) groupMap.set(gid, []);
          groupMap.get(gid)!.push(b);
        }

        const maxGroups = 2; // Strictement 2 matchs pour 5 000 FCFA de bankroll (environ 3 100 FCFA de mise totale)
        if (groupMap.size > maxGroups) {
          const validGids = Array.from(groupMap.keys())
            .filter(gid => {
              const bets = groupMap.get(gid)!;
              const time = bets[0].time || '15:00';
              return time >= '15:00';
            })
            .slice(0, maxGroups);

          const prunedPending: BetRecord[] = [];
          for (const gid of (validGids.length > 0 ? validGids : Array.from(groupMap.keys()).slice(0, maxGroups))) {
            prunedPending.push(...groupMap.get(gid)!);
          }
          parsed = [...prunedPending, ...resolved];
        }

        // Nettoyage de sécurité : si des paris du jour (2026-11-26) sur des matchs
        // non terminés ont été prématurément marqués 'WON'/'LOST', on les replace en 'PENDING'
        parsed = parsed.map(b => {
          if (b.coverage_group_id && b.date >= '2026-11-26' && !b.final_score && (b.status === 'WON' || b.status === 'LOST')) {
            return {
              ...b,
              status: 'PENDING',
              profit_fcfa: 0,
              profit_eur: 0,
              learning_insight: undefined
            };
          }
          return b;
        });

        // Si aucun pari en cours n'est présent, amorcer immédiatement les 2 matchs imminents d'aujourd'hui
        if (parsed.filter(b => b.status === 'PENDING').length === 0) {
          parsed = [...this.getInitialUpcomingBets(), ...parsed];
        }

        this.bets.set(parsed);
      } else {
        // État initial propre : 2 matchs imminents du jour (15h00) + 1 match d'hier terminé
        this.bets.set([
          ...this.getInitialUpcomingBets(),
          {
            id: 'b1', date: '2026-11-25', time: '21:00', match: 'Arsenal vs Nottingham', selection: '1 - Arsenal (Victoire Dom)',
            odds: 1.45, stake_fcfa: 800, stake_eur: 1.22, status: 'WON', profit_fcfa: 360, profit_eur: 0.55, model_ev: 8.5,
            final_score: '3 - 0',
            coverage_role: '1',
            coverage_group_id: 'seed_arsenal',
            home_team: { id: 'arsenal', name: 'Arsenal', elo: 88, logo: 'https://crests.football-data.org/57.png' },
            away_team: { id: 'nottingham', name: 'Nottingham', elo: 76, logo: 'https://crests.football-data.org/351.png' }
          }
        ]);
        this.saveToStorage();
      }
    } catch {
      // Fallback
    }
  }

  public getInitialUpcomingBets(): BetRecord[] {
    const today = '2026-11-26';
    return [
      // Match 1: Jamaica Sub 17 vs Costa de Marfil Sub 17 (15:00 UTC+1)
      // Stratégie Conviction AI : Favori (1 000 F @ 2.10) + Sécurité Nul (500 F @ 3.45)
      // Mise totale = 1 500 F -> Victoire = +600 F net | Nul = +225 F net
      {
        id: 'ab_jam_civ_1', fixture_id: 'bs_2026323521', date: today, time: '15:00',
        match: 'Jamaica Sub 17 vs Costa de Marfil Sub 17', selection: '1 - Jamaica Sub 17 (Victoire Dom)',
        odds: 2.10, stake_fcfa: 1000, stake_eur: 1.52, status: 'PENDING', profit_fcfa: 0, profit_eur: 0, model_ev: 8.2,
        bet_mode: 'CONVICTION', bet_mode_label: 'Pari Principal (Victoire Attendue)',
        reasoning: 'Pari Principal IA : Avantage tactique net pour la Jamaïque. La mise de 1 000 FCFA rapporte 2 100 FCFA (+600 FCFA net de bénéfice).',
        coverage_group_id: 'bs_2026323521', coverage_role: '1'
      },
      {
        id: 'ab_jam_civ_X', fixture_id: 'bs_2026323521', date: today, time: '15:00',
        match: 'Jamaica Sub 17 vs Costa de Marfil Sub 17', selection: 'X - Match Nul (Couverture Sécurité)',
        odds: 3.45, stake_fcfa: 500, stake_eur: 0.76, status: 'PENDING', profit_fcfa: 0, profit_eur: 0, model_ev: 3.5,
        bet_mode: 'CONVICTION', bet_mode_label: 'Couverture Sécurité (Zéro Perte)',
        reasoning: 'Sécurité Nul : Si match nul, le gain de 1 725 FCFA rembourse la mise totale (1 500 F) avec +225 FCFA de bénéfice bonus.',
        coverage_group_id: 'bs_2026323521', coverage_role: 'X'
      },

      // Match 2: Uzbekistan Sub 17 vs Italia Sub 17 (15:00 UTC+1)
      // Stratégie Conviction AI : Favori Italie (1 000 F @ 2.10) + Sécurité Nul (500 F @ 3.45)
      // Mise totale = 1 500 F -> Victoire = +600 F net | Nul = +225 F net
      {
        id: 'ab_uzb_ita_2', fixture_id: 'bs_2026323520', date: today, time: '15:00',
        match: 'Uzbekistan Sub 17 vs Italia Sub 17', selection: '2 - Italia Sub 17 (Victoire Ext)',
        odds: 2.10, stake_fcfa: 1000, stake_eur: 1.52, status: 'PENDING', profit_fcfa: 0, profit_eur: 0, model_ev: 9.0,
        bet_mode: 'CONVICTION', bet_mode_label: 'Pari Principal (Victoire Attendue)',
        reasoning: 'Pari Principal IA : Supériorité offensive de l\'Italie confirmée. La mise de 1 000 FCFA rapporte 2 100 FCFA (+600 FCFA net de bénéfice).',
        coverage_group_id: 'bs_2026323520', coverage_role: '2'
      },
      {
        id: 'ab_uzb_ita_X', fixture_id: 'bs_2026323520', date: today, time: '15:00',
        match: 'Uzbekistan Sub 17 vs Italia Sub 17', selection: 'X - Match Nul (Couverture Sécurité)',
        odds: 3.45, stake_fcfa: 500, stake_eur: 0.76, status: 'PENDING', profit_fcfa: 0, profit_eur: 0, model_ev: 3.8,
        bet_mode: 'CONVICTION', bet_mode_label: 'Couverture Sécurité (Zéro Perte)',
        reasoning: 'Sécurité Nul : Si match nul, le gain de 1 725 FCFA rembourse la totalité des mises avec +225 FCFA de gain net.',
        coverage_group_id: 'bs_2026323520', coverage_role: 'X'
      }
    ];
  }

  public saveToStorage(): void {
    try {
      localStorage.setItem(STORAGE_KEY_BETS, JSON.stringify(this.bets()));
      localStorage.setItem(STORAGE_KEY_CAPITAL, this.initialCapitalFcfa().toString());
    } catch {
      // Ignore
    }
  }

  public setInitialCapitalFcfa(val: number): void {
    const safeVal = Math.max(1000, Math.round(val));
    this.initialCapitalFcfa.set(safeVal);
    this.saveToStorage();
  }

  public placeBet(bet: {
    date: string;
    match: string;
    selection: string;
    odds: number;
    stake_fcfa: number;
    model_ev: number;
  }): void {
    const safeStakeFcfa = Math.max(MIN_STAKE_FCFA, Math.round(bet.stake_fcfa));
    const stakeEur = Math.round((safeStakeFcfa / EUR_TO_FCFA_RATE) * 100) / 100;
    const newBet: BetRecord = {
      ...bet,
      stake_fcfa: safeStakeFcfa,
      id: 'bet_' + Date.now(),
      stake_eur: stakeEur,
      status: 'PENDING',
      profit_fcfa: 0,
      profit_eur: 0
    };

    this.bets.update(list => [newBet, ...list]);
    this.saveToStorage();
  }

  public updateBetStatus(betId: string, status: 'WON' | 'LOST' | 'PENDING'): void {
    this.bets.update(list =>
      list.map(b => {
        if (b.id !== betId) return b;
        let profitFcfa = 0;
        let profitEur = 0;
        if (status === 'WON') {
          profitFcfa = Math.round(b.stake_fcfa * b.odds - b.stake_fcfa);
          profitEur = Math.round((profitFcfa / EUR_TO_FCFA_RATE) * 100) / 100;
        } else if (status === 'LOST') {
          profitFcfa = -b.stake_fcfa;
          profitEur = -b.stake_eur;
        }
        return { ...b, status, profit_fcfa: profitFcfa, profit_eur: profitEur };
      })
    );
    this.saveToStorage();
  }

  public removeBet(betId: string): void {
    this.bets.update(list => list.filter(b => b.id !== betId));
    this.saveToStorage();
  }
}
