"use strict";
const C = window.LoopbreakCore;
const H = 3600000;
const now = Date.now();

/* Sample posts for the prototype. Clearly labelled in the UI.
   Live version replaces this array with Mindcase public post rows,
   cached per topic. No API key ever ships in browser code. */
const SAMPLE = [
  { id:"s1", niche:"clipping", platform:"tiktok", creator:"@clipcraft.ng", followers:18400, caption:"I clipped the same podcast moment three ways. Only one paid.", hook:"Same moment, three cuts, one winner", hookType:"Proof test", views:42100, likes:3900, comments:412, shares:1180, saves:2640, creatorTypicalViews:9800, postedAt:now-9*H, tags:["#clipping","#contentrewards","#shortform"], bestWindow:"19:00 to 21:00 WAT" },
  { id:"s2", niche:"clipping", platform:"x", creator:"@archonclips", followers:9200, caption:"The caption style that doubled my clip watch time, with receipts.", hook:"Receipts first, opinion second", hookType:"Receipts", views:28600, likes:2100, comments:388, shares:940, saves:1710, creatorTypicalViews:7400, postedAt:now-14*H, tags:["#clipping","#buildinpublic"], bestWindow:"18:00 to 20:00 WAT" },
  { id:"s3", niche:"clipping", platform:"youtube", creator:"Las Cuts", followers:31000, caption:"Why your gaming clip dies at second four, fixed live.", hook:"Your clip dies at second four", hookType:"Mistake callout", views:19800, likes:1500, comments:264, shares:390, saves:980, creatorTypicalViews:11200, postedAt:now-26*H, tags:["#shorts","#gamingclips"], bestWindow:"20:00 to 22:00 WAT" },
  { id:"s4", niche:"clipping", platform:"instagram", creator:"@reelroom", followers:64000, caption:"Five hooks, ranked by saves, not likes.", hook:"Ranked by saves", hookType:"Ranking", views:88000, likes:5200, comments:210, shares:640, saves:1490, creatorTypicalViews:71000, postedAt:now-31*H, tags:["#reels","#hooks"], bestWindow:"12:00 to 14:00 WAT" },
  { id:"s5", niche:"afrobeats", platform:"tiktok", creator:"@lagossteps", followers:12700, caption:"The step everyone is doing wrong, slowed down.", hook:"You are doing this step wrong", hookType:"Mistake callout", views:36500, likes:4100, comments:530, shares:1320, saves:2210, creatorTypicalViews:8900, postedAt:now-7*H, tags:["#afrobeats","#dancechallenge"], bestWindow:"19:00 to 21:00 WAT" },
  { id:"s6", niche:"afrobeats", platform:"instagram", creator:"@soundcheck.9ja", followers:45200, caption:"Three underrated songs your DJ has not found yet.", hook:"Your DJ has not found these", hookType:"Hidden gem list", views:51200, likes:4800, comments:610, shares:1050, saves:1980, creatorTypicalViews:39000, postedAt:now-18*H, tags:["#afrobeats","#newmusic"], bestWindow:"17:00 to 19:00 WAT" },
  { id:"s7", niche:"lagos food", platform:"tiktok", creator:"@suya.diaries", followers:9800, caption:"Best suya in Yaba for under three thousand naira, tested.", hook:"Under three thousand, tested", hookType:"Price test", views:29400, likes:2700, comments:455, shares:870, saves:1540, creatorTypicalViews:6100, postedAt:now-11*H, tags:["#lagosfood","#suya"], bestWindow:"13:00 to 15:00 WAT" },
  { id:"s8", niche:"lagos food", platform:"reddit", creator:"r/lagosfoodie", followers:22000, caption:"Where do you actually buy good jollof at midnight?", hook:"Midnight jollof map", hookType:"Question", views:8400, likes:620, comments:388, shares:140, saves:310, creatorTypicalViews:5200, postedAt:now-16*H, tags:["#lagos","#jollof"], bestWindow:"21:00 to 23:00 WAT" },
  { id:"s9", niche:"ai tools", platform:"x", creator:"@toolstack", followers:15800, caption:"I replaced four paid tools with one free workflow. Full list.", hook:"Four tools, one workflow", hookType:"Replacement list", views:47300, likes:3400, comments:502, shares:1210, saves:2890, creatorTypicalViews:13400, postedAt:now-8*H, tags:["#aitools","#buildinpublic"], bestWindow:"16:00 to 18:00 WAT" },
  { id:"s10", niche:"ai tools", platform:"youtube", creator:"Prompt Kitchen", followers:87000, caption:"The prompt pattern behind every viral tool demo this week.", hook:"One pattern, every demo", hookType:"Pattern reveal", views:126000, likes:6900, comments:430, shares:780, saves:1610, creatorTypicalViews:118000, postedAt:now-40*H, tags:["#ai","#prompts"], bestWindow:"15:00 to 17:00 WAT" },
  { id:"s11", niche:"football", platform:"tiktok", creator:"@tacticsroom", followers:21300, caption:"The press trap nobody noticed in the second half.", hook:"Nobody noticed this trap", hookType:"Hidden detail", views:33800, likes:2900, comments:618, shares:720, saves:1180, creatorTypicalViews:15100, postedAt:now-6*H, tags:["#footballtactics"], bestWindow:"21:00 to 23:00 WAT" },
  { id:"s12", niche:"clipping", platform:"tiktok", creator:"@megaclips", followers:2400000, caption:"Generic motivation clip with huge reach and thin saves.", hook:"Generic motivation", hookType:"Motivation", views:1900000, likes:88000, comments:1200, shares:2100, saves:3400, creatorTypicalViews:1750000, postedAt:now-20*H, tags:["#motivation"], bestWindow:"12:00 to 14:00 WAT" }
];

/* Invented sample outcomes for the sample backtest, as a multiple of the
   starting views. Not live results and not a prediction. */
const SAMPLE_OUTCOME_MULTIPLIERS = { s1: 3.8, s2: 2.4, s3: 3.3, s4: 1.3, s5: 4.1, s6: 1.8, s7: 3.6, s8: 2.1, s9: 3.2, s10: 1.2, s11: 2.7, s12: 1.1 };
SAMPLE.forEach((post) => { post.sample = true; post.sourceKind = "curated-sample"; post.outcomeViews = Math.round(post.views * (SAMPLE_OUTCOME_MULTIPLIERS[post.id] || 1)); });

const SAVED_KEY = "loopbreak.savedBoards.v1";
const ALERT_KEY = "loopbreak.alertPrefs.v1";
function loadCallSnapshot() {
  try { return JSON.parse(localStorage.getItem("loopbreak.callPost") || "null"); } catch { return null; }
}
const state = {
  mode: "sample", importMeta: null,
  topic: "clipping", platform: "all", ranked: [], brief: null, backtest: null,
  callId: localStorage.getItem("loopbreak.call") || "",
  callPost: loadCallSnapshot(),
  savedBoards: C.parseSavedBoards(localStorage.getItem(SAVED_KEY)),
  alertPrefs: C.parseAlertPrefs(localStorage.getItem(ALERT_KEY))
};
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));


/* Real sample preview photos and creator avatars, stored locally so the
   board never shows a blank number tile. These are sample previews only,
   not photos of the named creators or their real posts. */
