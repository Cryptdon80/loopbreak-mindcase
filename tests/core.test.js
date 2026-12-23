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

test("topic filter finds niche posts and falls back safely", () => {
  const posts = [buried, { ...mega, id:"c", niche:"football", caption:"press trap", hook:"trap", tags:["#football"] }];
  assert.deepEqual(C.filterByTopic(posts, "clipping").map((p) => p.id), ["a"]);
  assert.equal(C.filterByTopic(posts, "underwater basket weaving").length, 2);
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
