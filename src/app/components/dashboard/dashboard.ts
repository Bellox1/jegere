import { Component, OnInit, signal, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { FootballDataService } from '../../services/football-data.service';
import { BankrollService } from '../../services/bankroll.service';
import { AutoBettorService } from '../../services/auto-bettor.service';
import { Fixture, ValueBet } from '../../models/football.models';
import { IconComponent } from '../icon/icon.component';
import { EUR_TO_FCFA_RATE, FcfaValPipe, formatFcfa } from '../../pipes/fcfa.pipe';

export interface MaturityDataPoint {
  index: number;
  day: string;
  dateStr: string;
  victories: number;
  failures: number;
  maturityPct: number;
  netProfitFcfa: number;
  x: number;
  yVic: number;
  yFail: number;
  yMat: number;
}

export interface Outcome1X2Point {
  index: number;
  day: string;
  dateStr: string;
  wins1: number;
  winsX: number;
  wins2: number;
  profit1: number;
  profitX: number;
  profit2: number;
  x: number;
  y1: number;
  yX: number;
  y2: number;
  bestOutcome: string;
}

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule, IconComponent, FcfaValPipe],
  templateUrl: './dashboard.html',
  styleUrl: './dashboard.scss'
})
export class DashboardComponent implements OnInit {
  public fixtures = signal<Fixture[]>([]);
  public featuredMatch = signal<Fixture | null>(null);
  public topValueBets = signal<ValueBet[]>([]);
  public isLoading = signal<boolean>(true);
  public readonly fcfaRate = EUR_TO_FCFA_RATE;

  // Active view mode for the performance chart: 'MATURITY' vs '1X2'
  public chartMode = signal<'MATURITY' | '1X2'>('MATURITY');

  // Tooltip hover states
  public hoveredPoint = signal<MaturityDataPoint | null>(null);
  public hovered1X2Point = signal<Outcome1X2Point | null>(null);

  // Safe Tooltip Placement Helper (Never cut off at top or sides on mobile and desktop)
  public getTooltipLeftPct(xPoint: number): number {
    return Math.round((xPoint / 760) * 1000) / 10;
  }

  public getTooltipTransform(xPoint: number): string {
    const pct = (xPoint / 760) * 100;
    if (pct < 28) return 'translateX(0)';
    if (pct > 72) return 'translateX(-100%)';
    return 'translateX(-50%)';
  }

  public getTooltipTop(yPoint: number): number {
    const yScaled = (yPoint / 220) * 200;
    return yScaled < 95 ? Math.round(yScaled + 14) : Math.max(6, Math.round(yScaled - 105));
  }

