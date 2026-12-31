import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppWindow, ChevronDown, Search, X, LayoutGrid, List, ListOrdered, Rows3, SlidersHorizontal, Sparkles } from "lucide-react";
import { configurationKey, createFilterConfiguration, useGameFilters } from "@/hooks/useGameFilters";
import { inversePatch } from "@/hooks/useLibrary";
import { useKeyboardShortcuts } from "@/hooks/useKeyboardShortcuts";
import { useSavedViews } from "@/hooks/useSavedViews";
import { Button } from "@/components/ui/button";
import { LayoutToggle } from "@/components/ui/page";
import { useToast } from "@/components/ui/toast";
import { queueOf } from "@/lib/queue";
import { readPageFromUrl, readViewFromUrl, writePageToUrl, writeViewToUrl } from "@/lib/viewUrl";
import { PRESET_VIEWS } from "@/lib/presets";
import { STATUSES, STATUS_META, getStatusMeta, isCountable } from "@/lib/status";
import { cn } from "@/lib/utils";
import { ActivityTab } from "./ActivityTab";
import { BulkActionsBar } from "./BulkActionsBar";
import { CompareTab } from "./CompareTab";
import { DataMenu } from "./DataMenu";
import { ActiveFilters } from "./ActiveFilters";
import { AppRail, MobileTabBar, MobileTopBar, PAGE_LABELS } from "./AppNav";
import { SortMenu } from "./FilterBar";
import { FiltersPanel } from "./FiltersPanel";
import { GameActionsProvider } from "./GameActions";
import { GameDetailsDialog } from "./GameDetailsDialog";
import { GameGrid } from "./GameGrid";
import { GameList } from "./GameList";
import { GameTable } from "./GameTable";
import { HistoryTab } from "./HistoryTab";
import { KeyboardShortcuts } from "./KeyboardShortcuts";
import { MetricsDashboard } from "./MetricsDashboard";
import { Pagination } from "./Pagination";
import { PlayNext } from "./PlayNext";
import { FillQueueDialog } from "./FillQueueDialog";
import { PlayingNow } from "./PlayingNow";
import { ProfileSummary } from "./ProfileSummary";
import { SavedViewsMenu, SaveViewForm } from "./SavedViewsMenu";
import { StatsPanel } from "./StatsPanel";
import { SiteFooter } from "./SiteFooter";
import { WishlistTab } from "./WishlistTab";

const TABS = [
  ["library", "Library"],
  ["play-next", "Play next"],
  ["activity", "Activity"],
  ["history", "History"],
  ["wishlist", "Wishlist"],
  ["compare", "Compare"],
  ["metrics", "Metrics"],
];
const FILTERED_TABS = new Set(["library", "play-next", "metrics"]);

const PRESENTATIONS = [
  ["cards", "Cards", LayoutGrid, "g"],
  ["list", "List", Rows3, "l"],
  ["table", "Table", List, "t"],
];
const PRESENTATION_KEY = "sift:presentation";

function readPresentation() {
  try {
    const stored = localStorage.getItem(PRESENTATION_KEY);
    return PRESENTATIONS.some(([id]) => id === stored) ? stored : "cards";
  } catch {
    return "cards";
  }
}

function SearchField({ value, onChange }) {
  return (
    <div className="relative min-w-0 flex-1 basis-full sm:basis-60 lg:max-w-[360px]">
      <label htmlFor="game-search" className="sr-only">Search games</label>
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
      <input
        id="game-search"
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Escape") return;
          if (value) onChange("");
          else event.currentTarget.blur();
        }}
        placeholder="Search games"
        className="h-11 w-full rounded-well border border-border bg-card py-2 pl-9 pr-10 text-base text-foreground placeholder:text-dim focus-visible:border-dim fine:h-10 sm:text-sm [&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear game search"
          className="absolute right-1.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : (
        <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-border-strong px-1.5 font-mono text-[13px] text-dim sm:block">/</kbd>
      )}
    </div>
  );
}

