import { useMemo, useState } from "react";
import { CoverThumb, EmptyState, PageSection, Panel } from "@/components/ui/page";
import { findDuplicates } from "@/lib/gameMath";
import { minutesToHours } from "@/lib/format";
import { getStatusMeta, isFinished } from "@/lib/status";
import { cn } from "@/lib/utils";
import { useGameActions } from "./GameActions";

const LENGTH_BUCKETS = [
  ["Under 5h", (h) => h < 5],
  ["5 to 15h", (h) => h >= 5 && h < 15],
  ["15 to 40h", (h) => h >= 15 && h < 40],
  ["40h+", (h) => h >= 40],
];

const SCORE_BUCKETS = [
  ["Under 70%", (s) => s < 70],
  ["70 to 80%", (s) => s >= 70 && s < 80],
  ["80 to 90%", (s) => s >= 80 && s < 90],
  ["90%+", (s) => s >= 90],
];

function median(values) {
  if (!values.length) return null;
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
}

const formatRatio = (ratio) => (ratio == null ? "None" : `${ratio.toFixed(2)}×`);

/** Finish rate among games you've decided on (Completed vs Abandoned) for each bucket. */
function finishRates(games, buckets, read) {
  return buckets.map(([label, test]) => {
    const inBucket = games.filter((game) => {
      const value = read(game);
      return value != null && test(value);
    });
    const completed = inBucket.filter(isFinished).length;
    const abandoned = inBucket.filter((game) => game.status === "Abandoned").length;
    const decided = completed + abandoned;
    return { label, total: inBucket.length, completed, abandoned, rate: decided ? (completed / decided) * 100 : null };
  });
}

/** Finish rate per genre, for genres with at least three decided games, most decided first. */
function genreFinishRates(games) {
  const genres = new Map();
  games.forEach((game) => (game.genres ?? []).forEach((genre) => genres.set(genre, [...(genres.get(genre) ?? []), game])));
  return [...genres.entries()]
    .map(([genre, items]) => finishRates(items, [[genre, () => true]], () => 0)[0])
    .filter((row) => row.completed + row.abandoned >= 3)
    .sort((a, b) => b.completed + b.abandoned - (a.completed + a.abandoned))
    .slice(0, 10);
}

