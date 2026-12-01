import type { Book, Expert, GameDraft, JackpotId, Mark, MarkCode, Outcome, Snap, SnapRow } from "./types";
import { JACKPOTS } from "./types";

export type Triple = [number, number, number];

export type TrailPoint = {
  label: string;
  odds: Triple;
};

export type ModelRow = {
  game_id: number;
  ok: boolean;
  odds: Triple | null;
  open: Triple | null;
  pMkt: Triple | null;
  p: Triple | null;
  steam: Triple | null;
  pick: Outcome | null;
  double: string | null;
  gain: number | null;
  margin: number | null;
  trail: TrailPoint[];
};

export type Mover = {
  game_id: number;
  name: string;
  delta: number;
};

export type Cover = {
  game_id: number;
  match: string;
  double: string;
  gain: number;
};

export type EngineView = {
  rows: ModelRow[];
  ready: boolean;
  reason: string | null;
  sms: string | null;
  counts: Record<Outcome, number>;
  priced: number;
  dirty: boolean;
  movers: Mover[];
  covers: Cover[];
  dayLabels: { index: number; date: string }[];
  openDate: string | null;
};

const OUTCOMES: Outcome[] = ["1", "X", "2"];

export function validOdd(x: unknown): x is number {
  const n = typeof x === "number" ? x : Number(x);
  return Number.isFinite(n) && n >= 1.01 && n <= 100;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

export function parseOdd(raw: string): number | null {
  const s = raw.trim().replace(",", ".");
  if (!s) return null;
  const n = Number(s);
  if (!validOdd(n)) return null;
  return round2(n);
}

export function norm(s: string): string {
  const base = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const stripped = base.replace(/\b(fc|afc|cf|sc|ac|fk|sk|club|the)\b/g, " ");
  return stripped.replace(/[^a-z0-9]+/g, "");
}

export function signature(games: { home: string; away: string }[]): string[] {
  return games.map((g) => `${norm(g.home)}|${norm(g.away)}`);
}

export function stillSample(games: { home: string; away: string }[], sig: string[]): boolean {
  if (!sig.length || sig.length !== games.length) return false;
  let same = 0;
  sig.forEach((key, i) => {
    const g = games[i];
    if (g && `${norm(g.home)}|${norm(g.away)}` === key) same += 1;
  });
  return same >= sig.length / 2;
}

export function nairobiStamp(d = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(d);
  const g = (t: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === t)?.value ?? "00";
  let hour = g("hour");
  if (hour === "24") hour = "00";
  return `${g("year")}-${g("month")}-${g("day")}T${hour}:${g("minute")}+03:00`;
}

export function isStamp(ts: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}\+03:00$/.test(ts);
}

export function formatStamp(ts: string): string {
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
}

export function formatClock(d = new Date()): { day: string; time: string } {
  const day = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(d);
  const time = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
  return { day, time: time.replace("24:", "00:") };
}

export function formatDay(isoDate: string): string {
  const d = new Date(`${isoDate}T12:00:00+03:00`);
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Nairobi",
    day: "numeric",
    month: "short",
  }).format(d);
}

export function fromNairobiLocal(value: string): string | null {
  const m = value.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})/);
  if (!m) return null;
  const ts = `${m[1]}T${m[2]}:${m[3]}+03:00`;
  return isStamp(ts) ? ts : null;
}

export function demargin(o1: number, ox: number, o2: number): Triple {
  const inv: Triple = [1 / o1, 1 / ox, 1 / o2];
  const s = inv[0] + inv[1] + inv[2];
  return [inv[0] / s, inv[1] / s, inv[2] / s];
}

function expertShare(experts: Expert[], gameId: number): Triple | null {
  const rows = experts.filter((e) => e.game_id === gameId);
  if (!rows.length) return null;
  return OUTCOMES.map((k) => rows.filter((e) => e.pick === k).length / rows.length) as Triple;
}