const POST_MEDIA = {
  s1: ["podcast-clips", "clipcraft", "Podcast microphone in a recording studio"],
  s2: ["caption-receipts", "archonclips", "Phone showing a video app"],
  s3: ["gaming-clip", "lascuts", "Gaming setup with controller and screen"],
  s4: ["hooks-reels", "reelroom", "Camera held up filming a reel"],
  s5: ["afrobeats-step", "lagossteps", "Dancer mid step"],
  s6: ["underrated-songs", "soundcheck", "Singer performing live"],
  s7: ["suya-yaba", "suyadiaries", "Grilled suya skewers over fire"],
  s8: ["midnight-jollof", "lagosfoodie", "Bowl of rice with vegetables"],
  s9: ["ai-workflow", "toolstack", "Colourful AI artwork on screen"],
  s10: ["prompt-pattern", "promptkitchen", "Robot hand reaching toward a human hand"],
  s11: ["football-trap", "tacticsroom", "Football stadium under lights"],
  s12: ["motivation-clip", "megaclips", "Runner at sunrise"]
};
const MEDIA_POOL = Object.values(POST_MEDIA);
function mediaFor(post) {
  if (POST_MEDIA[post.id]) return POST_MEDIA[post.id];
  let h = 0;
  const key = String(post.id || post.creator || "");
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return MEDIA_POOL[h % MEDIA_POOL.length];
}
function thumbImg(post, cls, eager) {
  const m = mediaFor(post);
  return `<img class="${cls}" src="assets/thumbs/${m[0]}.jpg" alt="Sample preview photo: ${esc(m[2])}" ${eager ? "" : 'loading="lazy"'}>`;
}
function avatarImg(post, cls) {
  const m = mediaFor(post);
  return `<img class="${cls}" src="assets/avatars/${m[1]}.jpg" alt="" loading="lazy" width="128" height="128">`;
}
/* Band cut ticks on the ring, at the exact SCORE_BANDS lines from core.js.
   The ring starts at the top and fills clockwise, so each tick sits at
   its cut point on the same 0 to 100 scale as the fill. */
function ringTicks() {
  return C.SCORE_BANDS.filter((b) => b.min > 0).map((b) => {
    const angle = (-90 + (b.min / 100) * 360) * Math.PI / 180;
    const x1 = (32 + 21.5 * Math.cos(angle)).toFixed(1);
    const y1 = (32 + 21.5 * Math.sin(angle)).toFixed(1);
    const x2 = (32 + 30 * Math.cos(angle)).toFixed(1);
    const y2 = (32 + 30 * Math.sin(angle)).toFixed(1);
    return `<line class="ringTick ringTick-${b.key}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"><title>${esc(b.label)} starts at ${b.min}</title></line>`;
  }).join("");
}
function bandOf(post) {
  return (post.score && post.score.band) || C.scoreBand(post.score ? post.score.total : 0);
}
/* Segment width on the 0 to 100 scale: from this band cut to the next
   band cut, or to 100 for Buried gold. Thin 45, Watch 17, Strong 16,
   Buried gold 22, so segment edges land exactly on the cuts. */
function bandSegmentWidth(band) {
  const higher = C.SCORE_BANDS.filter((b) => b.min > band.min).sort((a, b) => a.min - b.min)[0];
  return (higher ? higher.min : 100) - band.min;
}
function bandTag(post) {
  const band = bandOf(post);
  return `<span class="tag bandTag band-${band.key}">${esc(band.label)} ${esc(band.rangeLabel)}</span>`;
}
/* Segmented score bar for one card: band segments to scale, the post
   fill, cut ticks, and the user flag line marker that moves live when
   the threshold changes. Scores themselves never move. */
function scoreBar(post) {
  const total = Math.max(0, Math.min(100, post.score.total));
  const band = bandOf(post);
  const segments = C.SCORE_BANDS.slice().reverse().map((b) =>
    `<span class="scoreSeg seg-${b.key}" style="width:${bandSegmentWidth(b)}%" title="${esc(b.label)} ${esc(b.rangeLabel)}"></span>`).join("");
  const ticks = C.SCORE_BANDS.filter((b) => b.min > 0).map((b) =>
    `<i class="scoreTick" style="left:${b.min}%" title="${esc(b.label)} starts at ${b.min}"></i>`).join("");
  return `<div class="scoreBar" role="img" aria-label="Score ${total} out of 100, ${esc(band.label)} band ${esc(band.rangeLabel)}. Band cuts at ${C.SCORE_BANDS.filter((b) => b.min > 0).map((b) => b.min).join(", ")}. Flag line at ${state.alertPrefs.threshold}.">
    <span class="scoreSegs" aria-hidden="true">${segments}</span>
    <span class="scoreFill" style="width:${total}%" aria-hidden="true"></span>
    ${ticks}
    <i class="flagMarker" data-flag-marker style="left:${state.alertPrefs.threshold}%" title="Your flag line at ${state.alertPrefs.threshold}"></i>
  </div>`;
}
function scoreRing(post) {
  const total = Math.max(0, Math.min(100, post.score.total));
  const band = bandOf(post);
  const c = 2 * Math.PI * 26;
  const off = (c * (1 - total / 100)).toFixed(1);
  return `<div class="scoreRing scoreRingInline bandRing-${band.key}" role="img" aria-label="Gold score ${total} out of 100, ${esc(band.label)} band ${esc(band.rangeLabel)}">
    <svg viewBox="0 0 64 64" aria-hidden="true"><circle class="ringTrack" cx="32" cy="32" r="26"/><circle class="ringValue" cx="32" cy="32" r="26" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off}"/>${ringTicks()}</svg>
    <span class="scoreNum">${total}</span><span class="scoreWord">Gold</span>
  </div>`;
}

function toast(msg) {
  const t = $("toast"); t.textContent = msg; t.classList.add("show");
  setTimeout(() => t.classList.remove("show"), 2600);
}

function renderChips() {
  const topics = ["clipping", "Afrobeats", "Lagos food", "AI tools", "football"];
  $("chips").innerHTML = topics.map((t) =>
    `<button type="button" class="chip${t.toLowerCase() === state.topic.toLowerCase() ? " active" : ""}" data-topic="${esc(t)}">${esc(t)}</button>`).join("");
  document.querySelectorAll(".chip").forEach((b) => b.addEventListener("click", () => {
    $("topicInput").value = b.dataset.topic; run(b.dataset.topic);
  }));
}

function whyLine(p) {
  const s = p.score;
  return `${C.formatCount(p.views)} views, but ${C.formatCount(p.saves)} saves and ${C.formatCount(p.shares)} shares. Effort rate ${s.effortRate}% and ${s.outlier}x this creator's typical post. The feed priced it like filler. People treated it like a keeper.`;
}

/* Score traceability per post: the exact weights, the exact inputs read
   from this post, and the points each part contributed, plus where the
   numbers came from. Rendered from score.breakdown in core.js, never
   retyped here, so the explanation cannot drift from the maths. */
