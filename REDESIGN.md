# Sift redesign

What changed in the frontend, and why. The backend is unchanged.

## Look

- Warm black and gold in place of navy and violet: `frontend/src/index.css` holds the tokens, `tailwind.config.js` maps them.
- Mona Sans for text and headings, Geist Mono for numbers (`frontend/index.html`). Both load from Google Fonts, which the API's Content-Security-Policy already allows.
- Nothing is set under 13px: Tailwind's `text-xs` is 13px.
- One button pair (`components/ui/button.jsx`): a gold primary and an outline secondary, 44px tall on a phone.
- No blur or glass anywhere. Status colours are retuned for the warm ground (`lib/status.js`), and the Sift share-card theme follows them (`lib/shareCard.js`).
- Hours are written without a space: `145h`, and `45m` under an hour (`lib/format.js`).
- The app icons (`public/icons`) and `favicon.svg` use the gold, cream and grey bars on warm black. The manifest colours match, and the service worker cache is bumped to `sift-v2` so installed apps pick them up.
- `components/ui/page.jsx` holds the parts every page shares: section heading, panel, stat tile and strip, segmented control, empty state, cover thumbnail and meter.

## Library

- `AppNav.jsx`: a desktop side rail lists the statuses with their counts, then the pages, then the saved views. A phone gets a top bar and a flat bottom tab bar instead.
- `ProfileSummary.jsx`: the header shows the key art of the game being played.
- `StatsPanel.jsx`: the stats are one strip, with the status split as a single bar and a clickable legend.
- `PlayingNow.jsx`: a new shelf shows games marked Playing, with hours against the HowLongToBeat main story.
- Toolbar: search, Filters, saved views, sort and layout.
- `FiltersPanel.jsx`: all filters sit in one panel, a side panel on desktop and a bottom sheet on a phone. `ActiveFilters.jsx` lists what the list is filtered by, each filter removable.
- `GameCard.jsx`: a cover shows its status only when it isn't Backlog, plus a bar for hours against the main story. The status dot changes the status in place, and a click opens the details.

## The other pages

- The page you're on is in the address (`?page=metrics`), so a reload or a shared link opens it.
- **Play next** (`PlayNext.jsx`):
  - The queue is shown as numbered covers that move earlier or later.
  - The top suggestion gets a featured card with a match meter; "Pick for me" draws a game into that card.
  - The ranked list has covers and a match bar for each game.
- **Activity** (`ActivityTab.jsx`):
  - One stat strip at the top.
  - Two-week hours appear as bars.
  - Recent sessions are grouped on a timeline (this week, this month, this year).
  - Stalled games show their progress.
  - New: "Nearly there, gone quiet", for backlog games you're a third or more through and haven't touched for 90 days, with "Pick it back up".
- **History** (`HistoryTab.jsx`):
  - The year in review is one stat strip with a sentence summary.
  - The sifted shelf uses covers, and a segmented control picks the year.
  - Most played has covers and bars.
  - The timeline has covers and shows 24 changes at a time.
- **Wishlist** (`WishlistTab.jsx`):
  - A "before you buy" strip comes first.
  - Games appear as a cover grid with price and discount on each cover.
  - New: cost per hour, today's price over the HowLongToBeat main story, with a sort for it, plus an "On sale" view.
- **Compare** (`CompareTab.jsx`):
  - Both people sit side by side, with one bar showing how far the libraries overlap.
  - Cover grids for "they rate it, you haven't started" and "they finished, you haven't".
  - Paired hour bars for games you've both played.
  - New: a starting state, with a "Try a sample profile" button in the demo, and `?compare=<profile>` links.
- **Metrics** (`MetricsDashboard.jsx`, `LibraryInsights.jsx`):
  - One stat strip, then a status split with percentages.
  - The library against filtered table.
  - "When do you give up?", with covers and bars.
  - Your pace against HowLongToBeat as a dot either side of the estimate.
  - Finish-rate bars with a legend.

## Game details

`GameDetailsDialog.jsx`:

- Status buttons carry their real 1 to 7 keys.
- An hours-to-beat summary sits near the top.
- Played before, Not interested and Private notes are real switches.
- Queue, friends' notes, reviews, achievements, store details and sharing are kept.

## Signed-out page

`SignInScreen.jsx` is the landing page:

- Sections: the claim, the demo's Play next queue, the library window, four feature cards, a scroll statement, questions, and the close.
- Every game, name and number on it comes from the guest demo's own library (`sampleLibrary()` in `lib/mockApi.js`), so each one can be checked against the demo.