export function hybridProbs(
  odds: Triple,
  open: Triple,
  steamW: number,
  expertW: number,
  share: Triple | null,
): { pMkt: Triple; p: Triple; steam: Triple; pick: Outcome; double: string; gain: number } {
  const pMkt = demargin(odds[0], odds[1], odds[2]);
  const pOpen = demargin(open[0], open[1], open[2]);
  let adj = pMkt.map((n, i) => Math.max(1e-6, n * Math.exp(steamW * Math.log(n / pOpen[i]))));
  if (share) {
    adj = adj.map((a, i) => a * Math.max(1e-6, 1 + expertW * (share[i] - 1 / 3) * 3));
  }
  const s = adj[0] + adj[1] + adj[2];
  const p = adj.map((a) => a / s) as Triple;
  const order = [0, 1, 2].sort((a, b) => p[b] - p[a] || a - b);
  const pick = OUTCOMES[order[0]];
  const second = OUTCOMES[order[1]];
  const double = [pick, second].sort((a, b) => "1X2".indexOf(a) - "1X2".indexOf(b)).join("");
  const steam = pMkt.map((n, i) => n - pOpen[i]) as Triple;
  return { pMkt, p, steam, pick, double, gain: p[order[1]] };
}

function readTriple(game: GameDraft): Triple | null {
  const a = parseOdd(game.odds_1);
  const b = parseOdd(game.odds_x);
  const c = parseOdd(game.odds_2);
  if (a === null || b === null || c === null) return null;
  return [a, b, c];
}

function sortedSnaps(snaps: Snap[]): Snap[] {
  return [...snaps].filter((s) => isStamp(s.ts)).sort((a, b) => a.ts.localeCompare(b.ts));
}

export function openingMap(snaps: Snap[]): Map<number, Triple> | null {
  const sorted = sortedSnaps(snaps);
  if (!sorted.length) return null;
  const map = new Map<number, Triple>();
  for (const row of sorted[0].rows) map.set(row.game_id, [row.odds_1, row.odds_x, row.odds_2]);
  return map;
}

export function dayColumns(snaps: Snap[]): { index: number; date: string; odds: Map<number, Triple> }[] {
  const sorted = sortedSnaps(snaps);
  const last = new Map<string, Snap>();
  const dates: string[] = [];
  for (const snap of sorted) {
    const date = snap.ts.slice(0, 10);
    if (!last.has(date)) dates.push(date);
    last.set(date, snap);
  }
  return dates.map((date, i) => {
    const odds = new Map<number, Triple>();
    for (const row of last.get(date)!.rows) odds.set(row.game_id, [row.odds_1, row.odds_x, row.odds_2]);
    return { index: i + 1, date, odds };
  });
}

function trailFor(gameId: number, odds: Triple | null, days: { date: string; odds: Map<number, Triple> }[]): TrailPoint[] {
  const trail: TrailPoint[] = [];
  for (const day of days) {
    const prices = day.odds.get(gameId);
    if (prices) trail.push({ label: formatDay(day.date), odds: prices });
  }
  if (odds && trail.length) {
    const last = trail[trail.length - 1].odds;
    if (last[0] !== odds[0] || last[1] !== odds[1] || last[2] !== odds[2]) trail.push({ label: "Now", odds });
  }
  return trail.length > 1 ? trail : [];
}

function namesMatch(game: GameDraft, row: SnapRow | undefined): boolean {
  if (!row) return false;
  return norm(game.home) === norm(row.home) && norm(game.away) === norm(row.away);
}

export function capWarning(jp: JackpotId, marks: Mark[]): string | null {
  const doubles = marks.filter((mark) => mark.code.length === 2).length;
  const triples = marks.filter((mark) => mark.code === "1X2").length;
  if (jp === "midweek") {
    if (triples) return "Midweek texts don't take a triple. Doubles only, and at most 7.";
    if (doubles > 7) return "Midweek allows 7 doubles in one text.";
    return null;
  }
  if (triples > 5) return "Mega allows 5 triples in one text.";
  if (doubles + triples > 10) return "Mega allows 10 doubles and triples combined.";
  return null;
}

