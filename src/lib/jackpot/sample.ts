import { round2, signature } from "./model";
import type { Book, Expert, GameDraft, JackpotId, Snap } from "./types";
import { emptyGame } from "./types";

type Seed = {
  home: string;
  away: string;
  league: string;
  country: string;
  open: [number, number, number];
  now: [number, number, number];
};

const STAMPS = ["2026-11-26T09:10+03:00", "2026-11-27T19:05+03:00", "2026-11-28T08:40+03:00"];

const MEGA: Seed[] = [
  { home: "Arsenal", away: "Wolves", league: "Premier League", country: "England", open: [1.45, 4.4, 7.2], now: [1.34, 5.0, 8.6] },
  { home: "Real Madrid", away: "Getafe", league: "La Liga", country: "Spain", open: [1.22, 6.4, 12], now: [1.28, 5.8, 10.5] },
  { home: "Inter", away: "Torino", league: "Serie A", country: "Italy", open: [1.62, 3.8, 5.4], now: [1.55, 4.0, 5.9] },
  { home: "Bayern", away: "St. Pauli", league: "Bundesliga", country: "Germany", open: [1.18, 7.2, 14], now: [1.16, 7.8, 15] },
  { home: "PSG", away: "Nantes", league: "Ligue 1", country: "France", open: [1.3, 5.4, 9], now: [1.38, 4.9, 7.6] },
  { home: "Liverpool", away: "West Ham", league: "Premier League", country: "England", open: [1.48, 4.5, 6.2], now: [1.4, 4.8, 7.0] },
  { home: "Barcelona", away: "Athletic Club", league: "La Liga", country: "Spain", open: [1.72, 3.7, 4.6], now: [1.9, 3.5, 4.0] },
  { home: "Juventus", away: "Fiorentina", league: "Serie A", country: "Italy", open: [2.05, 3.3, 3.6], now: [1.88, 3.4, 4.1] },
  { home: "Dortmund", away: "Mainz", league: "Bundesliga", country: "Germany", open: [1.55, 4.2, 5.5], now: [1.48, 4.4, 6.0] },
  { home: "Marseille", away: "Lille", league: "Ligue 1", country: "France", open: [2.45, 3.2, 2.85], now: [2.7, 3.15, 2.6] },
  { home: "Man City", away: "Brighton", league: "Premier League", country: "England", open: [1.36, 5.1, 8.0], now: [1.42, 4.7, 7.2] },
  { home: "Atletico", away: "Rayo Vallecano", league: "La Liga", country: "Spain", open: [1.58, 3.9, 5.8], now: [1.5, 4.1, 6.4] },
  { home: "Napoli", away: "Lecce", league: "Serie A", country: "Italy", open: [1.44, 4.3, 7.0], now: [1.36, 4.8, 8.2] },
  { home: "Leverkusen", away: "Freiburg", league: "Bundesliga", country: "Germany", open: [1.8, 3.6, 4.2], now: [1.95, 3.45, 3.8] },
  { home: "Monaco", away: "Rennes", league: "Ligue 1", country: "France", open: [2.1, 3.35, 3.4], now: [2.25, 3.2, 3.2] },
  { home: "Chelsea", away: "Fulham", league: "Premier League", country: "England", open: [1.66, 3.85, 5.0], now: [1.58, 4.0, 5.5] },
  { home: "Sporting", away: "Gil Vicente", league: "Liga Portugal", country: "Portugal", open: [1.4, 4.5, 7.5], now: [1.33, 4.9, 8.4] },
];

