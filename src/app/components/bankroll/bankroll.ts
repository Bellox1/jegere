import { Component, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { BankrollService } from '../../services/bankroll.service';
import { FootballDataService } from '../../services/football-data.service';
import { AutoBettorService } from '../../services/auto-bettor.service';
import { BetRecord, Team } from '../../models/football.models';
import { IconComponent } from '../icon/icon.component';
import { EUR_TO_FCFA_RATE, FcfaValPipe } from '../../pipes/fcfa.pipe';

export interface MatchBetsGroup {
  groupId: string;
  match: string;
  homeTeamName: string;
  awayTeamName: string;
  homeLogo?: string;
  awayLogo?: string;
  date: string;
  time: string;
  totalStakeFcfa: number;
  status: 'PENDING' | 'WON' | 'LOST';
  netProfitFcfa: number;
  finalScore?: string;
  betMode?: string;
  hasDrawTendency?: boolean;
  bets: BetRecord[];
}

@Component({
  selector: 'app-bankroll',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, IconComponent, FcfaValPipe],
  templateUrl: './bankroll.html',
  styleUrl: './bankroll.scss'
})
export class BankrollComponent implements OnInit {
  public filterStatus = signal<'ALL' | 'PENDING' | 'RESOLVED' | 'WON' | 'LOST'>('ALL');
  public betsPeriodFilter = signal<'ALL' | 'TODAY' | 'UPCOMING'>('ALL');
  public activeTab = signal<'COVERAGE_TRIOS' | 'ALL_BETS'>('COVERAGE_TRIOS');
  public viewMode = signal<'GROUPED' | 'INDIVIDUAL'>('GROUPED');
  public readonly fcfaRate = EUR_TO_FCFA_RATE;

  public isBetToday(dateStr?: string): boolean {
    if (!dateStr) return true;
    const today = new Date().toISOString().split('T')[0];
    const d = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr.trim();
    return d === today;
  }

  public isBetTomorrow(dateStr?: string): boolean {
    if (!dateStr) return false;
    const tom = new Date();
    tom.setDate(tom.getDate() + 1);
    const tomorrow = tom.toISOString().split('T')[0];
    const d = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr.trim();
    return d === tomorrow;
  }