const exact = (n) => Number(n || 0).toLocaleString("en-US");
function traceInputs(component) {
  const i = component.inputs;
  if (component.key === "effort") return `Weighted effort ${exact(i.weightedEffort)} across ${exact(i.views)} views = ${i.effortRatePct}% effort rate, trust ${i.trustPct}% after safeguards`;
  if (component.key === "outlier") return `${exact(i.views)} views vs ${exact(i.creatorTypicalViews)} typical = ${i.outlier}x, typical trust ${i.typicalConfidencePct}%`;
  if (component.key === "velocity") return `${exact(i.saves + i.shares + i.comments)} effort actions in ${i.ageHours}h = ${i.velocityPerHour} per hour, freshness ${i.decayPct}%`;
  return `${exact(i.followers)} followers, tapered bonus with no cliff`;
}
function scoreTrace(p, open) {
  const b = p.score.breakdown || C.scorePost(p, now).breakdown;
  const rows = b.components.map((c) => `
    <div class="traceRow">
      <div class="traceMain">
        <div class="traceHead"><strong>${esc(c.label)}</strong><span class="traceWeight">${esc(c.weight)}</span></div>
        <p class="traceInputs">${esc(traceInputs(c))}. ${esc(c.formula)}.</p>
        ${c.key === "effort" ? `<ul class="traceSignals">${b.effortSignals.map((s) => `<li><span>${esc(s.label)} ${exact(s.count)} x${s.weight} = ${exact(s.weighted)}</span><b>+${s.points} pts</b></li>`).join("")}</ul>` : ""}
        <span class="traceBar" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, c.maxPoints ? (c.points / c.maxPoints) * 100 : 0)).toFixed(1)}%"></i></span>
      </div>
      <div class="tracePoints"><b>+${c.points}</b><span>of ${c.maxPoints} max</span></div>
    </div>`).join("");
  return `
  <details class="scoreTrace"${open ? " open" : ""}>
    <summary>
      <span>Why ${b.total}? Score breakdown</span>
      <span class="sampleTag">${p.sourceKind === "imported" ? "Your imported data" : "Sample source"}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </summary>
    <div class="traceBody">
      <p class="traceSource"><strong>Source:</strong> ${esc(b.source.label)}. ${p.sourceKind === "imported" ? "Every input below is read from your CSV row for this post." : "Every input below is that sample post's own numbers, not live platform data."}</p>
      ${rows}
      ${(b.safeguards && b.safeguards.length) ? `<div class="traceSafeguards"><strong>Safeguards applied</strong><ul>${b.safeguards.map((g) => `<li><b>${esc(g.label)}.</b> ${esc(g.detail)}</li>`).join("")}</ul></div>` : `<p class="traceSafeguardsNone">No safeguards fired on this post. The numbers were usable as provided.</p>`}
      ${b.band ? `<p class="traceBand"><strong>${esc(b.band.label)} (${esc(b.band.rangeLabel)}).</strong> ${esc(b.band.meaning)} ${esc(b.band.why)}</p>` : ""}
      <p class="traceTotal">Components add to ${b.rawTotal}, rounded to <b>${b.total}/100</b>. ${esc(b.formula)}</p>
    </div>
  </details>`;
}

function perThousand(p, key) { return Math.round(((p[key] || 0) / Math.max(1, p.views)) * 1000); }
function cardBanner(p, i) {
  if (p.sourceKind !== "imported") {
    return `<div class="thumbWrap">${thumbImg(p, "postThumb", i === 0)}<span class="thumbPlatform">${esc(C.platformLabel(p.platform))}</span></div>`;
  }
  if (p.imageUrl) {
    return `<div class="thumbWrap"><img class="postThumb" src="${esc(p.imageUrl)}" alt="Image from your CSV for this post" ${i === 0 ? "" : 'loading="lazy"'}><span class="thumbPlatform">${esc(C.platformLabel(p.platform))}</span></div>`;
  }
  return `<div class="thumbWrap importedBanner" role="img" aria-label="Effort banner from your imported numbers">
    <span class="thumbPlatform">${esc(C.platformLabel(p.platform))}</span>
    <div class="bannerStats">
      <div><strong>${p.score.effortRate}%</strong><span>effort rate</span></div>
      <div><strong>${perThousand(p, "saves")}</strong><span>saves per 1K views</span></div>
      <div><strong>${perThousand(p, "shares")}</strong><span>shares per 1K views</span></div>
      <div><strong>${perThousand(p, "comments")}</strong><span>replies per 1K views</span></div>
    </div>
  </div>`;
}

/* Board band legend and flag control, rendered from SCORE_BANDS and
   flaggedSummary in core.js. The segmented bar is to scale, counts are
   the whole current board (sample or imported, before platform filter),
   and the flag line marker sits at the user threshold. */
function flagRecountText(summary) {
  const kind = state.mode === "imported" ? "imported" : "sample";
  return summary.flagged + " of " + summary.total + " " + kind + " posts flagged at " + summary.threshold + "+ (" + summary.context + ") on this board" +
    (state.platform !== "all" ? ", counted across the whole board before the platform filter" : "") +
    ". Moving the line recounts posts only. No score changes.";
}
function renderBandPanel() {
  const summary = C.flaggedSummary(state.ranked, state.alertPrefs.threshold);
  const counts = {};
  summary.bands.forEach((b) => { counts[b.key] = b.count; });
  const segments = C.SCORE_BANDS.slice().reverse().map((b) => `
      <span class="bandSeg seg-${b.key}" style="width:${bandSegmentWidth(b)}%">
        <strong>${esc(b.label)}</strong><small>${b.min === 0 ? esc(b.rangeLabel) : b.min + "+"}</small><small data-band-count="${b.key}">${counts[b.key]} post${counts[b.key] === 1 ? "" : "s"}</small>
      </span>`).join("");
  $("bandPanel").innerHTML = `
    <div class="bandPanelHead">
      <h3>Score bands and your flag line</h3>
      <span class="sampleTag">${state.mode === "imported" ? "Your imported data" : "Sample board"}</span>
    </div>
    <div class="bandBar" role="img" aria-label="Score bands to scale: ${C.SCORE_BANDS.map((b) => b.label + " " + b.rangeLabel).join(", ")}. Flag line at ${summary.threshold}.">
      ${segments}
      <i class="bandFlagMarker" data-flag-marker style="left:${summary.threshold}%" title="Your flag line at ${summary.threshold}"></i>
    </div>
    <div class="flagControl">
      <label for="flagThreshold">Flag threshold</label>
      <input type="range" id="flagThreshold" min="${C.FLAG_THRESHOLD.min}" max="${C.FLAG_THRESHOLD.max}" step="1" value="${summary.threshold}" aria-describedby="flagRecount">
      <span class="flagNumberWrap"><input type="number" id="flagThresholdNumber" min="${C.FLAG_THRESHOLD.min}" max="${C.FLAG_THRESHOLD.max}" step="1" value="${summary.threshold}" inputmode="numeric" aria-label="Flag threshold number, ${C.FLAG_THRESHOLD.min} to ${C.FLAG_THRESHOLD.max}"><span>/100</span></span>
    </div>
    <p class="flagRecount" id="flagRecount" aria-live="polite">${esc(flagRecountText(summary))}</p>
    <p class="flagError" id="flagError" role="alert" hidden></p>
    <p class="fineprint">Default ${C.FLAG_THRESHOLD.default} is the Strong cut, so flagged means Strong or Buried gold until you move it. Range ${C.FLAG_THRESHOLD.min} to ${C.FLAG_THRESHOLD.max}. Saved on this device as you move it, and shared with local alerts and the backtest headline below. Tick marks on each score ring and bar sit at the band cuts.</p>`;
  $("flagThreshold").addEventListener("input", (e) => setFlagThreshold(e.target.value, "board-slider"));
  const number = $("flagThresholdNumber");
  number.addEventListener("input", () => {
    const checked = C.validateFlagThreshold(number.value);
    if (checked.ok) { showFlagError(""); setFlagThreshold(checked.value, "board-number"); }
    else showFlagError(checked.error);
  });
  number.addEventListener("change", () => {
    const checked = C.validateFlagThreshold(number.value);
    setFlagThreshold(checked.value == null ? state.alertPrefs.threshold : checked.value, "board-number-commit");
    showFlagError(checked.ok ? "" : checked.error);
  });
}
function showFlagError(message) {
  const el = $("flagError");
  if (!el) return;
  el.textContent = message || "";
  el.hidden = !message;
}

/* One shared flag threshold for board, alerts, brief and backtest.
   Persisted through the existing alert prefs on this device. Updating it
   recounts flagged posts live and moves markers, without rescoring. */
let backtestTimer = null;
function setFlagThreshold(value, source) {
  const checked = C.validateFlagThreshold(value);
  const threshold = checked.value == null ? state.alertPrefs.threshold : checked.value;
  state.alertPrefs = { ...state.alertPrefs, threshold };
  try {
    const stored = C.parseAlertPrefs(localStorage.getItem(ALERT_KEY));
    localStorage.setItem(ALERT_KEY, JSON.stringify({ ...stored, threshold }));
  } catch { /* storage unavailable: threshold still applies this session */ }
  const summary = C.flaggedSummary(state.ranked, threshold);
  document.querySelectorAll("[data-flag-marker]").forEach((marker) => {
    marker.style.left = threshold + "%";
    marker.title = "Your flag line at " + threshold;
  });
  const slider = $("flagThreshold");
  if (slider && source !== "board-slider") slider.value = threshold;
  const number = $("flagThresholdNumber");
  if (number && source !== "board-number") number.value = threshold;
  const recount = $("flagRecount");
  if (recount) recount.textContent = flagRecountText(summary);
  if (source !== "board-number" && source !== "board-number-commit") showFlagError(checked.ok ? "" : checked.error);
  state.brief = state.mode === "imported"
    ? C.importedBrief(state.ranked, threshold)
    : C.patternBrief(state.ranked, state.topic, threshold);
  renderBrief();
  renderAlerts(true);
  clearTimeout(backtestTimer);
  backtestTimer = setTimeout(renderBacktest, 160);
}

