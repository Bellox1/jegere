import { Component, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FootballDataService } from '../../services/football-data.service';
import { BankrollService } from '../../services/bankroll.service';
import { SystemSettings } from '../../models/football.models';
import { IconComponent } from '../icon/icon.component';
import { EUR_TO_FCFA_RATE } from '../../pipes/fcfa.pipe';

import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  templateUrl: './settings.html',
  styleUrl: './settings.scss'
})
export class SettingsComponent implements OnInit {
  public settings: SystemSettings = {
    engine_mode: 'python',
    python_api_url: environment.defaultPythonApiUrl,
    football_data_api_key: '',
    rapidapi_key: '',
    bankroll_size_fcfa: 5000,
    kelly_fraction: 0.25,
    min_ev_threshold: 0.03
  };

  public testStatus = signal<'IDLE' | 'TESTING' | 'SUCCESS' | 'ERROR'>('IDLE');
  public testMessage = signal<string>('');
  public readonly fcfaRate = EUR_TO_FCFA_RATE;

  constructor(
    public dataService: FootballDataService,
    private bankrollService: BankrollService
  ) {}

  ngOnInit(): void {
    this.settings = { ...this.dataService.settings() };
    this.settings.bankroll_size_fcfa = this.bankrollService.initialCapitalFcfa();
  }

  public testConnection(): void {
    this.testStatus.set('TESTING');
    this.testMessage.set('Test de connexion au serveur FastAPI...');

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    fetch(`${this.settings.python_api_url}/api/status`, { signal: controller.signal })
      .then(res => {
        clearTimeout(timeoutId);
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} ${res.statusText}`);
        }
        return res.json();
      })
      .then(data => {
        if (data && data.status === 'online') {
          this.testStatus.set('SUCCESS');
          this.testMessage.set(`Connecté avec succès au serveur Python ! (${data.active_teams} équipes, ${data.active_fixtures} matchs en direct).`);
          this.dataService.isPythonOnline.set(true);
          this.dataService.updateSettings({
            engine_mode: 'python',
            python_api_url: this.settings.python_api_url
          });
          this.dataService.loadDynamicMeta();
        } else {
          this.testStatus.set('ERROR');
          this.testMessage.set('Réponse inattendue du serveur.');
        }
      })
      .catch(err => {
        clearTimeout(timeoutId);
        this.testStatus.set('ERROR');
        if (err.name === 'AbortError') {
          this.testMessage.set("Délai d'attente dépassé (timeout 4s). Le serveur Python n'a pas répondu. Redémarrez le serveur avec 'python backend/run.py'.");
        } else {
          this.testMessage.set(`Impossible de contacter le serveur Python (${err.message}). Vérifiez que la commande 'python backend/run.py' est bien lancée dans votre terminal.`);
        }
      });
  }

  public saveSettings(): void {
    this.dataService.updateSettings(this.settings);
    this.bankrollService.setInitialCapitalFcfa(Number(this.settings.bankroll_size_fcfa));
    alert('Paramètres enregistrés avec succès ! Sous initial synchronisé à ' + this.settings.bankroll_size_fcfa + ' FCFA.');
  }
}
