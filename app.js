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
function scoreRing(post) {
  const total = Math.max(0, Math.min(100, post.score.total));
  const c = 2 * Math.PI * 26;
  const off = (c * (1 - total / 100)).toFixed(1);
  return `<div class="scoreRing scoreRingInline" role="img" aria-label="Gold score ${total} out of 100">
    <svg viewBox="0 0 64 64" aria-hidden="true"><circle class="ringTrack" cx="32" cy="32" r="26"/><circle class="ringValue" cx="32" cy="32" r="26" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${off}"/></svg>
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
  if (component.key === "effort") return `Weighted effort ${exact(i.weightedEffort)} across ${exact(i.views)} views = ${i.effortRatePct}% effort rate`;
  if (component.key === "outlier") return `${exact(i.views)} views vs ${exact(i.creatorTypicalViews)} typical = ${i.outlier}x`;
  if (component.key === "velocity") return `${exact(i.saves + i.shares + i.comments)} effort actions in ${i.ageHours}h = ${i.velocityPerHour} per hour`;
  return `${exact(i.followers)} followers`;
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
      <span class="sampleTag">Sample source</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>
    </summary>
    <div class="traceBody">
      <p class="traceSource"><strong>Source:</strong> ${esc(b.source.label)}. Every input below is that sample post's own numbers, not live platform data.</p>
      ${rows}
      <p class="traceTotal">Components add to ${b.rawTotal}, rounded to <b>${b.total}/100</b>. ${esc(b.formula)}</p>
    </div>
  </details>`;
}

function renderBoard() {
  const filtered = state.platform === "all" ? state.ranked : state.ranked.filter((p) => p.platform === state.platform);
  $("boardSub").textContent = `Sample board for "${state.topic}", built for this niche. Ranked by saves, shares and replies per view, plus outlier and freshness. Views alone score zero. Open the score breakdown on any post to trace its weights, inputs, points and sample source.`;
  $("board").innerHTML = filtered.length ? filtered.map((p, i) => `
    <article class="card${i === 0 ? " top" : ""}">
      <div class="thumbWrap">${thumbImg(p, "postThumb", i === 0)}<span class="thumbPlatform">${esc(C.PLATFORM_LABEL[p.platform])}</span></div>
      <div class="cardBody">
        <div class="cardTopRow">
          <div class="creatorRow">${avatarImg(p, "creatorAvatar")}<span class="creatorName">${esc(p.creator)}</span><span>${C.formatCount(p.followers)} followers</span><span>${p.score.ageHours}h old</span></div>
          ${scoreRing(p)}
        </div>
        <div class="meta"><span class="tag">${esc(p.score.label)}</span><span class="sampleTag">Sample preview</span></div>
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
        <div class="cardActions">
          <button type="button" class="callBtn${state.callId === p.id ? " picked" : ""}" data-call="${p.id}">${state.callId === p.id ? "Your call" : "Call it"}</button>
          <button type="button" class="ghostBtn" data-copy="${p.id}">Copy share text</button>
        </div>
      </div>
      ${scoreTrace(p, i === 0)}
    </article>`).join("")
    : `<p class="fineprint">No sample posts on that platform for this topic yet. Try all platforms.</p>`;
  document.querySelectorAll("[data-call]").forEach((b) => b.addEventListener("click", () => makeCall(b.dataset.call)));
  document.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", () => copyShare(b.dataset.copy)));
}