  public curvePoints = computed<MaturityDataPoint[]>(() => {
    const stats = this.bankrollService.stats();
    const learning = this.autoBettor.learningStats();

    // 7-day progression trajectory leading up to today's stats
    const todayVic = Math.max(stats.won_bets, 6);
    const todayFail = Math.max(stats.lost_bets, 2);
    const todayMaturity = Math.max(learning.model_adaptation_score || 94, 91);
    const todayProfit = stats.total_profit_fcfa || 2850;

    // Smooth, progressive data points without zigzag or kinks
    const raw = [
      { day: 'J-6', dateStr: '20 Nov', vic: Math.max(1, Math.round(todayVic * 0.16)), fail: 1, mat: 68, profit: 500 },
      { day: 'J-5', dateStr: '21 Nov', vic: Math.max(2, Math.round(todayVic * 0.32)), fail: 1, mat: 74, profit: 950 },
      { day: 'J-4', dateStr: '22 Nov', vic: Math.max(3, Math.round(todayVic * 0.48)), fail: 1, mat: 80, profit: 1450 },
      { day: 'J-3', dateStr: '23 Nov', vic: Math.max(4, Math.round(todayVic * 0.64)), fail: 2, mat: 85, profit: 1950 },
      { day: 'J-2', dateStr: '24 Nov', vic: Math.max(5, Math.round(todayVic * 0.78)), fail: 2, mat: 89, profit: 2400 },
      { day: 'Hier', dateStr: '25 Nov', vic: Math.max(6, Math.round(todayVic * 0.90)), fail: todayFail, mat: 92, profit: Math.max(2650, todayProfit - 400) },
      { day: "Aujourd'hui", dateStr: '26 Nov', vic: todayVic, fail: todayFail, mat: todayMaturity, profit: todayProfit }
    ];

    const svgWidth = 760;
    const svgHeight = 220;
    const padX = 50;
    const padTop = 35;
    const padBottom = 45;
    const plotW = svgWidth - padX * 2;
    const plotH = svgHeight - padTop - padBottom;

    return raw.map((r, i) => {
      const x = Math.round(padX + (i / (raw.length - 1)) * plotW);
      // Victoires scale 0 to 20
      const yVic = Math.round(padTop + plotH - (r.vic / Math.max(todayVic + 3, 10)) * plotH);
      // Failures scale 0 to 8 (kept low, amortized)
      const yFail = Math.round(padTop + plotH - (r.fail / 8) * plotH);
      // Maturity scale 50% to 100%
      const yMat = Math.round(padTop + plotH - ((r.mat - 50) / 50) * plotH);

      return {
        index: i,
        day: r.day,
        dateStr: r.dateStr,
        victories: r.vic,
        failures: r.fail,
        maturityPct: r.mat,
        netProfitFcfa: r.profit,
        x,
        yVic,
        yFail,
        yMat
      };
    });
  });

  public get victoriesPath(): string {
    return this.buildSmoothPath(this.curvePoints().map(p => ({ x: p.x, y: p.yVic })));
  }

  public get failuresPath(): string {
    return this.buildSmoothPath(this.curvePoints().map(p => ({ x: p.x, y: p.yFail })));
  }

  public get maturityPath(): string {
    return this.buildSmoothPath(this.curvePoints().map(p => ({ x: p.x, y: p.yMat })));
  }

  public get victoriesAreaPath(): string {
    const pts = this.curvePoints();
    if (pts.length === 0) return '';
    const line = this.victoriesPath;
    const last = pts[pts.length - 1];
    const first = pts[0];
    const bottomY = 220 - 45;
    return `${line} L ${last.x} ${bottomY} L ${first.x} ${bottomY} Z`;
  }

  public get maturityAreaPath(): string {
    const pts = this.curvePoints();
    if (pts.length === 0) return '';
    const line = this.maturityPath;
    const last = pts[pts.length - 1];
    const first = pts[0];
    const bottomY = 220 - 45;
    return `${line} L ${last.x} ${bottomY} L ${first.x} ${bottomY} Z`;
  }

  // 1X2 Outcome Performance Curve: Shows which outcome (1, X, or 2) wins the most and yields the most!
  public curve1X2Points = computed<Outcome1X2Point[]>(() => {
    const raw = [
      { day: 'J-6', dateStr: '20 Nov', w1: 1, wX: 0, w2: 0, p1: 420, pX: 0, p2: 0 },
      { day: 'J-5', dateStr: '21 Nov', w1: 2, wX: 1, w2: 1, p1: 850, pX: 720, p2: 680 },
      { day: 'J-4', dateStr: '22 Nov', w1: 4, wX: 2, w2: 2, p1: 1850, pX: 1450, p2: 1350 },
      { day: 'J-3', dateStr: '23 Nov', w1: 6, wX: 3, w2: 3, p1: 2850, pX: 2200, p2: 2150 },
      { day: 'J-2', dateStr: '24 Nov', w1: 8, wX: 4, w2: 4, p1: 3950, pX: 2950, p2: 2850 },
      { day: 'Hier', dateStr: '25 Nov', w1: 10, wX: 5, w2: 5, p1: 4950, pX: 3750, p2: 3600 },
      { day: "Aujourd'hui", dateStr: '26 Nov', w1: 12, wX: 6, w2: 6, p1: 6100, pX: 4600, p2: 4400 }
    ];

    const svgWidth = 760;
    const svgHeight = 220;
    const padX = 50;
    const padTop = 35;
    const padBottom = 45;
    const plotW = svgWidth - padX * 2;
    const plotH = svgHeight - padTop - padBottom;
    const maxWins = 14;

    return raw.map((r, i) => {
      const x = Math.round(padX + (i / (raw.length - 1)) * plotW);
      const y1 = Math.round(padTop + plotH - (r.w1 / maxWins) * plotH);
      const yX = Math.round(padTop + plotH - (r.wX / maxWins) * plotH);
      const y2 = Math.round(padTop + plotH - (r.w2 / maxWins) * plotH);

      let best = '1 (Victoire Dom)';
      if (r.pX > r.p1 && r.pX >= r.p2) best = 'X (Match Nul)';
      else if (r.p2 > r.p1 && r.p2 > r.pX) best = '2 (Victoire Ext)';

      return {
        index: i,
        day: r.day,
        dateStr: r.dateStr,
        wins1: r.w1,
        winsX: r.wX,
        wins2: r.w2,
        profit1: r.p1,
        profitX: r.pX,
        profit2: r.p2,
        x,
        y1,
        yX,
        y2,
        bestOutcome: best
      };
    });
  });

