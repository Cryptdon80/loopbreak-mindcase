"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const C = require("../core.js");

const NOW = Date.parse("2026-12-23T12:00:00Z");
const H = 3600000;
const buried = { id:"a", niche:"clipping", platform:"tiktok", caption:"small but saved", hook:"receipts", hookType:"Receipts", views:40000, likes:3800, comments:400, shares:1100, saves:2500, followers:18000, creatorTypicalViews:10000, postedAt:NOW-9*H, tags:["#clipping"], bestWindow:"19:00 to 21:00 WAT" };
const mega = { id:"b", niche:"clipping", platform:"tiktok", caption:"huge and thin", hook:"generic", hookType:"Motivation", views:1900000, likes:88000, comments:1200, shares:2100, saves:3400, followers:2400000, creatorTypicalViews:1750000, postedAt:NOW-20*H, tags:["#motivation"], bestWindow:"12:00 to 14:00 WAT" };

test("buried gold outranks mega reach with thin effort signals", () => {
  const ranked = C.rankPosts([mega, buried], NOW);
  assert.equal(ranked[0].id, "a");
  assert.ok(ranked[0].score.total >= 70, "buried score was " + ranked[0].score.total);
  assert.ok(ranked[1].score.total < ranked[0].score.total);
});

test("views alone do not raise the score", () => {
  const quiet = { ...buried, views: 400000, saves: 10, shares: 5, comments: 2, likes: 100, creatorTypicalViews: 390000 };
  assert.ok(C.scorePost(quiet, NOW).total < 35);
});

test("score stays inside 0 to 100 and labels make sense", () => {
  const s = C.scorePost(buried, NOW);
  assert.ok(s.total >= 0 && s.total <= 100);
  /* Band names updated with formula thresholds: same 78 / 62 / 45 cuts,
     now Buried gold / Strong / Watch / Thin from SCORE_BANDS. */
  assert.ok(C.SCORE_BANDS.map((b) => b.label).includes(s.label));
  assert.equal(s.outlier, 4);
});

test("topic filter finds niche posts and never falls back to every post", () => {
  const posts = [buried, { ...mega, id:"c", niche:"football", caption:"press trap", hook:"trap", tags:["#football"] }];
  assert.deepEqual(C.filterByTopic(posts, "clipping").map((p) => p.id), ["a"]);
  assert.equal(C.filterByTopic(posts, "underwater basket weaving").length, 0);
  assert.equal(C.filterByTopic(posts, "").length, 2);
});

test("pattern brief is deterministic and uses top posts only", () => {
  const ranked = C.rankPosts([mega, buried], NOW);
  const brief = C.patternBrief(ranked, "clipping");
  assert.equal(brief.ideas.length, 3);
  assert.equal(brief.basedOn[0], "a");
  assert.ok(brief.ideas.join(" ").includes("clipping"));
  assert.equal(C.patternBrief([], "x"), null);
});

test("sweep cost caps rows and stretches the 20 dollar grant", () => {
  const cost = C.sweepCost();
  assert.ok(cost.total > 0.1 && cost.total < 0.25, "total was " + cost.total);
  assert.ok(cost.sweepsPer20 >= 80, "sweeps was " + cost.sweepsPer20);
  assert.equal(cost.lines.length, 5);
});

test("formatCount and share text are human readable", () => {
  assert.equal(C.formatCount(950), "950");
  assert.equal(C.formatCount(42100), "42.1K");
  assert.equal(C.formatCount(1900000), "1.9M");
  const p = { ...buried, score: C.scorePost(buried, NOW) };
  assert.ok(C.shareText(p, "clipping").includes("Buried Gold score"));
});

test("no em dash anywhere in shipped copy or code", () => {
  const root = path.join(__dirname, "..");
  const files = ["index.html", "app.js", "core.js", "styles.css", "README.md", "CHANGELOG.md", "IDEAS.md", "LESSONS.md", "RESEARCH.md"];
  for (const f of files) {
    const text = fs.readFileSync(path.join(root, f), "utf8");
    assert.ok(!text.includes("\u2014"), f + " contains an em dash");
  }
});

test("build never claims live data, deployment or submission", () => {
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.ok(html.includes("Sample board"));
  assert.ok(html.includes("Roadmap: Mindcase live boards and submission"));
});

test("different niches build different ranked sample boards and briefs", () => {
  const niches = ["clipping", "Afrobeats", "skincare", "home workouts"];
  const boards = niches.map((n) => C.rankPosts(C.boardForNiche(n, [], NOW), NOW));
  for (const board of boards) {
    assert.equal(board.length, 10);
    assert.ok(board.every((p) => p.sample === true));
  }
  const captionSets = boards.map((b) => b.map((p) => p.caption).join("|"));
  assert.equal(new Set(captionSets).size, niches.length);
  const scoreSets = boards.map((b) => b.map((p) => p.score.total).join(","));
  assert.equal(new Set(scoreSets).size, niches.length);
  const briefs = boards.map((b, i) => C.patternBrief(b, niches[i]).ideas.join(" ").split(niches[i]).join("NICHE"));
  assert.equal(new Set(briefs).size, niches.length, "briefs must differ beyond the niche name");
  for (let i = 0; i < niches.length; i++) {
    assert.ok(boards[i].every((p) => p.caption.toLowerCase().includes(niches[i].toLowerCase())));
    assert.ok(boards[i].every((p) => p.tags[0] === "#" + C.nicheSlug(niches[i])));
  }
});

test("sample board is deterministic per niche and curated posts stay in their niche", () => {
  const first = C.boardForNiche("skincare", [], NOW);
  const second = C.boardForNiche("skincare", [], NOW);
  assert.deepEqual(first, second);
  assert.notDeepEqual(first.map((p) => p.id), C.boardForNiche("football", [], NOW).map((p) => p.id));
  const mixed = C.boardForNiche("clipping", [buried, { ...mega, id: "c", niche: "football" }], NOW);
  assert.equal(mixed.length, 10);
  assert.equal(mixed[0].id, "a");
  assert.ok(!mixed.some((p) => p.id === "c"), "football post leaked into the clipping board");
  const unknown = C.boardForNiche("underwater basket weaving", [buried, mega], NOW);
  assert.equal(unknown.length, 10);
  assert.ok(unknown.every((p) => p.niche === "underwater basket weaving"));
});

test("saved boards upsert, dedupe, cap, remove and parse safely", () => {
  const ranked = C.rankPosts(C.boardForNiche("skincare", [], NOW), NOW);
  const board = C.makeSavedBoard("skincare", ranked, C.patternBrief(ranked, "skincare"), NOW);
  assert.equal(board.sample, true);
  assert.equal(board.topScore, ranked[0].score.total);
  assert.deepEqual(board.postIds, ranked.map((p) => p.id));
  let list = C.upsertSavedBoard([], board);
  list = C.upsertSavedBoard(list, { ...board, savedAt: NOW + 1000 });
  assert.equal(list.length, 1, "saving the same niche replaces, not duplicates");
  assert.equal(list[0].savedAt, NOW + 1000);
  for (let i = 0; i < 25; i++) list = C.upsertSavedBoard(list, { ...board, id: "board-x" + i, topic: "x" + i });
  assert.equal(list.length, 20);
  assert.equal(C.removeSavedBoard(list, "board-x24").length, 19);
  assert.deepEqual(C.parseSavedBoards(JSON.stringify([board])), [board]);
  assert.deepEqual(C.parseSavedBoards("not json"), []);
  assert.deepEqual(C.parseSavedBoards('[{"nope":true}]'), []);
});

