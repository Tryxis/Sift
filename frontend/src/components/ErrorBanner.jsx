import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export function ErrorBanner({ message, onDismiss, className }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className={cn("relative z-10 mb-6 flex items-start justify-between gap-4 rounded-card border border-status-problem/40 bg-status-problem/10 px-4 py-3 text-sm", className)}
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss"
        className="-m-2.5 flex h-11 w-11 shrink-0 items-center justify-center text-muted-foreground hover:text-foreground sm:m-0 sm:h-6 sm:w-6"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
