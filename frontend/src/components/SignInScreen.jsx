import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { sampleLibrary } from "@/lib/mockApi";
import { PRESET_VIEWS } from "@/lib/presets";
import { hoursLeftToBeat, minutesToHours, totalHours } from "@/lib/format";
import { progressPercent } from "@/lib/gameMath";
import { STAT_STATUSES, STATUS_META, isFinished } from "@/lib/status";
import { cn } from "@/lib/utils";
import { SiftLogo, SiftMark } from "./AppHeader";

const SIGN_IN_ERRORS = {
  failed: "Steam sign-in didn't complete. Try again.",
  denied: "That Steam account isn't allowed to sign in to this Sift.",
};
const KO_FI_URL = "https://ko-fi.com/davidbtryxis";
const COVER = (appId) => `https://cdn.cloudflare.steamstatic.com/steam/apps/${appId}/library_600x900.jpg`;
const NAV = [
  ["library", "Library"],
  ["features", "Features"],
  ["questions", "Questions"],
];

// Steam sends the browser back with ?signin=failed|denied when a sign-in doesn't go through.
function readSignInError() {
  const reason = new URLSearchParams(window.location.search).get("signin");
  return reason ? SIGN_IN_ERRORS[reason] ?? SIGN_IN_ERRORS.failed : null;
}

function clearSignInError() {
  try {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("signin")) return;
    url.searchParams.delete("signin");
    window.history.replaceState(null, "", url);
  } catch {
    /* sandboxed environments may block history; not essential */
  }
}

/** Everything the page pictures comes from the guest demo's own library, so every name and number is one a visitor can check. */
function useDemo() {
  return useMemo(() => {
    const { profile, games } = sampleLibrary();
    const counted = games.filter((game) => game.status !== "NotApplicable");
    const byRecent = (a, b) => (b.playtimeTwoWeeksMinutes ?? 0) - (a.playtimeTwoWeeksMinutes ?? 0) || b.playtimeForeverMinutes - a.playtimeForeverMinutes;
    const playing = counted.filter((game) => game.status === "Playing").sort(byRecent);
    const shortBacklog = counted
      .filter((game) => game.status === "Backlog" && game.timeToBeatMainMinutes)
      .sort((a, b) => a.timeToBeatMainMinutes - b.timeToBeatMainMinutes);
    const leftToBeat = counted
      .filter((game) => (game.status === "Playing" || game.status === "Backlog") && game.playtimeForeverMinutes && game.timeToBeatMainMinutes > game.playtimeForeverMinutes)
      .sort((a, b) => b.playtimeForeverMinutes - a.playtimeForeverMinutes)
      .slice(0, 9);
    const other = sampleLibrary("76561198000000777");
    const otherIds = new Set(other.games.map((game) => game.appId));
    return {
      profile,
      games: counted,
      counts: STAT_STATUSES.map((status) => ({ status, count: counted.filter((game) => game.status === status).length })),
      hours: totalHours(counted),
      finished: counted.filter(isFinished).length,
      left: hoursLeftToBeat(counted),
      queue: [...playing.slice(0, 1), ...shortBacklog.slice(0, 3)],
      open: playing[0] ?? counted[0],
      leftToBeat,
      other: { name: other.profile.personaName, hours: totalHours(other.games), count: other.games.length },
      inCommon: counted.filter((game) => otherIds.has(game.appId)),
    };
  }, []);
}

const hoursOf = (minutes) => minutesToHours(minutes ?? 0);

function Dot({ status, className }) {
  return <span className={cn("h-2 w-2 shrink-0 rounded-full", STATUS_META[status].dotClass, className)} aria-hidden="true" />;
}

