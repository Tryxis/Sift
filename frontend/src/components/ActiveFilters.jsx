import { X } from "lucide-react";
import { FILTERS_BY_ID, hasBound } from "@/lib/filters";
import { STATUS_META } from "@/lib/status";

export function chipsFor(filters) {
  const chips = [];
  for (const status of filters.selectedStatuses) {
    chips.push({ key: `s-${status}`, label: "Status", value: STATUS_META[status]?.label ?? status, remove: () => filters.toggleStatus(status) });
  }
  for (const status of filters.excludedStatuses) {
    chips.push({ key: `x-${status}`, label: "Hiding", value: STATUS_META[status]?.label ?? status, remove: () => filters.cycleStatus(status) });
  }
  const tri = [
    ["playedBefore", "Played before", filters.playedBefore, filters.setPlayedBefore, ["Yes", "No"]],
    ["hasNotes", "Notes", filters.hasNotes, filters.setHasNotes, ["Has notes", "No notes"]],
    ["multiplayer", "Players", filters.multiplayer, filters.setMultiplayer, ["Multiplayer", "Single-player"]],
    ["notInterested", "Not interested", filters.notInterested, filters.setNotInterested, ["Only these", "Hidden"]],
  ];
  for (const [key, label, value, set, [yes, no]] of tri) {
    if (value !== null) chips.push({ key, label, value: value ? yes : no, remove: () => set(null) });
  }
  if (filters.deckCompatibility.length) {
    chips.push({ key: "deck", label: "Steam Deck", value: filters.deckCompatibility.join(", "), remove: () => filters.setDeckCompatibility([]) });
  }
  if (filters.genres.length) {
    chips.push({ key: "genres", label: "Genre", value: filters.genres.join(", "), remove: () => filters.setGenres([]) });
  }
  for (const [id, bounds] of Object.entries(filters.activeFilters)) {
    if (!hasBound(bounds)) continue;
    const definition = FILTERS_BY_ID[id];
    const range = bounds.min !== "" && bounds.max !== "" && bounds.min != null && bounds.max != null
      ? `${bounds.min} to ${bounds.max}`
      : bounds.min !== "" && bounds.min != null ? `${bounds.min}+` : `up to ${bounds.max}`;
    chips.push({ key: `r-${id}`, label: definition.label, value: `${range} ${definition.unit}`, remove: () => filters.setFilter(id, null) });
  }
  return chips;
}

/** What the list is filtered by, each removable on its own, then Clear all. Nothing shows when unfiltered. */
export function ActiveFilters({ filters, onClearAll }) {
  const chips = chipsFor(filters);
  if (!chips.length) return null;
  return (
    <div className="mt-4 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
      <span>Filtered by</span>
      {chips.map((chip) => (
        <span key={chip.key} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-border bg-card pl-2.5 pr-1 sm:h-8">
          {chip.label} <strong className="max-w-[14rem] truncate font-medium text-foreground">{chip.value}</strong>
          <button
            type="button"
            onClick={chip.remove}
            aria-label={`Remove the ${chip.label.toLowerCase()} filter`}
            className="flex h-7 w-7 items-center justify-center rounded-md text-dim hover:bg-foreground/10 hover:text-foreground fine:h-6 fine:w-6"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </span>
      ))}
      <button type="button" onClick={onClearAll} className="inline-flex min-h-9 items-center text-foreground underline underline-offset-4">
        Clear all
      </button>
    </div>
  );
}
