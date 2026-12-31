import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock, Copy, LayoutGrid, RefreshCw, Rows3, Share2, ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CoverThumb, EmptyState, LayoutToggle, Meter, PageSection, Panel, Segmented } from "@/components/ui/page";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { formatDate, formatHours, minutesToHours } from "@/lib/format";
import { STATUS_META } from "@/lib/status";
import { cn } from "@/lib/utils";
import { TimeSeriesChart } from "./charts/TimeSeriesChart";
import { GameCover } from "./GameCover";
import { useGameActions } from "./GameActions";
import { TopGamesShareDialog } from "./TopGamesShareDialog";

const MONTHS = 24;
const TIMELINE_PAGE = 24;
const SHELF_SHOWN = 6;
const SHELF_LAYOUTS = [
  ["cards", "Cards", LayoutGrid],
  ["list", "List", Rows3],
];
const SHELF_LAYOUT_KEY = "sift:shelf-layout";

function readShelfLayout() {
  try {
    return localStorage.getItem(SHELF_LAYOUT_KEY) === "list" ? "list" : "cards";
  } catch {
    return "cards";
  }
}

/** Statuses that mean a decision was made about a game: it's been sifted out of the backlog. */
const SIFTED_STATUSES = ["Completed", "CompletedBefore", "Abandoned", "Problem", "NotApplicable"];

const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
const monthLabel = (key, withYear = false) => {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1).toLocaleDateString("en-GB", { month: "short", ...(withYear ? { year: "numeric" } : {}) });
};

function useHistoryData(steamId, statusSignature, reloadKey) {
  const [state, setState] = useState({ events: null, monthly: null, error: null });
  useEffect(() => {
    let cancelled = false;
    setState((current) => ({ ...current, error: null }));
    Promise.all([api.getHistory(steamId), api.getMonthlyPlaytime(steamId, MONTHS)])
      .then(([events, monthly]) => !cancelled && setState({ events, monthly, error: null }))
      .catch((error) => !cancelled && setState({ events: null, monthly: null, error }));
    return () => {
      cancelled = true;
    };
    // statusSignature changes when a status changes elsewhere in the app: new events to show.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [steamId, statusSignature, reloadKey]);
  return state;
}

/**
 * Games sifted in the year: each game's latest status change that year, kept when it landed on a
 * decision (finished, abandoned, problem, other). A game that went Playing → Completed counts once, as
 * Completed; one moved back to Backlog or Playing by the end of the year isn't counted.
 */
function siftedIn(events, year) {
  const latest = new Map();
  events.forEach((event) => {
    if (new Date(event.changedUtc).getFullYear() !== year) return;
    const existing = latest.get(event.appId);
    if (!existing || Date.parse(event.changedUtc) > Date.parse(existing.changedUtc)) latest.set(event.appId, event);
  });
  return [...latest.values()].filter((event) => SIFTED_STATUSES.includes(event.toStatus));
}

function Tile({ title, value, detail, onClick, isSelected, className }) {
  const body = (
    <>
      <span className="flex items-center justify-between gap-2 text-[13px] font-medium text-dim">
        {title}
        {onClick && <span className={cn("h-1.5 w-1.5 rounded-full", isSelected ? "bg-accent" : "bg-transparent")} aria-hidden="true" />}
      </span>
      <span className="mt-2.5 block truncate font-mono text-[22px] font-medium leading-none tracking-[-0.04em] tabular-nums sm:text-2xl">{value}</span>
      {detail && <span className="mt-2 line-clamp-2 block text-[13px] text-muted-foreground">{detail}</span>}
    </>
  );
  const classes = cn("flex min-w-0 flex-col items-stretch justify-start bg-card p-4 text-left sm:p-5", className);
  if (!onClick) return <div className={classes}>{body}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={isSelected}
      title="Show these games below"
      className={cn(classes, "transition-colors hover:bg-card-2", isSelected && "bg-card-2 shadow-[inset_0_-2px_0_hsl(var(--accent))]")}
    >
      {body}
    </button>
  );
}

function GameButton({ appId, name, className }) {
  const { openDetails } = useGameActions();
  return (
    <button type="button" onClick={() => openDetails(appId)} className={cn("-my-2.5 min-w-0 truncate py-2.5 text-left hover:underline fine:my-0 fine:py-0", className)}>
      {name}
    </button>
  );
}

function StatusTag({ status }) {
  if (!status) return <span className="text-muted-foreground">Added</span>;
  const meta = STATUS_META[status];
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("h-2 w-2 rounded-full", meta?.dotClass)} aria-hidden="true" />
      {meta?.label ?? status}
    </span>
  );
}

