# Loopbreak

Find the posts the feed buried.

Loopbreak is a free, no login tool for Break the Feed by Mindcase. Type a niche and it ranks small public posts by saves, shares and replies per view, plus how far each post beat its own creator's typical post and how fresh it is. Views alone never raise the score. Every post card carries a score breakdown you can open: the exact weights (saves x3, shares x2.5, replies x2, likes x0.4, views x0), that post's own inputs, the points each part contributed, and a source label saying whether it is a curated or generated sample post. The top buried posts become one plain brief for your next post, and you can make a breakout call on a post and share the card. In this build each niche builds its own deterministic sample board, so different niches rank different sample posts and produce different briefs. Scores sit in named bands defined once in core.js: Buried gold 78 to 100, Strong 62 to 77, Watch 45 to 61 and Thin 0 to 44, each explained by the weighted effort rate that usually sits behind it. One flag threshold, defaulting to the Strong cut at 62 and adjustable from 30 to 95, is shared by the board recount, local alerts, the brief and the backtest headline. Moving it recounts flagged posts on the current sample or imported board live and persists on the device, without changing any score. You can also save boards and set a local alert threshold on the device, and check the Formula hardening and backtest section: safeguards against gaming (tiny view confidence shrink, signals clamped to views, likes capped at 6 effort points, age floor and velocity decay, typical views trust, bot like and duplicate row shrink, tapered small creator bonus), plus a clearly example backtest with threshold and weight sensitivity built on sample outcomes. The sample outcomes travel with the signals the score reads, so hit rate and recall are flattered by construction and the page says so.

Or bring your own numbers. Upload or paste a CSV of posts (required columns: title, views, saves, shares, replies; optional: creator, platform, likes, followers, age_hours, typical_views, hook, tags, image_url) and Loopbreak scores them in the browser with the exact same weights, ranks them as Your imported data, shows the score breakdown per post, and builds the brief from your top three. A sample CSV template with invented example rows can be downloaded from the page. The file is never uploaded. A What's real section on the page separates what runs for real now, what is sample, and what is an owner step, with an FAQ and roadmap. Mindcase connection is the next release step.

## Status, stated plainly

Proof: CSV import and scoring run in the browser. Roadmap: Mindcase live boards and submission on 26 Dec.

Built 2026-12-23 while the official page already showed participants joining and a submission countdown running. If the final written rules say code must start after a later opening date, this build must be disclosed, rebuilt inside the window, or discarded. Do not submit it as window built work without that check.

## Run it

```bash
cd ~/workspace/hackathon-bot/break-the-feed
python3 -m http.server 8771
```

Open http://localhost:8771 on a phone width first. It is mobile first and works offline with sample data.

## Test it

```bash
npm test
```

## How it wins users, not just judges

Break the Feed ranks tools by real users, so the product is the distribution:

1. One input, no login, result in seconds. Anyone can try it from a post.
2. The result names a real pattern in the user's own niche, so it feels personal.
3. The share card carries the score and the call, so every share is an invite to make a rival call.
4. The seven day call gives people a reason to return and to argue in replies.
5. Boards are cached per topic, so a viral board does not burn the API credit grant.

## Live data plan, once the key exists

Server side only. The browser never sees the Mindcase key.

- One capped sweep per topic: TikTok 30 rows, X 50, Instagram 20, Reddit 10, YouTube 20.
- Estimated sweep cost about $0.17 at published per row prices. The $20 grant covers roughly 115 cached topic boards.
- Cache each board for six hours. Rate limit by IP and topic. Fail soft to the last cached board.
- Public post data only. No private accounts, no bought engagement, no personal profiling.
- Show the source platform, creator and age on every card. Label sample data until live rows replace it.

## Files

- `index.html` product shell
- `styles.css` mobile first design, modern SVG icons, no icon font
- `core.js` pure scoring, score bands and flag threshold, ranking, brief, cost, CSV import parsing and scoring, imported brief and sample CSV template logic
- `app.js` sample boards per niche, CSV upload, paste and drag and drop import, imported board and brief rendering, saved boards and local alerts in localStorage, sample backtest rendering, share card canvas
- `tests/core.test.js` unit tests, including the no em dash rule
- `RESEARCH.md` rules, rubric read, winners and similar products
- `IDEAS.md` concept options considered and rejected
- `LESSONS.md` what to verify before launch
- `screenshots/` mobile and desktop captures

## Super upgrade, 2026-12-23
- Calibrate the flag line against marked breakouts: precision, recall and F1 swept across every score on the board, best line applicable in one tap. Sample outcomes start ticked and stay labelled sample. Imported boards start unticked for the owner to mark real breakouts.
- Creator median baselines: views divided by the median of that creator other posts here, or typical views on the row, with 1.5x, 3x, 10x and 25x classes and the baseline source named.
- Hook leaderboard ranked by average score with save, share and reply rates per hook shape.
- Swipe file download and copy plus whole board CSV with bands and outlier ratios.
- Research checked 2026-12-23: outlier tool comparisons at whatblag.com/guides/find-outlier-videos-youtube, lulubanana.com/articles/best-youtube-outlier-finders and breakdowntheory.com/blog/best-youtube-outlier-tools. Lessons used: median baselines beat averages, published maths beats a mystery score, swipe files keep proven shapes, and ratio classes make outliers comparable. Mindcase connection is the next release step, sample or imported rows only.
- Tests 54 passing. 

## Proof of Functionality, 2026-12-23
- The Proof menu word opens a portfolio review section with three states: Actually implemented and tested (CSV import, real scoring, anti-gaming safeguards, calibration), In this build (sample boards, sample CSV rows, backtest outcomes and sample calibration marks), and Roadmap (Mindcase next release, no live platform data, no measured 7-day outcomes).
- Tests 55 passing. Fresh 390px screenshot at screenshots/proof-390.png. 

## Super cycle 2 features, 2026-12-23
- Research: Break the Feed ranks by real users, top 10 share $5,000, tool must use Mindcase APIs, submissions 26 Dec 2026 to 17 Jan 2027 in current listings. Sources: https://emergent.fm/perks/mindcase-break-the-feed-credits and https://pipe0.com/reviews/mindcase
- Competitor lesson: outlier tools hide maths and sell dashboards. Loopbreak wins users with a board a creator can share and a brief they can act on the same day.
- Added data quality check: completeness, duplicates, impossible save or share counts, missing typical views and age, with fixes named before ranks are trusted.
- Added share kit: post draft from the top three with character count and a plain note when it needs a thread. Nothing is posted for the user.
- Added digest builder: flagged posts at the shared flag line plus leading hook shapes, downloadable as Markdown.
- Motion: new cards use the sleek 3D tilt layer with a gradient edge and reduced motion guard. Hamburger lines become an X while open, menu words with small arrows unchanged.
- Roadmap: Roadmap: Mindcase live boards, measured 7 day outcomes and alerts.
- Tests 59 passing. Writeup note: the growth loop is the share kit plus digest, but real users still need the live Mindcase sweep and a public link. Say that plainly.

## Pages

The bottom dock opens separate pages: Home `#/home`, Import `#/import`, Board `#/board`, Brief `#/brief`, Saved `#/saved`, Your call `#/call`. One page shows at a time with a single active dock item.
