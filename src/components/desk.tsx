import { useEffect, useMemo, useState } from "react";
import { Check, Copy } from "lucide-react";
import { GameCard } from "@/components/game-card";
import {
  buildView,
  countPhrase,
  engineRecords,
  formatClock,
  formatDay,
  formatStamp,
  fromNairobiLocal,
  markCode,
  nairobiStamp,
  pct,
  playSlip,
  signedPp,
  stillSample,
  toCsv,
} from "@/lib/jackpot/model";
import { useDesk, useHydrateDesk } from "@/lib/jackpot/store";
import type { JackpotId, Outcome } from "@/lib/jackpot/types";
import { JACKPOTS } from "@/lib/jackpot/types";

type Panel = "paste" | "voices" | "stamps" | "export";

export function Desk() {
  useHydrateDesk();
  return <DeskBody />;
}

function DeskBody() {
  const active = useDesk((state) => state.active);
  const steam = useDesk((state) => state.steam);
  const expert = useDesk((state) => state.expert);
  const book = useDesk((state) => state.books[active]);
  const notice = useDesk((state) => state.notice);
  const setActive = useDesk((state) => state.setActive);
  const setSteam = useDesk((state) => state.setSteam);
  const setExpertWeight = useDesk((state) => state.setExpertWeight);
  const stamp = useDesk((state) => state.stamp);
  const removeSnap = useDesk((state) => state.removeSnap);
  const pasteSlip = useDesk((state) => state.pasteSlip);
  const pasteVoices = useDesk((state) => state.pasteVoices);
  const addVoice = useDesk((state) => state.addVoice);
  const blank = useDesk((state) => state.blank);
  const restoreSample = useDesk((state) => state.restoreSample);
  const setMark = useDesk((state) => state.setMark);
  const dismissNotice = useDesk((state) => state.dismissNotice);

  const [panel, setPanel] = useState<Panel | null>(null);
  const [paste, setPaste] = useState("");
  const [voicePaste, setVoicePaste] = useState("");
  const [voiceGame, setVoiceGame] = useState(1);
  const [voiceSource, setVoiceSource] = useState("");
  const [voicePick, setVoicePick] = useState<Outcome>("1");
  const [stampAt, setStampAt] = useState("");
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState<"blank" | "sample" | null>(null);
  const [removeTs, setRemoveTs] = useState<string | null>(null);
  const [clock, setClock] = useState<{ day: string; time: string } | null>(null);

  useEffect(() => {
    const tick = () => setClock(formatClock());
    tick();
    const id = window.setInterval(tick, 30000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setVoiceGame(1);
    setConfirm(null);
    setRemoveTs(null);
    setCopied(false);
  }, [active]);

  const view = useMemo(() => buildView(active, book, steam, expert), [active, book, steam, expert]);
  const play = view.ready ? playSlip(active, view.rows, book.marks) : null;
  const meta = JACKPOTS[active];
  const showSample = book.origin === "sample" && stillSample(book.games, book.sampleSig);
  const snaps = [...book.snaps].sort((a, b) => b.ts.localeCompare(a.ts));

  async function copySms() {
    if (!play) return;
    try {
      await navigator.clipboard.writeText(play.sms);
    } catch {
      const area = document.createElement("textarea");
      area.value = play.sms;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  function download(kind: "csv" | "json") {
    const built = engineRecords(active, book, steam, expert, nairobiStamp());
    if (!built) return;
    const base = `sportpesa_${active}_engine`;
    if (kind === "csv") {
      downloadFile(`${base}.csv`, toCsv(built.columns, built.records), "text/csv");
    } else {
      downloadFile(`${base}.json`, built.json, "application/json");
    }
  }

  function toggle(next: Panel) {
    setPanel((current) => (current === next ? null : next));
    setConfirm(null);
  }

  return (
    <div className="min-h-screen bg-paper text-ink">
      <header className="bg-felt-deep text-cream">
        <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-5 px-4 py-6">
          <div className="min-w-0">
            <p className="text-xs tracking-widest">NAIROBI COUPON</p>
            <h1 className="mt-1 font-serif text-4xl leading-none md:text-5xl">Jackpot Desk</h1>
          </div>
          <div className="col-span-2 h-px bg-gold" />
          <div className="col-span-2 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Jackpot">
            {(Object.keys(JACKPOTS) as JackpotId[]).map((id) => {
              const item = JACKPOTS[id];
              const on = id === active;
              return (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => setActive(id)}
                  className={`min-h-11 rounded-full px-3 text-sm font-medium ${
                    on ? "bg-cream text-ink" : "bg-felt text-cream"
                  }`}
                >
                  {item.short} · {item.games}
                </button>
              );
            })}
          </div>
          <a className="col-span-2 text-sm text-cream underline" href={meta.url} target="_blank" rel="noreferrer">
            Open the {meta.label} page
          </a>
          <p className="col-start-2 row-start-1 shrink-0 self-end text-right text-sm">
            <span className="block">{clock?.day ?? "Nairobi"}</span>
            <span className="block tabular-nums">{clock?.time ? `${clock.time} Nairobi` : "EAT"}</span>
          </p>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl min-w-0 flex-col gap-5 px-4 py-5">
        {showSample ? (
          <div className="border-l-4 border-gold bg-sheet px-4 py-3">
            <p className="font-serif text-xl">Sample coupon</p>
            <p className="mt-1 text-sm text-mute">
              Illustrative prices, so you can see steam, doubles and the SMS line. Not this week's SportPesa card.
              Paste the real coupon before you stake anything.
            </p>
            <button
              type="button"
              className="mt-3 min-h-11 rounded-full bg-felt px-4 text-sm text-cream"
              onClick={() => setPanel("paste")}
            >
              Paste the real coupon
            </button>
          </div>
        ) : null}

        <section className="rounded-xl border border-line bg-cream px-4 py-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-serif text-2xl">{meta.label}</h2>
              <p className="mt-1 text-sm text-mute">
                {view.ready
                  ? countPhrase(view.counts)
                  : `${view.priced} of ${meta.games} priced. The SMS line waits until every line is valid.`}
              </p>
            </div>
            <button
              type="button"
              onClick={copySms}
              disabled={!play}
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-felt px-4 text-sm text-cream disabled:opacity-40"
            >
              {copied ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
              {copied ? "Copied" : "Copy SMS"}
            </button>
          </div>
          <p className="mt-3 break-all font-medium tabular-nums">{play?.sms ?? "—"}</p>
          {play ? (
            <p className="mt-2 text-sm">
              {play.played}/{meta.games} · {play.lines} {play.lines === 1 ? "line" : "lines"} · KSh{" "}
              <span className="tabular-nums">{play.shillings.toLocaleString("en-KE")}</span>
              <span className="text-mute"> · text 79079</span>
            </p>
          ) : null}
          {view.ready ? (
            <div className="mt-3 flex flex-wrap gap-2">
              {view.rows.map((row) => {
                const code = markCode(row, book.marks);
                return (
                  <a
                    key={row.game_id}
                    href={`#g-${active}-${row.game_id}`}
                    className={`grid min-h-11 min-w-11 place-items-center rounded-full px-2 font-serif ${
                      code === "0" ? "bg-sheet text-mute" : "bg-felt text-cream"
                    }`}
                  >
                    {code}
                  </a>
                );
              })}
            </div>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-4 text-xs text-mute">
            <span className="inline-flex items-center gap-2">
              <span className="inline-block size-2 rounded-sm bg-felt" />1 home
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-block size-2 rounded-sm bg-gold" />X draw
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="inline-block size-2 rounded-sm bg-ink" />2 away
            </span>
            <span>{view.dayLabels.length ? `${view.dayLabels.length} days stamped` : "No stamps yet"}</span>
          </div>
        </section>

        {view.movers.length || view.covers.length ? (
          <section className="grid gap-4 md:grid-cols-2">
            <div>
              <h2 className="font-serif text-xl">Since {view.openDate ? formatDay(view.openDate) : "the open"}</h2>
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {view.movers.length ? (
                  view.movers.map((mover) => (
                    <li key={mover.game_id}>
                      <a className="underline" href={`#g-${active}-${mover.game_id}`}>
                        {mover.name}
                      </a>{" "}
                      <span className="tabular-nums">{signedPp(mover.delta)}</span>
                    </li>
                  ))
                ) : (
                  <li className="text-mute">Prices have not moved enough to matter.</li>
                )}
              </ul>
            </div>
            <div>
              <h2 className="font-serif text-xl">If you double</h2>
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {view.covers.map((cover) => {
                  const on = book.marks.some((mark) => mark.game_id === cover.game_id && mark.code === cover.double);
                  return (
                    <li key={cover.game_id}>
                      <button
                        type="button"
                        className="min-h-11 text-left underline"
                        onClick={() => setMark(active, cover.game_id, on ? null : (cover.double as "1X" | "12" | "X2"))}
                      >
                        {cover.game_id}. {cover.double}
                      </button>{" "}
                      <span className="text-mute">
                        {on ? "on the text" : `covers ${pct(cover.gain)}`} · {cover.match}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          </section>
        ) : null}

        <section className="grid gap-4 md:grid-cols-2">
          <label className="block">
            <span className="flex items-baseline justify-between gap-3 text-sm">
              <span>Steam follow</span>
              <span className="tabular-nums">{steam.toFixed(2)}</span>
            </span>
            <input
              className="mt-2"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={steam}
              aria-label="Steam follow"
              onChange={(event) => setSteam(Number(event.target.value))}
            />
            <span className="mt-1 block text-xs text-mute">How far to extend the move from the opening price. Zero stays with the market.</span>
          </label>
          <label className="block">
            <span className="flex items-baseline justify-between gap-3 text-sm">
              <span>Voice tilt</span>
              <span className="tabular-nums">{expert.toFixed(2)}</span>
            </span>
            <input
              className="mt-2"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={expert}
              aria-label="Voice tilt"
              onChange={(event) => setExpertWeight(Number(event.target.value))}
            />
            <span className="mt-1 block text-xs text-mute">How much a game's voices can nudge the price. Default is a light 0.10.</span>
          </label>
        </section>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
          <button
            type="button"
            disabled={!view.ready}
            onClick={() => {
              if (!stampAt) {
                stamp(active);
                return;
              }
              const ts = fromNairobiLocal(stampAt);
              stamp(active, ts ?? "invalid");
            }}
            className="min-h-11 rounded-full bg-felt px-5 text-sm font-medium text-cream disabled:opacity-40"
          >
            Stamp this board
          </button>
          <p className="text-sm text-mute">
            {view.dirty ? "Live prices differ from the last stamp." : snaps.length ? "Matches the last stamp." : "Not stamped yet."}
          </p>
        </div>
        {notice ? (
          <p role="status" className={`text-sm ${notice.tone === "bad" ? "text-rust" : "text-felt"}`}>
            {notice.text}{" "}
            <button type="button" className="underline" onClick={dismissNotice}>
              Dismiss
            </button>
          </p>
        ) : null}
        {!view.ready && view.reason && book.games.some((game) => game.home || game.away || game.odds_1 || game.odds_x || game.odds_2) ? (
          <p className="text-sm text-rust">{view.reason}</p>
        ) : null}

        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {(
            [
              ["paste", "Paste"],
              ["voices", "Voices"],
              ["stamps", "Stamps"],
              ["export", "Export"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-expanded={panel === id}
              onClick={() => toggle(id)}
              className={`min-h-11 rounded-full border px-3 text-sm ${
                panel === id ? "border-felt bg-felt text-cream" : "border-line bg-cream text-ink"
              }`}
            >
              {label}
              {id === "voices" ? ` · ${book.experts.length}` : ""}
              {id === "stamps" ? ` · ${snaps.length}` : ""}
            </button>
          ))}
        </div>

        {panel === "paste" ? (
          <section className="rounded-xl border border-line bg-cream p-4">
            <h2 className="font-serif text-xl">Paste the coupon</h2>
            <p className="mt-1 text-sm text-mute">
              One game a line: Home vs Away 1.85 3.40 4.20. A CSV with home, away, odds_1, odds_x, odds_2 also works.
              The book blocks automated reads, so the coupon has to be pasted.
            </p>
            <textarea
              value={paste}
              onChange={(event) => setPaste(event.target.value)}
              rows={6}
              placeholder={"Arsenal vs Wolves 1.36 4.80 8.50\nReal Madrid vs Getafe 1.28 5.60 9.40"}
              className="mt-3 w-full rounded-xl border border-line bg-paper p-3 text-sm outline-none"
            />
            <label className="mt-3 block text-sm">
              <span className="mb-1 block text-mute">Or choose a CSV</span>
              <input
                type="file"
                accept=".csv,text/csv,text/plain"
                className="block w-full text-sm"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  setPaste(await file.text());
                  event.target.value = "";
                }}
              />
            </label>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className="min-h-11 rounded-full bg-felt px-4 text-sm text-cream"
                onClick={() => pasteSlip(active, paste)}
              >
                Apply to {meta.short}
              </button>
            </div>
            <div className="mt-5 border-t border-line pt-4">
              {confirm === "blank" ? (
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm">Clear every line, stamp and voice on {meta.short}?</p>
                  <button type="button" className="min-h-11 rounded-full bg-rust px-4 text-sm text-cream" onClick={() => { blank(active); setConfirm(null); }}>
                    Clear it
                  </button>
                  <button type="button" className="min-h-11 px-3 text-sm underline" onClick={() => setConfirm(null)}>
                    Keep it
                  </button>
                </div>
              ) : (
                <button type="button" className="min-h-11 text-sm underline" onClick={() => setConfirm("blank")}>
                  Start a blank slip
                </button>
              )}
              {confirm === "sample" ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <p className="text-sm">Replace this board with the sample?</p>
                  <button
                    type="button"
                    className="min-h-11 rounded-full bg-felt px-4 text-sm text-cream"
                    onClick={() => {
                      restoreSample(active);
                      setConfirm(null);
                    }}
                  >
                    Restore sample
                  </button>
                  <button type="button" className="min-h-11 px-3 text-sm underline" onClick={() => setConfirm(null)}>
                    Keep mine
                  </button>
                </div>
              ) : (
                <button type="button" className="mt-2 block min-h-11 text-sm underline" onClick={() => setConfirm("sample")}>
                  Restore the sample
                </button>
              )}
            </div>
          </section>
        ) : null}

        {panel === "voices" ? (
          <section className="rounded-xl border border-line bg-cream p-4">
            <h2 className="font-serif text-xl">Voices</h2>
            <p className="mt-1 text-sm text-mute">
              One row per tipster: game number, name, pick. Two voices on the same side tilt that side. They never replace the price.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-[6rem_1fr_auto]">
              <label className="block text-sm">
                <span className="mb-1 block text-mute">Game</span>
                <select
                  value={voiceGame}
                  onChange={(event) => setVoiceGame(Number(event.target.value))}
                  className="h-11 w-full rounded-xl border border-line bg-paper px-2"
                >
                  {book.games.map((game) => (
                    <option key={game.game_id} value={game.game_id}>
                      {game.game_id}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block text-mute">Source</span>
                <input
                  value={voiceSource}
                  onChange={(event) => setVoiceSource(event.target.value)}
                  placeholder="Desk"
                  className="h-11 w-full rounded-xl border border-line bg-paper px-3 outline-none"
                />
              </label>
              <div className="flex items-end gap-2">
                {(["1", "X", "2"] as Outcome[]).map((pick) => (
                  <button
                    key={pick}
                    type="button"
                    onClick={() => setVoicePick(pick)}
                    className={`grid size-11 place-items-center rounded-full border ${
                      voicePick === pick ? "border-felt bg-felt text-cream" : "border-line bg-paper"
                    }`}
                  >
                    {pick}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              className="mt-3 min-h-11 rounded-full bg-felt px-4 text-sm text-cream"
              onClick={() => {
                addVoice(active, voiceGame, voiceSource, voicePick);
                setVoiceSource("");
              }}
            >
              Add voice
            </button>
            <label className="mt-4 block text-sm">
              <span className="mb-1 block text-mute">Paste several</span>
              <textarea
                value={voicePaste}
                onChange={(event) => setVoicePaste(event.target.value)}
                rows={4}
                placeholder={"10, Desk, 2\n10, Wire, X"}
                className="w-full rounded-xl border border-line bg-paper p-3 outline-none"
              />
            </label>
            <button
              type="button"
              className="mt-2 min-h-11 rounded-full border border-line px-4 text-sm"
              onClick={() => pasteVoices(active, voicePaste)}
            >
              Add pasted voices
            </button>
            {showSample ? <p className="mt-3 text-xs text-mute">Sample A, B and C are placeholders, not tipsters.</p> : null}
          </section>
        ) : null}

        {panel === "stamps" ? (
          <section className="rounded-xl border border-line bg-cream p-4">
            <h2 className="font-serif text-xl">Stamps</h2>
            <p className="mt-1 text-sm text-mute">
              Each stamp is a snapshot in Nairobi time. A calendar day keeps its latest stamp. The open is the first one, and steam is measured from there.
            </p>
            <label className="mt-3 block text-sm">
              <span className="mb-1 block text-mute">Stamp as Nairobi time, optional</span>
              <input
                type="datetime-local"
                value={stampAt}
                onChange={(event) => setStampAt(event.target.value)}
                className="h-11 w-full rounded-xl border border-line bg-paper px-3 sm:max-w-xs"
              />
            </label>
            {view.dayLabels.length ? (
              <p className="mt-3 text-sm">
                Days:{" "}
                {view.dayLabels.map((day) => `Day ${day.index} ${formatDay(day.date)}`).join(" · ")}
              </p>
            ) : null}
            <ul className="mt-3 flex flex-col">
              {snaps.length ? (
                snaps.map((snap) => (
                  <li key={snap.ts} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2">
                    <span className="text-sm tabular-nums">{formatStamp(snap.ts)}</span>
                    {removeTs === snap.ts ? (
                      <span className="flex gap-2">
                        <button type="button" className="min-h-11 text-sm text-rust" onClick={() => { removeSnap(active, snap.ts); setRemoveTs(null); }}>
                          Remove
                        </button>
                        <button type="button" className="min-h-11 text-sm underline" onClick={() => setRemoveTs(null)}>
                          Keep
                        </button>
                      </span>
                    ) : (
                      <button type="button" className="min-h-11 text-sm underline" onClick={() => setRemoveTs(snap.ts)}>
                        Remove
                      </button>
                    )}
                  </li>
                ))
              ) : (
                <li className="text-sm text-mute">No stamps on this coupon.</li>
              )}
            </ul>
          </section>
        ) : null}

        {panel === "export" ? (
          <section className="rounded-xl border border-line bg-cream p-4">
            <h2 className="font-serif text-xl">Engine file</h2>
            <p className="mt-1 text-sm text-mute">
              CSV and JSON use the engine columns: day prices, the opening price, market and model probabilities, pick and double.
              Download does not add a stamp. Stamp first if today's column should match the board.
            </p>
            {view.dirty && snaps.length ? (
              <p className="mt-2 text-sm text-rust">These prices are not the last stamp, so the latest day column can differ from the file's odds.</p>
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!view.ready}
                onClick={() => download("csv")}
                className="min-h-11 rounded-full bg-felt px-4 text-sm text-cream disabled:opacity-40"
              >
                Download CSV
              </button>
              <button
                type="button"
                disabled={!view.ready}
                onClick={() => download("json")}
                className="min-h-11 rounded-full border border-felt px-4 text-sm text-felt disabled:opacity-40"
              >
                Download JSON
              </button>
            </div>
          </section>
        ) : null}

        <section>
          <h2 className="sr-only">Games</h2>
          {book.games.map((game) => (
            <GameCard
              key={`${active}-${game.game_id}`}
              jackpot={active}
              game={game}
              model={view.rows.find((row) => row.game_id === game.game_id)!}
              voices={book.experts.map((expert, index) => ({ expert, index })).filter((item) => item.expert.game_id === game.game_id)}
            />
          ))}
        </section>

        <details className="rounded-xl border border-line bg-cream p-4">
          <summary className="flex min-h-11 items-center font-serif text-xl">How the pick is made</summary>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm">
            <li>Turn the 1, X and 2 prices into probabilities by stripping the margin in proportion.</li>
            <li>If the price has moved since the first stamp, push further the same way. Steam follow controls how far.</li>
            <li>If a game has voices, tilt a little toward their share. Voice tilt controls how much.</li>
            <li>The pick is the highest probability. The double is the top two, written in 1-X-2 order.</li>
            <li>The text to 79079 is hashed for Mega, like MJP#1#X#12. Midweek singles run together, like JP#1X21. A double is 1X, 12 or X2. A triple is 1X2, Mega only. Skip a game with 0. Each line is KSh 99.</li>
          </ol>
          <p className="mt-3 text-sm text-mute">
            Set both sliders to zero and you are looking at the raw market. Head-to-head and form ride along in the file only.
          </p>
        </details>

        <footer className="pb-8 text-sm text-mute">
          <p>A reading of the market, not a promise. Stake only what you can afford to lose.</p>
          <p className="mt-1">Stamps stay in this browser. Send the line to 79079.</p>
        </footer>
      </main>
    </div>
  );
}

function downloadFile(filename: string, text: string, type: string) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