function ShelfCard({ event, game, hours, showStatus }) {
  const { openDetails } = useGameActions();
  const finishedOn = new Date(event.changedUtc);
  return (
    <li className="min-w-0" data-app-id={event.appId}>
      <button type="button" onClick={() => openDetails(event.appId)} className="zoom-on-hover group block w-full text-left" aria-label={`${event.name}, ${STATUS_META[event.toStatus]?.label ?? event.toStatus} on ${formatDate(event.changedUtc)}. Open details`}>
        <span className="relative block overflow-hidden rounded-xl">
          <CoverThumb appId={event.appId} name={event.name} headerImageUrl={game?.headerImageUrl} capsuleImageUrl={game?.capsuleImageUrl} className="rounded-xl" />
          <span className="absolute left-2 top-2 rounded-md bg-background px-2 py-0.5 text-[13px] font-medium">
            {finishedOn.toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
          </span>
          {showStatus && (
            <span className="absolute bottom-2 left-2 rounded-md bg-background px-2 py-0.5 text-[13px] font-medium">
              <StatusTag status={event.toStatus} />
            </span>
          )}
        </span>
        <span className="mt-2.5 block truncate text-[15px] font-medium group-hover:underline" title={event.name}>{event.name}</span>
        <span className="flex items-center justify-between gap-2 font-mono text-[13px] tabular-nums text-muted-foreground">
          <span>{hours > 0 ? formatHours(hours * 60) : "No hours"}</span>
          {game?.reviewScore != null && (
            <span className="inline-flex items-center gap-1" title="Steam review score">
              <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
              {Math.round(game.reviewScore)}%
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

function ShelfRow({ event, game, hours }) {
  const { openDetails } = useGameActions();
  const label = STATUS_META[event.toStatus]?.label ?? event.toStatus;
  return (
    <li data-app-id={event.appId}>
      <button
        type="button"
        onClick={() => openDetails(event.appId)}
        className="group flex w-full items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-card-2 sm:gap-4 sm:px-4"
        aria-label={`${event.name}, ${label} on ${formatDate(event.changedUtc)}. Open details`}
      >
        <span className="w-20 shrink-0 overflow-hidden rounded-md sm:w-28">
          <GameCover appId={event.appId} name={event.name} src={game?.headerImageUrl} className="rounded-none border-0" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium group-hover:underline">{event.name}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1 tabular-nums">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {hours > 0 ? formatHours(Math.round(hours * 60)) : "No hours"}
            </span>
            {game?.reviewScore != null && (
              <span className="flex items-center gap-1 tabular-nums" title="Steam review score">
                <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                {Math.round(game.reviewScore)}%
              </span>
            )}
            <span className="tabular-nums">{new Date(event.changedUtc).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}</span>
          </span>
        </span>
        <span className="shrink-0 text-xs">
          <StatusTag status={event.toStatus} />
        </span>
      </button>
    </li>
  );
}

function SiftedShelf({ year, sifted, group, onGroupChange, gameHours }) {
  const [showAll, setShowAll] = useState(false);
  const [layout, setLayoutState] = useState(readShelfLayout);
  const setLayout = (value) => {
    setLayoutState(value);
    try {
      localStorage.setItem(SHELF_LAYOUT_KEY, value);
    } catch {
      // Private mode: the choice lasts for this visit.
    }
  };
  const counts = useMemo(() => {
    const byStatus = new Map(SIFTED_STATUSES.map((status) => [status, 0]));
    sifted.forEach(({ event }) => byStatus.set(event.toStatus, byStatus.get(event.toStatus) + 1));
    return byStatus;
  }, [sifted]);
  const sorted = useMemo(
    () => sifted
      .filter(({ event }) => group === "All" || event.toStatus === group)
      .sort((a, b) => Date.parse(b.event.changedUtc) - Date.parse(a.event.changedUtc)),
    [sifted, group]
  );
  const shown = showAll ? sorted : sorted.slice(0, SHELF_SHOWN);
  const chips = [["All", "All", sifted.length], ...SIFTED_STATUSES.map((status) => [status, STATUS_META[status].label, counts.get(status)])];

  return (
    <Panel className="p-4 sm:p-5 xl:col-span-2">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 className="text-[15px] font-medium">Sifted in {year}</h3>
        <div className="flex items-center gap-3">
          {sorted.length > 0 && <span className="text-[13px] text-dim">Newest first</span>}
          <LayoutToggle options={SHELF_LAYOUTS} value={layout} onChange={setLayout} />
        </div>
      </div>
      <div className="mb-5 flex flex-wrap gap-1.5" role="group" aria-label="Show games by status">
        {chips.map(([id, label, count]) => (
          <button
            key={id}
            type="button"
            aria-pressed={group === id}
            disabled={count === 0 && id !== "All"}
            onClick={() => {
              onGroupChange(id);
              setShowAll(false);
            }}
            className={cn(
              "flex h-10 items-center gap-1.5 rounded-lg border px-3 text-sm transition-colors disabled:opacity-40 fine:h-8",
              group === id ? "border-foreground bg-foreground/[0.06] text-foreground" : "border-border-strong text-muted-foreground hover:text-foreground"
            )}
          >
            {id !== "All" && <span className={cn("h-1.5 w-1.5 rounded-full", STATUS_META[id].dotClass)} aria-hidden="true" />}
            {label}
            <span className="font-mono text-[13px] tabular-nums text-dim">{count}</span>
          </button>
        ))}
      </div>
      {sorted.length ? (
        <>
          {layout === "list" ? (
            <ul className="divide-y divide-border overflow-hidden rounded-card border border-border">
              {shown.map((item) => (
                <ShelfRow key={item.event.appId} event={item.event} game={item.game} hours={gameHours(item)} />
              ))}
            </ul>
          ) : (
            <ul className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 xl:grid-cols-4">
              {shown.map((item) => (
                <ShelfCard key={item.event.appId} event={item.event} game={item.game} hours={gameHours(item)} showStatus={group === "All"} />
              ))}
            </ul>
          )}
          {sorted.length > SHELF_SHOWN && (
            <Button variant="outline" size="sm" className="mt-5" onClick={() => setShowAll((value) => !value)}>
              {showAll ? "Show fewer" : `Show all ${sorted.length}`}
            </Button>
          )}
        </>
      ) : (
        <p className="text-[15px] text-muted-foreground">
          {group === "All" ? `Nothing sifted in ${year} yet.` : `Nothing marked ${STATUS_META[group].label} in ${year} yet.`}
        </p>
      )}
    </Panel>
  );
}

function YearInReview({ year, years, onYearChange, events, monthly, games }) {
  const toast = useToast();
  const [group, setGroup] = useState("All");
  const [isSharingTop, setIsSharingTop] = useState(false);
  const gamesById = useMemo(() => new Map(games.map((game) => [game.appId, game])), [games]);

  const review = useMemo(() => {
    const sifted = siftedIn(events, year).map((event) => ({ event, game: gamesById.get(event.appId) }));
    const countOf = (...statuses) => sifted.filter(({ event }) => statuses.includes(event.toStatus)).length;
    const finished = sifted.filter(({ event }) => event.toStatus === "Completed");
    const abandoned = sifted.filter(({ event }) => event.toStatus === "Abandoned");
    // "5 completed · 2 abandoned · 2 problem", matching the Completed and Abandoned tiles.
    const breakdown = [
      [finished.length, "completed"],
      [countOf("CompletedBefore"), "completed before"],
      [abandoned.length, "abandoned"],
      [countOf("Problem"), "problem"],
      [countOf("NotApplicable"), "other"],
    ].filter(([count]) => count > 0).map(([count, label]) => `${count} ${label}`).join(" · ");
    const months = monthly.filter((entry) => entry.month.startsWith(`${year}-`));
    const minutes = months.reduce((sum, entry) => sum + entry.minutes, 0);
    const perGame = new Map();
    months.forEach((entry) =>
      entry.games.forEach((game) => perGame.set(game.appId, { ...game, minutes: (perGame.get(game.appId)?.minutes ?? 0) + game.minutes }))
    );
    const ranked = [...perGame.values()].filter((game) => game.minutes > 0).sort((a, b) => b.minutes - a.minutes);
    const mostPlayed = ranked.slice(0, 5);
    // The top games picker shows each game's hours this year and offers the most played first.
    const yearMinutes = new Map(ranked.map((game) => [game.appId, game.minutes]));
    const finishedHours = ({ game }) => (game?.finishedHours != null ? Number(game.finishedHours) : game ? game.playtimeForeverMinutes / 60 : 0);
    const finishedTotal = finished.reduce((sum, item) => sum + finishedHours(item), 0);
    const bestRated = finished.filter(({ game }) => game?.reviewScore != null).sort((a, b) => b.game.reviewScore - a.game.reviewScore)[0];
    const longestAbandon = [...abandoned].sort((a, b) => finishedHours(b) - finishedHours(a))[0];
    // Hours played: everything sifted this year, at its Finished Hours (else Steam's playtime), so
    // it counts time from before Sift started tracking. The monthly snapshots only see play since.
    const siftedHours = sifted.reduce((sum, item) => sum + finishedHours(item), 0);
    const topSifted = [...sifted].sort((a, b) => finishedHours(b) - finishedHours(a))[0];
    const firstTrackedMonth = months.find((entry) => entry.minutes > 0)?.month;
    const totals = { minutes: Math.round(siftedHours * 60), sifted: sifted.length, completed: finished.length };
    return { sifted, breakdown, finished, abandoned, minutes, yearMinutes, totals, mostPlayed, bestRated, longestAbandon, finishedHours, finishedTotal, siftedHours, topSifted, firstTrackedMonth };
  }, [events, monthly, year, gamesById]);

  const copySummary = async () => {
    const lines = [
      `My ${year} in games (Sift)`,
      `Sifted: ${review.sifted.length}${review.breakdown ? ` (${review.breakdown})` : ""}`,
      `Completed: ${review.finished.length}${review.finished.length ? ` (${review.finished.map(({ event }) => event.name).join(", ")})` : ""}`,
      `Abandoned: ${review.abandoned.length}`,
      review.finished.length > 0 && `Hours to complete them: ${Math.round(review.finishedTotal).toLocaleString()}`,
      review.sifted.length > 0 && `Hours played: ${Math.round(review.siftedHours).toLocaleString()} across everything sifted`,
      review.mostPlayed[0] && `Most played: ${review.mostPlayed[0].name} (${formatHours(review.mostPlayed[0].minutes)})`,
      review.bestRated && `Best-rated finish: ${review.bestRated.event.name}`,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast.show({ message: "Summary copied", duration: 3000 });
    } catch {
      toast.show({ message: "Couldn't copy to the clipboard", duration: 4000 });
    }
  };

  return (
    <PageSection
      id="year"
      title={`${year} in review`}
      description={
        review.sifted.length
          ? `${review.sifted.length} ${review.sifted.length === 1 ? "game" : "games"} sifted out of the backlog${review.breakdown ? `: ${review.breakdown}` : ""}.`
          : `No decisions made in ${year} yet.`
      }
      actions={
        <>
          {years.length > 1 && years.length <= 4 ? (
            <Segmented label="Year" options={years.map((option) => ({ id: option, label: String(option) }))} value={year} onChange={onYearChange} />
          ) : years.length > 4 ? (
            <>
              <label className="sr-only" htmlFor="review-year">Year</label>
              <select id="review-year" value={year} onChange={(event) => onYearChange(Number(event.target.value))} className="h-11 rounded-well border border-border-strong bg-card px-3 text-sm fine:h-9">
                {years.map((option) => <option key={option} value={option}>{option}</option>)}
              </select>
            </>
          ) : null}
          <Button size="sm" onClick={() => setIsSharingTop(true)}>
            <Share2 className="h-4 w-4" aria-hidden="true" />
            Share top games
          </Button>
          <Button variant="outline" size="sm" onClick={copySummary}>
            <Copy className="h-4 w-4" aria-hidden="true" />
            Copy summary
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-card border border-border bg-border md:grid-cols-5">
        <Tile
          title="Sifted"
          value={review.sifted.length}
          detail={review.sifted.length ? null : `No decisions made in ${year} yet`}
          onClick={() => setGroup("All")}
          isSelected={group === "All"}
          className="col-span-2 md:col-span-1"
        />
        <Tile
          title="Completed"
          value={review.finished.length}
          detail={review.finished.length ? `${Math.round(review.finishedTotal).toLocaleString()}h to complete them` : null}
          onClick={() => setGroup("Completed")}
          isSelected={group === "Completed"}
        />
        <Tile
          title="Abandoned"
          value={review.abandoned.length}
          detail={review.longestAbandon ? `Most sunk: ${review.longestAbandon.event.name}${review.finishedHours(review.longestAbandon) > 0 ? ` (${formatHours(Math.round(review.finishedHours(review.longestAbandon) * 60))})` : ""}` : null}
          onClick={() => setGroup("Abandoned")}
          isSelected={group === "Abandoned"}
        />
        <Tile
          title="Hours played"
          value={Math.round(review.siftedHours).toLocaleString()}
          detail={
            review.topSifted && review.finishedHours(review.topSifted) > 0
              ? `Top: ${review.topSifted.event.name} (${formatHours(Math.round(review.finishedHours(review.topSifted) * 60))})`
              : review.sifted.length ? null : `Across everything sifted in ${year}`
          }
        />
        <Tile
          title="Best-rated finish"
          value={review.bestRated ? `${Math.round(review.bestRated.game.reviewScore)}%` : "None yet"}
          detail={review.bestRated?.event.name}
        />
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <SiftedShelf year={year} sifted={review.sifted} group={group} onGroupChange={setGroup} gameHours={review.finishedHours} />
        <Panel className="p-4 sm:p-5">
          <h3 className="mb-4 text-[15px] font-medium">Most played in {year}</h3>
          {review.mostPlayed.length ? (
            <ol className="space-y-4">
              {review.mostPlayed.map((game, index) => (
                <li key={game.appId} data-app-id={game.appId} className="grid grid-cols-[20px_36px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5">
                  <span className="font-mono text-[13px] tabular-nums text-dim">{index + 1}</span>
                  <CoverThumb appId={game.appId} name={game.name} headerImageUrl={gamesById.get(game.appId)?.headerImageUrl} capsuleImageUrl={gamesById.get(game.appId)?.capsuleImageUrl} className="row-span-2 w-9 rounded" />
                  <GameButton appId={game.appId} name={game.name} className="text-[15px]" />
                  <span className="font-mono text-[13px] tabular-nums">{minutesToHours(game.minutes)}h</span>
                  <Meter percent={(game.minutes / review.mostPlayed[0].minutes) * 100} className="col-span-2 col-start-3" />
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-[15px] text-muted-foreground">
              No tracked playtime in {year}. Sift counts the hours Steam adds between syncs, so this fills in once you play and sync again on a later day.
            </p>
          )}
          {review.firstTrackedMonth && review.firstTrackedMonth !== `${year}-01` && (
            <p className="mt-4 text-[13px] text-dim">Hours are tracked from {monthLabel(review.firstTrackedMonth, true)}.</p>
          )}
        </Panel>
      </div>
      <TopGamesShareDialog year={year} games={games} yearMinutes={review.yearMinutes} totals={review.totals} open={isSharingTop} onOpenChange={setIsSharingTop} />
    </PageSection>
  );
}

function Trends({ events, monthly, games }) {
  const trends = useMemo(() => {
    // Months from the first month with any tracked data, up to now.
    const now = new Date();
    const keys = Array.from({ length: 12 }, (_, index) => monthKey(new Date(now.getFullYear(), now.getMonth() - 11 + index, 1)));
    const minutesByMonth = new Map(monthly.map((entry) => [entry.month, entry]));

    const hours = keys
      .map((key) => {
        const entry = minutesByMonth.get(key);
        return {
          key,
          label: monthLabel(key, key.endsWith("-01")),
          title: monthLabel(key, true),
          value: Math.round(((entry?.minutes ?? 0) / 60) * 10) / 10,
          detail: entry?.games[0] ? `Top: ${entry.games[0].name}` : null,
        };
      });
    const firstHours = hours.findIndex((point) => point.value > 0);

    const finishedCounts = new Map();
    events.forEach((event) => {
      if (event.toStatus !== "Completed") return;
      const key = monthKey(new Date(event.changedUtc));
      finishedCounts.set(key, (finishedCounts.get(key) ?? 0) + 1);
    });
    const finished = keys.map((key) => ({
      key,
      label: monthLabel(key, key.endsWith("-01")),
      title: monthLabel(key, true),
      value: finishedCounts.get(key) ?? 0,
    }));

    // Backlog size at each month end, worked backwards from today through status changes.
    // A missing fromStatus means the game had no entry yet, i.e. it was in Backlog by default.
    // Apps now marked Other never counted, so their history is left out.
    const counted = new Set(games.map((game) => game.appId));
    const sorted = events.filter((event) => counted.has(event.appId)).sort((a, b) => Date.parse(b.changedUtc) - Date.parse(a.changedUtc));
    let size = games.filter((game) => game.status === "Backlog").length;
    let cursor = 0;
    const backlogByMonth = new Map();
    [...keys].reverse().forEach((key) => {
      const [year, month] = key.split("-").map(Number);
      const monthEnd = Date.UTC(year, month, 1);
      while (cursor < sorted.length && Date.parse(sorted[cursor].changedUtc) >= monthEnd) {
        const event = sorted[cursor++];
        if (event.toStatus === "Backlog") size -= 1;
        if ((event.fromStatus ?? "Backlog") === "Backlog") size += 1;
      }
      backlogByMonth.set(key, size);
    });
    const firstEvent = sorted.length ? monthKey(new Date(sorted[sorted.length - 1].changedUtc)) : null;
    const backlog = keys
      .filter((key) => firstEvent && key >= firstEvent)
      .map((key) => ({ key, label: monthLabel(key, key.endsWith("-01")), title: `End of ${monthLabel(key, true)}`, value: backlogByMonth.get(key) }));

    return { hours: firstHours === -1 ? [] : hours.slice(firstHours), finished, backlog };
  }, [events, monthly, games]);

  return (
    <PageSection id="trends" title="Trends" description="The last 12 months.">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Panel className="p-4 sm:p-5">
          <h3 className="mb-4 text-[15px] font-medium">Hours played per month</h3>
          {trends.hours.length ? (
            <TimeSeriesChart data={trends.hours} label="Hours played per month" format={(value) => `${value.toLocaleString()}h`} colorVar="--status-playing" />
          ) : (
            <p className="text-[15px] text-muted-foreground">Builds up from each sync. Check back after you&apos;ve played and synced.</p>
          )}
        </Panel>
        <Panel className="p-4 sm:p-5">
          <h3 className="mb-4 text-[15px] font-medium">Games completed per month</h3>
          <TimeSeriesChart data={trends.finished} label="Games completed per month" format={(value) => `${value} ${value === 1 ? "game" : "games"}`} colorVar="--status-completed" />
        </Panel>
        <Panel className="p-4 sm:p-5">
          <h3 className="mb-4 text-[15px] font-medium">Backlog size</h3>
          {trends.backlog.length > 1 ? (
            <>
              <TimeSeriesChart kind="line" data={trends.backlog} label="Backlog size at month end" format={(value) => `${value} games`} colorVar="--status-backlog" />
              <p className="mt-2 text-[13px] text-muted-foreground">From status changes; games newly added to your library aren&apos;t counted.</p>
            </>
          ) : (
            <p className="text-[15px] text-muted-foreground">Needs at least two months of status changes.</p>
          )}
        </Panel>
      </div>
    </PageSection>
  );
}

function Timeline({ events, games }) {
  const libraryGames = useMemo(() => new Map(games.map((game) => [game.appId, game])), [games]);
  const [shown, setShown] = useState(TIMELINE_PAGE);
  const groups = useMemo(() => {
    const byMonth = new Map();
    events.slice(0, shown).forEach((event) => {
      const key = monthKey(new Date(event.changedUtc));
      byMonth.set(key, [...(byMonth.get(key) ?? []), event]);
    });
    return [...byMonth.entries()];
  }, [events, shown]);

  return (
    <PageSection id="timeline" title="Timeline" description="Every status change, newest first.">
      {events.length ? (
        <Panel className="p-4 sm:p-5">
          {groups.map(([key, monthEvents]) => (
            <div key={key} className="relative border-l border-border pb-6 pl-5 last:pb-0 sm:pl-6">
              <span className="absolute -left-[5px] top-1 h-[9px] w-[9px] rounded-full border border-border-strong bg-background" aria-hidden="true" />
              <h3 className="text-[13px] font-medium text-dim">{monthLabel(key, true)}</h3>
              <ol className="mt-3 space-y-3">
                {monthEvents.map((event) => (
                  <li key={event.id} data-app-id={event.appId} className="grid grid-cols-[32px_minmax(0,1fr)] items-center gap-x-3 sm:grid-cols-[32px_minmax(0,1fr)_auto_64px] sm:gap-x-4">
                    <CoverThumb appId={event.appId} name={event.name} headerImageUrl={libraryGames.get(event.appId)?.headerImageUrl} capsuleImageUrl={libraryGames.get(event.appId)?.capsuleImageUrl} className="row-span-2 w-8 rounded sm:row-span-1" />
                    <GameButton appId={event.appId} name={event.name} className="text-[15px]" />
                    <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
                      <StatusTag status={event.fromStatus} />
                      <ArrowRight className="h-3.5 w-3.5" aria-label="to" />
                      <span className="text-foreground"><StatusTag status={event.toStatus} /></span>
                    </span>
                    <span className="hidden text-right font-mono text-[13px] tabular-nums text-dim sm:block">{formatDate(event.changedUtc, { short: true }).replace(/ \d{4}$/, "")}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
          {shown < events.length && (
            <Button variant="outline" size="sm" className="mt-5" onClick={() => setShown((count) => count + TIMELINE_PAGE)}>
              Show older ({events.length - shown} more)
            </Button>
          )}
        </Panel>
      ) : (
        <EmptyState title="No status changes yet">From now on, every change you make is logged here with its date.</EmptyState>
      )}
    </PageSection>
  );
}

export function HistoryTab({ steamId, games }) {
  const statusSignature = useMemo(() => games.map((game) => `${game.appId}:${game.status}`).join(","), [games]);
  const [reloadKey, setReloadKey] = useState(0);
  const { events, monthly, error } = useHistoryData(steamId, statusSignature, reloadKey);
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);

  const years = useMemo(() => {
    const found = new Set([thisYear]);
    events?.forEach((event) => found.add(new Date(event.changedUtc).getFullYear()));
    monthly?.forEach((entry) => entry.minutes > 0 && found.add(Number(entry.month.slice(0, 4))));
    return [...found].sort((a, b) => b - a);
  }, [events, monthly, thisYear]);

  if (error) {
    return (
      <div className="flex flex-wrap items-center gap-3 rounded-card border border-status-problem/40 bg-status-problem/10 p-4 text-[15px]">
        History couldn&apos;t be loaded: {error.message}
        <Button variant="outline" size="sm" onClick={() => setReloadKey((key) => key + 1)}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Retry
        </Button>
      </div>
    );
  }
  if (!events || !monthly) return <Panel className="p-5 text-[15px] text-muted-foreground" role="status">Loading history…</Panel>;

  return (
    <div className="space-y-14">
      <YearInReview year={year} years={years} onYearChange={setYear} events={events} monthly={monthly} games={games} />
      <Trends events={events} monthly={monthly} games={games} />
      <Timeline events={events} games={games} />
    </div>
  );
}
