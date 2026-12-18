import { USING_MOCK_API } from "@/lib/api";

/**
 * One quiet line telling guests what they're looking at: the demo (sample data) or someone's real
 * library, read-only. Builds without a server (dev:mock, the preview file) have nothing to sign in to.
 */
export function GuestNotice({ isDemo, onSignIn }) {
  const canUseRealProfiles = !USING_MOCK_API;

  return (
    <aside aria-label="Guest mode" className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border px-4 py-2 text-sm text-muted-foreground lg:px-10">
      <p className="min-w-0 flex-1 py-1">
        {isDemo ? (
          <>
            <strong className="font-medium text-foreground">Guest demo.</strong> Sample data: changes stay in this tab.
            {canUseRealProfiles ? " Look up any Steam profile to see a real library, read-only." : " Profiles you look up are made-up samples."}
          </>
        ) : (
          <>
            <strong className="font-medium text-foreground">Viewing as a guest.</strong>{" "}
            {canUseRealProfiles ? "This library is read-only." : "A made-up sample profile, read-only."}
          </>
        )}
      </p>
      {canUseRealProfiles && (
        <button type="button" onClick={onSignIn} className="inline-flex min-h-11 items-center whitespace-nowrap text-foreground underline underline-offset-4 fine:min-h-0">
          Sign in with Steam
        </button>
      )}
    </aside>
  );
}