function renderBoard() {
  const filtered = state.platform === "all" ? state.ranked : state.ranked.filter((p) => p.platform === state.platform);
  const imported = state.mode === "imported";
  $("boardTitle").textContent = imported ? "Your imported data board" : "Buried Gold board";
  $("dashMode").textContent = imported ? "Your imported data" : "Sample";
  $("boardSub").textContent = imported
    ? `Your imported data: ${state.ranked.length} post${state.ranked.length === 1 ? "" : "s"} from your CSV, scored in this browser with the same weights as the sample board. Ranked by saves, shares and replies per view, plus outlier and freshness. Views alone score zero. Open the score breakdown on any post to trace its weights, inputs and points back to your row.`
    : `Sample board for "${state.topic}", built for this niche. Ranked by saves, shares and replies per view, plus outlier and freshness. Views alone score zero. Open the score breakdown on any post to trace its weights, inputs, points and sample source.`;
  renderBandPanel();
  $("board").innerHTML = filtered.length ? filtered.map((p, i) => `
    <article class="card${i === 0 ? " top" : ""}">
      ${cardBanner(p, i)}
      <div class="cardBody">
        <div class="cardTopRow">
          <div class="creatorRow">${p.sourceKind === "imported" ? "" : avatarImg(p, "creatorAvatar")}<span class="creatorName">${esc(p.creator)}</span><span>${p.sourceKind === "imported" && !p.followersKnown ? "followers not in CSV" : C.formatCount(p.followers) + " followers"}</span><span>${p.sourceKind === "imported" && !p.ageHoursKnown ? "age not in CSV" : p.score.ageHours + "h old"}</span></div>
          ${scoreRing(p)}
        </div>
        <div class="meta">${bandTag(p)}<span class="sampleTag">${p.sourceKind === "imported" ? "Your imported data" : "Sample preview"}</span></div>
        <h3>${esc(p.caption)}</h3>
        <div class="meta"><span>Hook: ${esc(p.hook)}</span><span>${esc((p.tags || []).join(" "))}</span></div>
        <div class="metrics">
          <span class="metric"><b>${C.formatCount(p.views)}</b> views</span>
          <span class="metric"><b>${C.formatCount(p.saves)}</b> saves</span>
          <span class="metric"><b>${C.formatCount(p.shares)}</b> shares</span>
          <span class="metric"><b>${C.formatCount(p.comments)}</b> replies</span>
          <span class="metric"><b>${p.score.outlier}x</b> typical</span>
        </div>
        <p class="why">${esc(whyLine(p))}</p>
        ${scoreBar(p)}
        <div class="cardActions">
          <button type="button" class="callBtn${state.callId === p.id ? " picked" : ""}" data-call="${p.id}">${state.callId === p.id ? "Your call" : "Call it"}</button>
          <button type="button" class="ghostBtn" data-copy="${p.id}">Copy share text</button>
        </div>
      </div>
      ${scoreTrace(p, i === 0)}
    </article>`).join("")
    : `<p class="fineprint">${imported ? "No imported posts on that platform. Try all platforms." : "No sample posts on that platform for this topic yet. Try all platforms."}</p>`;
  document.querySelectorAll("[data-call]").forEach((b) => b.addEventListener("click", () => makeCall(b.dataset.call)));
  document.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", () => copyShare(b.dataset.copy)));
}

function renderBrief() {
  const b = state.brief;
  if (!b) { $("briefBody").innerHTML = ""; return; }
  if (state.mode === "imported") {
    $("briefSub").textContent = "Built from the top three posts in your imported data. Copy the pattern, never the post.";
    $("briefBody").innerHTML = `
    <div class="meta" style="margin-bottom:12px">
      <span class="tag">Winning hook: ${esc(b.hookType)}</span>
      <span>Platforms: ${esc(b.platforms.join(", "))}</span>
      <span>Strongest signal: ${esc(b.strongestSignal)} at ${b.strongestSignal === "Saves" ? b.saveRatePct : b.strongestSignal === "Shares" ? b.shareRatePct : b.replyRatePct}% of views</span>
      <span class="sampleTag">Your imported data</span>
    </div>
    ${b.thresholdLine ? `<p class="briefThreshold">${esc(b.thresholdLine)}</p>` : ""}
    <div class="briefThumbs">${state.ranked.slice(0, 3).map((p) => `<figure><div class="briefDataThumb"><strong>${p.score.total}</strong><span>${esc(bandOf(p).label)}</span></div><figcaption><span>${esc(p.creator)}</span><b>${C.formatCount(p.views)} views</b></figcaption></figure>`).join("")}</div>
    <div class="briefGrid">${b.ideas.map((idea, i) => `<article><strong>Move ${i + 1}</strong><p>${esc(idea)}</p></article>`).join("")}</div>`;
    return;
  }
  $("briefSub").textContent = "Built from the top three buried posts. Copy the pattern, never the post.";
  $("briefBody").innerHTML = `
    <div class="meta" style="margin-bottom:12px">
      <span class="tag">Winning hook: ${esc(b.hookType)}</span>
      <span>Platforms: ${esc(b.platforms.join(", "))}</span>
      <span>Post window: ${esc(b.windowText)}</span>
      <span>Tags: ${esc(b.tags.join(" "))}</span>
    </div>
    ${b.thresholdLine ? `<p class="briefThreshold">${esc(b.thresholdLine)}</p>` : ""}
    <div class="briefThumbs">${state.ranked.slice(0, 3).map((p) => `<figure>${thumbImg(p, "briefThumb")}<figcaption>${avatarImg(p, "miniAvatar")}<span>${esc(p.creator)}</span><b>${p.score.total} ${esc(bandOf(p).label)}</b></figcaption></figure>`).join("")}</div>
    <div class="briefGrid">${b.ideas.map((idea, i) => `<article><strong>Move ${i + 1}</strong><p>${esc(idea)}</p></article>`).join("")}</div>`;
}

function currentCall() {
  return state.ranked.find((p) => p.id === state.callId)
    || (state.callPost && state.callPost.id === state.callId ? state.callPost : null)
    || SAMPLE.map((p) => ({ ...p, score: C.scorePost(p) })).find((p) => p.id === state.callId);
}

function renderCall() {
  const p = currentCall();
  if (!p) { $("callBody").innerHTML = ""; return; }
  $("callBody").innerHTML = `<div class="callPick">${p.sourceKind === "imported" ? `<div class="callDataThumb"><strong>${p.score.total}</strong><span>gold</span></div>` : thumbImg(p, "callThumb")}<div><strong>Your call:</strong> ${esc(p.caption)} <span class="tag">Gold score ${p.score.total}/100, ${esc(bandOf(p).label)} ${esc(bandOf(p).rangeLabel)}</span><div class="creatorRow">${avatarImg(p, "creatorAvatar")}<span class="creatorName">${esc(p.creator || "")}</span></div><span class="fineprint">Check back in seven days. If views at least triple, your call lands.</span></div></div>`;
  $("callStatus").textContent = "Call saved on this device. Share the card so friends can make their own call.";
}

