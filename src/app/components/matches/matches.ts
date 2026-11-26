import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { FootballDataService } from '../../services/football-data.service';
import { Fixture } from '../../models/football.models';
import { IconComponent } from '../icon/icon.component';

@Component({
  selector: 'app-matches',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  templateUrl: './matches.html',
  styleUrl: './matches.scss'
})
export class MatchesComponent implements OnInit {
  public fixtures = signal<Fixture[]>([]);
  public selectedLeague = signal<string>('ALL');
  public selectedPeriod = signal<'ALL' | 'TODAY' | 'TOMORROW' | 'WEEKEND'>('ALL');
  public onlyValueBets = signal<boolean>(false);
  public searchQuery = signal<string>('');
  public isSyncing = signal<boolean>(false);

  constructor(
    public dataService: FootballDataService,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.refreshFixtures();
    this.route.queryParams.subscribe(params => {
      if (params['league']) {
        this.selectedLeague.set(params['league']);
      }
    });
  }

  public refreshFixtures(): void {
    this.dataService.getEnrichedFixtures().subscribe(data => {
      this.fixtures.set(data);
    });
  }

  public syncLiveMatches(): void {
    this.isSyncing.set(true);
    this.dataService.syncLiveApi().subscribe({
      next: (res) => {
        this.dataService.getEnrichedFixtures().subscribe(data => {
          this.fixtures.set(data);
          this.isSyncing.set(false);
          alert(`Synchronisation API réussie : ${res.fixtures_count} matchs et ${res.teams_count} équipes mis à jour en direct (${res.played_matches_analyzed} matchs analysés) !`);
        });
      },
      error: () => {
        this.isSyncing.set(false);
        alert('Erreur lors de la synchronisation API. Vérifiez la connexion du serveur Python.');
      }
    });
  }

  private getDateOnly(dateStr?: string): string {
    if (!dateStr) return '';
    return dateStr.includes('T') ? dateStr.split('T')[0] : dateStr.trim();
  }

  public get todayDateStr(): string {
    return new Date().toISOString().split('T')[0];
  }

  public get tomorrowDateStr(): string {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return d.toISOString().split('T')[0];
  }

  public isToday(dateStr?: string): boolean {
    if (!dateStr) return false;
    return this.getDateOnly(dateStr) === this.todayDateStr;
  }

  public isTomorrow(dateStr?: string): boolean {
    if (!dateStr) return false;
    return this.getDateOnly(dateStr) === this.tomorrowDateStr;
  }

  public getDayBadge(dateStr?: string): { label: string; isToday: boolean; isTomorrow: boolean } {
    if (!dateStr) return { label: 'À Venir', isToday: false, isTomorrow: false };
    const dateOnly = this.getDateOnly(dateStr);
    if (dateOnly === this.todayDateStr) {
      return { label: "Aujourd'hui", isToday: true, isTomorrow: false };
    }
    if (dateOnly === this.tomorrowDateStr) {
      return { label: "Demain (J+1)", isToday: false, isTomorrow: true };
    }
    try {
      const dt = new Date(dateOnly + 'T12:00:00');
      const formatted = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).format(dt);
      return { label: formatted, isToday: false, isTomorrow: false };
    } catch {
      return { label: dateOnly, isToday: false, isTomorrow: false };
    }
  }

  public getPeriodCount(period: 'ALL' | 'TODAY' | 'TOMORROW' | 'WEEKEND'): number {
    const list = this.fixtures();
    if (period === 'ALL') return list.length;
    if (period === 'TODAY') {
      return list.filter(f => this.isToday(f.date)).length;
    }
    if (period === 'TOMORROW') {
      return list.filter(f => this.isTomorrow(f.date)).length;
    }
    if (period === 'WEEKEND') {
      return list.filter(f => {
        const d = this.getDateOnly(f.date);
        return d && d > this.tomorrowDateStr;
      }).length;
    }
    return 0;
  }

  public get filteredFixtures(): Fixture[] {
    let list = this.fixtures();

    if (this.selectedPeriod() === 'TODAY') {
      list = list.filter(f => this.isToday(f.date));
    } else if (this.selectedPeriod() === 'TOMORROW') {
      list = list.filter(f => this.isTomorrow(f.date));
    } else if (this.selectedPeriod() === 'WEEKEND') {
      list = list.filter(f => {
        const d = this.getDateOnly(f.date);
        return d && d > this.tomorrowDateStr;
      });
    }

    if (this.selectedLeague() !== 'ALL') {
      const sel = this.selectedLeague().toLowerCase();
      list = list.filter(f =>
        f.league?.toLowerCase() === sel ||
        f.league_info?.id?.toLowerCase() === sel ||
        f.league_info?.name?.toLowerCase().includes(sel)
      );
    }

    if (this.onlyValueBets()) {
      list = list.filter(f => f.value_bets && f.value_bets.length > 0);
    }

    const query = this.searchQuery().toLowerCase().trim();
    if (query) {
      list = list.filter(f =>
        f.home_team?.name.toLowerCase().includes(query) ||
        f.away_team?.name.toLowerCase().includes(query)
      );
    }

    // Chronological sorting: LIVE matches first, then closest UPCOMING matches (earliest hour first), then FINISHED
    return [...list].sort((a, b) => {
      const isLiveA = a.status === 'LIVE' || (a.status_display && a.status_display.includes("'")) ? 0 : 1;
      const isLiveB = b.status === 'LIVE' || (b.status_display && b.status_display.includes("'")) ? 0 : 1;
      if (isLiveA !== isLiveB) return isLiveA - isLiveB;

      const isFinA = a.status === 'FINISHED' || a.time === 'FIN' || a.status_display === 'FIN' ? 1 : 0;
      const isFinB = b.status === 'FINISHED' || b.time === 'FIN' || b.status_display === 'FIN' ? 1 : 0;
      if (isFinA !== isFinB) return isFinA - isFinB;

      const timeA = a.time && a.time.includes(':') ? a.time : (a.date && a.date.includes('T') ? a.date.split('T')[1].substring(0, 5) : '23:59');
      const timeB = b.time && b.time.includes(':') ? b.time : (b.date && b.date.includes('T') ? b.date.split('T')[1].substring(0, 5) : '23:59');

      const dateA = (a.date ? a.date.split('T')[0] : '') + ' ' + timeA;
      const dateB = (b.date ? b.date.split('T')[0] : '') + ' ' + timeB;

      return dateA.localeCompare(dateB);
    });
  }

  public filterByLeague(leagueId: string): void {
    this.selectedLeague.set(leagueId);
  }

  public onCardClick(fixture: Fixture): void {
    this.dataService.selectedMatchModal.set(fixture);
  }

  public onImgError(event: Event, teamName = 'FC'): void {
    const img = event.target as HTMLImageElement;
    img.src = '/leagues/generic-league.svg';
  }
}