/** Finished against abandoned for each bucket: the green share is the finish rate, the best bucket marked. */
function FinishRateChart({ rows }) {
  const best = rows.reduce((top, row) => (row.rate != null && (top == null || row.rate > top.rate) ? row : top), null);
  return (
    <Panel className="p-4 sm:p-5">
      <div className="mb-4 flex gap-4 text-[13px] text-muted-foreground" aria-hidden="true">
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-status-completed" />Finished</span>
        <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-status-abandoned" />Abandoned</span>
      </div>
      <ul className="space-y-4">
        {rows.map((row) => (
          <li key={row.label} className="grid grid-cols-[6.5rem_minmax(0,1fr)_3.5rem] items-center gap-x-3 gap-y-1.5 sm:grid-cols-[8rem_minmax(0,1fr)_3.5rem]">
            <span className="truncate text-[15px]" title={row.label}>{row.label}</span>
            <span
              className="flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-muted"
              role="img"
              aria-label={`${row.label}: ${row.completed} finished, ${row.abandoned} abandoned of ${row.total} games`}
            >
              {row.rate != null && (
                <>
                  <span className="h-full rounded-l-full bg-status-completed" style={{ width: `${row.rate}%` }} />
                  <span className="h-full rounded-r-full bg-status-abandoned" style={{ width: `${100 - row.rate}%` }} />
                </>
              )}
            </span>
            <span className={cn("text-right font-mono tabular-nums", row === best ? "text-status-completed" : "")}>{row.rate == null ? "None" : `${Math.round(row.rate)}%`}</span>
            <span className="col-span-2 col-start-2 font-mono text-[13px] tabular-nums text-muted-foreground">
              {row.completed} finished · {row.abandoned} abandoned · {row.total} in all
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

function GameLink({ game, detail }) {
  const { openDetails } = useGameActions();
  const status = getStatusMeta(game.status);
  return (
    <button type="button" onClick={() => openDetails(game.appId)} className="grid min-w-0 grid-cols-[32px_minmax(0,1fr)] items-center gap-3 text-left">
      <CoverThumb appId={game.appId} name={game.name} headerImageUrl={game.headerImageUrl} capsuleImageUrl={game.capsuleImageUrl} className="w-8 rounded" />
      <span className="block min-w-0">
        <span className="block truncate text-[15px] hover:underline">{game.name}</span>
        <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", status.dotClass)} aria-hidden="true" />
          {detail ?? status.label}
        </span>
      </span>
    </button>
  );
}

export function LibraryInsights({ games }) {
  const insights = useMemo(() => {
    // Your time = recorded Finished Hours, else Steam playtime.
    const paced = games
      .filter((game) => game.status === "Completed" && game.timeToBeatMainMinutes > 0)
      .map((game) => {
        const yourHours = game.finishedHours ?? game.playtimeForeverMinutes / 60;
        return { game, yourHours, ratio: yourHours / (game.timeToBeatMainMinutes / 60) };
      })
      .filter((item) => item.yourHours > 0)
      .sort((a, b) => b.ratio - a.ratio);
    const ratios = paced.map((item) => item.ratio);

    return {
      paced,
      averageRatio: ratios.length ? ratios.reduce((sum, ratio) => sum + ratio, 0) / ratios.length : null,
      medianRatio: median(ratios),
      byLength: finishRates(games, LENGTH_BUCKETS, (game) => (game.timeToBeatMainMinutes == null ? null : game.timeToBeatMainMinutes / 60)),
      byScore: finishRates(games, SCORE_BUCKETS, (game) => game.reviewScore),
      byGenre: genreFinishRates(games),
      duplicates: findDuplicates(games),
    };
  }, [games]);

  const pace = insights.medianRatio;
  const paceSentence =
    pace == null
      ? "Complete a few games with a HowLongToBeat estimate to see how your pace compares."
      : pace > 1.1
        ? `You usually take ${formatRatio(pace)} the main-story estimate: you like to take your time.`
        : pace < 0.9
          ? `You usually finish in ${formatRatio(pace)} the main-story estimate: faster than most.`
          : "You usually finish right around the main-story estimate.";
  const maxRatio = Math.max(2, ...insights.paced.map((item) => item.ratio));
  const [showAllPaced, setShowAllPaced] = useState(false);
  const pacedShown = showAllPaced ? insights.paced : insights.paced.slice(0, 6);

  return (
    <div className="space-y-14">
      <PageSection id="pace" title="You against HowLongToBeat" description="Completed games: your Finished Hours (or Steam hours if none recorded) against the main-story estimate.">
        <div className="grid gap-4 xl:grid-cols-[minmax(0,20rem)_minmax(0,1fr)]">
          <Panel className="flex flex-col p-5 sm:p-6">
            <p className="text-[13px] font-medium text-dim">Typical pace</p>
            <p className="mt-3 font-mono text-xl font-medium leading-none tracking-[-0.04em] lg:text-2xl">{formatRatio(pace)}</p>
            <p className="mt-2 text-[13px] text-muted-foreground">Average {formatRatio(insights.averageRatio)} across {insights.paced.length} games</p>
            <p className="mt-5 text-[15px] leading-relaxed">{paceSentence}</p>
          </Panel>
          {insights.paced.length > 0 ? (
            <Panel className="p-4 sm:p-5">
            <ol className="space-y-3.5">
              {pacedShown.map(({ game, yourHours, ratio }) => (
                <li key={game.appId} data-app-id={game.appId} className="grid grid-cols-[minmax(0,1fr)_64px] items-center gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,1fr)_120px_64px]">
                  <GameLink game={game} detail={`${minutesToHours(yourHours * 60)}h against ${minutesToHours(game.timeToBeatMainMinutes)}h`} />
                  {/* the estimate is the line at 1×; your time is the dot either side of it */}
                  <span className="relative hidden h-2 rounded-full bg-border sm:block" role="img" aria-label={`${formatRatio(ratio)} the estimate`}>
                    <span className="absolute inset-y-[-3px] w-px bg-dim" style={{ left: `${(1 / maxRatio) * 100}%` }} aria-hidden="true" />
                    <span className={cn("absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full", ratio > 1 ? "bg-status-problem" : "bg-status-completed")} style={{ left: `${Math.min(ratio / maxRatio, 1) * 100}%` }} aria-hidden="true" />
                  </span>
                  <span className={cn("text-right font-mono text-[15px] tabular-nums", ratio > 1 ? "text-status-problem" : "text-status-completed")}>{formatRatio(ratio)}</span>
                </li>
              ))}
            </ol>
            {insights.paced.length > 6 && (
              <button type="button" onClick={() => setShowAllPaced((value) => !value)} className="mt-4 inline-flex min-h-11 items-center text-[15px] text-muted-foreground underline underline-offset-4 hover:text-foreground fine:min-h-0">
                {showAllPaced ? "Show fewer" : `Show all ${insights.paced.length}`}
              </button>
            )}
            </Panel>
          ) : (
            <EmptyState title="No completed games with an estimate yet" />
          )}
        </div>
      </PageSection>

      <div className="grid grid-cols-1 gap-14 xl:grid-cols-2 xl:gap-8">
        <PageSection id="by-length" title="Finish rate by length" description="Of the games you've completed or abandoned, how many you finished, by main-story length.">
          <FinishRateChart rows={insights.byLength} />
        </PageSection>
        <PageSection id="by-score" title="Finish rate by review score" description="The same split by Steam review score. Do better-rated games hold you longer?">
          <FinishRateChart rows={insights.byScore} />
        </PageSection>
      </div>

      <PageSection id="by-genre" title="Finish rate by genre" description="Genres with at least three games you've completed or abandoned. Genres come from Steam store data, which fills in over time.">
        {insights.byGenre.length ? <FinishRateChart rows={insights.byGenre} /> : <EmptyState title="Not enough genre data yet" />}
      </PageSection>

      <PageSection id="duplicates" title="Possible duplicates" description="Games that look like the same title in different editions, such as a remaster or a game of the year edition.">
        {insights.duplicates.length ? (
          <Panel as="ul" className="divide-y divide-border">
            {insights.duplicates.map((group) => (
              <li key={group.map((game) => game.appId).join("-")} className="grid gap-3 px-4 py-3.5 sm:grid-cols-2 sm:px-5">
                {group.map((game) => (
                  <GameLink key={game.appId} game={game} detail={game.playtimeForeverMinutes ? `${minutesToHours(game.playtimeForeverMinutes)}h played` : "Never launched"} />
                ))}
              </li>
            ))}
          </Panel>
        ) : (
          <EmptyState title="No likely duplicates found" />
        )}
      </PageSection>
    </div>
  );
}