function makeCall(id) {
  state.callId = id;
  const picked = state.ranked.find((p) => p.id === id);
  state.callPost = picked ? { id: picked.id, caption: picked.caption, platform: picked.platform, creator: picked.creator, views: picked.views, saves: picked.saves, shares: picked.shares, sourceKind: picked.sourceKind, imageUrl: picked.imageUrl || "", score: picked.score } : null;
  localStorage.setItem("loopbreak.call", id);
  localStorage.setItem("loopbreak.callPost", JSON.stringify(state.callPost));
  renderBoard(); renderCall(); toast("Breakout call saved.");
}

async function copyText(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg); }
  catch { toast(text); }
}
function copyShare(id) {
  const p = state.ranked.find((x) => x.id === id);
  if (p) copyText(C.shareText(p, state.mode === "imported" ? "your imported posts" : state.topic), "Share text copied.");
}

function downloadCard() {
  const p = currentCall() || state.ranked[0];
  if (!p) return;
  const canvas = document.createElement("canvas");
  canvas.width = 1080; canvas.height = 1350;
  const x = canvas.getContext("2d");
  x.fillStyle = "#ffffff"; x.fillRect(0, 0, 1080, 1350);
  const finish = () => { a.download = "loopbreak-card.png"; a.href = canvas.toDataURL("image/png"); a.click(); toast("Share card downloaded."); };
  const img = new Image();
  img.onload = () => { x.drawImage(img, 72, 150, 936, 420); paint(); finish(); };
  img.onerror = () => { paint(); finish(); };
  if (p.sourceKind === "imported" && !p.imageUrl) {
    const grad = x.createLinearGradient(72, 150, 1008, 570);
    grad.addColorStop(0, "#047857"); grad.addColorStop(1, "#65a30d");
    x.fillStyle = grad; x.fillRect(72, 150, 936, 420);
    x.fillStyle = "#ffffff"; x.font = "900 120px system-ui";
    x.fillText(p.score.effortRate + "%", 120, 360);
    x.font = "700 44px system-ui"; x.fillText("effort rate on your imported post", 120, 440);
    paint(); finish(); return;
  }
  img.src = p.sourceKind === "imported" ? p.imageUrl : "assets/thumbs/" + mediaFor(p)[0] + ".jpg";
  function paint() {
  x.fillStyle = "#047857"; x.font = "800 54px system-ui"; x.fillText("LOOPBREAK", 72, 120);
  x.fillStyle = "#0c1f18"; x.font = "800 76px system-ui";
  wrap(x, "I found buried gold in " + (state.mode === "imported" ? "my own posts" : state.topic) + ".", 72, 660, 930, 88);
  x.fillStyle = "#47665a"; x.font = "500 42px system-ui";
  wrap(x, p.caption, 72, 850, 930, 56);
  x.fillStyle = "#d97706"; x.font = "900 150px system-ui"; x.fillText(String(p.score.total), 72, 1120);
  x.fillStyle = "#0c1f18"; x.font = "700 44px system-ui"; x.fillText("Buried Gold score / 100", 72, 1180);
  x.fillStyle = "#47665a"; x.font = "500 38px system-ui";
  x.fillText(C.formatCount(p.views) + " views. " + C.formatCount(p.saves) + " saves. " + C.formatCount(p.shares) + " shares.", 72, 1245);
  x.fillText("My breakout call: it triples in seven days.", 72, 1305);
  }
  const a = document.createElement("a");
}
function wrap(x, text, left, top, maxWidth, lineHeight) {
  const words = text.split(" "); let line = ""; let y = top;
  for (const w of words) {
    const test = line ? line + " " + w : w;
    if (x.measureText(test).width > maxWidth && line) { x.fillText(line, left, y); line = w; y += lineHeight; }
    else line = test;
  }
  if (line) x.fillText(line, left, y);
}

function renderSaved() {
  const list = state.savedBoards;
  $("savedList").innerHTML = list.length ? list.map((b) => `
    <article class="savedItem">
      <div class="savedMain">${thumbImg({ id: (b.postIds || [])[0] || b.topic }, "savedThumb")}
      <div>
        <strong>${esc(b.topic)}</strong> <span class="sampleTag">Sample board</span>
        <p class="fineprint">Saved ${esc(new Date(b.savedAt).toLocaleString())} on this device. Top gold score ${b.topScore}/100 (${esc(b.topBand || C.scoreBand(b.topScore).label)}). ${esc(b.topCaption || "")}</p>
      </div></div>
      <div class="cardActions">
        <button type="button" class="ghostBtn" data-load-board="${esc(b.topic)}">Load</button>
        <button type="button" class="ghostBtn" data-delete-board="${esc(b.id)}">Delete</button>
      </div>
    </article>`).join("")
    : `<p class="fineprint">No saved boards yet. Save this board and it will be listed here, on this device only.</p>`;
  document.querySelectorAll("[data-load-board]").forEach((btn) => btn.addEventListener("click", () => {
    $("topicInput").value = btn.dataset.loadBoard;
    run(btn.dataset.loadBoard);
    document.getElementById("boardTitle").scrollIntoView({ behavior: "smooth" });
  }));
  document.querySelectorAll("[data-delete-board]").forEach((btn) => btn.addEventListener("click", () => {
    state.savedBoards = C.removeSavedBoard(state.savedBoards, btn.dataset.deleteBoard);
    localStorage.setItem(SAVED_KEY, JSON.stringify(state.savedBoards));
    renderSaved();
    toast("Saved board deleted from this device.");
  }));
}

function renderAlerts(preserveToggle) {
  const prefs = state.alertPrefs;
  if (!preserveToggle) $("alertEnabled").checked = prefs.enabled;
  const alertSlider = $("alertThreshold");
  alertSlider.min = C.FLAG_THRESHOLD.min;
  alertSlider.max = C.FLAG_THRESHOLD.max;
  $("alertThreshold").value = prefs.threshold;
  $("alertThresholdOut").textContent = prefs.threshold;
  const matches = C.alertMatches(state.ranked, prefs);
  const flagSummary = C.flaggedSummary(state.ranked, prefs.threshold);
  $("alertBandContext").textContent = "Flag line " + prefs.threshold + "+ is " + C.flagThresholdContext(prefs.threshold) + ". " + flagSummary.flagged + " of " + flagSummary.total + " posts on the current " + (state.mode === "imported" ? "imported" : "sample") + " board flag at that line. This is the same line as the board and backtest, saved on this device. Moving it recounts posts, scores do not change.";
  $("alertStatus").textContent = prefs.enabled
    ? "Local alerts on, flag threshold " + prefs.threshold + ". Stored on this device only. No email, push or message is sent."
    : "Local alerts off. The flag line still drives the board count and backtest. Stored on this device only. No email, push or message is sent.";
  $("alertMatches").innerHTML = prefs.enabled
    ? (matches.length
      ? `<p class="alertHit">Local alert check for ${state.mode === "imported" ? "your imported data" : '"' + esc(state.topic) + '"'}: ${matches.length} ${state.mode === "imported" ? "imported" : "sample"} post${matches.length === 1 ? "" : "s"} at or above ${prefs.threshold}. Nothing was sent.</p>`
        + matches.slice(0, 3).map((p) => `<p class="alertRow">${p.sourceKind === "imported" ? "" : thumbImg(p, "alertThumb") + avatarImg(p, "miniAvatar")}<span><b>${p.score.total}/100</b> ${esc(p.caption)}</span></p>`).join("")
      : `<p class="fineprint">Local alert check for ${state.mode === "imported" ? "your imported data" : '"' + esc(state.topic) + '"'}: no ${state.mode === "imported" ? "imported" : "sample"} posts at or above ${prefs.threshold} on this board. Nothing was sent.</p>`)
    : "";
}

/* Pooled sample boards for the sensitivity check: five niches, ten
   sample posts each, deduplicated by id. Invented outcomes throughout,
   computed live in this browser from core.js on every render, so the
   numbers below always match the shipped formula. */
