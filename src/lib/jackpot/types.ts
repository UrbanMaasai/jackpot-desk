export type JackpotId = "mega" | "midweek";

export type Outcome = "1" | "X" | "2";

export type GameDraft = {
  game_id: number;
  home: string;
  away: string;
  country: string;
  league: string;
  date: string;
  time: string;
  odds_1: string;
  odds_x: string;
  odds_2: string;
  h2h_home_wins: string;
  h2h_draws: string;
  h2h_away_wins: string;
  home_form_last5: string;
  away_form_last5: string;
  avg_goals_home: string;
  avg_goals_away: string;
  status: string;
};

export type SnapRow = {
  game_id: number;
  home: string;
  away: string;
  odds_1: number;
  odds_x: number;
  odds_2: number;
};

export type Snap = {
  ts: string;
  rows: SnapRow[];
};

export type Expert = {
  game_id: number;
  source: string;
  pick: Outcome;
};

export const MARK_CODES = ["1", "X", "2", "1X", "12", "X2", "1X2", "0"] as const;
export type MarkCode = (typeof MARK_CODES)[number];

export type Mark = {
  game_id: number;
  code: MarkCode;
};

export type Book = {
  games: GameDraft[];
  snaps: Snap[];
  experts: Expert[];
  marks: Mark[];
  origin: "sample" | "user";
  sampleSig: string[];
};

export type JackpotMeta = {
  id: JackpotId;
  label: string;
  short: string;
  games: number;
  sms: string;
  url: string;
};

export const JACKPOTS: Record<JackpotId, JackpotMeta> = {
  mega: {
    id: "mega",
    label: "Mega Jackpot Pro",
    short: "Mega",
    games: 17,
    sms: "MJP#",
    url: "https://www.ke.sportpesa.com/en/mega-jackpot-pro",
  },
  midweek: {
    id: "midweek",
    label: "Midweek Jackpot",
    short: "Midweek",
    games: 13,
    sms: "JP#",
    url: "https://www.ke.sportpesa.com/en/jackpot",
  },
};

export const STAT_KEYS = [
  "h2h_home_wins",
  "h2h_draws",
  "h2h_away_wins",
  "home_form_last5",
  "away_form_last5",
  "avg_goals_home",
  "avg_goals_away",
] as const;

export type StatKey = (typeof STAT_KEYS)[number];

export function emptyGame(id: number): GameDraft {
  return {
    game_id: id,
    home: "",
    away: "",
    country: "",
    league: "",
    date: "",
    time: "",
    odds_1: "",
    odds_x: "",
    odds_2: "",
    h2h_home_wins: "",
    h2h_draws: "",
    h2h_away_wins: "",
    home_form_last5: "",
    away_form_last5: "",
    avg_goals_home: "",
    avg_goals_away: "",
    status: "Upcoming",
  };
}