export function markCode(row: ModelRow, marks: Mark[]): MarkCode | null {
  if (!row.pick) return null;
  return marks.find((mark) => mark.game_id === row.game_id)?.code ?? row.pick;
}

export type SlipPlay = {
  sms: string;
  played: number;
  doubles: number;
  triples: number;
  skips: number;
  lines: number;
  shillings: number;
};

export function playSlip(jp: JackpotId, rows: ModelRow[], marks: Mark[]): SlipPlay | null {
  if (rows.some((row) => !row.ok || !row.pick)) return null;
  const tokens = rows.map((row) => markCode(row, marks)!);
  const doubles = tokens.filter((token) => token.length === 2).length;
  const triples = tokens.filter((token) => token === "1X2").length;
  const skips = tokens.filter((token) => token === "0").length;
  const joined = jp === "midweek" && tokens.every((token) => token.length === 1) ? tokens.join("") : tokens.join("#");
  const lines = 2 ** doubles * 3 ** triples;
  return {
    sms: JACKPOTS[jp].sms + joined,
    played: tokens.length - skips,
    doubles,
    triples,
    skips,
    lines,
    shillings: lines * 99,
  };
}

export function boardDirty(book: Book): boolean {
  const sorted = sortedSnaps(book.snaps);
  if (!sorted.length) return true;
  const last = sorted[sorted.length - 1];
  return book.games.some((game) => {
    const row = last.rows.find((r) => r.game_id === game.game_id);
    const odds = readTriple(game);
    if (!row || !odds) return true;
    if (!namesMatch(game, row)) return true;
    return odds[0] !== row.odds_1 || odds[1] !== row.odds_x || odds[2] !== row.odds_2;
  });
}

export function validateDraft(book: Book, n: number): { ok: true; rows: SnapRow[] } | { ok: false; message: string } {
  if (book.games.length !== n) {
    return { ok: false, message: `This coupon has ${book.games.length} games. It needs ${n}. Nothing was stamped.` };
  }
  const ids = book.games.map((g) => g.game_id).sort((a, b) => a - b);
  const expected = Array.from({ length: n }, (_, i) => i + 1);
  if (ids.some((id, i) => id !== expected[i])) {
    return { ok: false, message: `Game numbers must run from 1 to ${n} with no gaps.` };
  }
  const badOdds: number[] = [];
  const badNames: number[] = [];
  const rows: SnapRow[] = [];
  for (const game of [...book.games].sort((a, b) => a.game_id - b.game_id)) {
    const odds = readTriple(game);
    if (!odds) badOdds.push(game.game_id);
    if (game.home.trim().length < 2 || game.away.trim().length < 2) badNames.push(game.game_id);
    if (odds && game.home.trim().length >= 2 && game.away.trim().length >= 2) {
      rows.push({
        game_id: game.game_id,
        home: game.home.trim(),
        away: game.away.trim(),
        odds_1: odds[0],
        odds_x: odds[1],
        odds_2: odds[2],
      });
    }
  }
  if (badNames.length) {
    return { ok: false, message: `Team names are missing on games ${badNames.join(", ")}.` };
  }
  if (badOdds.length) {
    return { ok: false, message: `Prices on games ${badOdds.join(", ")} must sit between 1.01 and 100.` };
  }
  return { ok: true, rows };
}

