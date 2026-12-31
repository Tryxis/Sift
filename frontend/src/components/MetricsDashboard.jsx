import { useMemo } from "react";
import { CoverThumb, EmptyState, Meter, PageSection, Panel, StatStrip, StatTile } from "@/components/ui/page";
import { STAT_STATUSES, STATUS_META, isFinished } from "@/lib/status";
import { cn } from "@/lib/utils";
import { useGameActions } from "./GameActions";
import { LibraryInsights } from "./LibraryInsights";

function hoursPlayed(game) {
  return game.playtimeForeverMinutes / 60;
}

function expectedHours(game) {
  return game.timeToBeatMainMinutes == null ? null : game.timeToBeatMainMinutes / 60;
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}

function median(values) {
  if (!values.length) return null;
  const ordered = [...values].sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  return ordered.length % 2 ? ordered[middle] : (ordered[middle - 1] + ordered[middle]) / 2;
}

function formatHours(hours, digits = 1) {
  if (hours == null || !Number.isFinite(hours)) return "None";
  return `${hours.toLocaleString(undefined, { maximumFractionDigits: digits })}h`;
}

function formatPercent(value) {
  return value == null || !Number.isFinite(value) ? "None" : `${value.toFixed(1)}%`;
}

/** The status split of the games in scope: one bar, then each status with its count and share. */
function StatusSplit({ summary }) {
  const shown = STAT_STATUSES.map((status) => ({ status, count: summary.statusCounts[status] ?? 0 }));
  return (
    <Panel className="p-4 sm:p-5">
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        {shown.filter(({ count }) => count).map(({ status, count }) => (
          <span key={status} className={STATUS_META[status].dotClass} style={{ flex: count }} />
        ))}
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 xl:grid-cols-6">
        {shown.map(({ status, count }) => (
          <li key={status} className="min-w-0">
            <span className="flex items-center gap-2 text-[13px] text-muted-foreground">
              <span className={cn("h-2 w-2 shrink-0 rounded-full", STATUS_META[status].dotClass)} aria-hidden="true" />
              <span className="truncate">{STATUS_META[status].label}</span>
            </span>
            <span className="mt-1 flex items-baseline gap-2 font-mono tabular-nums">
              <span className="text-xl font-medium tracking-[-0.03em]">{count}</span>
              <span className="text-[13px] text-dim">{summary.count ? Math.round((count / summary.count) * 100) : 0}%</span>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function MetricsDashboard({ games, scopedGames, filteredGames }) {
  const { openDetails } = useGameActions();
  const metrics = useMemo(() => {
    const summarize = (items) => {
      const statusCounts = Object.fromEntries(STAT_STATUSES.map((status) => [status, 0]));
      items.forEach((game) => {
        statusCounts[game.status] = (statusCounts[game.status] ?? 0) + 1;
      });
      const playedHours = sum(items.map(hoursPlayed));
      const finishedHoursGames = items.filter((game) => game.finishedHours != null);
      const finishedHours = sum(finishedHoursGames.map((game) => Number(game.finishedHours)));
      const estimates = items.map(expectedHours).filter((value) => value != null);
      const expected = sum(estimates);
      const noEstimateCount = items.length - estimates.length;
      const completed = items.filter(isFinished).length;
      const withVerdict = items.length - statusCounts.Backlog;

      return {
        statusCounts,
        count: items.length,
        playedHours,
        finishedHours,
        finishedHoursGameCount: finishedHoursGames.length,
        expectedHours: expected,
        noEstimateCount,
        completed,
        withVerdict,
        completion: items.length ? (completed / items.length) * 100 : 0,
        playedVsExpected: expected ? (playedHours / expected) * 100 : null,
      };
    };

    const dnf = games
      .filter(
        (game) =>
          game.status === "Abandoned" &&
          game.finishedHours != null &&
          game.finishedHours > 0 &&
          game.timeToBeatMainMinutes != null &&
          game.timeToBeatMainMinutes > 0
      )
      .map((game) => ({
        ...game,
        expected: expectedHours(game),
        percentThrough: (game.finishedHours / expectedHours(game)) * 100,
      }))
      .sort((a, b) => b.percentThrough - a.percentThrough);

    const dnfPercentages = dnf.map((game) => game.percentThrough);
    const dnfHours = dnf.map((game) => Number(game.finishedHours));
    const dnfExpected = dnf.map((game) => game.expected);

    return {
      library: summarize(games),
      scoped: summarize(scopedGames),
      filtered: summarize(filteredGames),
      dnf: {
        total: games.filter((game) => game.status === "Abandoned").length,
        loggedCount: dnf.length,
        averageHours: dnf.length ? sum(dnfHours) / dnf.length : null,
        medianHours: median(dnfHours),
        averagePercent: dnf.length ? sum(dnfPercentages) / dnf.length : null,
        medianPercent: median(dnfPercentages),
        hoursSunk: sum(dnfHours),
        expectedHours: sum(dnfExpected),
        breakdown: dnf,
      },
    };
  }, [games, scopedGames, filteredGames]);

  const rows = [
    ["Games", (m) => m.count],
    ["Games with a verdict", (m) => m.withVerdict],
    ...STAT_STATUSES.filter((status) => status !== "Backlog").map((status) => [STATUS_META[status].label, (m) => m.statusCounts[status], status]),
    ["Completion", (m) => formatPercent(m.completion)],
    ["Hours played", (m) => formatHours(m.playedHours)],
    ["Hours expected (HowLongToBeat main story)", (m) => formatHours(m.expectedHours)],
    ["Played against expected", (m) => formatPercent(m.playedVsExpected)],
  ];
  const scoped = metrics.scoped;
  const dnfShare = metrics.library.withVerdict ? (metrics.dnf.total / metrics.library.withVerdict) * 100 : 0;

  return (
    <div className="space-y-14" aria-label="Library metrics">
      <PageSection
        id="metrics"
        title="Your library in numbers"
        description="These follow your search and range filters. The status filter only changes the Filtered column; the give-up analysis and the insights cover the whole library."
      >
        <StatStrip className="lg:grid-cols-4">
          <StatTile label="Games" value={scoped.count} detail={`${scoped.withVerdict} with a verdict`} />
          <StatTile label="Finished" value={scoped.completed} detail={`${formatPercent(scoped.completion)} of these games`} tone="bg-status-completed" />
          <StatTile label="Hours played" value={formatHours(scoped.playedHours, 0)} detail={`${formatHours(scoped.expectedHours, 0)} estimated to beat them all`} />
          <StatTile label="Played against expected" value={formatPercent(scoped.playedVsExpected)} detail="Your hours over HowLongToBeat main stories" />
          <StatTile label="Playing" value={scoped.statusCounts.Playing} tone="bg-status-playing" />
          <StatTile label="Abandoned" value={scoped.statusCounts.Abandoned} tone="bg-status-abandoned" />
          <StatTile label="Finished hours" value={formatHours(scoped.finishedHours, 0)} detail={`Recorded for ${scoped.finishedHoursGameCount} games`} />
          <StatTile label="No estimate" value={scoped.noEstimateCount} detail="Games HowLongToBeat hasn't matched" />
        </StatStrip>
        <StatusSplit summary={scoped} />
      </PageSection>

      <div className="grid grid-cols-1 gap-14 xl:grid-cols-2 xl:gap-8">
        <PageSection id="progress" title="Library against filtered" description="Whole-library totals beside the games your filters leave.">
          <Panel className="overflow-x-auto">
            <table className="w-full text-[15px]">
              <thead>
                <tr className="text-[13px] text-dim">
                  <th scope="col" className="px-4 py-3 text-left font-medium sm:px-5">Measure</th>
                  <th scope="col" className="px-3 py-3 text-right font-medium">Library</th>
                  <th scope="col" className="px-4 py-3 text-right font-medium sm:px-5">Filtered</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([label, select, status]) => (
                  <tr key={label} className="border-t border-border">
                    <th scope="row" className="px-4 py-2.5 text-left font-normal text-muted-foreground sm:px-5">
                      <span className="flex items-center gap-2">
                        {status && <span className={cn("h-2 w-2 shrink-0 rounded-full", STATUS_META[status].dotClass)} aria-hidden="true" />}
                        {label}
                      </span>
                    </th>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums">{select(metrics.library)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums sm:px-5">{select(metrics.filtered)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>
        </PageSection>

        <PageSection id="dnf" title="When do you give up?" description="Abandoned games with Finished Hours recorded, against the HowLongToBeat main story.">
          <StatStrip>
            <StatTile label="Abandoned" value={metrics.dnf.total} detail={`${formatPercent(dnfShare)} of games with a verdict`} />
            <StatTile label="Hours before giving up" value={formatHours(metrics.dnf.medianHours)} detail={`Median; average ${formatHours(metrics.dnf.averageHours)}`} />
            <StatTile label="How far through" value={formatPercent(metrics.dnf.medianPercent)} detail={`Median; average ${formatPercent(metrics.dnf.averagePercent)}`} />
            <StatTile label="Hours sunk" value={formatHours(metrics.dnf.hoursSunk, 0)} detail={`of ${formatHours(metrics.dnf.expectedHours, 0)} estimated`} />
          </StatStrip>
          {metrics.dnf.breakdown.length ? (
            <Panel as="ol" className="max-h-[26rem] space-y-4 overflow-y-auto p-4 sm:p-5">
              {metrics.dnf.breakdown.map((game) => (
                <li key={game.appId} data-app-id={game.appId} className="grid grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5">
                  <CoverThumb appId={game.appId} name={game.name} headerImageUrl={game.headerImageUrl} capsuleImageUrl={game.capsuleImageUrl} className="row-span-2 w-8 rounded" />
                  <button type="button" onClick={() => openDetails(game.appId)} className="-my-3 truncate py-3 text-left text-[15px] hover:underline fine:my-0 fine:py-0" title={game.name}>{game.name}</button>
                  <span className="font-mono text-[13px] tabular-nums text-muted-foreground">
                    {Math.round(game.percentThrough)}%<span className="ml-2 hidden sm:inline">{formatHours(Number(game.finishedHours))} of {formatHours(game.expected)}</span>
                  </span>
                  <Meter percent={game.percentThrough} barClassName="bg-status-abandoned" className="col-span-2 col-start-2" label={`${Math.round(game.percentThrough)}% through the main story`} />
                </li>
              ))}
            </Panel>
          ) : (
            <EmptyState title="No give-up data yet">Record Finished Hours for abandoned games to see how far you get.</EmptyState>
          )}
        </PageSection>
      </div>

      <LibraryInsights games={games} />
    </div>
  );
}