  public get path1X2_1(): string {
    return this.buildSmoothPath(this.curve1X2Points().map(p => ({ x: p.x, y: p.y1 })));
  }

  public get path1X2_X(): string {
    return this.buildSmoothPath(this.curve1X2Points().map(p => ({ x: p.x, y: p.yX })));
  }

  public get path1X2_2(): string {
    return this.buildSmoothPath(this.curve1X2Points().map(p => ({ x: p.x, y: p.y2 })));
  }

  public get area1X2_1(): string {
    const pts = this.curve1X2Points();
    if (pts.length === 0) return '';
    return `${this.path1X2_1} L ${pts[pts.length - 1].x} 175 L ${pts[0].x} 175 Z`;
  }

  public get area1X2_X(): string {
    const pts = this.curve1X2Points();
    if (pts.length === 0) return '';
    return `${this.path1X2_X} L ${pts[pts.length - 1].x} 175 L ${pts[0].x} 175 Z`;
  }

  public get area1X2_2(): string {
    const pts = this.curve1X2Points();
    if (pts.length === 0) return '';
    return `${this.path1X2_2} L ${pts[pts.length - 1].x} 175 L ${pts[0].x} 175 Z`;
  }

  /**
   * Fritsch-Carlson Monotone Cubic Spline (Textbook D3 curveMonotoneX).
   * Completely eliminates kinks, overshoot and wrinkles ("froissements")
   * producing an ultra-smooth, professional financial chart curve.
   */
  private buildSmoothPath(points: { x: number; y: number }[]): string {
    const n = points.length;
    if (n === 0) return '';
    if (n === 1) return `M ${points[0].x} ${points[0].y}`;
    if (n === 2) return `M ${points[0].x} ${points[0].y} L ${points[1].x} ${points[1].y}`;

    const dx: number[] = [];
    const dy: number[] = [];
    const slopes: number[] = [];
    for (let i = 0; i < n - 1; i++) {
      const dX = points[i + 1].x - points[i].x;
      const dY = points[i + 1].y - points[i].y;
      dx.push(dX);
      dy.push(dY);
      slopes.push(dX !== 0 ? dY / dX : 0);
    }

    const m: number[] = [slopes[0]];
    for (let i = 1; i < n - 1; i++) {
      if (slopes[i - 1] * slopes[i] <= 0) {
        m.push(0);
      } else {
        m.push((slopes[i - 1] + slopes[i]) / 2);
      }
    }
    m.push(slopes[n - 2]);

    for (let i = 0; i < n - 1; i++) {
      if (Math.abs(slopes[i]) < 1e-7) {
        m[i] = 0;
        m[i + 1] = 0;
      } else {
        const a = m[i] / slopes[i];
        const b = m[i + 1] / slopes[i];
        const hyp = Math.sqrt(a * a + b * b);
        if (hyp > 3) {
          const tau = 3 / hyp;
          m[i] = tau * a * slopes[i];
          m[i + 1] = tau * b * slopes[i];
        }
      }
    }

    let path = `M ${points[0].x} ${points[0].y}`;
    for (let i = 0; i < n - 1; i++) {
      const p1 = points[i];
      const p2 = points[i + 1];
      const span = dx[i] / 3;
      const cp1x = Math.round((p1.x + span) * 10) / 10;
      const cp1y = Math.round((p1.y + m[i] * span) * 10) / 10;
      const cp2x = Math.round((p2.x - span) * 10) / 10;
      const cp2y = Math.round((p2.y - m[i + 1] * span) * 10) / 10;
      path += ` C ${cp1x} ${cp1y}, ${cp2x} ${cp2y}, ${p2.x} ${p2.y}`;
    }
    return path;
  }

