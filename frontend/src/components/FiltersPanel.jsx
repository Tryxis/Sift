import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { FILTER_DEFINITIONS } from "@/lib/filters";
import { STATUSES, STATUS_META } from "@/lib/status";
import { cn } from "@/lib/utils";

const DECK_OPTIONS = ["Verified", "Playable", "Unsupported", "Unknown"];

function Group({ title, hint, children }) {
  return (
    <fieldset className="border-t border-border pt-4">
      <legend className="float-left mb-2.5 w-full text-[13px] font-medium text-dim">
        {title}
        {hint && <span className="ml-2 font-normal">{hint}</span>}
      </legend>
      <div className="clear-both flex flex-wrap gap-2">{children}</div>
    </fieldset>
  );
}

function Option({ pressed, onClick, children, title, mixed = false }) {
  return (
    <button
      type="button"
      aria-pressed={mixed ? "mixed" : pressed}
      onClick={onClick}
      title={title}
      className={cn(
        "inline-flex h-11 items-center gap-2 rounded-well border px-3.5 text-sm transition-colors fine:h-10",
        pressed && "border-foreground bg-foreground/[0.06] text-foreground",
        mixed && "border-dashed border-status-problem/70 text-muted-foreground",
        !pressed && !mixed && "border-border-strong text-muted-foreground hover:border-dim hover:text-foreground"
      )}
    >
      {children}
    </button>
  );
}

function TriState({ title, value, onChange, yes = "Yes", no = "No" }) {
  return (
    <Group title={title}>
      {[[null, "Any"], [true, yes], [false, no]].map(([option, label]) => (
        <Option key={label} pressed={value === option} onClick={() => onChange(option)}>{label}</Option>
      ))}
    </Group>
  );
}

function MultiSelect({ title, options, values, onChange, empty }) {
  const toggle = (option) => onChange(values.includes(option) ? values.filter((value) => value !== option) : [...values, option]);
  return (
    <Group title={title} hint={values.length ? `${values.length} selected` : "Any"}>
      {options.length === 0 && <p className="text-sm text-muted-foreground">{empty}</p>}
      {options.map((option) => (
        <Option key={option} pressed={values.includes(option)} onClick={() => toggle(option)}>{option}</Option>
      ))}
    </Group>
  );
}

function RangeRow({ definition, bounds = {}, onChange }) {
  const field = (key) => (
    <input
      type="number"
      inputMode="decimal"
      min="0"
      value={bounds[key] ?? ""}
      placeholder={key === "min" ? "Min" : "Max"}
      aria-label={`${definition.label}, ${key === "min" ? "minimum" : "maximum"}`}
      onChange={(event) => onChange({ ...bounds, [key]: event.target.value })}
      className="h-11 w-20 rounded-well border border-border-strong bg-abyss px-2 text-center font-mono text-base tabular-nums placeholder:font-sans placeholder:text-dim fine:h-10 sm:text-sm"
    />
  );
  return (
    <div className="flex w-full items-center gap-2 text-sm">
      <span className="min-w-0 flex-1 text-muted-foreground">{definition.label}</span>
      {field("min")}
      <span className="text-dim">to</span>
      {field("max")}
      <span className="w-9 text-[13px] text-dim">{definition.unit}</span>
    </div>
  );
}

/**
 * Every filter in one panel: a side panel on a desktop, a bottom sheet on a phone. Statuses cycle
 * show only, hide, off; the foot says how many games the filters leave.
 */
export function FiltersPanel({ open, onOpenChange, filters, genreOptions, onClearAll, resultCount, statusesShown = true }) {
  const statusState = (status) =>
    filters.selectedStatuses.includes(status) ? "on" : filters.excludedStatuses.includes(status) ? "excluded" : "off";
  const statusOptions = STATUSES.filter((status) => status !== "NotApplicable" || filters.statusCounts[status] > 0);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        hideClose
        className="sm:inset-y-0 sm:left-auto sm:right-0 sm:m-0 sm:h-full sm:max-h-none sm:w-[420px] sm:max-w-[420px] sm:rounded-none sm:border-y-0 sm:border-r-0 sm:data-[state=open]:slide-in-from-right-8"
      >
        <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-5 sm:px-6">
          <div>
            <DialogTitle className="text-xl font-medium tracking-[-0.02em]">Filter games</DialogTitle>
            <DialogDescription className="sr-only">Narrow the library by status, playtime, reviews and store details.</DialogDescription>
          </div>
          <DialogClose className="flex h-11 w-11 items-center justify-center rounded-full border border-border-strong text-muted-foreground hover:text-foreground" aria-label="Close filters">
            <X className="h-[18px] w-[18px]" aria-hidden="true" />
          </DialogClose>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 pb-6 sm:px-6">
          {statusesShown && (
            <Group title="Status" hint="Tap once to show only, again to hide">
              <Option pressed={!filters.selectedStatuses.length && !filters.excludedStatuses.length} onClick={filters.clearStatuses}>
                All <span className="font-mono text-[13px] tabular-nums text-dim">{filters.statusCounts.All ?? 0}</span>
              </Option>
              {statusOptions.map((status) => {
                const state = statusState(status);
                return (
                  <Option key={status} pressed={state === "on"} mixed={state === "excluded"} onClick={() => filters.cycleStatus(status)}>
                    <span className={cn("h-2 w-2 rounded-full", STATUS_META[status].dotClass, state === "excluded" && "opacity-40")} aria-hidden="true" />
                    {state === "excluded" ? `Not ${STATUS_META[status].label}` : STATUS_META[status].label}
                    <span className="font-mono text-[13px] tabular-nums text-dim">{filters.statusCounts[status] ?? 0}</span>
                  </Option>
                );
              })}
            </Group>
          )}
          <MultiSelect title="Steam Deck" options={DECK_OPTIONS} values={filters.deckCompatibility} onChange={filters.setDeckCompatibility} />
          <TriState title="Players" value={filters.multiplayer} onChange={filters.setMultiplayer} yes="Multiplayer" no="Single-player only" />
          <TriState title="Played before on another platform" value={filters.playedBefore} onChange={filters.setPlayedBefore} />
          <TriState title="Notes" value={filters.hasNotes} onChange={filters.setHasNotes} yes="Has notes" no="No notes" />
          <TriState title="Not interested" value={filters.notInterested} onChange={filters.setNotInterested} yes="Only these" no="Hide them" />
          <MultiSelect
            title="Genre"
            options={genreOptions}
            values={filters.genres}
            onChange={filters.setGenres}
            empty="No genres yet. They fill in as store details are fetched."
          />
          <Group title="Numbers">
            {FILTER_DEFINITIONS.map((definition) => (
              <RangeRow
                key={definition.id}
                definition={definition}
                bounds={filters.activeFilters[definition.id]}
                onChange={(next) => filters.setFilter(definition.id, next.min === "" && next.max === "" ? null : next)}
              />
            ))}
          </Group>
        </div>

        <div className="flex gap-2.5 border-t border-border bg-card px-5 py-3 sm:px-6">
          <Button variant="outline" className="flex-1" onClick={onClearAll}>Clear all</Button>
          <Button className="flex-1" onClick={() => onOpenChange(false)}>
            Show {resultCount.toLocaleString()} {resultCount === 1 ? "game" : "games"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
