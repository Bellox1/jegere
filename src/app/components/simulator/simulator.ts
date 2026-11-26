import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { FootballDataService } from '../../services/football-data.service';
import { PredictionEngineService } from '../../services/prediction-engine.service';
import { Team, Fixture, PredictionResult, MonteCarloResult } from '../../models/football.models';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-simulator',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  templateUrl: './simulator.html',
  styleUrl: './simulator.scss'
})
export class SimulatorComponent implements OnInit {
  public homeTeamId: string = 'RMA';
  public awayTeamId: string = 'MCI';

  public customHomeAttack: number = 1.60;
  public customHomeDefense: number = 0.60;
  public customAwayAttack: number = 1.55;
  public customAwayDefense: number = 0.72;

  public neutralVenue: boolean = false;
  public iterations: number = 10000;

  public predictionResult = signal<PredictionResult | null>(null);
  public mcResult = signal<MonteCarloResult | null>(null);
  public isComputing = signal<boolean>(false);

  constructor(
    public dataService: FootballDataService,
    private engine: PredictionEngineService,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.route.queryParams.subscribe(params => {
      if (params['home'] && params['away']) {
        const applied = this.applyQueryParams(params);
        if (!applied) {
          const checkTimer = setInterval(() => {
            if (this.dataService.teams().length > 0) {
              if (this.applyQueryParams(params)) {
                clearInterval(checkTimer);
              }
            }
          }, 300);
          setTimeout(() => clearInterval(checkTimer), 5000);
        }
      } else {
        this.syncTeamDefaults();
        this.runSimulation();

        // Auto-update if teams load asynchronously
        const checkTeams = setInterval(() => {
          if (this.dataService.teams().length > 0) {
            this.syncTeamDefaults();
            this.runSimulation();
            clearInterval(checkTeams);
          }
        }, 500);
      }
    });
  }

  private applyQueryParams(params: Record<string, any>): boolean {
    const homeParam = params['home'];
    const awayParam = params['away'];
    if (!homeParam || !awayParam) return false;

    const teams = this.dataService.teams();
    let ht = this.dataService.getTeamById(homeParam) || teams.find(t => t.name.toLowerCase() === homeParam.toLowerCase());
    let at = this.dataService.getTeamById(awayParam) || teams.find(t => t.name.toLowerCase() === awayParam.toLowerCase());

    if (!ht || !at) {
      try {
        const cached = localStorage.getItem('fp_cached_fixtures');
        if (cached) {
          const fixtures: Fixture[] = JSON.parse(cached);
          const fix = fixtures.find(f => 
            (f.home_team_id === homeParam || f.home_team?.name.toLowerCase() === homeParam.toLowerCase()) &&
            (f.away_team_id === awayParam || f.away_team?.name.toLowerCase() === awayParam.toLowerCase())
          );
          if (fix) {
            if (!ht && fix.home_team) {
              ht = fix.home_team;
              this.dataService.teams.update(curr => curr.some(t => t.id === ht!.id) ? curr : [...curr, ht!]);
            }
            if (!at && fix.away_team) {
              at = fix.away_team;
              this.dataService.teams.update(curr => curr.some(t => t.id === at!.id) ? curr : [...curr, at!]);
            }
          }
        }
      } catch {}
    }

    if (ht && at) {
      this.homeTeamId = ht.id;
      this.awayTeamId = at.id;
      this.customHomeAttack = ht.attack;
      this.customHomeDefense = ht.defense;
      this.customAwayAttack = at.attack;
      this.customAwayDefense = at.defense;
      this.runSimulation();
      return true;
    }
    return false;
  }

  public get selectedHomeTeam(): Team | undefined {
    return this.dataService.getTeamById(this.homeTeamId);
  }

  public get selectedAwayTeam(): Team | undefined {
    return this.dataService.getTeamById(this.awayTeamId);
  }

  public get isSameTeam(): boolean {
    return !!this.homeTeamId && this.homeTeamId === this.awayTeamId;
  }

