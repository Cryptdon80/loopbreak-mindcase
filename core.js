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
  const views = Math.max(1, post.views || 0);
  const saves = post.saves || 0;
  const shares = post.shares || 0;
  const comments = post.comments || 0;
  const likes = post.likes || 0;

  const effortRate = (saves * 3 + shares * 2.5 + comments * 2 + likes * 0.4) / views;
  const effortScore = clamp(effortRate * 175, 0, 42);

  const typical = Math.max(1, post.creatorTypicalViews || views);
  const outlier = views / typical;
  const outlierScore = clamp(Math.log2(Math.max(0.25, outlier)) * 9 + 8, 0, 26);

  const ageHours = Math.max(0.5, (now - (post.postedAt || now)) / 3600000);
  const velocity = (saves + shares + comments) / ageHours;
  const velocityScore = clamp(Math.log10(velocity + 1) * 13, 0, 18);

  const smallCreatorBonus = (post.followers || 0) > 0 && post.followers < 50000 ? 10
    : (post.followers || 0) < 250000 ? 5 : 0;

  const total = Math.round(clamp(effortScore + outlierScore + velocityScore + smallCreatorBonus, 0, 100));
  return {
    total,
    effortRate: Math.round(effortRate * 1000) / 10,
    outlier: Math.round(outlier * 10) / 10,
    velocityPerHour: Math.round(velocity * 10) / 10,
    ageHours: Math.round(ageHours),
    label: total >= 78 ? "Buried gold" : total >= 62 ? "Heating up" : total >= 45 ? "Worth a look" : "Feed filler"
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
  const hit = posts.filter((p) => {
    const hay = (p.niche + " " + p.caption + " " + p.hook + " " + (p.tags || []).join(" ")).toLowerCase();
    return hay.includes(q) || words.some((w) => hay.includes(w));
  });
  return hit.length ? hit : posts.slice();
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
      "Open with a " + hookType.toLowerCase() + " about " + cleanTopic + " in the first two seconds. No intro, no logo.",
      "Make the middle save worthy: one checklist, one price, one mistake to avoid. Saves are carrying this board at " + (Math.round(avgSaveRate * 1000) / 10) + "% of views.",
      "End with a question your niche argues about, then reply to the first ten comments inside one hour."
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

const api = { PLATFORM_COST, PLATFORM_LABEL, clamp, formatCount, scorePost, rankPosts, filterByTopic, patternBrief, sweepCost, shareText };
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.LoopbreakCore = api;
