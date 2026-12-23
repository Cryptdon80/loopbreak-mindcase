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

const state = { topic: "clipping", platform: "all", ranked: [], brief: null, callId: localStorage.getItem("loopbreak.call") || "" };
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));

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

function renderBoard() {
  const filtered = state.platform === "all" ? state.ranked : state.ranked.filter((p) => p.platform === state.platform);
  $("boardSub").textContent = `Sample board for "${state.topic}". Ranked by saves, shares and replies per view, plus outlier and freshness.`;
  $("board").innerHTML = filtered.length ? filtered.map((p, i) => `
    <article class="card${i === 0 ? " top" : ""}">
      <div class="score"><div><b>${p.score.total}</b><br><span>gold score</span></div></div>
      <div>
        <div class="meta"><span class="tag">${esc(p.score.label)}</span><span>${esc(C.PLATFORM_LABEL[p.platform])}</span><span>${esc(p.creator)}</span><span>${C.formatCount(p.followers)} followers</span><span>${p.score.ageHours}h old</span></div>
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
    <div class="briefGrid">${b.ideas.map((idea, i) => `<article><strong>Move ${i + 1}</strong><p>${esc(idea)}</p></article>`).join("")}</div>`;
}

function currentCall() { return state.ranked.find((p) => p.id === state.callId) || SAMPLE.map((p) => ({ ...p, score: C.scorePost(p) })).find((p) => p.id === state.callId); }

function renderCall() {
  const p = currentCall();
  if (!p) { $("callBody").innerHTML = ""; return; }
  $("callBody").innerHTML = `<strong>Your call:</strong> ${esc(p.caption)} <span class="tag">Gold score ${p.score.total}/100</span><br><span class="fineprint">Check back in seven days. If views at least triple, your call lands.</span>`;
  $("callStatus").textContent = "Call saved on this device. Share the card so friends can make their own call.";
}

function makeCall(id) {
  state.callId = id;
  localStorage.setItem("loopbreak.call", id);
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
  x.fillStyle = "#0b0e14"; x.fillRect(0, 0, 1080, 1350);
  x.fillStyle = "#f5c451"; x.font = "800 54px system-ui"; x.fillText("LOOPBREAK", 72, 120);
  x.fillStyle = "#f4f6fb"; x.font = "800 76px system-ui";
  wrap(x, "I found buried gold in " + state.topic + ".", 72, 260, 930, 88);
  x.fillStyle = "#a7b0c4"; x.font = "500 42px system-ui";
  wrap(x, p.caption, 72, 560, 930, 56);
  x.fillStyle = "#f5c451"; x.font = "900 190px system-ui"; x.fillText(String(p.score.total), 72, 980);
  x.fillStyle = "#f4f6fb"; x.font = "700 44px system-ui"; x.fillText("Buried Gold score / 100", 72, 1050);
  x.fillStyle = "#a7b0c4"; x.font = "500 38px system-ui";
  x.fillText(C.formatCount(p.views) + " views. " + C.formatCount(p.saves) + " saves. " + C.formatCount(p.shares) + " shares.", 72, 1130);
  x.fillText("My breakout call: it triples in seven days.", 72, 1200);
  const a = document.createElement("a");
  a.download = "loopbreak-card.png"; a.href = canvas.toDataURL("image/png"); a.click();
  toast("Share card downloaded.");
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

function renderCost() {
  const cost = C.sweepCost();
  $("costBody").innerHTML = `
    <table class="costTable"><thead><tr><th>Source</th><th>Rows capped</th><th>Per row</th><th>Cost</th></tr></thead>
    <tbody>${cost.lines.map((l) => `<tr><td>${esc(l.label)}</td><td>${l.count}</td><td>$${l.unit}</td><td>$${l.cost.toFixed(4)}</td></tr>`).join("")}</tbody></table>
    <p class="costTotal">One full sweep: <b>$${cost.total.toFixed(4)}</b>. The $20 credit grant covers about <b>${cost.sweepsPer20} cached topic boards</b> before any other funding.</p>`;
}

function run(topic) {
  state.topic = String(topic || "clipping").trim() || "clipping";
  state.ranked = C.rankPosts(C.filterByTopic(SAMPLE, state.topic));
  state.brief = C.patternBrief(state.ranked, state.topic);
  renderChips(); renderBoard(); renderBrief(); renderCall();
}

$("searchForm").addEventListener("submit", (e) => { e.preventDefault(); run($("topicInput").value); toast("Board rebuilt for " + state.topic + "."); });
$("platformFilter").addEventListener("change", (e) => { state.platform = e.target.value; renderBoard(); });
$("copyBriefBtn").addEventListener("click", () => {
  if (!state.brief) return;
  copyText("Loopbreak brief for " + state.topic + "\n" + state.brief.ideas.map((s, i) => (i + 1) + ". " + s).join("\n") + "\nWindow: " + state.brief.windowText, "Brief copied.");
});
$("copyShareBtn").addEventListener("click", () => { const p = currentCall() || state.ranked[0]; if (p) copyText(C.shareText(p, state.topic), "Share text copied."); });
$("shareCardBtn").addEventListener("click", downloadCard);

renderCost();
run("clipping");