/** A drawn piece of Sift's own window, sized like the app. */
function Window({ title, right, children, className }) {
  return (
    <div className={cn("ui overflow-hidden rounded-[14px] bg-card text-[13px] shadow-[0_0_0_1px_hsl(var(--foreground)/0.08),0_30px_70px_-30px_#000]", className)}>
      <div className="flex h-10 items-center gap-2.5 border-b border-border px-3.5 text-muted-foreground">
        <span className="flex gap-1.5" aria-hidden="true"><i className="h-2.5 w-2.5 rounded-full bg-border-strong" /><i className="h-2.5 w-2.5 rounded-full bg-border-strong" /><i className="h-2.5 w-2.5 rounded-full bg-border-strong" /></span>
        <span className="truncate">{title}</span>
        {right && <span className="ml-auto shrink-0 font-mono">{right}</span>}
      </div>
      {children}
    </div>
  );
}

function QueueRow({ game, className }) {
  const main = game.timeToBeatMainMinutes ? hoursOf(game.timeToBeatMainMinutes) : null;
  return (
    <div className={cn("grid grid-cols-[40px_minmax(0,1fr)_64px] items-center gap-3.5 rounded-[10px] bg-card-2 px-2.5 py-1.5 sm:grid-cols-[40px_minmax(0,1fr)_150px_64px]", className)}>
      <img src={COVER(game.appId)} alt="" className="h-[52px] w-10 rounded-[5px] object-cover" />
      <div className="min-w-0">
        <b className="block truncate text-sm font-medium">{game.name}</b>
        <small className="flex items-center gap-1.5 text-[13px] text-muted-foreground"><Dot status={game.status} className="h-[7px] w-[7px]" />{STATUS_META[game.status].label}</small>
      </div>
      <div className="hidden h-1.5 overflow-hidden rounded-full bg-border sm:block">
        <i className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(progressPercent(game) ?? 0, 100)}%` }} />
      </div>
      <div className="text-right font-mono">
        {hoursOf(game.playtimeForeverMinutes)}h
        {main != null && <span className="block text-muted-foreground">of {main}h</span>}
      </div>
    </div>
  );
}

/** One statement that turns from half ink to ink word by word as it crosses the middle of the screen. */
function Statement({ children }) {
  const ref = useRef(null);
  const words = String(children).split(" ");
  const strong = new Set(["pile"]);
  const [lit, setLit] = useState(() => (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ? words.length : 0));

  useEffect(() => {
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    let frame = 0;
    const update = () => {
      frame = 0;
      const box = ref.current?.getBoundingClientRect();
      if (!box) return;
      const middle = window.innerHeight * 0.6;
      const share = Math.min(Math.max((middle - box.top) / Math.max(box.height, 1), 0), 1);
      setLit(Math.round(share * words.length));
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [words.length]);

  return (
    <p ref={ref} className="max-w-[22ch] font-display text-[34px] font-medium leading-[1.08] tracking-[-0.035em] sm:max-w-[24ch] sm:text-[52px] lg:text-[64px]">
      {words.map((word, index) => {
        const isStrong = strong.has(word.replace(/[^a-z]/gi, ""));
        return (
          <span key={index} className={cn("transition-colors duration-300", index < lit ? (isStrong ? "text-accent" : "text-foreground") : "text-foreground/45")}>
            {word}{index < words.length - 1 ? " " : ""}
          </span>
        );
      })}
    </p>
  );
}

/** The nav word for the section on screen gets aria-current and a bar under it. */
function useCurrentSection() {
  const [current, setCurrent] = useState(null);
  useEffect(() => {
    const sections = NAV.map(([id]) => document.getElementById(id)).filter(Boolean);
    if (!("IntersectionObserver" in window) || !sections.length) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.filter((entry) => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible) setCurrent(visible.target.id);
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);
  return current;
}

function NavBar({ onSignIn, onContinueAsGuest }) {
  const current = useCurrentSection();
  const [menuOpen, setMenuOpen] = useState(false);
  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-border bg-background">
      <div className="mx-auto flex h-14 max-w-[1280px] items-center gap-8 px-6 sm:h-[72px] xl:px-0">
        <SiftLogo href="#top" />
        <nav aria-label="Main" className="hidden gap-7 text-[15px] font-medium md:flex">
          {NAV.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={current === id ? "true" : undefined}
              className="relative py-2 text-muted-foreground transition-colors after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:origin-left after:scale-x-0 after:bg-current after:transition-transform after:duration-300 hover:text-foreground hover:after:scale-x-100 aria-[current]:text-foreground aria-[current]:after:scale-x-100"
            >
              {label}
            </a>
          ))}
        </nav>
        <div className="ml-auto hidden items-center gap-5 md:flex">
          <button type="button" onClick={onContinueAsGuest} className="text-[15px] font-medium text-muted-foreground hover:text-foreground">Try the demo</button>
          <Button onClick={onSignIn}>Sign in with Steam</Button>
        </div>
        <button
          type="button"
          onClick={() => setMenuOpen((open) => !open)}
          aria-expanded={menuOpen}
          aria-controls="landing-menu"
          aria-label="Menu"
          className="ml-1 flex h-11 w-11 items-center justify-center rounded-well border border-border-strong md:hidden"
        >
          {menuOpen ? <X className="h-5 w-5" aria-hidden="true" /> : <Menu className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>
      {menuOpen && (
        <div id="landing-menu" className="fixed inset-x-0 bottom-0 top-14 z-40 flex flex-col bg-background px-6 pb-8 md:hidden" onClick={() => setMenuOpen(false)}>
          {NAV.map(([id, label]) => (
            <a key={id} href={`#${id}`} className="flex h-14 items-center border-b border-border text-lg">{label}</a>
          ))}
          <div className="mt-auto grid gap-3">
            <Button variant="outline" className="h-12" onClick={onContinueAsGuest}>Try the demo</Button>
            <Button className="h-12" onClick={onSignIn}>Sign in with Steam</Button>
          </div>
        </div>
      )}
    </header>
  );
}

