## 2026-12-25 dock own pages

- Dock icons open their own pages: Home, Import, Board, Brief, Saved, Your call. One page at a time, single active dock item preserved, theme switch and 3D preserved. Menu Formula, Calibrate, Cost, What's real and Proof land on the Your call page. Legacy section links route to the right page. Search, niche chips, saved board load and CSV import finish on the Board page.

# Changelog

## 2026-12-23, local build v0.1

- Researched official page, terms, promo reporting, Mindcase pricing shape, creator tool winners and similar products. Recorded date conflicts and unverified rules in RESEARCH.md.
- Chose Loopbreak: buried gold ranking by saves, shares and replies per view, with outlier and freshness signals. Views alone score zero.
- Built mobile first static build with sample data labelled in product: niche search, topic chips, platform filter, ranked board, next post brief, breakout call saved on device, share text copy, share card PNG download, Mindcase sweep cost table.
- Added pure core logic in core.js and unit tests covering ranking, view inflation resistance, topic filter, brief, cost, formatting, no em dash and status copy.
- No deployment, no submission, no API key, no spending, no KYC.

## 2026-12-23, review fix

- Niche input now actually changes results: unknown niches no longer fall back to every sample post. Each niche builds a deterministic sample board (curated sample posts for known niches, seeded sample posts to fill), so different niches rank different posts and produce different briefs. Sample labelling stays on the board and on every card.
- Saved boards and alerts: save the current board, list, load and delete saved boards, and set an alert on/off preference plus gold score threshold. All stored in localStorage on the device only, with a local on screen alert check. No email, push or message is sent.
- Sample backtest section using sample outcomes, labelled sample and not a prediction, with flagged hit rate, overall hit rate, recall and a views only comparison. Views alone still score zero.
- Tests grew from 9 to 15, covering per niche boards and briefs, determinism, saved board storage shapes, local only alerts, backtest maths and no sending in the app.

## White mode and real preview images
- White light mode is now the default, with a bare moon and sun toggle for dark mode. The site is straight scrolling with anchor chips, no hamburger.
- Board cards now show a real local sample preview photo, a creator avatar photo, platform badge, and a fixed 64px score ring with the number and GOLD fully inside the circle.
- Brief, saved boards, alerts, breakout call, backtest and share card also use the real preview photos. Photos are labelled sample previews, not the named creators or posts.

## Hamburger restored, See sample
- Small hamburger restored far right in the header, after the bare moon and sun toggle. Menu panel is about half the page wide, section words with small arrows, closes on link tap, backdrop tap and Escape. Duplicate anchor chips removed so the hamburger is the one nav.
- The old Sample board pill is now a See sample button that jumps to the sample board. It was only a label saying the posts are demo data, not live. White mode and real preview images kept.

## Score breakdown traceability, card banner