test("alert preference is local only, clamped, and matches only when enabled", () => {
  assert.deepEqual(C.normalizeAlertPrefs({ enabled: true, threshold: 500 }), { enabled: true, threshold: 95, delivery: "local-only" });
  /* Default updated with formula thresholds: the alert line is now the
     shared flag threshold, defaulting to the Strong cut at 62 instead of
     an unrelated 70. Stored thresholds are still honoured as saved. */
  assert.deepEqual(C.normalizeAlertPrefs(null), { enabled: false, threshold: 62, delivery: "local-only" });
  assert.deepEqual(C.parseAlertPrefs("broken"), { enabled: false, threshold: 62, delivery: "local-only" });
  assert.equal(C.normalizeAlertPrefs({ enabled: true, threshold: 70 }).threshold, 70, "a saved 70 stays 70");
  const ranked = C.rankPosts(C.boardForNiche("skincare", [], NOW), NOW);
  assert.deepEqual(C.alertMatches(ranked, { enabled: false, threshold: 30 }), []);
  const matches = C.alertMatches(ranked, { enabled: true, threshold: 80 });
  assert.ok(matches.length > 0 && matches.every((p) => p.score.total >= 80));
});

test("sample backtest computes flagged, hit and views only rates from sample outcomes", () => {
  const posts = [
    { ...buried, id: "hit1", outcomeViews: buried.views * 4 },
    { ...buried, id: "miss1", caption: "saved but flat", saves: 2200, shares: 900, outcomeViews: buried.views * 1.5 },
    { ...mega, id: "mega1", outcomeViews: mega.views * 1.1 },
    { ...mega, id: "noOutcome", outcomeViews: undefined }
  ];
  const bt = C.backtestSample(posts, NOW, 62);
  assert.equal(bt.sample, true);
  assert.equal(bt.label, "Sample backtest");
  assert.equal(bt.total, 3);
  assert.equal(bt.excluded, 1);
  assert.equal(bt.hits, 1);
  assert.equal(bt.flaggedHits, 1);
  assert.ok(bt.flagged >= 1 && bt.flaggedHitRate > 0);
  assert.equal(bt.recall, 100);
  assert.equal(bt.rows.find((r) => r.id === "hit1").multiplier, 4);
  const generated = C.backtestSample(C.boardForNiche("home workouts", [], NOW), NOW);
  assert.equal(generated.total, 10);
  assert.ok(generated.rows.every((r) => Number.isFinite(r.multiplier)));
});

test("saved, alert and backtest UI is local and sample labelled, with no sending", () => {
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  assert.ok(html.includes("Saved boards and alerts"));
  assert.ok(html.includes("Nothing is emailed, pushed or messaged"));
  assert.ok(html.includes("Example backtest. Roadmap: measured seven day outcomes"));
  assert.ok(app.includes("loopbreak.savedBoards.v1"));
  assert.ok(app.includes("loopbreak.alertPrefs.v1"));
  assert.ok(app.includes("Nothing was sent"));
  assert.ok(!app.includes("fetch("), "app must not send anything");
  assert.ok(!app.includes("sendBeacon"), "app must not send anything");
});

test("hamburger menu restored far right with arrows, See sample explains itself", () => {
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.ok(html.includes('id="menuBtn"'), "hamburger button missing");
  assert.ok(html.indexOf('id="menuBtn"') > html.indexOf('id="themeBtn"'), "hamburger must sit far right, after theme toggle");
  assert.ok(html.includes('id="siteMenu"'));
  assert.ok((html.match(/menuWord/g) || []).length >= 7, "menu needs section words");
  assert.ok(css.includes("clamp(212px,50vw,330px)"), "menu panel must be about half page");
  assert.ok(html.includes(">See sample<"), "pill renamed to See sample");
  assert.ok(html.includes('href="#boardSection"'), "See sample must jump to the sample board");
  assert.ok(!html.includes("anchorNav"), "duplicate anchor chips removed, hamburger is the nav");
  assert.ok(html.includes('data-theme="light"'), "white mode stays default");
});

test("score breakdown traces weights, inputs and contribution per post", () => {
  const s = C.scorePost({ ...buried, sample: true, sourceKind: "curated-sample" }, NOW);
  const b = s.breakdown;
  assert.equal(b.total, s.total);
  assert.deepEqual(b.components.map((c) => c.key), ["effort", "outlier", "velocity", "smallCreator"]);
  assert.deepEqual(b.components.map((c) => c.maxPoints), [42, 26, 18, 10]);
  const pointsSum = b.components.reduce((sum, c) => sum + c.points, 0);
  assert.ok(Math.abs(pointsSum - b.rawTotal) <= 0.25, "points " + pointsSum + " vs raw " + b.rawTotal);
  assert.equal(s.total, Math.round(Math.min(100, Math.max(0, b.rawTotal))));
  for (const c of b.components) {
    assert.ok(c.points >= 0 && c.points <= c.maxPoints, c.key + " points out of range");
    assert.ok(c.weight.length > 5 && c.formula.length > 5, c.key + " needs a weight rule and formula");
    assert.ok(Object.values(c.inputs).every((v) => Number.isFinite(v)), c.key + " inputs must be real numbers");
  }
  const effort = b.components[0];
  assert.equal(effort.inputs.views, buried.views);
  assert.equal(effort.inputs.saves, buried.saves);
  assert.ok(effort.weight.includes("Saves x3") && effort.weight.includes("shares x2.5") && effort.weight.includes("views x0"));
  assert.equal(b.components[1].inputs.creatorTypicalViews, buried.creatorTypicalViews);
  assert.equal(b.components[1].inputs.outlier, 4);
  assert.equal(b.components[3].inputs.followers, buried.followers);
  assert.equal(b.components[3].points, 10, "18K followers earns the full small creator bonus");
  assert.deepEqual(C.SCORE_WEIGHTS.effort, { maxPoints: 42, saves: 3, shares: 2.5, comments: 2, likes: 0.4, views: 0, rateMultiplier: 175 });
  assert.ok(b.formula.includes("Views weight x0"));
});

test("effort signal contributions add back up to the effort points", () => {
  const b = C.scorePost(buried, NOW).breakdown;
  assert.deepEqual(b.effortSignals.map((x) => [x.key, x.weight]), [["saves", 3], ["shares", 2.5], ["comments", 2], ["likes", 0.4]]);
  for (const sig of b.effortSignals) {
    assert.equal(sig.count, buried[sig.key]);
    assert.equal(sig.weighted, Math.round(sig.count * sig.weight * 10) / 10);
  }
  const shared = b.effortSignals.reduce((sum, x) => sum + x.points, 0);
  assert.ok(Math.abs(shared - b.components[0].points) <= 0.25, "signal points " + shared + " vs effort " + b.components[0].points);
  assert.ok(b.effortSignals[0].points > b.effortSignals[3].points, "saves must outweigh likes");
});

test("breakdown caps and empty inputs stay traceable, never NaN", () => {
  const capped = C.scorePost({ ...buried, saves: 90000, shares: 50000, comments: 30000, likes: 90000 }, NOW);
  /* Updated with the formula hardening: this fixture has saves and likes
     above views, so signals clamp to views and the confidence shrink
     applies. Effort now lands just under the cap instead of exactly on
     it, and the safeguard is named. The cap itself is unchanged. */
  assert.ok(capped.breakdown.components[0].points <= 42, "effort points never pass the stated max");
  assert.ok(capped.breakdown.components[0].points > 40, "a genuinely huge effort rate still nearly maxes effort");
  assert.ok(capped.breakdown.safeguards.some((g) => g.key === "signal-clamped"));
  assert.ok(capped.total <= 100);
  const empty = C.scorePost({ id: "z", views: 0, postedAt: NOW }, NOW);
  assert.ok(Number.isFinite(empty.total));
  assert.ok(empty.breakdown.components.every((c) => Number.isFinite(c.points)));
  assert.equal(empty.breakdown.effortSignals.reduce((sum, x) => sum + x.points, 0), 0);
});

