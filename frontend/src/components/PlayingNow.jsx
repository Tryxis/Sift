import { useMemo } from "react";
import { minutesToHours } from "@/lib/format";
import { progressPercent } from "@/lib/gameMath";
import { GameCover } from "./GameCover";
import { useGameActions } from "./GameActions";

const SHOWN = 3;

/** Wide cards for the games marked Playing, most recently played first: hours against the main story. */
export function PlayingNow({ games, onSeeAll }) {
  const { openDetails } = useGameActions();
  const playing = useMemo(
    () =>
      games
        .filter((game) => game.status === "Playing")
        .sort(
          (a, b) =>
            (b.playtimeTwoWeeksMinutes ?? 0) - (a.playtimeTwoWeeksMinutes ?? 0) ||
            Date.parse(b.lastPlayedUtc ?? 0) - Date.parse(a.lastPlayedUtc ?? 0)
        ),
    [games]
  );
  if (!playing.length) return null;

  return (
    <section aria-labelledby="playing-now" className="mt-10">
      <div className="mb-4 flex items-baseline gap-3">
        <h2 id="playing-now" className="text-xl font-medium tracking-[-0.02em] lg:text-2xl">Playing now</h2>
        <span className="font-mono text-[13px] tabular-nums text-dim">{playing.length}</span>
        {playing.length > SHOWN && (
          <button type="button" onClick={onSeeAll} className="ml-auto inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground fine:min-h-0">
            See all {playing.length}
          </button>
        )}
      </div>
      <ul className="grid gap-2.5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
        {playing.slice(0, SHOWN).map((game, index) => {
          const progress = progressPercent(game);
          const played = minutesToHours(game.playtimeForeverMinutes);
          const main = game.timeToBeatMainMinutes ? minutesToHours(game.timeToBeatMainMinutes) : null;
          const toGo = main != null ? Math.max(Math.round(main - played), 0) : null;
          const week = game.playtimeTwoWeeksMinutes ? minutesToHours(game.playtimeTwoWeeksMinutes) : 0;
          return (
            <li key={game.appId} className={index === 2 ? "hidden xl:block" : undefined} data-app-id={game.appId}>
              <button
                type="button"
                onClick={() => openDetails(game.appId)}
                className="lift zoom-on-hover grid w-full grid-cols-[112px_minmax(0,1fr)] overflow-hidden rounded-card border border-border bg-card text-left hover:border-border-strong sm:block"
              >
                <GameCover appId={game.appId} name={game.name} src={game.headerImageUrl} className="aspect-auto h-full w-full min-w-0 rounded-none border-0 sm:aspect-[460/215] sm:h-auto" />
                <span className="block px-3.5 py-3 sm:px-4 sm:pb-4 sm:pt-3.5">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="min-w-0 truncate text-[15px] font-medium">{game.name}</span>
                    <span className="shrink-0 font-mono text-sm font-medium tabular-nums">
                      {played}
                      {main != null && <span className="text-dim">/{main}h</span>}
                      {main == null && <span className="text-dim">h</span>}
                    </span>
                  </span>
                  <span className="mt-3 block h-1 overflow-hidden rounded-full bg-border" aria-hidden="true">
                    <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(progress ?? 0, 100)}%` }} />
                  </span>
                  <span className="mt-2 flex justify-between gap-2 text-[13px] text-muted-foreground">
                    <span>{week ? `${week}h in the last two weeks` : "Not played lately"}</span>
                    {toGo != null && <span className="shrink-0">{toGo ? `${toGo}h to go` : "Past the estimate"}</span>}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
