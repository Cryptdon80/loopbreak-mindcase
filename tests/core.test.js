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