function pooledSamplePosts() {
  const seen = new Set();
  const pooled = [];
  for (const topic of ["clipping", "Afrobeats", "Lagos food", "AI tools", "football"]) {
    for (const post of C.boardForNiche(topic, SAMPLE, now)) {
      if (!seen.has(post.id)) { seen.add(post.id); pooled.push(post); }
    }
  }
  return pooled;
}

function renderBacktest() {
  const G = C.SCORE_SAFEGUARDS;
  const flagThreshold = state.alertPrefs.threshold;
  const sens = C.sensitivityBacktest(pooledSamplePosts(), now, flagThreshold);
  const safeguardCards = [
    ["Tiny views cannot max the score", `Effort and velocity are multiplied by views / (views + ${G.confidencePriorViews}). A rate from 10 views is a rumour, a rate from 40,000 views is evidence.`],
    ["Impossible counts are clamped", "Saves, shares, replies or likes above views are clamped to views and flagged on the card. Past 3x views, effort and velocity shrink further."],
    ["Likes cannot carry a post", `Likes add at most ${G.likesMaxPoints} of the 42 effort points. Saves, shares and replies still carry the score.`],
    ["Dates cannot mint velocity", `Age is floored at ${G.ageFloorHours} hours, future dates included, and velocity points halve every 7 days after ${G.velocityDecayStartHours} hours, so old viral posts stop claiming to be fresh.`],
    ["A made up typical earns little", "Outlier points above neutral shrink when creator typical views are too small to trust. Zero or missing typical scores neutral, never guessed."],
    ["Bot like rows shrink", "Identical saves, shares and replies at volume shrink as bot like, and duplicate rows with identical numbers shrink each other. Negative, NaN and Infinity inputs count as 0 and are flagged."],
    ["No follower cliff", "The small creator bonus slides from 10 under 40K followers to 5 at 60K, holds 5 to 200K, then slides to 0 at 300K. One follower never moves the score by 5 points."]
  ];
  const thresholdRows = sens.thresholds.map((r) => `<tr${r.threshold === flagThreshold ? ' class="sweepCurrent"' : ""}><td>${r.threshold}+<small class="sweepBand">${esc(r.context)}</small></td><td>${r.flagged} of ${sens.total}</td><td>${r.flaggedHitRate}%</td><td>${r.recall}%</td><td>${r.viewsOnlyHitRate}%</td></tr>`).join("");
  const variantRows = sens.variants.map((v) => `<tr><td>${esc(v.label)}</td><td>${v.topPickScore}/100</td><td>${v.flagged}</td><td>${v.flaggedHitRate}%</td><td>${v.recall}%</td><td>${v.meanScore}</td></tr>`).join("");
  const bt = state.mode === "sample" ? C.backtestSample(state.ranked, now, flagThreshold) : state.backtest;
  const pooledCounts = {};
  C.bandCounts(C.rankPosts(pooledSamplePosts(), now)).forEach((b) => { pooledCounts[b.key] = b.count; });
  const bandCards = C.SCORE_BANDS.map((b) => `<article class="bandCard bandCard-${b.key}"><strong>${esc(b.label)} <span>${esc(b.rangeLabel)}</span></strong><p>${esc(b.meaning)}</p><p>${esc(b.why)}</p><p class="fineprint">${pooledCounts[b.key]} of ${sens.total} pooled sample posts sit in this band. Sample count only.</p></article>`).join("");
  const boardBlock = state.mode === "imported"
    ? `<p class="fineprint">Your imported CSV is not in this check. It has no seven day outcomes in it, and Loopbreak will not invent them for your posts. The safeguards above already ran on your imported board, and any that fired are named on each card. The numbers below are the pooled sample check only.</p>`
    : (bt && bt.total ? `
    <div class="statGrid">
      <article><strong>${bt.flagged} of ${bt.total}</strong><span>sample posts flagged at your ${bt.threshold}+ line (${esc(bt.thresholdContext)}) on this board</span></article>
      <article><strong>${bt.flaggedHitRate}%</strong><span>of flagged sample posts at least tripled</span></article>
      <article><strong>${bt.overallHitRate}%</strong><span>of all sample posts on this board at least tripled</span></article>
      <article><strong>${bt.viewsOnlyHitRate}%</strong><span>hit rate picking the same count by views alone</span></article>
    </div>
    <p class="fineprint">This board: sample backtest on invented outcomes for "${esc(state.topic)}". It caught ${bt.flaggedHits} of ${bt.hits} sample breakouts (${bt.recall}% recall). This checks the scoring shape on made up history. It is not live data and not a prediction.</p>` : "");
  $("backtestBody").innerHTML = `
    <h3 class="formulaSub">Score bands and thresholds</h3>
    <p class="fineprint">One set of bands in core.js drives the card tags, ring ticks, board legend, local alerts, brief and this backtest. Your flag line is ${flagThreshold}+ (${esc(C.flagThresholdContext(flagThreshold))}), saved on this device. Move it on the board above and this headline recounts. The sweep below stays fixed so the shape check is comparable. Bands describe the score. They are not a promise about any real post, and the sample counts here are invented sample data.</p>
    <div class="bandGrid">${bandCards}</div>
    <h3 class="formulaSub">Safeguards in the shipped formula</h3>
    <div class="safeguardGrid">${safeguardCards.map(([title, body]) => `<article><strong>${esc(title)}</strong><p>${esc(body)}</p></article>`).join("")}</div>
    <p class="fineprint">Views alone still add zero points. A post with huge views and no saves, shares or replies sits near the neutral floor, whatever its reach.</p>
    ${boardBlock}
    <h3 class="formulaSub">Pooled sample sensitivity check</h3>
    <div class="statGrid">
      <article><strong>${sens.total} posts</strong><span>pooled sample posts across five niches, ${sens.hits} invented breakouts (${sens.overallHitRate}%)</span></article>
      <article><strong>${sens.flaggedHitRate}%</strong><span>sample hit rate at your ${sens.threshold}+ line (${esc(sens.thresholdContext)}), flagging ${sens.flagged} sample posts, ${sens.recall}% recall</span></article>
      <article><strong>${sens.viewsOnlyHitRate}%</strong><span>views only baseline, same ${sens.viewsOnlyPicks} picks by reach alone</span></article>
      <article><strong>${sens.stability.topPickStableCount} of ${sens.stability.variantsTested}</strong><span>weight perturbations kept the same top pick (${sens.stability.topPickStablePct}%), top three overlap ${sens.stability.topThreeOverlapPct}%</span></article>
    </div>
    <p class="fineprint">Top pick at base weights: "${esc(sens.baseTopPickCaption)}" Honest limit: these sample outcomes were invented to travel with the signals the score reads, so the hit rate and recall are flattered by construction. Read the stability and the views only gap as a shape check, never as evidence about real posts.</p>
    <h3 class="formulaSub">Threshold sweep, pooled sample</h3>
    <div class="tableScroll"><table class="costTable formulaTable"><thead><tr><th>Flag at</th><th>Flagged</th><th>Hit rate</th><th>Recall</th><th>Views only</th></tr></thead><tbody>${thresholdRows}</tbody></table></div>
    <h3 class="formulaSub">Weight perturbations, pooled sample</h3>
    <div class="tableScroll"><table class="costTable formulaTable"><thead><tr><th>Variant</th><th>Top score</th><th>Flagged at ${sens.threshold}+</th><th>Hit rate</th><th>Recall</th><th>Mean score</th></tr></thead><tbody>${variantRows}</tbody></table></div>
    <p class="fineprint">Every number in this section is computed live in your browser from the shipped core.js formula and the pooled sample boards. Change a weight and these tables change with it. Sample data only, not live data, not a prediction.</p>`;
}

