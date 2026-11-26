import { Injectable, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, catchError, map, tap, timeout } from 'rxjs';
import {
  League,
  Team,
  Fixture,
  PredictionResult,
  ValueBet,
  MonteCarloResult,
  SystemSettings
} from '../models/football.models';
import { PredictionEngineService } from './prediction-engine.service';
import { AutoBettorService } from './auto-bettor.service';

import { environment } from '../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class FootballDataService {
  private readonly defaultApiUrl = environment.defaultPythonApiUrl;

  public leagues = signal<League[]>([]);
  public teams = signal<Team[]>([]);
  public selectedLeagueId = signal<string>('ALL');
  public selectedMatchModal = signal<Fixture | null>(null);

  public settings = signal<SystemSettings>({
    engine_mode: 'python',
    python_api_url: this.defaultApiUrl,
    bankroll_size_fcfa: 5000,
    kelly_fraction: 0.25,
    min_ev_threshold: 0.03
  });

  public isPythonOnline = signal<boolean>(false);
  public lastSyncTime = signal<Date>(new Date());

  public normalizeTeam(team: Team): Team {
    if (team && team.elo && team.elo > 100) {
      // Automatically convert legacy Elo (>1000) to BeSoccer (0-100)
      team.elo = Math.round(65 + ((team.elo - 1200) / 900) * 32);
      if (team.elo > 99) team.elo = 98;
      if (team.elo < 60) team.elo = 65;
    }
    return team;
  }

  public normalizeLeague(league: League): League {
    if (league && (!league.country || league.country === 'Monde')) {
      league.country = 'International';
    }
    return league;
  }

  constructor(
    private http: HttpClient,
    private engine: PredictionEngineService,
    public autoBettor: AutoBettorService
  ) {
    try {
      const cTeams = localStorage.getItem('fp_cached_teams');
      if (cTeams) {
        const parsed: Team[] = JSON.parse(cTeams).map((t: Team) => this.normalizeTeam(t));
        this.teams.set(parsed);
      }
      const cLeagues = localStorage.getItem('fp_cached_leagues');
      if (cLeagues) {
        const parsedLeagues: League[] = JSON.parse(cLeagues).map((l: League) => this.normalizeLeague(l));
        this.leagues.set(parsedLeagues);
      }
      const cFix = localStorage.getItem('fp_cached_fixtures');
      if (cFix) {
        const parsedFix: Fixture[] = JSON.parse(cFix);
        if (this.autoBettor.autoBetEnabled()) {
          this.autoBettor.processUpcomingFixtures(parsedFix);
        }
      }
    } catch {}
    this.checkPythonBackend();
  }

  public checkPythonBackend(): void {
    const url = `${this.settings().python_api_url}/api/status`;
    this.http.get<{ status: string; active_teams: number; active_fixtures: number }>(url).pipe(
      timeout(4000),
      tap(res => {
        if (res && res.status === 'online') {
          this.isPythonOnline.set(true);
          this.loadDynamicMeta();
        }
      }),
      catchError(() => {
        this.isPythonOnline.set(false);
        return of(null);
      })
    ).subscribe();
  }

  public loadDynamicMeta(): void {
    const baseUrl = this.settings().python_api_url;
    this.http.get<League[]>(`${baseUrl}/api/leagues`).subscribe({
      next: (data) => {
        if (data && data.length > 0) {
          const normalized = data.map(l => this.normalizeLeague(l));
          this.leagues.set(normalized);
          try { localStorage.setItem('fp_cached_leagues', JSON.stringify(normalized)); } catch {}
        }
      },
      error: () => {
        try {
          const c = localStorage.getItem('fp_cached_leagues');
          if (c) {
            const parsed = JSON.parse(c).map((l: League) => this.normalizeLeague(l));
            this.leagues.set(parsed);
          }
        } catch {}
      }
    });

    this.http.get<Team[]>(`${baseUrl}/api/teams`).subscribe({
      next: (data) => {
        if (data && data.length > 0) {
          const normalized = data.map(t => this.normalizeTeam(t));
          this.teams.set(normalized);
          try { localStorage.setItem('fp_cached_teams', JSON.stringify(normalized)); } catch {}
        }
      },
      error: () => {
        try {
          const c = localStorage.getItem('fp_cached_teams');
          if (c) {
            const parsed = JSON.parse(c).map((t: Team) => this.normalizeTeam(t));
            this.teams.set(parsed);
          }
        } catch {}
      }
    });
  }

  public syncLiveApi(): Observable<any> {
    const baseUrl = this.settings().python_api_url;
    const token = this.settings().football_data_api_key;
    return this.http.post<any>(`${baseUrl}/api/sync`, { football_data_token: token }).pipe(
      tap(() => {
        this.lastSyncTime.set(new Date());
        this.loadDynamicMeta();
      })
    );
  }

  public getEnrichedFixtures(): Observable<Fixture[]> {
    return this.http.get<Fixture[]>(`${this.settings().python_api_url}/api/fixtures`).pipe(
      tap(fixtures => {
        if (fixtures && fixtures.length > 0) {
          try {
            localStorage.setItem('fp_cached_fixtures', JSON.stringify(fixtures));
          } catch {}
          if (this.autoBettor.autoBetEnabled()) {
            this.autoBettor.processUpcomingFixtures(fixtures);
          }
        }
      }),
      catchError(() => {
        try {
          const cached = localStorage.getItem('fp_cached_fixtures');
          if (cached) {
            const parsed = JSON.parse(cached);
            if (this.autoBettor.autoBetEnabled()) {
              this.autoBettor.processUpcomingFixtures(parsed);
            }
            return of(parsed);
          }
        } catch {}
        return of([]);
      })
    );
  }

  public getLocallyEnrichedFixtures(): Fixture[] {
    return [];
  }

  public simulateMatch(homeXg: number, awayXg: number, iterations = 10000): Observable<MonteCarloResult> {
    const usePython = this.settings().engine_mode === 'python' && this.isPythonOnline();

    if (usePython) {
      return this.http.post<MonteCarloResult>(`${this.settings().python_api_url}/api/simulate`, {
        home_xg: homeXg,
        away_xg: awayXg,
        iterations
      }).pipe(
        catchError(() => of(this.engine.simulateMonteCarlo(homeXg, awayXg, 5000)))
      );
    }

    return of(this.engine.simulateMonteCarlo(homeXg, awayXg, 5000));
  }

  public updateSettings(newSettings: Partial<SystemSettings>): void {
    this.settings.update(curr => ({ ...curr, ...newSettings }));
    this.checkPythonBackend();
  }

  public getTeamById(id: string): Team | undefined {
    return this.teams().find(t => t.id === id);
  }

  public getLeagueById(id: string): League | undefined {
    return this.leagues().find(l => l.id === id);
  }
}