  public onImgError(event: Event, teamName?: string): void {
    const el = event.target as HTMLImageElement;
    if (el) {
      const initials = (teamName || 'FC').substring(0, 2).toUpperCase();
      const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><circle cx='50' cy='50' r='46' fill='%23141417' stroke='%233f3f46' stroke-width='4'/><text x='50' y='61' font-family='system-ui,sans-serif' font-size='32' font-weight='800' fill='%23ffffff' text-anchor='middle'>${initials}</text></svg>`;
      el.src = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
    }
  }

  public onHomeTeamChange(): void {
    if (this.homeTeamId === this.awayTeamId) {
      const other = this.dataService.teams().find(t => t.id !== this.homeTeamId);
      if (other) {
        this.awayTeamId = other.id;
        const at = this.dataService.getTeamById(this.awayTeamId);
        if (at) {
          this.customAwayAttack = at.attack;
          this.customAwayDefense = at.defense;
        }
      }
    }
    const t = this.dataService.getTeamById(this.homeTeamId);
    if (t) {
      this.customHomeAttack = t.attack;
      this.customHomeDefense = t.defense;
    }
    this.runSimulation();
  }

  public onAwayTeamChange(): void {
    if (this.awayTeamId === this.homeTeamId) {
      const other = this.dataService.teams().find(t => t.id !== this.awayTeamId);
      if (other) {
        this.homeTeamId = other.id;
        const ht = this.dataService.getTeamById(this.homeTeamId);
        if (ht) {
          this.customHomeAttack = ht.attack;
          this.customHomeDefense = ht.defense;
        }
      }
    }
    const t = this.dataService.getTeamById(this.awayTeamId);
    if (t) {
      this.customAwayAttack = t.attack;
      this.customAwayDefense = t.defense;
    }
    this.runSimulation();
  }

  public syncTeamDefaults(): void {
    const list = this.dataService.teams();
    if (list.length >= 2) {
      if (!this.dataService.getTeamById(this.homeTeamId)) {
        this.homeTeamId = list[0].id;
      }
      if (!this.dataService.getTeamById(this.awayTeamId) || this.awayTeamId === this.homeTeamId) {
        const candidate = list.find(t => t.id !== this.homeTeamId);
        this.awayTeamId = candidate ? candidate.id : list[1].id;
      }
    }
    const ht = this.dataService.getTeamById(this.homeTeamId);
    if (ht) {
      this.customHomeAttack = ht.attack;
      this.customHomeDefense = ht.defense;
    }
    const at = this.dataService.getTeamById(this.awayTeamId);
    if (at) {
      this.customAwayAttack = at.attack;
      this.customAwayDefense = at.defense;
    }
  }

  public runSimulation(): void {
    if (this.isSameTeam) {
      this.predictionResult.set(null);
      this.mcResult.set(null);
      return;
    }

    const homeTeam = this.dataService.getTeamById(this.homeTeamId);
    const awayTeam = this.dataService.getTeamById(this.awayTeamId);
    if (!homeTeam || !awayTeam) return;

    this.isComputing.set(true);

    const adjustedHome: Team = {
      ...homeTeam,
      attack: Number(this.customHomeAttack),
      defense: Number(this.customHomeDefense)
    };

    const adjustedAway: Team = {
      ...awayTeam,
      attack: Number(this.customAwayAttack),
      defense: Number(this.customAwayDefense)
    };

    const league = this.dataService.getLeagueById(homeTeam.league) || this.dataService.leagues()[0];

    const pred = this.engine.predictMatch(adjustedHome, adjustedAway, league, this.neutralVenue);
    this.predictionResult.set(pred);

    this.dataService.simulateMatch(
      pred.expected_goals.home_xg,
      pred.expected_goals.away_xg,
      this.iterations
    ).subscribe(mc => {
      this.mcResult.set(mc);
      this.isComputing.set(false);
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
}
