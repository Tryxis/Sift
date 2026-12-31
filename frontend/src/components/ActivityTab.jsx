import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { CoverThumb, EmptyState, Meter, PageSection, Panel, StatStrip, StatTile } from "@/components/ui/page";
import { compactAgo, formatHours, formatRelativeTime, minutesToHours } from "@/lib/format";
import { daysSince, progressPercent } from "@/lib/gameMath";
import { getStatusMeta } from "@/lib/status";
import { cn } from "@/lib/utils";
import { useGameActions } from "./GameActions";

const STALLED_AFTER_DAYS = 60;
const QUIET_AFTER_DAYS = 90;

/** The periods the timeline groups sessions into, newest first. */
const PERIODS = [
  ["This week", 7],
  ["This month", 31],
  ["This year", 365],
  ["Longer ago", Infinity],
];

function GameLine({ game, detail, className }) {
  const { openDetails } = useGameActions();
  const status = getStatusMeta(game.status);
  return (
    <button type="button" onClick={() => openDetails(game.appId)} className={cn("grid min-w-0 grid-cols-[36px_minmax(0,1fr)] items-center gap-3 text-left", className)}>
      <CoverThumb appId={game.appId} name={game.name} headerImageUrl={game.headerImageUrl} capsuleImageUrl={game.capsuleImageUrl} className="w-9 rounded" />
      <span className="block min-w-0">
        <span className="line-clamp-2 text-[15px] leading-snug hover:underline">{game.name}</span>
        <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
          <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", status.dotClass)} aria-hidden="true" />
          <span className="truncate">{detail ?? status.label}</span>
        </span>
      </span>
    </button>
  );
}