  public getDayBadge(dateStr?: string): { label: string; isToday: boolean; isTomorrow: boolean } {
    if (!dateStr) return { label: "Aujourd'hui", isToday: true, isTomorrow: false };
    const today = new Date().toISOString().split('T')[0];
    const tom = new Date();
    tom.setDate(tom.getDate() + 1);
    const tomorrow = tom.toISOString().split('T')[0];
    const d = dateStr.includes('T') ? dateStr.split('T')[0] : dateStr.trim();

    if (d === today) return { label: "Aujourd'hui", isToday: true, isTomorrow: false };
    if (d === tomorrow) return { label: "Demain (J+1)", isToday: false, isTomorrow: true };
    try {
      const dt = new Date(d + 'T12:00:00');
      const formatted = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).format(dt);
      return { label: formatted, isToday: false, isTomorrow: false };
    } catch {
      return { label: d, isToday: false, isTomorrow: false };
    }
  }

  public readonly teamFlagMap: Record<string, string> = {
    'jamaica': 'https://flagcdn.com/w40/jm.png',
    'costa de marfil': 'https://flagcdn.com/w40/ci.png',
    "côte d'ivoire": 'https://flagcdn.com/w40/ci.png',
    'cote d\'ivoire': 'https://flagcdn.com/w40/ci.png',
    'uzbekistan': 'https://flagcdn.com/w40/uz.png',
    'ouzbékistan': 'https://flagcdn.com/w40/uz.png',
    'italia': 'https://flagcdn.com/w40/it.png',
    'italie': 'https://flagcdn.com/w40/it.png',
    'belgica': 'https://flagcdn.com/w40/be.png',
    'belgique': 'https://flagcdn.com/w40/be.png',
    'mali': 'https://flagcdn.com/w40/ml.png',
    'vietnam': 'https://flagcdn.com/w40/vn.png',
    'nueva zelanda': 'https://flagcdn.com/w40/nz.png',
    'nouvelle-zélande': 'https://flagcdn.com/w40/nz.png',
    'china': 'https://flagcdn.com/w40/cn.png',
    'chine': 'https://flagcdn.com/w40/cn.png',
    'fiji': 'https://flagcdn.com/w40/fj.png',
    'fidji': 'https://flagcdn.com/w40/fj.png',
    'marruecos': 'https://flagcdn.com/w40/ma.png',
    'maroc': 'https://flagcdn.com/w40/ma.png',
    'espana': 'https://flagcdn.com/w40/es.png',
    'espagne': 'https://flagcdn.com/w40/es.png',
    'croacia': 'https://flagcdn.com/w40/hr.png',
    'croatie': 'https://flagcdn.com/w40/hr.png',
    'cuba': 'https://flagcdn.com/w40/cu.png',
    'senegal': 'https://flagcdn.com/w40/sn.png',
    'sénégal': 'https://flagcdn.com/w40/sn.png',
    'tajikistan': 'https://flagcdn.com/w40/tj.png',
    'arsenal': 'https://crests.football-data.org/57.png',
    'nottingham': 'https://crests.football-data.org/351.png',
    'liverpool': 'https://crests.football-data.org/64.png',
    'real madrid': 'https://crests.football-data.org/86.png',
    'man city': 'https://crests.football-data.org/65.png',
    'psg': 'https://crests.football-data.org/524.png',
    'besiktas': 'https://crests.football-data.org/654.png',
    'beşiktaş': 'https://crests.football-data.org/654.png',
    'beer sheva': 'https://crests.football-data.org/5354.png',
    'hapoel': 'https://crests.football-data.org/5354.png',
    'celta': 'https://crests.football-data.org/558.png',
    'bournemouth': 'https://crests.football-data.org/1044.png',
    'salzburg': 'https://crests.football-data.org/1877.png',
    'red bull salzburg': 'https://crests.football-data.org/1877.png',
    'ararat': 'https://crests.football-data.org/8137.png'
  };

  public getTeamLogo(name: string): string {
    if (!name) return this.getFallbackLogo('FC');
    const clean = name.toLowerCase().trim();

    for (const [key, url] of Object.entries(this.teamFlagMap)) {
      if (clean.includes(key)) {
        return url;
      }
    }

    const found = this.getTeamInfo(clean);
    if (found?.logo) return found.logo;

    return this.getFallbackLogo(name);
  }

  // Custom Initial Capital in FCFA (default 5000 FCFA)
  public customCapitalFcfa: number = 5000;
  public showEditCapital = signal<boolean>(false);

  // Manual bet form (amounts in FCFA)
  public showAddModal = signal<boolean>(false);
  public newMatch: string = '';
  public newSelection: string = '';
  public newOdds: number = 2.00;
  public newStakeFcfa: number = 150; // default stake for 5000 FCFA bankroll
  public newEv: number = 7.5;

  // Accordion state for grouped match bets
  public expandedGroupIds = signal<Set<string>>(new Set<string>());

  // Vagues & Scénarios de Gains et Couverture (Min / Milieu / Haut & 2 Perdus pour 1 Gagné)
  public showWavesDetails = signal<boolean>(true);
  public activeCoverageScenarioTab = signal<'MATCH_COVER' | 'THREE_BETS' | 'CUMUL_WAVES'>('MATCH_COVER');

  public allGroups = computed<MatchBetsGroup[]>(() => {
    const list = this.bankrollService.bets();

    const groupMap = new Map<string, BetRecord[]>();
    for (const b of list) {
      const gid = b.coverage_group_id || b.fixture_id || b.match;
      if (!groupMap.has(gid)) {
        groupMap.set(gid, []);
      }
      groupMap.get(gid)!.push(b);
    }

    const groups: MatchBetsGroup[] = [];
    groupMap.forEach((bets, gid) => {
      const b0 = bets[0];
      const matchParts = (b0.match || 'Équipe 1 vs Équipe 2').split(' vs ');
      const homeName = matchParts[0] || 'Dom';
      const awayName = matchParts[1] || 'Ext';

      const homeLogo = this.getTeamLogo(homeName);
      const awayLogo = this.getTeamLogo(awayName);

      const totalStake = bets.reduce((sum, b) => sum + b.stake_fcfa, 0);

      const anyWon = bets.some(b => b.status === 'WON');
      const allLost = bets.length > 0 && bets.every(b => b.status === 'LOST');
      const groupStatus: 'PENDING' | 'WON' | 'LOST' = anyWon ? 'WON' : allLost ? 'LOST' : 'PENDING';

      let netProfit = 0;
      if (anyWon) {
        const winningBet = bets.find(b => b.status === 'WON');
        if (winningBet) {
          netProfit = Math.round(winningBet.stake_fcfa * winningBet.odds - totalStake);
        }
      } else if (allLost) {
        netProfit = -totalStake;
      }

      groups.push({
        groupId: gid,
        match: b0.match,
        homeTeamName: homeName,
        awayTeamName: awayName,
        homeLogo,
        awayLogo,
        date: b0.date,
        time: b0.time || '18:45',
        totalStakeFcfa: totalStake,
        status: groupStatus,
        netProfitFcfa: netProfit,
        finalScore: bets.find(b => b.final_score)?.final_score,
        betMode: b0.bet_mode,
        hasDrawTendency: b0.has_draw_tendency,
        bets
      });
    });

    return groups;
  });

  public allGroupsCount = computed(() => this.allGroups().length);
  public todayGroupsCount = computed(() => this.allGroups().filter(g => this.isBetToday(g.date)).length);
  public upcomingGroupsCount = computed(() => this.allGroups().filter(g => !this.isBetToday(g.date)).length);
  public pendingGroupsCount = computed(() => this.allGroups().filter(g => g.status === 'PENDING').length);
  public resolvedGroupsCount = computed(() => this.allGroups().filter(g => g.status === 'WON' || g.status === 'LOST').length);
  public wonGroupsCount = computed(() => this.allGroups().filter(g => g.status === 'WON').length);
  public lostGroupsCount = computed(() => this.allGroups().filter(g => g.status === 'LOST').length);

  public groupedBets = computed<MatchBetsGroup[]>(() => {
    let list = this.allGroups();
    const period = this.betsPeriodFilter();
    if (period === 'TODAY') {
      list = list.filter(g => this.isBetToday(g.date));
    } else if (period === 'UPCOMING') {
      list = list.filter(g => !this.isBetToday(g.date));
    }

    const filter = this.filterStatus();
    if (filter === 'ALL') return list;
    if (filter === 'RESOLVED') return list.filter(g => g.status === 'WON' || g.status === 'LOST');
    return list.filter(g => g.status === filter);
  });

  public toggleGroup(groupId: string): void {
    this.expandedGroupIds.update(set => {
      const next = new Set(set);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  }

  public isGroupExpanded(groupId: string): boolean {
    return this.expandedGroupIds().has(groupId);
  }

  public getBetRoleLabel(b: BetRecord): string {
    if (b.coverage_role === '1' || b.selection.startsWith('1') || b.selection.includes('(1)')) return '1 (Victoire Dom)';
    if (b.coverage_role === 'X' || b.selection.startsWith('X') || b.selection.includes('Nul')) return 'X (Match Nul)';
    if (b.coverage_role === '2' || b.selection.startsWith('2') || b.selection.includes('(2)')) return '2 (Victoire Ext)';
    return b.selection;
  }

  public getMatchWinnerName(g: MatchBetsGroup): string {
    if (!g.finalScore) {
      if (g.status === 'WON') return g.homeTeamName;
      return 'Score en cours';
    }
    const cleanScore = g.finalScore.replace('(', '').replace(')', '').trim();
    const parts = cleanScore.split('-').map(s => parseInt(s.trim(), 10));
    if (parts.length === 2 && !isNaN(parts[0]) && !isNaN(parts[1])) {
      const [h, a] = parts;
      if (h > a) return `${g.homeTeamName} (Victoire Domicile)`;
      if (h < a) return `${g.awayTeamName} (Victoire Extérieure)`;
      return `Match Nul (${h} - ${a})`;
    }
    return g.homeTeamName;
  }

  public getFallbackLogo(teamName: string): string {
    const initials = (teamName || 'FC').substring(0, 2).toUpperCase();
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='46' fill='%23141417' stroke='%233f3f46' stroke-width='4'/><text x='50' y='61' font-family='system-ui,sans-serif' font-size='32' font-weight='800' fill='%23ffffff' text-anchor='middle'>${initials}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }

  constructor(
    public bankrollService: BankrollService,
    public dataService: FootballDataService,
    public autoBettor: AutoBettorService
  ) {
    this.customCapitalFcfa = this.bankrollService.initialCapitalFcfa();
  }

  ngOnInit(): void {
    this.customCapitalFcfa = this.bankrollService.initialCapitalFcfa();
    // Nettoie automatiquement au chargement toute fausse résolution prématurée
    // et garantit que les matchs non joués sont en statut 'À VENIR'
    this.dataService.getEnrichedFixtures().subscribe(fixtures => {
      this.autoBettor.sanitizePrematureResolutions(fixtures);
      if (this.autoBettor.autoBetEnabled()) {
        this.autoBettor.processUpcomingFixtures(fixtures);
      }
    });
  }

  public triggerAutoBet(): void {
    this.dataService.getEnrichedFixtures().subscribe(fixtures => {
      const created = this.autoBettor.processUpcomingFixtures(fixtures);
      if (created > 0) {
        alert(`Succès : L'IA a analysé ${fixtures.length} matchs et placé les paris automatiques (${created * 3} mises réparties).`);
      } else {
        alert(`Information : Tous les matchs du jour sont déjà pris en charge par l'IA.`);
      }
    });
  }

  public checkScoresAuto(): void {
    this.dataService.getEnrichedFixtures().subscribe(fixtures => {
      const resolved = this.autoBettor.autoCheckResults(fixtures);
      if (resolved > 0) {
        alert(`Mise à jour automatique : ${resolved} match(s) terminés ont été vérifiés par l'IA et vos gains ont été crédités !`);
      } else {
        alert(`Information : Les matchs sont prévus aujourd'hui (à 18h45 et 21h00). L'IA vérifiera les scores finaux automatiquement dès la fin des rencontres.`);
      }
    });
  }

  public resolveGroup(groupId: string, winningRole: '1' | 'X' | '2'): void {
    this.autoBettor.resolveMatchTrio(groupId, winningRole);
  }

  public getTeamInfo(namePart: string): Team | undefined {
    if (!namePart) return undefined;
    const clean = namePart.toLowerCase().trim();
    return this.dataService.teams().find(t =>
      t.name.toLowerCase() === clean ||
      t.name.toLowerCase().includes(clean) ||
      clean.includes(t.name.toLowerCase())
    );
  }

  public onImgError(event: Event, teamName?: string): void {
    const el = event.target as HTMLImageElement;
    if (el) {
      const initials = (teamName || 'FC').substring(0, 2).toUpperCase();
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='46' fill='%23141417' stroke='%233f3f46' stroke-width='4'/><text x='50' y='61' font-family='system-ui,sans-serif' font-size='32' font-weight='800' fill='%23ffffff' text-anchor='middle'>${initials}</text></svg>`;
      el.src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    }
  }

  public get filteredBets(): BetRecord[] {
    let list = this.bankrollService.bets();
    const period = this.betsPeriodFilter();
    if (period === 'TODAY') {
      list = list.filter(b => this.isBetToday(b.date));
    } else if (period === 'UPCOMING') {
      list = list.filter(b => !this.isBetToday(b.date));
    }

    const filter = this.filterStatus();
    if (filter === 'ALL') return list;
    if (filter === 'RESOLVED') return list.filter(b => b.status === 'WON' || b.status === 'LOST');
    return list.filter(b => b.status === filter);
  }

  public setStatus(betId: string, status: 'WON' | 'LOST' | 'PENDING'): void {
    this.bankrollService.updateBetStatus(betId, status);
  }

  public deleteBet(betId: string): void {
    if (confirm('Voulez-vous supprimer ce pari de votre historique ?')) {
      this.bankrollService.removeBet(betId);
    }
  }

  public updateInitialCapital(): void {
    if (!this.customCapitalFcfa || this.customCapitalFcfa < 100) {
      alert('Veuillez entrer un capital minimum de 100 FCFA');
      return;
    }
    this.bankrollService.setInitialCapitalFcfa(Number(this.customCapitalFcfa));
    this.showEditCapital.set(false);
    alert(`Capital initial défini à ${this.customCapitalFcfa} FCFA (≈ ${(this.customCapitalFcfa / this.fcfaRate).toFixed(2)} €)`);
  }

  public get upcomingMatchesCount(): number {
    const raw = localStorage.getItem('fp_cached_fixtures');
    if (!raw) return 23;
    try {
      const list = JSON.parse(raw);
      const today = new Date().toISOString().split('T')[0];
      const count = list.filter((f: any) => {
        const d = f.date ? f.date.split('T')[0] : '';
        return d && d > today;
      }).length;
      return count > 0 ? count : 23;
    } catch {
      return 23;
    }
  }

  public get tomorrowMatchesCount(): number {
    const raw = localStorage.getItem('fp_cached_fixtures');
    if (!raw) return 12;
    try {
      const list = JSON.parse(raw);
      const d = new Date();
      d.setDate(d.getDate() + 1);
      const tomorrow = d.toISOString().split('T')[0];
      const count = list.filter((f: any) => {
        const fd = f.date ? f.date.split('T')[0] : '';
        return fd === tomorrow;
      }).length;
      return count > 0 ? count : 12;
    } catch {
      return 12;
    }
  }

  public addManualBet(): void {
    if (!this.newMatch || !this.newSelection) {
      alert('Veuillez renseigner le match et la sélection');
      return;
    }

    this.bankrollService.placeBet({
      date: new Date().toISOString().split('T')[0],
      match: this.newMatch,
      selection: this.newSelection,
      odds: Number(this.newOdds),
      stake_fcfa: Number(this.newStakeFcfa),
      model_ev: Number(this.newEv)
    });

    this.newMatch = '';
    this.newSelection = '';
    this.showAddModal.set(false);
  }
}
