import { useEffect } from "react";
import { create } from "zustand";
import { capWarning, isStamp, nairobiStamp, norm, parseOdd, validateDraft } from "./model";
import { parseExperts, parseSlip } from "./parse";
import { makeSampleBook } from "./sample";
import type { Book, Expert, GameDraft, JackpotId, Mark, MarkCode, Outcome, Snap } from "./types";
import { JACKPOTS, MARK_CODES, emptyGame } from "./types";

const STORAGE_KEY = "jackpot-desk-v1";

export type Notice = { tone: "ok" | "bad"; text: string };

type DeskState = {
  hydrated: boolean;
  active: JackpotId;
  steam: number;
  expert: number;
  books: Record<JackpotId, Book>;
  notice: Notice | null;
  setActive: (id: JackpotId) => void;
  setSteam: (n: number) => void;
  setExpertWeight: (n: number) => void;
  updateGame: (id: JackpotId, gameId: number, patch: Partial<Omit<GameDraft, "game_id">>) => void;
  stamp: (id: JackpotId, ts?: string) => boolean;
  removeSnap: (id: JackpotId, ts: string) => void;
  pasteSlip: (id: JackpotId, text: string) => { ok: boolean; message: string; found: number };
  pasteVoices: (id: JackpotId, text: string) => void;
  addVoice: (id: JackpotId, gameId: number, source: string, pick: Outcome) => void;
  removeVoice: (id: JackpotId, index: number) => void;
  setMark: (id: JackpotId, gameId: number, code: MarkCode | null) => void;
  blank: (id: JackpotId) => void;
  restoreSample: (id: JackpotId) => void;
  dismissNotice: () => void;
};

function clampWeight(n: unknown, fallback: number): number {
  const value = typeof n === "number" ? n : Number(n);
  if (!Number.isFinite(value)) return fallback;
  return Math.min(1, Math.max(0, Math.round(value * 100) / 100));
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : value == null ? "" : String(value);
}

function sanitizeGame(value: unknown, id: number): GameDraft | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Partial<GameDraft>;
  const game = emptyGame(id);
  (Object.keys(game) as (keyof GameDraft)[]).forEach((key) => {
    if (key === "game_id") return;
    game[key] = asString(row[key]);
  });
  game.game_id = id;
  return game;
}

function sanitizeSnap(value: unknown, n: number): Snap | null {
  if (!value || typeof value !== "object") return null;
  const snap = value as Partial<Snap>;
  if (typeof snap.ts !== "string" || !isStamp(snap.ts) || !Array.isArray(snap.rows) || snap.rows.length !== n) {
    return null;
  }
  const rows = [];
  for (let i = 0; i < n; i++) {
    const row = snap.rows[i] as Partial<Snap["rows"][number]> | undefined;
    if (!row || row.game_id !== i + 1) return null;
    if (!parseOdd(String(row.odds_1)) || !parseOdd(String(row.odds_x)) || !parseOdd(String(row.odds_2))) return null;
    if (asString(row.home).trim().length < 2 || asString(row.away).trim().length < 2) return null;
    rows.push({
      game_id: i + 1,
      home: asString(row.home).trim(),
      away: asString(row.away).trim(),
      odds_1: parseOdd(String(row.odds_1))!,
      odds_x: parseOdd(String(row.odds_x))!,
      odds_2: parseOdd(String(row.odds_2))!,
    });
  }
  return { ts: snap.ts, rows };
}

function sanitizeExperts(value: unknown, n: number): Expert[] {
  if (!Array.isArray(value)) return [];
  const experts: Expert[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<Expert>;
    const gameId = Number(row.game_id);
    const pick = asString(row.pick).toUpperCase();
    const source = asString(row.source).trim().slice(0, 40);
    if (!Number.isInteger(gameId) || gameId < 1 || gameId > n) continue;
    if (pick !== "1" && pick !== "X" && pick !== "2") continue;
    if (!source) continue;
    experts.push({ game_id: gameId, source, pick });
  }
  return experts;
}

function sanitizeMarks(value: unknown, n: number): Mark[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<number>();
  const marks: Mark[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<Mark>;
    const gameId = Number(row.game_id);
    const code = asString(row.code);
    if (!Number.isInteger(gameId) || gameId < 1 || gameId > n || seen.has(gameId)) continue;
    if (!(MARK_CODES as readonly string[]).includes(code)) continue;
    seen.add(gameId);
    marks.push({ game_id: gameId, code: code as MarkCode });
  }
  return marks;
}

