import { useEffect, useMemo, useState } from "react";
import { ListOrdered } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { CoverThumb, Segmented } from "@/components/ui/page";
import { SORT_OPTIONS } from "@/hooks/useGameFilters";
import { fillQueue, queueOf } from "@/lib/queue";
import { chipsFor } from "./ActiveFilters";

const COUNTS = [5, 10, 25, 50];
const MAX_ALL = 100;
const PREVIEW = 5;
const SETTINGS_KEY = "sift:fill-queue";

const NEWEST_FIRST = new Set(["lastPlayed", "releaseYear", "statusChanged"]);

/** "Review score, highest first" for the current sort. */
export function describeSort(sortColumn, sortDirection) {
  const option = SORT_OPTIONS.find((candidate) => candidate.id === sortColumn);
  if (!option || !sortDirection) return "in the Library's default order";
  const descending = sortDirection === "descending";
  const phrase =
    option.id === "name" ? (descending ? "Z to A" : "A to Z")
    : option.id === "status" ? (descending ? "last to first" : "first to last")
    : NEWEST_FIRST.has(option.id) ? (descending ? "newest first" : "oldest first")
    : option.id === "priority" ? (descending ? "last first" : "in queue order")
    : descending ? "highest first" : "lowest first";
  return `sorted by ${option.label.toLowerCase()}, ${phrase}`;
}

function readSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}");
    return { count: COUNTS.includes(stored.count) || stored.count === "all" ? stored.count : 10, mode: stored.mode === "append" ? "append" : "replace" };
  } catch {
    return { count: 10, mode: "replace" };
  }
}

/**
 * Puts the Library's current filtered, sorted list into Up Next: either as the whole queue or
 * added to its end. `games` is that list, in order.
 */
export function FillQueueDialog({ open, onOpenChange, games, allGames, filters, onApply, onEditFilters }) {
  const [settings, setSettings] = useState(readSettings);
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      /* not essential */
    }
  }, [settings]);

  const queue = useMemo(() => queueOf(allGames), [allGames]);
  const mode = queue.length ? settings.mode : "replace";
  const available = mode === "append" ? games.filter((game) => !(game.priority > 0)) : games;
  const countOptions = [
    ...COUNTS.filter((count) => count < available.length).map((count) => ({ id: count, label: String(count) })),
    available.length && available.length <= MAX_ALL ? { id: "all", label: `All ${available.length}` } : null,
  ].filter(Boolean);
  const largest = countOptions.at(-1)?.id;
  // A remembered count that's no longer on offer falls back to the largest one that is.
  const count = countOptions.some((option) => option.id === settings.count) ? settings.count : largest;
  const limit = count === "all" ? available.length : count ?? 0;

  const { picks, changes } = useMemo(
    () => fillQueue(allGames, games, { mode, count: limit }),
    [allGames, games, mode, limit]
  );
  const chips = chipsFor(filters);
  const skipped = mode === "append" ? games.length - available.length : 0;

  const apply = () => {
    const message = mode === "append"
      ? `${picks.length} ${picks.length === 1 ? "game" : "games"} added to Up Next`
      : queue.length
        ? `Up Next replaced with ${picks.length} ${picks.length === 1 ? "game" : "games"}`
        : `${picks.length} ${picks.length === 1 ? "game" : "games"} queued in Up Next`;
    onApply(changes, message);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <div className="space-y-5 overflow-y-auto p-5 sm:p-6">
          <div className="pr-12">
            <DialogTitle className="font-display text-[19px] font-medium tracking-[-0.02em]">Fill Up Next from the Library</DialogTitle>
            <DialogDescription className="mt-1.5 text-[15px] text-muted-foreground">
              Queue games in the order the Library lists them.
            </DialogDescription>
          </div>

          <div className="space-y-2 rounded-well border border-border bg-background/40 p-3">
            <p className="text-[15px]">
              <span className="font-mono tabular-nums">{games.length.toLocaleString()}</span> {games.length === 1 ? "game matches" : "games match"}, {describeSort(filters.sortColumn, filters.sortDirection)}.
            </p>
            {chips.length > 0 ? (
              <ul className="flex flex-wrap gap-1.5">
                {chips.map((chip) => (
                  <li key={chip.key} className="rounded-md border border-border-strong px-2 py-0.5 text-[13px] text-muted-foreground">
                    {chip.label} <span className="text-foreground">{chip.value}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-muted-foreground">No filters: this is your whole library.</p>
            )}
            {onEditFilters && (
              <button type="button" onClick={onEditFilters} className="inline-flex min-h-11 items-center text-[13px] text-accent hover:underline fine:min-h-0">
                Change filters and sort in the Library
              </button>
            )}
          </div>

          {queue.length > 0 && (
            <div className="space-y-2">
              <p className="text-[13px] text-muted-foreground">Up Next has {queue.length} {queue.length === 1 ? "game" : "games"}</p>
              <Segmented
                label="How to fill"
                options={[{ id: "replace", label: "Replace it" }, { id: "append", label: "Add to the end" }]}
                value={mode}
                onChange={(id) => setSettings((current) => ({ ...current, mode: id }))}
              />
            </div>
          )}

          {countOptions.length > 1 && (
            <div className="space-y-2">
              <p className="text-[13px] text-muted-foreground">How many</p>
              <Segmented
                label="How many"
                options={countOptions}
                value={count}
                onChange={(id) => setSettings((current) => ({ ...current, count: id }))}
              />
            </div>
          )}

          {picks.length > 0 ? (
            <ol className="space-y-1.5" aria-label="Preview">
              {picks.slice(0, PREVIEW).map((game, index) => (
                <li key={game.appId} className="flex items-center gap-3 text-[15px]">
                  <span className="w-6 text-right font-mono text-[13px] tabular-nums text-dim">{(mode === "append" ? queue.length : 0) + index + 1}</span>
                  <CoverThumb appId={game.appId} name={game.name} headerImageUrl={game.headerImageUrl} capsuleImageUrl={game.capsuleImageUrl} className="w-8 rounded" />
                  <span className="min-w-0 truncate">{game.name}</span>
                </li>
              ))}
              {picks.length > PREVIEW && (
                <li className="pl-9 text-[13px] text-muted-foreground">and {picks.length - PREVIEW} more</li>
              )}
            </ol>
          ) : (
            <p className="text-[15px] text-muted-foreground">
              {games.length ? "Every matching game is already in Up Next." : "No games match these filters."}
            </p>
          )}
          {skipped > 0 && picks.length > 0 && (
            <p className="text-[13px] text-muted-foreground">{skipped} matching {skipped === 1 ? "game is" : "games are"} already queued and keep their place.</p>
          )}

          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={apply} disabled={!picks.length}>
              <ListOrdered className="h-4 w-4" aria-hidden="true" />
              {mode === "append" ? `Add ${picks.length}` : queue.length ? `Replace with ${picks.length}` : `Queue ${picks.length}`}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
