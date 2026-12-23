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

/* Single source of truth for score bands and the flag threshold. Cards,
   the board legend, alerts, the brief and the backtest all read these
   definitions, so a band name, a cut point and the default flag line can
   never drift apart between sections. The cut points keep the original
   78 / 62 / 45 lines, now named and explained. Bands describe the score,
   they are not a promise about any real post. */
const SCORE_BANDS = [
  {
    key: "buried-gold", label: "Buried gold", min: 78, max: 100, rangeLabel: "78 to 100",
    meaning: "Act first. Effort signals are far ahead of reach, so the feed priced this post well below how people treated it.",
    why: "78 is set so one strong leg cannot get there alone. Effort caps at 42 points and a neutral outlier adds 8, so a post also needs to beat its creator typical, move fast, or come from a small creator. In practice it usually needs a weighted effort rate near 18% or more, about 31 of the 42 effort points before safeguards, plus real outlier or velocity points."
  },
  {
    key: "strong", label: "Strong", min: 62, max: 77, rangeLabel: "62 to 77",
    meaning: "Shortlist it. The effort pattern is real and worth copying in shape, even if reach has not caught up.",
    why: "62 is the default flag line. It usually takes a weighted effort rate around 13% or more, about 23 effort points, plus beating the creator typical or moving while fresh. Views and likes alone cannot reach it: a neutral outlier and the full small creator bonus together are only 18 points, and velocity itself needs saves, shares and replies."
  },
  {
    key: "watch", label: "Watch", min: 45, max: 61, rangeLabel: "45 to 61",
    meaning: "One real signal, not yet proof. Watch it, or test the hook cheaply before committing a full post to it.",
    why: "45 is the first band that needs genuine effort. It usually takes a weighted effort rate around 8% or more, about 14 effort points, helped by outlier, freshness or a small creator. Below this line, reach, likes and the small creator bonus can explain most of the score on their own."
  },
  {
    key: "thin", label: "Thin", min: 0, max: 44, rangeLabel: "0 to 44",
    meaning: "Do not copy it yet. For now the feed priced this post about right, whatever its view count says.",
    why: "Under 45 the weighted effort rate is usually under about 8%, or safeguards shrunk the read because views were tiny or the numbers did not describe one post. Huge views with thin saves land here on purpose, because views add zero points."
  }
];

/* The flag threshold is the user adjustable line at or above which a post
   counts as flagged on the board, in local alerts and in the backtest
   headline. It defaults to the Strong cut, so flagged means Strong or
   Buried gold until the user moves it. Moving it recounts posts, it never
   changes any score. The sweep is the sensitivity check grid. */
const FLAG_THRESHOLD = { default: 62, min: 30, max: 95, sweep: [45, 55, 62, 70, 78, 85] };

function scoreBand(total) {
  const n = Number.isFinite(Number(total)) ? clamp(Math.round(Number(total)), 0, 100) : 0;
  return SCORE_BANDS.find((b) => n >= b.min) || SCORE_BANDS[SCORE_BANDS.length - 1];
}

/* Plain words for where a flag line sits against the bands, so 70 reads
   as inside Strong rather than as a fifth unnamed band. */
function flagThresholdContext(threshold) {
  const cut = normalizeFlagThreshold(threshold);
  const band = scoreBand(cut);
  if (cut === band.min) return band.label + " and above";
  return "inside " + band.label + " (" + band.rangeLabel + ")";
}

/* Validate one flag threshold entry. In range whole numbers pass. Out of
   range numbers come back clamped with the reason, so the UI can say what
   it did instead of silently accepting 500. Empty or unreadable input
   fails with the allowed range and no invented value. */
function validateFlagThreshold(value) {
  if (value == null || (typeof value === "string" && value.trim() === "") || typeof value === "boolean") {
    return { ok: false, value: null, error: "Enter a whole number from " + FLAG_THRESHOLD.min + " to " + FLAG_THRESHOLD.max + "." };
  }
  const n = Number(value);
  if (!Number.isFinite(n)) {
    return { ok: false, value: null, error: "Enter a whole number from " + FLAG_THRESHOLD.min + " to " + FLAG_THRESHOLD.max + "." };
  }
  const rounded = Math.round(n);
  if (n < FLAG_THRESHOLD.min || n > FLAG_THRESHOLD.max) {
    const clamped = clamp(rounded, FLAG_THRESHOLD.min, FLAG_THRESHOLD.max);
    return { ok: false, value: clamped, error: "Flag threshold must be " + FLAG_THRESHOLD.min + " to " + FLAG_THRESHOLD.max + ", so " + rounded + " was moved to " + clamped + "." };
  }
  return { ok: true, value: rounded, error: "" };
}

/* Any stored or passed threshold, made safe. Out of range values clamp,
   unreadable values fall back to the fallback, then to the default. */
function normalizeFlagThreshold(value, fallback) {
  const checked = validateFlagThreshold(value);
  if (checked.value != null) return checked.value;
  const fb = validateFlagThreshold(fallback);
  return fb.value != null ? fb.value : FLAG_THRESHOLD.default;
}

/* How many posts sit in each band, in band order. Counts always add up
   to the number of scored posts handed in. */
function bandCounts(ranked) {
  const posts = (ranked || []).filter((p) => p && p.score && Number.isFinite(p.score.total));
  return SCORE_BANDS.map((band) => ({
    key: band.key, label: band.label, min: band.min, max: band.max, rangeLabel: band.rangeLabel,
    count: posts.filter((p) => scoreBand(p.score.total).key === band.key).length
  }));
}

/* Live recount for one flag line against one board. Pure counting over
   existing scores: changing the threshold changes flagged, never a score. */
function flaggedSummary(ranked, threshold) {
  const cut = normalizeFlagThreshold(threshold);
  const posts = (ranked || []).filter((p) => p && p.score && Number.isFinite(p.score.total));
  const flaggedPosts = posts.filter((p) => p.score.total >= cut);
  return {
    threshold: cut,
    context: flagThresholdContext(cut),
    flagged: flaggedPosts.length,
    total: posts.length,
    flaggedIds: flaggedPosts.map((p) => p.id),
    bands: bandCounts(posts)
  };
}

function sourceLabel(post) {
  if (post && post.sourceKind === "imported") return "Your imported data: numbers from your CSV, scored in this browser";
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

/* Formula hardening. The weights above say what counts. These safeguards
   say how much the scorer trusts the numbers it was handed, so a post
   cannot buy a top score with a tiny view count, impossible signal
   counts, likes alone, a future date, a made up typical, an old viral
   spike, or copy pasted duplicate rows. Every safeguard that fires is
   named in breakdown.safeguards with the reason, in plain words. */
const SCORE_SAFEGUARDS = {
  confidencePriorViews: 500,
  likesMaxPoints: 6,
  ageFloorHours: 2,
  velocityDecayStartHours: 72,
  velocityDecayHalfLifeHours: 168,
  typicalConfidencePriorViews: 1000,
  maxCount: 1000000000000,
  uniformSignalMin: 20,
  uniformSignalFactor: 0.6,
  integrityExcessMultiple: 3,
  integrityFloor: 0.3
};

/* One count, cleaned. Negative, NaN, Infinity and unreadable values
   become 0 and are flagged, never trusted. Huge values are capped so
   one absurd field cannot swamp the maths. */
function safeCount(value, key, label, safeguards) {
  if (value == null || value === "") return 0;
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) {
    safeguards.push({ key: "invalid-" + key, label: "Invalid " + label + " ignored", detail: label + " was negative, NaN, Infinity or unreadable, so it counted as 0 instead of being trusted." });
    return 0;
  }
  if (n > SCORE_SAFEGUARDS.maxCount) {
    safeguards.push({ key: "capped-" + key, label: label + " capped", detail: label + " was above the sanity cap of " + SCORE_SAFEGUARDS.maxCount + " and was capped there." });
    return SCORE_SAFEGUARDS.maxCount;
  }
  return n;
}