function renderCost() {
  const cost = C.sweepCost();
  $("costBody").innerHTML = `
    <table class="costTable"><thead><tr><th>Source</th><th>Rows capped</th><th>Per row</th><th>Cost</th></tr></thead>
    <tbody>${cost.lines.map((l) => `<tr><td>${esc(l.label)}</td><td>${l.count}</td><td>$${l.unit}</td><td>$${l.cost.toFixed(4)}</td></tr>`).join("")}</tbody></table>
    <p class="costTotal">One full sweep: <b>$${cost.total.toFixed(4)}</b>. The $20 credit grant covers about <b>${cost.sweepsPer20} cached topic boards</b> before any other funding.</p>`;
}

function renderPlatformFilter() {
  const select = $("platformFilter");
  const platforms = state.mode === "imported"
    ? [...new Set(state.ranked.map((p) => p.platform))]
    : ["tiktok", "instagram", "x", "youtube", "reddit"];
  select.innerHTML = `<option value="all">All platforms</option>` + platforms.map((pl) => `<option value="${esc(pl)}">${esc(C.platformLabel(pl))}</option>`).join("");
  select.value = platforms.includes(state.platform) ? state.platform : "all";
  state.platform = select.value;
}

function run(topic) {
  state.mode = "sample";
  state.importMeta = null;
  $("clearImportBtn").hidden = true;
  state.topic = C.normalizeNiche(topic) || "clipping";
  state.ranked = C.rankPosts(C.boardForNiche(state.topic, SAMPLE, now));
  state.brief = C.patternBrief(state.ranked, state.topic, state.alertPrefs.threshold);
  state.backtest = C.backtestSample(state.ranked, now, state.alertPrefs.threshold);
  renderChips(); renderPlatformFilter(); renderBoard(); renderBrief(); renderSaved(); renderAlerts(); renderCall(); renderBacktest();
}

/* CSV import. The file or pasted text is read here in the browser and
   scored by the same pure core functions the tests pin. No upload. */
