import { useState } from "react";
import { cn } from "@/lib/utils";
import { coverTone } from "@/lib/coverTone";
import { portraitSources } from "@/lib/covers";

/**
 * Building blocks every library page shares, so the pages read as one system: one section heading
 * size, one panel, one stat tile, one segmented control, one empty state and one cover thumbnail.
 */

/** A page section: its h2 and a line under it on the left, actions on the right, then the content. */
export function PageSection({ id, title, description, actions, children, className }) {
  return (
    <section aria-labelledby={id ? `${id}-h` : undefined} className={cn("space-y-4", className)}>
      {(title || actions) && (
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
          <div className="min-w-0">
            {title && <h2 id={id ? `${id}-h` : undefined} className="text-xl font-medium tracking-[-0.02em] lg:text-2xl">{title}</h2>}
            {description && <p className="mt-1.5 max-w-[62ch] text-[15px] text-muted-foreground">{description}</p>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** The one box: a card on the page ground with a hairline. */
export function Panel({ as: Tag = "div", className, children, ...props }) {
  return (
    <Tag className={cn("rounded-card border border-border bg-card", className)} {...props}>
      {children}
    </Tag>
  );
}

/** A label, one figure in the mono face and an optional line: the same tile everywhere a number is the point. */
export function StatTile({ label, value, unit, detail, tone, className, children }) {
  return (
    <div className={cn("min-w-0 bg-card p-4 sm:p-5", className)}>
      <p className="flex items-center gap-2 text-[13px] font-medium text-dim">
        {tone && <span className={cn("h-2 w-2 shrink-0 rounded-full", tone)} aria-hidden="true" />}
        {label}
      </p>
      <p className="mt-2.5 truncate font-mono text-[22px] font-medium leading-none tracking-[-0.04em] tabular-nums sm:text-2xl">
        {value}
        {unit && <small className="text-sm tracking-normal text-dim">{unit}</small>}
      </p>
      {detail && <p className="mt-2 text-[13px] text-muted-foreground">{detail}</p>}
      {children}
    </div>
  );
}

/** Tiles joined by hairlines into one strip (2 columns on a phone, up to 4 beside each other). */
export function StatStrip({ className, children }) {
  return (
    <div className={cn("grid grid-cols-2 gap-px overflow-hidden rounded-card border border-border bg-border", className)}>
      {children}
    </div>
  );
}

/** One choice from a few: a row of buttons in one frame, 44px tall on a phone. */
export function Segmented({ options, value, onChange, label, className }) {
  return (
    <div role="group" aria-label={label} className={cn("inline-flex max-w-full flex-wrap gap-1 rounded-well border border-border bg-card p-1", className)}>
      {options.map(({ id, label: text, hint }) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          onClick={() => onChange(id)}
          className={cn(
            "inline-flex h-11 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-sm transition-colors fine:h-8",
            value === id ? "bg-card-2 text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border-strong))]" : "text-muted-foreground hover:text-foreground"
          )}
        >
          {text}
          {hint && <span className={cn("text-[13px]", value === id ? "text-muted-foreground" : "text-dim")}>{hint}</span>}
        </button>
      ))}
    </div>
  );
}

/** Icon buttons that switch how a set of games is laid out: options are [id, label, Icon, shortcut key?]. */
export function LayoutToggle({ options, value, onChange, className }) {
  return (
    <div className={cn("flex rounded-well border border-border-strong p-[3px]", className)} role="group" aria-label="Layout">
      {options.map(([id, label, Icon, key]) => (
        <button
          key={id}
          type="button"
          aria-pressed={value === id}
          aria-label={label}
          onClick={() => onChange(id)}
          title={key ? `${label} (${key})` : label}
          className={cn("flex h-11 w-11 items-center justify-center rounded-[7px] transition-colors fine:h-[30px] fine:w-[34px]", value === id ? "bg-card-2 text-foreground" : "text-dim hover:text-foreground")}
        >
          <Icon className="h-4 w-4" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}

/** What a page shows when it has nothing yet: what goes here, and how to fill it. */
export function EmptyState({ title, children, action, art, className }) {
  return (
    <div className={cn("flex flex-col items-start gap-3 rounded-card border border-dashed border-border-strong p-5 sm:flex-row sm:items-center sm:gap-5 sm:p-6", className)}>
      {art}
      <div className="min-w-0 flex-1">
        <p className="text-[15px] font-medium">{title}</p>
        {children && <p className="mt-1 text-[15px] text-muted-foreground">{children}</p>}
      </div>
      {action}
    </div>
  );
}

/** A portrait cover from Steam, falling back to the wide header art and then to a tinted tile with the initial. */
export function CoverThumb({ appId, name, headerImageUrl, capsuleImageUrl, className }) {
  const sources = portraitSources({ appId, capsuleImageUrl, headerImageUrl });
  const [index, setIndex] = useState(0);
  return (
    <span className={cn("relative block aspect-[2/3] shrink-0 overflow-hidden rounded-md bg-card-2", className)} aria-hidden="true">
      {index < sources.length ? (
        <img src={sources[index]} alt="" loading="lazy" onError={() => setIndex((current) => current + 1)} className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <span className={cn("absolute inset-0 flex items-end justify-end bg-gradient-to-br p-1.5 font-display text-2xl text-white/10", coverTone(appId))}>{name?.slice(0, 1)}</span>
      )}
    </span>
  );
}

/** A thin meter: a share of something, in a status colour or the accent. */
export function Meter({ percent, className, barClassName = "bg-accent", label }) {
  const clamped = Math.max(0, Math.min(percent ?? 0, 100));
  return (
    <span
      role={label ? "meter" : undefined}
      aria-label={label}
      aria-valuemin={label ? 0 : undefined}
      aria-valuemax={label ? 100 : undefined}
      aria-valuenow={label ? Math.round(clamped) : undefined}
      aria-hidden={label ? undefined : true}
      className={cn("block h-1.5 overflow-hidden rounded-full bg-border", className)}
    >
      <span className={cn("block h-full rounded-full transition-[width] duration-500 ease-out", barClassName)} style={{ width: `${clamped}%` }} />
    </span>
  );
}