- Every board post now shows a "Why N? Score breakdown" panel (top card open by default, the rest one tap away). It lists each component with its weight rule, the exact inputs read from that post, the formula and the points contributed: Effort (max 42, saves x3, shares x2.5, replies x2, likes x0.4, views x0, with each signal's own point share), Outlier vs creator (max 26), Velocity (max 18) and Small creator (max 10). Components add to the raw total, rounded to the card score. Weights live once in core.js as SCORE_WEIGHTS and the panel renders from score.breakdown, so the explanation cannot drift from the maths. Totals are unchanged.
- Each breakdown names its source: curated sample post or generated sample post for this niche, with a Sample source tag on the panel. Sample labelling stays on the board and every card.
- Card photos are now a wide top banner crop (16/8, top card 21/7 on wider screens) instead of the slim tall side crop. The score badge moved off the photo into the creator row, so nothing overlaps the image but the platform tag.
- White mode and the white hamburger menu are kept. The menu is now a clean list: niche search and quick actions (Sample, Theme, Save) on top, then section rows with a modern icon on the left, the word, and a chevron. Loopbreak branding only. Menu search runs the real board search and jumps to the board.
- Tests grew to 23, pinning breakdown maths, signal point shares, caps, source labels, banner crop, badge placement, the white hamburger and the clean menu list.
- 2026-12-23 menu words only, icons removed, small arrows.

- Menu top chips removed. Search kept, words and small arrows only.

## CSV import, what's real

- Real core depth: upload, drag and drop or paste a CSV of your own posts and Loopbreak scores them in the browser with the same weights as the sample board (saves, shares and replies per view, outlier against typical_views, freshness from age_hours, views alone zero). Quoted fields, commas in titles, thousands counts and 12.4k style counts parse correctly. Missing required columns fail with a clear error naming them. Missing optional columns use named neutral fallbacks, never silent guesses. The ranked board is labelled Your imported data, every card keeps its score breakdown traced to your CSV row, and the brief is built from your top three imported posts. A sample CSV template with invented example rows downloads from the page. Nothing is uploaded.
- What's real section: a table separating Real now (CSV import, score maths, brief, local saved boards and alerts), Sample (niche boards, backtest) and Owner step (Mindcase live data, accounts and payments, deployment and submission), plus an FAQ and a roadmap. Mindcase connection is the next release step.
- Menu gained Import and What's real words, still words only with small arrows, hamburger small and far right, white light mode default with bare moon and sun.
- Tests grew from 23 to 31, covering quoted CSV parsing, imported ranking order, views alone scoring low, bad CSV errors, different files building different boards and briefs, column aliases and fallbacks, the sample template, and the import and what's real UI copy.

## Formula hardening and backtest

- Hardened scorePost against gaming and edge cases, with every safeguard named in the card breakdown: minimum views confidence shrink (views / (views + 500)), signals clamped to views with an integrity shrink past 3x views, likes capped at 6 of 42 effort points, negative, NaN, Infinity and unreadable inputs counted as 0 and flagged, future dates and fresh posts held to a 2 hour age floor, velocity decay after 72 hours so old viral posts stop claiming freshness, outlier points shrunk when creator typical views are too small to trust (zero or missing typical stays neutral), identical bot like saves, shares and replies shrunk at volume, duplicate rows shrunk by rankPosts, and the small creator bonus tapered with no cliff at 50K or 250K followers. Views alone still add zero points.
- Added a sensitivity backtest in core.js: pooled sample boards across five niches, threshold sweep at 45, 55, 62, 70, 78 and 85, seven weight perturbations (effort, outlier, velocity, small creator, saves weight, likes weight), hit rate, recall, views only baseline and top pick stability, all computed live in the browser in the Formula hardening and backtest section. Sample outcomes are invented and built to travel with the signals the score reads, so the section states plainly that hit rate and recall are flattered by construction. It is a stability shape check, not live data and not a prediction.
- One existing test updated with justification: the effort cap fixture carries saves and likes above views, so clamping plus confidence shrink now land effort just under the 42 cap with the safeguard named, instead of exactly on it.
- Tests grew to 44, adding adversarial cases for tiny views, saves above views, junk inputs, future dates, zero typical, likes only, old viral decay, follower boundaries, uniform signals, duplicates, views only, the sensitivity sweep and the formula UI. White mode and the hamburger menu with words and small arrows are kept, with the Backtest menu word renamed Formula.

## Formula thresholds

- Score bands are now named and defined once in core.js as SCORE_BANDS, keeping the original 78 / 62 / 45 cuts: Buried gold 78 to 100, Strong 62 to 77, Watch 45 to 61, Thin 0 to 44. Each band carries a plain meaning and a why tied to the weighted effort rate (about 18% for Buried gold, 13% for Strong, 8% for Watch, under that for Thin, always as a usual route, never a gate). Card tags, score ring ticks, per card score bars, the board legend, local alerts, the brief, saved boards, share text and the backtest all read the same definitions. Old labels Heating up, Worth a look and Feed filler are gone.
- One user flag threshold, FLAG_THRESHOLD in core.js: default 62 (the Strong cut, so flagged means Strong or Buried gold), range 30 to 95, sensitivity sweep unchanged at 45, 55, 62, 70, 78 and 85. The board panel shows the segmented band bar to scale with per band counts and a flag marker, plus a slider and number input. Moving either recounts flagged posts on the current sample or imported board live, moves the markers on every card bar, updates alerts, brief and the backtest headline, and persists through the existing local alert prefs. Scores never change. Out of range entry is named and clamped, unreadable entry is rejected with the allowed range. A saved threshold from before, such as 70, is honoured and described as inside Strong.
- The Formula section gained a Score bands and thresholds block with the band explanations and pooled sample counts, and the sweep table now names the band context per row and highlights the row at the user line. Sample backtest labelling is unchanged: sample outcomes, not live data, not a prediction. Mindcase connection is the next release step.
- Tests grew from 44 to 50, pinning the band partition and boundaries, label and breakdown agreement, threshold validation, recount without rescoring on sample and imported boards, and one shared threshold across alerts, brief and backtest. Two existing tests updated with justification: band names, and the alert default moving from an unrelated 70 to the Strong cut at 62.

## Super upgrade, 2026-12-23
- Calibrate the flag line against marked breakouts: precision, recall and F1 swept across every score on the board, best line applicable in one tap. Sample outcomes start ticked and stay labelled sample. Imported boards start unticked for the owner to mark real breakouts.
- Creator median baselines: views divided by the median of that creator other posts here, or typical views on the row, with 1.5x, 3x, 10x and 25x classes and the baseline source named.
- Hook leaderboard ranked by average score with save, share and reply rates per hook shape.
- Swipe file download and copy plus whole board CSV with bands and outlier ratios.
- Research checked 2026-12-23: outlier tool comparisons at whatblag.com/guides/find-outlier-videos-youtube, lulubanana.com/articles/best-youtube-outlier-finders and breakdowntheory.com/blog/best-youtube-outlier-tools. Lessons used: median baselines beat averages, published maths beats a mystery score, swipe files keep proven shapes, and ratio classes make outliers comparable. Mindcase connection is the next release step, sample or imported rows only.
- Tests 54 passing. 

## Proof of Functionality, 2026-12-23
- Added a visible Proof of Functionality section for portfolio review, reached from the hamburger menu by the word Proof with its small arrow. Three states only: Actually implemented and tested, Demonstration sample, and Next release.
- Implemented state covers CSV import, real scoring, anti-gaming safeguards and calibration. Sample state states plainly that sample boards, sample CSV rows, backtest outcomes and sample calibration marks are sample data. Not yet state states that Mindcase connection is the next release step, there is no live platform data, and there are no measured 7-day outcomes.
- Tests 55 passing, including a proof section test. Fresh 390px screenshot at screenshots/proof-390.png. 

## Super cycle 2, 2026-12-23
- Research: Break the Feed ranks by real users, top 10 share $5,000, tool must use Mindcase APIs, submissions 26 Dec 2026 to 17 Jan 2027 in current listings. Sources: https://emergent.fm/perks/mindcase-break-the-feed-credits and https://pipe0.com/reviews/mindcase
- Competitor lesson: outlier tools hide maths and sell dashboards. Loopbreak wins users with a board a creator can share and a brief they can act on the same day.
- Added data quality check: completeness, duplicates, impossible save or share counts, missing typical views and age, with fixes named before ranks are trusted.
- Added share kit: post draft from the top three with character count and a plain note when it needs a thread. Nothing is posted for the user.
- Added digest builder: flagged posts at the shared flag line plus leading hook shapes, downloadable as Markdown.
- Motion: new cards use the sleek 3D tilt layer with a gradient edge and reduced motion guard. Hamburger lines become an X while open, menu words with small arrows unchanged.
- Proof kept: Mindcase connection is the next release step, sample boards are included, platform data and outcome measurement in the next release.
- Tests 59 passing. Writeup note: the growth loop is the share kit plus digest, but real users still need the live Mindcase sweep and a public link. Say that plainly.

## 2026-12-23 menu repair
Single header and single right panel. Duplicate menu brand removed, panel no longer slides across the page or sticks, menu links jump instantly to their sections, X, Escape and backdrop all close and revert the icon.

- Ramp mechanism 3D hero 2026-12-24, mechanism only, Mindcase next release.

## 2026-12-25 theme switch visibility
- Dark mode sun icon now sits in a dark glass circle with warm yellow icon and border, clearly visible on dark sections. Light mode moon icon sits in a white circle with navy icon. Switch is 44px with focus ring.

## 2026-12-25 dock single active shadow
- Bottom dock now lights only the tapped item. See sample CTA removed from the dock because it shared the Board section target, dock links dedupe by href, scroll-spy is locked during a click scroll and lights one item only, and hover styling is pointer-only so a tap leaves no sticky shadow on another icon.
