import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronDown, EyeOff, GripVertical, LayoutGrid, ListOrdered, ListPlus, ListX, Rows3, Shuffle, SlidersHorizontal, ThumbsUp, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { CoverThumb, EmptyState, LayoutToggle, Meter, PageSection, Panel, Segmented } from "@/components/ui/page";
import { minutesToHours } from "@/lib/format";
import { addToQueuePatch, clearQueue, moveInQueue, queueOf } from "@/lib/queue";
import { useSortable } from "@/hooks/useSortable";
import { cn } from "@/lib/utils";
import { heroSources } from "@/lib/covers";
import { useGameActions } from "./GameActions";

const LENGTHS = [
  { id: "any", label: "Any length", test: () => true },
  { id: "short", label: "Short", hint: "under 10h", test: (h) => h != null && h < 10 },
  { id: "medium", label: "Medium", hint: "10 to 30h", test: (h) => h != null && h >= 10 && h <= 30 },
  { id: "long", label: "Long", hint: "30h+", test: (h) => h != null && h > 30 },
];

const WEIGHTS_KEY = "sift:playNextWeights";
const DEFAULT_WEIGHTS = { quality: 60, shortness: 25, confidence: 15 };
// The three things a match score blends. `tone` ties each slider to its slice of the mix bar.
const FACTORS = [
  {
    key: "quality",
    label: "Review score",
    question: "How well reviewed is it?",
    tone: "bg-accent",
    describe: (game) => `${Math.round(game.reviewScore)}% positive`,
  },
  {
    key: "shortness",
    label: "Shortness",
    question: "Could you finish it soon?",
    tone: "bg-accent/55",
    describe: (game) => (game.timeToBeatMainMinutes == null ? "no estimate" : `about ${minutesToHours(game.timeToBeatMainMinutes)}h`),
  },
  {
    key: "confidence",
    label: "Popularity",
    question: "Do lots of players back that score?",
    tone: "bg-accent/25",
    describe: (game) => `${(game.reviewCount ?? 0).toLocaleString()} reviews`,
  },
];

const PRESETS = [
  { id: "balanced", label: "Balanced", weights: DEFAULT_WEIGHTS },
  { id: "rated", label: "Best reviewed", weights: { quality: 100, shortness: 0, confidence: 0 } },
  { id: "quick", label: "Quick to finish", weights: { quality: 35, shortness: 65, confidence: 0 } },
  { id: "crowd", label: "Crowd favourites", weights: { quality: 50, shortness: 0, confidence: 50 } },
];
const presetFor = (weights) =>
  PRESETS.find((preset) => FACTORS.every(({ key }) => preset.weights[key] === weights[key]))?.id ?? "custom";

/** Each factor's share of the match, 0–1. All zero means nothing counts. */
function shares(weights) {
  const total = FACTORS.reduce((sum, { key }) => sum + weights[key], 0);
  return Object.fromEntries(FACTORS.map(({ key }) => [key, total ? weights[key] / total : 0]));
}

function readWeights() {
  try {
    return { ...DEFAULT_WEIGHTS, ...JSON.parse(localStorage.getItem(WEIGHTS_KEY) ?? "{}") };
  } catch {
    return DEFAULT_WEIGHTS;
  }
}

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const mainHours = (game) => (game.timeToBeatMainMinutes == null ? null : minutesToHours(game.timeToBeatMainMinutes));

/** How a game does on each factor, 0–1; games with no length estimate get a neutral shortness. */
function rankParts(game) {
  const hours = game.timeToBeatMainMinutes == null ? null : game.timeToBeatMainMinutes / 60;
  return {
    quality: clamp01((game.reviewScore - 50) / 50),
    shortness: hours == null ? 0.5 : clamp01(1 - Math.log10(Math.max(hours, 1)) / 2), // 1h → 1, 100h → 0
    confidence: clamp01(Math.log10((game.reviewCount ?? 0) + 1) / 5.5), // ~300k reviews → 1
  };
}