function sanitizeBook(value: unknown, id: JackpotId): Book | null {
  if (!value || typeof value !== "object") return null;
  const book = value as Partial<Book>;
  const n = JACKPOTS[id].games;
  if (!Array.isArray(book.games) || book.games.length !== n) return null;
  const games: GameDraft[] = [];
  for (let i = 0; i < n; i++) {
    const game = sanitizeGame(book.games[i], i + 1);
    if (!game) return null;
    games.push(game);
  }
  const sample = makeSampleBook(id);
  const origin = book.origin === "sample" ? "sample" : "user";
  return {
    games,
    snaps: Array.isArray(book.snaps)
      ? book.snaps.flatMap((snap) => {
          const clean = sanitizeSnap(snap, n);
          return clean ? [clean] : [];
        })
      : [],
    experts: sanitizeExperts(book.experts, n),
    marks: sanitizeMarks(book.marks, n),
    origin,
    sampleSig: origin === "sample" ? sample.sampleSig : [],
  };
}

export function readPersisted(raw: string): Pick<DeskState, "active" | "steam" | "expert" | "books"> | null {
  try {
    const data = JSON.parse(raw) as Partial<{
      v: number;
      active: JackpotId;
      steam: number;
      expert: number;
      books: Record<JackpotId, Book>;
    }>;
    if (data.v !== 1 || (data.active !== "mega" && data.active !== "midweek") || !data.books) return null;
    const mega = sanitizeBook(data.books.mega, "mega");
    const midweek = sanitizeBook(data.books.midweek, "midweek");
    if (!mega || !midweek) return null;
    return {
      active: data.active,
      steam: clampWeight(data.steam, 0.5),
      expert: clampWeight(data.expert, 0.1),
      books: { mega, midweek },
    };
  } catch {
    return null;
  }
}

function persistSlice(state: DeskState) {
  return {
    v: 1,
    active: state.active,
    steam: state.steam,
    expert: state.expert,
    books: state.books,
  };
}

