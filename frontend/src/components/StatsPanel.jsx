import { useMemo } from "react";
import { STAT_STATUSES, STATUS_META, isFinished } from "@/lib/status";
import { hoursLeftToBeat, totalHours } from "@/lib/format";
import { cn } from "@/lib/utils";

function Stat({ title, value, unit, detail }) {
  return (
    <div className="bg-card p-3.5 sm:p-5">
      <p className="text-[13px] font-medium text-dim">{title}</p>
      <p className="mt-2.5 font-mono text-[22px] font-medium leading-none tracking-[-0.04em] tabular-nums sm:text-2xl">
        {value}
        {unit && <small className="text-base tracking-normal text-dim">{unit}</small>}
      </p>
      <p className="mt-2 hidden text-[13px] text-muted-foreground sm:block">{detail}</p>
    </div>
  );
}

/**
 * The library in four numbers: the status split as one bar with a clickable legend, hours played,
 * games finished and hours left to beat. Clicking a status in the legend filters by it.
 */
export function StatsPanel({ games, libraryCount, inViewCount, selectedStatuses, onToggleStatus, isScoped, className = "" }) {
  const stats = useMemo(() => {
    const counts = STAT_STATUSES.map((s) => ({ status: s, count: games.filter((g) => g.status === s).length }));
    const completed = games.filter(isFinished).length;
    const played = games.filter((g) => g.playtimeForeverMinutes > 0).length;
    return {
      counts,
      completed,
      unplayed: games.length - played,
      hours: totalHours(games),
      completionRate: games.length ? Math.round((completed / games.length) * 100) : 0,
      leftToBeat: hoursLeftToBeat(games),
    };
  }, [games]);

  const hasSelection = selectedStatuses.length > 0;
  const isHighlighted = (status) => !hasSelection || selectedStatuses.includes(status);
  const heading = isScoped
    ? `${games.length.toLocaleString()} of ${libraryCount.toLocaleString()} games match your filters`
    : `${games.length.toLocaleString()} games by status`;

  return (
    <section aria-label="Library stats" className={cn("grid grid-cols-3 gap-px overflow-hidden rounded-card border border-border bg-border lg:grid-cols-[1.7fr_1fr_1fr_1fr]", className)}>
      <div className="col-span-3 bg-card p-3.5 sm:p-5 lg:col-span-1">
        <p className="flex items-center gap-2 text-[13px] font-medium text-dim">
          {isScoped && <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />}
          {heading}
          {hasSelection && <span className="ml-auto font-mono tabular-nums text-muted-foreground">{inViewCount} in view</span>}
        </p>
        <div className="mt-3.5 flex h-2.5 gap-0.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          {stats.counts.filter((c) => c.count > 0).map(({ status, count }) => (
            <span key={status} className={cn("transition-opacity duration-200", STATUS_META[status].dotClass, !isHighlighted(status) && "opacity-20")} style={{ flex: count }} />
          ))}
        </div>
        <ul className="mt-3 flex flex-wrap gap-x-1 gap-y-0.5" aria-label="Filter by status">
          {stats.counts.map(({ status, count }) => {
            const selected = selectedStatuses.includes(status);
            return (
              <li key={status}>
                <button
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onToggleStatus(status)}
                  title={selected ? `Stop filtering by ${STATUS_META[status].label}` : `Show only ${STATUS_META[status].label}`}
                  className={cn(
                    "inline-flex h-11 items-center gap-1.5 rounded-md px-1.5 fine:h-8 text-[13px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
                    selected && "bg-muted text-foreground",
                    hasSelection && !isHighlighted(status) && "opacity-60"
                  )}
                >
                  <span className={cn("h-2 w-2 shrink-0 rounded-full", STATUS_META[status].dotClass)} aria-hidden="true" />
                  {STATUS_META[status].label}
                  <span className="font-mono font-medium tabular-nums text-foreground">{count}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <Stat title="Hours played" value={stats.hours.toLocaleString()} detail={`${stats.unplayed} games never launched`} />
      <Stat title="Finished" value={stats.completed} unit={`/${games.length}`} detail={`${stats.completionRate}% of the library`} />
      <Stat
        title="Left to beat"
        value={stats.leftToBeat.gameCount ? stats.leftToBeat.hours.toLocaleString() : "—"}
        unit={stats.leftToBeat.gameCount ? "h" : ""}
        detail={stats.leftToBeat.gameCount ? `Main stories of ${stats.leftToBeat.gameCount} unfinished games` : "No unfinished games with an estimate"}
      />
    </section>
  );
}
