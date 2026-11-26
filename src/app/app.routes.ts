import { Routes } from '@angular/router';
import { DashboardComponent } from './components/dashboard/dashboard';
import { MatchesComponent } from './components/matches/matches';
import { SimulatorComponent } from './components/simulator/simulator';
import { ValueBetsComponent } from './components/value-bets/value-bets';
import { BankrollComponent } from './components/bankroll/bankroll';
import { SettingsComponent } from './components/settings/settings';

export const routes: Routes = [
  { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
  { path: 'dashboard', component: DashboardComponent, title: 'FootPredict | Tableau de Bord' },
  { path: 'matches', component: MatchesComponent, title: 'FootPredict | Matchs & Pronostics' },
  { path: 'simulator', component: SimulatorComponent, title: 'FootPredict | Simulateur What-If' },
  { path: 'value-bets', component: ValueBetsComponent, title: 'FootPredict | Scanner Value Bets' },
  { path: 'bankroll', component: BankrollComponent, title: 'FootPredict | Gestionnaire de Bankroll' },
  { path: 'settings', component: SettingsComponent, title: 'FootPredict | Paramètres & APIs' },
  { path: '**', redirectTo: 'dashboard' }
];
