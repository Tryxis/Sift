import { ThumbsUp } from "lucide-react";
import { GameCover } from "./GameCover";
import { StatusPicker } from "./StatusPicker";
import { useGameActions } from "./GameActions";
import { formatRelativeTime, minutesToHours } from "@/lib/format";
import { progressPercent } from "@/lib/gameMath";
import { getStatusMeta } from "@/lib/status";
import { useGameStatusChange } from "@/hooks/useGameStatusChange";
import { cn } from "@/lib/utils";

/**
 * A game as its cover. The status shows on the cover only when it isn't Backlog (most of a library is
 * backlog, so labelling every cover is noise); the bar along the foot is the hours against the main story.
 * Click or Enter opens the details; the dot beside the hours changes the status in place.
 */
export function GameCard({ game, onUpdateGame, isNew = false, queuePosition = null }) {
  const { openDetails } = useGameActions();
  const { handleStatusChange, statusChangePrompt } = useGameStatusChange(game, onUpdateGame);
  const status = getStatusMeta(game.status);
  const progress = progressPercent(game);
  const hours = game.playtimeForeverMinutes ? `${minutesToHours(game.playtimeForeverMinutes)}h played` : "Never launched";
  const shortHours = game.playtimeForeverMinutes ? `${minutesToHours(game.playtimeForeverMinutes)}h` : "Unplayed";
  const review = game.reviewScore == null ? null : Math.round(game.reviewScore);

  return (
    <div className="min-w-0">
      <button
        type="button"
        onClick={() => openDetails(game.appId)}
        aria-label={`${game.name}: ${status.label}, ${hours}. Open details`}
        title={game.lastPlayedUtc ? `Last played ${formatRelativeTime(game.lastPlayedUtc)}` : undefined}
        className="zoom-on-hover group relative block w-full overflow-hidden rounded-xl bg-card text-left shadow-[inset_0_0_0_1px_hsl(var(--foreground)/0.05)] transition-[transform,box-shadow] duration-200 ease-out [@media(hover:hover)]:hover:-translate-y-0.5 [@media(hover:hover)]:hover:shadow-[0_18px_40px_-18px_#000,inset_0_0_0_1px_hsl(var(--border-strong))]"
      >
        <GameCover
          appId={game.appId}
          name={game.name}
          src={`https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appId}/library_600x900.jpg`}
          fallbackSrc={game.headerImageUrl}
          shape="portrait"
          className="rounded-none border-0"
        />
        <span className="absolute left-2 top-2 z-10 flex flex-col items-start gap-1">
          {game.status !== "Backlog" && (
            <span className="inline-flex h-[26px] items-center gap-1.5 rounded-[7px] bg-background pl-2 pr-2.5 text-[13px] font-medium">
              <span className={cn("h-1.5 w-1.5 rounded-full", status.dotClass)} aria-hidden="true" />
              {status.label}
            </span>
          )}
          {isNew && <span className="inline-flex h-[26px] items-center rounded-[7px] bg-accent px-2.5 text-[13px] font-medium text-accent-foreground">New</span>}
          {queuePosition && <span className="inline-flex h-[26px] items-center rounded-[7px] bg-background px-2.5 text-[13px]">Up next #{queuePosition}</span>}
        </span>
        {progress != null && (
          <span className="absolute inset-x-0 bottom-0 z-10 h-1 bg-background/80" aria-hidden="true">
            <span className={cn("block h-full", status.dotClass)} style={{ width: `${Math.min(progress, 100)}%` }} />
          </span>
        )}
      </button>
      <h3 className="mt-3 truncate text-[15px] font-medium leading-tight tracking-[-0.01em]" title={game.name}>
        {game.name}
      </h3>
      <div className="mt-0.5 flex min-w-0 items-center gap-2.5 font-mono text-[13px] text-muted-foreground">
        <span className="truncate tabular-nums"><span className="sm:hidden">{shortHours}</span><span className="hidden sm:inline">{hours}</span></span>
        {review != null && (
          <span
            className="flex shrink-0 items-center gap-1 tabular-nums"
            title={`Review score ${game.reviewScore.toFixed(1)}% from ${game.reviewCount?.toLocaleString() ?? "?"} Steam reviews`}
          >
            <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sr-only">Steam reviews </span>
            {review}%
          </span>
        )}
        <span className="ml-auto flex shrink-0">
          <StatusPicker variant="dot" status={game.status} onChange={handleStatusChange} gameName={game.name} />
        </span>
      </div>
      {statusChangePrompt}
    </div>
  );
}
