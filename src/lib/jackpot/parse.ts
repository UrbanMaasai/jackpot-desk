import { parseOdd } from "./model";
import type { Expert, Outcome } from "./types";
import { STAT_KEYS } from "./types";

export type ParsedGame = {
  game_id?: number;
  home: string;
  away: string;
  odds_1: string;
  odds_x: string;
  odds_2: string;
  country: string;
  league: string;
  date: string;
  time: string;
  h2h_home_wins: string;
  h2h_draws: string;
  h2h_away_wins: string;
  home_form_last5: string;
  away_form_last5: string;
  avg_goals_home: string;
  avg_goals_away: string;
  status: string;
};

const ODD_LINE = /^\d{1,2}[.,]\d{1,2}$/;

function isName(s: string): boolean {
  return /[A-Za-z]{2}/.test(s) && !ODD_LINE.test(s);
}

function cleanOdd(s: string): string | null {
  const n = parseOdd(s);
  return n === null ? null : n.toFixed(2);
}

function blankExtras(): Omit<ParsedGame, "home" | "away" | "odds_1" | "odds_x" | "odds_2"> {
  return {
    country: "",
    league: "",
    date: "",
    time: "",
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

export function parseTable(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"') {
        if (src[i + 1] === '"') {
          cell += '"';
          i += 1;
        } else quoted = false;
      } else cell += c;
      continue;
    }
    if (c === '"') quoted = true;
    else if (c === "," || c === "\t" || c === ";") {
      row.push(cell.trim());
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && src[i + 1] === "\n") i += 1;
      row.push(cell.trim());
      cell = "";
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
    } else cell += c;
  }
  row.push(cell.trim());
  if (row.some((value) => value !== "")) rows.push(row);
  return rows;
}

function splitTeams(teams: string): [string, string] | null {
  const parts = teams
    .trim()
    .replace(/[,\s]+$/, "")
    .split(/\s+vs\.?\s+|\s+v\s+|\s+[-–—]\s+/i);
  if (parts.length < 2) return null;
  const home = parts[0].trim();
  const away = parts.slice(1).join(" - ").trim();
  if (home.length < 2 || away.length < 2) return null;
  return [home, away];
}

function rowFromTeams(home: string, away: string, o1: string, ox: string, o2: string): ParsedGame | null {
  const a = cleanOdd(o1);
  const b = cleanOdd(ox);
  const c = cleanOdd(o2);
  if (!a || !b || !c) return null;
  return { ...blankExtras(), home, away, odds_1: a, odds_x: b, odds_2: c };
}

function parseLines(text: string): ParsedGame[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const games: ParsedGame[] = [];
  for (const line of lines) {
    const stripped = line.replace(/^\d{1,2}[.)]\s*/, "");
    const match = stripped.match(/^(.*?)(\d{1,2}[.,]\d{1,2})\s+(\d{1,2}[.,]\d{1,2})\s+(\d{1,2}[.,]\d{1,2})\s*$/);
    if (!match) continue;
    const teams = splitTeams(match[1]);
    if (!teams) continue;
    const game = rowFromTeams(teams[0], teams[1], match[2], match[3], match[4]);
    if (game) games.push(game);
  }
  return games;
}

function parseBlocks(text: string): ParsedGame[] {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const games: ParsedGame[] = [];
  let i = 0;
  while (i < lines.length) {
    if (/^\d{1,2}$/.test(lines[i]) && i + 5 < lines.length) {
      const game = isName(lines[i + 1]) && isName(lines[i + 2])
        ? rowFromTeams(lines[i + 1], lines[i + 2], lines[i + 3], lines[i + 4], lines[i + 5])
        : null;
      if (game) {
        games.push(game);
        i += 6;
        continue;
      }
    }
    if (i + 4 < lines.length && isName(lines[i]) && isName(lines[i + 1])) {
      const game = rowFromTeams(lines[i], lines[i + 1], lines[i + 2], lines[i + 3], lines[i + 4]);
      if (game) {
        games.push(game);
        i += 5;
        continue;
      }
    }
    i += 1;
  }
  return games;
}

function headerIndex(headers: string[]): Map<string, number> {
  const map = new Map<string, number>();
  headers.forEach((header, index) => map.set(header.trim().toLowerCase().replace(/\s+/g, "_"), index));
  return map;
}

function cell(map: Map<string, number>, row: string[], key: string): string {
  const index = map.get(key);
  return index === undefined ? "" : (row[index] ?? "").trim();
}

function parseCsvSlip(text: string): ParsedGame[] {
  const table = parseTable(text);
  if (table.length < 2) return [];
  const map = headerIndex(table[0]);
  const hasHeader = map.has("home") && map.has("away") && map.has("odds_1");
  if (!hasHeader) {
    const games: ParsedGame[] = [];
    for (const row of table) {
      if (row.length < 5) continue;
      const odds = row.slice(-3);
      const names = row.slice(0, row.length - 3);
      if (names.length < 2) continue;
      const game = rowFromTeams(names[0], names[1], odds[0], odds[1], odds[2]);
      if (game) games.push(game);
    }
    return games;
  }
  const games: ParsedGame[] = [];
  for (const row of table.slice(1)) {
    const home = cell(map, row, "home");
    const away = cell(map, row, "away");
    const game = rowFromTeams(home, away, cell(map, row, "odds_1"), cell(map, row, "odds_x"), cell(map, row, "odds_2"));
    if (!game) continue;
    const id = Number(cell(map, row, "game_id"));
    if (Number.isInteger(id) && id > 0) game.game_id = id;
    game.country = cell(map, row, "country");
    game.league = cell(map, row, "league");
    game.date = cell(map, row, "date");
    game.time = cell(map, row, "time");
    game.status = cell(map, row, "status") || "Upcoming";
    for (const key of STAT_KEYS) game[key] = cell(map, row, key);
    games.push(game);
  }
  return games;
}

export function parseSlip(text: string, n?: number): ParsedGame[] {
  const attempts = [parseCsvSlip(text), parseLines(text), parseBlocks(text)].filter((games) => games.length);
  if (!attempts.length) return [];
  if (n) {
    const exact = attempts.find((games) => games.length === n);
    if (exact) return exact;
  }
  return attempts.sort((a, b) => b.length - a.length)[0];
}

export function parseExperts(text: string, n: number): { rows: Expert[]; skipped: number } {
  const table = parseTable(text);
  if (!table.length) return { rows: [], skipped: 0 };
  const map = headerIndex(table[0]);
  const hasHeader = map.has("game_id") && map.has("pick");
  const body = hasHeader ? table.slice(1) : table;
  const rows: Expert[] = [];
  let skipped = 0;
  for (const row of body) {
    let gameId: number;
    let source: string;
    let pick: string;
    if (hasHeader) {
      gameId = Number(cell(map, row, "game_id"));
      source = cell(map, row, "source") || "Voice";
      pick = cell(map, row, "pick").toUpperCase();
    } else if (row.length >= 3) {
      gameId = Number(row[0]);
      source = row[1] || "Voice";
      pick = row[2].toUpperCase();
    } else {
      skipped += 1;
      continue;
    }
    if (!Number.isInteger(gameId) || gameId < 1 || gameId > n || (pick !== "1" && pick !== "X" && pick !== "2")) {
      skipped += 1;
      continue;
    }
    rows.push({ game_id: gameId, source: source.slice(0, 40), pick: pick as Outcome });
  }
  return { rows, skipped };
}