/* Small creator bonus without cliffs. The old rule dropped 5 points at
   exactly 50K followers and 5 more at 250K, so one follower could move
   the score. Now the bonus slides: 10 under 40K, down to 5 at 60K,
   flat 5 to 200K, then down to 0 at 300K. Unknown followers earn 0. */
function smallCreatorPoints(followers) {
  const f = Number.isFinite(followers) ? followers : 0;
  if (f <= 0) return 0;
  if (f < 40000) return 10;
  if (f < 60000) return 10 - 5 * (f - 40000) / 20000;
  if (f <= 200000) return 5;
  if (f < 300000) return 5 * (1 - (f - 200000) / 100000);
  return 0;
}

function scaleOption(options, group, key) {
  const raw = options && options[group] ? Number(options[group][key]) : NaN;
  return Number.isFinite(raw) ? clamp(raw, 0, 2) : 1;
}

/* Buried Gold score, 0 to 100.
   The feed ranks by views. People rank by what they save, share and reply to.
   A post is "buried gold" when those effort signals are high for its view
   count, when it beats its own creator's typical post, and while it is fresh.
   Views alone never raise the score. That is the whole point.
   Options exist for the sensitivity backtest only: componentScale and
   effortWeightScale perturb the weights, duplicateCount comes from
   rankPosts when identical rows repeat. Normal scoring passes none. */
