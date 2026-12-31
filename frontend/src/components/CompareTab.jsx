import { useEffect, useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { CoverThumb, EmptyState, PageSection, Panel, StatStrip, StatTile } from "@/components/ui/page";
import { displayName, useFavourites } from "@/hooks/useFavourites";
import { useSessionContext } from "@/hooks/useSession";
import { Button } from "@/components/ui/button";
import { api, isGuestMode } from "@/lib/api";
import { minutesToHours, totalHours } from "@/lib/format";
import { recordRecentProfile } from "@/lib/recentProfiles";
import { cachedRequest } from "@/lib/remoteCache";
import { getStatusMeta, isCountable, isFinished } from "@/lib/status";
import { cn } from "@/lib/utils";
import { FavouriteButton, FriendsList, ProfileAvatar } from "./FriendsList";
import { ProfileSearch } from "./ProfileSearch";
import { useGameActions } from "./GameActions";

const LAST_COMPARED_KEY = (steamId) => `sift:compare:${steamId}`;
const LOVED_MINUTES = 10 * 60;
const GRID_SHOWN = 12;

// A sample profile the guest demo answers itself, so a guest can see a comparison straight away.
const SAMPLE_PROFILE = "76561198000000777";

/** ?compare=<profile> opens that comparison (a shareable link); otherwise the last one you made here. */
function readInitialCompare(steamId) {
  try {
    return new URLSearchParams(window.location.search).get("compare") || localStorage.getItem(LAST_COMPARED_KEY(steamId));
  } catch {
    return null;
  }
}

function writeCompareToUrl(identifier) {
  try {
    const url = new URL(window.location.href);
    if (identifier) url.searchParams.set("compare", identifier);
    else url.searchParams.delete("compare");
    window.history.replaceState(null, "", url);
  } catch {
    /* not essential */
  }
}

/** A game you both own, as its cover: your status on the cover, their hours under the name. */
function SharedCover({ mine, theirs, note }) {
  const { openDetails } = useGameActions();
  const status = getStatusMeta(mine.status);
  return (
    <li className="min-w-0" data-app-id={mine.appId}>
      <button type="button" onClick={() => openDetails(mine.appId)} className="zoom-on-hover group block w-full text-left" aria-label={`${mine.name}. Open details`}>
        <span className="relative block overflow-hidden rounded-xl">
          <CoverThumb appId={mine.appId} name={mine.name} headerImageUrl={mine.headerImageUrl} capsuleImageUrl={mine.capsuleImageUrl} className="rounded-xl" />
          <span className="absolute left-2 top-2 inline-flex items-center gap-1.5 rounded-md bg-background px-2 py-0.5 text-[13px] font-medium">
            <span className={cn("h-1.5 w-1.5 rounded-full", status.dotClass)} aria-hidden="true" />
            You: {status.label}
          </span>
        </span>
        <span className="mt-2.5 block truncate text-[15px] font-medium group-hover:underline" title={mine.name}>{mine.name}</span>
        <span className="block font-mono text-[13px] tabular-nums text-muted-foreground">{note ?? `${minutesToHours(theirs.playtimeForeverMinutes)}h for them`}</span>
      </button>
    </li>
  );
}

function CoverGrid({ items, empty, render }) {
  const [showAll, setShowAll] = useState(false);
  if (!items.length) return <EmptyState title={empty} />;
  const shown = showAll ? items : items.slice(0, GRID_SHOWN);
  return (
    <>
      <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">{shown.map(render)}</ul>
      {items.length > GRID_SHOWN && (
        <button type="button" onClick={() => setShowAll((value) => !value)} className="inline-flex min-h-11 items-center text-[15px] text-muted-foreground underline underline-offset-4 hover:text-foreground">
          {showAll ? "Show fewer" : `Show all ${items.length}`}
        </button>
      )}
    </>
  );
}

/** Two people side by side, and one bar of how far their libraries overlap. */
function VersusHeader({ me, them, themName, alias, comparison, ownerSteamId }) {
  const onlyMine = comparison.myCount - comparison.common.length;
  const total = onlyMine + comparison.common.length + comparison.onlyTheirs.length || 1;
  const side = (name, detail, avatar, align) => (
    <div className={cn("flex min-w-0 flex-1 items-center gap-3 sm:flex-none", align === "right" && "sm:flex-row-reverse sm:text-right")}>
      <ProfileAvatar src={avatar} className="h-12 w-12" />
      <div className="min-w-0">
        <p className="truncate text-[17px] font-medium">{name}</p>
        <p className="truncate text-[13px] text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
  return (
    <Panel className="p-4 sm:p-6">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-center sm:gap-6">
        {side(me.personaName, `${comparison.myCount.toLocaleString()} games · ${comparison.myHours.toLocaleString()}h`, me.avatarUrl)}
        <span className="hidden text-[13px] font-medium text-dim sm:block">and</span>
        <div className="flex min-w-0 items-center gap-2 sm:justify-end">
          {side(themName, `${alias ? `${them.personaName} · ` : ""}${comparison.theirCount.toLocaleString()} games · ${comparison.theirHours.toLocaleString()}h`, them.avatarUrl, "right")}
          <FavouriteButton ownerSteamId={ownerSteamId} profile={them} size="icon" />
        </div>
      </div>
      <div className="mt-6" aria-label={`${onlyMine} games only you own, ${comparison.common.length} you both own, ${comparison.onlyTheirs.length} only they own`} role="img">
        <div className="flex h-3 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
          <span className="bg-status-playing" style={{ flex: onlyMine }} />
          <span className="bg-foreground" style={{ flex: comparison.common.length }} />
          <span className="bg-status-completed-before" style={{ flex: comparison.onlyTheirs.length }} />
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2 text-[13px] text-muted-foreground" aria-hidden="true">
          <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-status-playing" />Only you <b className="font-mono font-medium text-foreground">{onlyMine}</b></span>
          <span className="flex items-center justify-center gap-1.5"><i className="h-2 w-2 rounded-full bg-foreground" />Both <b className="font-mono font-medium text-foreground">{comparison.common.length}</b></span>
          <span className="flex items-center justify-end gap-1.5"><i className="h-2 w-2 rounded-full bg-status-completed-before" />Only them <b className="font-mono font-medium text-foreground">{comparison.onlyTheirs.length}</b></span>
        </div>
      </div>
      <p className="sr-only">{Math.round((comparison.common.length / total) * 100)}% of the games between you are in both libraries.</p>
    </Panel>
  );
}

export function CompareTab({ profile, games, onOpenProfile }) {
  // Favourites and recents belong to whoever is signed in, whichever library they're viewing.
  const ownerSteamId = useSessionContext()?.steamId;
  const { find } = useFavourites(ownerSteamId);
  const { openDetails } = useGameActions();
  const [identifier, setIdentifier] = useState(() => readInitialCompare(profile.steamId));
  useEffect(() => {
    if (identifier) writeCompareToUrl(identifier);
    return () => writeCompareToUrl(null);
  }, [identifier]);
  const [state, setState] = useState({ friend: null, error: null, isLoading: false });

  useEffect(() => {
    if (!identifier) return undefined;
    let cancelled = false;
    setState({ friend: null, error: null, isLoading: true });
    // Syncing pulls their current library from Steam; it needs public game details.
    cachedRequest(`compare:${identifier}`, () => api.syncProfile(identifier))
      .then((friend) => {
        if (cancelled) return;
        setState({ friend, error: null, isLoading: false });
        recordRecentProfile(ownerSteamId, friend.profile);
        try {
          localStorage.setItem(LAST_COMPARED_KEY(profile.steamId), identifier);
        } catch {
          /* not essential */
        }
      })
      .catch((error) => !cancelled && setState({ friend: null, error, isLoading: false }));
    return () => {
      cancelled = true;
    };
  }, [identifier, profile.steamId, ownerSteamId]);

  const comparison = useMemo(() => {
    const friend = state.friend;
    if (!friend) return null;
    const friendGames = friend.games.filter(isCountable);
    const theirs = new Map(friendGames.map((game) => [game.appId, game]));
    const mine = new Set(games.map((game) => game.appId));
    const common = games.filter((game) => theirs.has(game.appId)).map((game) => ({ mine: game, theirs: theirs.get(game.appId) }));
    const usesSift = friendGames.some((game) => game.status !== "Backlog");
    const mostPlayed = common
      .filter(({ mine: m, theirs: t }) => m.playtimeForeverMinutes > 0 && t.playtimeForeverMinutes > 0)
      .sort((a, b) => b.mine.playtimeForeverMinutes + b.theirs.playtimeForeverMinutes - (a.mine.playtimeForeverMinutes + a.theirs.playtimeForeverMinutes))
      .slice(0, 12);
    return {
      friend,
      common,
      mostPlayed,
      mostPlayedMax: Math.max(1, ...mostPlayed.flatMap(({ mine: m, theirs: t }) => [m.playtimeForeverMinutes, t.playtimeForeverMinutes])),
      onlyTheirs: friendGames.filter((game) => !mine.has(game.appId)).sort((a, b) => b.playtimeForeverMinutes - a.playtimeForeverMinutes),
      myCount: games.length,
      myHours: totalHours(games),
      theirCount: friendGames.length,
      theirHours: totalHours(friendGames),
      bothPlayed: common.filter(({ mine: m, theirs: t }) => m.playtimeForeverMinutes > 0 && t.playtimeForeverMinutes > 0).length,
      lovedUnstarted: common
        .filter(({ mine: m, theirs: t }) => m.playtimeForeverMinutes === 0 && (t.playtimeForeverMinutes >= LOVED_MINUTES || isFinished(t)))
        .sort((a, b) => b.theirs.playtimeForeverMinutes - a.theirs.playtimeForeverMinutes),
      usesSift,
      theyFinished: usesSift ? common.filter(({ mine: m, theirs: t }) => isFinished(t) && !isFinished(m)) : [],
    };
  }, [state.friend, games]);

  const isSelf = comparison?.friend.profile.steamId === profile.steamId;
  const favourite = comparison ? find(comparison.friend.profile.steamId) : null;
  const themName = comparison ? displayName(comparison.friend.profile, favourite) : "";

  return (
    <div className="space-y-12">
      <PageSection
        id="compare"
        title="Compare with a friend"
        description="What you both own, what they rate that you haven't started, and where your hours overlap."
      >
        <ProfileSearch onSubmit={setIdentifier} isBusy={state.isLoading} className="max-w-xl" label="Their Steam profile" placeholder="Profile link, custom URL or SteamID64" buttonLabel="Compare" />
        <FriendsList ownerSteamId={ownerSteamId} activeSteamId={state.friend?.profile.steamId} onCompare={setIdentifier} onOpen={onOpenProfile} />
        {state.isLoading && <Panel className="p-5 text-[15px] text-muted-foreground" role="status">Fetching their library from Steam…</Panel>}
        {state.error && (
          <p className="rounded-card border border-status-problem/40 bg-status-problem/10 p-4 text-[15px]">Couldn&apos;t compare: {state.error.message}</p>
        )}
        {comparison && isSelf && <EmptyState title="That's your own profile">Try a friend's instead.</EmptyState>}
        {!identifier && !state.isLoading && (
          <EmptyState
            title="Pick someone to compare with"
            art={
              <span className="flex -space-x-3" aria-hidden="true">
                <span className="h-11 w-11 rounded-full border-2 border-card bg-status-playing" />
                <span className="h-11 w-11 rounded-full border-2 border-card bg-status-completed-before" />
              </span>
            }
            action={isGuestMode() ? <Button variant="outline" onClick={() => setIdentifier(SAMPLE_PROFILE)}>Try a sample profile</Button> : null}
          >
            Paste their Steam profile link above. Their game details need to be public on Steam; nothing in their library changes.
          </EmptyState>
        )}
      </PageSection>

      {comparison && !isSelf && (
        <>
          <div className="space-y-4">
            <VersusHeader me={profile} them={comparison.friend.profile} themName={themName} alias={favourite?.alias} comparison={comparison} ownerSteamId={ownerSteamId} />
            {!comparison.friend.profile.isLibraryVisible && <EmptyState title="Their game details are private">Steam returns no library until they make it public.</EmptyState>}
            <StatStrip className="lg:grid-cols-4">
              <StatTile label="In common" value={comparison.common.length} detail={`${Math.round((comparison.common.length / Math.max(games.length, 1)) * 100)}% of your library`} />
              <StatTile label="Both played" value={comparison.bothPlayed} detail="Games you've each launched" />
              <StatTile label="Only they own" value={comparison.onlyTheirs.length} detail="Ideas for your wishlist" />
              <StatTile label="They rate, you haven't started" value={comparison.lovedUnstarted.length} detail="10h+ or finished by them" tone={comparison.lovedUnstarted.length ? "bg-accent" : undefined} />
            </StatStrip>
          </div>

          <PageSection
            id="loved"
            title="They rate it, you haven't started"
            description={`Games you both own where ${themName} put in 10h+ or finished it, and you've never launched it.`}
          >
            <CoverGrid
              items={comparison.lovedUnstarted}
              empty="Nothing here: you've started everything they've sunk time into."
              render={({ mine, theirs }) => (
                <SharedCover key={mine.appId} mine={mine} theirs={theirs} note={`${isFinished(theirs) ? "Finished, " : ""}${minutesToHours(theirs.playtimeForeverMinutes)}h for them`} />
              )}
            />
          </PageSection>

          <div className="grid grid-cols-1 gap-12 xl:grid-cols-2 xl:gap-8">
            <PageSection id="common" title="Most played in common" description="Games you've both spent time in.">
              {comparison.mostPlayed.length ? (
                <Panel className="p-4 sm:p-5">
                  <div className="mb-4 flex gap-4 text-[13px] text-muted-foreground" aria-hidden="true">
                    <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-status-playing" />You</span>
                    <span className="flex items-center gap-1.5"><i className="h-2 w-2 rounded-full bg-status-completed-before" />{themName}</span>
                  </div>
                  <ol className="space-y-4">
                    {comparison.mostPlayed.map(({ mine, theirs }) => (
                      <li key={mine.appId} data-app-id={mine.appId} className="grid grid-cols-[36px_minmax(0,1fr)] gap-x-3">
                        <CoverThumb appId={mine.appId} name={mine.name} headerImageUrl={mine.headerImageUrl} capsuleImageUrl={mine.capsuleImageUrl} className="row-span-3 w-9 rounded" />
                        <button type="button" onClick={() => openDetails(mine.appId)} className="-my-2.5 truncate py-2.5 text-left text-[15px] hover:underline fine:my-0 fine:py-0">{mine.name}</button>
                        {[[mine.playtimeForeverMinutes, "bg-status-playing", "You"], [theirs.playtimeForeverMinutes, "bg-status-completed-before", themName]].map(([minutes, colour, who]) => (
                          <span key={who} className="mt-1.5 grid grid-cols-[minmax(0,1fr)_56px] items-center gap-2.5">
                            <span className="h-1.5 overflow-hidden rounded-full bg-border" role="img" aria-label={`${who}: ${minutesToHours(minutes)} hours`}>
                              <span className={cn("block h-full rounded-full", colour)} style={{ width: `${(minutes / comparison.mostPlayedMax) * 100}%` }} />
                            </span>
                            <span className="text-right font-mono text-[13px] tabular-nums text-muted-foreground">{minutesToHours(minutes)}h</span>
                          </span>
                        ))}
                      </li>
                    ))}
                  </ol>
                </Panel>
              ) : (
                <EmptyState title="Nothing played in common yet">You haven't both played any of the same games.</EmptyState>
              )}
            </PageSection>

            <PageSection id="only-theirs" title="Only they own" description="Their most played games that aren't in your library.">
              {comparison.onlyTheirs.length ? (
                <Panel as="ol" className="max-h-[36rem] divide-y divide-border overflow-y-auto">
                  {comparison.onlyTheirs.slice(0, 40).map((game) => (
                    <li key={game.appId}>
                      <a href={`https://store.steampowered.com/app/${game.appId}`} target="_blank" rel="noreferrer" className="grid min-h-14 grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2 hover:bg-card-2 sm:px-5">
                        <CoverThumb appId={game.appId} name={game.name} headerImageUrl={game.headerImageUrl} capsuleImageUrl={game.capsuleImageUrl} className="w-8 rounded" />
                        <span className="flex min-w-0 items-center gap-1.5 text-[15px]">
                          <span className="truncate">{game.name}</span>
                          <ExternalLink className="h-3.5 w-3.5 shrink-0 text-dim" aria-hidden="true" />
                          <span className="sr-only">(Steam store, opens in a new tab)</span>
                        </span>
                        <span className="font-mono text-[13px] tabular-nums text-muted-foreground">{game.playtimeForeverMinutes ? `${minutesToHours(game.playtimeForeverMinutes)}h` : "Unplayed"}</span>
                      </a>
                    </li>
                  ))}
                </Panel>
              ) : (
                <EmptyState title="You own everything they do" />
              )}
            </PageSection>
          </div>

          {comparison.usesSift && (
            <PageSection id="they-finished" title="They finished, you haven't" description={`From ${themName}'s Sift statuses.`}>
              <CoverGrid
                items={comparison.theyFinished}
                empty="Nothing they've finished is unfinished for you."
                render={({ mine, theirs }) => <SharedCover key={mine.appId} mine={mine} theirs={theirs} />}
              />
            </PageSection>
          )}
        </>
      )}
    </div>
  );
}
