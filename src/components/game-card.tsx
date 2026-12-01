import { ChevronDown } from "lucide-react";
import type { Expert, GameDraft, JackpotId, MarkCode } from "@/lib/jackpot/types";
import type { ModelRow } from "@/lib/jackpot/model";
import { markCode, parseOdd, pct, round2, signedPp } from "@/lib/jackpot/model";
import { useDesk } from "@/lib/jackpot/store";

const ODDS: { key: "odds_1" | "odds_x" | "odds_2"; label: string; index: 0 | 1 | 2 }[] = [
  { key: "odds_1", label: "1", index: 0 },
  { key: "odds_x", label: "X", index: 1 },
  { key: "odds_2", label: "2", index: 2 },
];

function priceDelta(now: number | undefined, open: number | undefined): number | null {
  if (now === undefined || open === undefined) return null;
  const delta = round2(now - open);
  return delta === 0 ? null : delta;
}

function FormMarks({ value }: { value: string }) {
  const letters = value.toUpperCase().replace(/[^WDL]/g, "").slice(0, 5);
  if (!letters) return <span className="text-mute">—</span>;
  return (
    <span className="inline-flex gap-1 font-medium">
      {letters.split("").map((letter, index) => (
        <span key={index} className={letter === "W" ? "text-felt" : letter === "L" ? "text-rust" : "text-ink"}>
          {letter}
        </span>
      ))}
    </span>
  );
}