function scorePost(post, nowMs, options) {
  const safePost = post && typeof post === "object" ? post : {};
  const now = Number.isFinite(Number(nowMs)) && Number(nowMs) > 0 ? Number(nowMs) : Date.now();
  const W = SCORE_WEIGHTS;
  const G = SCORE_SAFEGUARDS;
  const safeguards = [];

  const viewsRaw = safeCount(safePost.views, "views", "Views", safeguards);
  const views = Math.max(1, viewsRaw);
  if (viewsRaw < 1) safeguards.push({ key: "no-views", label: "No usable views", detail: "Views were zero or missing, so the effort rate used a floor of 1 view and the confidence shrink kept the score near the floor." });
  const rawCounts = {
    saves: safeCount(safePost.saves, "saves", "Saves", safeguards),
    shares: safeCount(safePost.shares, "shares", "Shares", safeguards),
    comments: safeCount(safePost.comments, "comments", "Replies", safeguards),
    likes: safeCount(safePost.likes, "likes", "Likes", safeguards)
  };
  const followers = safeCount(safePost.followers, "followers", "Followers", safeguards);

  /* A signal cannot honestly exceed the views it came from in the same
     window. Counts above views are clamped to views and flagged, and
     when the biggest signal is more than 3x views the whole effort and
     velocity read is shrunk, because the numbers do not describe one
     post in one window. */
  const clampedNames = [];
  const counts = {};
  for (const key of Object.keys(rawCounts)) {
    counts[key] = Math.min(rawCounts[key], views);
    if (rawCounts[key] > views) clampedNames.push(key);
  }
  if (clampedNames.length) {
    safeguards.push({ key: "signal-clamped", label: "Signals clamped to views", detail: clampedNames.join(", ") + " exceeded views, so each was clamped to the view count before scoring. A rate above 100% is treated as mismatched data, not as gold." });
  }
  const maxRawSignal = Math.max(rawCounts.saves, rawCounts.shares, rawCounts.comments, rawCounts.likes);
  let integrityFactor = 1;
  if (maxRawSignal > G.integrityExcessMultiple * views) {
    integrityFactor = Math.max(G.integrityFloor, Math.sqrt(G.integrityExcessMultiple * views / maxRawSignal));
    safeguards.push({ key: "integrity-shrink", label: "Impossible signal shrink", detail: "The largest signal was more than " + G.integrityExcessMultiple + "x views, so effort and velocity were multiplied by " + round1(integrityFactor * 100) + "% until the numbers describe one window." });
  }

  /* Minimum views confidence shrink, the same idea as a Bayesian prior:
     a rate from 10 views is a rumour, a rate from 40,000 views is
     evidence. Factor is views / (views + 500), so 500 views earns half
     trust, 5,000 earns about 91%, and normal board posts barely move. */
  const confidence = views / (views + G.confidencePriorViews);
  if (confidence < 0.9) {
    safeguards.push({ key: "low-view-confidence", label: "Low view confidence shrink", detail: "Only " + Math.round(views) + " views, so effort and velocity were multiplied by " + round1(confidence * 100) + "% (views / (views + " + G.confidencePriorViews + ")). Tiny posts must earn more views before a high rate is trusted." });
  }

  /* Bot like uniformity: saves, shares and replies landing on the same
     number at real volume is not how people behave. Exact or near
     identical counts at 20 or more shrink effort and velocity. */
  const coreCounts = [counts.saves, counts.shares, counts.comments];
  let uniformFactor = 1;
  if (Math.min(...coreCounts) >= G.uniformSignalMin && Math.max(...coreCounts) <= Math.min(...coreCounts) * 1.02) {
    uniformFactor = G.uniformSignalFactor;
    safeguards.push({ key: "uniform-signals", label: "Identical signal shrink", detail: "Saves, shares and replies were identical or near identical at volume, which reads as bot like, so effort and velocity were multiplied by " + Math.round(uniformFactor * 100) + "%." });
  }

  /* Duplicate rows, counted by rankPosts across the board. One post
     pasted five times is one signal, not five, so each copy is shrunk
     by 1 / sqrt(copies). */
  const duplicateCount = Math.max(1, Math.round(Number(options && options.duplicateCount) || 1));
  const duplicateFactor = duplicateCount > 1 ? 1 / Math.sqrt(duplicateCount) : 1;
  if (duplicateCount > 1) {
    safeguards.push({ key: "duplicate-rows", label: "Duplicate row shrink", detail: duplicateCount + " rows on this board carry identical signal numbers, so each copy had effort and velocity multiplied by " + round1(duplicateFactor * 100) + "%." });
  }
  const trustFactor = confidence * uniformFactor * duplicateFactor * integrityFactor;

  const effortSignals = [
    { key: "saves", label: "Saves", count: counts.saves, weight: W.effort.saves },
    { key: "shares", label: "Shares", count: counts.shares, weight: W.effort.shares },
    { key: "comments", label: "Replies", count: counts.comments, weight: W.effort.comments },
    { key: "likes", label: "Likes", count: counts.likes, weight: W.effort.likes }
  ].map((s) => ({ ...s, weighted: round1(s.count * s.weight) }));
  const weightedEffort = effortSignals.reduce((sum, s) => sum + s.count * s.weight, 0);
  const effortRate = weightedEffort / views;
  /* Likes are the cheapest signal and the easiest to buy, so likes can
     add at most 6 of the 42 effort points on their own. A likes only
     post can no longer max the effort part. Saves, shares and replies
     still carry the rest, exactly as weighted. */
  const rawSignalPoints = effortSignals.map((s) => {
    const scaledWeight = s.weight * scaleOption(options, "effortWeightScale", s.key);
    const raw = (s.count * scaledWeight / views) * W.effort.rateMultiplier;
    return s.key === "likes" ? Math.min(raw, G.likesMaxPoints) : raw;
  });
  const likesRawPoints = (counts.likes * W.effort.likes * scaleOption(options, "effortWeightScale", "likes") / views) * W.effort.rateMultiplier;
  if (likesRawPoints > G.likesMaxPoints) {
    safeguards.push({ key: "likes-cap", label: "Likes contribution capped", detail: "Likes alone would have added " + round1(likesRawPoints) + " effort points, capped at " + G.likesMaxPoints + ". Likes support a score, they cannot carry one." });
  }
  const effortScale = scaleOption(options, "componentScale", "effort");
  const effortScore = Math.min(W.effort.maxPoints, rawSignalPoints.reduce((a, b) => a + b, 0)) * trustFactor * effortScale;
  /* Share the effort points back across the signals in proportion to
     their capped raw points, so each signal shows its own contribution
     and the shares still add up to the effort points on the card. */
  const rawPointsTotal = rawSignalPoints.reduce((a, b) => a + b, 0);
  effortSignals.forEach((s, i) => {
    s.points = rawPointsTotal > 0 ? round1(effortScore * rawSignalPoints[i] / rawPointsTotal) : 0;
  });

  /* Outlier trust: beating a typical of 1 view proves nothing. Points
     above the neutral 8 are shrunk by typical / (typical + 1000), so a
     real creator average earns the bonus and a made up tiny typical
     does not. Zero or missing typical stays neutral, never guessed. */
  const typicalRaw = safeCount(safePost.creatorTypicalViews, "typical", "Creator typical views", safeguards);
  const typicalKnown = typicalRaw > 0;
  const typical = typicalKnown ? typicalRaw : views;
  if (!typicalKnown) {
    safeguards.push({ key: "typical-unknown", label: "Typical views unknown", detail: "No creator typical views were provided, so the outlier part scored neutral instead of guessing a creator average." });
  }
  const outlier = views / typical;
  const rawOutlierScore = clamp(Math.log2(Math.max(0.25, outlier)) * W.outlier.logMultiplier + W.outlier.base, 0, W.outlier.maxPoints);
  const typicalConfidence = typicalKnown ? typical / (typical + G.typicalConfidencePriorViews) : 0;
  const outlierScore = (rawOutlierScore > W.outlier.base
    ? W.outlier.base + (rawOutlierScore - W.outlier.base) * typicalConfidence
    : rawOutlierScore) * scaleOption(options, "componentScale", "outlier");
  if (typicalKnown && rawOutlierScore > W.outlier.base && typicalConfidence < 0.9) {
    safeguards.push({ key: "typical-confidence", label: "Typical views confidence shrink", detail: "Creator typical views of " + Math.round(typical) + " are too small to prove an outlier, so outlier points above neutral were multiplied by " + round1(typicalConfidence * 100) + "%." });
  }

  /* Age floor and decay. A future or unreadable date cannot mint
     velocity: age is floored at 2 hours. After 72 hours velocity points
     halve every 7 days, so an old viral post keeps its effort score
     but stops claiming to be fresh. */
  const postedAt = Number(safePost.postedAt);
  let rawAgeHours;
  if (!Number.isFinite(postedAt) || postedAt <= 0) {
    rawAgeHours = 24;
    safeguards.push({ key: "invalid-date", label: "Post date unreadable", detail: "The post date was missing or unreadable, so freshness used a neutral 24 hours instead of guessing." });
  } else {
    rawAgeHours = (now - postedAt) / 3600000;
    if (rawAgeHours < 0) {
      safeguards.push({ key: "future-date", label: "Future post date floored", detail: "The post date is in the future, so age was floored at " + G.ageFloorHours + " hours. A future date cannot create velocity." });
    } else if (rawAgeHours < G.ageFloorHours) {
      safeguards.push({ key: "age-floor", label: "Age floor applied", detail: "The post is under " + G.ageFloorHours + " hours old, so velocity used " + G.ageFloorHours + " hours. The first minutes are too noisy to annualise." });
    }
  }
  const ageHours = Math.max(G.ageFloorHours, rawAgeHours);
  const velocityDecay = ageHours <= G.velocityDecayStartHours ? 1
    : Math.pow(0.5, (ageHours - G.velocityDecayStartHours) / G.velocityDecayHalfLifeHours);
  if (velocityDecay < 0.99) {
    safeguards.push({ key: "velocity-decay", label: "Old post velocity decay", detail: "At " + Math.round(ageHours) + " hours old, velocity points were multiplied by " + round1(velocityDecay * 100) + "%. Effort points stay, freshness does not." });
  }
  const velocity = (counts.saves + counts.shares + counts.comments) / ageHours;
  const velocityScore = clamp(Math.log10(velocity + 1) * W.velocity.logMultiplier, 0, W.velocity.maxPoints)
    * trustFactor * velocityDecay * scaleOption(options, "componentScale", "velocity");

  const smallCreatorBonus = smallCreatorPoints(followers) * scaleOption(options, "componentScale", "smallCreator");

  const rawTotal = effortScore + outlierScore + velocityScore + smallCreatorBonus;
  const total = Math.round(clamp(rawTotal, 0, 100));

  /* Traceability: every component carries its weight rule, the exact inputs
     read from this post, its formula and the points it contributed. Points
     are shown to one decimal and add up to rawTotal; the card total is that
     sum rounded and capped at 100. Safeguards that fired are listed too. */
  const band = scoreBand(total);
  const breakdown = {
    band: { key: band.key, label: band.label, min: band.min, max: band.max, rangeLabel: band.rangeLabel, meaning: band.meaning, why: band.why },
    source: { sample: safePost.sample === true, kind: safePost.sourceKind || (safePost.sample ? "sample" : "provided"), label: sourceLabel(safePost) },
    formula: "Effort (max 42) + Outlier (max 26) + Velocity (max 18) + Small creator (max 10), rounded, capped at 100. Views weight x0: views only divide the effort rate, they never add points. Safeguards shrink effort and velocity when the numbers are tiny, impossible, identical or duplicated, and each one that fired is named below.",
    rawTotal: round1(rawTotal),
    total,
    confidencePct: round1(confidence * 100),
    safeguards,
    effortSignals,
    components: [
      {
        key: "effort", label: "Effort signals", maxPoints: W.effort.maxPoints, points: round1(effortScore),
        weight: "Saves x3, shares x2.5, replies x2, likes x0.4, views x0",
        formula: "Weighted effort per view x175, likes capped at " + G.likesMaxPoints + " points, confidence shrink views / (views + " + G.confidencePriorViews + "), capped at 42",
        inputs: { views, saves: counts.saves, shares: counts.shares, comments: counts.comments, likes: counts.likes, weightedEffort: round1(weightedEffort), effortRatePct: round1(effortRate * 100), confidencePct: round1(confidence * 100), trustPct: round1(trustFactor * 100) }
      },
      {
        key: "outlier", label: "Outlier vs creator", maxPoints: W.outlier.maxPoints, points: round1(outlierScore),
        weight: "log2(views / creator typical views) x9 + 8",
        formula: "Beating your own typical post counts, raw reach does not. Points above neutral shrink when typical views are too small to trust",
        inputs: { views, creatorTypicalViews: typical, outlier: round1(outlier), typicalConfidencePct: round1(typicalConfidence * 100) }
      },
      {
        key: "velocity", label: "Velocity", maxPoints: W.velocity.maxPoints, points: round1(velocityScore),
        weight: "log10(effort actions per hour + 1) x13",
        formula: "Saves + shares + replies, divided by age in hours with a " + G.ageFloorHours + " hour floor, decaying after " + G.velocityDecayStartHours + " hours",
        inputs: { saves: counts.saves, shares: counts.shares, comments: counts.comments, ageHours: round1(ageHours), velocityPerHour: round1(velocity), decayPct: round1(velocityDecay * 100), trustPct: round1(trustFactor * 100) }
      },
      {
        key: "smallCreator", label: "Small creator", maxPoints: W.smallCreator.maxPoints, points: round1(smallCreatorBonus),
        weight: "10 under 40K followers, sliding to 5 at 60K, 5 to 200K, sliding to 0 at 300K, unknown = 0",
        formula: "Small accounts get the benefit of the doubt, with no cliff at one follower",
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
    label: band.label,
    band: { key: band.key, label: band.label, min: band.min, max: band.max, rangeLabel: band.rangeLabel },
    breakdown
  };
}

function signalFingerprint(post) {
  const p = post && typeof post === "object" ? post : {};
  return [p.views, p.saves, p.shares, p.comments, p.likes, p.followers, p.creatorTypicalViews]
    .map((v) => (Number.isFinite(Number(v)) ? Number(v) : 0)).join("|");
}

function rankPosts(posts, nowMs, options) {
  const list = Array.isArray(posts) ? posts : [];
  const seen = {};
  list.forEach((p) => { const f = signalFingerprint(p); seen[f] = (seen[f] || 0) + 1; });
  return list
    .map((p) => ({ ...p, score: scorePost(p, nowMs, { ...(options || {}), duplicateCount: seen[signalFingerprint(p)] }) }))
    .sort((a, b) => b.score.total - a.score.total || (Number(b.views) || 0) - (Number(a.views) || 0));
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
function patternBrief(ranked, topic, threshold) {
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
  const flag = flaggedSummary(ranked, threshold);
  return {
    threshold: flag.threshold,
    thresholdContext: flag.context,
    flaggedCount: flag.flagged,
    boardCount: flag.total,
    topBand: top[0].score && top[0].score.band ? top[0].score.band.label : scoreBand(top[0].score ? top[0].score.total : 0).label,
    thresholdLine: flag.flagged + " of " + flag.total + " posts on this board flag at " + flag.threshold + "+ (" + flag.context + "). The brief is built from the top three either way, and moving the flag line recounts posts without changing scores.",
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
  const band = scoreBand(post.score ? post.score.total : 0);
  return "Loopbreak found buried gold in " + topic + ": a " + (PLATFORM_LABEL[post.platform] || post.platform) +
    " post with " + formatCount(post.views) + " views but a Buried Gold score of " + post.score.total +
    "/100, " + band.label + " (" + band.rangeLabel + "). Saves and shares say the feed underpriced it. My breakout call is on it.";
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
    topBand: scoreBand(top && top.score ? top.score.total : 0).label,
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
  return {
    enabled: raw.enabled === true,
    threshold: normalizeFlagThreshold(raw.threshold),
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
  const cut = normalizeFlagThreshold(threshold);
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
      band: p.score.label,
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
    thresholdContext: flagThresholdContext(cut),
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


/* Sensitivity backtest. Same invented sample outcomes as backtestSample,
   run across flag thresholds and across weight perturbations, so a reader
   can see whether the top pick and the hit rate survive small changes to
   the formula or only exist at one exact setting. It also reports the
   views only baseline at the same pick count. Sample data only: this
   checks stability of the scoring shape, it is not a prediction and it
   says nothing about real posts. */
function sensitivityBacktest(posts, nowMs, threshold) {
  const cut = normalizeFlagThreshold(threshold);
  const usable = (posts || []).filter((p) => p && Number.isFinite(p.outcomeViews) && p.outcomeViews >= 0 && Number.isFinite(Number(p.views)) && Number(p.views) > 0);
  const pct = (n, d) => (d ? Math.round((n / d) * 1000) / 10 : 0);
  const isHit = (p) => p.outcomeViews / Number(p.views) >= 3;
  const hits = usable.filter(isHit).length;

  const thresholdRows = FLAG_THRESHOLD.sweep.map((t) => {
    const bt = backtestSample(usable, nowMs, t);
    return {
      threshold: t, band: scoreBand(t).label, context: flagThresholdContext(t), flagged: bt.flagged, flaggedHits: bt.flaggedHits,
      flaggedHitRate: bt.flaggedHitRate, recall: bt.recall,
      viewsOnlyHitRate: bt.viewsOnlyHitRate
    };
  });

  const variantDefs = [
    { key: "base", label: "Base weights", options: {} },
    { key: "effort-down", label: "Effort points x0.8", options: { componentScale: { effort: 0.8 } } },
    { key: "effort-up", label: "Effort points x1.2", options: { componentScale: { effort: 1.2 } } },
    { key: "outlier-down", label: "Outlier points x0.8", options: { componentScale: { outlier: 0.8 } } },
    { key: "velocity-up", label: "Velocity points x1.2", options: { componentScale: { velocity: 1.2 } } },
    { key: "small-off", label: "Small creator bonus off", options: { componentScale: { smallCreator: 0 } } },
    { key: "saves-down", label: "Saves weight x0.75", options: { effortWeightScale: { saves: 0.75 } } },
    { key: "likes-double", label: "Likes weight x2 (cap still applies)", options: { effortWeightScale: { likes: 2 } } }
  ];
  const variants = variantDefs.map((v) => {
    const ranked = rankPosts(usable, nowMs, v.options);
    const flagged = ranked.filter((p) => p.score.total >= cut);
    const flaggedHits = flagged.filter(isHit).length;
    return {
      key: v.key, label: v.label,
      topPickId: ranked.length ? ranked[0].id : null,
      topPickCaption: ranked.length ? ranked[0].caption : "",
      topPickScore: ranked.length ? ranked[0].score.total : 0,
      topThreeIds: ranked.slice(0, 3).map((p) => p.id),
      flagged: flagged.length, flaggedHits,
      flaggedHitRate: pct(flaggedHits, flagged.length),
      recall: pct(flaggedHits, hits),
      meanScore: ranked.length ? round1(ranked.reduce((sum, p) => sum + p.score.total, 0) / ranked.length) : 0
    };
  });
  const base = variants[0];
  const perturbed = variants.slice(1);
  const topPickStable = perturbed.filter((v) => v.topPickId === base.topPickId).length;
  const topThreeOverlap = perturbed.length
    ? round1(perturbed.reduce((sum, v) => sum + v.topThreeIds.filter((id) => base.topThreeIds.includes(id)).length / Math.max(1, base.topThreeIds.length), 0) / perturbed.length * 100)
    : 0;
  const baseBt = backtestSample(usable, nowMs, cut);
  return {
    sample: true,
    label: "Sample sensitivity backtest",
    threshold: cut,
    thresholdContext: flagThresholdContext(cut),
    total: usable.length,
    excluded: (posts || []).length - usable.length,
    hits,
    overallHitRate: pct(hits, usable.length),
    flagged: baseBt.flagged,
    flaggedHitRate: baseBt.flaggedHitRate,
    recall: baseBt.recall,
    viewsOnlyHitRate: baseBt.viewsOnlyHitRate,
    viewsOnlyPicks: baseBt.viewsOnlyPicks,
    baseTopPickId: base.topPickId,
    baseTopPickCaption: base.topPickCaption,
    thresholds: thresholdRows,
    variants,
    stability: {
      variantsTested: perturbed.length,
      topPickStableCount: topPickStable,
      topPickStablePct: pct(topPickStable, perturbed.length),
      topThreeOverlapPct: topThreeOverlap
    }
  };
}

/* ------------------------------------------------------------------ */
/* CSV import: score the user's own posts with the exact same weights. */
/* Pure functions only. The browser app reads the file or pasted text   */
/* and hands the string here. Nothing is uploaded anywhere.            */
/* ------------------------------------------------------------------ */

/* Column contract. Required columns are the minimum the score needs:
   a title to name the post, views to divide by, and the three effort
   signals. Everything else sharpens the score and has an honest
   fallback, named in the warnings, when it is missing. */
const CSV_REQUIRED_COLUMNS = ["title", "views", "saves", "shares", "replies"];
const CSV_OPTIONAL_COLUMNS = ["creator", "platform", "likes", "followers", "age_hours", "typical_views", "hook", "tags", "image_url"];
const CSV_COLUMN_ALIASES = {
  title: "title", caption: "title", post: "title", post_title: "title", text: "title",
  creator: "creator", author: "creator", account: "creator", handle: "creator", username: "creator",
  platform: "platform", network: "platform", source: "platform",
  views: "views", view_count: "views", plays: "views", impressions: "views",
  saves: "saves", save_count: "saves", bookmarks: "saves", bookmark_count: "saves",
  shares: "shares", share_count: "shares", reposts: "shares", retweets: "shares",
  replies: "replies", comments: "replies", comment_count: "replies", reply_count: "replies",
  likes: "likes", like_count: "likes",
  followers: "followers", follower_count: "followers", subs: "followers", subscribers: "followers",
  age_hours: "age_hours", agehours: "age_hours", hours_old: "age_hours", age: "age_hours",
  typical_views: "typical_views", typicalviews: "typical_views", creator_typical_views: "typical_views",
  typical: "typical_views", average_views: "typical_views", avg_views: "typical_views",
  hook: "hook", hook_type: "hook", tags: "tags", hashtags: "tags",
  image_url: "image_url", image: "image_url", thumbnail: "image_url", thumb_url: "image_url"
};
const CSV_MAX_ROWS = 500;

/* Split CSV text into rows of fields. Handles quoted fields, commas and
   line breaks inside quotes, doubled quotes as an escaped quote, CRLF,
   a UTF-8 byte order mark, and comma, semicolon or tab delimiters
   picked from the header line. */
function parseCsvRows(text) {
  const src = String(text == null ? "" : text).replace(/^\uFEFF/, "");
  const firstLine = src.split(/\r\n|\r|\n/, 1)[0] || "";
  const delimiter = ["\t", ";", ","]
    .map((d) => ({ d, n: firstLine.split(d).length - 1 }))
    .sort((a, b) => b.n - a.n)[0].d;
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else if (ch === '"' && field.trim() === "") {
      inQuotes = true;
      field = "";
    } else if (ch === delimiter) {
      row.push(field); field = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      row.push(field); field = "";
      rows.push(row); row = [];
    } else field += ch;
  }
  row.push(field);
  rows.push(row);
  return rows.filter((r) => r.some((f) => String(f).trim() !== ""));
}

function normalizeCsvHeader(header) {
  const key = String(header || "").trim().toLowerCase().replace(/[\s-]+/g, "_").replace(/[^a-z0-9_]/g, "");
  return CSV_COLUMN_ALIASES[key] || null;
}

/* Counts as people actually export them: 12400, "12,400", 12.4k, 1.2M.
   Returns null for empty or unreadable values so the caller can say so
   instead of silently scoring a made up zero. */
function parseCsvCount(value) {
  if (value == null) return null;
  let s = String(value).trim().toLowerCase().replace(/,/g, "").replace(/\s+/g, "");
  if (!s) return null;
  let mult = 1;
  if (s.endsWith("k")) { mult = 1000; s = s.slice(0, -1); }
  else if (s.endsWith("m")) { mult = 1000000; s = s.slice(0, -1); }
  else if (s.endsWith("b")) { mult = 1000000000; s = s.slice(0, -1); }
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * mult);
}

function normalizePlatform(value) {
  const p = String(value || "").trim().toLowerCase().replace(/[^a-z]/g, "");
  if (!p) return "unknown";
  if (p === "tiktok") return "tiktok";
  if (p === "instagram" || p === "ig" || p === "reels") return "instagram";
  if (p === "x" || p === "twitter") return "x";
  if (p === "youtube" || p === "yt" || p === "shorts") return "youtube";
  if (p === "reddit") return "reddit";
  return p.slice(0, 24);
}

function platformLabel(platform) {
  if (PLATFORM_LABEL[platform]) return PLATFORM_LABEL[platform];
  if (!platform || platform === "unknown") return "Platform not in CSV";
  return platform.charAt(0).toUpperCase() + platform.slice(1);
}

/* Hook shape read off the title itself, for the brief. Plain rules, no
   model, and the title is quoted back so the user can check the read. */
function classifyHook(title) {
  const t = String(title || "").toLowerCase();
  if (t.includes("?")) return "Question";
  if (/\b(cost|price|cheap|free|naira|\$|budget|paid|pay)\b/.test(t)) return "Price test";
  if (/\b(mistake|wrong|stop|never|avoid|kills|dies|fail)\b/.test(t)) return "Mistake callout";
  if (/\b(tested|test|tried|results|receipts|days|week)\b/.test(t)) return "Proof test";
  if (/\b(ranked|ranking|best|worst|top)\b/.test(t) || /^\s*\d+\b/.test(t)) return "Ranking";
  if (/\b(nobody|hidden|secret|underrated|unknown)\b/.test(t)) return "Hidden gem list";
  if (/\b(replaced|instead|swap|routine|habit)\b/.test(t)) return "Replacement list";
  if (/\b(pattern|why|reason|because)\b/.test(t)) return "Pattern reveal";
  return "Direct claim";
}

/* Parse and validate an imported CSV. Never throws on bad input: it
   returns ok:false with errors a person can act on, or ok:true with
   posts ready for rankPosts plus warnings about every fallback used. */
function parseImportedCsv(text, nowMs) {
  const now = nowMs || Date.now();
  const fail = (errors, warnings) => ({ ok: false, errors, warnings: warnings || [], posts: [], columns: [], rowErrors: [] });
  if (!String(text || "").trim()) {
    return fail(["No CSV yet. Upload a .csv file or paste CSV text, starting with a header row like: " + CSV_REQUIRED_COLUMNS.join(",") + "."]);
  }
  const rows = parseCsvRows(text);
  if (rows.length < 2) {
    return fail(["That CSV has a header but no post rows under it. Add at least one row of post numbers and try again."]);
  }
  const columns = rows[0].map(normalizeCsvHeader);
  const present = new Set(columns.filter(Boolean));
  const missing = CSV_REQUIRED_COLUMNS.filter((c) => !present.has(c));
  if (missing.length) {
    return fail([
      "Missing required column" + (missing.length === 1 ? "" : "s") + ": " + missing.join(", ") + ".",
      "The first row must name these columns: " + CSV_REQUIRED_COLUMNS.join(", ") + ". Optional columns that sharpen the score: " + CSV_OPTIONAL_COLUMNS.join(", ") + ".",
      "Your header row was read as: " + rows[0].map((h) => String(h).trim()).filter(Boolean).join(", ") + "."
    ]);
  }
  const warnings = [];
  const rowErrors = [];
  const posts = [];
  const dataRows = rows.slice(1);
  if (dataRows.length > CSV_MAX_ROWS) {
    warnings.push("Only the first " + CSV_MAX_ROWS + " rows were scored, out of " + dataRows.length + ". Split the file to score the rest.");
  }
  let missingAge = 0;
  let missingTypical = 0;
  let missingFollowers = 0;
  dataRows.slice(0, CSV_MAX_ROWS).forEach((fields, idx) => {
    const line = idx + 2;
    const get = (name) => {
      const at = columns.indexOf(name);
      return at >= 0 ? String(fields[at] == null ? "" : fields[at]).trim() : "";
    };
    const title = get("title").slice(0, 240);
    const views = parseCsvCount(get("views"));
    if (!title) { rowErrors.push("Row " + line + " skipped: no title."); return; }
    if (!views) { rowErrors.push("Row " + line + " skipped: views is empty, zero or unreadable, and views are the divisor for every effort rate."); return; }
    const countOr = (name) => {
      const raw = get(name);
      const n = parseCsvCount(raw);
      if (n == null && raw !== "") rowErrors.push("Row " + line + ": " + name + " value \"" + raw + "\" could not be read as a number, counted as 0.");
      return n || 0;
    };
    const ageRaw = get("age_hours");
    const ageHours = parseCsvCount(ageRaw);
    if (ageHours == null) missingAge++;
    const typical = parseCsvCount(get("typical_views"));
    if (!typical) missingTypical++;
    const followers = parseCsvCount(get("followers"));
    if (!followers) missingFollowers++;
    const imageUrl = get("image_url");
    posts.push({
      id: "imported-" + (idx + 1),
      sample: false,
      sourceKind: "imported",
      niche: "your imported data",
      platform: normalizePlatform(get("platform")),
      creator: (get("creator") || "Creator not in CSV").slice(0, 60),
      followers: followers || 0,
      followersKnown: !!followers,
      caption: title,
      hook: (get("hook") || title).slice(0, 160),
      hookType: classifyHook(get("hook") || title),
      views,
      likes: countOr("likes"),
      comments: countOr("replies"),
      shares: countOr("shares"),
      saves: countOr("saves"),
      creatorTypicalViews: typical || views,
      typicalKnown: !!typical,
      ageHoursKnown: ageHours != null,
      postedAt: now - Math.max(0.5, ageHours == null ? 24 : ageHours) * 3600000,
      tags: get("tags") ? get("tags").split(/[\s;]+/).filter(Boolean).slice(0, 6) : [],
      imageUrl: /^https?:\/\//i.test(imageUrl) ? imageUrl : "",
      bestWindow: ""
    });
  });
  if (!posts.length) {
    return fail(["No usable post rows. Every row was skipped, see the row notes."], rowErrors);
  }
  if (missingAge) warnings.push(missingAge + " post" + (missingAge === 1 ? " has" : "s have") + " no age_hours, so freshness used a neutral 24 hours for " + (missingAge === 1 ? "it" : "them") + ".");
  if (missingTypical) warnings.push(missingTypical + " post" + (missingTypical === 1 ? " has" : "s have") + " no typical_views, so the outlier part scored neutral for " + (missingTypical === 1 ? "it" : "them") + " instead of guessing a creator average.");
  if (missingFollowers) warnings.push(missingFollowers + " post" + (missingFollowers === 1 ? " has" : "s have") + " no followers, so no small creator bonus was given for " + (missingFollowers === 1 ? "it" : "them") + ".");
  if (rowErrors.length) warnings.push(rowErrors.length + " row note" + (rowErrors.length === 1 ? "" : "s") + " below. Skipped rows are not on the board.");
  return { ok: true, errors: [], warnings, posts, columns: [...present], rowErrors };
}

/* Board summary for imported data: counts and rates computed from the
   ranked posts themselves, so the header numbers trace to the file. */
function importedSummary(ranked) {
  const posts = ranked || [];
  const totalViews = posts.reduce((s, p) => s + (p.views || 0), 0);
  const rate = (key) => totalViews ? Math.round((posts.reduce((s, p) => s + (p[key] || 0), 0) / totalViews) * 1000) / 10 : 0;
  const scores = posts.map((p) => p.score.total).sort((a, b) => a - b);
  const medianScore = scores.length ? scores[Math.floor(scores.length / 2)] : 0;
  return {
    count: posts.length,
    totalViews,
    medianScore,
    topScore: posts.length ? posts[0].score.total : 0,
    saveRatePct: rate("saves"),
    shareRatePct: rate("shares"),
    replyRatePct: rate("comments"),
    platforms: [...new Set(posts.map((p) => platformLabel(p.platform)))]
  };
}

/* Brief from the top three imported posts. Rule based, not AI: it names
   the actual titles, creators and rates that earned the top spots, so
   every line can be checked against the board above it. */
function importedBrief(ranked, threshold) {
  const top = (ranked || []).slice(0, 3);
  if (!top.length) return null;
  const hooks = {};
  top.forEach((p) => { hooks[p.hookType] = (hooks[p.hookType] || 0) + 1; });
  const hookType = Object.entries(hooks).sort((a, b) => b[1] - a[1])[0][0];
  const platforms = [...new Set(top.map((p) => platformLabel(p.platform)))];
  const pctOf = (p, key) => Math.round(((p[key] || 0) / Math.max(1, p.views)) * 1000) / 10;
  const avg = (key) => Math.round((top.reduce((s, p) => s + pctOf(p, key), 0) / top.length) * 10) / 10;
  const signals = [
    { key: "saves", label: "Saves", rate: avg("saves") },
    { key: "shares", label: "Shares", rate: avg("shares") },
    { key: "comments", label: "Replies", rate: avg("comments") }
  ].sort((a, b) => b.rate - a.rate);
  const tags = [...new Set(top.flatMap((p) => p.tags || []))].slice(0, 4);
  const first = top[0];
  const flag = flaggedSummary(ranked, threshold);
  return {
    source: "imported",
    threshold: flag.threshold,
    thresholdContext: flag.context,
    flaggedCount: flag.flagged,
    boardCount: flag.total,
    topBand: first.score && first.score.band ? first.score.band.label : scoreBand(first.score ? first.score.total : 0).label,
    thresholdLine: flag.flagged + " of " + flag.total + " posts in your imported data flag at " + flag.threshold + "+ (" + flag.context + "). The brief is built from your top three either way, and moving the flag line recounts posts without changing scores.",
    hookType,
    platforms,
    tags,
    saveRatePct: avg("saves"),
    shareRatePct: avg("shares"),
    replyRatePct: avg("comments"),
    strongestSignal: signals[0].label,
    basedOn: top.map((p) => p.id),
    basedOnTitles: top.map((p) => p.caption),
    ideas: [
      "Your top post, \"" + first.caption + "\" by " + first.creator + ", scored " + first.score.total + "/100 on " + formatCount(first.views) + " views. Open your next post with the same " + hookType.toLowerCase() + " shape in the first two seconds. Borrow the shape, never the post.",
      signals[0].label + " are carrying your top three at " + signals[0].rate + "% of views, ahead of " + signals[1].label.toLowerCase() + " at " + signals[1].rate + "% and " + signals[2].label.toLowerCase() + " at " + signals[2].rate + "%. Build the middle to earn more of that: one checklist, one price, one mistake to avoid." + (tags.length ? " Keep the tags your top posts already use: " + tags.join(" ") + "." : ""),
      "Post it where your top three already work, " + platforms.join(", ") + ", then reply to the first ten comments inside one hour. Export the numbers after a day, import the new CSV here, and check whether the score moved. That loop is the product."
    ]
  };
}

/* Template the user can download, fill in and re-import. The example
   rows are invented and say so in their titles, so nobody mistakes the
   template for real posts. One title carries a quoted comma on purpose,
   to show the format survives real captions. */
function sampleCsvTemplate() {
  return [
    "title,creator,platform,views,saves,shares,replies,followers,age_hours,typical_views",
    "\"Example post, replace me: three cuts, one winner\",@yourhandle,TikTok,42100,2640,1180,412,18400,9,9800",
    "\"Example post, replace me: the caption style with receipts\",@yourhandle,X,28600,1710,940,388,9200,14,7400",
    "\"Example post, replace me: huge reach, thin saves\",@bigaccount,TikTok,1900000,3400,2100,1200,2400000,20,1750000",
    "\"Example post, replace me: small post people kept sending\",@smallaccount,Instagram,19800,980,390,264,31000,26,11200",
    ""
  ].join("\n");
}


/* Super upgrade: calibration, creator median baselines, hook
   leaderboard, swipe file and board CSV. All computed from the board
   already on screen, sample or imported. Mindcase is not connected. */
function medianOf(values) {
  const xs = (values || []).filter((x) => Number.isFinite(Number(x)) && Number(x) > 0)
    .map(Number).sort((a, b) => a - b);
  if (!xs.length) return 0;
  const mid = Math.floor(xs.length / 2);
  return xs.length % 2 ? xs[mid] : Math.round((xs[mid - 1] + xs[mid]) / 2);
}
function outlierClass(ratio) {
  const r = Number(ratio) || 0;
  if (r >= 25) return "exceptional breakout";
  if (r >= 10) return "strong breakout";
  if (r >= 3) return "viral outlier";
  if (r >= 1.5) return "above average";
  return "in line with baseline";
}
/* Baseline per post: median views of that creator other posts on this
   board when there are at least two, else the typical views carried on
   the row. Median, not average, so one hit cannot drag the baseline. */
function creatorBaselines(ranked) {
  const posts = (ranked || []).filter((p) => p && p.views > 0);
  const byCreator = new Map();
  posts.forEach((p) => {
    const key = p.creator || "unknown creator";
    if (!byCreator.has(key)) byCreator.set(key, []);
    byCreator.get(key).push(p);
  });
  const rows = posts.map((p) => {
    const others = (byCreator.get(p.creator || "unknown creator") || []).filter((x) => x.id !== p.id);
    let baseline = 0, source = "no baseline on this board";
    if (others.length >= 2) { baseline = medianOf(others.map((x) => x.views)); source = "median of " + others.length + " other posts by this creator here"; }
    else if (Number(p.creatorTypicalViews) > 0) { baseline = Number(p.creatorTypicalViews); source = "typical views carried on the row"; }
    const ratio = baseline ? Math.round((p.views / baseline) * 10) / 10 : 0;
    return { id: p.id, caption: p.caption, creator: p.creator, views: p.views,
      baseline, baselineSource: source, ratio, outlierClass: outlierClass(ratio),
      score: p.score ? p.score.total : 0 };
  }).sort((a, b) => b.ratio - a.ratio);
  const creators = [...byCreator.entries()].map(([creator, list]) => ({
    creator, posts: list.length, medianViews: medianOf(list.map((x) => x.views)),
    breakouts: rows.filter((r) => r.creator === creator && r.ratio >= 3).length
  })).sort((a, b) => b.breakouts - a.breakouts || b.posts - a.posts);
  return { rows, creators,
    note: "Ratio is views divided by the creator baseline. Classes: 1.5x above average, 3x viral outlier, 10x strong breakout, 25x exceptional. Sample or imported rows only, Mindcase is not connected." };
}
/* Calibrate the flag line against posts known to have broken out.
   Sweeps every score on the board and reports precision, recall and
   F1 at each line, so the best line is earned, not guessed. */
function calibrateThreshold(ranked, winnerIds, currentThreshold) {
  const posts = (ranked || []).filter((p) => p && p.score && Number.isFinite(p.score.total));
  const winners = new Set(winnerIds || []);
  const known = posts.filter((p) => winners.has(p.id));
  const pct = (n, d2) => d2 ? Math.round((n / d2) * 1000) / 10 : 0;
  const cuts = [...new Set([FLAG_THRESHOLD.min, ...posts.map((p) => p.score.total), FLAG_THRESHOLD.max])]
    .filter((t) => t >= FLAG_THRESHOLD.min && t <= FLAG_THRESHOLD.max).sort((a, b) => a - b);
  const rows = cuts.map((threshold) => {
    const flagged = posts.filter((p) => p.score.total >= threshold);
    const hits = flagged.filter((p) => winners.has(p.id)).length;
    const precision = pct(hits, flagged.length);
    const recall = pct(hits, known.length);
    const f1 = precision + recall ? Math.round((2 * precision * recall / (precision + recall)) * 10) / 10 : 0;
    return { threshold, flagged: flagged.length, hits, precision, recall, f1 };
  });
  const best = rows.slice().sort((a, b) => b.f1 - a.f1 || b.precision - a.precision || a.threshold - b.threshold)[0] || null;
  const current = normalizeFlagThreshold(currentThreshold);
  const currentRow = rows.filter((r) => r.threshold <= current).pop() || rows[0] || null;
  return { total: posts.length, winners: known.length, rows, best,
    currentThreshold: current, currentRow,
    verdict: !known.length
      ? "Mark at least one post that actually broke out, then calibration can earn a flag line."
      : best && best.threshold === current
        ? "Your flag line at " + current + " is already the best fit for the marked breakouts on this board."
        : "Best fit line is " + (best ? best.threshold : current) + " for the marked breakouts. Apply it, or keep yours. Scores do not change either way." };
}
function hookLeaderboard(ranked) {
  const posts = (ranked || []).filter((p) => p && p.views > 0);
  const groups = new Map();
  posts.forEach((p) => {
    const key = p.hookType || classifyHook(p.caption || "");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  });
  const rate = (list, key) => {
    const views = list.reduce((s, p) => s + p.views, 0);
    return views ? Math.round((list.reduce((s, p) => s + (p[key] || 0), 0) / views) * 1000) / 10 : 0;
  };
  return [...groups.entries()].map(([hookType, list]) => ({
    hookType, posts: list.length,
    avgScore: Math.round(list.reduce((s, p) => s + (p.score ? p.score.total : 0), 0) / list.length),
    saveRatePct: rate(list, "saves"), shareRatePct: rate(list, "shares"), replyRatePct: rate(list, "comments"),
    topCaption: list.slice().sort((a, b) => (b.score ? b.score.total : 0) - (a.score ? a.score.total : 0))[0].caption
  })).sort((a, b) => b.avgScore - a.avgScore || b.posts - a.posts);
}
function boardCsv(ranked) {
  const cell = (v) => { const s = String(v == null ? "" : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const base = creatorBaselines(ranked).rows;
  const ratioById = Object.fromEntries(base.map((r) => [r.id, r]));
  const rows = [["rank", "title", "creator", "platform", "score", "band", "views", "saves", "shares", "replies", "hook_type", "outlier_ratio", "outlier_class", "source"]];
  (ranked || []).forEach((p, i) => rows.push([i + 1, p.caption, p.creator, platformLabel(p.platform),
    p.score ? p.score.total : "", p.score ? scoreBand(p.score.total).label : "", p.views, p.saves, p.shares,
    p.comments, p.hookType || "", ratioById[p.id] ? ratioById[p.id].ratio : "",
    ratioById[p.id] ? ratioById[p.id].outlierClass : "", sourceLabel(p)]));
  return rows.map((r) => r.map(cell).join(",")).join("\n") + "\n";
}
function swipeFileMarkdown(ranked, label) {
  const top = (ranked || []).slice(0, 10);
  const base = Object.fromEntries(creatorBaselines(ranked).rows.map((r) => [r.id, r]));
  const lines = ["# Loopbreak swipe file: " + (label || "board"), "",
    "Proven shapes to borrow, never posts to copy. Sample or imported rows only. Mindcase is not connected.", ""];
  top.forEach((p, i) => {
    const b = base[p.id];
    lines.push("## " + (i + 1) + ". " + p.caption,
      "- Creator: " + p.creator + " on " + platformLabel(p.platform) + ", score " + (p.score ? p.score.total : "?") + "/100",
      "- Hook shape: " + (p.hookType || "unclassified") + (p.hook ? ", opened with \"" + p.hook + "\"" : ""),
      "- Numbers: " + formatCount(p.views) + " views, " + formatCount(p.saves) + " saves, " + formatCount(p.shares) + " shares, " + formatCount(p.comments) + " replies",
      b && b.ratio ? "- Outlier: " + b.ratio + "x baseline, " + b.outlierClass + " (" + b.baselineSource + ")" : "- Outlier: no baseline on this board",
      (p.tags && p.tags.length ? "- Tags: " + p.tags.join(" ") : "- Tags: none carried"), "");
  });
  return lines.join("\n");
}

// Super cycle 2: data quality, share kit, digest. Local only, Mindcase not connected.
function dataQualityReport(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const seen = new Map(); let duplicates = 0;
  const missing = { caption: 0, creator: 0, views: 0, saves: 0, shares: 0, replies: 0, typicalViews: 0, age: 0 };
  let impossible = 0;
  list.forEach((p) => {
    if (!p || !String(p.caption || "").trim()) missing.caption += 1;
    if (!p || !String(p.creator || "").trim()) missing.creator += 1;
    if (!p || !(p.views > 0)) missing.views += 1;
    if (!p || !(p.saves >= 0)) missing.saves += 1;
    if (!p || !(p.shares >= 0)) missing.shares += 1;
    if (!p || !((p.comments ?? p.replies) >= 0)) missing.replies += 1;
    if (!p || !(p.creatorTypicalViews > 0)) missing.typicalViews += 1;
    if (!p || !(p.postedAt > 0 || p.ageHours >= 0)) missing.age += 1;
    if (p && p.views > 0 && (p.saves > p.views || p.shares > p.views)) impossible += 1;
    const key = String((p && p.caption) || "").trim().toLowerCase() + "|" + String((p && p.creator) || "").toLowerCase();
    if (key !== "|") { if (seen.has(key)) duplicates += 1; else seen.set(key, 1); }
  });
  const cells = list.length * 6;
  const gaps = missing.caption + missing.creator + missing.views + missing.saves + missing.shares + missing.replies;
  const completeness = cells ? Math.round((1 - gaps / cells) * 1000) / 10 : 0;
  const score = Math.max(0, Math.round(completeness - duplicates * 4 - impossible * 6));
  const fixes = [];
  if (missing.typicalViews) fixes.push(missing.typicalViews + " rows have no typical views, so outlier scoring stays neutral for them.");
  if (missing.age) fixes.push(missing.age + " rows have no age, so freshness uses the neutral fallback.");
  if (duplicates) fixes.push(duplicates + " duplicate caption and creator rows shrink each other in scoring.");
  if (impossible) fixes.push(impossible + " rows claim more saves or shares than views and get clamped.");
  if (!fixes.length && list.length) fixes.push("No gaps found in the rows handed to the check.");
  if (!list.length) fixes.push("No rows yet. Import a CSV or use the sample board.");
  return { rows: list.length, completeness, score, duplicates, impossible, missing, fixes,
    verdict: !list.length ? "Nothing to check yet." : score >= 85 ? "Board ready. The ranking rests on complete rows."
      : score >= 60 ? "Usable, with named gaps. Fix the list below before trusting fine rank differences."
      : "Thin data. Treat ranks as a rough sort until the gaps close.",
    limit: "Checks rows already on this page. Mindcase is not connected, so no live sweep was run." };
}
function shareKit(ranked, topic) {
  const top = (ranked || []).slice(0, 3);
  const label = String(topic || "this niche").trim() || "this niche";
  const lines = top.map((p, i) => (i + 1) + ". " + p.caption + " (" + p.creator + ", score " + (p.score ? p.score.total : "?") + "/100, " + formatCount(p.views) + " views)");
  const post = "The feed buried these " + label + " posts. Saves, shares and replies per view say otherwise.\n\n"
    + lines.join("\n") + "\n\nRanked with Loopbreak. Sample or imported rows only until live data is connected.";
  return { topic: label, top: top.length, post, chars: post.length,
    fitsPost: post.length <= 280,
    note: post.length <= 280 ? "Fits one standard post." : "Longer than one standard post. Trim a line or post it as a thread. Nothing is posted for you." };
}
function digestBuilder(ranked, threshold) {
  const line = normalizeFlagThreshold(threshold);
  const flagged = (ranked || []).filter((p) => p.score && p.score.total >= line);
  const hooks = hookLeaderboard(ranked || []).slice(0, 3);
  const lines = ["Loopbreak digest", "Flag line " + line + ". " + flagged.length + " of " + (ranked || []).length + " posts flagged.", ""];
  flagged.slice(0, 5).forEach((p, i) => lines.push((i + 1) + ". " + p.caption + " | " + p.creator + " | score " + p.score.total + " | " + formatCount(p.saves) + " saves, " + formatCount(p.shares) + " shares"));
  if (!flagged.length) lines.push("Nothing crossed the flag line on this board. Lower the line or import fresher rows.");
  lines.push("", "Hook shapes leading this board:");
  hooks.forEach((h) => lines.push("- " + h.hookType + ": " + h.posts + " posts, average score " + h.avgScore));
  lines.push("", "Sample or imported rows only. Mindcase is not connected and no message was sent.");
  return { threshold: line, flagged: flagged.length, total: (ranked || []).length, text: lines.join("\n") };
}


const api = { PLATFORM_COST, PLATFORM_LABEL, SCORE_WEIGHTS, SCORE_SAFEGUARDS, SCORE_BANDS, FLAG_THRESHOLD, scoreBand, flagThresholdContext, validateFlagThreshold, normalizeFlagThreshold, bandCounts, flaggedSummary, smallCreatorPoints, CSV_REQUIRED_COLUMNS, CSV_OPTIONAL_COLUMNS, CSV_MAX_ROWS, clamp, formatCount, sourceLabel, scorePost, rankPosts, filterByTopic, normalizeNiche, nicheSlug, hashSeed, sampleBoardForNiche, boardForNiche, patternBrief, sweepCost, shareText, makeSavedBoard, upsertSavedBoard, removeSavedBoard, parseSavedBoards, normalizeAlertPrefs, parseAlertPrefs, alertMatches, backtestSample, sensitivityBacktest, parseCsvRows, parseCsvCount, normalizePlatform, platformLabel, classifyHook, parseImportedCsv, importedSummary, importedBrief, sampleCsvTemplate, medianOf, outlierClass, creatorBaselines, calibrateThreshold, hookLeaderboard, boardCsv, swipeFileMarkdown, dataQualityReport, shareKit, digestBuilder };
if (typeof module !== "undefined" && module.exports) module.exports = api;
if (typeof window !== "undefined") window.LoopbreakCore = api;
