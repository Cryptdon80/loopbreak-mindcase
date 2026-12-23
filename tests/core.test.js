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
  assert.ok(["Buried gold", "Heating up", "Worth a look", "Feed filler"].includes(s.label));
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

test("prototype never claims live data, deployment or submission", () => {
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.ok(html.includes("Sample board"));
  assert.ok(html.includes("Not submitted, not deployed, no API key used"));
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
  assert.deepEqual(C.normalizeAlertPrefs(null), { enabled: false, threshold: 70, delivery: "local-only" });
  assert.deepEqual(C.parseAlertPrefs("broken"), { enabled: false, threshold: 70, delivery: "local-only" });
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
  assert.ok(html.includes("Sample backtest only: not live data, not a prediction"));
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
  assert.equal(capped.breakdown.components[0].points, 42, "effort points cap at the stated max");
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
  assert.ok(app.includes("not live platform data"));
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

test("menu words only, no icons, small arrows, search and actions on top", () => {
  const root = path.join(__dirname, "..");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  const menu = html.slice(html.indexOf('id="siteMenu"'), html.indexOf("</aside>"));
  assert.ok(menu.indexOf('id="menuSearchForm"') > -1, "menu needs niche search");
  assert.ok(menu.indexOf('class="menuActions"') > menu.indexOf('id="menuSearchForm"'), "actions sit under search, both on top");
  assert.ok(menu.indexOf('class="menuActions"') < menu.indexOf('class="menuList"'), "search and actions come before the list");
  assert.equal((menu.match(/class="menuIcon"/g) || []).length, 0, "menu icons removed, words only");
  assert.equal((menu.match(/class="menuChevron"/g) || []).length, 7, "small arrow per word");
  assert.equal((menu.match(/class="menuWord"/g) || []).length, 7);
  assert.ok(!menu.includes("menuDot"), "old dot list is gone");
  assert.ok(!menu.includes("menuCta"), "bottom call to action replaced by top actions");
  for (const id of ["menuThemeBtn", "menuSaveBtn"]) assert.ok(menu.includes('id="' + id + '"'), id + " action missing");
  assert.ok(html.includes('document.getElementById("searchForm").requestSubmit()'), "menu search runs the real board search");
  assert.ok(menu.includes("Loopbreak"), "own branding stays");
  assert.ok(!/seesaw/i.test(html + css), "no copied branding anywhere");
  assert.ok(css.includes(".menuList a .menuChevron{width:13px;height:13px"), "small arrows");
  assert.ok(css.includes('html[data-theme="light"] .menuSearch{background:#fff'), "menu search stays white in light mode");
  assert.ok(css.includes("clamp(212px,50vw,330px)"), "menu stays about half page");
});
