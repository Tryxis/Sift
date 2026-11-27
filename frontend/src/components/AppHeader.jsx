import { ChevronDown, LogIn, LogOut, MonitorSmartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { ProfileSearch } from "./ProfileSearch";
import { USING_MOCK_API } from "@/lib/api";
import { useSessionContext } from "@/hooks/useSession";
import { cn } from "@/lib/utils";

/** Sift's mark: three sorted bars, coloured by the active theme. */
export function SiftMark({ className = "h-6 w-6" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <rect x="2" y="4" width="20" height="3.2" rx="1.6" fill="hsl(var(--accent))" />
      <rect x="2" y="10.4" width="14" height="3.2" rx="1.6" fill="hsl(var(--foreground))" />
      <rect x="2" y="16.8" width="8" height="3.2" rx="1.6" fill="hsl(var(--muted-foreground))" />
    </svg>
  );
}

export function SiftLogo({ className, href }) {
  const content = (
    <>
      <SiftMark />
      <span className="font-display text-[19px] font-semibold tracking-[-0.03em] [font-stretch:108%]">Sift</span>
    </>
  );
  const classes = cn("inline-flex min-h-11 items-center gap-2.5", className);
  return href ? <a href={href} className={classes}>{content}</a> : <span className={classes}>{content}</span>;
}

/** Sign out (signed in), or Exit demo and Sign in (guest). `compact` drops the labels to fit a phone's bar. */
export function SessionControls({ compact = false, align = "end" }) {
  const session = useSessionContext();
  if (session?.status === "signedIn") {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size={compact ? "icon" : "sm"} aria-label={compact ? "Sign out" : undefined}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            {!compact && (
              <>
                Sign out
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </>
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align={align} className="w-60">
          <DropdownMenuItem onSelect={() => session.signOut()}>
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Sign out on this device
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => session.signOut({ everywhere: true })}>
            <MonitorSmartphone className="h-4 w-4" aria-hidden="true" />
            Sign out on all devices
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  // Builds without a server have nothing to sign in to.
  if (session?.isGuest && !USING_MOCK_API) {
    return (
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" onClick={session.exitGuest}>
          Exit demo
        </Button>
        {!compact && (
          <Button variant="outline" size="sm" onClick={session.signIn}>
            <LogIn className="h-4 w-4" aria-hidden="true" />
            Sign in with Steam
          </Button>
        )}
      </div>
    );
  }
  return null;
}

/** The plain header for pages without the side rail (the library is still loading, or didn't load). */
export function AppHeader({ showSearch, onSearch, isBusy }) {
  const session = useSessionContext();
  return (
    <header className="relative z-10 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-4">
      <SiftLogo />
      <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto sm:flex-nowrap">
        {showSearch && (
          <ProfileSearch
            onSubmit={onSearch}
            isBusy={isBusy}
            placeholder={session?.isGuest ? "Look up any Steam profile" : undefined}
            className="w-full sm:w-80"
          />
        )}
        <SessionControls />
      </div>
    </header>
  );
}