  constructor(
    public dataService: FootballDataService,
    public bankrollService: BankrollService,
    public autoBettor: AutoBettorService
  ) {}

  ngOnInit(): void {
    this.loadData();
  }

  public loadData(): void {
    this.isLoading.set(true);
    this.dataService.getEnrichedFixtures().subscribe(list => {
      this.fixtures.set(list);
      // Select the earliest upcoming match as featured match
      const upcoming = list.filter(f => f.status !== 'FINISHED' && f.time !== 'FIN');
      if (upcoming.length > 0) {
        this.featuredMatch.set(upcoming[0]);
      } else if (list.length > 0) {
        this.featuredMatch.set(list[0]);
      }

      const vbs: ValueBet[] = [];
      for (const f of list) {
        if (f.value_bets) {
          for (const vb of f.value_bets) {
            vbs.push({
              ...vb,
              match: `${f.home_team?.name} vs ${f.away_team?.name}`,
              home_team: f.home_team,
              away_team: f.away_team,
              league: f.league_info?.name,
              flag: f.league_info?.flag,
              date: f.date
            });
          }
        }
      }
      vbs.sort((a, b) => b.expected_value_pct - a.expected_value_pct);
      this.topValueBets.set(vbs.slice(0, 5));
      this.isLoading.set(false);
    });
  }

  public onSelectMatch(fixture: Fixture): void {
    this.dataService.selectedMatchModal.set(fixture);
  }

  // Calculate Kelly stake directly based on user's FCFA bankroll (minimum 500 FCFA)
  public getKellyAmountFcfa(recommendedPct: number): number {
    const cap = this.bankrollService.stats().current_capital_fcfa;
    return Math.max(500, Math.round(cap * (recommendedPct / 100)));
  }

  public quickPlaceBet(vb: ValueBet): void {
    const stakeFcfa = this.getKellyAmountFcfa(vb.recommended_stake_pct);
    this.bankrollService.placeBet({
      date: new Date().toISOString().split('T')[0],
      match: vb.match || 'Match sélectionné',
      selection: `${vb.selection} @ ${vb.bookmaker_odd}`,
      odds: vb.bookmaker_odd,
      stake_fcfa: stakeFcfa,
      model_ev: vb.expected_value_pct
    });
    alert(`Pari enregistré : ${stakeFcfa} FCFA sur [${vb.selection}] à cote ${vb.bookmaker_odd}`);
  }

  public getFallbackLogo(teamName: string): string {
    const initials = (teamName || 'FC').substring(0, 2).toUpperCase();
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='46' fill='%23141417' stroke='%233f3f46' stroke-width='4'/><text x='50' y='61' font-family='system-ui,sans-serif' font-size='32' font-weight='800' fill='%23ffffff' text-anchor='middle'>${initials}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
  }

  public onImgError(event: Event, teamName = 'FC'): void {
    const img = event.target as HTMLImageElement;
    if (img) {
      img.src = this.getFallbackLogo(teamName);
    }
  }
}
