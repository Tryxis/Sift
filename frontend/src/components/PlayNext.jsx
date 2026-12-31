import { useMemo, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronDown, EyeOff, ListPlus, Shuffle, SlidersHorizontal, ThumbsUp, Undo2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CoverThumb, EmptyState, Meter, PageSection, Panel, Segmented } from "@/components/ui/page";
import { minutesToHours } from "@/lib/format";
import { addToQueuePatch, moveInQueue, queueOf } from "@/lib/queue";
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
const WEIGHT_LABELS = {
  quality: ["Review score", "How well rated it is"],
  shortness: ["Shortness", "Prefer games you can finish sooner"],
  confidence: ["Popularity", "Prefer scores backed by lots of reviews"],
};

function readWeights() {
  try {
    return { ...DEFAULT_WEIGHTS, ...JSON.parse(localStorage.getItem(WEIGHTS_KEY) ?? "{}") };
  } catch {
    return DEFAULT_WEIGHTS;
  }
}

const clamp01 = (value) => Math.max(0, Math.min(1, value));
const mainHours = (game) => (game.timeToBeatMainMinutes == null ? null : minutesToHours(game.timeToBeatMainMinutes));

/** 0–1 ranking score; games with no length estimate get a neutral shortness. */
function rankScore(game, weights) {
  const quality = clamp01((game.reviewScore - 50) / 50);
  const hours = game.timeToBeatMainMinutes == null ? null : game.timeToBeatMainMinutes / 60;
  const shortness = hours == null ? 0.5 : clamp01(1 - Math.log10(Math.max(hours, 1)) / 2); // 1h → 1, 100h → 0
  const confidence = clamp01(Math.log10((game.reviewCount ?? 0) + 1) / 5.5); // ~300k reviews → 1
  const total = weights.quality + weights.shortness + weights.confidence || 1;
  return (quality * weights.quality + shortness * weights.shortness + confidence * weights.confidence) / total;
}

/** The running order as covers, numbered; each moves earlier or later, or leaves the queue. */
function QueueGrid({ queue, onUpdateGames, onOpen, readOnly }) {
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
          : "Add a suggestion below, or use Add to Up Next in any game's details, to line up what you'll play next."}
      </EmptyState>
    );
  }
  return (
    <ol className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">
      {queue.map((game, index) => {
        const hours = mainHours(game);
        return (
          <li key={game.appId} className="min-w-0" data-app-id={game.appId}>
            <button type="button" onClick={() => onOpen(game.appId)} className="zoom-on-hover group relative block w-full overflow-hidden rounded-xl text-left" aria-label={`${index + 1}. ${game.name}. Open details`}>
              <CoverThumb appId={game.appId} name={game.name} headerImageUrl={game.headerImageUrl} capsuleImageUrl={game.capsuleImageUrl} className="rounded-xl" />
              <span className="absolute left-2 top-2 flex h-8 min-w-8 items-center justify-center rounded-lg bg-accent px-2 font-mono text-[15px] font-medium text-accent-foreground">{index + 1}</span>
            </button>
            <p className="mt-3 truncate text-[15px] font-medium" title={game.name}>{game.name}</p>
            <p className="font-mono text-[13px] text-muted-foreground">{hours == null ? "No estimate" : `${hours}h main story`}</p>
            {!readOnly && (
              <div className="mt-2 flex gap-1">
                <Button variant="outline" size="icon" aria-label={`Move ${game.name} earlier`} disabled={index === 0} onClick={() => onUpdateGames(moveInQueue(queue, index, index - 1))}>
                  <ArrowLeft className="h-4 w-4" />
                </Button>
                <Button variant="outline" size="icon" aria-label={`Move ${game.name} later`} disabled={index === queue.length - 1} onClick={() => onUpdateGames(moveInQueue(queue, index, index + 1))}>
                  <ArrowRight className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="ml-auto" aria-label={`Remove ${game.name} from Up Next`} onClick={() => onUpdateGames([{ appId: game.appId, patch: { priority: 0 } }])}>
                  <X className="h-4 w-4" />
                </Button>
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function WeightsPanel({ weights, onChange }) {
  return (
    <Panel className="grid gap-5 p-4 sm:grid-cols-3 sm:p-5">
      {Object.entries(WEIGHT_LABELS).map(([key, [label, hint]]) => (
        <label key={key} className="block space-y-2">
          <span className="flex justify-between text-[15px]">
            {label}
            <span className="font-mono tabular-nums text-muted-foreground">{weights[key]}</span>
          </span>
          <input
            type="range"
            min="0"
            max="100"
            step="5"
            value={weights[key]}
            onChange={(event) => onChange({ ...weights, [key]: Number(event.target.value) })}
            className="h-6 w-full accent-[hsl(var(--accent))]"
          />
          <span className="block text-[13px] text-muted-foreground">{hint}</span>
        </label>
      ))}
      <Button variant="outline" size="sm" className="justify-self-start sm:col-span-3" onClick={() => onChange(DEFAULT_WEIGHTS)}>
        Reset to defaults
      </Button>
    </Panel>
  );
}

/** The best match (or the one Pick for me drew) as one wide card: the art, why it ranks, and the two things to do with it. */
function FeaturedPick({ entry, isPicked, onOpen, onQueue, onNotInterested, readOnly }) {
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
          <div className="flex justify-between text-[13px] text-muted-foreground"><span>Match</span><span className="font-mono text-foreground">{Math.round(score * 100)}</span></div>
          <Meter percent={score * 100} />
        </div>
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
export function PlayNext({ games, allGames }) {
  const { openDetails, updateGames, readOnly } = useGameActions();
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
    <div className="space-y-14">
      <PageSection
        id="up-next"
        title="Up next"
        description={
          queue.length
            ? `${queue.length} ${queue.length === 1 ? "game" : "games"} in order${queuedHours ? `, about ${minutesToHours(queuedHours)}h of main story` : ""}.${readOnly ? "" : " Shown as a badge on covers and saved with your library."}`
            : readOnly ? "This library's running order." : "Your own running order, saved with your library."
        }
      >
        <QueueGrid queue={queue} onUpdateGames={updateGames} onOpen={openDetails} readOnly={readOnly} />
      </PageSection>

      <PageSection
        id="suggestions"
        title="Suggestions"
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
  );
}
