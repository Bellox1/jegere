import { Component, Input, Output, EventEmitter, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Fixture, MonteCarloResult, ValueBet } from '../../models/football.models';
import { FootballDataService } from '../../services/football-data.service';
import { BankrollService } from '../../services/bankroll.service';
import { IconComponent } from '../icon/icon.component';
import { EUR_TO_FCFA_RATE } from '../../pipes/fcfa.pipe';

@Component({
  selector: 'app-match-detail',
  standalone: true,
  imports: [CommonModule, IconComponent],
  templateUrl: './match-detail.html',
  styleUrl: './match-detail.scss'
})
export class MatchDetailComponent implements OnInit {
  @Input({ required: true }) fixture!: Fixture;
  @Output() close = new EventEmitter<void>();

  public mcResult = signal<MonteCarloResult | null>(null);
  public isSimulating = signal<boolean>(false);
  public readonly fcfaRate = EUR_TO_FCFA_RATE;

  constructor(
    public dataService: FootballDataService,
    public bankrollService: BankrollService
  ) {}

  ngOnInit(): void {
    if (this.fixture.prediction) {
      this.runMonteCarlo();
    }
  }

  public runMonteCarlo(): void {
    if (!this.fixture.prediction) return;
    this.isSimulating.set(true);

    const hXg = this.fixture.prediction.expected_goals.home_xg;
    const aXg = this.fixture.prediction.expected_goals.away_xg;

    this.dataService.simulateMatch(hXg, aXg, 10000).subscribe(res => {
      this.mcResult.set(res);
      this.isSimulating.set(false);
    });
  }

  public getHeatmapColor(prob: number): string {
    if (prob <= 0.5) return '#121212';
    if (prob < 3.5) return 'rgba(16, 185, 129, 0.12)';
    if (prob < 7.0) return 'rgba(16, 185, 129, 0.28)';
    if (prob < 11.0) return 'rgba(16, 185, 129, 0.55)';
    return '#10b981';
  }

  public isHighProb(prob: number): boolean {
    return prob >= 11.0;
  }

  public getRecommendedStakeFcfa(vb: ValueBet): number {
    const currentFcfa = this.bankrollService.stats().current_capital_fcfa;
    return Math.max(100, Math.round(currentFcfa * (vb.recommended_stake_pct / 100)));
  }

  public placeBet(vb: ValueBet): void {
    const stakeFcfa = this.getRecommendedStakeFcfa(vb);
    this.bankrollService.placeBet({
      date: new Date().toISOString().split('T')[0],
      match: `${this.fixture.home_team?.name} vs ${this.fixture.away_team?.name}`,
      selection: `${vb.selection} @ ${vb.bookmaker_odd}`,
      odds: vb.bookmaker_odd,
      stake_fcfa: stakeFcfa,
      model_ev: vb.expected_value_pct
    });
    const stakeEur = (stakeFcfa / this.fcfaRate).toFixed(2);
    alert(`Pari placé avec succès : ${stakeFcfa.toLocaleString('fr-FR')} FCFA (≈ ${stakeEur} €) sur [${vb.selection}] à cote ${vb.bookmaker_odd}`);
  }

  public onImgError(event: Event, teamName = 'FC'): void {
    const img = event.target as HTMLImageElement;
    const words = (teamName || 'FC').replace(/FC|CF|RC|1\./g, '').trim().split(/\s+/);
    const initials = (words.length > 1 ? words[0][0] + words[1][0] : (teamName || 'FC').slice(0, 2)).toUpperCase();
    img.src = `data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='46' fill='%2318181b' stroke='%233f3f46' stroke-width='4'/><text x='50' y='61' font-family='sans-serif' font-size='32' font-weight='800' fill='%23ffffff' text-anchor='middle'>${initials}</text></svg>`;
  }
}
