import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Plus, Search, X } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { CoverThumb, Segmented } from "@/components/ui/page";
import { formatHours } from "@/lib/format";
import { coverUrls, drawTopGamesCard, loadFirstImage } from "@/lib/shareCard";
import { cn } from "@/lib/utils";
import { useGameActions } from "./GameActions";
import { SharePanel, ShareToggles, useShareSettings } from "./ShareDialog";

const SETTINGS_KEY = "sift:share-top";
const COUNTS = [5, 10];
const MAX_SLOTS = Math.max(...COUNTS);
const MAX_RESULTS = 8;

const OPTIONS = [
  ["hours", "Hours played"],
  ["stats", "Year totals"],
  ["profile", "My Steam name"],
];

const DEFAULT_SETTINGS = { count: 5, options: { hours: true, stats: true, profile: true } };

function readJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* not essential */
  }
}

function readSettings() {
  const stored = readJson(SETTINGS_KEY, null);
  return stored ? { ...DEFAULT_SETTINGS, ...stored, options: { ...DEFAULT_SETTINGS.options, ...stored.options } } : DEFAULT_SETTINGS;
}

/** Picks are kept per profile and year, so a list can be built over a few visits. */
const picksKey = (steamId, year) => `sift:top-games:${steamId ?? "guest"}:${year}`;

function readPicks(steamId, year) {
  const stored = readJson(picksKey(steamId, year), []);
  const picks = Array.isArray(stored) ? stored.slice(0, MAX_SLOTS) : [];
  return [...picks, ...Array(MAX_SLOTS - picks.length).fill(null)];
}

/** The card's text, ready to draw. `games` are the picked games in order, each with the year's minutes. */
export function buildTopGamesContent({ year, games, totals, options, profileName }) {
  const count = games.length;
  return {
    year,
    title: `Year in Review: ${year}`,
    subheading: count === 1 ? "Top game" : `Top ${count} games`,
    games: games.map((game) => ({ name: game.name, value: options.hours && game.minutes > 0 ? formatHours(game.minutes) : null })),
    valueLabel: `played in ${year}`,
    stats: options.stats
      ? [
          { value: formatHours(totals.minutes), label: "Played" },
          { value: String(totals.sifted), label: "Sifted" },
          { value: String(totals.completed), label: "Completed" },
        ]
      : [],
    byline: options.profile ? profileName : null,
    site: window.location.host,
  };
}

/** A search over the library that picks one game. Games played that year come first. */
function GamePicker({ games, yearMinutes, excluded, onPick, onClose }) {
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const listId = useId();

  useEffect(() => inputRef.current?.focus(), []);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return games
      .filter((game) => !excluded.has(game.appId) && (!needle || game.name.toLowerCase().includes(needle)))
      .sort((a, b) => {
        // Names starting with the search beat names merely containing it; then this year's hours.
        if (needle) {
          const starts = Number(b.name.toLowerCase().startsWith(needle)) - Number(a.name.toLowerCase().startsWith(needle));
          if (starts) return starts;
        }
        return (yearMinutes.get(b.appId) ?? 0) - (yearMinutes.get(a.appId) ?? 0) || a.name.localeCompare(b.name);
      })
      .slice(0, MAX_RESULTS);
  }, [games, yearMinutes, excluded, query]);

  useEffect(() => setActive(0), [query]);

  const onKeyDown = (event) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((index) => Math.min(index + 1, results.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && results[active]) {
      event.preventDefault();
      onPick(results[active].appId);
    } else if (event.key === "Escape") {
      // Close the search, not the whole dialog.
      event.preventDefault();
      event.stopPropagation();
      onClose();
    }
  };

  return (
    <div className="rounded-well border border-foreground/40 bg-card">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          enterKeyHint="search"
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Search your games"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={results[active] ? `${listId}-${results[active].appId}` : undefined}
          aria-label="Search your games"
          className="h-11 w-full rounded-t-well bg-transparent pl-9 pr-11 text-base outline-none placeholder:text-muted-foreground fine:h-10 sm:text-sm"
        />
        <button
          type="button"
          onClick={onClose}
          aria-label="Cancel"
          className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center text-muted-foreground hover:text-foreground fine:h-10 fine:w-10"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      <ul id={listId} role="listbox" aria-label="Games" className="max-h-72 overflow-y-auto border-t border-border py-1">
        {results.length ? (
          results.map((game, index) => (
            <li
              key={game.appId}
              id={`${listId}-${game.appId}`}
              role="option"
              aria-selected={index === active}
              onMouseEnter={() => setActive(index)}
              // mousedown, not click, so the input doesn't lose focus first.
              onMouseDown={(event) => {
                event.preventDefault();
                onPick(game.appId);
              }}
              className={cn("flex min-h-11 cursor-pointer items-center gap-3 px-3 py-1.5 text-sm fine:min-h-0", index === active && "bg-foreground/[0.06]")}
            >
              <CoverThumb appId={game.appId} name={game.name} headerImageUrl={game.headerImageUrl} capsuleImageUrl={game.capsuleImageUrl} className="w-7 rounded-sm" />
              <span className="min-w-0 flex-1 truncate">{game.name}</span>
              {yearMinutes.get(game.appId) > 0 && (
                <span className="shrink-0 font-mono text-[13px] tabular-nums text-muted-foreground">{formatHours(yearMinutes.get(game.appId))}</span>
              )}
            </li>
          ))
        ) : (
          <li className="px-3 py-3 text-sm text-muted-foreground">{query.trim() ? `No games match “${query.trim()}”.` : "No games left to pick."}</li>
        )}
      </ul>
    </div>
  );
}