const FAQ = [
  ["Does Sift need my Steam password?", "No. You sign in on Steam's own page, and Steam tells Sift only your account ID."],
  ["Why won't my Steam library load?", "Your profile's game details must be public on Steam. Change that under Privacy Settings, then sync."],
  ["Are the notes on my backlog public?", "Yes, unless you mark one Private. Then nobody else is sent it."],
  ["Can I open a friend's Steam library?", "Yes, any public profile, read-only, under Compare."],
  ["Does the demo keep my backlog changes?", "No. The demo library lives in your browser tab and resets when you leave."],
  ["How does Sift get the hours to beat?", "From HowLongToBeat, matched to each game by name."],
];

function FeatureCard({ id, title, line, picture, children }) {
  return (
    <article id={id} className="flex min-w-0 scroll-mt-24 flex-col">
      <h3 className="text-xl font-medium tracking-[-0.02em]">{title}</h3>
      <p className="mt-2 text-[17px]">{line}</p>
      <div className="ui mt-6 h-[300px] overflow-hidden rounded-card bg-[hsl(var(--preview-background))] p-5 [mask-image:linear-gradient(to_bottom,#000_calc(100%-56px),transparent)] sm:h-[340px] sm:p-6" role="img" aria-label={picture}>
        {children}
      </div>
    </article>
  );
}