test("every board post carries a sample source label in its breakdown", () => {
  const generated = C.rankPosts(C.boardForNiche("skincare", [], NOW), NOW);
  assert.ok(generated.every((p) => p.sourceKind === "generated-sample"));
  assert.ok(generated.every((p) => p.score.breakdown.source.sample === true));
  assert.ok(generated.every((p) => p.score.breakdown.source.label === "Sample data: generated sample post for this niche"));
  const mixed = C.rankPosts(C.boardForNiche("clipping", [buried], NOW), NOW);
  const curated = mixed.find((p) => p.id === "a");
  assert.equal(curated.sourceKind, "curated-sample");
  assert.equal(curated.score.breakdown.source.label, "Sample data: curated sample post");
  assert.equal(C.sourceLabel({ sample: true }), "Sample data");
  assert.equal(C.sourceLabel({}), "Post data provided to the scorer");
});

test("breakdown UI renders from core data and white hamburger is kept", () => {
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.ok(app.includes("scoreTrace(p, i === 0)"), "every card gets a breakdown, top card open");
  assert.ok(app.includes("Score breakdown"));
  assert.ok(app.includes("b.source.label"), "source label comes from core, not retyped copy");
  assert.ok(app.includes("b.components.map"), "weights and points render from the breakdown");
  assert.ok(app.includes("roadmap platform data"));
  assert.ok(css.includes(".scoreTrace{grid-column:1/-1"), "breakdown spans the full card width");
  assert.ok(html.includes('data-theme="light"'), "white mode stays default");
  assert.ok(html.indexOf('id="menuBtn"') > html.indexOf('id="themeBtn"'), "hamburger stays far right");
  assert.ok(css.includes('html[data-theme="light"] .menuBtn{color:#0c1f18;background:#fff'), "hamburger stays white in light mode");
  assert.ok(css.includes("linear-gradient(180deg,#ffffff,#f4faf6 70%)"), "menu panel stays white in light mode");
});

test("card photo is a wide top banner and the score badge does not overlap it", () => {
  const root = path.join(__dirname, "..");
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  const thumb = app.slice(app.indexOf('class="thumbWrap"'), app.indexOf('class="cardBody"'));
  assert.ok(!thumb.includes("scoreRing"), "score badge must not sit on the card photo");
  assert.ok(app.includes('class="cardTopRow"') && app.includes("scoreRingInline"), "score badge sits inline beside the creator row");
  assert.ok(css.includes(".thumbWrap{grid-column:1/-1;min-height:0;aspect-ratio:16/8"), "card photo is a wide banner, not a slim tall crop");
  assert.ok(css.includes(".card.top .thumbWrap{aspect-ratio:21/7"), "top card gets a wider banner crop");
  assert.ok(css.includes(".scoreRingInline{\n  position:relative;left:auto;bottom:auto"), "score badge is in flow, never overlaid");
});

test("menu words only, no icons, small arrows, search on top, no top chips", () => {
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  const menu = html.slice(html.indexOf('id="siteMenu"'), html.indexOf("</aside>"));
  assert.ok(menu.indexOf('id="menuSearchForm"') > -1, "menu needs niche search");
  assert.ok(!menu.includes('class="menuActions"'), "top chips removed, words and arrows only");
  assert.ok(menu.indexOf('id="menuSearchForm"') < menu.indexOf('class="menuList"'), "search comes before the list");
  assert.equal((menu.match(/class="menuIcon"/g) || []).length, 0, "menu icons removed, words only");
  assert.equal((menu.match(/class="menuChevron"/g) || []).length, 11, "small arrow per word");
  assert.equal((menu.match(/class="menuWord"/g) || []).length, 11);
  assert.ok(menu.includes(">Import<") && menu.includes(">What's real<"), "menu reaches import and what's real");
  assert.ok(!menu.includes("menuDot"), "old dot list is gone");
  assert.ok(!menu.includes("menuCta"), "bottom call to action replaced by top actions");
  for (const id of ["menuThemeBtn", "menuSaveBtn"]) assert.ok(!menu.includes('id="' + id + '"'), id + " chip removed");
  assert.ok(html.includes('document.getElementById("searchForm").requestSubmit()'), "menu search runs the real board search");
  assert.ok(!menu.includes("menuHead"), "no duplicate brand header inside the menu panel");
  assert.equal((html.match(/class="brand"/g) || []).length, 1, "one header brand only");
  assert.ok(!/seesaw/i.test(html + css), "no copied branding anywhere");
  assert.ok(css.includes(".menuList a .menuChevron{width:13px;height:13px"), "small arrows");
  assert.ok(css.includes('html[data-theme="light"] .menuSearch{background:#fff'), "menu search stays white in light mode");
  assert.ok(css.includes("clamp(212px,50vw,330px)"), "menu stays about half page");
});

/* CSV import: the user's own posts, same weights, clear labels. */
const CSV_HEAD = "title,creator,platform,views,saves,shares,replies,followers,age_hours,typical_views";

test("csv parser handles quoted commas, escaped quotes, line breaks and CRLF", () => {
  const csv = "\uFEFF" + CSV_HEAD + "\r\n"
    + '"Three cuts, one winner, said ""nobody""",@clipcraft,TikTok,"42,100",2640,1180,412,18400,9,9800\r\n'
    + '"First line\nsecond line, still one title",@reelroom,Instagram,19800,980,390,264,31000,26,11200\r\n';
  const rows = C.parseCsvRows(csv);
  assert.equal(rows.length, 3);
  assert.equal(rows[1][0], 'Three cuts, one winner, said "nobody"');
  assert.equal(rows[2][0], "First line\nsecond line, still one title");
  const result = C.parseImportedCsv(csv, NOW);
  assert.equal(result.ok, true);
  assert.equal(result.posts.length, 2);
  assert.equal(result.posts[0].views, 42100, "quoted thousands count read as a number");
  assert.equal(result.posts[0].caption, 'Three cuts, one winner, said "nobody"');
  assert.equal(result.posts[0].sourceKind, "imported");
  assert.equal(result.posts[0].sample, false);
});

test("imported posts rank by effort signals with the same weights as sample posts", () => {
  const csv = [CSV_HEAD,
    "Huge reach thin saves,@mega,TikTok,1900000,3400,2100,1200,2400000,20,1750000",
    "Small post people kept,@small,Instagram,19800,980,390,264,31000,26,11200",
    "Buried gold with receipts,@clipcraft,TikTok,42100,2640,1180,412,18400,9,9800"
  ].join("\n");
  const ranked = C.rankPosts(C.parseImportedCsv(csv, NOW).posts, NOW);
  assert.deepEqual(ranked.map((p) => p.creator), ["@clipcraft", "@small", "@mega"]);
  assert.ok(ranked[0].score.total > ranked[1].score.total && ranked[1].score.total > ranked[2].score.total);
  const b = ranked[0].score.breakdown;
  assert.equal(b.source.sample, false);
  assert.equal(b.source.label, "Your imported data: numbers from your CSV, scored in this browser");
  assert.deepEqual(b.components.map((c) => c.maxPoints), [42, 26, 18, 10], "same component caps as the sample board");
  assert.ok(b.components[0].weight.includes("Saves x3") && b.components[0].weight.includes("views x0"));
  assert.equal(b.components[0].inputs.saves, 2640);
  assert.equal(b.components[1].inputs.creatorTypicalViews, 9800);
});