export function ActivityTab({ games }) {
  const { updateGame, readOnly } = useGameActions();

  const activity = useMemo(() => {
    const recent = games.filter((game) => game.playtimeTwoWeeksMinutes > 0).sort((a, b) => b.playtimeTwoWeeksMinutes - a.playtimeTwoWeeksMinutes);
    const byLastPlayed = games.filter((game) => game.lastPlayedUtc).sort((a, b) => Date.parse(b.lastPlayedUtc) - Date.parse(a.lastPlayedUtc));
    const stalled = games
      .filter((game) => game.status === "Playing" && (daysSince(game.lastPlayedUtc) ?? Infinity) >= STALLED_AFTER_DAYS)
      .sort((a, b) => (daysSince(b.lastPlayedUtc) ?? Number.MAX_SAFE_INTEGER) - (daysSince(a.lastPlayedUtc) ?? Number.MAX_SAFE_INTEGER));
    // Backlog games already well into their main story that nobody has touched for a while.
    const quiet = games
      .filter((game) => game.status === "Backlog" && (daysSince(game.lastPlayedUtc) ?? 0) >= QUIET_AFTER_DAYS)
      .map((game) => ({ game, progress: progressPercent(game) }))
      .filter(({ progress }) => progress != null && progress >= 33 && progress < 100)
      .sort((a, b) => b.progress - a.progress)
      .slice(0, 6);
    const timeline = byLastPlayed.slice(0, 16);
    const groups = [];
    for (const game of timeline) {
      const days = daysSince(game.lastPlayedUtc);
      const [label] = PERIODS.find(([, limit]) => days < limit);
      const group = groups.find((item) => item.label === label) ?? groups[groups.push({ label, games: [] }) - 1];
      group.games.push(game);
    }
    return {
      recent,
      recentMinutes: recent.reduce((sum, game) => sum + game.playtimeTwoWeeksMinutes, 0),
      playedThisMonth: byLastPlayed.filter((game) => daysSince(game.lastPlayedUtc) <= 30).length,
      lastPlayed: byLastPlayed[0] ?? null,
      groups,
      stalled,
      quiet,
    };
  }, [games]);

  const topRecent = activity.recent[0]?.playtimeTwoWeeksMinutes ?? 1;

  return (
    <div className="space-y-14">
      <StatStrip className="lg:grid-cols-4">
        <StatTile label="Last two weeks" value={minutesToHours(activity.recentMinutes)} unit="h" detail={`Across ${activity.recent.length} ${activity.recent.length === 1 ? "game" : "games"}`} />
        <StatTile label="Played in 30 days" value={activity.playedThisMonth} detail="Games launched" />
        <StatTile
          label="Last session"
          value={activity.lastPlayed ? compactAgo(activity.lastPlayed.lastPlayedUtc)[0] : "Never"}
          unit={activity.lastPlayed ? compactAgo(activity.lastPlayed.lastPlayedUtc)[1] : undefined}
          detail={activity.lastPlayed?.name}
        />
        <StatTile label="Stalled" value={activity.stalled.length} detail={`Playing, idle ${STALLED_AFTER_DAYS}+ days`} tone={activity.stalled.length ? "bg-status-problem" : undefined} />
      </StatStrip>

      <div className="grid grid-cols-1 gap-14 xl:grid-cols-2 xl:gap-8">
        <PageSection id="two-weeks" title="Last two weeks" description="Hours per game over the past 14 days, from Steam.">
          {activity.recent.length ? (
            <Panel as="ol" className="space-y-4 p-4 sm:p-5">
              {activity.recent.map((game) => (
                <li key={game.appId} data-app-id={game.appId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2">
                  <GameLine game={game} />
                  <span className="font-mono text-[15px] tabular-nums">{minutesToHours(game.playtimeTwoWeeksMinutes)}h</span>
                  <Meter percent={(game.playtimeTwoWeeksMinutes / topRecent) * 100} className="col-span-2 ml-12" />
                </li>
              ))}
            </Panel>
          ) : (
            <EmptyState title="Nothing played in the last two weeks">Steam reports two-week hours after each sync.</EmptyState>
          )}
        </PageSection>

        <PageSection id="recent" title="Recently played" description="The last games you launched, by when.">
          {activity.groups.length ? (
            <Panel className="p-4 sm:p-5">
              {activity.groups.map((group) => (
                <div key={group.label} className="relative border-l border-border pb-5 pl-5 last:pb-0">
                  <span className="absolute -left-[5px] top-1 h-[9px] w-[9px] rounded-full border border-border-strong bg-background" aria-hidden="true" />
                  <h3 className="text-[13px] font-medium text-dim">{group.label}</h3>
                  <ol className="mt-3 space-y-3">
                    {group.games.map((game) => (
                      <li key={game.appId} data-app-id={game.appId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
                        <GameLine game={game} detail={formatHours(game.playtimeForeverMinutes)} />
                        <span className="text-[13px] text-muted-foreground">{formatRelativeTime(game.lastPlayedUtc)}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </Panel>
          ) : (
            <EmptyState title="No play history yet">Games show here once Steam has a last-played date for them.</EmptyState>
          )}
        </PageSection>
      </div>

      <PageSection
        id="stalled"
        title="Stalled"
        description={`Marked Playing, but not launched for ${STALLED_AFTER_DAYS}+ days. Put each back in the backlog, or call it.`}
      >
        {activity.stalled.length ? (
          <Panel as="ul" className="divide-y divide-border">
            {activity.stalled.map((game) => {
              const progress = progressPercent(game);
              return (
                <li key={game.appId} data-app-id={game.appId} className="grid gap-3 px-4 py-3.5 sm:grid-cols-[minmax(0,1fr)_120px_auto] sm:items-center xl:grid-cols-[minmax(0,1fr)_180px_auto] sm:gap-6 sm:px-5">
                  <GameLine game={game} detail={game.lastPlayedUtc ? `Last played ${formatRelativeTime(game.lastPlayedUtc)}` : "Never launched"} />
                  <span className="grid gap-1.5">
                    <span className="flex justify-between font-mono text-[13px] tabular-nums text-muted-foreground">
                      <span>{minutesToHours(game.playtimeForeverMinutes)}h</span>
                      <span>{progress == null ? "No estimate" : `${Math.round(Math.min(progress, 999))}%`}</span>
                    </span>
                    <Meter percent={progress ?? 0} label={progress == null ? undefined : `${Math.round(progress)}% of the main story`} />
                  </span>
                  {!readOnly && (
                    <span className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => updateGame(game.appId, { status: "Backlog" })}>
                        Back to backlog
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        title={game.finishedHours == null ? "Also records current Steam hours as Finished Hours" : undefined}
                        onClick={() =>
                          updateGame(game.appId, {
                            status: "Abandoned",
                            ...(game.finishedHours == null && { finishedHours: Number((game.playtimeForeverMinutes / 60).toFixed(2)) }),
                          })
                        }
                      >
                        Abandon
                      </Button>
                    </span>
                  )}
                </li>
              );
            })}
          </Panel>
        ) : (
          <EmptyState title="Nothing stalled">Everything marked Playing has been played in the last {STALLED_AFTER_DAYS} days.</EmptyState>
        )}
      </PageSection>

      {activity.quiet.length > 0 && (
        <PageSection
          id="quiet"
          title="Nearly there, gone quiet"
          description={`Backlog games you're a third or more through, untouched for ${QUIET_AFTER_DAYS}+ days. The quickest finishes you already own.`}
        >
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {activity.quiet.map(({ game, progress }) => {
              const left = Math.max(Math.round(minutesToHours(game.timeToBeatMainMinutes) - minutesToHours(game.playtimeForeverMinutes)), 0);
              return (
                <Panel as="li" key={game.appId} data-app-id={game.appId} className="grid gap-3 p-4">
                  <GameLine game={game} detail={`Last played ${formatRelativeTime(game.lastPlayedUtc)}`} />
                  <Meter percent={progress} label={`${Math.round(progress)}% of the main story`} />
                  <p className="flex justify-between font-mono text-[13px] tabular-nums text-muted-foreground">
                    <span>{Math.round(progress)}% through</span>
                    <span className="text-foreground">{left}h to go</span>
                  </p>
                  {!readOnly && (
                    <Button variant="outline" size="sm" className="justify-self-start" onClick={() => updateGame(game.appId, { status: "Playing" })}>
                      Pick it back up
                    </Button>
                  )}
                </Panel>
              );
            })}
          </ul>
        </PageSection>
      )}
    </div>
  );
}