const MIDWEEK: Seed[] = [
  { home: "Ajax", away: "Utrecht", league: "Eredivisie", country: "Netherlands", open: [1.52, 4.1, 5.6], now: [1.44, 4.4, 6.4] },
  { home: "Benfica", away: "Braga", league: "Liga Portugal", country: "Portugal", open: [1.7, 3.7, 4.6], now: [1.85, 3.5, 4.1] },
  { home: "Celtic", away: "Hibernian", league: "Premiership", country: "Scotland", open: [1.38, 4.7, 7.8], now: [1.32, 5.0, 8.6] },
  { home: "Galatasaray", away: "Besiktas", league: "Super Lig", country: "Turkiye", open: [1.95, 3.4, 3.7], now: [2.15, 3.25, 3.3] },
  { home: "Porto", away: "Vitoria", league: "Liga Portugal", country: "Portugal", open: [1.48, 4.2, 6.4], now: [1.4, 4.5, 7.2] },
  { home: "Rangers", away: "Aberdeen", league: "Premiership", country: "Scotland", open: [1.6, 3.9, 5.2], now: [1.72, 3.7, 4.6] },
  { home: "PSV", away: "Twente", league: "Eredivisie", country: "Netherlands", open: [1.42, 4.6, 6.8], now: [1.36, 5.0, 7.6] },
  { home: "Anderlecht", away: "Genk", league: "Pro League", country: "Belgium", open: [2.3, 3.3, 3.0], now: [2.55, 3.2, 2.7] },
  { home: "Olympiacos", away: "PAOK", league: "Greek Super League", country: "Greece", open: [2.05, 3.15, 3.6], now: [1.92, 3.25, 3.9] },
  { home: "Fenerbahce", away: "Trabzonspor", league: "Super Lig", country: "Turkiye", open: [1.78, 3.55, 4.3], now: [1.66, 3.75, 4.8] },
  { home: "Club Brugge", away: "Gent", league: "Pro League", country: "Belgium", open: [1.88, 3.5, 3.9], now: [2.05, 3.35, 3.5] },
  { home: "Red Star", away: "Partizan", league: "SuperLiga", country: "Serbia", open: [1.74, 3.45, 4.7], now: [1.62, 3.7, 5.2] },
  { home: "Young Boys", away: "Basel", league: "Swiss Super League", country: "Switzerland", open: [2.15, 3.3, 3.25], now: [2.4, 3.2, 2.9] },
];

const MEGA_EXPERTS: Expert[] = [
  { game_id: 7, source: "Sample A", pick: "1" },
  { game_id: 7, source: "Sample B", pick: "1" },
  { game_id: 8, source: "Sample A", pick: "1" },
  { game_id: 8, source: "Sample B", pick: "X" },
  { game_id: 10, source: "Sample A", pick: "2" },
  { game_id: 10, source: "Sample B", pick: "2" },
  { game_id: 10, source: "Sample C", pick: "X" },
  { game_id: 15, source: "Sample A", pick: "X" },
  { game_id: 15, source: "Sample B", pick: "2" },
];

const MIDWEEK_EXPERTS: Expert[] = [
  { game_id: 4, source: "Sample A", pick: "X" },
  { game_id: 4, source: "Sample B", pick: "2" },
  { game_id: 8, source: "Sample A", pick: "2" },
  { game_id: 8, source: "Sample B", pick: "2" },
  { game_id: 13, source: "Sample A", pick: "2" },
  { game_id: 13, source: "Sample B", pick: "X" },
];

function gameFrom(seed: Seed, id: number, prices: [number, number, number]): GameDraft {
  return {
    ...emptyGame(id),
    home: seed.home,
    away: seed.away,
    league: seed.league,
    country: seed.country,
    odds_1: prices[0].toFixed(2),
    odds_x: prices[1].toFixed(2),
    odds_2: prices[2].toFixed(2),
  };
}

function midpoint(open: [number, number, number], now: [number, number, number]): [number, number, number] {
  return [round2((open[0] + now[0]) / 2), round2((open[1] + now[1]) / 2), round2((open[2] + now[2]) / 2)];
}

export function makeSampleBook(id: JackpotId): Book {
  const seeds = id === "mega" ? MEGA : MIDWEEK;
  const stages = seeds.map((seed) => [seed.open, midpoint(seed.open, seed.now), seed.now] as const);
  const games = seeds.map((seed, index) => gameFrom(seed, index + 1, stages[index][2]));
  const snaps: Snap[] = STAMPS.map((ts, stage) => ({
    ts,
    rows: seeds.map((seed, index) => ({
      game_id: index + 1,
      home: seed.home,
      away: seed.away,
      odds_1: stages[index][stage][0],
      odds_x: stages[index][stage][1],
      odds_2: stages[index][stage][2],
    })),
  }));
  return {
    games,
    snaps,
    experts: id === "mega" ? MEGA_EXPERTS : MIDWEEK_EXPERTS,
    marks: [],
    origin: "sample",
    sampleSig: signature(games),
  };
}
