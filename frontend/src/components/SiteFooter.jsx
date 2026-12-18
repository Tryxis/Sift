import { Coffee } from "lucide-react";

const KO_FI_URL = "https://ko-fi.com/davidbtryxis";

/** A quiet sign-off at the foot of every page, with an optional way to support the project. */
export function SiteFooter() {
  return (
    <footer className="mt-20 flex flex-col items-start gap-2 border-t border-border pt-6 text-[13px] text-dim sm:flex-row sm:items-center sm:justify-between">
      <p>Sift is free, ad-free and not affiliated with Valve or Steam. Game art from the Steam store.</p>
      <a
        href={KO_FI_URL}
        target="_blank"
        rel="noreferrer"
        className="group -ml-2 inline-flex min-h-11 items-center gap-1.5 rounded-full px-2 transition-colors hover:text-foreground fine:min-h-0 sm:py-1"
      >
        <Coffee className="h-4 w-4 text-[#FF5E5B]/80 transition-colors group-hover:text-[#FF5E5B]" aria-hidden="true" />
        Enjoying Sift? Buy me a coffee
        <span className="sr-only"> on Ko-fi (opens in a new tab)</span>
      </a>
    </footer>
  );
}