/** 0–1 match: each factor's result, weighted by its share. */
function rankScore(game, weights) {
  const parts = rankParts(game);
  const share = shares(weights);
  return FACTORS.reduce((sum, { key }) => sum + parts[key] * share[key], 0);
}

const QUEUE_LAYOUTS = [
  ["cards", "Cards", LayoutGrid],
  ["list", "List", Rows3],
];
const QUEUE_LAYOUT_KEY = "sift:queue-layout";

function readQueueLayout() {
  try {
    return localStorage.getItem(QUEUE_LAYOUT_KEY) === "list" ? "list" : "cards";
  } catch {
    return "cards";
  }
}

const VIEW_KEY = "sift:play-next-view";
const VIEWS = ["queue", "suggestions"];

function readView() {
  try {
    return localStorage.getItem(VIEW_KEY) === "suggestions" ? "suggestions" : "queue";
  } catch {
    return "queue";
  }
}

/** Up next and Suggestions as two tabs, each with its count; arrow keys move between them. */
function ViewTabs({ view, onChange, counts }) {
  const labels = { queue: "Up next", suggestions: "Suggestions" };
  const onKeyDown = (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const next = VIEWS[(VIEWS.indexOf(view) + (event.key === "ArrowRight" ? 1 : VIEWS.length - 1)) % VIEWS.length];
    onChange(next);
    document.getElementById(`play-next-tab-${next}`)?.focus();
  };
  return (
    <div role="tablist" aria-label="Play next" className="flex gap-6 border-b border-border" onKeyDown={onKeyDown}>
      {VIEWS.map((id) => {
        const selected = view === id;
        return (
          <button
            key={id}
            id={`play-next-tab-${id}`}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={`play-next-panel-${id}`}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(id)}
            className={cn(
              "-mb-px inline-flex h-12 items-center gap-2 border-b-2 text-[17px] font-medium tracking-[-0.01em] transition-colors fine:h-11",
              selected ? "border-accent text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {labels[id]}
            <span className={cn("rounded-md px-1.5 font-mono text-[13px] tabular-nums", selected ? "bg-accent/15 text-accent" : "bg-muted text-muted-foreground")}>
              {counts[id].toLocaleString()}
            </span>
          </button>
        );
      })}
    </div>
  );
}

const DRAG_HINT = "Drag to reorder. On touch, press and hold first.";

/** The running order, as covers or rows. Drag to reorder, or use each game's move and remove buttons. */
function QueueView({ queue, layout, onUpdateGames, onOpen, readOnly }) {
  const byId = useMemo(() => new Map(queue.map((game) => [game.appId, game])), [queue]);
  const sortable = useSortable({
    ids: queue.map((game) => game.appId),
    onMove: (from, to) => onUpdateGames(moveInQueue(queue, from, to)),
    disabled: readOnly || queue.length < 2,
  });

  if (!queue.length) {
    return (
      <EmptyState
        title={readOnly ? "Nothing queued" : "Nothing queued yet"}
        art={
          <span className="flex gap-1.5" aria-hidden="true">
            {[0, 1, 2].map((index) => (
              <span key={index} className="flex h-[60px] w-10 items-start justify-start rounded-md border border-dashed border-border-strong p-1 font-mono text-[13px] text-dim">{index + 1}</span>
            ))}
          </span>
        }
      >
        {readOnly
          ? "This library has no running order."
          : "Fill it from your Library's filters and sort, pick from Suggestions, or use Add to Up Next in any game's details."}
      </EmptyState>
    );
  }

  const games = sortable.ids.map((id) => byId.get(id)).filter(Boolean);
  const dragged = sortable.draggingId == null ? null : byId.get(sortable.draggingId);
  const draggable = !readOnly && queue.length > 1;
  const isList = layout === "list";
  // While lifted, an item leaves a dashed gap where it will land.
  const liftClass = "select-none [-webkit-touch-callout:none] data-[dragging]:opacity-30 data-[dragging]:[outline:1px_dashed_hsl(var(--border-strong))] data-[dragging]:outline-offset-4";

  const moveButtons = (game, index) => (
    <>
      <Button variant={isList ? "ghost" : "outline"} size="icon" aria-label={`Move ${game.name} earlier`} disabled={index === 0} onClick={() => onUpdateGames(moveInQueue(queue, index, index - 1))}>
        {isList ? <ArrowUp className="h-4 w-4" /> : <ArrowLeft className="h-4 w-4" />}
      </Button>
      <Button variant={isList ? "ghost" : "outline"} size="icon" aria-label={`Move ${game.name} later`} disabled={index === queue.length - 1} onClick={() => onUpdateGames(moveInQueue(queue, index, index + 1))}>
        {isList ? <ArrowDown className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
      </Button>
      <Button variant="ghost" size="icon" className={isList ? "" : "ml-auto"} aria-label={`Remove ${game.name} from Up Next`} onClick={() => onUpdateGames([{ appId: game.appId, patch: { priority: 0 } }])}>
        <X className="h-4 w-4" />
      </Button>
    </>
  );

  return (
    <>
      {isList ? (
        <Panel as="ol" className="divide-y divide-border" aria-describedby={draggable ? "queue-drag-hint" : undefined}>
          {games.map((game, index) => {
            const hours = mainHours(game);
            return (
              <li
                key={game.appId}
                data-app-id={game.appId}
                {...(draggable ? sortable.itemProps(game.appId) : {})}
                className={cn("grid grid-cols-[20px_28px_40px_minmax(0,1fr)_auto] items-center gap-2 bg-card px-2 py-2 sm:grid-cols-[28px_28px_40px_minmax(0,1fr)_auto] sm:gap-3 sm:px-4", draggable && "fine:cursor-grab", liftClass)}
              >
                <span className="text-center font-mono text-[13px] tabular-nums text-accent">{index + 1}</span>
                <span className={cn("flex justify-center text-dim", !draggable && "invisible")} aria-hidden="true"><GripVertical className="h-4 w-4" /></span>
                <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => onOpen(game.appId)} className="block w-10">
                  <CoverThumb appId={game.appId} name={game.name} headerImageUrl={game.headerImageUrl} capsuleImageUrl={game.capsuleImageUrl} className="w-10 rounded" />
                </button>
                <button type="button" onClick={() => onOpen(game.appId)} className="min-w-0 text-left">
                  <span className="block truncate text-[15px] hover:underline">{game.name}</span>
                  <span className="block font-mono text-[13px] text-muted-foreground">{hours == null ? "No estimate" : `${hours}h main story`}</span>
                </button>
                {!readOnly ? <span className="flex" data-no-drag>{moveButtons(game, index)}</span> : <span />}
              </li>
            );
          })}
        </Panel>
      ) : (
        <ol className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6" aria-describedby={draggable ? "queue-drag-hint" : undefined}>
          {games.map((game, index) => {
            const hours = mainHours(game);
            return (
              <li key={game.appId} className={cn("min-w-0 rounded-xl", draggable && "fine:cursor-grab", liftClass)} data-app-id={game.appId} {...(draggable ? sortable.itemProps(game.appId) : {})}>
                <button type="button" onClick={() => onOpen(game.appId)} className={cn("zoom-on-hover group relative block w-full overflow-hidden rounded-xl text-left", draggable && "fine:cursor-grab")} aria-label={`${index + 1}. ${game.name}. Open details`}>
                  <CoverThumb appId={game.appId} name={game.name} headerImageUrl={game.headerImageUrl} capsuleImageUrl={game.capsuleImageUrl} className="pointer-events-none rounded-xl" />
                  <span className="absolute left-2 top-2 flex h-8 min-w-8 items-center justify-center rounded-lg bg-accent px-2 font-mono text-[15px] font-medium text-accent-foreground">{index + 1}</span>
                </button>
                <p className="mt-3 truncate text-[15px] font-medium" title={game.name}>{game.name}</p>
                <p className="font-mono text-[13px] text-muted-foreground">{hours == null ? "No estimate" : `${hours}h main story`}</p>
                {!readOnly && <div className="mt-2 flex gap-1" data-no-drag>{moveButtons(game, index)}</div>}
              </li>
            );
          })}
        </ol>
      )}
      {draggable && <p id="queue-drag-hint" className="text-[13px] text-dim">{DRAG_HINT}</p>}
      {dragged && sortable.overlaySize && createPortal(
        <div
          ref={sortable.overlayRef}
          aria-hidden="true"
          className="pointer-events-none fixed left-0 top-0 z-[100] cursor-grabbing will-change-transform"
          style={{ width: sortable.overlaySize.width }}
        >
          {isList ? (
            <div className="flex items-center gap-3 rounded-well border border-accent/60 bg-popover px-3 py-2 shadow-[0_16px_40px_hsl(30_20%_2%/0.7)]" style={{ height: sortable.overlaySize.height }}>
              <GripVertical className="h-4 w-4 text-dim" />
              <CoverThumb appId={dragged.appId} name={dragged.name} headerImageUrl={dragged.headerImageUrl} capsuleImageUrl={dragged.capsuleImageUrl} className="w-10 rounded" />
              <span className="min-w-0 truncate text-[15px]">{dragged.name}</span>
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl shadow-[0_20px_50px_hsl(30_20%_2%/0.75)] ring-1 ring-accent/60">
              <CoverThumb appId={dragged.appId} name={dragged.name} headerImageUrl={dragged.headerImageUrl} capsuleImageUrl={dragged.capsuleImageUrl} className="rounded-xl" />
            </div>
          )}
        </div>,
        document.body
      )}
    </>
  );
}

/** Asks before emptying the queue, since a stray click would lose a running order built by hand. */
function ClearQueueDialog({ open, onOpenChange, count, onConfirm }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <div className="space-y-5 p-5 sm:p-6">
          <div className="pr-12">
            <DialogTitle className="font-display text-[19px] font-medium tracking-[-0.02em]">Clear Up Next?</DialogTitle>
            <DialogDescription className="mt-1.5 text-[15px] text-muted-foreground">
              This removes all {count} {count === 1 ? "game" : "games"} from your running order. The games stay in your library.
            </DialogDescription>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button onClick={() => { onConfirm(); onOpenChange(false); }}>
              <ListX className="h-4 w-4" aria-hidden="true" />
              Clear {count} {count === 1 ? "game" : "games"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The match score explained and tuned: presets, a bar showing how the score is split, and a
 * slider per factor. Sliders are relative, so each one shows its share of the whole.
 */
function WeightsPanel({ weights, onChange }) {
  const share = shares(weights);
  const allOff = FACTORS.every(({ key }) => weights[key] === 0);
  const preset = presetFor(weights);
  return (
    <Panel className="space-y-5 p-4 sm:p-5">
      <div className="space-y-1.5">
        <h3 className="text-[15px] font-medium">How suggestions are ranked</h3>
        <p className="max-w-[68ch] text-[15px] text-muted-foreground">
          Each game gets a match score out of 100, built from the three things below. The sliders set how much each one counts
          compared with the others, so turning one up shrinks the share of the rest.
        </p>
      </div>

      <Segmented
        label="Ranking preset"
        options={[...PRESETS, ...(preset === "custom" ? [{ id: "custom", label: "Custom" }] : [])]}
        value={preset}
        onChange={(id) => id !== "custom" && onChange(PRESETS.find((option) => option.id === id).weights)}
      />

      <div className="space-y-2">
        <p className="text-[13px] text-muted-foreground">What the match score is made of</p>
        {allOff ? (
          <p className="rounded-well border border-dashed border-border-strong px-3 py-2 text-[13px] text-muted-foreground">
            Everything is off, so every game scores the same. Turn a slider up to rank them.
          </p>
        ) : (
          <>
            <div className="flex h-3 overflow-hidden rounded-full bg-border" aria-hidden="true">
              {FACTORS.map(({ key, tone }) => (
                <span key={key} className={cn("h-full transition-[width] duration-300 ease-out", tone)} style={{ width: `${share[key] * 100}%` }} />
              ))}
            </div>
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-[13px]">
              {FACTORS.map(({ key, label, tone }) => (
                <li key={key} className="flex items-center gap-1.5">
                  <span className={cn("h-2.5 w-2.5 rounded-sm", tone)} aria-hidden="true" />
                  {label} <span className="font-mono tabular-nums text-muted-foreground">{Math.round(share[key] * 100)}%</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="grid gap-5 border-t border-border pt-5 sm:grid-cols-3">
        {FACTORS.map(({ key, label, question, tone }) => (
          <label key={key} className="block space-y-2">
            <span className="flex items-center justify-between gap-2 text-[15px]">
              <span className="flex items-center gap-2">
                <span className={cn("h-2.5 w-2.5 rounded-sm", tone)} aria-hidden="true" />
                {label}
              </span>
              <span className="font-mono text-[13px] tabular-nums text-muted-foreground">
                {weights[key] === 0 ? "off" : `${Math.round(share[key] * 100)}% of score`}
              </span>
            </span>
            <span className="block text-[13px] text-foreground/80">{question}</span>
            <input
              type="range"
              min="0"
              max="100"
              step="5"
              value={weights[key]}
              aria-valuetext={weights[key] === 0 ? "Off" : `${Math.round(share[key] * 100)} percent of the match score`}
              onChange={(event) => onChange({ ...weights, [key]: Number(event.target.value) })}
              className="h-6 w-full accent-[hsl(var(--accent))]"
            />
            <span className="flex justify-between text-[13px] text-dim" aria-hidden="true"><span>Ignore</span><span>Counts most</span></span>
          </label>
        ))}
      </div>
    </Panel>
  );
}

/** Why a game scored what it did: each factor's points out of the most it could give. */
function MatchBreakdown({ game, weights }) {
  const parts = rankParts(game);
  const share = shares(weights);
  const counted = FACTORS.filter(({ key }) => share[key] > 0);
  if (!counted.length) return null;
  return (
    <ul className="space-y-1.5" aria-label="Why it matches">
      {counted.map(({ key, label, tone, describe }) => (
        <li key={key} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 text-[13px]">
          <span className="min-w-0 truncate text-muted-foreground">
            <span className="text-foreground">{label}</span> · {describe(game)}
          </span>
          <span className="font-mono tabular-nums text-muted-foreground">
            <span className="text-foreground">{Math.round(parts[key] * share[key] * 100)}</span>/{Math.round(share[key] * 100)}
          </span>
          <Meter percent={parts[key] * 100} barClassName={tone} className="col-span-2 h-1" />
        </li>
      ))}
    </ul>
  );
}

/** The best match (or the one Pick for me drew) as one wide card: the art, why it ranks, and the two things to do with it. */
function FeaturedPick({ entry, weights, isPicked, onOpen, onQueue, onNotInterested, readOnly }) {
  const { game, score } = entry;
  const hours = mainHours(game);
  const [artIndex, setArtIndex] = useState(0);
  const art = heroSources(game);
  return (
    <Panel className="enter grid overflow-hidden md:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]" aria-live="polite">
      <button type="button" onClick={() => onOpen(game.appId)} className="zoom-on-hover relative block aspect-[16/7] overflow-hidden bg-card-2 md:aspect-auto md:min-h-[260px]" aria-label={`${game.name}. Open details`}>
        {artIndex < art.length && (
          <img key={art[artIndex]} src={art[artIndex]} alt="" onError={() => setArtIndex((index) => index + 1)} className="absolute inset-0 h-full w-full object-cover" />
        )}
      </button>
      <div className="flex flex-col gap-4 p-5 sm:p-6">
        <p className="inline-flex items-center gap-2 text-[13px] font-medium text-accent">
          <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
          {isPicked ? "Picked for you" : "Top match"}
        </p>
        <div>
          <h3 className="font-display text-[19px] font-medium leading-tight tracking-[-0.02em] sm:text-[22px]">{game.name}</h3>
          <p className="mt-2 text-[15px] text-muted-foreground">
            Unplayed, {Math.round(game.reviewScore)}% positive{hours != null ? `, about ${hours}h to finish` : ""}.
          </p>
        </div>
        <div className="space-y-2">
          <div className="flex justify-between text-[13px] text-muted-foreground"><span>Match</span><span className="font-mono text-foreground">{Math.round(score * 100)}<span className="text-muted-foreground">/100</span></span></div>
          <Meter percent={score * 100} />
        </div>
        <MatchBreakdown game={game} weights={weights} />
        <div className="mt-auto flex flex-wrap gap-2">
          {!readOnly && (
            <Button onClick={() => onQueue(game.appId)}>
              <ListPlus className="h-4 w-4" aria-hidden="true" />
              Add to Up Next
            </Button>
          )}
          <Button variant="outline" onClick={() => onOpen(game.appId)}>See details</Button>
          {!readOnly && (
            <Button variant="ghost" size="icon" aria-label={`Not interested in ${game.name}`} title="Not interested: hide from suggestions" onClick={() => onNotInterested(game.appId)}>
              <EyeOff className="h-4 w-4" />
            </Button>
          )}
        </div>
      </div>
    </Panel>
  );
}

/** Unplayed, rated backlog games ranked by adjustable weights. Uses the filter scope, not the status filter. */
export function PlayNext({ games, allGames, onFillQueue, onUpdateGamesWithUndo }) {
  const { openDetails, updateGames, readOnly } = useGameActions();
  const [queueLayout, setQueueLayoutState] = useState(readQueueLayout);
  const [confirmClear, setConfirmClear] = useState(false);
  const [view, setViewState] = useState(readView);
  const setView = (next) => {
    setViewState(next);
    try {
      localStorage.setItem(VIEW_KEY, next);
    } catch {
      /* not essential */
    }
  };
  const setQueueLayout = (next) => {
    setQueueLayoutState(next);
    try {
      localStorage.setItem(QUEUE_LAYOUT_KEY, next);
    } catch {
      /* not essential */
    }
  };
  const [length, setLength] = useState("any");
  const [weights, setWeightsState] = useState(readWeights);
  const [showWeights, setShowWeights] = useState(false);
  const [pickedId, setPickedId] = useState(null);
  const [showHidden, setShowHidden] = useState(false);

  const setWeights = (next) => {
    setWeightsState(next);
    try {
      localStorage.setItem(WEIGHTS_KEY, JSON.stringify(next));
    } catch {
      /* not essential */
    }
  };

  const queue = useMemo(() => queueOf(allGames), [allGames]);
  const lengthTest = LENGTHS.find((option) => option.id === length).test;

  const ranked = useMemo(
    () =>
      games
        .filter((game) => game.status === "Backlog" && game.playtimeForeverMinutes === 0 && game.reviewScore != null && !(game.priority > 0) && !game.notInterested)
        .filter((game) => lengthTest(game.timeToBeatMainMinutes == null ? null : game.timeToBeatMainMinutes / 60))
        .map((game) => ({ game, score: rankScore(game, weights) }))
        .sort((a, b) => b.score - a.score || a.game.name.localeCompare(b.game.name)),
    [games, weights, lengthTest]
  );

  const hidden = useMemo(
    () => allGames.filter((game) => game.notInterested).sort((a, b) => a.name.localeCompare(b.name)),
    [allGames]
  );
  const setNotInterested = (appId, value) => updateGames([{ appId, patch: { notInterested: value } }]);
  const addToQueue = (appId) => updateGames([{ appId, patch: addToQueuePatch(allGames) }]);

  // Random pick, weighted towards the top of the list; it takes the featured card.
  const pickForMe = () => {
    const pool = ranked.slice(0, Math.max(10, Math.ceil(ranked.length / 3)));
    setPickedId(pool[Math.floor(Math.random() ** 1.5 * pool.length)].game.appId);
  };
  const featured = ranked.find((entry) => entry.game.appId === pickedId) ?? ranked[0] ?? null;
  const rest = ranked.filter((entry) => entry !== featured);
  const queuedHours = queue.reduce((sum, game) => sum + (game.timeToBeatMainMinutes ?? 0), 0);

  return (
    <div className="space-y-6">
      <ViewTabs view={view} onChange={setView} counts={{ queue: queue.length, suggestions: ranked.length }} />
      {view === "queue" && (
      <div role="tabpanel" id="play-next-panel-queue" aria-labelledby="play-next-tab-queue">
      <PageSection
        id="up-next"
        description={
          queue.length
            ? `${queue.length} ${queue.length === 1 ? "game" : "games"} in order${queuedHours ? `, about ${minutesToHours(queuedHours)}h of main story` : ""}.`
            : readOnly ? "This library's running order." : "Your own running order, saved with your library."
        }
        actions={
          <>
            {!readOnly && (
              <Button variant="outline" size="sm" onClick={onFillQueue}>
                <ListOrdered className="h-4 w-4" aria-hidden="true" />
                Fill from Library
              </Button>
            )}
            {!readOnly && queue.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                aria-haspopup="dialog"
                onClick={() => setConfirmClear(true)}
              >
                <ListX className="h-4 w-4" aria-hidden="true" />
                Clear
              </Button>
            )}
            {queue.length > 0 && <LayoutToggle options={QUEUE_LAYOUTS} value={queueLayout} onChange={setQueueLayout} />}
          </>
        }
      >
        <QueueView queue={queue} layout={queueLayout} onUpdateGames={updateGames} onOpen={openDetails} readOnly={readOnly} />
        {!readOnly && (
          <ClearQueueDialog
            open={confirmClear && queue.length > 0}
            onOpenChange={setConfirmClear}
            count={queue.length}
            onConfirm={() => onUpdateGamesWithUndo(clearQueue(queue), `Up Next cleared (${queue.length} ${queue.length === 1 ? "game" : "games"})`)}
          />
        )}
      </PageSection>
      </div>
      )}

      {view === "suggestions" && (
      <div role="tabpanel" id="play-next-panel-suggestions" aria-labelledby="play-next-tab-suggestions">
      <PageSection
        id="suggestions"
        description="Unplayed backlog games with a review score, best match first. Search and range filters apply."
        actions={
          <>
            <Button variant="outline" size="sm" onClick={() => setShowWeights((shown) => !shown)} aria-expanded={showWeights}>
              <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
              Tune ranking
            </Button>
            {ranked.length > 1 && (
              <Button size="sm" onClick={pickForMe}>
                <Shuffle className="h-4 w-4" aria-hidden="true" />
                Pick for me
              </Button>
            )}
          </>
        }
      >
        <Segmented label="Game length" options={LENGTHS} value={length} onChange={(id) => { setLength(id); setPickedId(null); }} />
        {showWeights && <WeightsPanel weights={weights} onChange={setWeights} />}

        {featured ? (
          <>
            <FeaturedPick
              key={featured.game.appId}
              entry={featured}
              weights={weights}
              isPicked={featured.game.appId === pickedId}
              onOpen={openDetails}
              onQueue={addToQueue}
              onNotInterested={(appId) => setNotInterested(appId, true)}
              readOnly={readOnly}
            />
            {rest.length > 0 && (
              <Panel as="ol" className="divide-y divide-border">
                {rest.map(({ game, score }, index) => {
                  const hours = mainHours(game);
                  return (
                    <li key={game.appId} data-app-id={game.appId} className="grid grid-cols-[20px_40px_minmax(0,1fr)_auto] items-center gap-2.5 px-3 py-2.5 sm:grid-cols-[32px_40px_minmax(0,1fr)_140px_auto] sm:gap-4 sm:px-5">
                      <span className="font-mono text-[13px] tabular-nums text-dim">{index + 2}</span>
                      <button type="button" tabIndex={-1} aria-hidden="true" onClick={() => openDetails(game.appId)} className="block w-10">
                        <CoverThumb appId={game.appId} name={game.name} headerImageUrl={game.headerImageUrl} capsuleImageUrl={game.capsuleImageUrl} className="w-10 rounded" />
                      </button>
                      <button type="button" onClick={() => openDetails(game.appId)} className="min-w-0 text-left">
                        <span className="line-clamp-2 break-words text-[15px] hover:underline sm:line-clamp-1">{game.name}</span>
                        <span className="mt-0.5 flex gap-3 whitespace-nowrap font-mono text-[13px] tabular-nums text-muted-foreground">
                          <span className="flex items-center gap-1"><ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only">Reviews </span>{Math.round(game.reviewScore)}%</span>
                          <span>{hours == null ? "No estimate" : `${hours}h`}</span>
                        </span>
                      </button>
                      <span className="hidden items-center gap-2.5 sm:flex" title="Match: how well it fits your ranking">
                        <Meter percent={score * 100} className="flex-1" />
                        <span className="w-7 text-right font-mono text-[13px] tabular-nums text-muted-foreground">{Math.round(score * 100)}</span>
                      </span>
                      {!readOnly ? (
                        <span className="flex">
                          <Button variant="ghost" size="icon" aria-label={`Not interested in ${game.name}`} title="Not interested: hide from suggestions" onClick={() => setNotInterested(game.appId, true)}>
                            <EyeOff className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" aria-label={`Add ${game.name} to Up Next`} title="Add to Up Next" onClick={() => addToQueue(game.appId)}>
                            <ListPlus className="h-4 w-4" />
                          </Button>
                        </span>
                      ) : <span />}
                    </li>
                  );
                })}
              </Panel>
            )}
          </>
        ) : (
          <EmptyState title="No suggestions">
            No unplayed, rated backlog games match{length === "any" ? " the current filters" : " this length and the current filters"}.
          </EmptyState>
        )}

        {hidden.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setShowHidden((shown) => !shown)}
              aria-expanded={showHidden}
              className="inline-flex min-h-11 items-center gap-1.5 text-[15px] text-muted-foreground hover:text-foreground"
            >
              <ChevronDown className={cn("h-4 w-4 transition-transform", showHidden && "rotate-180")} aria-hidden="true" />
              {hidden.length} marked not interested
            </button>
            {showHidden && (
              <Panel as="ul" className="mt-2 divide-y divide-border">
                {hidden.map((game) => (
                  <li key={game.appId} className="flex items-center justify-between gap-3 px-3 py-1.5 sm:px-5">
                    <button type="button" onClick={() => openDetails(game.appId)} className="min-w-0 truncate text-left text-[15px] text-muted-foreground hover:text-foreground hover:underline">
                      {game.name}
                    </button>
                    {!readOnly && (
                      <Button variant="ghost" size="sm" onClick={() => setNotInterested(game.appId, false)}>
                        <Undo2 className="h-4 w-4" aria-hidden="true" />
                        Restore
                      </Button>
                    )}
                  </li>
                ))}
              </Panel>
            )}
          </div>
        )}
      </PageSection>
      </div>
      )}
    </div>
  );
}