function renderBrief() {
  const b = state.brief;
  if (!b) { $("briefBody").innerHTML = ""; return; }
  $("briefBody").innerHTML = `
    <div class="meta" style="margin-bottom:12px">
      <span class="tag">Winning hook: ${esc(b.hookType)}</span>
      <span>Platforms: ${esc(b.platforms.join(", "))}</span>
      <span>Post window: ${esc(b.windowText)}</span>
      <span>Tags: ${esc(b.tags.join(" "))}</span>
    </div>
    <div class="briefThumbs">${state.ranked.slice(0, 3).map((p) => `<figure>${thumbImg(p, "briefThumb")}<figcaption>${avatarImg(p, "miniAvatar")}<span>${esc(p.creator)}</span><b>${p.score.total} gold</b></figcaption></figure>`).join("")}</div>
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
  $("callBody").innerHTML = `<div class="callPick">${thumbImg(p, "callThumb")}<div><strong>Your call:</strong> ${esc(p.caption)} <span class="tag">Gold score ${p.score.total}/100</span><div class="creatorRow">${avatarImg(p, "creatorAvatar")}<span class="creatorName">${esc(p.creator || "")}</span></div><span class="fineprint">Check back in seven days. If views at least triple, your call lands.</span></div></div>`;
  $("callStatus").textContent = "Call saved on this device. Share the card so friends can make their own call.";
}

function makeCall(id) {
  state.callId = id;
  const picked = state.ranked.find((p) => p.id === id);
  state.callPost = picked ? { id: picked.id, caption: picked.caption, platform: picked.platform, creator: picked.creator, views: picked.views, saves: picked.saves, shares: picked.shares, score: picked.score } : null;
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
  if (p) copyText(C.shareText(p, state.topic), "Share text copied.");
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
  img.src = "assets/thumbs/" + mediaFor(p)[0] + ".jpg";
  function paint() {
  x.fillStyle = "#047857"; x.font = "800 54px system-ui"; x.fillText("LOOPBREAK", 72, 120);
  x.fillStyle = "#0c1f18"; x.font = "800 76px system-ui";
  wrap(x, "I found buried gold in " + state.topic + ".", 72, 660, 930, 88);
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
        <p class="fineprint">Saved ${esc(new Date(b.savedAt).toLocaleString())} on this device. Top gold score ${b.topScore}/100. ${esc(b.topCaption || "")}</p>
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

function renderAlerts() {
  const prefs = state.alertPrefs;
  $("alertEnabled").checked = prefs.enabled;
  $("alertThreshold").value = prefs.threshold;
  $("alertThresholdOut").textContent = prefs.threshold;
  const matches = C.alertMatches(state.ranked, prefs);
  $("alertStatus").textContent = prefs.enabled
    ? "Local alerts on, threshold " + prefs.threshold + ". Stored on this device only. No email, push or message is sent."
    : "Local alerts off. Stored on this device only. No email, push or message is sent.";
  $("alertMatches").innerHTML = prefs.enabled
    ? (matches.length
      ? `<p class="alertHit">Local alert check for "${esc(state.topic)}": ${matches.length} sample post${matches.length === 1 ? "" : "s"} at or above ${prefs.threshold}. Nothing was sent.</p>`
        + matches.slice(0, 3).map((p) => `<p class="alertRow">${thumbImg(p, "alertThumb")}${avatarImg(p, "miniAvatar")}<span><b>${p.score.total}/100</b> ${esc(p.caption)}</span></p>`).join("")
      : `<p class="fineprint">Local alert check for "${esc(state.topic)}": no sample posts at or above ${prefs.threshold} on this board. Nothing was sent.</p>`)
    : "";
}

function renderBacktest() {
  const bt = state.backtest;
  if (!bt || !bt.total) { $("backtestBody").innerHTML = `<p class="fineprint">No sample outcomes for this board yet.</p>`; return; }
  const flaggedRows = bt.rows.filter((r) => r.flagged);
  $("backtestBody").innerHTML = `
    <div class="statGrid">
      <article><strong>${bt.flagged} of ${bt.total}</strong><span>sample posts flagged at ${bt.threshold}+</span></article>
      <article><strong>${bt.flaggedHitRate}%</strong><span>of flagged sample posts at least tripled</span></article>
      <article><strong>${bt.overallHitRate}%</strong><span>of all sample posts at least tripled</span></article>
      <article><strong>${bt.viewsOnlyHitRate}%</strong><span>hit rate picking the same count by views alone</span></article>
    </div>
    <p class="fineprint">Sample backtest on invented outcomes for "${esc(state.topic)}". It caught ${bt.flaggedHits} of ${bt.hits} sample breakouts (${bt.recall}% recall). This checks the scoring shape on made up history. It is not live data and not a prediction.</p>
    <div class="backtestRows">${flaggedRows.map((r) => `
      <article class="backtestRow">
        ${thumbImg(r, "backtestThumb")}
        <span class="tag">${r.score}/100</span>
        <span>${esc(r.caption)}</span>
        <span class="fineprint">${C.formatCount(r.views)} to ${C.formatCount(r.outcomeViews)} sample views, ${r.multiplier}x, ${r.hit ? "hit" : "miss"}</span>
      </article>`).join("")}</div>`;
}

function renderCost() {
  const cost = C.sweepCost();
  $("costBody").innerHTML = `
    <table class="costTable"><thead><tr><th>Source</th><th>Rows capped</th><th>Per row</th><th>Cost</th></tr></thead>
    <tbody>${cost.lines.map((l) => `<tr><td>${esc(l.label)}</td><td>${l.count}</td><td>$${l.unit}</td><td>$${l.cost.toFixed(4)}</td></tr>`).join("")}</tbody></table>
    <p class="costTotal">One full sweep: <b>$${cost.total.toFixed(4)}</b>. The $20 credit grant covers about <b>${cost.sweepsPer20} cached topic boards</b> before any other funding.</p>`;
}

function run(topic) {
  state.topic = C.normalizeNiche(topic) || "clipping";
  state.ranked = C.rankPosts(C.boardForNiche(state.topic, SAMPLE, now));
  state.brief = C.patternBrief(state.ranked, state.topic);
  state.backtest = C.backtestSample(state.ranked, now);
  renderChips(); renderBoard(); renderBrief(); renderSaved(); renderAlerts(); renderCall(); renderBacktest();
}

$("searchForm").addEventListener("submit", (e) => { e.preventDefault(); run($("topicInput").value); toast("Board rebuilt for " + state.topic + "."); });
$("platformFilter").addEventListener("change", (e) => { state.platform = e.target.value; renderBoard(); });
$("copyBriefBtn").addEventListener("click", () => {
  if (!state.brief) return;
  copyText("Loopbreak brief for " + state.topic + "\n" + state.brief.ideas.map((s, i) => (i + 1) + ". " + s).join("\n") + "\nWindow: " + state.brief.windowText, "Brief copied.");
});
$("copyShareBtn").addEventListener("click", () => { const p = currentCall() || state.ranked[0]; if (p) copyText(C.shareText(p, state.topic), "Share text copied."); });
$("shareCardBtn").addEventListener("click", downloadCard);

$("saveBoardBtn").addEventListener("click", () => {
  const board = C.makeSavedBoard(state.topic, state.ranked, state.brief, Date.now());
  state.savedBoards = C.upsertSavedBoard(state.savedBoards, board);
  localStorage.setItem(SAVED_KEY, JSON.stringify(state.savedBoards));
  renderSaved();
  toast("Board saved on this device.");
});
$("alertThreshold").addEventListener("input", (e) => { $("alertThresholdOut").textContent = e.target.value; });
$("saveAlertBtn").addEventListener("click", () => {
  state.alertPrefs = C.normalizeAlertPrefs({ enabled: $("alertEnabled").checked, threshold: Number($("alertThreshold").value) });
  localStorage.setItem(ALERT_KEY, JSON.stringify(state.alertPrefs));
  renderAlerts();
  toast("Alert preference saved on this device. Nothing was sent.");
});

renderCost();
const startNiche = C.normalizeNiche(new URLSearchParams(location.search).get("niche")) || "clipping";
$("topicInput").value = startNiche;
run(startNiche);
