"use strict";
/* Loopbreak core logic. Pure functions, shared by the browser app and tests.
   No network, no API key, no storage in this file. */

const PLATFORM_COST = {
  tiktok: 0.002,
  instagram: 0.002,
  x: 0.00025,
  reddit: 0.005,
  youtube: 0.0005
};

const PLATFORM_LABEL = {
  tiktok: "TikTok",
  instagram: "Instagram",
  x: "X",
  reddit: "Reddit",
  youtube: "YouTube"
};

function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

function round1(n) { return Math.round(n * 10) / 10; }

/* Single source of truth for the score weights. scorePost reads these, the
   per post breakdown shows these, and the tests pin these, so the number on
   a card can always be traced back to the exact weights that produced it. */
const SCORE_WEIGHTS = {
  effort: { maxPoints: 42, saves: 3, shares: 2.5, comments: 2, likes: 0.4, views: 0, rateMultiplier: 175 },
  outlier: { maxPoints: 26, logMultiplier: 9, base: 8 },
  velocity: { maxPoints: 18, logMultiplier: 13 },
  smallCreator: { maxPoints: 10, under50k: 10, under250k: 5 }
};

/* Where a post's numbers came from, in plain words for the card. Every post
   in this prototype is sample data, and the label says which kind, so a
   score is never mistaken for a live measurement. */
function sourceLabel(post) {
  if (post && post.sourceKind === "curated-sample") return "Sample data: curated sample post";
  if (post && post.sourceKind === "generated-sample") return "Sample data: generated sample post for this niche";
  if (post && post.sample) return "Sample data";
  return "Post data provided to the scorer";
}

function formatCount(n) {
  if (!Number.isFinite(n)) return "0";
  if (n >= 1000000) return (n / 1000000).toFixed(n >= 10000000 ? 0 : 1).replace(/\.0$/, "") + "M";
  if (n >= 1000) return (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, "") + "K";
  return String(Math.round(n));
}

/* Buried Gold score, 0 to 100.
   The feed ranks by views. People rank by what they save, share and reply to.
   A post is "buried gold" when those effort signals are high for its view
   count, when it beats its own creator's typical post, and while it is fresh.
   Views alone never raise the score. That is the whole point. */