function IconButton({ label, onClick, disabled, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className="flex h-11 w-9 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground disabled:opacity-30 fine:h-8 fine:w-8"
    >
      {children}
    </button>
  );
}

/**
 * games: the whole library. yearMinutes: appId → minutes played in the year.
 * totals: { minutes (finished time across everything sifted), sifted, completed } for the year.
 */
function TopGamesBody({ year, games, yearMinutes, totals }) {
  const { steamId, profileName } = useGameActions();
  const [settings, update] = useShareSettings();
  const [top, setTop] = useState(readSettings);
  const [picks, setPicks] = useState(() => readPicks(steamId, year));
  const [editing, setEditing] = useState(null); // the slot whose search is open
  const [covers, setCovers] = useState(() => new Map()); // appId → image, or null when none loaded
  const gamesById = useMemo(() => new Map(games.map((game) => [game.appId, game])), [games]);

  const updateTop = (patch) => setTop((current) => {
    const next = { ...current, ...patch };
    writeJson(SETTINGS_KEY, next);
    return next;
  });

  const changePicks = (change) => setPicks((current) => {
    const next = change([...current]);
    writeJson(picksKey(steamId, year), next);
    return next;
  });

  const slots = useMemo(() => picks.slice(0, top.count), [picks, top.count]);
  // Empty slots are skipped on the card: picking slots 1, 2 and 4 makes a top 3.
  const chosen = useMemo(
    () => slots.filter((appId) => appId != null && gamesById.has(appId)).map((appId) => ({ ...gamesById.get(appId), minutes: yearMinutes.get(appId) ?? 0 })),
    [slots, gamesById, yearMinutes]
  );
  const picked = useMemo(() => new Set(slots.filter((appId) => appId != null)), [slots]);
  const isLoading = chosen.some((game) => !covers.has(game.appId));

  // Each cover is fetched once, when its game is first picked; they arrive in any order.
  const requested = useRef(new Set());
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    chosen.filter((game) => !requested.current.has(game.appId)).forEach((game) => {
      requested.current.add(game.appId);
      loadFirstImage(coverUrls(game)).then((image) => {
        if (mounted.current) setCovers((current) => new Map(current).set(game.appId, image));
      });
    });
  }, [chosen]);

  const content = useMemo(
    () => buildTopGamesContent({ year, games: chosen, totals, options: top.options, profileName }),
    [year, chosen, totals, top.options, profileName]
  );
  const arts = useMemo(() => chosen.map((game) => covers.get(game.appId) ?? null), [chosen, covers]);
  const draw = useCallback((canvas, options) => drawTopGamesCard(canvas, { ...options, content, arts }), [content, arts]);
  const fileName = useCallback((format) => `sift-year-in-review-${year}-${format}.png`, [year]);

  const pick = (slot, appId) => {
    changePicks((next) => {
      next[slot] = appId;
      return next;
    });
    // Straight on to the next empty slot, so a list can be built in one go.
    const nextEmpty = slots.findIndex((current, index) => index > slot && current == null);
    setEditing(nextEmpty >= 0 ? nextEmpty : null);
  };
  const move = (slot, by) => changePicks((next) => {
    [next[slot], next[slot + by]] = [next[slot + by], next[slot]];
    return next;
  });
  const clear = (slot) => changePicks((next) => {
    next[slot] = null;
    return next;
  });

  return (
    <SharePanel
      title="Year in Review"
      description="Pick the games that made your year, in your order."
      previewLabel={`Share image preview: Year in Review ${year}, your top ${chosen.length} games`}
      fileName={fileName}
      shareTitle={`My ${year} Year in Review`}
      settings={settings}
      onUpdate={update}
      isLoading={isLoading}
      draw={draw}
      emptyMessage={chosen.length ? null : "Pick your first game and the card appears here."}
    >
      <fieldset>
        <legend className="text-[13px] font-medium text-dim">How many</legend>
        <Segmented
          label="How many games"
          className="mt-2"
          options={COUNTS.map((count) => ({ id: count, label: `Top ${count}` }))}
          value={top.count}
          onChange={(count) => {
            updateTop({ count });
            setEditing(null);
          }}
        />
      </fieldset>

      <fieldset>
        <legend className="text-[13px] font-medium text-dim">Your games</legend>
        <ol className="mt-2 space-y-1.5">
          {slots.map((appId, slot) => {
            const game = appId != null ? gamesById.get(appId) : null;
            return (
              <li key={slot} className="flex items-start gap-2">
                <span className="mt-3 w-5 shrink-0 text-right font-mono text-[13px] tabular-nums text-dim fine:mt-2.5">{slot + 1}</span>
                <div className="min-w-0 flex-1">
                  {editing === slot ? (
                    <GamePicker
                      games={games}
                      yearMinutes={yearMinutes}
                      excluded={picked}
                      onPick={(chosenId) => pick(slot, chosenId)}
                      onClose={() => setEditing(null)}
                    />
                  ) : game ? (
                    <div className="flex items-center gap-1 rounded-well border border-border bg-card pl-2">
                      <button
                        type="button"
                        onClick={() => setEditing(slot)}
                        className="flex min-h-11 min-w-0 flex-1 items-center gap-3 py-1 text-left text-sm fine:min-h-10"
                        aria-label={`Slot ${slot + 1}: ${game.name}. Change`}
                      >
                        <CoverThumb appId={game.appId} name={game.name} headerImageUrl={game.headerImageUrl} capsuleImageUrl={game.capsuleImageUrl} className="w-6 rounded-sm" />
                        <span className="min-w-0 flex-1 truncate">{game.name}</span>
                        {top.options.hours && yearMinutes.get(appId) > 0 && (
                          <span className="shrink-0 font-mono text-[13px] tabular-nums text-muted-foreground">{formatHours(yearMinutes.get(appId))}</span>
                        )}
                      </button>
                      <IconButton label={`Move ${game.name} up`} onClick={() => move(slot, -1)} disabled={slot === 0}>
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </IconButton>
                      <IconButton label={`Move ${game.name} down`} onClick={() => move(slot, 1)} disabled={slot === slots.length - 1}>
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </IconButton>
                      <IconButton label={`Remove ${game.name}`} onClick={() => clear(slot)}>
                        <X className="h-4 w-4" aria-hidden="true" />
                      </IconButton>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditing(slot)}
                      className="flex min-h-11 w-full items-center gap-2 rounded-well border border-dashed border-border-strong px-3 text-left text-sm text-muted-foreground transition-colors hover:border-foreground/40 hover:text-foreground fine:min-h-10"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                      Pick a game
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      </fieldset>

      <fieldset>
        <legend className="text-[13px] font-medium text-dim">Show</legend>
        <ShareToggles options={OPTIONS} values={top.options} onChange={(options) => updateTop({ options })} />
      </fieldset>
    </SharePanel>
  );
}

export function TopGamesShareDialog({ year, games, yearMinutes, totals, open, onOpenChange }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-4xl"
        // Escape in the game search closes the search, not the dialog.
        onEscapeKeyDown={(event) => event.target.closest?.("[role=combobox]") && event.preventDefault()}
      >
        {open && <TopGamesBody key={year} year={year} games={games} yearMinutes={yearMinutes} totals={totals} />}
      </DialogContent>
    </Dialog>
  );
}
