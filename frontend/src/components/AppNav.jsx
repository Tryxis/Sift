import { useState } from "react";
import { Activity, ArrowLeftRight, BarChart3, Heart, History, Keyboard, LayoutGrid, MoreHorizontal, Palette, Search, SkipForward } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { STATUSES, STATUS_META } from "@/lib/status";
import { cn } from "@/lib/utils";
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

/** Look up any public Steam profile: a profile link, a custom URL name or a SteamID64. */
export function LookupDialog({ open, onOpenChange, onSearch, isBusy }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <div className="space-y-4 p-5 sm:p-6">
          <div className="pr-10">
            <DialogTitle className="font-display text-xl font-medium tracking-tight">Look up a Steam profile</DialogTitle>
            <DialogDescription className="mt-1 text-sm text-muted-foreground">
              Paste a profile link, a custom URL name or a SteamID64. Other people&apos;s libraries open read-only.
            </DialogDescription>
          </div>
          <ProfileSearch
            size="large"
            isBusy={isBusy}
            onSubmit={(value) => {
              onSearch(value);
              onOpenChange(false);
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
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
  const [lookupOpen, setLookupOpen] = useState(false);
  const statusFilterIsPlain = excludedStatuses.length === 0 && selectedStatuses.length <= 1;
  const shownStatus = statusFilterIsPlain ? selectedStatuses[0] ?? null : undefined;
  const onLibrary = activeTab === "library";
  const statuses = STATUSES.filter((status) => status !== "NotApplicable" || statusCounts[status] > 0);
  const userViews = savedViews.views ?? [];

  return (
    <nav aria-label="Sift" className="sticky top-0 hidden h-screen flex-col gap-5 overflow-y-auto border-r border-border bg-rail px-3 py-5 no-scrollbar lg:flex">
      <SiftLogo className="px-2.5" />
      <button
        type="button"
        onClick={() => setLookupOpen(true)}
        className="flex h-11 shrink-0 items-center gap-2.5 rounded-well border border-border bg-background px-3 fine:h-10 text-left text-sm text-dim transition-colors hover:border-border-strong hover:text-muted-foreground"
      >
        <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
        Look up a Steam profile
      </button>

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
      <LookupDialog open={lookupOpen} onOpenChange={setLookupOpen} onSearch={onSearch} isBusy={isBusy} />
    </nav>
  );
}

/** The phone's top bar: the logo, profile lookup and the session menu. Under 1024px. */
export function MobileTopBar({ onSearch, isBusy }) {
  const [lookupOpen, setLookupOpen] = useState(false);
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-1 border-b border-border bg-background pl-4 pr-2 lg:hidden">
      <SiftLogo className="mr-auto" />
      <button
        type="button"
        onClick={() => setLookupOpen(true)}
        aria-label="Look up a Steam profile"
        className="flex h-11 w-11 items-center justify-center rounded-xl text-muted-foreground hover:text-foreground"
      >
        <Search className="h-5 w-5" aria-hidden="true" />
      </button>
      <SessionControls compact />
      <LookupDialog open={lookupOpen} onOpenChange={setLookupOpen} onSearch={onSearch} isBusy={isBusy} />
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