function showImportResult(html) { $("importResult").innerHTML = html; }
function importCsvText(text, sourceName) {
  const result = C.parseImportedCsv(text, Date.now());
  if (!result.ok) {
    showImportResult(`<div class="importError" role="alert"><strong>That CSV could not be scored.</strong>${result.errors.map((e) => `<p>${esc(e)}</p>`).join("")}${result.warnings.length ? `<ul>${result.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}<p>Download the sample CSV above, keep its header row, and put your numbers under it.</p></div>`);
    toast("CSV needs a fix. The reason is on screen.");
    return false;
  }
  state.mode = "imported";
  state.importMeta = result;
  state.platform = "all";
  state.ranked = C.rankPosts(result.posts, Date.now());
  state.brief = C.importedBrief(state.ranked, state.alertPrefs.threshold);
  state.backtest = null;
  const sum = C.importedSummary(state.ranked);
  const top = state.ranked[0];
  showImportResult(`<div class="importOk">
    <strong>Your imported data is on the board.</strong>
    <p>${sum.count} post${sum.count === 1 ? "" : "s"} scored from ${esc(sourceName)} in this browser. Nothing was uploaded. Top post: "${esc(top.caption)}" at ${top.score.total}/100 (${esc(bandOf(top).label)} ${esc(bandOf(top).rangeLabel)}). Median score ${sum.medianScore}/100 across ${C.formatCount(sum.totalViews)} total views. Saves ${sum.saveRatePct}%, shares ${sum.shareRatePct}% and replies ${sum.replyRatePct}% of views across the file.</p>
    ${result.warnings.length ? `<ul>${result.warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul>` : ""}
    ${result.rowErrors.length ? `<details class="rowNotes"><summary>Row notes (${result.rowErrors.length})</summary><ul>${result.rowErrors.map((e) => `<li>${esc(e)}</li>`).join("")}</ul></details>` : ""}
  </div>`);
  $("clearImportBtn").hidden = false;
  renderPlatformFilter(); renderBoard(); renderBrief(); renderAlerts(); renderCall(); renderBacktest();
  document.getElementById("boardSection").scrollIntoView({ behavior: "smooth" });
  toast("Imported board ready. Top score " + top.score.total + "/100.");
  return true;
}
async function importCsvFile(file) {
  if (!file) return;
  $("csvFileName").textContent = file.name + " chosen. Scoring it in this browser.";
  try {
    const text = await file.text();
    $("csvText").value = text.slice(0, 200000);
    importCsvText(text, file.name);
  } catch {
    showImportResult(`<div class="importError" role="alert"><strong>That file could not be read.</strong><p>Try a plain .csv export, or paste the CSV text into the box instead.</p></div>`);
  }
}

$("searchForm").addEventListener("submit", (e) => { e.preventDefault(); run($("topicInput").value); toast("Board rebuilt for " + state.topic + "."); });
$("platformFilter").addEventListener("change", (e) => { state.platform = e.target.value; renderBoard(); });
$("copyBriefBtn").addEventListener("click", () => {
  if (!state.brief) return;
  const head = state.mode === "imported" ? "Loopbreak brief from your imported data" : "Loopbreak brief for " + state.topic;
  const tail = state.mode === "imported" ? "" : "\nWindow: " + state.brief.windowText;
  const flagLine = state.brief.thresholdLine ? "\n" + state.brief.thresholdLine : "";
  copyText(head + "\n" + state.brief.ideas.map((s, i) => (i + 1) + ". " + s).join("\n") + tail + flagLine, "Brief copied.");
});
$("scoreCsvBtn").addEventListener("click", () => importCsvText($("csvText").value, "your pasted CSV"));
$("csvFile").addEventListener("change", (e) => importCsvFile(e.target.files[0]));
$("sampleCsvBtn").addEventListener("click", () => {
  const blob = new Blob([C.sampleCsvTemplate()], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "loopbreak-sample-posts.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast("Sample CSV downloaded. Replace the example rows with your posts.");
});
$("clearImportBtn").addEventListener("click", () => {
  $("csvText").value = "";
  $("csvFile").value = "";
  $("csvFileName").textContent = "No file chosen. Up to 500 rows are scored.";
  showImportResult("");
  run(state.topic);
  toast("Back to the sample board.");
});
const dropZone = $("dropZone");
["dragenter", "dragover"].forEach((name) => dropZone.addEventListener(name, (e) => { e.preventDefault(); dropZone.classList.add("dragging"); }));
["dragleave", "drop"].forEach((name) => dropZone.addEventListener(name, (e) => { e.preventDefault(); dropZone.classList.remove("dragging"); }));
dropZone.addEventListener("drop", (e) => importCsvFile(e.dataTransfer.files[0]));
$("copyShareBtn").addEventListener("click", () => { const p = currentCall() || state.ranked[0]; if (p) copyText(C.shareText(p, state.mode === "imported" ? "your imported posts" : state.topic), "Share text copied."); });
$("shareCardBtn").addEventListener("click", downloadCard);

$("saveBoardBtn").addEventListener("click", () => {
  if (state.mode === "imported") { toast("Imported boards are not saved yet. Keep your CSV and import it again."); return; }
  const board = C.makeSavedBoard(state.topic, state.ranked, state.brief, Date.now());
  state.savedBoards = C.upsertSavedBoard(state.savedBoards, board);
  localStorage.setItem(SAVED_KEY, JSON.stringify(state.savedBoards));
  renderSaved();
  toast("Board saved on this device.");
});
$("alertThreshold").addEventListener("input", (e) => setFlagThreshold(e.target.value, "alert-slider"));
$("saveAlertBtn").addEventListener("click", () => {
  state.alertPrefs = C.normalizeAlertPrefs({ enabled: $("alertEnabled").checked, threshold: state.alertPrefs.threshold });
  localStorage.setItem(ALERT_KEY, JSON.stringify(state.alertPrefs));
  renderAlerts();
  toast("Alert preference saved on this device. Nothing was sent.");
});

renderCost();
const startNiche = C.normalizeNiche(new URLSearchParams(location.search).get("niche")) || "clipping";
$("topicInput").value = startNiche;
run(startNiche);

/* quick-actions-beautify: active state follows tap and scroll position */
(function () {
  const tiles = [...document.querySelectorAll(".quickActions .qa")];
  if (!tiles.length) return;
  const setActive = (tile) => tiles.forEach((t) => {
    t.classList.toggle("isActive", t === tile);
    if (t === tile) t.setAttribute("aria-current", "true"); else t.removeAttribute("aria-current");
  });
  tiles.forEach((t) => t.addEventListener("click", () => setActive(t)));
  if ("IntersectionObserver" in window) {
    const byId = new Map(tiles.map((t) => [t.getAttribute("href").slice(1), t]));
    const spy = new IntersectionObserver((entries) => {
      entries.forEach((e) => { if (e.isIntersecting && byId.has(e.target.id)) setActive(byId.get(e.target.id)); });
    }, { rootMargin: "-30% 0px -55% 0px" });
    byId.forEach((tile, id) => { const s = document.getElementById(id); if (s) spy.observe(s); });
  }
})();

/* Super upgrade wiring: calibrate, baselines, hooks, swipe file. */
(function () {
  let markedWinners = new Set();
  let lastSignature = "";
  function download(name, text, type) {
    const blob = new Blob([text], { type });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function defaultWinners() {
    if (state.mode === "sample") {
      return state.ranked.filter((p) => p.outcomeViews && p.views && p.outcomeViews / p.views >= 3).map((p) => p.id);
    }
    return [];
  }
  function renderSuper() {
    if (!state.ranked.length) return;
    const signature = state.mode + "|" + state.ranked.map((p) => p.id).join(",");
    if (signature !== lastSignature) { lastSignature = signature; markedWinners = new Set(defaultWinners()); }
    $("superSource").textContent = state.mode === "imported" ? "Your imported data" : "Sample board";
    $("calibrateIntro").textContent = state.mode === "imported"
      ? "Tick the imported posts that actually broke out after posting. Calibration sweeps every score and reports precision, recall and F1 per flag line."
      : "Sample outcomes are invented, so the sample breakouts start ticked. Untick and retick to see the line move. This checks the maths, it is not live data.";
    $("calibrateMarks").innerHTML = state.ranked.slice(0, 10).map((p) =>
      '<label class="calMark"><input type="checkbox" data-winner="' + esc(p.id) + '"' + (markedWinners.has(p.id) ? " checked" : "") + "> "
      + esc(p.caption) + " <b>" + p.score.total + "/100</b></label>").join("");
    document.querySelectorAll("[data-winner]").forEach((box) => box.addEventListener("change", () => {
      if (box.checked) markedWinners.add(box.dataset.winner); else markedWinners.delete(box.dataset.winner);
      renderCalibrate();
    }));
    renderCalibrate();
    const base = C.creatorBaselines(state.ranked);
    $("baselineOut").innerHTML = "<p class=\"fineprint\">" + esc(base.note) + "</p>"
      + base.rows.slice(0, 6).map((r) => "<p><b>" + (r.ratio ? r.ratio + "x" : "no baseline") + "</b> " + esc(r.outlierClass)
        + " · " + esc(r.caption) + " <span class=\"fineprint\">(" + esc(r.creator) + ", " + C.formatCount(r.views)
        + " views against " + (r.baseline ? C.formatCount(r.baseline) : "no") + " baseline, " + esc(r.baselineSource) + ")</span></p>").join("");
    const hooks = C.hookLeaderboard(state.ranked);
    $("hookOut").innerHTML = hooks.slice(0, 6).map((h) => "<p><b>" + esc(h.hookType) + "</b> · avg " + h.avgScore
      + "/100 across " + h.posts + " post" + (h.posts === 1 ? "" : "s") + " · saves " + h.saveRatePct
      + "%, shares " + h.shareRatePct + "%, replies " + h.replyRatePct + "%<br><span class=\"fineprint\">Top: "
      + esc(h.topCaption) + "</span></p>").join("");
  }
  function renderCalibrate() {
    const cal = C.calibrateThreshold(state.ranked, [...markedWinners], state.alertPrefs.threshold);
    $("calibrateOut").innerHTML = "<p>" + esc(cal.verdict) + "</p>"
      + (cal.best && cal.winners ? "<p class=\"fineprint\">Best line " + cal.best.threshold + ": flags " + cal.best.flagged
        + ", catches " + cal.best.hits + " of " + cal.winners + " marked breakouts, precision " + cal.best.precision
        + "%, recall " + cal.best.recall + "%, F1 " + cal.best.f1 + ". Your line is " + cal.currentThreshold + ".</p>" : "");
    $("applyCalibrateBtn").disabled = !(cal.best && cal.winners);
    $("applyCalibrateBtn").dataset.threshold = cal.best ? cal.best.threshold : "";
  }
  $("applyCalibrateBtn").addEventListener("click", (e) => {
    const t = Number(e.currentTarget.dataset.threshold);
    if (!t) return;
    setFlagThreshold(t, "calibrate");
    renderSuper();
    toast("Flag line calibrated to " + t + ". Scores did not change.");
  });
  const label = () => state.mode === "imported" ? "your imported posts" : state.topic;
  $("swipeBtn").addEventListener("click", () => {
    download("loopbreak-swipe-file.md", C.swipeFileMarkdown(state.ranked, label()), "text/markdown");
    $("superMsg").textContent = "Swipe file downloaded. Top ten shapes, numbers and ratios included.";
  });
  $("boardCsvBtn").addEventListener("click", () => {
    download("loopbreak-board.csv", C.boardCsv(state.ranked), "text/csv");
    $("superMsg").textContent = "Board CSV downloaded with scores, bands and outlier ratios.";
  });
  $("swipeCopyBtn").addEventListener("click", () => copyText(C.swipeFileMarkdown(state.ranked, label()), "Swipe file copied."));
  const originalRenderBoard = renderBoard;
  renderBoard = function () { originalRenderBoard(); renderSuper(); };
  renderSuper();
})();
// Deep link: land on the super section when the link asks for it.
if (location.hash === "#super") setTimeout(() => { const el = document.getElementById("super"); if (el) { document.documentElement.style.scrollBehavior = "auto"; window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 70); } }, 1200);

// Super cycle 2 wiring: data quality, share kit, digest.
(function () {
  function renderSuper2() {
    if (!state.ranked.length || !$("qualityOut")) return;
    const q = C.dataQualityReport(state.ranked);
    $("qualityOut").innerHTML = '<p><span class="super2Score">' + q.score + '/100</span> data quality across '
      + q.rows + ' rows, ' + q.completeness + '% complete.</p><p>' + esc(q.verdict) + '</p>'
      + q.fixes.map((f) => '<div class="super2Row"><span>' + esc(f) + '</span></div>').join("")
      + '<p class="fineprint">' + esc(q.limit) + '</p>';
    const kit = C.shareKit(state.ranked, state.mode === "imported" ? "your imported" : state.topic);
    const digest = C.digestBuilder(state.ranked, state.alertPrefs.threshold);
    $("shareOut").innerHTML = '<p><b>' + digest.flagged + ' of ' + digest.total + '</b> posts cross the flag line at '
      + digest.threshold + '. Post draft is ' + kit.chars + ' characters.</p><pre class="fineprint" style="white-space:pre-wrap">'
      + esc(kit.post) + '</pre><p class="fineprint">' + esc(kit.note) + '</p>';
    $("shareCopyBtn").onclick = () => copyText(kit.post, "Post draft copied. Edit it before posting.");
    $("digestBtn").onclick = () => {
      const blob = new Blob([digest.text], { type: "text/markdown" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = "loopbreak-digest.md"; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      $("shareMsg").textContent = "Digest downloaded. Sample or imported rows only, limits inside.";
    };
  }
  const prevRenderBoard = renderBoard;
  renderBoard = function () { prevRenderBoard(); renderSuper2(); };
  renderSuper2();
})();