function scorePost(post, nowMs) {
  const now = nowMs || Date.now();
  const W = SCORE_WEIGHTS;
  const views = Math.max(1, post.views || 0);
  const saves = post.saves || 0;
  const shares = post.shares || 0;
  const comments = post.comments || 0;
  const likes = post.likes || 0;
  const followers = post.followers || 0;

  const effortSignals = [
    { key: "saves", label: "Saves", count: saves, weight: W.effort.saves },
    { key: "shares", label: "Shares", count: shares, weight: W.effort.shares },
    { key: "comments", label: "Replies", count: comments, weight: W.effort.comments },
    { key: "likes", label: "Likes", count: likes, weight: W.effort.likes }
  ].map((s) => ({ ...s, weighted: round1(s.count * s.weight) }));
  const weightedEffort = effortSignals.reduce((sum, s) => sum + s.count * s.weight, 0);
  const effortRate = weightedEffort / views;
  const effortScore = clamp(effortRate * W.effort.rateMultiplier, 0, W.effort.maxPoints);
  /* Share the capped effort points back across the signals in proportion to
     their weighted counts, so each signal shows its own contribution and
     the shares still add up to the effort points on the card. */
  effortSignals.forEach((s) => {
    s.points = weightedEffort > 0 ? round1(effortScore * (s.count * s.weight) / weightedEffort) : 0;
  });

  const typical = Math.max(1, post.creatorTypicalViews || views);
  const outlier = views / typical;
  const outlierScore = clamp(Math.log2(Math.max(0.25, outlier)) * W.outlier.logMultiplier + W.outlier.base, 0, W.outlier.maxPoints);

  const ageHours = Math.max(0.5, (now - (post.postedAt || now)) / 3600000);
  const velocity = (saves + shares + comments) / ageHours;
  const velocityScore = clamp(Math.log10(velocity + 1) * W.velocity.logMultiplier, 0, W.velocity.maxPoints);

  const smallCreatorBonus = followers > 0 && followers < 50000 ? W.smallCreator.under50k
    : followers < 250000 ? W.smallCreator.under250k : 0;

  const rawTotal = effortScore + outlierScore + velocityScore + smallCreatorBonus;
  const total = Math.round(clamp(rawTotal, 0, 100));

  /* Traceability: every component carries its weight rule, the exact inputs
     read from this post, its formula and the points it contributed. Points
     are shown to one decimal and add up to rawTotal; the card total is that
     sum rounded and capped at 100. */
  const breakdown = {
    source: { sample: post.sample === true, kind: post.sourceKind || (post.sample ? "sample" : "provided"), label: sourceLabel(post) },
    formula: "Effort (max 42) + Outlier (max 26) + Velocity (max 18) + Small creator (max 10), rounded, capped at 100. Views weight x0: views only divide the effort rate, they never add points.",
    rawTotal: round1(rawTotal),
    total,
    effortSignals,
    components: [
      {
        key: "effort", label: "Effort signals", maxPoints: W.effort.maxPoints, points: round1(effortScore),
        weight: "Saves x3, shares x2.5, replies x2, likes x0.4, views x0",
        formula: "Weighted effort per view x175, capped at 42",
        inputs: { views, saves, shares, comments, likes, weightedEffort: round1(weightedEffort), effortRatePct: round1(effortRate * 100) }
      },
      {
        key: "outlier", label: "Outlier vs creator", maxPoints: W.outlier.maxPoints, points: round1(outlierScore),
        weight: "log2(views / creator typical views) x9 + 8",
        formula: "Beating your own typical post counts, raw reach does not",
        inputs: { views, creatorTypicalViews: typical, outlier: round1(outlier) }
      },
      {
        key: "velocity", label: "Velocity", maxPoints: W.velocity.maxPoints, points: round1(velocityScore),
        weight: "log10(effort actions per hour + 1) x13",
        formula: "Saves + shares + replies, divided by age in hours",
        inputs: { saves, shares, comments, ageHours: round1(ageHours), velocityPerHour: round1(velocity) }
      },
      {
        key: "smallCreator", label: "Small creator", maxPoints: W.smallCreator.maxPoints, points: round1(smallCreatorBonus),
        weight: "Under 50K followers = 10, under 250K = 5, else 0",
        formula: "Small accounts get the benefit of the doubt",
        inputs: { followers }
      }
    ]
  };

  return {
    total,
    effortRate: Math.round(effortRate * 1000) / 10,
    outlier: Math.round(outlier * 10) / 10,
    velocityPerHour: Math.round(velocity * 10) / 10,
    ageHours: Math.round(ageHours),
    label: total >= 78 ? "Buried gold" : total >= 62 ? "Heating up" : total >= 45 ? "Worth a look" : "Feed filler",
    breakdown
  };
}

function rankPosts(posts, nowMs) {
  return posts
    .map((p) => ({ ...p, score: scorePost(p, nowMs) }))
    .sort((a, b) => b.score.total - a.score.total || b.views - a.views);
}

function filterByTopic(posts, topic) {
  const q = String(topic || "").trim().toLowerCase();
  if (!q) return posts.slice();
  const words = q.split(/\s+/).filter((w) => w.length > 2);
  /* Strict on purpose. An unknown niche must never silently fall back to
     every post, or every niche would show the same board. */
  return posts.filter((p) => {
    const hay = (p.niche + " " + p.caption + " " + p.hook + " " + (p.tags || []).join(" ")).toLowerCase();
    return hay.includes(q) || words.some((w) => hay.includes(w));
  });
}

function normalizeNiche(topic) {
  return String(topic || "").trim().replace(/\s+/g, " ").slice(0, 60);
}

function nicheSlug(topic) {
  const slug = normalizeNiche(topic).toLowerCase().replace(/[^a-z0-9]+/g, "");
  return slug || "clipping";
}

/* Deterministic seed from the niche text, so the same niche always builds
   the same sample board and a different niche builds a different one. */
