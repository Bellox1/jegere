import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FootballDataService } from '../../services/football-data.service';
import { BankrollService } from '../../services/bankroll.service';
import { ValueBet } from '../../models/football.models';
import { IconComponent } from '../icon/icon.component';
import { EUR_TO_FCFA_RATE } from '../../pipes/fcfa.pipe';

@Component({
  selector: 'app-value-bets',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  templateUrl: './value-bets.html',
  styleUrl: './value-bets.scss'
})
export class ValueBetsComponent implements OnInit {
  public valueBets = signal<ValueBet[]>([]);
  public minEv = signal<number>(3); // 3% minimum
  public selectedLeague = signal<string>('ALL');

  public readonly fcfaRate = EUR_TO_FCFA_RATE;

  constructor(
    public dataService: FootballDataService,
    public bankrollService: BankrollService
  ) {}

  ngOnInit(): void {
    this.loadValueBets();
  }

  public onImgError(event: Event, teamName?: string): void {
    const el = event.target as HTMLImageElement;
    if (el) {
      const initials = (teamName || 'FC').substring(0, 2).toUpperCase();
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='46' fill='%23141417' stroke='%233f3f46' stroke-width='4'/><text x='50' y='61' font-family='system-ui,sans-serif' font-size='32' font-weight='800' fill='%23ffffff' text-anchor='middle'>${initials}</text></svg>`;
      el.src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    }
  }

  public loadValueBets(): void {
    this.dataService.getEnrichedFixtures().subscribe(fixtures => {
      const list: ValueBet[] = [];
      for (const f of fixtures) {
        if (f.value_bets) {
          for (const vb of f.value_bets) {
            list.push({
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
      this.valueBets.set(list);
    });
  }

  public get filteredBets(): ValueBet[] {
    return this.valueBets()
      .filter(vb => vb.expected_value_pct >= this.minEv())
      .filter(vb => this.selectedLeague() === 'ALL' || vb.league === this.selectedLeague())
      .sort((a, b) => b.expected_value_pct - a.expected_value_pct);
  }

  // Calculated natively on the user's FCFA bankroll (default 5000 FCFA)
  public getRecommendedStakeFcfa(vb: ValueBet): number {
    const cap = this.bankrollService.stats().current_capital_fcfa;
    return Math.max(100, Math.round(cap * (vb.recommended_stake_pct / 100)));
  }

  public getPotentialNetProfitFcfa(vb: ValueBet): number {
    const stake = this.getRecommendedStakeFcfa(vb);
    return Math.round(stake * vb.bookmaker_odd - stake);
  }

  public placeBet(vb: ValueBet): void {
    const stakeFcfa = this.getRecommendedStakeFcfa(vb);
    this.bankrollService.placeBet({
      date: new Date().toISOString().split('T')[0],
      match: vb.match || 'Match Value Bet',
      selection: `${vb.selection} @ ${vb.bookmaker_odd}`,
      odds: vb.bookmaker_odd,
      stake_fcfa: stakeFcfa,
      model_ev: vb.expected_value_pct
    });
    alert(`Pari placé avec succès : ${stakeFcfa} FCFA sur [${vb.selection}] à cote ${vb.bookmaker_odd}`);
  }
}
