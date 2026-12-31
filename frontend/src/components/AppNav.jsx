import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Activity, ArrowLeftRight, BarChart3, Check, ChevronDown, Heart, History, Keyboard, LayoutGrid, MoreHorizontal, Palette, Search, SkipForward } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { CoverThumb, Segmented } from "@/components/ui/page";
import { formatHours } from "@/lib/format";
import { STATUSES, STATUS_META, getStatusMeta } from "@/lib/status";
import { cn } from "@/lib/utils";
import { useGameActions } from "./GameActions";
import { ProfileSearch } from "./ProfileSearch";
import { SessionControls, SiftLogo } from "./AppHeader";
import { ThemePicker } from "./ThemePicker";

/** The library's pages, in rail order. "library" is All games, listed with the statuses. */
export const PAGES = [
  ["play-next", "Play next", SkipForward],
  ["activity", "Activity", Activity],
  ["history", "History", History],
  ["wishlist", "Wishlist", Heart],
  ["compare", "Compare", ArrowLeftRight],
  ["metrics", "Metrics", BarChart3],
];
export const PAGE_LABELS = { library: "Library", ...Object.fromEntries(PAGES.map(([id, label]) => [id, label])) };

const SEARCH_MODES = [
  { id: "games", label: "Games", placeholder: "Search games" },
  { id: "profiles", label: "Steam profiles", placeholder: "Look up a Steam profile" },
];
const SEARCH_MODE_KEY = "sift:search-mode";
const GAME_RESULTS = 8;

/** Which the nav search looks for, games in this library or Steam profiles; kept between visits. */
function useSearchMode() {
  const [mode, setModeState] = useState(() => {
    try {
      return localStorage.getItem(SEARCH_MODE_KEY) === "profiles" ? "profiles" : "games";
    } catch {
      return "games";
    }
  });
  const setMode = (next) => {
    setModeState(next);
    try {
      localStorage.setItem(SEARCH_MODE_KEY, next);
    } catch {
      /* not essential */
    }
  };
  return [mode, setMode];
}

/** Games in the open library by name, best match first; before any typing, the most recently played. */
function GameSearch({ onPick }) {
  const { games } = useGameActions();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const listId = useId();

  useEffect(() => inputRef.current?.focus(), []);
  useEffect(() => setActive(0), [query]);

  const needle = query.trim().toLowerCase();
  const results = useMemo(() => {
    if (!needle) {
      return games.filter((game) => game.lastPlayedUtc).sort((a, b) => Date.parse(b.lastPlayedUtc) - Date.parse(a.lastPlayedUtc)).slice(0, GAME_RESULTS);
    }
    return games
      .filter((game) => game.name.toLowerCase().includes(needle))
      .sort((a, b) =>
        Number(b.name.toLowerCase().startsWith(needle)) - Number(a.name.toLowerCase().startsWith(needle))
        || b.playtimeForeverMinutes - a.playtimeForeverMinutes
        || a.name.localeCompare(b.name))
      .slice(0, GAME_RESULTS);
  }, [games, needle]);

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
    }
  };

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          ref={inputRef}
          type="text"
          enterKeyHint="search"
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Game name"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={results[active] ? `${listId}-${results[active].appId}` : undefined}
          aria-label="Search games in this library"
          className="h-12 w-full rounded-well border border-border-strong bg-background pl-10 pr-3 text-base outline-none placeholder:text-muted-foreground focus:border-foreground/50"
        />
      </div>
      <p className="mt-4 text-[13px] font-medium text-dim">{needle ? "Games" : "Recently played"}</p>
      <ul id={listId} role="listbox" aria-label={needle ? "Matching games" : "Recently played"} className="-mx-2 mt-1.5">
        {results.length ? (
          results.map((game, index) => {
            const status = getStatusMeta(game.status);
            return (
              <li
                key={game.appId}
                id={`${listId}-${game.appId}`}
                role="option"
                aria-selected={index === active}
                onMouseEnter={() => setActive(index)}
                onClick={() => onPick(game.appId)}
                className={cn("flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-2 py-1.5", index === active && "bg-foreground/[0.06]")}
              >
                <CoverThumb appId={game.appId} name={game.name} headerImageUrl={game.headerImageUrl} capsuleImageUrl={game.capsuleImageUrl} className="w-8 rounded" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px]">{game.name}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-[13px] text-muted-foreground">
                    <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", status.dotClass)} aria-hidden="true" />
                    {status.label}
                  </span>
                </span>
                <span className="shrink-0 font-mono text-[13px] tabular-nums text-muted-foreground">{formatHours(game.playtimeForeverMinutes)}</span>
              </li>
            );
          })
        ) : (
          <li className="px-2 py-3 text-sm text-muted-foreground">{needle ? `No games match “${query.trim()}”.` : "Type a game's name."}</li>
        )}
      </ul>
    </div>
  );
}

/**
 * The nav search: games in the open library, or any public Steam profile (a profile link, a
 * custom URL name or a SteamID64). The switch at the top changes which.
 */
