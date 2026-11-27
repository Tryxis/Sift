import { useMemo, useState } from "react";
import { ArrowLeft, Eye, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { safeExternalUrl } from "@/lib/utils";
import { formatRelativeTime } from "@/lib/format";

/** The game the header shows: the one played most in the last two weeks, else the one played last, else the most played. */
export function leadGame(games) {
  const byRecent = (a, b) =>
    (b.playtimeTwoWeeksMinutes ?? 0) - (a.playtimeTwoWeeksMinutes ?? 0) ||
    Date.parse(b.lastPlayedUtc ?? 0) - Date.parse(a.lastPlayedUtc ?? 0);
  const playing = games.filter((game) => game.status === "Playing").sort(byRecent);
  if (playing.length) return { game: playing[0], isPlaying: true };
  const played = games.filter((game) => game.playtimeForeverMinutes > 0).sort(byRecent);
  return played.length ? { game: played[0], isPlaying: false } : null;
}

function KeyArt({ game }) {
  const sources = [
    `https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appId}/library_hero.jpg`,
    game.headerImageUrl,
  ].filter(Boolean);
  const [index, setIndex] = useState(0);
  if (index >= sources.length) return null;
  return (
    <img
      src={sources[index]}
      alt=""
      onError={() => setIndex((current) => current + 1)}
      className="absolute inset-0 h-full w-full animate-in fade-in-0 object-cover object-[center_35%] duration-1000"
    />
  );
}

/**
 * The library's header: the key art of the game being played, the owner's name and the library's
 * two actions (Open on Steam, Sync library). The words sit on the art's dark lower edge.
 */
export function ProfileSummary({ profile, games, onResync, isSyncing, readOnly = false, onGoHome, homeLabel = "My library", actions }) {
  const lead = useMemo(() => leadGame(games), [games]);
  const profileUrl = safeExternalUrl(profile.profileUrl);

  return (
    <section aria-labelledby="profile-name" className="relative isolate">
      <div className="relative h-[300px] overflow-hidden sm:h-[320px]">
        {lead && <KeyArt key={lead.game.appId} game={lead.game} />}
        <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_15%,hsl(var(--background)/0.85)_62%,hsl(var(--background))_100%)]" aria-hidden="true" />
      </div>
      <div className="enter absolute inset-x-4 bottom-5 flex flex-col gap-4 sm:bottom-7 lg:inset-x-10 lg:flex-row lg:items-end lg:gap-6">
        <div className="min-w-0">
          {lead && (
            <p className="inline-flex max-w-full items-center gap-2 rounded-lg bg-background px-2.5 py-1.5 text-[13px] font-medium">
              <span className={`h-2 w-2 shrink-0 rounded-full ${lead.isPlaying ? "bg-status-playing" : "bg-status-backlog"}`} aria-hidden="true" />
              <span className="truncate">{lead.isPlaying ? "Playing" : "Last played"} {lead.game.name}</span>
            </p>
          )}
          <h1 id="profile-name" className="mt-3 break-words font-display text-[32px] font-medium leading-[1.02] tracking-[-0.04em] [font-stretch:104%] sm:text-[44px]">
            {profile.personaName}
          </h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
            <span><strong className="font-medium text-foreground">{profile.gameCount.toLocaleString()} games</strong> · synced {formatRelativeTime(profile.lastSyncedUtc)}</span>
            {readOnly && (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-background px-2 py-0.5 text-[13px]" title="Only the owner can change this library">
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                Read-only
              </span>
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:ml-auto lg:flex-nowrap">
          {readOnly && onGoHome && (
            <Button variant="outline" size="sm" onClick={onGoHome} disabled={isSyncing}>
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              {homeLabel}
            </Button>
          )}
          {profileUrl && (
            <Button variant="outline" size="sm" asChild className="flex-1 sm:flex-none">
              <a href={profileUrl} target="_blank" rel="noreferrer">Open on Steam</a>
            </Button>
          )}
          <Button size="sm" onClick={onResync} disabled={isSyncing} className="flex-1 sm:flex-none">
            <RefreshCw className={`h-4 w-4 ${isSyncing ? "animate-spin" : ""}`} aria-hidden="true" />
            {isSyncing ? "Syncing…" : "Sync library"}
          </Button>
          {actions}
        </div>
      </div>
      {!profile.isLibraryVisible && (
        <p className="mx-4 rounded-card border border-border-strong bg-card px-4 py-3 text-sm text-muted-foreground lg:mx-10">
          This profile&apos;s game details are private, so Steam didn&apos;t return a library. The owner can
          change this under Steam &gt; Edit Profile &gt; Privacy Settings &gt; Game details.
        </p>
      )}
    </section>
  );
}