export function buildView(jp: JackpotId, book: Book, steamW: number, expertW: number): EngineView {
  const meta = JACKPOTS[jp];
  const open = openingMap(book.snaps);
  const days = dayColumns(book.snaps);
  const openDate = sortedSnaps(book.snaps)[0]?.ts.slice(0, 10) ?? null;
  const check = validateDraft(book, meta.games);
  const rows: ModelRow[] = [...book.games]
    .sort((a, b) => a.game_id - b.game_id)
    .map((game) => {
      const odds = readTriple(game);
      if (!odds || game.home.trim().length < 2 || game.away.trim().length < 2) {
        return {
          game_id: game.game_id,
          ok: false,
          odds,
          open: open?.get(game.game_id) ?? null,
          pMkt: null,
          p: null,
          steam: null,
          pick: null,
          double: null,
          gain: null,
          margin: null,
          trail: [],
        };
      }
      const openOdds = open?.get(game.game_id) ?? odds;
      const share = expertShare(book.experts, game.game_id);
      const model = hybridProbs(odds, openOdds, steamW, expertW, share);
      const margin = 1 / odds[0] + 1 / odds[1] + 1 / odds[2] - 1;
      return {
        game_id: game.game_id,
        ok: true,
        odds,
        open: open ? openOdds : null,
        pMkt: model.pMkt,
        p: model.p,
        steam: open ? model.steam : [0, 0, 0],
        pick: model.pick,
        double: model.double,
        gain: model.gain,
        margin,
        trail: trailFor(game.game_id, odds, days),
      };
    });

  const counts: Record<Outcome, number> = { "1": 0, X: 0, "2": 0 };
  for (const row of rows) {
    if (row.pick) counts[row.pick] += 1;
  }
  const priced = rows.filter((r) => r.ok).length;
  const ready = check.ok;
  const sms = ready ? meta.sms + rows.map((r) => r.pick).join(",") : null;

  const movers: Mover[] = rows
    .filter((r) => r.ok && r.steam && open)
    .map((r) => {
      const game = book.games.find((g) => g.game_id === r.game_id)!;
      const steam = r.steam!;
      const side = Math.abs(steam[0]) >= Math.abs(steam[2]) ? 0 : 2;
      return {
        game_id: r.game_id,
        name: side === 0 ? game.home.trim() : game.away.trim(),
        delta: steam[side],
      };
    })
    .filter((m) => Math.abs(m.delta) >= 0.005)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 3);

  const covers: Cover[] = rows
    .filter((r) => r.ok && r.double && r.gain !== null)
    .map((r) => {
      const game = book.games.find((g) => g.game_id === r.game_id)!;
      return {
        game_id: r.game_id,
        match: `${game.home.trim()} – ${game.away.trim()}`,
        double: r.double!,
        gain: r.gain!,
      };
    })
    .sort((a, b) => b.gain - a.gain)
    .slice(0, 4);

  return {
    rows,
    ready,
    reason: ready ? null : check.ok ? null : check.message,
    sms,
    counts,
    priced,
    dirty: boardDirty(book),
    movers,
    covers: ready ? covers : [],
    dayLabels: days.map((d) => ({ index: d.index, date: d.date })),
    openDate,
  };
}

function numOrBlank(raw: string): number | "" {
  const n = Number(raw.trim().replace(",", "."));
  return raw.trim() && Number.isFinite(n) ? n : "";
}