function hashSeed(text) {
  let h = 2166136261;
  const s = String(text || "");
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SAMPLE_TEMPLATES = [
  { hookType: "Proof test", hook: "Three tests, one winner", caption: (n) => "I tested three " + n + " approaches for a week. Only one was worth repeating.", tag: "#prooftest" },
  { hookType: "Mistake callout", hook: "You are copying this mistake", caption: (n) => "The " + n + " mistake beginners copy from big accounts, fixed in thirty seconds.", tag: "#mistakes" },
  { hookType: "Price test", hook: "The real starting cost", caption: (n) => "What " + n + " actually costs when you start small, with the numbers shown.", tag: "#pricetest" },
  { hookType: "Hidden gem list", hook: "Nobody is posting these yet", caption: (n) => "Three underrated " + n + " finds nobody is posting about yet.", tag: "#hiddengems" },
  { hookType: "Ranking", hook: "Ranked by saves, not likes", caption: (n) => "Five " + n + " basics ranked by what people save, not what they like.", tag: "#ranked" },
  { hookType: "Question", hook: "Which rule would you break", caption: (n) => "What is the one " + n + " rule you would break first, and why?", tag: "#community" },
  { hookType: "Receipts", hook: "Receipts first, opinion second", caption: (n) => "My " + n + " results after fourteen days. Receipts first, opinion second.", tag: "#receipts" },
  { hookType: "Pattern reveal", hook: "One pattern, every breakout", caption: (n) => "The pattern behind every " + n + " post that quietly took off this week.", tag: "#patterns" },
  { hookType: "Replacement list", hook: "Four habits, one routine", caption: (n) => "I replaced four expensive " + n + " habits with one simple routine.", tag: "#routine" },
  { hookType: "Hidden detail", hook: "The detail everyone scrolls past", caption: (n) => "The small " + n + " detail most people scroll straight past.", tag: "#details" },
  { hookType: "Beginner guide", hook: "One checklist, nothing else", caption: (n) => "Start " + n + " with this one checklist. Nothing else this week.", tag: "#beginners" },
  { hookType: "Myth bust", hook: "Stop believing this myth", caption: (n) => "Stop believing this " + n + " myth. Here is what worked instead.", tag: "#mythbust" }
];

/* Sample board for any niche. Every post is invented sample data and is
   flagged sample:true. Metrics, platforms, hooks and outcomes are derived
   from a seed of the niche text, so boards differ per niche and repeat
   exactly for the same niche at the same reference time. */
function sampleBoardForNiche(topic, nowMs, count) {
  const niche = normalizeNiche(topic) || "clipping";
  const slug = nicheSlug(niche);
  const now = nowMs || Date.now();
  const total = clamp(Math.round(count || 10), 1, SAMPLE_TEMPLATES.length);
  const rng = mulberry32(hashSeed("loopbreak-sample:" + niche.toLowerCase()));
  const templates = SAMPLE_TEMPLATES.slice();
  for (let i = templates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = templates[i]; templates[i] = templates[j]; templates[j] = tmp;
  }
  const platforms = ["tiktok", "instagram", "x", "youtube", "reddit"];
  const suffixes = ["notes", "lab", "diaries", "room", "daily", "craft", "club", "files", "steps", "desk", "corner", "loop"];
  const windows = ["07:00 to 09:00 WAT", "12:00 to 14:00 WAT", "16:00 to 18:00 WAT", "18:00 to 20:00 WAT", "19:00 to 21:00 WAT", "20:00 to 22:00 WAT", "21:00 to 23:00 WAT"];
  const tiers = [1, 0.9, 0.8, 0.66, 0.54, 0.44, 0.35, 0.27, 0.19, 0.11, 0.08, 0.05];
  const posts = [];
  for (let i = 0; i < total; i++) {
    const t = templates[i];
    const tier = tiers[i] * (0.7 + rng() * 0.6);
    const views = Math.round((14000 + rng() * 90000) * (1.25 - tier * 0.55));
    const saves = Math.max(4, Math.round(views * (0.003 + tier * 0.045 * (0.75 + rng() * 0.5))));
    const shares = Math.max(2, Math.round(views * (0.0015 + tier * 0.022 * (0.75 + rng() * 0.5))));
    const comments = Math.max(1, Math.round(views * (0.001 + tier * 0.014 * (0.75 + rng() * 0.5))));
    const likes = Math.max(10, Math.round(views * (0.02 + rng() * 0.07)));
    const followers = Math.round(6000 + rng() * (tier > 0.5 ? 70000 : 900000));
    const outlier = 0.7 + tier * 2.8 * (0.75 + rng() * 0.5);
    const ageHours = Math.round(4 + rng() * 40);
    const outcomeMultiplier = Math.round(clamp(0.65 + tier * 3.4 * (0.55 + rng() * 0.9), 0.6, 5.4) * 10) / 10;
    posts.push({
      id: "sample-" + slug + "-" + (i + 1),
      sample: true,
      sourceKind: "generated-sample",
      niche,
      platform: platforms[Math.floor(rng() * platforms.length)],
      creator: "@" + slug.slice(0, 18) + suffixes[Math.floor(rng() * suffixes.length)],
      followers,
      caption: t.caption(niche),
      hook: t.hook,
      hookType: t.hookType,
      views, likes, comments, shares, saves,
      creatorTypicalViews: Math.max(1000, Math.round(views / outlier)),
      postedAt: now - ageHours * 3600000,
      tags: ["#" + slug, t.tag],
      bestWindow: windows[Math.floor(rng() * windows.length)],
      outcomeViews: Math.round(views * outcomeMultiplier)
    });
  }
  return posts;
}

/* Curated sample posts for known niches first, then seeded sample posts to
   fill the board. Unknown niches get a full board of their own instead of
   somebody else's posts. */
function boardForNiche(topic, curatedPosts, nowMs, count) {
  const niche = normalizeNiche(topic) || "clipping";
  const total = count || 10;
  const curated = (curatedPosts || []).filter(
    (p) => normalizeNiche(p.niche).toLowerCase() === niche.toLowerCase()
  ).map((p) => ({ ...p, sample: true, sourceKind: p.sourceKind || "curated-sample" }));
  if (curated.length >= total) return curated.slice(0, total);
  return curated.concat(sampleBoardForNiche(niche, nowMs, total - curated.length));
}

/* Turn the top buried posts into one plain brief for the next post to make.
   Deterministic on purpose: same board, same brief, easy to test and trust. */
function patternBrief(ranked, topic) {
  const top = ranked.slice(0, 3);
  if (!top.length) return null;
  const hooks = {};
  top.forEach((p) => { hooks[p.hookType] = (hooks[p.hookType] || 0) + 1; });
  const hookType = Object.entries(hooks).sort((a, b) => b[1] - a[1])[0][0];
  const platforms = [...new Set(top.map((p) => PLATFORM_LABEL[p.platform] || p.platform))];
  const tagCount = {};
  top.forEach((p) => (p.tags || []).forEach((t) => { tagCount[t] = (tagCount[t] || 0) + 1; }));
  const tags = Object.entries(tagCount).sort((a, b) => b[1] - a[1]).slice(0, 3).map((e) => e[0]);
  const avgSaveRate = top.reduce((s, p) => s + (p.saves || 0) / Math.max(1, p.views), 0) / top.length;
  const windowText = top[0].bestWindow || "19:00 to 21:00";
  const cleanTopic = String(topic || top[0].niche || "your niche").trim();
  return {
    hookType,
    platforms,
    tags,
    windowText,
    saveRatePct: Math.round(avgSaveRate * 1000) / 10,
    ideas: [
      "Open with a " + hookType.toLowerCase() + " about " + cleanTopic + " in the first two seconds. Borrow the shape of \"" + top[0].hook + "\" without copying the post. No intro, no logo.",
      "Make the middle save worthy: one checklist, one price, one mistake to avoid. Saves are carrying this board at " + (Math.round(avgSaveRate * 1000) / 10) + "% of views, and the tags doing the work are " + (tags.join(" ") || "none yet") + ".",
      "Post it on " + platforms[0] + " between " + windowText + ", end with a question your niche argues about, then reply to the first ten comments inside one hour."
    ],
    basedOn: top.map((p) => p.id)
  };
}

/* What one live sweep would cost on Mindcase per row pricing, and how far
   the $20 credit grant stretches if boards are cached per topic. */
function sweepCost(rows) {
  const plan = rows || { tiktok: 30, x: 50, instagram: 20, reddit: 10, youtube: 20 };
  let total = 0;
  const lines = Object.entries(plan).map(([platform, count]) => {
    const unit = PLATFORM_COST[platform] || 0;
    const cost = unit * count;
    total += cost;
    return { platform, label: PLATFORM_LABEL[platform] || platform, count, unit, cost: Math.round(cost * 10000) / 10000 };
  });
  return {
    lines,
    total: Math.round(total * 10000) / 10000,
    sweepsPer20: total > 0 ? Math.floor(20 / total) : 0
  };
}

function shareText(post, topic) {
  return "Loopbreak found buried gold in " + topic + ": a " + (PLATFORM_LABEL[post.platform] || post.platform) +
    " post with " + formatCount(post.views) + " views but a Buried Gold score of " + post.score.total +
    "/100. Saves and shares say the feed underpriced it. My breakout call is on it.";
}

/* Saved boards and alert preferences. Pure shape helpers only: the browser
   app stores these in localStorage on the device. Nothing here sends an
   email, push or message, and the alert channel is local only by design. */
function makeSavedBoard(topic, ranked, brief, savedAtMs) {
  const niche = normalizeNiche(topic) || "clipping";
  const top = (ranked || [])[0] || null;
  return {
    id: "board-" + nicheSlug(niche),
    topic: niche,
    sample: true,
    savedAt: savedAtMs || Date.now(),
    topScore: top && top.score ? top.score.total : 0,
    topCaption: top ? top.caption : "",
    postIds: (ranked || []).map((p) => p.id),
    briefIdeas: brief ? brief.ideas.slice() : []
  };
}

function isSavedBoard(b) {
  return !!b && typeof b.id === "string" && typeof b.topic === "string" && Array.isArray(b.postIds);
}

function upsertSavedBoard(list, board, cap) {
  const rest = (Array.isArray(list) ? list : []).filter((b) => isSavedBoard(b) && b.id !== board.id);
  return [board].concat(rest).slice(0, cap || 20);
}

function removeSavedBoard(list, id) {
  return (Array.isArray(list) ? list : []).filter((b) => isSavedBoard(b) && b.id !== id);
}

function parseSavedBoards(json) {
  try {
    const parsed = JSON.parse(json || "[]");
    return Array.isArray(parsed) ? parsed.filter(isSavedBoard).slice(0, 20) : [];
  } catch {
    return [];
  }
}

function normalizeAlertPrefs(input) {
  const raw = input && typeof input === "object" ? input : {};
  const threshold = Number.isFinite(raw.threshold) ? Math.round(raw.threshold) : 70;
  return {
    enabled: raw.enabled === true,
    threshold: clamp(threshold, 30, 95),
    delivery: "local-only"
  };
}

function parseAlertPrefs(json) {
  try {
    return normalizeAlertPrefs(JSON.parse(json || "{}"));
  } catch {
    return normalizeAlertPrefs(null);
  }
}

/* Local check only. Returns the posts that clear the saved threshold so the
   app can show them on screen. It sends nothing anywhere. */
function alertMatches(ranked, prefs) {
  const clean = normalizeAlertPrefs(prefs);
  if (!clean.enabled) return [];
  return (ranked || []).filter((p) => p.score && p.score.total >= clean.threshold);
}

/* Sample backtest. Outcomes are invented sample numbers carried on each
   sample post as outcomeViews, so this checks the scoring shape against
   made up history. It is not live data and not a prediction. A hit means
   the sample outcome at least tripled the starting views, matching the
   breakout call rule. */
function backtestSample(posts, nowMs, threshold) {
  const cut = Number.isFinite(threshold) ? threshold : 62;
  const usable = (posts || []).filter((p) => Number.isFinite(p.outcomeViews) && p.views > 0);
  const ranked = rankPosts(usable, nowMs);
  const rows = ranked.map((p) => {
    const multiplier = Math.round((p.outcomeViews / p.views) * 10) / 10;
    return {
      id: p.id,
      caption: p.caption,
      platform: p.platform,
      score: p.score.total,
      views: p.views,
      outcomeViews: p.outcomeViews,
      multiplier,
      flagged: p.score.total >= cut,
      hit: multiplier >= 3
    };
  });
  const flagged = rows.filter((r) => r.flagged);
  const hits = rows.filter((r) => r.hit);
  const flaggedHits = flagged.filter((r) => r.hit);
  const pickCount = Math.max(1, flagged.length);
  const viewsOnlyTop = rows.slice().sort((a, b) => b.views - a.views).slice(0, pickCount);
  const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0);
  return {
    sample: true,
    label: "Sample backtest",
    threshold: cut,
    total: rows.length,
    excluded: (posts || []).length - usable.length,
    flagged: flagged.length,
    hits: hits.length,
    flaggedHits: flaggedHits.length,
    flaggedHitRate: pct(flaggedHits.length, flagged.length),
    overallHitRate: pct(hits.length, rows.length),
    recall: pct(flaggedHits.length, hits.length),
    viewsOnlyHitRate: pct(viewsOnlyTop.filter((r) => r.hit).length, viewsOnlyTop.length),
    viewsOnlyPicks: viewsOnlyTop.length,
    rows
  };
}

const api = { PLATFORM_COST, PLATFORM_LABEL, SCORE_WEIGHTS, clamp, formatCount, sourceLabel, scorePost, rankPosts, filterByTopic, normalizeNiche, nicheSlug, hashSeed, sampleBoardForNiche, boardForNiche, patternBrief, sweepCost, shareText, makeSavedBoard, upsertSavedBoard, removeSavedBoard, parseSavedBoards, normalizeAlertPrefs, parseAlertPrefs, alertMatches, backtestSample };
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.LoopbreakCore = api;