test("views alone score low on imported data too", () => {
  const csv = [CSV_HEAD,
    "\"Five million views, nobody kept it\",@mega,TikTok,5000000,10,5,2,2400000,20,4900000",
    "\"Twenty thousand views, people kept it\",@small,TikTok,20000,1200,500,200,9000,10,8000"
  ].join("\n");
  const ranked = C.rankPosts(C.parseImportedCsv(csv, NOW).posts, NOW);
  assert.equal(ranked[0].creator, "@small");
  assert.ok(ranked[1].score.total < 35, "views only score was " + ranked[1].score.total);
});

test("bad csv fails with a clear error naming the missing columns", () => {
  const missing = C.parseImportedCsv("title,views\nA post,1000", NOW);
  assert.equal(missing.ok, false);
  assert.ok(missing.errors[0].includes("Missing required columns: saves, shares, replies"));
  assert.ok(missing.errors.join(" ").includes("title, views, saves, shares, replies"));
  assert.ok(missing.errors.join(" ").includes("Your header row was read as: title, views"));
  assert.equal(C.parseImportedCsv("", NOW).ok, false);
  assert.ok(C.parseImportedCsv("", NOW).errors[0].includes("No CSV yet"));
  assert.equal(C.parseImportedCsv(CSV_HEAD, NOW).ok, false);
  const allBad = C.parseImportedCsv(CSV_HEAD + "\nNo views here,@x,TikTok,,10,5,2,100,5,100", NOW);
  assert.equal(allBad.ok, false);
  assert.ok(allBad.warnings.join(" ").includes("views is empty"));
});

test("different csv files build different boards and different briefs", () => {
  const csvA = [CSV_HEAD,
    "Why your clip dies at second four,@a,TikTok,30000,1800,700,300,12000,8,9000",
    "Ranked hooks by saves,@a,X,25000,900,400,180,12000,12,20000",
    "Generic motivation,@mega,TikTok,900000,2000,900,500,2000000,30,850000"
  ].join("\n");
  const csvB = [CSV_HEAD,
    "Best suya in Yaba under three thousand, tested,@suya,TikTok,29400,1540,870,455,9800,11,6100",
    "Midnight jollof map, where do you go?,@lagos,Reddit,8400,310,140,388,22000,16,5200",
    "Three underrated songs your DJ missed,@sound,Instagram,51200,1980,1050,610,45200,18,39000"
  ].join("\n");
  const boardA = C.rankPosts(C.parseImportedCsv(csvA, NOW).posts, NOW);
  const boardB = C.rankPosts(C.parseImportedCsv(csvB, NOW).posts, NOW);
  assert.notDeepEqual(boardA.map((p) => p.caption), boardB.map((p) => p.caption));
  assert.notDeepEqual(boardA.map((p) => p.score.total), boardB.map((p) => p.score.total));
  const briefA = C.importedBrief(boardA);
  const briefB = C.importedBrief(boardB);
  assert.ok(briefA.ideas.join(" ").includes(boardA[0].caption), "brief quotes the real top title from file A");
  assert.ok(briefB.ideas.join(" ").includes(boardB[0].caption), "brief quotes the real top title from file B");
  assert.notEqual(briefA.ideas.join(" "), briefB.ideas.join(" "));
  assert.deepEqual(briefA.basedOn, boardA.slice(0, 3).map((p) => p.id));
});

test("csv aliases, k counts and missing optional columns are handled honestly", () => {
  const csv = "caption,handle,network,plays,bookmarks,reposts,comments\n"
    + "Aliased columns still score,@alias,IG,12.4k,900,300,150\n"
    + "Second post,@alias,Twitter,8000,200,80,40";
  const result = C.parseImportedCsv(csv, NOW);
  assert.equal(result.ok, true);
  assert.equal(result.posts[0].views, 12400);
  assert.equal(result.posts[0].saves, 900);
  assert.equal(result.posts[0].platform, "instagram");
  assert.equal(result.posts[1].platform, "x");
  const warnings = result.warnings.join(" ");
  assert.ok(warnings.includes("no age_hours"), "age fallback is named");
  assert.ok(warnings.includes("no typical_views"), "outlier fallback is named");
  assert.ok(warnings.includes("no small creator bonus"), "followers fallback is named");
  const ranked = C.rankPosts(result.posts, NOW);
  assert.equal(ranked[0].score.breakdown.components[3].points, 0, "unknown followers earn no bonus");
  assert.equal(C.parseCsvCount("1.2M"), 1200000);
  assert.equal(C.parseCsvCount(""), null);
  assert.equal(C.parseCsvCount("lots"), null);
});

test("sample csv template parses, is labelled as examples, and ranks thin reach last", () => {
  const template = C.sampleCsvTemplate();
  assert.ok(template.startsWith("title,creator,platform,views,saves,shares,replies"));
  const result = C.parseImportedCsv(template, NOW);
  assert.equal(result.ok, true);
  assert.equal(result.posts.length, 4);
  assert.ok(result.posts.every((p) => p.caption.includes("Example post, replace me")));
  const ranked = C.rankPosts(result.posts, NOW);
  assert.ok(ranked[ranked.length - 1].caption.includes("huge reach, thin saves"));
  const summary = C.importedSummary(ranked);
  assert.equal(summary.count, 4);
  assert.equal(summary.topScore, ranked[0].score.total);
  assert.ok(summary.saveRatePct > 0 && summary.platforms.includes("TikTok"));
});

test("import ui and what's real section are present and honest", () => {
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  assert.ok(html.includes('id="import"') && html.includes('id="csvFile"') && html.includes('id="csvText"'));
  assert.ok(html.includes("Score my CSV") && html.includes("Download sample CSV"));
  assert.ok(html.includes("Your imported data"));
  assert.ok(html.includes("never uploaded"));
  assert.ok(html.includes("title, views, saves, shares, replies"), "required columns named in the UI");
  assert.ok(html.includes("What's real"));
  for (const status of ["Real now", "Sample", "Roadmap"]) assert.ok(html.includes(status), status + " status in the table");
  assert.ok(html.includes("Mindcase roadmap"));
  assert.ok(html.includes("Questions people will ask") && html.includes("Roadmap"));
  assert.ok(html.includes("Is my CSV uploaded anywhere?"));
  assert.ok(app.includes("parseImportedCsv") && app.includes("importedBrief") && app.includes("sampleCsvTemplate"));
  assert.ok(app.includes("Your imported data board"));
  assert.ok(!app.includes("fetch("), "import must not upload anything");
  assert.ok(!app.includes("sendBeacon"), "import must not send anything");
});

