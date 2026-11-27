import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, ExternalLink, ListPlus, ListX, Share2, ThumbsUp, Trophy } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { formatDate, formatHours, formatRelativeTime, minutesToHours } from "@/lib/format";
import { progressPercent, reviewDescription, reviewTone, steamLinks } from "@/lib/gameMath";
import { addToQueuePatch, moveInQueue, queueOf } from "@/lib/queue";
import { useCachedRequest } from "@/lib/remoteCache";
import { useGameStatusChange } from "@/hooks/useGameStatusChange";
import { displayName, useFavourites } from "@/hooks/useFavourites";
import { STATUSES, STATUS_META, getStatusMeta } from "@/lib/status";
import { cn, safeExternalUrl } from "@/lib/utils";
import { FinishedHoursInput } from "./FinishedHoursInput";
import { ProfileAvatar } from "./FriendsList";
import { ProgressBar } from "./ProgressBar";
import { ShareDialog } from "./ShareDialog";
import { useGameActions } from "./GameActions";

const NOTES_MAX = 2000;

const DECK_STYLES = {
  Verified: "border-status-completed/50 text-status-completed",
  Playable: "border-status-problem/50 text-status-problem",
  Unsupported: "border-status-abandoned/50 text-status-abandoned",
  Unknown: "border-border-strong text-muted-foreground",
};

function Section({ title, children, className }) {
  return (
    <section className={cn("space-y-3 border-t border-border pt-5", className)}>
      <h3 className="text-[15px] font-medium">{title}</h3>
      {children}
    </section>
  );
}

function Fact({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="mt-1 truncate font-mono text-[15px] font-medium tabular-nums">{children}</dd>
    </div>
  );
}

/** A labelled on/off switch with a 44px target. */
function Switch({ checked, onChange, label, hint, disabled = false }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={onChange}
      disabled={disabled}
      title={hint}
      className="group inline-flex min-h-11 items-center gap-2.5 text-sm text-muted-foreground hover:text-foreground disabled:cursor-default disabled:hover:text-muted-foreground"
    >
      {label}
      <span className={cn("relative h-6 w-10 shrink-0 rounded-full transition-colors duration-200", checked ? "bg-accent" : "bg-border-strong")} aria-hidden="true">
        <span className={cn("absolute left-[3px] top-[3px] h-[18px] w-[18px] rounded-full transition-transform duration-200 ease-out", checked ? "translate-x-4 bg-accent-foreground" : "bg-foreground")} />
      </span>
    </button>
  );
}

/** One row of a toggle list: the setting and a line on what it does, the switch at the right. */
function ToggleRow({ title, detail, checked, onChange, readOnly }) {
  return (
    <div className="flex min-h-14 items-center justify-between gap-4 border-b border-border py-1.5">
      <span className="min-w-0">
        <span className="block text-[15px]">{title}</span>
        <span className="block text-[13px] text-muted-foreground">{detail}</span>
      </span>
      {readOnly ? (
        <span className="text-sm text-muted-foreground">{checked ? "Yes" : "No"}</span>
      ) : (
        <Switch checked={checked} onChange={onChange} label={<span className="sr-only">{title}</span>} />
      )}
    </div>
  );
}

/** The statuses as buttons, each with its number key (the same 1 to 7 the library uses on a focused game). */
function StatusButtons({ status, onChange, readOnly }) {
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="group" aria-label="Status">
      {STATUSES.map((value, index) => {
        const meta = STATUS_META[value];
        const current = value === status;
        if (readOnly && !current) return null;
        return (
          <button
            key={value}
            type="button"
            aria-pressed={current}
            disabled={readOnly}
            onClick={(event) => !current && onChange(value, event.currentTarget.getBoundingClientRect())}
            className={cn(
              "flex h-12 items-center gap-2.5 rounded-xl border px-3.5 text-left text-sm transition-[border-color,background-color,color,transform] duration-150 active:scale-[0.98] disabled:cursor-default",
              current ? "border-[var(--c)] bg-[color-mix(in_srgb,var(--c)_12%,transparent)] text-foreground" : "border-border text-muted-foreground hover:border-border-strong hover:text-foreground"
            )}
            style={{ "--c": meta.hex }}
          >
            <span className={cn("h-2 w-2 shrink-0 rounded-full", meta.dotClass)} aria-hidden="true" />
            <span className="min-w-0 flex-1 leading-tight">{meta.label}</span>
            {!readOnly && <kbd className="hidden font-mono text-[13px] text-dim sm:inline">{index + 1}</kbd>}
          </button>
        );
      })}
    </div>
  );
}