export function GameCard({
  jackpot,
  game,
  model,
  voices,
}: {
  jackpot: JackpotId;
  game: GameDraft;
  model: ModelRow;
  voices: { expert: Expert; index: number }[];
}) {
  const updateGame = useDesk((state) => state.updateGame);
  const removeVoice = useDesk((state) => state.removeVoice);
  const setMark = useDesk((state) => state.setMark);
  const marks = useDesk((state) => state.books[jackpot].marks);
  const patch = (next: Partial<Omit<GameDraft, "game_id">>) => updateGame(jackpot, game.game_id, next);
  const code = markCode(model, marks);

  const pickIndex = model.pick === "1" ? 0 : model.pick === "X" ? 1 : model.pick === "2" ? 2 : null;
  const shifted =
    pickIndex !== null &&
    model.p !== null &&
    model.pMkt !== null &&
    Math.abs(model.p[pickIndex] - model.pMkt[pickIndex]) >= 0.005;
  const steamIndex =
    model.steam && Math.abs(model.steam[0]) >= Math.abs(model.steam[2]) ? 0 : 2;
  const steamDelta = model.steam ? model.steam[steamIndex] : 0;
  const steamName = steamIndex === 0 ? game.home.trim() || "Home" : game.away.trim() || "Away";

  function toggleOutcome(outcome: "1" | "X" | "2") {
    if (!code || !model.pick) return;
    if (code === "0") {
      setMark(jackpot, game.game_id, outcome === model.pick ? null : outcome);
      return;
    }
    const next = code.includes(outcome) ? code.replace(outcome, "") : code + outcome;
    if (!next) return;
    const sorted = [...new Set(next)].sort((a, b) => "1X2".indexOf(a) - "1X2".indexOf(b)).join("") as MarkCode;
    setMark(jackpot, game.game_id, sorted === model.pick ? null : sorted);
  }

  return (
    <article id={`g-${jackpot}-${game.game_id}`} className="scroll-mt-6 border-b border-line py-5">
      <div className="flex flex-col gap-4 md:flex-row md:items-start">
        <p className="font-serif text-2xl leading-none text-felt tabular-nums md:w-14 md:pt-1">
          {String(game.game_id).padStart(2, "0")}
        </p>
        <div className="min-w-0 flex-1">
          <label className="block">
            <span className="sr-only">Home team, game {game.game_id}</span>
            <input
              value={game.home}
              placeholder="Home side"
              onChange={(event) => patch({ home: event.target.value })}
              className="w-full bg-transparent text-lg font-medium text-ink outline-none"
            />
          </label>
          <label className="block">
            <span className="sr-only">Away team, game {game.game_id}</span>
            <input
              value={game.away}
              placeholder="Away side"
              onChange={(event) => patch({ away: event.target.value })}
              className="w-full bg-transparent text-base text-ink outline-none"
            />
          </label>
          {game.league ? (
            <p className="mt-1 text-sm text-mute">
              {game.country ? `${game.country} · ` : ""}
              {game.league}
            </p>
          ) : null}
        </div>
        <div className="grid grid-cols-3 gap-2 md:w-72">
          {ODDS.map((slot) => {
            const raw = game[slot.key];
            const invalid = raw.trim() !== "" && parseOdd(raw) === null;
            const delta = priceDelta(model.odds?.[slot.index], model.open?.[slot.index]);
            return (
              <label key={slot.key} className="block">
                <span className="mb-1 block text-center text-xs tracking-widest text-mute">{slot.label}</span>
                <input
                  inputMode="decimal"
                  value={raw}
                  aria-invalid={invalid}
                  aria-label={`${slot.label} price, game ${game.game_id}`}
                  placeholder="0.00"
                  onChange={(event) => patch({ [slot.key]: event.target.value })}
                  onBlur={() => {
                    const next = parseOdd(raw);
                    if (next !== null) patch({ [slot.key]: next.toFixed(2) });
                  }}
                  onWheel={(event) => event.currentTarget.blur()}
                  className={`h-11 w-full rounded-xl border bg-cream text-center font-medium tabular-nums outline-none ${
                    invalid ? "border-rust text-rust" : "border-line text-ink"
                  }`}
                />
                {delta !== null ? (
                  <span
                    className={`mt-1 block text-center text-xs tabular-nums ${delta < 0 ? "text-felt" : "text-rust"}`}
                  >
                    {delta > 0 ? "+" : ""}
                    {delta.toFixed(2)}
                  </span>
                ) : (
                  <span className="mt-1 block h-4" />
                )}
              </label>
            );
          })}
        </div>
        <div className="md:w-36">
          {model.ok && code && model.p && model.double ? (
            <>
              <div className="flex items-center gap-3">
                <span
                  className={`grid min-h-11 min-w-11 place-items-center rounded-full px-2 font-serif text-xl ${
                    code === "0" ? "bg-sheet text-mute" : "bg-felt text-cream"
                  }`}
                >
                  {code}
                </span>
                <div>
                  <p className="text-xs text-mute">
                    {code === "0" ? "Skipped" : code.length === 3 ? "Triple" : code.length === 2 ? "Double" : "Single"}
                  </p>
                  <p className="font-medium">
                    {code === "0" ? "Left out" : code.length === 1 ? `Cover ${model.double}` : code}
                  </p>
                </div>
              </div>
              {code !== "0" ? (
                <p className="mt-2 text-sm tabular-nums">{pct(model.p[pickIndex ?? 0])} model</p>
              ) : null}
              {shifted && model.pMkt && pickIndex !== null ? (
                <p className="text-xs tabular-nums text-mute">{pct(model.pMkt[pickIndex])} market</p>
              ) : null}
            </>
          ) : (
            <p className="text-sm text-mute">Needs three prices and both names.</p>
          )}
        </div>
      </div>
      {model.ok && model.p ? (
        <div className="mt-3">
          <div className="flex h-2 overflow-hidden rounded-full bg-sheet" aria-hidden="true">
            <div className="bg-felt" style={{ width: `${(model.p[0] * 100).toFixed(2)}%` }} />
            <div className="bg-gold" style={{ width: `${(model.p[1] * 100).toFixed(2)}%` }} />
            <div className="bg-ink" style={{ width: `${(model.p[2] * 100).toFixed(2)}%` }} />
          </div>
          <div className="mt-1 flex justify-between text-xs tabular-nums text-mute">
            <span>1 {pct(model.p[0])}</span>
            <span>X {pct(model.p[1])}</span>
            <span>2 {pct(model.p[2])}</span>
          </div>
          {model.margin !== null ? (
            <p className="mt-1 text-xs text-mute">Book margin {pct(model.margin, 1)}</p>
          ) : null}
          {model.open && Math.abs(steamDelta) >= 0.005 ? (
            <p className="mt-1 text-sm">
              {steamName} {signedPp(steamDelta)} since the open
            </p>
          ) : null}
          {model.trail.length > 1 ? (
            <div className="mt-3 max-w-full overflow-x-auto">
              <table className="w-full text-left text-xs tabular-nums text-mute">
                <thead>
                  <tr>
                    <th className="pr-3 font-medium text-ink">Price</th>
                    {model.trail.map((point) => (
                      <th key={point.label} className="px-2 font-medium text-ink">
                        {point.label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {(["1", "X", "2"] as const).map((label, index) => (
                    <tr key={label}>
                      <th className="pr-3 font-medium text-ink">{label}</th>
                      {model.trail.map((point) => (
                        <td key={point.label} className="px-2 py-0.5">
                          {point.odds[index].toFixed(2)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {code ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {(["1", "X", "2"] as const).map((outcome) => {
                const on = code !== "0" && code.includes(outcome);
                return (
                  <button
                    key={outcome}
                    type="button"
                    aria-pressed={on}
                    onClick={() => toggleOutcome(outcome)}
                    className={`grid size-11 place-items-center rounded-full border ${
                      on ? "border-felt bg-felt text-cream" : "border-line bg-cream text-ink"
                    }`}
                  >
                    {outcome}
                  </button>
                );
              })}
              <button
                type="button"
                aria-pressed={code === "0"}
                onClick={() => setMark(jackpot, game.game_id, code === "0" ? null : "0")}
                className={`min-h-11 rounded-full border px-4 text-sm ${
                  code === "0" ? "border-felt bg-sheet text-ink" : "border-line bg-cream text-ink"
                }`}
              >
                Skip
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
      <details className="mt-3">
        <summary className="flex min-h-11 items-center gap-2 text-sm text-felt">
          <ChevronDown className="chev size-4" aria-hidden="true" />
          League, form, voices
        </summary>
        <div className="grid gap-3 pt-3 sm:grid-cols-2">
          <Field label="Country" value={game.country} onChange={(country) => patch({ country })} />
          <Field label="League" value={game.league} onChange={(league) => patch({ league })} />
          <Field label="Date" value={game.date} onChange={(date) => patch({ date })} placeholder="2026-11-29" />
          <Field label="Kickoff" value={game.time} onChange={(time) => patch({ time })} placeholder="16:00" />
          <Field label="H2H home wins" value={game.h2h_home_wins} onChange={(h2h_home_wins) => patch({ h2h_home_wins })} />
          <Field label="H2H draws" value={game.h2h_draws} onChange={(h2h_draws) => patch({ h2h_draws })} />
          <Field label="H2H away wins" value={game.h2h_away_wins} onChange={(h2h_away_wins) => patch({ h2h_away_wins })} />
          <Field
            label="Avg goals home"
            value={game.avg_goals_home}
            onChange={(avg_goals_home) => patch({ avg_goals_home })}
          />
          <Field
            label="Avg goals away"
            value={game.avg_goals_away}
            onChange={(avg_goals_away) => patch({ avg_goals_away })}
          />
          <label className="block text-sm">
            <span className="mb-1 block text-mute">Home form, last 5</span>
            <input
              value={game.home_form_last5}
              placeholder="WWDLW"
              onChange={(event) => patch({ home_form_last5: event.target.value.toUpperCase() })}
              className="h-11 w-full rounded-xl border border-line bg-cream px-3 outline-none"
            />
            <span className="mt-1 block">
              <FormMarks value={game.home_form_last5} />
            </span>
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-mute">Away form, last 5</span>
            <input
              value={game.away_form_last5}
              placeholder="DLWWL"
              onChange={(event) => patch({ away_form_last5: event.target.value.toUpperCase() })}
              className="h-11 w-full rounded-xl border border-line bg-cream px-3 outline-none"
            />
            <span className="mt-1 block">
              <FormMarks value={game.away_form_last5} />
            </span>
          </label>
        </div>
        <p className="mt-3 text-xs text-mute">Form and head-to-head are stored for the export. They do not move the pick.</p>
        {voices.length ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {voices.map(({ expert, index }) => (
              <li key={`${expert.source}-${index}`} className="flex items-center gap-2 rounded-full bg-sheet px-3 py-1 text-sm">
                <span>
                  {expert.source} · {expert.pick}
                </span>
                <button type="button" className="text-rust" onClick={() => removeVoice(jackpot, index)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-mute">No voices on this game.</p>
        )}
      </details>
    </article>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-mute">{label}</span>
      <input
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="h-11 w-full rounded-xl border border-line bg-cream px-3 outline-none"
      />
    </label>
  );
}