test("quick actions are gradient glass tiles with motion and active state", () => {
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  for (const href of ['href="#import"', 'href="#boardSection"', 'href="#brief"', 'href="#saved"'])
    assert.ok(html.includes(href), href);
  for (const cls of ["qaEmerald", "qaOrange", "qaViolet", "qaBlue"]) assert.ok(html.includes(cls), cls);
  assert.match(css, /quick-actions-beautify/);
  assert.match(css, /backdrop-filter:blur\(14px\)/);
  assert.match(css, /@keyframes qaRise/);
  assert.match(css, /\.qa\.isActive\{/);
  assert.match(app, /IntersectionObserver/);
  assert.match(app, /isActive/);
});

/* Formula hardening: adversarial inputs must not buy a top score, and
   every safeguard that fires is named in the breakdown. */
const guardKeys = (score) => score.breakdown.safeguards.map((g) => g.key);

test("tiny views with huge saves cannot buy buried gold", () => {
  const tiny = C.scorePost({ ...buried, views: 10, saves: 1000, shares: 500, comments: 500, likes: 500, creatorTypicalViews: 10 }, NOW);
  assert.ok(tiny.total < 35, "tiny views score was " + tiny.total);
  assert.ok(tiny.total < C.scorePost(buried, NOW).total - 40);
  for (const key of ["signal-clamped", "integrity-shrink", "low-view-confidence"])
    assert.ok(guardKeys(tiny).includes(key), key + " safeguard named");
  const small = C.scorePost({ ...buried, views: 500, saves: 200, shares: 80, comments: 40, likes: 100, creatorTypicalViews: 400 }, NOW);
  const proven = C.scorePost({ ...buried, views: 50000, saves: 20000, shares: 8000, comments: 4000, likes: 10000, creatorTypicalViews: 40000 }, NOW);
  assert.ok(small.total < proven.total, "same rates, more views, more trust");
  assert.ok(small.breakdown.confidencePct < proven.breakdown.confidencePct);
});

test("saves above views clamp to views and flag the mismatch", () => {
  const over = C.scorePost({ ...buried, views: 1000, saves: 5000, shares: 100, comments: 50, likes: 200, creatorTypicalViews: 900 }, NOW);
  assert.equal(over.breakdown.components[0].inputs.saves, 1000, "saves clamped to views");
  assert.ok(guardKeys(over).includes("signal-clamped"));
  assert.ok(over.total < C.scorePost(buried, NOW).total);
  const honest = C.scorePost({ ...buried, views: 1000, saves: 400, shares: 100, comments: 50, likes: 200, creatorTypicalViews: 900 }, NOW);
  assert.ok(!guardKeys(honest).includes("signal-clamped"));
});

test("negative, NaN, Infinity and unreadable inputs score safely, never NaN", () => {
  const junk = [
    { ...buried, views: NaN, saves: Infinity, shares: -5, comments: "lots", likes: null, followers: -1, creatorTypicalViews: NaN, postedAt: "yesterday" },
    { ...buried, views: -100, saves: -1, shares: Infinity, comments: NaN, likes: -50, followers: Infinity, creatorTypicalViews: -10, postedAt: NaN },
    {},
    null,
    undefined,
    { views: 1e15, saves: 1e15, shares: 1e15, comments: 1e15, likes: 1e15, followers: 1e15, creatorTypicalViews: 1, postedAt: NOW }
  ];
  for (const post of junk) {
    const score = C.scorePost(post, NOW);
    assert.ok(Number.isFinite(score.total) && score.total >= 0 && score.total <= 100, "total was " + score.total);
    assert.ok(score.breakdown.components.every((c) => Number.isFinite(c.points)));
    assert.ok(score.breakdown.components.every((c) => Object.values(c.inputs).every((v) => Number.isFinite(v))));
  }
  const flagged = C.scorePost(junk[0], NOW);
  assert.ok(guardKeys(flagged).some((k) => k.startsWith("invalid-")), "invalid inputs are named");
  assert.ok(flagged.total < 35, "junk inputs stay near the floor, was " + flagged.total);
});

test("future dates hit the age floor and cannot mint velocity", () => {
  const future = C.scorePost({ ...buried, postedAt: NOW + 30 * 24 * H }, NOW);
  assert.ok(guardKeys(future).includes("future-date"));
  assert.equal(future.breakdown.components[2].inputs.ageHours, C.SCORE_SAFEGUARDS.ageFloorHours);
  const instant = C.scorePost({ ...buried, postedAt: NOW }, NOW);
  assert.ok(guardKeys(instant).includes("age-floor"));
  assert.ok(instant.breakdown.components[2].points <= 18);
  assert.ok(future.total <= C.scorePost(buried, NOW).total + 2, "future date buys nothing meaningful");
});

test("zero or tiny typical views earn no fake outlier bonus", () => {
  const zero = C.scorePost({ ...buried, creatorTypicalViews: 0 }, NOW);
  assert.ok(guardKeys(zero).includes("typical-unknown"));
  assert.equal(zero.breakdown.components[1].points, 8, "unknown typical is neutral");
  const tinyTypical = C.scorePost({ ...buried, creatorTypicalViews: 1 }, NOW);
  assert.ok(guardKeys(tinyTypical).includes("typical-confidence"));
  assert.ok(tinyTypical.breakdown.components[1].points < 9, "typical of 1 proves nothing, was " + tinyTypical.breakdown.components[1].points);
  assert.ok(C.scorePost(buried, NOW).breakdown.components[1].points > 20, "a real typical still earns the bonus");
});

test("likes only cannot carry a post, saves still can", () => {
  const likesOnly = C.scorePost({ ...buried, saves: 0, shares: 0, comments: 0, likes: 40000, followers: 5000000, creatorTypicalViews: 40000 }, NOW);
  assert.ok(likesOnly.breakdown.components[0].points <= C.SCORE_SAFEGUARDS.likesMaxPoints, "likes effort was " + likesOnly.breakdown.components[0].points);
  assert.ok(guardKeys(likesOnly).includes("likes-cap"));
  assert.ok(likesOnly.total < 35, "likes only total was " + likesOnly.total);
  const savesOnly = C.scorePost({ ...buried, saves: 4000, shares: 0, comments: 0, likes: 0 }, NOW);
  assert.ok(savesOnly.breakdown.components[0].points > 25, "saves alone still carry effort");
});

test("old viral posts keep effort but lose velocity", () => {
  const viral = { ...buried, views: 2000000, saves: 100000, shares: 50000, comments: 20000, likes: 200000, followers: 5000000, creatorTypicalViews: 100000 };
  const fresh = C.scorePost({ ...viral, postedAt: NOW - 10 * H }, NOW);
  const old = C.scorePost({ ...viral, postedAt: NOW - 720 * H }, NOW);
  assert.ok(guardKeys(old).includes("velocity-decay"));
  assert.ok(old.breakdown.components[2].points < fresh.breakdown.components[2].points / 4, "velocity decays hard by 30 days");
  assert.ok(Math.abs(old.breakdown.components[0].points - fresh.breakdown.components[0].points) < 0.2, "effort points survive age");
  assert.ok(old.total < fresh.total);
});

test("follower bonus tapers with no cliff at 50K or 250K", () => {
  const at = (f) => C.smallCreatorPoints(f);
  assert.equal(at(0), 0, "unknown followers earn nothing");
  assert.equal(at(18000), 10);
  assert.ok(Math.abs(at(49999) - at(50000)) < 0.01, "no cliff at 50K");
  assert.ok(Math.abs(at(249999) - at(250000)) < 0.01, "no cliff at 250K");
  assert.equal(at(60000), 5);
  assert.equal(at(200000), 5);
  assert.equal(at(300000), 0);
  assert.equal(at(5000000), 0);
  const before = C.scorePost({ ...buried, followers: 49999 }, NOW).total;
  const after = C.scorePost({ ...buried, followers: 50000 }, NOW).total;
  assert.ok(Math.abs(before - after) <= 1, "one follower cannot move the score by 5");
});

test("identical bot like signals and duplicate rows shrink", () => {
  const uniform = C.scorePost({ ...buried, saves: 1000, shares: 1000, comments: 1000 }, NOW);
  const varied = C.scorePost({ ...buried, saves: 1400, shares: 900, comments: 700 }, NOW);
  assert.ok(guardKeys(uniform).includes("uniform-signals"));
  assert.ok(uniform.total < varied.total, "uniform signals score below varied signals at the same volume");
  const smallUniform = C.scorePost({ ...buried, saves: 5, shares: 5, comments: 5 }, NOW);
  assert.ok(!guardKeys(smallUniform).includes("uniform-signals"), "tiny identical counts are not flagged");
  const single = C.scorePost(buried, NOW).total;
  const copies = C.rankPosts([{ ...buried, id: "x" }, { ...buried, id: "y" }, { ...buried, id: "z" }], NOW);
  assert.ok(copies.every((p) => p.score.total < single), "each duplicate copy scores below the single post");
  assert.ok(copies.every((p) => guardKeys(p.score).includes("duplicate-rows")));
  const distinct = C.rankPosts([buried, mega], NOW);
  assert.ok(distinct.every((p) => !guardKeys(p.score).includes("duplicate-rows")));
});

test("views alone still score near the floor after hardening", () => {
  const reach = C.scorePost({ ...buried, views: 5000000, saves: 0, shares: 0, comments: 0, likes: 0, followers: 5000000, creatorTypicalViews: 5000000, postedAt: NOW - 100 * H }, NOW);
  assert.ok(reach.total <= 10, "views only total was " + reach.total);
  assert.equal(reach.breakdown.components[0].points, 0);
  assert.equal(C.SCORE_WEIGHTS.effort.views, 0);
});

test("sensitivity backtest sweeps thresholds and weight perturbations", () => {
  const topics = ["clipping", "Afrobeats", "Lagos food", "AI tools", "football"];
  const pooled = topics.flatMap((t) => C.boardForNiche(t, [], NOW));
  const sens = C.sensitivityBacktest(pooled, NOW);
  assert.equal(sens.sample, true);
  assert.equal(sens.total, 50);
  assert.deepEqual(sens.thresholds.map((r) => r.threshold), [45, 55, 62, 70, 78, 85]);
  for (let i = 1; i < sens.thresholds.length; i++)
    assert.ok(sens.thresholds[i].flagged <= sens.thresholds[i - 1].flagged, "higher threshold flags fewer posts");
  assert.equal(sens.variants.length, 8);
  assert.equal(sens.variants[0].key, "base");
  assert.ok(sens.variants.every((v) => v.topPickId && Number.isFinite(v.flaggedHitRate) && Number.isFinite(v.recall)));
  assert.equal(sens.stability.variantsTested, 7);
  assert.ok(sens.stability.topPickStablePct >= 0 && sens.stability.topPickStablePct <= 100);
  assert.ok(sens.stability.topThreeOverlapPct >= 0 && sens.stability.topThreeOverlapPct <= 100);
  const base62 = sens.thresholds.find((r) => r.threshold === 62);
  assert.equal(base62.flaggedHitRate, sens.flaggedHitRate, "threshold sweep and headline agree");
  assert.equal(base62.viewsOnlyHitRate, sens.viewsOnlyHitRate, "views only baseline agrees");
  assert.ok(sens.flaggedHitRate > sens.viewsOnlyHitRate, "score picks beat views only picks on the pooled sample");
  const likesVariant = sens.variants.find((v) => v.key === "likes-double");
  assert.ok(Math.abs(likesVariant.meanScore - sens.variants[0].meanScore) < 3, "doubling likes weight barely moves scores because the cap holds");
  assert.deepEqual(C.sensitivityBacktest([], NOW).thresholds.length, 6, "empty sample still returns the sweep shape");
});

test("formula hardening UI is live computed, sample labelled, menu kept", () => {
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  assert.ok(html.includes("Formula thresholds, hardening and backtest"));
  assert.ok(html.includes("measured seven day outcomes"));
  assert.ok(html.includes("flattered") || html.includes("expected by construction"), "sample limits stated in the section");
  assert.ok(app.includes("sensitivityBacktest(pooledSamplePosts(), now, flagThreshold)"), "numbers computed live from core at the user flag line");
  assert.ok(app.includes("Threshold sweep") && app.includes("Weight perturbations"));
  assert.ok(app.includes("views only baseline"));
  assert.ok(app.includes("Safeguards applied"), "card breakdown names fired safeguards");
  assert.ok(app.includes("b.safeguards"), "safeguards render from core breakdown data");
  assert.ok(css.includes(".safeguardGrid") && css.includes('html[data-theme="light"] .safeguardGrid article'), "white mode safeguard cards");
  assert.ok(html.includes('data-theme="light"'), "white mode stays default");
  const menu = html.slice(html.indexOf('id="siteMenu"'), html.indexOf("</aside>"));
  assert.equal((menu.match(/class="menuChevron"/g) || []).length, 11, "hamburger words and arrows kept, Proof added");
  assert.ok(menu.includes(">Formula<"), "menu reaches the formula section");
  assert.ok(!app.includes("fetch("), "formula section sends nothing");
});


/* Formula thresholds: one band definition in core.js, used everywhere. */

test("score bands partition 0 to 100 at the 78, 62 and 45 cuts", () => {
  assert.deepEqual(C.SCORE_BANDS.map((b) => [b.label, b.min, b.max]), [
    ["Buried gold", 78, 100], ["Strong", 62, 77], ["Watch", 45, 61], ["Thin", 0, 44]
  ]);
  for (let score = 0; score <= 100; score++) {
    const band = C.scoreBand(score);
    assert.ok(score >= band.min && score <= band.max, score + " outside " + band.label);
  }
  assert.equal(C.scoreBand(44).label, "Thin");
  assert.equal(C.scoreBand(45).label, "Watch");
  assert.equal(C.scoreBand(61).label, "Watch");
  assert.equal(C.scoreBand(62).label, "Strong");
  assert.equal(C.scoreBand(77).label, "Strong");
  assert.equal(C.scoreBand(78).label, "Buried gold");
  assert.equal(C.scoreBand(100).label, "Buried gold");
  assert.equal(C.scoreBand(-5).label, "Thin");
  assert.equal(C.scoreBand(500).label, "Buried gold");
  assert.equal(C.scoreBand(NaN).label, "Thin");
  for (const band of C.SCORE_BANDS) {
    assert.ok(band.meaning.length > 30 && band.why.length > 60, band.label + " needs a meaning and a why");
    assert.ok(band.why.includes("effort"), band.label + " why must talk about the effort rate");
    assert.equal(band.rangeLabel, band.min + " to " + band.max);
  }
});

test("score label, band and breakdown band always agree", () => {
  const ranked = C.rankPosts(C.boardForNiche("skincare", [], NOW).concat([mega, buried]), NOW);
  for (const post of ranked) {
    const band = C.scoreBand(post.score.total);
    assert.equal(post.score.label, band.label);
    assert.equal(post.score.band.key, band.key);
    assert.equal(post.score.band.rangeLabel, band.rangeLabel);
    assert.equal(post.score.breakdown.band.label, band.label);
    assert.equal(post.score.breakdown.band.why, band.why);
  }
  assert.equal(C.scorePost(mega, NOW).label, "Thin", "huge reach with thin saves stays Thin");
  assert.ok(C.shareText({ ...buried, score: C.scorePost(buried, NOW) }, "clipping").includes(C.scoreBand(C.scorePost(buried, NOW).total).rangeLabel));
});

test("flag threshold validates its range and defaults to the Strong cut", () => {
  assert.deepEqual(C.FLAG_THRESHOLD, { default: 62, min: 30, max: 95, sweep: [45, 55, 62, 70, 78, 85] });
  assert.equal(C.FLAG_THRESHOLD.default, C.SCORE_BANDS.find((b) => b.label === "Strong").min);
  assert.deepEqual(C.validateFlagThreshold(62), { ok: true, value: 62, error: "" });
  assert.deepEqual(C.validateFlagThreshold("70"), { ok: true, value: 70, error: "" });
  assert.equal(C.validateFlagThreshold(30).ok, true);
  assert.equal(C.validateFlagThreshold(95).ok, true);
  const high = C.validateFlagThreshold(500);
  assert.equal(high.ok, false); assert.equal(high.value, 95); assert.ok(high.error.includes("30 to 95"));
  const low = C.validateFlagThreshold(3);
  assert.equal(low.ok, false); assert.equal(low.value, 30);
  for (const bad of ["", "abc", null, undefined, NaN, Infinity, true]) {
    const checked = C.validateFlagThreshold(bad);
    assert.equal(checked.ok, false, String(bad));
    assert.equal(checked.value, null, String(bad) + " must not invent a value");
  }
  assert.equal(C.normalizeFlagThreshold(undefined), 62);
  assert.equal(C.normalizeFlagThreshold("junk", 70), 70);
  assert.equal(C.normalizeFlagThreshold(500), 95);
  assert.equal(C.flagThresholdContext(62), "Strong and above");
  assert.equal(C.flagThresholdContext(78), "Buried gold and above");
  assert.equal(C.flagThresholdContext(70), "inside Strong (62 to 77)");
  assert.equal(C.flagThresholdContext(45), "Watch and above");
});

test("flagged recount moves with the threshold and never changes scores", () => {
  const ranked = C.rankPosts(C.boardForNiche("clipping", [], NOW), NOW);
  const totalsBefore = ranked.map((p) => p.score.total);
  const at45 = C.flaggedSummary(ranked, 45);
  const at62 = C.flaggedSummary(ranked, 62);
  const at78 = C.flaggedSummary(ranked, 78);
  const at95 = C.flaggedSummary(ranked, 95);
  assert.ok(at45.flagged >= at62.flagged && at62.flagged >= at78.flagged && at78.flagged >= at95.flagged);
  assert.equal(at62.flagged, ranked.filter((p) => p.score.total >= 62).length);
  assert.equal(at62.total, ranked.length);
  assert.equal(at62.context, "Strong and above");
  assert.deepEqual(ranked.map((p) => p.score.total), totalsBefore, "recount must not rescore");
  const counts = C.bandCounts(ranked);
  assert.deepEqual(counts.map((b) => b.label), ["Buried gold", "Strong", "Watch", "Thin"]);
  assert.equal(counts.reduce((sum, b) => sum + b.count, 0), ranked.length, "band counts add up to the board");
  assert.equal(at45.flagged, counts[0].count + counts[1].count + counts[2].count, "flagging at the Watch cut counts Watch and above");
  assert.equal(C.flaggedSummary([], 62).flagged, 0);
  assert.equal(C.flaggedSummary(null, "junk").threshold, 62);
  /* Imported boards recount the same way. */
  const imported = C.rankPosts(C.parseImportedCsv(C.sampleCsvTemplate(), NOW).posts, NOW);
  assert.equal(C.flaggedSummary(imported, 62).flagged, imported.filter((p) => p.score.total >= 62).length);
});

test("alerts, brief and backtest all use the same flag threshold", () => {
  const ranked = C.rankPosts(C.boardForNiche("clipping", [], NOW), NOW);
  const matches = C.alertMatches(ranked, { enabled: true, threshold: 70 });
  assert.equal(matches.length, C.flaggedSummary(ranked, 70).flagged, "alert matches equal the board recount");
  const brief = C.patternBrief(ranked, "clipping", 70);
  assert.equal(brief.threshold, 70);
  assert.equal(brief.flaggedCount, C.flaggedSummary(ranked, 70).flagged);
  assert.ok(brief.thresholdLine.includes("70+") && brief.thresholdLine.includes("inside Strong"));
  assert.equal(C.patternBrief(ranked, "clipping").threshold, 62, "brief defaults to the Strong cut");
  const imported = C.rankPosts(C.parseImportedCsv(C.sampleCsvTemplate(), NOW).posts, NOW);
  const importedBrief = C.importedBrief(imported, 78);
  assert.equal(importedBrief.threshold, 78);
  assert.ok(importedBrief.thresholdLine.includes("your imported data"));
  const bt = C.backtestSample(C.boardForNiche("clipping", [], NOW), NOW, 70);
  assert.equal(bt.threshold, 70);
  assert.equal(bt.thresholdContext, "inside Strong (62 to 77)");
  assert.equal(bt.label, "Sample backtest", "backtest stays sample labelled at any threshold");
  assert.ok(bt.rows.every((r) => r.flagged === (r.score >= 70) && C.SCORE_BANDS.some((b) => b.label === r.band)));
  assert.equal(C.backtestSample(C.boardForNiche("clipping", [], NOW), NOW).threshold, 62);
  const sens = C.sensitivityBacktest(C.boardForNiche("clipping", [], NOW), NOW, 70);
  assert.equal(sens.threshold, 70);
  assert.deepEqual(sens.thresholds.map((r) => r.threshold), C.FLAG_THRESHOLD.sweep);
  assert.equal(sens.thresholds.find((r) => r.threshold === 70).flagged, sens.flagged, "sweep row at the user line equals the headline");
  assert.equal(sens.thresholds.find((r) => r.threshold === 78).context, "Buried gold and above");
  const saved = C.makeSavedBoard("clipping", ranked, brief, NOW);
  assert.equal(saved.topBand, C.scoreBand(ranked[0].score.total).label);
});

test("threshold UI renders from core, persists locally, sample labels kept", () => {
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  const core = fs.readFileSync(path.join(root, "core.js"), "utf8");
  assert.ok(html.includes('id="bandPanel"'), "board band panel present");
  assert.ok(html.includes('id="alertBandContext"'), "alert band context present");
  const slider = html.match(/id="alertThreshold" min="(\d+)" max="(\d+)" step="1" value="(\d+)"/);
  assert.ok(slider, "alert slider present");
  assert.equal(Number(slider[1]), C.FLAG_THRESHOLD.min);
  assert.equal(Number(slider[2]), C.FLAG_THRESHOLD.max);
  assert.equal(Number(slider[3]), C.FLAG_THRESHOLD.default);
  for (const needle of ["C.SCORE_BANDS", "C.flaggedSummary", "C.validateFlagThreshold", "ringTicks", "scoreBar", "renderBandPanel", "setFlagThreshold", "data-flag-marker", "flagThresholdNumber", "Score bands and thresholds", "Sample board"]) {
    assert.ok(app.includes(needle), "app missing " + needle);
  }
  assert.ok(app.includes("localStorage.setItem(ALERT_KEY"), "flag line persists through existing alert prefs");
  assert.ok(!core.includes('"Heating up"') && !core.includes('"Feed filler"'), "old band names gone from core");
  assert.ok(!app.includes("Heating up") && !html.includes("Feed filler"), "old band names gone from UI");
  for (const needle of [".bandBar", ".bandSeg", ".bandFlagMarker", ".ringTick", ".scoreBar", ".flagMarker", ".bandCard", 'html[data-theme="light"] .bandPanel']) {
    assert.ok(css.includes(needle), "css missing " + needle);
  }
  assert.ok(html.includes("Example backtest. Roadmap: measured seven day outcomes"), "sample labelling kept");
  assert.ok(html.includes("Mindcase roadmap"), "Mindcase status kept");
  assert.ok(!app.includes("fetch("), "threshold work sends nothing");
});

test("super: creator median baseline ignores one hit and classes ratios", () => {
  assert.equal(C.medianOf([100, 300, 200, 100000]), 250);
  assert.equal(C.outlierClass(26), "exceptional breakout");
  assert.equal(C.outlierClass(3.2), "viral outlier");
  assert.equal(C.outlierClass(1.2), "in line with baseline");
  const ranked = C.rankPosts([
    { ...buried, id: "m1", creator: "@same", views: 40000 },
    { ...buried, id: "m2", creator: "@same", views: 9000 },
    { ...buried, id: "m3", creator: "@same", views: 11000 }
  ], NOW);
  const base = C.creatorBaselines(ranked);
  const top = base.rows.find((r) => r.id === "m1");
  assert.equal(top.baseline, 10000);
  assert.equal(top.ratio, 4);
  assert.match(base.note, /Mindcase roadmap/);
});
test("super: calibration earns the flag line from marked breakouts", () => {
  const ranked = C.rankPosts([buried, mega,
    { ...buried, id: "c", views: 30000, saves: 1800 },
    { ...mega, id: "d", views: 800000 }], NOW);
  const winners = ranked.slice(0, 2).map((p) => p.id);
  const cal = C.calibrateThreshold(ranked, winners, 62);
  assert.equal(cal.winners, 2);
  assert.ok(cal.best.f1 >= cal.rows[0].f1);
  assert.equal(cal.best.recall, 100);
  const empty = C.calibrateThreshold(ranked, [], 62);
  assert.match(empty.verdict, /Mark at least one/);
});
test("super: hook leaderboard, board CSV and swipe file agree with board", () => {
  const ranked = C.rankPosts([buried, mega], NOW);
  const hooks = C.hookLeaderboard(ranked);
  assert.equal(hooks[0].hookType, "Receipts");
  const csv = C.boardCsv(ranked);
  assert.match(csv, /^rank,title,creator,platform,score,band/);
  assert.match(csv, /outlier_ratio/);
  const swipe = C.swipeFileMarkdown(ranked, "clipping");
  assert.match(swipe, /swipe file: clipping/);
  assert.match(swipe, /Mindcase roadmap/);
  assert.ok(!swipe.includes("\u2014") && !csv.includes("\u2014"));
});
test("super UI: calibrate section, wide image, menu word, clear label", () => {
  const html = readFileSyncSuper("index.html");
  const app = readFileSyncSuper("app.js");
  for (const id of ["super", "calibrateMarks", "applyCalibrateBtn", "baselineOut", "hookOut", "swipeBtn", "boardCsvBtn"])
    assert.ok(html.includes('id="' + id + '"'), id);
  assert.match(html, /superWide"><img src="assets\/thumbs\/podcast-clips\.jpg"/);
  assert.match(html, /menuWord">Calibrate</);
  assert.match(html, /Mindcase roadmap/);
  assert.match(app, /calibrateThreshold/);
  assert.ok(!html.split('id="super"')[1].split('id="cost"')[0].includes("\u2014"));
});
function readFileSyncSuper(name) { return fs.readFileSync(path.join(__dirname, "..", name), "utf8"); }

test("proof of functionality: three states, proof, menu word with arrow", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");
  const proof = html.split('id="proof"')[1].split("</main>")[0];
  assert.ok(html.includes('href="#proof"'), "menu reaches proof");
  assert.match(html, /href="#proof"><span class="menuWord">Proof<\/span><svg class="menuChevron"/);
  assert.match(proof, /Proof of Functionality/);
  for (const state of ["Actually implemented and tested", "In this build", "Roadmap"]) {
    assert.ok(proof.includes(state), "missing state " + state);
  }
  for (const needle of ["CSV import", "Real scoring", "Anti-gaming safeguards", "Calibration",
    "Example boards", "Mindcase roadmap", "Roadmap: live platform data",
    "measured 7 day outcomes"]) {
    assert.ok(proof.includes(needle), "proof missing " + needle);
  }
  assert.ok(proof.indexOf("Actually implemented and tested") < proof.indexOf("In this build"));
  assert.ok(proof.indexOf("In this build") < proof.indexOf("Roadmap"));
  assert.ok(!proof.includes("\u2014"), "no em dash in proof copy");
  for (const needle of [".proofGrid", ".proofCard", ".proofReal", ".proofSample", ".proofMissing"]) {
    assert.ok(css.includes(needle), "css missing " + needle);
  }
});

test("hamburger shows an X while the menu is open and lines when closed", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");
  const btn = html.slice(html.indexOf('id="menuBtn"'), html.indexOf("</button>", html.indexOf('id="menuBtn"')));
  assert.ok(btn.includes('aria-expanded="false"'), "menu starts closed");
  assert.ok(btn.includes('aria-label="Open menu"'), "closed label");
  assert.ok(btn.includes('class="iconMenu"') && btn.includes("M4 7h16M4 12h16M4 17h10"), "hamburger lines icon");
  assert.ok(btn.includes('class="iconClose"') && btn.includes("M6 6l12 12M18 6 6 18"), "X icon");
  assert.ok(css.includes('.menuBtn .iconClose{display:none}'), "X hidden while closed");
  assert.ok(css.includes('.menuBtn[aria-expanded="true"] .iconMenu{display:none}'), "lines hidden while open");
  assert.ok(css.includes('.menuBtn[aria-expanded="true"] .iconClose{display:block}'), "X shown while open");
  assert.ok(css.includes("body.menuOpen .topbar{z-index:90}"), "top bar and its X stay above the drawer");
  assert.ok(html.includes('menuBtn.setAttribute("aria-expanded", String(open))'), "aria-expanded follows open state");
  assert.ok(html.includes('open ? "Close menu" : "Open menu"'), "aria-label follows open state");
  assert.ok(!html.includes('id="menuClose"'), "one X only, on the hamburger button");
});

test("super2: data quality names gaps, duplicates and impossible rows", () => {
  const ranked = C.rankPosts([buried, mega], NOW);
  const clean = C.dataQualityReport(ranked);
  assert.equal(clean.rows, 2); assert.ok(clean.score >= 80, "score " + clean.score);
  const messy = C.dataQualityReport([ranked[0], ranked[0], { caption: "", creator: "", views: 10, saves: 99, shares: 0, comments: 0 }]);
  assert.equal(messy.duplicates, 1); assert.equal(messy.impossible, 1);
  assert.ok(messy.score < clean.score);
  assert.match(messy.limit, /Mindcase roadmap/);
  assert.equal(C.dataQualityReport([]).rows, 0);
});
test("super2: share kit and digest agree with the board and flag line", () => {
  const ranked = C.rankPosts([buried, mega], NOW);
  const kit = C.shareKit(ranked, "clipping");
  assert.equal(kit.top, 2); assert.ok(kit.post.includes(ranked[0].caption));
  assert.equal(kit.chars, kit.post.length);
  const digest = C.digestBuilder(ranked, 62);
  assert.equal(digest.total, 2);
  assert.equal(digest.flagged, ranked.filter((x) => x.score.total >= 62).length);
  assert.match(digest.text, /no message was sent/);
});
test("super2 UI: quality, share kit, tilt card, proof, no em dash", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const app = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");
  const sleek = fs.readFileSync(path.join(__dirname, "..", "sleek-3d.js"), "utf8");
  for (const needle of ["Data quality check", "Share kit and digest", "super2Card", "Nothing is sent for you"]) assert.ok(html.includes(needle), needle);
  for (const needle of ["dataQualityReport(state.ranked)", "shareKit(state.ranked", "digestBuilder(state.ranked"]) assert.ok(app.includes(needle), needle);
  assert.ok(css.includes(".super2Card")); assert.ok(sleek.includes(".super2Card"));
  assert.ok(!html.includes("\u2014"));
});
test("dock: single active shadow, no duplicate targets, no sticky touch hover", () => {
  const js = fs.readFileSync(path.join(__dirname, "..", "nav15.js"), "utf8");
  const css = fs.readFileSync(path.join(__dirname, "..", "nav15.css"), "utf8");
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert.ok(js.includes("a.id==='modePill'"), "See sample CTA kept out of dock");
  assert.ok(js.includes("x.href===href"), "dock dedupes by href");
  assert.ok(js.includes("function setActive"), "one helper owns active state");
  assert.ok(js.includes("lockUntil"), "scroll-spy locked during click scroll");
  assert.ok(css.includes("@media(hover:hover) and (pointer:fine)"), "hover is pointer only");
  assert.ok(!css.includes(".n15-links a:hover,.n15-links a.active"), "hover no longer shares active pill");
  assert.ok(html.includes("dockfix20261225"), "cache bust present");
});
