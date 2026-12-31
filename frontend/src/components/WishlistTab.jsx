import { useEffect, useMemo, useState } from "react";
import { ExternalLink, RefreshCw, ThumbsUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CoverThumb, EmptyState, PageSection, Panel, Segmented, StatStrip, StatTile } from "@/components/ui/page";
import { api } from "@/lib/api";
import { formatRelativeTime, hoursLeftToBeat, minutesToHours } from "@/lib/format";
import { cachedRequest } from "@/lib/remoteCache";
import { cn } from "@/lib/utils";

const SORTS = [
  { id: "rank", label: "Your order" },
  { id: "review", label: "Best reviewed" },
  { id: "short", label: "Shortest" },
  { id: "value", label: "Cost per hour" },
  { id: "discount", label: "On sale" },
];

function useWishlist(steamId) {
  const [state, setState] = useState({ items: null, error: null, isLoading: true });
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setState((current) => ({ ...current, isLoading: true, error: null }));
    // Cache per session; "Refresh" bypasses it with a new key.
    cachedRequest(`wishlist:${steamId}:${reloadKey}`, () => api.getWishlist(steamId))
      .then((items) => !cancelled && setState({ items, error: null, isLoading: false }))
      .catch((error) => !cancelled && setState({ items: null, error, isLoading: false }));
    return () => {
      cancelled = true;
    };
  }, [steamId, reloadKey]);

  return { ...state, reload: () => setReloadKey((key) => key + 1) };
}

/**
 * HLTB estimates for wishlist items the server hasn't matched before, fetched two at a
 * time so a long wishlist doesn't flood the lookup service.
 */
function useTimesToBeat(items) {
  const [times, setTimes] = useState({});

  useEffect(() => {
    if (!items) return undefined;
    let cancelled = false;
    const pending = items.filter((item) => item.timeToBeatMainMinutes == null && !item.comingSoon);
    let index = 0;
    const worker = async () => {
      while (!cancelled && index < pending.length) {
        const item = pending[index++];
        try {
          const result = await cachedRequest(`ttb:${item.appId}`, () => api.getTimeToBeat(item.appId, item.name));
          if (!cancelled) setTimes((current) => ({ ...current, [item.appId]: result.mainMinutes ?? null }));
        } catch {
          if (!cancelled) setTimes((current) => ({ ...current, [item.appId]: null }));
        }
      }
    };
    Promise.all([worker(), worker()]);
    return () => {
      cancelled = true;
    };
  }, [items]);

  return times;
}

/**
 * Steam sends prices already formatted for the shopper's region ("£12.99", "12,99€", "$1,299.00").
 * Reads the amount and keeps the currency marks either side, so a cost per hour can be written the same way.
 */
function parsePrice(formatted) {
  if (!formatted) return null;
  const match = formatted.match(/^([^\d]*)([\d.,\s]+)([^\d]*)$/);
  if (!match) return null;
  const [, prefix, digits, suffix] = match;
  const clean = digits.replace(/\s/g, "");
  const lastSeparator = Math.max(clean.lastIndexOf("."), clean.lastIndexOf(","));
  const hasDecimals = lastSeparator !== -1 && clean.length - lastSeparator - 1 === 2;
  const amount = hasDecimals
    ? Number(`${clean.slice(0, lastSeparator).replace(/[.,]/g, "")}.${clean.slice(lastSeparator + 1)}`)
    : Number(clean.replace(/[.,]/g, ""));
  return Number.isFinite(amount) ? { amount, prefix: prefix.trim(), suffix: suffix.trim(), decimal: hasDecimals ? clean[lastSeparator] : "." } : null;
}

function perHour(price, minutes) {
  if (!price || !minutes || minutes < 60) return null;
  const value = price.amount / (minutes / 60);
  const text = value.toFixed(2).replace(".", price.decimal);
  return { value, label: `${price.prefix}${text}${price.suffix}/h` };
}