/** Hours played against HowLongToBeat: the main story as the bar, extras and everything as the scale under it. */
function TimeToBeatSummary({ game }) {
  const played = minutesToHours(game.playtimeForeverMinutes ?? 0);
  const main = game.timeToBeatMainMinutes ? minutesToHours(game.timeToBeatMainMinutes) : null;
  const progress = progressPercent(game);
  const left = main == null ? null : Math.max(Math.round(main - played), 0);
  return (
    <div className="rounded-xl border border-border p-4 sm:p-5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-[13px] font-medium text-dim">{main == null ? "Hours played" : "Main story"}</h3>
        <span className="text-[13px] text-dim">HowLongToBeat</span>
      </div>
      <p className="mt-2.5 font-mono text-[34px] font-medium leading-none tracking-[-0.05em] tabular-nums">
        {played}h
        {main != null && (
          <span className="ml-2 font-sans text-base font-normal tracking-normal text-muted-foreground">
            of {main}h{left ? ` · ${left}h to go` : " · past the estimate"}
          </span>
        )}
      </p>
      {progress != null && (
        <ProgressBar percent={progress} className="mt-4 h-2" barClassName="bg-accent" label="Progress through the HowLongToBeat main story" />
      )}
      <dl className="mt-3 grid grid-cols-3 gap-2 font-mono text-[13px] text-muted-foreground">
        {[["Main", game.timeToBeatMainMinutes], ["Extras", game.timeToBeatMainExtrasMinutes], ["Everything", game.timeToBeatCompletionistMinutes]].map(([label, minutes]) => (
          <div key={label} className="flex flex-col gap-0.5 [&:nth-child(2)]:text-center [&:nth-child(3)]:text-right">
            <dt>{label}</dt>
            <dd className="tabular-nums text-foreground">{minutes == null ? "—" : `${minutesToHours(minutes)}h`}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function KeyArt({ game }) {
  const sources = [`https://cdn.cloudflare.steamstatic.com/steam/apps/${game.appId}/library_hero.jpg`, game.headerImageUrl].filter(Boolean);
  const [index, setIndex] = useState(0);
  return (
    <div className="relative h-44 shrink-0 overflow-hidden bg-card-2 sm:h-56">
      {index < sources.length && (
        <img src={sources[index]} alt="" onError={() => setIndex((current) => current + 1)} className="h-full w-full object-cover" />
      )}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,transparent_40%,hsl(var(--card))_100%)]" aria-hidden="true" />
    </div>
  );
}

function NotesEditor({ game, onUpdateGame, readOnly }) {
  const stored = game.notes ?? "";
  const [value, setValue] = useState(stored);
  useEffect(() => setValue(stored), [stored]);

  if (readOnly) {
    return stored
      ? (
        <div>
          <h3 className="mb-2 text-[15px] font-medium">Notes</h3>
          <p className="whitespace-pre-wrap break-words rounded-well border border-border px-3.5 py-3 text-[15px]">{stored}</p>
        </div>
      )
      : null;
  }

  const save = () => {
    const next = value.trim();
    if (next !== stored.trim()) onUpdateGame(game.appId, { notes: next });
  };

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-3">
        <label htmlFor={`notes-${game.appId}`} className="text-[15px] font-medium">Notes</label>
        <Switch
          checked={Boolean(game.notesPrivate)}
          onChange={() => onUpdateGame(game.appId, { notesPrivate: !game.notesPrivate })}
          label="Private"
          hint={game.notesPrivate ? "Only you can see these notes" : "Anyone viewing your library can see these notes"}
        />
      </div>
      <textarea
        id={`notes-${game.appId}`}
        value={value}
        maxLength={NOTES_MAX}
        rows={3}
        onChange={(event) => setValue(event.target.value)}
        onBlur={save}
        placeholder="Why you bought it, where you left off, who recommended it…"
        className="w-full resize-y rounded-well border border-border bg-abyss px-3.5 py-3 text-base leading-relaxed placeholder:text-dim sm:text-[15px]"
      />
      <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[13px] text-dim">
        <span>{value.length > NOTES_MAX * 0.8 && `${value.length}/${NOTES_MAX} · `}Saves when you click away</span>
      </div>
    </div>
  );
}

function QueueControls({ game, games, onUpdateGames, readOnly }) {
  const queue = queueOf(games);
  const index = queue.findIndex((item) => item.appId === game.appId);

  if (readOnly) {
    return index === -1 ? null : (
      <span className="text-sm">
        #{index + 1} <span className="text-muted-foreground">of {queue.length} in Up Next</span>
      </span>
    );
  }

  if (index === -1) {
    return (
      <Button variant="outline" size="sm" onClick={() => onUpdateGames([{ appId: game.appId, patch: addToQueuePatch(games) }])}>
        <ListPlus className="h-3.5 w-3.5" aria-hidden="true" />
        Add to Up Next
      </Button>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="text-sm">
        #{index + 1} <span className="text-muted-foreground">of {queue.length} in Up Next</span>
      </span>
      <div className="flex gap-1">
        <Button variant="ghost" size="icon" aria-label="Move earlier in queue" disabled={index === 0} onClick={() => onUpdateGames(moveInQueue(queue, index, index - 1))}>
          <ArrowUp className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" aria-label="Move later in queue" disabled={index === queue.length - 1} onClick={() => onUpdateGames(moveInQueue(queue, index, index + 1))}>
          <ArrowDown className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="sm" onClick={() => onUpdateGames([{ appId: game.appId, patch: { priority: 0 } }])}>
          <ListX className="h-3.5 w-3.5" aria-hidden="true" />
          Remove
        </Button>
      </div>
    </div>
  );
}

/** Public notes your favourites have left on this game. Hidden entirely when there are none. */
function FriendsNotes({ steamId, appId }) {
  const { favourites, isLoaded, version, find } = useFavourites(steamId);
  // Keyed on the favourites version so starring or renaming someone shows up straight away.
  const key = isLoaded && favourites.length ? `favourite-notes:${steamId}:${appId}:${version}` : null;
  const { data } = useCachedRequest(key, () => api.getFavouriteNotes(steamId, appId));
  if (!key || !data?.length) return null;

  return (
    <Section title="Friends' notes">
      <ul className="space-y-3">
        {data.map((note) => {
          const status = getStatusMeta(note.status);
          return (
            <li key={note.steamId} className="flex gap-3">
              <ProfileAvatar src={note.avatarUrl} className="h-8 w-8" />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                  <span className="font-medium text-foreground">{displayName(note, find(note.steamId))}</span>
                  <span className="flex items-center gap-1">
                    <span className={cn("h-1.5 w-1.5 rounded-full", status.dotClass)} aria-hidden="true" />
                    {status.label}
                  </span>
                  <span className="tabular-nums">{formatHours(note.playtimeForeverMinutes)}</span>
                </p>
                <p className="mt-1 whitespace-pre-wrap break-words rounded-well border border-border px-3 py-2 text-sm">{note.notes}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function StoreDetails({ appId }) {
  const { data, error, isLoading } = useCachedRequest(`details:${appId}`, () => api.getAppDetails(appId));

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading store details…</p>;
  if (error || !data) return <p className="text-sm text-muted-foreground">Store details aren't available right now.</p>;

  const modes = [data.isSingleplayer && "Single-player", data.isMultiplayer && "Multiplayer"].filter(Boolean);
  return (
    <div className="space-y-3">
      {data.shortDescription && <p className="text-sm leading-relaxed text-muted-foreground">{data.shortDescription}</p>}
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Fact label="Released">{data.releaseDate ?? "—"}</Fact>
        <Fact label="Developer">{data.developers?.join(", ") || "—"}</Fact>
        <Fact label="Metacritic">
          {data.metacriticScore == null ? "—" : safeExternalUrl(data.metacriticUrl)
            ? <a className="hover:underline" href={safeExternalUrl(data.metacriticUrl)} target="_blank" rel="noreferrer">{data.metacriticScore}</a>
            : data.metacriticScore}
        </Fact>
        <Fact label="Modes">{modes.join(", ") || "—"}</Fact>
        <Fact label="Steam Deck">
          <span className={cn("inline-block rounded-full border px-2 py-0.5 text-xs", DECK_STYLES[data.deckCompatibility] ?? DECK_STYLES.Unknown)}>
            {data.deckCompatibility ?? "Unknown"}
          </span>
        </Fact>
      </dl>
      {data.genres?.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Genres">
          {data.genres.map((genre) => (
            <li key={genre} className="rounded-full border border-border-strong px-2.5 py-0.5 text-xs text-muted-foreground">{genre}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Achievements({ steamId, appId }) {
  const { data, isLoading } = useCachedRequest(steamId ? `achievements:${steamId}:${appId}` : null, () => api.getAchievements(steamId, appId));

  if (isLoading) return <p className="text-sm text-muted-foreground">Loading achievements…</p>;
  if (!data?.available) return <p className="text-sm text-muted-foreground">{data?.reason ?? "Achievements couldn't be loaded."}</p>;
  return (
    <div className="space-y-1.5">
      <p className="flex items-center gap-2 text-sm tabular-nums">
        <Trophy className="h-4 w-4 text-status-problem" aria-hidden="true" />
        {data.unlocked} of {data.total} unlocked
        <span className="text-muted-foreground">({Math.round(data.percent ?? 0)}%)</span>
      </p>
      <ProgressBar percent={data.percent} barClassName="bg-status-problem" label="Achievements unlocked" />
    </div>
  );
}

function DetailsBody({ game }) {
  const { steamId, profileName, games, updateGame, updateGames, readOnly } = useGameActions();
  const [container, setContainer] = useState(null);
  const [isSharing, setIsSharing] = useState(false);
  const { handleStatusChange, statusChangePrompt } = useGameStatusChange(game, updateGame, { container });
  const progress = progressPercent(game);
  const description = reviewDescription(game);
  const estimates = [
    ["Main story", game.timeToBeatMainMinutes],
    ["Main + extras", game.timeToBeatMainExtrasMinutes],
    ["Completionist", game.timeToBeatCompletionistMinutes],
  ];

  const meta = [
    game.genres?.length ? game.genres.join(", ") : null,
    game.releaseYear ?? null,
    game.reviewScore != null ? `${Math.round(game.reviewScore)}% positive` : null,
  ].filter(Boolean);

  return (
    <div ref={setContainer} className="min-h-0 overflow-y-auto overscroll-contain">
      <KeyArt game={game} />
      <div className="space-y-6 px-4 pb-6 sm:px-7 sm:pb-8">
        <header className="-mt-6 space-y-3">
          <div className="relative">
            <DialogTitle className="font-display text-[28px] font-medium leading-[1.05] tracking-[-0.04em] [font-stretch:104%] sm:text-[34px]">{game.name}</DialogTitle>
            <DialogDescription className="mt-2 flex flex-wrap gap-x-3.5 gap-y-1 text-sm text-muted-foreground">
              {meta.map((item) => <span key={item}>{item}</span>)}
              {game.deckCompatibility === "Verified" && <span className="text-status-completed">Steam Deck verified</span>}
              {game.lastPlayedUtc && <span>Last played {formatRelativeTime(game.lastPlayedUtc)}</span>}
            </DialogDescription>
          </div>
        </header>

        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <h3 className="text-[13px] font-medium text-dim">{readOnly ? "Status (read-only)" : "Status"}</h3>
            {game.statusChangedUtc && <span className="text-[13px] text-dim">Since {formatDate(game.statusChangedUtc)}</span>}
          </div>
          <StatusButtons status={game.status} onChange={handleStatusChange} readOnly={readOnly} />
          {statusChangePrompt}
        </div>

        <TimeToBeatSummary game={game} />

        <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-border bg-border">
          <div className="bg-card p-3.5"><Fact label="Last two weeks">{game.playtimeTwoWeeksMinutes ? formatHours(game.playtimeTwoWeeksMinutes) : "—"}</Fact></div>
          <div className="bg-card p-3.5"><Fact label="Finished in">{game.finishedHours != null ? `${game.finishedHours}h` : "—"}</Fact></div>
          <div className="bg-card p-3.5"><Fact label="Up Next">{queueOf(games).findIndex((item) => item.appId === game.appId) + 1 || "—"}</Fact></div>
        </dl>

        <div className="flex flex-wrap items-center gap-2">
          <QueueControls game={game} games={games} onUpdateGames={updateGames} readOnly={readOnly} />
        </div>

        <div className="border-t border-border">
          <ToggleRow
            title="Played before on another platform"
            detail="A console or PC copy you already finished or played"
            checked={Boolean(game.playedBefore)}
            onChange={() => updateGame(game.appId, { playedBefore: !game.playedBefore })}
            readOnly={readOnly}
          />
          <ToggleRow
            title="Not interested"
            detail="Hides it from Play next suggestions"
            checked={Boolean(game.notInterested)}
            onChange={() => updateGame(game.appId, { notInterested: !game.notInterested })}
            readOnly={readOnly}
          />
          {!readOnly && (
            <div className="flex min-h-14 items-center justify-between gap-4 border-b border-border py-1.5">
              <span className="min-w-0">
                <span className="block text-[15px]">Finished in</span>
                <span className="block text-[13px] text-muted-foreground">Your hours when you finished, if Steam's differ</span>
              </span>
              <span className="w-24 shrink-0">
                <FinishedHoursInput game={game} onUpdateGame={updateGame} />
              </span>
            </div>
          )}
        </div>

        <NotesEditor game={game} onUpdateGame={updateGame} readOnly={readOnly} />

        {!readOnly && <FriendsNotes steamId={steamId} appId={game.appId} />}

        <Section title="Steam reviews">
          {game.reviewScore == null ? (
            <p className="text-sm text-muted-foreground">No review data yet.</p>
          ) : (
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[15px]">
              <span className={cn("font-medium", reviewTone(description))}>{description}</span>
              <span className="flex items-center gap-1 font-mono text-sm tabular-nums text-muted-foreground">
                <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                {game.reviewScore.toFixed(1)}% SteamDB rating
              </span>
              {game.reviewCount != null && <span className="text-sm text-muted-foreground">{game.reviewCount.toLocaleString()} reviews</span>}
            </p>
          )}
        </Section>

        <Section title="Achievements">
          <Achievements steamId={steamId} appId={game.appId} />
        </Section>

        <Section title="Store details">
          <StoreDetails appId={game.appId} />
        </Section>

        <div className="flex flex-col gap-2 border-t border-border pt-5 sm:flex-row sm:flex-wrap">
          {steamLinks(game).map((link) => (
            <Button key={link.label} variant="outline" asChild>
              <a href={link.href} target="_blank" rel="noreferrer">
                {link.label}
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </Button>
          ))}
          <Button onClick={() => setIsSharing(true)} className="sm:ml-auto">
            <Share2 className="h-4 w-4" aria-hidden="true" />
            Share this game
          </Button>
        </div>
      </div>
      <ShareDialog game={game} profileName={profileName} open={isSharing} onOpenChange={setIsSharing} />
    </div>
  );
}

export function GameDetailsDialog({ game, onOpenChange }) {
  return (
    <Dialog open={Boolean(game)} onOpenChange={onOpenChange}>
      <DialogContent
        // Escape should close the completion prompt first, not the whole panel.
        onEscapeKeyDown={(event) => {
          if (document.querySelector('[role="alertdialog"]')) event.preventDefault();
        }}
      >
        {game && <DetailsBody key={game.appId} game={game} />}
      </DialogContent>
    </Dialog>
  );
}