export function SearchDialog({ open, onOpenChange, mode, onModeChange, onSearch, isBusy }) {
  const { openDetails } = useGameActions();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <div className="space-y-4 p-5 sm:p-6">
          <div className="pr-10">
            <DialogTitle className="font-display text-xl font-medium tracking-tight">Search</DialogTitle>
            <DialogDescription className="mt-1 text-sm text-muted-foreground">
              {mode === "games"
                ? "Find a game in this library and open its details."
                : "Paste a profile link, a custom URL name or a SteamID64. Other people's libraries open read-only."}
            </DialogDescription>
          </div>
          <Segmented label="Search for" options={SEARCH_MODES} value={mode} onChange={onModeChange} />
          {mode === "games" ? (
            <GameSearch
              onPick={(appId) => {
                onOpenChange(false);
                openDetails(appId);
              }}
            />
          ) : (
            <ProfileSearch
              size="large"
              isBusy={isBusy}
              onSubmit={(value) => {
                onSearch(value);
                onOpenChange(false);
              }}
            />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** The rail's search bar: click to search, with a selector on its right for what to search for. */
function RailSearch({ onSearch, isBusy }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useSearchMode();
  const current = SEARCH_MODES.find((option) => option.id === mode);
  return (
    <div className="flex h-11 shrink-0 items-stretch rounded-well border border-border bg-background transition-colors focus-within:border-border-strong hover:border-border-strong fine:h-10">
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="flex min-w-0 flex-1 items-center gap-2.5 rounded-l-well pl-3 text-left text-sm text-dim transition-colors hover:text-muted-foreground"
      >
        <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{current.placeholder}</span>
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={`Searching ${current.label.toLowerCase()}. Change what to search for`}
            className="flex shrink-0 items-center gap-1 rounded-r-well border-l border-border px-2.5 text-[13px] text-muted-foreground transition-colors hover:text-foreground"
          >
            {mode === "games" ? "Games" : "Profiles"}
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-[11rem]">
          {SEARCH_MODES.map((option) => (
            <DropdownMenuItem key={option.id} onSelect={() => setMode(option.id)}>
              <Check className={cn("h-4 w-4", option.id === mode ? "opacity-100" : "opacity-0")} aria-hidden="true" />
              {option.label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
      <SearchDialog open={open} onOpenChange={setOpen} mode={mode} onModeChange={setMode} onSearch={onSearch} isBusy={isBusy} />
    </div>
  );
}

function RailLink({ current, onClick, children, count, className }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={current ? "page" : undefined}
      className={cn(
        "flex h-11 w-full items-center gap-3 rounded-[9px] fine:h-9 px-2.5 text-left text-sm text-muted-foreground transition-colors hover:bg-foreground/[0.05] hover:text-foreground",
        current && "relative font-medium text-foreground before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-accent [&_svg]:text-accent",
        className
      )}
    >
      {children}
      {count != null && <span className="ml-auto font-mono text-[13px] tabular-nums text-dim">{count}</span>}
    </button>
  );
}

function RailGroup({ title, children }) {
  return (
    <div>
      <p className="px-2.5 pb-1.5 text-[13px] font-medium text-dim">{title}</p>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

/**
 * The desktop side rail: the library's statuses with counts, its pages and the saved views.
 * Hidden under 1024px, where the top bar and the tab bar take over.
 */
export function AppRail({
  activeTab,
  onTab,
  statusCounts,
  selectedStatuses,
  excludedStatuses,
  onShowStatus,
  savedViews,
  presets,
  activePresetId,
  onSelectView,
  onApplyPreset,
  profile,
  onSearch,
  isBusy,
  onShowShortcuts,
}) {
  const statusFilterIsPlain = excludedStatuses.length === 0 && selectedStatuses.length <= 1;
  const shownStatus = statusFilterIsPlain ? selectedStatuses[0] ?? null : undefined;
  const onLibrary = activeTab === "library";
  const statuses = STATUSES.filter((status) => status !== "NotApplicable" || statusCounts[status] > 0);
  const userViews = savedViews.views ?? [];

  return (
    <nav aria-label="Sift" className="sticky top-0 hidden h-screen flex-col gap-5 overflow-y-auto border-r border-border bg-rail px-3 py-5 no-scrollbar lg:flex">
      <SiftLogo className="px-2.5" />
      <RailSearch onSearch={onSearch} isBusy={isBusy} />

      <RailGroup title="Library">
        <RailLink current={onLibrary && shownStatus === null} onClick={() => { onShowStatus(null); onTab("library"); }} count={statusCounts.All}>
          <LayoutGrid className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
          All games
        </RailLink>
        {statuses.map((status) => (
          <RailLink
            key={status}
            current={onLibrary && shownStatus === status}
            onClick={() => { onShowStatus(status); onTab("library"); }}
            count={statusCounts[status] ?? 0}
          >
            <span className={cn("mx-[5px] h-2 w-2 shrink-0 rounded-full", STATUS_META[status].dotClass)} aria-hidden="true" />
            {STATUS_META[status].label}
          </RailLink>
        ))}
      </RailGroup>

      <RailGroup title={profile.isOwn ? "Your Steam" : `${profile.personaName}'s Steam`}>
        {PAGES.map(([id, label, Icon]) => (
          <RailLink key={id} current={activeTab === id} onClick={() => onTab(id)}>
            <Icon className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
            {label}
          </RailLink>
        ))}
      </RailGroup>

      <RailGroup title={userViews.length ? "Saved views" : "Suggested views"}>
        {userViews.length
          ? userViews.map((view) => (
              <RailLink key={view.id} current={savedViews.selectedView?.id === view.id} onClick={() => onSelectView(view.id)}>
                <span className="truncate">{view.name}</span>
              </RailLink>
            ))
          : presets.slice(0, 4).map((preset) => (
              <RailLink key={preset.id} current={activePresetId === preset.id} onClick={() => onApplyPreset(preset)}>
                <span className="truncate">{preset.name}</span>
              </RailLink>
            ))}
      </RailGroup>

      <div className="mt-auto space-y-2">
        <button
          type="button"
          onClick={onShowShortcuts}
          className="flex h-11 w-full items-center gap-3 rounded-[9px] fine:h-9 px-2.5 text-sm text-dim transition-colors hover:bg-foreground/[0.05] hover:text-foreground"
        >
          <Keyboard className="h-[17px] w-[17px]" aria-hidden="true" />
          Keyboard shortcuts
          <kbd className="ml-auto rounded border border-border-strong px-1.5 font-mono text-[13px]">?</kbd>
        </button>
        <div className="flex items-center gap-2.5 rounded-xl border border-border p-2.5">
          <ThemePicker
            align="start"
            trigger={
              <button
                type="button"
                aria-label={`Change theme for ${profile.personaName}`}
                title="Change color theme"
                className="group flex min-w-0 flex-1 items-center gap-2.5 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-card-2 font-display text-sm text-muted-foreground">
                  {profile.avatarUrl ? <img src={profile.avatarUrl} alt="" className="h-full w-full object-cover" /> : profile.personaName.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{profile.personaName}</span>
                  <span className="block text-[13px] text-dim">{profile.isOwn ? (profile.isGuest ? "Guest demo" : "Signed in") : "Read-only"}</span>
                </span>
                <Palette className="h-4 w-4 shrink-0 text-dim transition-colors group-hover:text-accent" aria-hidden="true" />
              </button>
            }
          />
          <SessionControls compact align="start" />
        </div>
      </div>
    </nav>
  );
}

/** The phone's top bar: the logo, search (games or profiles) and the session menu. Under 1024px. */
export function MobileTopBar({ onSearch, isBusy }) {
  const [lookupOpen, setLookupOpen] = useState(false);
  const [mode, setMode] = useSearchMode();
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-border bg-background pl-4 pr-2 lg:hidden">
      <SiftLogo className="mr-auto" />
      <button
        type="button"
        onClick={() => setLookupOpen(true)}
        aria-label="Search games or Steam profiles"
        className="flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground"
      >
        <Search className="h-5 w-5" aria-hidden="true" />
      </button>
      <SessionControls compact />
      <SearchDialog open={lookupOpen} onOpenChange={setLookupOpen} mode={mode} onModeChange={setMode} onSearch={onSearch} isBusy={isBusy} />
    </header>
  );
}

const TAB_BAR = [
  ["library", "Library", LayoutGrid],
  ["play-next", "Play next", SkipForward],
  ["activity", "Activity", Activity],
  ["metrics", "Metrics", BarChart3],
];
const MORE = PAGES.filter(([id]) => !TAB_BAR.some(([tab]) => tab === id));

/** The phone's tab bar: four pages and More. Flat on the ground with a hairline, never floating. */
export function MobileTabBar({ activeTab, onTab }) {
  const inMore = MORE.some(([id]) => id === activeTab);
  const item = "flex flex-col items-center justify-center gap-1 text-[13px] text-dim aria-[current=page]:text-foreground [&[aria-current=page]_svg]:text-accent";
  return (
    <nav
      aria-label="Library pages"
      className="fixed inset-x-0 bottom-0 z-30 grid h-[calc(64px+env(safe-area-inset-bottom,0px))] grid-cols-5 border-t border-border bg-background px-1 pb-[env(safe-area-inset-bottom,0px)] pt-1 lg:hidden"
    >
      {TAB_BAR.map(([id, label, Icon]) => (
        <button key={id} type="button" onClick={() => onTab(id)} aria-current={activeTab === id ? "page" : undefined} className={item}>
          <Icon className="h-[22px] w-[22px]" aria-hidden="true" />
          {label}
        </button>
      ))}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" aria-current={inMore ? "page" : undefined} className={item}>
            <MoreHorizontal className="h-[22px] w-[22px]" aria-hidden="true" />
            {inMore ? PAGE_LABELS[activeTab] : "More"}
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" side="top" className="w-52">
          {MORE.map(([id, label, Icon]) => (
            <DropdownMenuItem key={id} onSelect={() => onTab(id)} className="h-11">
              <Icon className="h-4 w-4" aria-hidden="true" />
              {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}