function WishCard({ item, rank }) {
  const hours = item.mainMinutes == null ? null : minutesToHours(item.mainMinutes);
  return (
    <li className="min-w-0">
      <a
        href={`https://store.steampowered.com/app/${item.appId}`}
        target="_blank"
        rel="noreferrer"
        className="zoom-on-hover group block min-w-0"
        aria-label={`${item.name} on the Steam store (opens in a new tab)`}
      >
        <span className="relative block overflow-hidden rounded-xl">
          <CoverThumb appId={item.appId} name={item.name} headerImageUrl={item.headerImageUrl} capsuleImageUrl={item.capsuleImageUrl} className="rounded-xl" />
          {rank != null && <span className="absolute left-2 top-2 rounded-md bg-background px-2 py-0.5 font-mono text-[13px] font-medium">#{rank}</span>}
          {item.comingSoon && <span className="absolute left-2 top-2 rounded-md bg-background px-2 py-0.5 text-[13px] font-medium text-status-problem">Unreleased</span>}
          <span className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-md bg-background text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden="true">
            <ExternalLink className="h-3.5 w-3.5" />
          </span>
          <span className="absolute bottom-2 right-2 flex items-center gap-1 rounded-md bg-background py-0.5 pl-1 pr-2 font-mono text-[13px] font-medium">
            {item.discountPercent > 0 && <span className="rounded bg-status-completed px-1 text-accent-foreground">-{item.discountPercent}%</span>}
            {item.isFree ? "Free" : item.priceFormatted ?? "No price"}
          </span>
        </span>
        <span className="mt-2.5 line-clamp-3 text-[15px] font-medium leading-snug group-hover:underline">{item.name}</span>
        <span className="flex flex-wrap gap-x-3 font-mono text-[13px] tabular-nums text-muted-foreground">
          {item.reviewScore != null && (
            <span className="flex items-center gap-1" title={`${item.reviewCount?.toLocaleString() ?? "?"} reviews`}>
              <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="sr-only">Reviews </span>
              {Math.round(item.reviewScore)}%
            </span>
          )}
          {!item.comingSoon && <span title="HowLongToBeat main story">{item.timeLoading ? "…" : hours == null ? "No estimate" : `${hours}h`}</span>}
          {item.costPerHour && <span className="text-foreground" title="Price over the main story's hours">{item.costPerHour.label}</span>}
        </span>
        {item.addedUtc && <span className="block text-[13px] text-dim">Wished {formatRelativeTime(item.addedUtc)}</span>}
      </a>
    </li>
  );
}

export function WishlistTab({ steamId, games }) {
  const { items, error, isLoading, reload } = useWishlist(steamId);
  const lookedUp = useTimesToBeat(items);
  const [sort, setSort] = useState("rank");

  const backlog = useMemo(() => {
    const unplayed = games.filter((game) => game.status === "Backlog" && game.playtimeForeverMinutes === 0).length;
    return { unplayed, ...hoursLeftToBeat(games) };
  }, [games]);

  const rows = useMemo(() => {
    if (!items) return [];
    const withTimes = items.map((item) => {
      const mainMinutes = item.timeToBeatMainMinutes ?? lookedUp[item.appId] ?? null;
      return {
        ...item,
        mainMinutes,
        timeLoading: item.timeToBeatMainMinutes == null && !item.comingSoon && !(item.appId in lookedUp),
        costPerHour: item.isFree ? null : perHour(parsePrice(item.priceFormatted), mainMinutes),
      };
    });
    const byNullsLast = (read, direction = 1) => (a, b) => {
      const left = read(a);
      const right = read(b);
      if (left == null) return right == null ? 0 : 1;
      if (right == null) return -1;
      return (left - right) * direction;
    };
    if (sort === "review") withTimes.sort(byNullsLast((item) => item.reviewScore, -1));
    if (sort === "short") withTimes.sort(byNullsLast((item) => item.mainMinutes));
    if (sort === "value") withTimes.sort(byNullsLast((item) => item.costPerHour?.value));
    if (sort === "discount") return withTimes.filter((item) => item.discountPercent > 0).sort((a, b) => b.discountPercent - a.discountPercent);
    return withTimes;
  }, [items, lookedUp, sort]);

  const onSale = items?.filter((item) => item.discountPercent > 0).length ?? 0;

  return (
    <div className="space-y-8">
      <PageSection
        id="wishlist"
        title="Wishlist"
        description="Before you buy, here's what's already waiting in your library."
        actions={
          <Button variant="outline" size="sm" onClick={reload} disabled={isLoading}>
            <RefreshCw className={cn("h-4 w-4", isLoading && "animate-spin")} aria-hidden="true" />
            Refresh wishlist
          </Button>
        }
      >
        <StatStrip className="lg:grid-cols-4">
          <StatTile label="Unplayed in your backlog" value={backlog.unplayed} detail="Games you own and never launched" />
          <StatTile label="Main stories left" value={backlog.gameCount ? backlog.hours.toLocaleString() : "None"} unit={backlog.gameCount ? "h" : undefined} detail={backlog.gameCount ? `Across ${backlog.gameCount} unfinished games` : "No estimates yet"} />
          <StatTile label="On your wishlist" value={items?.length ?? "…"} detail={items ? `${items.filter((item) => item.comingSoon).length} not out yet` : "Loading"} />
          <StatTile label="On sale now" value={items ? onSale : "…"} tone={onSale ? "bg-status-completed" : undefined} detail={onSale ? "Discounted on Steam today" : "Nothing discounted"} />
        </StatStrip>
      </PageSection>

      <div className="space-y-5">
        <Segmented label="Sort the wishlist" options={SORTS} value={sort} onChange={setSort} />
        {isLoading && !items ? (
          <Panel className="p-5 text-[15px] text-muted-foreground" role="status">Loading your wishlist…</Panel>
        ) : error ? (
          <p className="rounded-card border border-status-problem/40 bg-status-problem/10 p-4 text-[15px]">The wishlist couldn&apos;t be loaded: {error.message}</p>
        ) : !rows.length ? (
          <EmptyState title={sort === "discount" ? "Nothing on sale" : "No wishlist to show"}>
            {sort === "discount"
              ? "None of your wishlisted games is discounted today."
              : "This wishlist is empty or private. Wishlists follow the profile's Game details privacy setting on Steam."}
          </EmptyState>
        ) : (
          <>
            <ul className="grid grid-cols-2 gap-x-3 gap-y-7 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
              {rows.map((item) => (
                <WishCard key={item.appId} item={item} rank={sort === "rank" && !item.comingSoon ? item.priority : null} />
              ))}
            </ul>
            {sort === "value" && (
              <p className="text-[13px] text-dim">Cost per hour is today&apos;s Steam price over the HowLongToBeat main story. Games without either sit at the end.</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}