/** The signed-out page: what Sift is, the app itself, and the two ways in (sign in, or try the demo). */
export function SignInScreen({ onSignIn, onContinueAsGuest }) {
  const [error] = useState(readSignInError);
  useEffect(clearSignInError, []);
  const demo = useDemo();
  const total = demo.games.length;

  return (
    <div id="top">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-2 focus:z-50 focus:rounded-well focus:bg-accent focus:px-4 focus:py-3 focus:text-accent-foreground">Skip to content</a>
      <NavBar onSignIn={onSignIn} onContinueAsGuest={onContinueAsGuest} />

      <main id="main">
        {/* Hero: the claim, the two ways in, and the demo's Play next queue */}
        <section aria-labelledby="hero-h" className="flex min-h-[100svh] flex-col px-6 pb-6 pt-[104px] sm:pt-[136px] lg:px-20">
          <div className="enter mx-auto flex max-w-[880px] flex-col items-center gap-4 text-center">
            <h1 id="hero-h" className="max-w-[16ch] font-display text-[40px] font-medium leading-[1.02] tracking-[-0.04em] [font-stretch:104%] sm:text-[60px] lg:text-[72px]">
              Backlog tracker for Steam libraries
            </h1>
            <p className="max-w-[52ch] text-[17px] leading-relaxed sm:text-xl">
              Sign in with Steam and every game you own lands in one list. File each under one of six statuses and see your hours beside its HowLongToBeat time.
            </p>
            {error && (
              <p role="alert" className="w-full max-w-xl rounded-card border border-status-problem/40 bg-status-problem/10 px-4 py-3 text-sm">{error}</p>
            )}
            <div className="mt-3 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Button onClick={onSignIn} className="group h-12 px-6 text-base">
                Sign in with Steam
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </Button>
              <Button variant="outline" onClick={onContinueAsGuest} className="h-12 px-6 text-base">Try the demo</Button>
            </div>
          </div>
          <div
            className="ui relative mx-auto mt-8 min-h-[260px] w-full max-w-[1280px] flex-1 overflow-hidden rounded-card bg-[hsl(var(--preview-background))] [mask-image:linear-gradient(to_bottom,#000_82%,transparent)] sm:mt-12"
            role="img"
            aria-label={`Sift's Play next queue from the demo library: ${demo.queue.map((game) => game.name).join(", ")}`}
          >
            <Window
              title={<><b className="font-medium text-foreground">Play next</b><span className="hidden sm:inline"> · {demo.profile.personaName}&apos;s library (demo)</span></>}
              right={`${total} games`}
              className="absolute left-4 right-4 top-4 sm:left-1/2 sm:right-auto sm:top-8 sm:w-[min(880px,calc(100%-64px))] sm:-translate-x-1/2"
            >
              <div className="grid sm:grid-cols-[168px_1fr]">
                <div className="hidden space-y-0.5 border-r border-border p-2 sm:block" aria-hidden="true">
                  {[["Library", total], ["Play next", demo.queue.length], ["Activity"], ["Wishlist"], ["Metrics"]].map(([label, count]) => (
                    <span key={label} className={cn("flex h-[30px] items-center rounded-md px-2 text-muted-foreground", label === "Play next" && "bg-card-2 text-foreground")}>
                      {label}<em className="ml-auto font-mono not-italic">{count}</em>
                    </span>
                  ))}
                </div>
                <div className="grid content-start gap-2 p-3 sm:px-4">
                  <div className="flex justify-between text-muted-foreground"><b className="text-[15px] font-medium text-foreground">Up next</b><span className="font-mono">{demo.left.hours}h left to beat</span></div>
                  {demo.queue.map((game, index) => <QueueRow key={game.appId} game={game} className={index === 3 ? "hidden sm:grid" : undefined} />)}
                </div>
              </div>
            </Window>
          </div>
        </section>

        {/* Library: the list beside the open game */}
        <section id="library" aria-labelledby="library-h" className="scroll-mt-14 border-t border-border px-6 py-20 sm:scroll-mt-[72px] sm:py-28 lg:px-20">
          <div className="mx-auto max-w-[1280px]">
            <div className="grid gap-4 lg:grid-cols-12 lg:gap-6">
              <h2 id="library-h" className="font-display text-[30px] font-medium leading-[1.05] tracking-[-0.035em] sm:text-[44px] lg:col-span-5">Your Steam library in one window</h2>
              <p className="max-w-[56ch] text-[17px] leading-relaxed lg:col-span-6 lg:col-start-7">
                Pick a game from the list and its details open beside it: set its status with a number key, check the hours left against HowLongToBeat, and leave a note for later.{" "}
                <button type="button" onClick={onContinueAsGuest} className="font-medium underline underline-offset-4">Open the demo</button>
              </p>
            </div>
            <div
              className="ui mt-10 grid grid-cols-1 overflow-hidden rounded-[14px] border border-border bg-card lg:h-[540px] lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"
              role="img"
              aria-label={`The demo library's list beside ${demo.open.name}, set to ${STATUS_META[demo.open.status].label}`}
            >
              <div className="relative hidden border-r border-border [mask-image:linear-gradient(to_bottom,#000_calc(100%-72px),transparent)] lg:block" aria-hidden="true">
                <div className="flex h-11 items-center gap-2 border-b border-border px-4 text-[13px] text-muted-foreground">Library / <b className="font-medium text-foreground">All games</b></div>
                <ul>
                  {demo.games.slice(0, 11).map((game) => (
                    <li key={game.appId} className={cn("grid h-[52px] grid-cols-[28px_minmax(0,1fr)_auto_44px] items-center gap-3 border-b border-border px-4 text-[13px]", game.appId === demo.open.appId && "bg-card-2 shadow-[inset_2px_0_0_hsl(var(--accent))]")}>
                      <img src={COVER(game.appId)} alt="" className="h-[38px] w-7 rounded object-cover" />
                      <span className="truncate font-medium">{game.name}</span>
                      <span className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-muted-foreground shadow-[inset_0_0_0_1px_hsl(var(--border-strong))]"><Dot status={game.status} className="h-1.5 w-1.5" />{STATUS_META[game.status].label}</span>
                      <span className="text-right font-mono text-muted-foreground">{hoursOf(game.playtimeForeverMinutes)}</span>
                    </li>
                  ))}
                </ul>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-b from-transparent to-card" />
              </div>
              <div className="relative overflow-hidden" aria-hidden="true">
                <div className="relative h-44">
                  <img src={`https://cdn.cloudflare.steamstatic.com/steam/apps/${demo.open.appId}/library_hero.jpg`} alt="" className="h-full w-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-b from-transparent from-40% to-card" />
                </div>
                <div className="grid gap-4 px-5 pb-6 sm:px-6">
                  <div>
                    <p className="font-display text-[26px] font-medium tracking-[-0.03em]">{demo.open.name}</p>
                    <p className="flex flex-wrap gap-3.5 text-[13px] text-muted-foreground"><span>{demo.open.genres?.join(", ")} · {demo.open.releaseYear}</span><span>{Math.round(demo.open.reviewScore ?? 0)}% positive</span></p>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {["Backlog", "Playing", "Completed"].map((status, index) => (
                      <span key={status} className={cn("flex h-10 items-center gap-2 rounded-lg border px-3 text-[13px]", status === demo.open.status ? "border-accent bg-accent/10" : "border-border text-muted-foreground")}>
                        <Dot status={status} />{STATUS_META[status].label}<kbd className="ml-auto hidden font-mono text-dim sm:inline">{index + 1}</kbd>
                      </span>
                    ))}
                  </div>
                  <div className="grid gap-2.5 border-t border-border pt-4">
                    <p className="font-mono text-[28px] font-medium tracking-[-0.04em]">
                      {hoursOf(demo.open.playtimeForeverMinutes)}h
                      {demo.open.timeToBeatMainMinutes && <span className="ml-1.5 font-sans text-sm font-normal tracking-normal text-muted-foreground">of {hoursOf(demo.open.timeToBeatMainMinutes)}h main story</span>}
                    </p>
                    <div className="h-1.5 overflow-hidden rounded-full bg-border"><i className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(progressPercent(demo.open) ?? 0, 100)}%` }} /></div>
                  </div>
                </div>
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-b from-transparent to-card" />
              </div>
            </div>
          </div>
        </section>

        {/* Features: four cards of the demo's own data */}
        <section id="features" aria-labelledby="features-h" className="scroll-mt-14 bg-card px-6 py-20 sm:scroll-mt-[72px] sm:py-28 lg:px-20">
          <div className="mx-auto max-w-[1280px]">
            <h2 id="features-h" className="max-w-[24ch] font-display text-[30px] font-medium leading-[1.05] tracking-[-0.035em] sm:text-[44px]">
              Four features for a Steam backlog. <span className="text-muted-foreground">All from the games you already own.</span>
            </h2>
            <div className="mt-12 grid grid-cols-1 gap-x-6 gap-y-12 md:grid-cols-2">
              <FeatureCard id="statuses" title="Files every Steam game under a status" line="Six statuses, one key each: press 1 to 6 on a focused game." picture={`The demo library's ${total} games split by status: ${demo.counts.map((c) => `${c.count} ${STATUS_META[c.status].label.toLowerCase()}`).join(", ")}`}>
                <Window title={`${total} games by status`}>
                  <div className="grid gap-3.5 p-4">
                    <div className="flex h-3 gap-[3px] overflow-hidden rounded-full">
                      {demo.counts.filter((c) => c.count).map(({ status, count }) => <i key={status} className={STATUS_META[status].dotClass} style={{ flex: count }} />)}
                    </div>
                    <div className="grid grid-cols-2 gap-x-5 gap-y-2.5">
                      {demo.counts.map(({ status, count }) => (
                        <div key={status} className="flex items-center gap-2"><Dot status={status} />{STATUS_META[status].label}<b className="ml-auto font-mono font-medium">{count}</b></div>
                      ))}
                    </div>
                  </div>
                </Window>
              </FeatureCard>
              <FeatureCard id="time-to-beat" title="Shows the HowLongToBeat hours left" line="Your playtime against each main-story time, so the backlog has a size." picture={`Hours left on the demo's unfinished games, ${demo.left.hours} hours in all`}>
                <Window title="Left to beat" right={`${demo.left.hours}h in all`}>
                  <div className="grid gap-3 p-4">
                    {demo.leftToBeat.map((game) => (
                      <div key={game.appId} className="grid grid-cols-[minmax(0,130px)_1fr_48px] items-center gap-3">
                        <span className="truncate">{game.name}</span>
                        <span className="h-1.5 overflow-hidden rounded-full bg-border"><i className="block h-full rounded-full bg-accent" style={{ width: `${Math.min(progressPercent(game) ?? 0, 100)}%` }} /></span>
                        <b className="text-right font-mono font-medium">{Math.max(Math.round(hoursOf(game.timeToBeatMainMinutes) - hoursOf(game.playtimeForeverMinutes)), 0)}h</b>
                      </div>
                    ))}
                  </div>
                </Window>
              </FeatureCard>
              <FeatureCard id="compare" title="Compares two Steam libraries" line="Set any public profile beside yours, read-only." picture={`The demo library beside a sample profile: ${demo.inCommon.length} games in common`}>
                <Window title={`${demo.profile.personaName} and ${demo.other.name}`} right={`${demo.inCommon.length} in common`}>
                  <div className="grid grid-cols-2 gap-2.5 p-4">
                    {[[demo.profile.personaName, demo.hours, total], [demo.other.name, demo.other.hours, demo.other.count]].map(([name, hours, count]) => (
                      <div key={name} className="grid gap-1.5 rounded-[10px] border border-border p-3.5">
                        <span className="truncate text-muted-foreground">{name}</span>
                        <strong className="whitespace-nowrap font-mono text-[22px] font-medium leading-none tracking-[-0.04em] sm:text-[26px]">{hours.toLocaleString()}h</strong>
                        <span className="text-muted-foreground">{count} games</span>
                      </div>
                    ))}
                    <div className="col-span-2 grid gap-1.5">
                      {demo.inCommon.slice(0, 6).map((game) => (
                        <div key={game.appId} className="grid h-10 grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-2.5 rounded-lg bg-card-2 pl-1.5 pr-2.5">
                          <img src={COVER(game.appId)} alt="" className="h-8 w-6 rounded-[3px] object-cover" />
                          <span className="truncate">{game.name}</span>
                          <span className="inline-flex items-center gap-1.5 text-muted-foreground"><Dot status={game.status} className="h-1.5 w-1.5" />{STATUS_META[game.status].label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </Window>
              </FeatureCard>
              <FeatureCard id="saved-views" title="Saves the backlog filters you reuse" line={`Name a filter once and it stays in the sidebar. ${PRESET_VIEWS.length} come built in.`} picture={`Built-in views: ${PRESET_VIEWS.slice(0, 6).map((preset) => preset.name).join(", ")}`}>
                <Window title="Built-in views">
                  <div className="grid gap-1.5 p-4">
                    {PRESET_VIEWS.slice(0, 6).map((preset) => (
                      <div key={preset.id} className="grid min-h-10 gap-0.5 rounded-lg bg-card-2 px-3 py-2">
                        <span className="font-medium">{preset.name}</span>
                        <span className="text-muted-foreground">{preset.description}</span>
                      </div>
                    ))}
                  </div>
                </Window>
              </FeatureCard>
            </div>
          </div>
        </section>

        {/* One statement, coloured in as it scrolls past */}
        <section aria-label="Why Sift" className="px-6 py-28 sm:py-40 lg:px-20">
          <div className="mx-auto max-w-[1280px]">
            <p className="mb-5 text-[13px] font-medium text-dim">Why Sift</p>
            <Statement>Steam keeps a list of what you bought. Sift keeps the rest: what you started, what you finished on another console, what you gave up on, and how many hours the pile would really take.</Statement>
          </div>
        </section>

        {/* Questions */}
        <section id="questions" aria-labelledby="questions-h" className="scroll-mt-14 border-t border-border px-6 py-20 sm:scroll-mt-[72px] sm:py-28 lg:px-20">
          <div className="mx-auto grid max-w-[1280px] gap-10 lg:grid-cols-12 lg:gap-6">
            <div className="lg:col-span-5">
              <h2 id="questions-h" className="font-display text-[30px] font-medium tracking-[-0.035em] sm:text-[44px]">Questions</h2>
              <p className="mt-3">About signing in, privacy and where the numbers come from.</p>
              <div className="mt-8 max-w-[440px]" role="img" aria-label="Steam's own sign-in page asking whether to sign in to Sift; Sift gets the account ID and never the password">
                <Window title={<span className="font-mono">steamcommunity.com</span>}>
                  <div className="grid gap-3.5 p-5" aria-hidden="true">
                    <div className="flex items-center gap-3">
                      <span className="flex h-10 w-10 items-center justify-center rounded-md bg-card-2"><SiftMark className="h-6 w-6" /></span>
                      <div><b className="block text-sm font-medium">Sign in to Sift through Steam</b><span className="text-muted-foreground">Sift gets your account ID</span></div>
                    </div>
                    <p className="leading-relaxed text-muted-foreground">Sift wants to know which Steam account you use. It never sees your password.</p>
                    <span className="font-medium underline underline-offset-4">Sign in and return to Sift</span>
                  </div>
                </Window>
              </div>
              <Button variant="outline" onClick={onContinueAsGuest} className="mt-8 h-12 px-6 text-base">Try the demo</Button>
            </div>
            <div className="lg:col-span-6 lg:col-start-7">
              {FAQ.map(([question, answer]) => (
                <div key={question} className="grid gap-2 border-b border-border py-5 first:pt-0">
                  <h3 className="text-lg font-medium sm:text-xl">{question}</h3>
                  <p className="max-w-[64ch]">{answer}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-abyss px-6 pb-8 pt-8 lg:px-20">
        <div className="mx-auto max-w-[1280px]">
          <div className="flex flex-col gap-3 border-t border-border pt-6 text-[13px] text-dim sm:flex-row sm:items-center sm:justify-between">
            <p>&copy; 2026 Sift. Free, ad-free and not affiliated with Valve or Steam. Game art from the Steam store.</p>
            <a href={KO_FI_URL} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center hover:text-foreground fine:min-h-0">
              Enjoying Sift? Buy me a coffee<span className="sr-only"> on Ko-fi (opens in a new tab)</span>
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