export function engineRecords(
  jp: JackpotId,
  book: Book,
  steamW: number,
  expertW: number,
  snapshotTs: string,
): { columns: string[]; records: Record<string, string | number>[]; json: string } | null {
  const view = buildView(jp, book, steamW, expertW);
  if (!view.ready || !view.sms) return null;
  const meta = JACKPOTS[jp];
  const days = dayColumns(book.snaps);
  const open = openingMap(book.snaps);
  const sorted = sortedSnaps(book.snaps);
  const ts = !view.dirty && sorted.length ? sorted[sorted.length - 1].ts : snapshotTs;

  const dayKeys = days.flatMap((d) => [`odds_1_day${d.index}`, `odds_x_day${d.index}`, `odds_2_day${d.index}`]);
  const columns = [
    "jackpot",
    "snapshot_ts",
    "game_id",
    "date",
    "time",
    "home",
    "away",
    "country",
    "league",
    "odds_1",
    "odds_x",
    "odds_2",
    "h2h_home_wins",
    "h2h_draws",
    "h2h_away_wins",
    "home_form_last5",
    "away_form_last5",
    "avg_goals_home",
    "avg_goals_away",
    "Status",
    ...dayKeys,
    "open_1",
    "open_x",
    "open_2",
    "p_mkt_1",
    "p_mkt_x",
    "p_mkt_2",
    "p_1",
    "p_x",
    "p_2",
    "steam_1",
    "steam_2",
    "pick",
    "double",
    "gain_if_doubled",
  ];

  const records = view.rows.map((row) => {
    const game = book.games.find((g) => g.game_id === row.game_id)!;
    const odds = row.odds!;
    const openOdds = open?.get(game.game_id) ?? odds;
    const rec: Record<string, string | number> = {
      jackpot: jp,
      snapshot_ts: ts,
      game_id: game.game_id,
      date: game.date.trim(),
      time: game.time.trim(),
      home: game.home.trim(),
      away: game.away.trim(),
      country: game.country.trim(),
      league: game.league.trim(),
      odds_1: odds[0],
      odds_x: odds[1],
      odds_2: odds[2],
      h2h_home_wins: numOrBlank(game.h2h_home_wins),
      h2h_draws: numOrBlank(game.h2h_draws),
      h2h_away_wins: numOrBlank(game.h2h_away_wins),
      home_form_last5: game.home_form_last5.trim(),
      away_form_last5: game.away_form_last5.trim(),
      avg_goals_home: numOrBlank(game.avg_goals_home),
      avg_goals_away: numOrBlank(game.avg_goals_away),
      Status: game.status.trim() || "Upcoming",
      open_1: openOdds[0],
      open_x: openOdds[1],
      open_2: openOdds[2],
      p_mkt_1: round4(row.pMkt![0]),
      p_mkt_x: round4(row.pMkt![1]),
      p_mkt_2: round4(row.pMkt![2]),
      p_1: round4(row.p![0]),
      p_x: round4(row.p![1]),
      p_2: round4(row.p![2]),
      steam_1: round4(row.steam![0]),
      steam_2: round4(row.steam![2]),
      pick: row.pick!,
      double: row.double!,
      gain_if_doubled: round4(row.gain!),
    };
    for (const day of days) {
      const o = day.odds.get(game.game_id);
      rec[`odds_1_day${day.index}`] = o ? o[0] : "";
      rec[`odds_x_day${day.index}`] = o ? o[1] : "";
      rec[`odds_2_day${day.index}`] = o ? o[2] : "";
    }
    const ordered: Record<string, string | number> = {};
    for (const column of columns) ordered[column] = rec[column] ?? "";
    return ordered;
  });

  const dayMeta: Record<string, string> = {};
  for (const day of days) dayMeta[`day${day.index}`] = day.date;

  const json = JSON.stringify(
    {
      jackpot: jp,
      url: meta.url,
      games: meta.games,
      snapshot_ts: ts,
      board_matches_last_stamp: !view.dirty,
      steam_weight: steamW,
      expert_weight: expertW,
      days: dayMeta,
      single_line: view.sms,
      sms: playSlip(jp, view.rows, book.marks)?.sms ?? view.sms,
      rows: records,
    },
    null,
    2,
  );

  return { columns, records, json };
}

export function toCsv(columns: string[], records: Record<string, string | number>[]): string {
  const esc = (v: string | number | undefined) => {
    if (v === undefined || v === null) return "";
    const s = String(v);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [columns.join(",")];
  for (const rec of records) lines.push(columns.map((c) => esc(rec[c])).join(","));
  return lines.join("\n") + "\n";
}

export function pct(n: number, digits = 0): string {
  return `${(n * 100).toFixed(digits)}%`;
}

export function signedPp(n: number): string {
  const v = n * 100;
  const sign = v > 0 ? "+" : "";
  return `${sign}${v.toFixed(1)} pp`;
}

const COUNT_WORDS = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
];

export function countPhrase(counts: Record<Outcome, number>): string {
  const parts: string[] = [];
  const bits: [number, string, string][] = [
    [counts["1"], "home", "homes"],
    [counts.X, "draw", "draws"],
    [counts["2"], "away", "aways"],
  ];
  for (const [n, one, many] of bits) {
    if (!n) continue;
    const word = COUNT_WORDS[n] ?? String(n);
    parts.push(`${word} ${n === 1 ? one : many}`);
  }
  if (!parts.length) return "No picks yet";
  const phrase = parts.join(", ");
  return phrase.charAt(0).toUpperCase() + phrase.slice(1);
}
