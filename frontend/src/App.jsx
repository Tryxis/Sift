import { useEffect } from "react";
import { WifiOff } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { ErrorBanner } from "@/components/ErrorBanner";
import { GuestNotice } from "@/components/GuestNotice";
import { Landing } from "@/components/Landing";
import { LibraryView } from "@/components/LibraryView";
import { SignInScreen } from "@/components/SignInScreen";
import { SiteFooter } from "@/components/SiteFooter";
import { ToastProvider } from "@/components/ui/toast";
import { SessionContext, useSession } from "@/hooks/useSession";
import { ThemeProvider } from "@/hooks/useTheme";
import { useLibrary } from "@/hooks/useLibrary";
import { recordRecentProfile } from "@/lib/recentProfiles";

function Sift({ session }) {
  const { library, newAppIds, isSyncing, isOpening, isOffline, error, dismissError, lookUp, resync, goHome, updateGame, updateGames } =
    // A guest always starts on the demo library, whatever profile the address names.
    useLibrary({ homeIdentifier: session.steamId, openFromUrl: !session.isGuest });
  // Only the owner changes a library; everyone else (and a guest looking beyond the demo) sees it read-only.
  // The server enforces the same rule.
  const readOnly = Boolean(library) && library.profile.steamId !== session.steamId;
  const viewedProfile = library?.profile;

  // Someone else's library counts as a recent search, however it was opened.
  useEffect(() => {
    if (viewedProfile) recordRecentProfile(session.steamId, viewedProfile);
  }, [viewedProfile?.steamId, session.steamId]); // eslint-disable-line react-hooks/exhaustive-deps

  const notices = (
    <>
      {session.isGuest && library && (
        <GuestNotice isDemo={library.profile.steamId === session.steamId} onSignIn={session.signIn} />
      )}
      {isOffline && (
        <p role="status" className="flex items-center gap-2 border-b border-status-problem/40 bg-status-problem/10 px-4 py-2.5 text-sm lg:px-10">
          <WifiOff className="h-4 w-4 shrink-0 text-status-problem" aria-hidden="true" />
          You&apos;re offline. Showing your last synced library; changes won&apos;t save until you reconnect.
        </p>
      )}
      <ErrorBanner message={error} onDismiss={dismissError} className="mx-4 mt-4 lg:mx-10" />
    </>
  );

  if (library) {
    return (
      // Keyed by profile so filters and paging reset when switching profiles.
      <LibraryView
        key={library.profile.steamId}
        library={library}
        newAppIds={newAppIds}
        isSyncing={isSyncing}
        readOnly={readOnly}
        isGuest={session.isGuest}
        notices={notices}
        onSearch={lookUp}
        isBusy={isSyncing || isOffline}
        onOpenProfile={lookUp}
        onGoHome={goHome}
        homeLabel={session.isGuest ? "Back to demo" : "My library"}
        onResync={resync}
        onUpdateGame={updateGame}
        onUpdateGames={updateGames}
      />
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 pb-16 sm:px-8">
      <AppHeader showSearch={false} />
      <ErrorBanner message={error} onDismiss={dismissError} />
      <Landing onSearch={lookUp} onLoadHome={goHome} isBusy={isSyncing || isOpening} hasError={Boolean(error)} />
      <SiteFooter />
    </div>
  );
}

export default function App() {
  const session = useSession();
  const isIn = session.status === "signedIn" || session.status === "guest";

  return (
    <ToastProvider>
      <ThemeProvider>
        <SessionContext.Provider value={session}>
          <div className="relative min-h-screen overflow-x-clip">
            {/* Keyed by user so nothing from one session carries into the next. */}
            {isIn && <Sift key={session.steamId} session={session} />}
            {session.status === "signedOut" && (
              <SignInScreen onSignIn={session.signIn} onContinueAsGuest={session.continueAsGuest} />
            )}
          </div>
        </SessionContext.Provider>
      </ThemeProvider>
    </ToastProvider>
  );
}