export const useDesk = create<DeskState>((set, get) => ({
  hydrated: false,
  active: "mega",
  steam: 0.5,
  expert: 0.1,
  books: { mega: makeSampleBook("mega"), midweek: makeSampleBook("midweek") },
  notice: null,
  setActive: (id) => set({ active: id, notice: null }),
  setSteam: (n) => set({ steam: clampWeight(n, 0.5) }),
  setExpertWeight: (n) => set({ expert: clampWeight(n, 0.1) }),
  dismissNotice: () => set({ notice: null }),
  updateGame: (id, gameId, patch) =>
    set((state) => ({
      books: {
        ...state.books,
        [id]: {
          ...state.books[id],
          games: state.books[id].games.map((game) => (game.game_id === gameId ? { ...game, ...patch } : game)),
        },
      },
    })),
  stamp: (id, ts) => {
    const book = get().books[id];
    const check = validateDraft(book, JACKPOTS[id].games);
    if (!check.ok) {
      set({ notice: { tone: "bad", text: check.message } });
      return false;
    }
    const stampTs = ts ?? nairobiStamp();
    if (!isStamp(stampTs)) {
      set({ notice: { tone: "bad", text: "Use Nairobi time, for example 2026-11-28T08:40." } });
      return false;
    }
    const games = book.games.map((game) => {
      const row = check.rows.find((item) => item.game_id === game.game_id)!;
      return {
        ...game,
        home: row.home,
        away: row.away,
        odds_1: row.odds_1.toFixed(2),
        odds_x: row.odds_x.toFixed(2),
        odds_2: row.odds_2.toFixed(2),
      };
    });
    const snaps = [...book.snaps.filter((snap) => snap.ts !== stampTs), { ts: stampTs, rows: check.rows }].sort((a, b) =>
      a.ts.localeCompare(b.ts),
    );
    set((state) => ({
      notice: { tone: "ok", text: "Prices stamped. Today's column keeps the latest mark." },
      books: { ...state.books, [id]: { ...state.books[id], games, snaps } },
    }));
    return true;
  },
  removeSnap: (id, ts) =>
    set((state) => ({
      notice: { tone: "ok", text: "Stamp removed." },
      books: {
        ...state.books,
        [id]: { ...state.books[id], snaps: state.books[id].snaps.filter((snap) => snap.ts !== ts) },
      },
    })),
  pasteSlip: (id, text) => {
    const n = JACKPOTS[id].games;
    const parsed = parseSlip(text, n);
    if (parsed.length !== n) {
      const message =
        parsed.length === 0
          ? `No games found. Use one line each: Home vs Away 1.85 3.40 4.20, or a CSV with home, away, odds_1, odds_x, odds_2.`
          : `Read ${parsed.length} games. This coupon needs ${n}, so nothing was changed.`;
      set({ notice: { tone: "bad", text: message } });
      return { ok: false, message, found: parsed.length };
    }
    const ordered = parsed.every((game) => game.game_id)
      ? [...parsed].sort((a, b) => (a.game_id ?? 0) - (b.game_id ?? 0))
      : parsed;
    if (ordered.some((game, index) => game.game_id && game.game_id !== index + 1)) {
      const message = `game_id must be 1 to ${n} with no gaps. Nothing was changed.`;
      set({ notice: { tone: "bad", text: message } });
      return { ok: false, message, found: parsed.length };
    }
    const games = ordered.map((game, index) => ({
      ...emptyGame(index + 1),
      home: game.home,
      away: game.away,
      odds_1: game.odds_1,
      odds_x: game.odds_x,
      odds_2: game.odds_2,
      country: game.country,
      league: game.league,
      date: game.date,
      time: game.time,
      status: game.status || "Upcoming",
      h2h_home_wins: game.h2h_home_wins,
      h2h_draws: game.h2h_draws,
      h2h_away_wins: game.h2h_away_wins,
      home_form_last5: game.home_form_last5,
      away_form_last5: game.away_form_last5,
      avg_goals_home: game.avg_goals_home,
      avg_goals_away: game.avg_goals_away,
    }));
    const previous = get().books[id];
    const same = previous.games.every(
      (game, index) => norm(game.home) === norm(games[index].home) && norm(game.away) === norm(games[index].away),
    );
    const message = same
      ? "Odds replaced on the same card. Earlier stamps were kept."
      : "New coupon loaded. Stamps, voices and covers for this jackpot were cleared.";
    set((state) => ({
      notice: { tone: "ok", text: message },
      books: {
        ...state.books,
        [id]: {
          games,
          snaps: same ? previous.snaps : [],
          experts: same ? previous.experts : [],
          marks: same ? previous.marks : [],
          origin: "user",
          sampleSig: [],
        },
      },
    }));
    return { ok: true, message, found: n };
  },
  pasteVoices: (id, text) => {
    const { rows, skipped } = parseExperts(text, JACKPOTS[id].games);
    if (!rows.length) {
      set({
        notice: {
          tone: "bad",
          text: "No voices found. Use game number, source, pick — for example 10, Desk, 2.",
        },
      });
      return;
    }
    set((state) => {
      const book = state.books[id];
      let experts = [...book.experts];
      for (const row of rows) {
        experts = experts.filter(
          (expert) => !(expert.game_id === row.game_id && expert.source.toLowerCase() === row.source.toLowerCase()),
        );
        experts.push(row);
      }
      return {
        notice: {
          tone: "ok",
          text: skipped ? `Added ${rows.length} voices. Skipped ${skipped} rows.` : `Added ${rows.length} voices.`,
        },
        books: { ...state.books, [id]: { ...book, experts } },
      };
    });
  },
  addVoice: (id, gameId, source, pick) => {
    const name = source.trim().slice(0, 40);
    if (!name) {
      set({ notice: { tone: "bad", text: "Give the voice a name." } });
      return;
    }
    set((state) => {
      const book = state.books[id];
      const experts = book.experts.filter(
        (expert) => !(expert.game_id === gameId && expert.source.toLowerCase() === name.toLowerCase()),
      );
      experts.push({ game_id: gameId, source: name, pick });
      return {
        notice: { tone: "ok", text: `${name} added on game ${gameId}.` },
        books: { ...state.books, [id]: { ...book, experts } },
      };
    });
  },
  removeVoice: (id, index) =>
    set((state) => ({
      books: {
        ...state.books,
        [id]: { ...state.books[id], experts: state.books[id].experts.filter((_, i) => i !== index) },
      },
    })),
  setMark: (id, gameId, code) => {
    const book = get().books[id];
    const marks = book.marks.filter((mark) => mark.game_id !== gameId);
    if (code) marks.push({ game_id: gameId, code });
    const warning = capWarning(id, marks);
    if (warning) {
      set({ notice: { tone: "bad", text: warning } });
      return;
    }
    set((state) => ({
      notice: null,
      books: {
        ...state.books,
        [id]: { ...state.books[id], marks: marks.sort((a, b) => a.game_id - b.game_id) },
      },
    }));
  },
  blank: (id) =>
    set((state) => ({
      notice: { tone: "ok", text: `Empty ${JACKPOTS[id].games}-line slip.` },
      books: {
        ...state.books,
        [id]: {
          games: Array.from({ length: JACKPOTS[id].games }, (_, index) => emptyGame(index + 1)),
          snaps: [],
          experts: [],
          marks: [],
          origin: "user",
          sampleSig: [],
        },
      },
    })),
  restoreSample: (id) =>
    set((state) => ({
      notice: { tone: "ok", text: "Sample coupon restored. It is not a live card." },
      books: { ...state.books, [id]: makeSampleBook(id) },
    })),
}));

export function useHydrateDesk() {
  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = readPersisted(raw);
      if (saved) useDesk.setState({ ...saved, hydrated: true });
    }
    useDesk.setState({ hydrated: true });
    return useDesk.subscribe((state) => {
      if (!useDesk.getState().hydrated) return;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(persistSlice(state)));
    });
  }, []);
}
