export interface League {
  id: string;
  name: string;
  country: string;
  flag: string;
  logo?: string;
  is_national?: boolean;
  avg_home_goals: number;
  avg_away_goals: number;
  home_advantage: number;
}

export interface Team {
  id: string;
  name: string;
  league: string;
  elo: number;
  attack: number;
  defense: number;
  form: ('W' | 'D' | 'L')[];
  clean_sheet_rate: number;
  failed_to_score_rate: number;
  xg_avg: number;
  logo: string;
}

export interface BookmakerOdds {
  home: number;
  draw: number;
  away: number;
  over25: number;
  under25: number;
  btts_yes: number;
  btts_no: number;
}

export interface ScoreProbability {
  score: string;
  home_goals: number;
  away_goals: number;
  probability: number;
}

export interface ExpectedGoals {
  home_xg: number;
  away_xg: number;
  total_xg: number;
}

export interface Probabilities {
  home_win: number;
  draw: number;
  away_win: number;
  double_chance_1x: number;
  double_chance_12: number;
  double_chance_x2: number;
  over_15: number;
  under_15: number;
  over_25: number;
  under_25: number;
  over_35: number;
  under_35: number;
  btts_yes: number;
  btts_no: number;
  clean_sheet_home: number;
  clean_sheet_away: number;
}

export interface FairOdds {
  home: number;
  draw: number;
  away: number;
  over_25: number;
  under_25: number;
  btts_yes: number;
  btts_no: number;
}

export interface PredictionResult {
  model: string;
  expected_goals: ExpectedGoals;
  probabilities: Probabilities;
  fair_odds: FairOdds;
  top_scores: ScoreProbability[];
  heatmap_matrix: number[][]; // 5x5 grid
  elo_diff: number;
}

export interface ValueBet {
  fixture_id?: string;
  match?: string;
  home_team?: Team;
  away_team?: Team;
  league?: string;
  flag?: string;
  date?: string;
  time?: string;
  market: string;
  selection: string;
  bookmaker_odd: number;
  fair_odd: number;
  model_probability: number;
  implied_probability: number;
  expected_value_pct: number;
  edge_pct: number;
  recommended_stake_pct: number;
  confidence: 'Élevée' | 'Moyenne' | 'Modérée';
}

export interface Fixture {
  id: string;
  league: string;
  home_team_id: string;
  away_team_id: string;
  date: string;
  time?: string;
  timezone?: string;
  round: string;
  status?: string;
  status_display?: string;
  home_score?: number | null;
  away_score?: number | null;
  odds: BookmakerOdds;
  home_team?: Team;
  away_team?: Team;
  league_info?: League;
  prediction?: PredictionResult;
  value_bets?: ValueBet[];
}

export interface MonteCarloResult {
  iterations: number;
  probabilities: {
    home_win: number;
    draw: number;
    away_win: number;
    over_15: number;
    over_25: number;
    over_35: number;
    btts_yes: number;
  };
  stats: {
    avg_home_goals: number;
    avg_away_goals: number;
    avg_total_goals: number;
    avg_corners: number;
    avg_yellow_cards: number;
  };
  distribution: {
    home_goals: number[];
    away_goals: number[];
  };
}

export interface BetRecord {
  id: string;
  date: string;
  time?: string;
  match: string;
  selection: string;
  odds: number;
  stake_fcfa: number;
  stake_eur: number;
  status: 'PENDING' | 'WON' | 'LOST';
  profit_fcfa: number;
  profit_eur: number;
  model_ev: number;
  // Autonomous AI Betting & 1X2 Coverage Extensions
  fixture_id?: string;
  bet_mode?: 'CONVICTION' | 'LEARNING';
  bet_mode_label?: string;
  reasoning?: string;
  coverage_group_id?: string;
  coverage_role?: '1' | 'X' | '2';
  learning_insight?: string;
  has_draw_tendency?: boolean;
  home_team?: Partial<Team> | any;
  away_team?: Partial<Team> | any;
  final_score?: string;
}

export interface CoverageTrioGroup {
  group_id: string;
  match: string;
  date: string;
  time?: string;
  bet_mode: 'CONVICTION' | 'LEARNING';
  reasoning: string;
  total_staked_fcfa: number;
  has_draw_tendency?: boolean;
  draw_tendency_pct?: number;
  home_team?: Partial<Team> | any;
  away_team?: Partial<Team> | any;
  status: 'PENDING' | 'RESOLVED';
  winning_role?: '1' | 'X' | '2';
  final_score?: string;
  net_profit_fcfa?: number;
  min_net_profit_fcfa?: number;   // Petit sous (le gain le plus faible des options couvertes)
  mid_net_profit_fcfa?: number;   // Au milieu (gain médian attendu)
  max_net_profit_fcfa?: number;   // Grand gain (meilleure issue si grosse cote passe)
  bets: BetRecord[];
}

export interface AILearningStats {
  total_decisions: number;
  conviction_count: number;
  learning_count: number;
  conviction_win_rate: number;
  learning_insights_generated: number;
  model_adaptation_score: number; // 0-100%
  last_adaptation_note: string;
}

export interface BankrollStats {
  initial_capital_fcfa: number;
  current_capital_fcfa: number;
  total_profit_fcfa: number;
  initial_capital_eur: number;
  current_capital_eur: number;
  total_profit_eur: number;
  total_bets: number;
  won_bets: number;
  lost_bets: number;
  pending_bets: number;
  win_rate: number;
  roi_pct: number;
}

export interface DailyGoalStatus {
  target_profit_fcfa: number;       // e.g. 2,500 FCFA (up to 100,000+ FCFA)
  floor_profit_fcfa: number;        // minimum guaranteed floor, e.g. 1,500 FCFA
  today_realized_profit_fcfa: number;
  today_pending_potential_profit_fcfa: number;
  progress_pct: number;
  status: 'PENDING' | 'REACHED' | 'EXCEEDED';
  tier_name: string;               // e.g. "Phase Initiale (500F min)", "Échelon Croissance", "Échelon Pro", "Échelon Expert (100k/jour)"
  tier_max_target: number;
  // Bilan financier clair exigé par l'utilisateur :
  today_total_staked_fcfa: number;  // Combien nous ont coûté tous les paris engagés aujourd'hui
  today_min_guaranteed_profit_fcfa: number; // Petit sous (minimum garanti si la plus petite cote passe)
  today_mid_expected_profit_fcfa: number;   // Au milieu (gain médian attendu)
  today_max_potential_profit_fcfa: number;  // Grand gain (si tout se passe au mieux)
  active_matches_count: number;
}

export interface SystemSettings {
  engine_mode: 'python' | 'standalone';
  python_api_url: string;
  football_data_api_key?: string;
  rapidapi_key?: string;
  bankroll_size_fcfa: number; // default 5000 FCFA
  kelly_fraction: number; // 0.25 = quarter Kelly
  min_ev_threshold: number; // 0.03 = 3%
}