function NewGamesBanner({ games, onOpen, onDismiss }) {
  if (!games.length) return null;
  const shown = games.slice(0, 4);
  return (
    <div className="mb-5 flex items-start gap-3 rounded-card border border-status-playing/40 bg-status-playing/[0.07] px-4 py-3 text-sm">
      <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-status-playing" aria-hidden="true" />
      <p className="min-w-0 flex-1">
        {games.length === 1 ? "1 new game" : `${games.length} new games`} since an earlier sync:{" "}
        {shown.map((game, index) => (
          <span key={game.appId}>
            <button type="button" className="underline-offset-2 hover:underline" onClick={() => onOpen(game.appId)}>{game.name}</button>
            {index < shown.length - 1 ? ", " : ""}
          </span>
        ))}
        {games.length > shown.length && ` and ${games.length - shown.length} more`}. They&apos;re badged “New” for a week.
      </p>
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="text-muted-foreground hover:text-foreground">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

const dismissedNewKey = (steamId) => `sift:new-dismissed:${steamId}`;

function readDismissedNew(steamId) {
  try {
    return new Set(JSON.parse(localStorage.getItem(dismissedNewKey(steamId)) ?? "[]"));
  } catch {
    return new Set();
  }
}

const KIND_LABELS = { Software: "software", Demo: "demos", Other: "DLC, soundtracks or videos" };
const DISMISSED_NON_GAMES_KEY = "sift:dismissed-non-games";

function readDismissedNonGames() {
  try {
    return new Set(JSON.parse(localStorage.getItem(DISMISSED_NON_GAMES_KEY) ?? "[]"));
  } catch {
    return new Set();
  }
}

/** Offers to mark Backlog apps that Steam's store data says aren't games (software, demos, ...) as Other. */
function NonGamesBanner({ games, onOpen, onMarkNotApplicable, onDismiss }) {
  if (!games.length) return null;
  const shown = games.slice(0, 4);
  const kinds = [...new Set(games.map((game) => KIND_LABELS[game.kind]))];
  return (
    <div className="mb-5 flex items-start gap-3 rounded-card border border-border-strong bg-card px-4 py-3 text-sm">
      <AppWindow className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <p>
          {games.length === 1 ? "1 item in your backlog looks" : `${games.length} items in your backlog look`} like{" "}
          {kinds.join(" or ")} rather than games:{" "}
          {shown.map((game, index) => (
            <span key={game.appId}>
              <button type="button" className="underline-offset-2 hover:underline" onClick={() => onOpen(game.appId)}>{game.name}</button>
              {index < shown.length - 1 ? ", " : ""}
            </span>
          ))}
          {games.length > shown.length && ` and ${games.length - shown.length} more`}.
        </p>
        <Button variant="outline" size="sm" className="mt-2" onClick={onMarkNotApplicable}>
          Mark {games.length === 1 ? "it" : `all ${games.length}`} as Other
        </Button>
      </div>
      <button type="button" onClick={onDismiss} aria-label="Dismiss" className="text-muted-foreground hover:text-foreground">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}

export function LibraryView({ library, newAppIds, isSyncing, readOnly = false, isGuest = false, notices = null, onSearch, isBusy, onOpenProfile, onGoHome, homeLabel, onResync, onUpdateGame, onUpdateGames }) {
  const toast = useToast();
  const [urlView] = useState(readViewFromUrl);
  const filters = useGameFilters(library.games);
  const savedViews = useSavedViews(library.profile.steamId, filters, { restoreSelection: !urlView, readOnly });
  const [activeTab, setActiveTab] = useState(() => readPageFromUrl(TABS.map(([id]) => id)) ?? "library");
  useEffect(() => writePageToUrl(activeTab), [activeTab]);
  const [presentation, setPresentationState] = useState(readPresentation);
  const [showFilters, setShowFilters] = useState(false);
  const [isSavingView, setIsSavingView] = useState(false);
  const [activePresetId, setActivePresetId] = useState(null);
  const [detailsAppId, setDetailsAppId] = useState(null);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showFillQueue, setShowFillQueue] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  // New games the banner was dismissed for, per profile. They keep their "New" badge for the
  // week; the banner only comes back for games that arrive after the dismissal.
  const [dismissedNew, setDismissedNew] = useState(() => ({ steamId: library.profile.steamId, ids: readDismissedNew(library.profile.steamId) }));
  const dismissedNewIds = dismissedNew.steamId === library.profile.steamId ? dismissedNew.ids : readDismissedNew(library.profile.steamId);
  const [dismissedNonGames, setDismissedNonGames] = useState(readDismissedNonGames);

  // A shared link's filters win over the remembered saved view.
  const { applyConfiguration } = filters;
  useEffect(() => {
    if (urlView) applyConfiguration(urlView);
  }, [urlView, applyConfiguration]);

  const currentConfiguration = createFilterConfiguration(filters);
  const currentKey = configurationKey(currentConfiguration);
  useEffect(() => {
    writeViewToUrl(currentConfiguration);
    // currentKey (plus page size) captures every change that matters for the URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentKey, filters.pageSize]);

  const activePreset = savedViews.selectedView ? null : PRESET_VIEWS.find((preset) => preset.id === activePresetId) ?? null;
  const appliedView = savedViews.selectedView ?? activePreset;
  const isModified = Boolean(appliedView) && configurationKey(appliedView.configuration) !== currentKey;

  // ---- Updates, with an undo toast for anything that changes status ----
  const gamesRef = useRef(library.games);
  gamesRef.current = library.games;

  const updateGame = useCallback((appId, patch) => {
    const previous = gamesRef.current.find((game) => game.appId === appId);
    onUpdateGame(appId, patch);
    if (previous && "status" in patch && patch.status !== previous.status) {
      const inverse = inversePatch(previous, patch);
      toast.show({
        message: `${previous.name} → ${STATUS_META[patch.status].label}`,
        action: { label: "Undo", onClick: () => onUpdateGame(appId, inverse) },
      });
    }
  }, [onUpdateGame, toast]);

  const updateGamesWithUndo = useCallback(async (changes, message) => {
    if (!changes.length) return;
    const byId = new Map(gamesRef.current.map((game) => [game.appId, game]));
    const inverses = changes
      .filter(({ appId }) => byId.has(appId))
      .map(({ appId, patch }) => ({ appId, patch: inversePatch(byId.get(appId), patch) }));
    const failed = await onUpdateGames(changes.map(({ appId, patch }) => ({ appId, patch })));
    toast.show({
      message: failed ? `${message} (${failed} failed)` : message,
      action: { label: "Undo", onClick: () => onUpdateGames(inverses) },
      duration: 10000,
    });
  }, [onUpdateGames, toast]);

  const queuePositions = useMemo(
    () => new Map(queueOf(library.games).map((game, index) => [game.appId, index + 1])),
    [library.games]
  );

  const actions = useMemo(() => ({
    steamId: library.profile.steamId,
    profileName: library.profile.personaName,
    readOnly,
    games: library.games,
    newAppIds,
    queuePositions,
    openDetails: setDetailsAppId,
    updateGame,
    updateGames: onUpdateGames,
  }), [library.profile.steamId, library.profile.personaName, readOnly, library.games, newAppIds, queuePositions, updateGame, onUpdateGames]);

  const detailsGame = detailsAppId == null ? null : library.games.find((game) => game.appId === detailsAppId) ?? null;

  // ---- Views ----
  const setPresentation = (value) => {
    setPresentationState(value);
    try {
      localStorage.setItem(PRESENTATION_KEY, value);
    } catch {
      /* storage unavailable; the choice just won't persist */
    }
  };

  const applyPreset = (preset) => {
    savedViews.deselect();
    filters.applyConfiguration({ pageSize: filters.pageSize, ...preset.configuration });
    setActivePresetId(preset.id);
    if (!FILTERED_TABS.has(activeTab)) setActiveTab("library");
  };

  const clearAll = () => {
    setActivePresetId(null);
    if (savedViews.selectedView) savedViews.select("");
    else filters.clearFilters();
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      toast.show({ message: "Link to these filters copied", duration: 3000 });
    } catch {
      toast.show({ message: "Couldn't copy automatically. Copy the address bar instead.", duration: 5000 });
    }
  };

  const changePage = (page) => {
    filters.setPage(page);
    document.getElementById("library-results")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const goToTab = (tab) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0 });
  };

  const showStatus = (status) => {
    setActivePresetId(null);
    if (savedViews.selectedView) savedViews.deselect();
    filters.showOnlyStatus(status);
  };

  const showPlaying = () => {
    showStatus("Playing");
    requestAnimationFrame(() => document.getElementById("library-results")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  // ---- Bulk selection (table) — only games still in the filtered list count ----
  const visibleSelection = useMemo(
    () => filters.filteredGames.filter((game) => selectedIds.has(game.appId)),
    [filters.filteredGames, selectedIds]
  );
  const bulkChanges = (patchFor) => visibleSelection.map((game) => ({ appId: game.appId, patch: patchFor(game) })).filter(({ patch }) => patch);
  const bulkSetStatus = (status) =>
    updateGamesWithUndo(
      bulkChanges((game) => (game.status === status ? null : { status })),
      `${visibleSelection.length} games → ${STATUS_META[status].label}`
    );
  const bulkSetPlayedBefore = (value) =>
    updateGamesWithUndo(
      bulkChanges((game) => (game.playedBefore === value ? null : { playedBefore: value })),
      `Played before set to ${value ? "yes" : "no"} for ${visibleSelection.length} games`
    );
  const bulkAddToQueue = () => {
    let next = library.games.reduce((max, game) => Math.max(max, game.priority ?? 0), 0);
    const changes = visibleSelection
      .filter((game) => !(game.priority > 0))
      .map((game) => ({ appId: game.appId, patch: { priority: Math.min(++next, 9999) } }));
    updateGamesWithUndo(changes, `${changes.length} games added to Up Next`);
  };

  // ---- Keyboard shortcuts (status keys only on your own library) ----
  const statusKeys = readOnly ? {} : Object.fromEntries(
    STATUSES.map((status, index) => [
      String(index + 1),
      ({ appId }) => {
        if (appId == null) return false;
        const game = gamesRef.current.find((item) => item.appId === appId);
        if (game && game.status !== status) updateGame(appId, { status });
        return true;
      },
    ])
  );
  const tabIds = TABS.map(([id]) => id);
  useKeyboardShortcuts({
    "/": () => {
      if (!FILTERED_TABS.has(activeTab)) setActiveTab("library");
      requestAnimationFrame(() => document.getElementById("game-search")?.focus());
    },
    "?": () => setShowShortcuts(true),
    "[": () => goToTab(tabIds[(tabIds.indexOf(activeTab) - 1 + tabIds.length) % tabIds.length]),
    "]": () => goToTab(tabIds[(tabIds.indexOf(activeTab) + 1) % tabIds.length]),
    g: () => activeTab === "library" && setPresentation("cards"),
    t: () => activeTab === "library" && setPresentation("table"),
    l: () => activeTab === "library" && setPresentation("list"),
    n: () => activeTab === "library" && filters.page < filters.pageCount && changePage(filters.page + 1),
    p: () => activeTab === "library" && filters.page > 1 && changePage(filters.page - 1),
    d: ({ appId }) => (appId == null ? false : setDetailsAppId(appId)),
    ...statusKeys,
  });

  // Count of the secondary filters that hide behind the "Filters" button on phones.
  const secondaryFilterCount =
    Object.keys(filters.activeFilters).length +
    (filters.playedBefore === null ? 0 : 1) +
    (filters.hasNotes === null ? 0 : 1) +
    (filters.genres.length ? 1 : 0) +
    (filters.deckCompatibility.length ? 1 : 0) +
    (filters.multiplayer === null ? 0 : 1) +
    (filters.notInterested === null ? 0 : 1) +
    (filters.sortColumn ? 1 : 0);
  const hasAnythingToClear = filters.isFiltered || secondaryFilterCount > 0 || Boolean(appliedView);
  const genreOptions = useMemo(
    () => [...new Set(library.games.flatMap((game) => game.genres ?? []))].sort((a, b) => a.localeCompare(b)),
    [library.games]
  );
  // Games marked Other (software, launchers, demos) are kept out of every stat and insight.
  const countedGames = useMemo(() => library.games.filter(isCountable), [library.games]);
  const countedScopedGames = useMemo(() => filters.scopedGames.filter(isCountable), [filters.scopedGames]);
  const newGames = useMemo(() => library.games.filter((game) => newAppIds.has(game.appId)), [library.games, newAppIds]);
  const bannerNewGames = useMemo(() => newGames.filter((game) => !dismissedNewIds.has(game.appId)), [newGames, dismissedNewIds]);
  const dismissNewGames = () => {
    // Only ids still badged are kept, so the list never outgrows the week's new games.
    const ids = new Set([...dismissedNewIds].filter((appId) => newAppIds.has(appId)));
    newGames.forEach((game) => ids.add(game.appId));
    setDismissedNew({ steamId: library.profile.steamId, ids });
    try {
      localStorage.setItem(dismissedNewKey(library.profile.steamId), JSON.stringify([...ids]));
    } catch {
      // Not remembered across visits; the banner just comes back.
    }
  };
  const nonGames = useMemo(
    () => library.games.filter((game) => game.kind && game.kind !== "Game" && game.status === "Backlog" && !dismissedNonGames.has(game.appId)),
    [library.games, dismissedNonGames]
  );
  const dismissNonGames = () => {
    const next = new Set([...dismissedNonGames, ...nonGames.map((game) => game.appId)]);
    setDismissedNonGames(next);
    try {
      localStorage.setItem(DISMISSED_NON_GAMES_KEY, JSON.stringify([...next]));
    } catch {
      // Not remembered across visits; the banner just comes back.
    }
  };
  const markNonGamesNotApplicable = () =>
    updateGamesWithUndo(
      nonGames.map((game) => ({ appId: game.appId, patch: { status: "NotApplicable" } })),
      `${nonGames.length} ${nonGames.length === 1 ? "item" : "items"} → Other`
    );

  const shownStatus = filters.excludedStatuses.length === 0 && filters.selectedStatuses.length === 1 ? filters.selectedStatuses[0] : null;
  const statusIsCustom = !shownStatus && (filters.selectedStatuses.length > 0 || filters.excludedStatuses.length > 0);
  const listTitle = activeTab === "library"
    ? shownStatus ? getStatusMeta(shownStatus).label : statusIsCustom ? "Filtered games" : "All games"
    : PAGE_LABELS[activeTab];
  const filterButtonCount = secondaryFilterCount - (filters.sortColumn ? 1 : 0);

  return (
    <GameActionsProvider value={actions}>
      <div className="min-h-screen lg:grid lg:grid-cols-[256px_minmax(0,1fr)] lg:bg-[linear-gradient(90deg,hsl(var(--rail))_255px,hsl(var(--border))_255px_256px,transparent_256px)]">
        <AppRail
          activeTab={activeTab}
          onTab={goToTab}
          statusCounts={filters.statusCounts}
          selectedStatuses={filters.selectedStatuses}
          excludedStatuses={filters.excludedStatuses}
          onShowStatus={showStatus}
          savedViews={savedViews}
          presets={PRESET_VIEWS}
          activePresetId={activePresetId}
          onSelectView={(id) => { setActivePresetId(null); savedViews.select(id); goToTab("library"); }}
          onApplyPreset={(preset) => { applyPreset(preset); goToTab("library"); }}
          profile={{ ...library.profile, isOwn: !readOnly, isGuest }}
          onSearch={onSearch}
          isBusy={isBusy}
          onShowShortcuts={() => setShowShortcuts(true)}
        />

        <div className="min-w-0">
          <MobileTopBar onSearch={onSearch} isBusy={isBusy} />
          {notices}
          <ProfileSummary
            profile={{ ...library.profile, gameCount: countedGames.length }}
            games={countedGames}
            onResync={onResync}
            isSyncing={isSyncing}
            readOnly={readOnly}
            onGoHome={onGoHome}
            homeLabel={homeLabel}
            actions={
              <DataMenu
                library={library}
                onShowShortcuts={() => setShowShortcuts(true)}
                onApplyImport={readOnly ? undefined : (changes) => updateGamesWithUndo(changes, `Imported changes to ${changes.length} games`)}
              />
            }
          />

          <div className="px-4 pb-28 lg:px-10 lg:pb-12">
            <NewGamesBanner games={bannerNewGames} onOpen={setDetailsAppId} onDismiss={dismissNewGames} />
            <NonGamesBanner games={readOnly ? [] : nonGames} onOpen={setDetailsAppId} onMarkNotApplicable={markNonGamesNotApplicable} onDismiss={dismissNonGames} />

            {activeTab === "library" && (
              <>
                <StatsPanel
                  games={countedScopedGames}
                  libraryCount={countedGames.length}
                  inViewCount={filters.filteredGames.filter(isCountable).length}
                  selectedStatuses={filters.selectedStatuses}
                  onToggleStatus={filters.toggleStatus}
                  isScoped={filters.scopeFilterCount > 0}
                />
                <PlayingNow games={countedGames} onSeeAll={showPlaying} />
              </>
            )}

            {FILTERED_TABS.has(activeTab) && (
              <div className={activeTab === "library" ? "mt-10" : "mt-8"}>
                <div className="sticky top-14 z-20 -mx-4 flex flex-wrap items-center gap-2 border-b border-border bg-background px-4 py-2.5 lg:top-0 lg:-mx-10 lg:gap-2.5 lg:px-10 lg:py-3">
                  <div className="mr-1 flex basis-full items-baseline gap-2 sm:basis-auto">
                    <h2 className="whitespace-nowrap text-xl font-medium tracking-[-0.02em] lg:text-2xl">{listTitle}</h2>
                    {activeTab !== "play-next" && (
                      <span className="font-mono text-sm tabular-nums text-dim" aria-label={`${filters.filteredCount} games`}>
                        {filters.filteredCount.toLocaleString()}
                      </span>
                    )}
                  </div>
                  <SearchField value={filters.searchQuery} onChange={filters.setSearchQuery} />
                  {activeTab !== "play-next" && (
                    <Button variant="outline" size="sm" className="flex-1 sm:hidden" aria-haspopup="dialog" onClick={() => setShowFilters(true)}>
                      Status: <strong className="font-medium">{shownStatus ? getStatusMeta(shownStatus).label : statusIsCustom ? "Custom" : "All"}</strong>
                      <ChevronDown className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 sm:flex-none"
                    aria-haspopup="dialog"
                    onClick={() => setShowFilters(true)}
                    aria-label={`Filters${filterButtonCount ? `, ${filterButtonCount} active` : ""}`}
                  >
                    <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
                    Filters
                    {filterButtonCount > 0 && <span className="rounded-[5px] bg-foreground px-1.5 font-mono text-[13px] tabular-nums text-background">{filterButtonCount}</span>}
                  </Button>
                  <SavedViewsMenu
                    savedViews={{ ...savedViews, select: (id) => { setActivePresetId(null); return savedViews.select(id); } }}
                    activePreset={activePreset}
                    isModified={isModified}
                    onApplyPreset={applyPreset}
                    onClose={clearAll}
                    onStartSave={() => setIsSavingView(true)}
                    onCopyLink={copyLink}
                    readOnly={readOnly}
                    className="max-w-[10rem] shrink-0 px-3 sm:max-w-[16rem]"
                  />
                  {activeTab === "library" && (
                    <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
                      <SortMenu sortColumn={filters.sortColumn} sortDirection={filters.sortDirection} onSortChange={filters.setSort} />
                      {!readOnly && filters.filteredCount > 0 && (
                        <Button variant="outline" size="sm" onClick={() => setShowFillQueue(true)} title="Put these games, in this order, into Up Next">
                          <ListOrdered className="h-4 w-4" aria-hidden="true" />
                          <span className="hidden sm:inline">Queue these</span>
                          <span className="sm:hidden">Queue</span>
                        </Button>
                      )}
                      <div className="ml-auto hidden sm:block">
                        <LayoutToggle options={PRESENTATIONS} value={presentation} onChange={setPresentation} />
                      </div>
                    </div>
                  )}
                </div>

                {isSavingView && !readOnly && (
                  <div className="mt-4">
                    <SaveViewForm
                      defaultName={activePreset ? `${activePreset.name} (mine)` : ""}
                      onSave={async (name) => {
                        const saved = await savedViews.saveAs(name);
                        if (saved) setActivePresetId(null);
                        return saved;
                      }}
                      onCancel={() => setIsSavingView(false)}
                    />
                  </div>
                )}

                <ActiveFilters filters={filters} onClearAll={clearAll} />

                {savedViews.error && (
                  <p role="alert" className="mt-4 flex items-start justify-between gap-3 text-sm text-status-problem">
                    {savedViews.error}
                    <button type="button" onClick={savedViews.dismissError} aria-label="Dismiss" className="text-muted-foreground hover:text-foreground">
                      <X className="h-4 w-4" />
                    </button>
                  </p>
                )}
              </div>
            )}

            {activeTab === "library" && (
              <section aria-label="Games" id="library-results" className="mt-5 scroll-mt-32 lg:scroll-mt-20">
                <p className="sr-only" aria-live="polite">
                  {filters.isFiltered
                    ? `${filters.filteredCount.toLocaleString()} of ${library.games.length.toLocaleString()} games`
                    : `${filters.filteredCount.toLocaleString()} games`}
                </p>
                {presentation === "table" && !readOnly && (
                  <BulkActionsBar
                    count={visibleSelection.length}
                    matchingCount={filters.filteredCount}
                    onSelectAllMatching={() => setSelectedIds(new Set(filters.filteredGames.map((game) => game.appId)))}
                    onClear={() => setSelectedIds(new Set())}
                    onSetStatus={bulkSetStatus}
                    onSetPlayedBefore={bulkSetPlayedBefore}
                    onAddToQueue={bulkAddToQueue}
                  />
                )}

                {filters.filteredCount === 0 ? (
                  <div className="flex flex-col items-center gap-4 rounded-card border border-dashed border-border-strong px-4 py-16 text-center">
                    <p className="text-muted-foreground">No games match these filters.</p>
                    <Button variant="outline" size="sm" onClick={clearAll}>
                      Clear all filters
                    </Button>
                  </div>
                ) : presentation === "cards" ? (
                  <GameGrid games={filters.pageItems} onUpdateGame={updateGame} />
                ) : presentation === "list" ? (
                  <GameList games={filters.pageItems} onUpdateGame={updateGame} />
                ) : (
                  <GameTable
                    games={filters.pageItems}
                    sortColumn={filters.sortColumn}
                    sortDirection={filters.sortDirection}
                    onSortChange={filters.setSort}
                    onUpdateGame={updateGame}
                    selectedIds={selectedIds}
                    onSelectionChange={setSelectedIds}
                  />
                )}

                <Pagination
                  page={filters.page}
                  pageCount={filters.pageCount}
                  pageSize={filters.pageSize}
                  total={filters.filteredCount}
                  rangeStart={filters.rangeStart}
                  rangeEnd={filters.rangeEnd}
                  onPageChange={changePage}
                  onPageSizeChange={filters.setPageSize}
                />
              </section>
            )}
            {activeTab === "play-next" && (
              <section aria-label="Play next" className="mt-6">
                <PlayNext
                  games={countedScopedGames}
                  allGames={library.games}
                  onFillQueue={() => setShowFillQueue(true)}
                  onUpdateGamesWithUndo={updateGamesWithUndo}
                />
              </section>
            )}
            {activeTab === "activity" && (
              <section aria-label="Activity" className="mt-8">
                <ActivityTab games={countedGames} />
              </section>
            )}
            {activeTab === "history" && (
              <section aria-label="History" className="mt-8">
                <HistoryTab steamId={library.profile.steamId} games={countedGames} />
              </section>
            )}
            {activeTab === "wishlist" && (
              <section aria-label="Wishlist" className="mt-8">
                <WishlistTab steamId={library.profile.steamId} games={library.games} />
              </section>
            )}
            {activeTab === "compare" && (
              <section aria-label="Compare" className="mt-8">
                <CompareTab profile={library.profile} games={countedGames} onOpenProfile={onOpenProfile} />
              </section>
            )}
            {activeTab === "metrics" && (
              <section aria-label="Metrics" className="mt-6">
                <MetricsDashboard games={countedGames} scopedGames={countedScopedGames} filteredGames={filters.filteredGames.filter(isCountable)} />
              </section>
            )}
            <SiteFooter />
          </div>
        </div>
      </div>

      <MobileTabBar activeTab={activeTab} onTab={goToTab} />
      <FiltersPanel
        open={showFilters}
        onOpenChange={setShowFilters}
        filters={filters}
        genreOptions={genreOptions}
        onClearAll={clearAll}
        resultCount={filters.filteredCount}
        statusesShown={activeTab !== "play-next"}
      />
      <GameDetailsDialog game={detailsGame} onOpenChange={(open) => !open && setDetailsAppId(null)} />
      <KeyboardShortcuts open={showShortcuts} onOpenChange={setShowShortcuts} />
      {!readOnly && (
        <FillQueueDialog
          open={showFillQueue}
          onOpenChange={setShowFillQueue}
          games={filters.filteredGames}
          allGames={library.games}
          filters={filters}
          onApply={updateGamesWithUndo}
          onEditFilters={activeTab === "library" ? null : () => { setShowFillQueue(false); goToTab("library"); }}
        />
      )}
    </GameActionsProvider>
  );
}
