/* Loopbreak dock own pages 2026-12-25.
   DoN: nav icons should have different pages and not all on one page.
   The bottom floating dock, theme switch and single active dock item
   stay exactly as approved in the dock fix. Each dock icon now opens
   only its page: Home, Import, Board, Brief, Saved, Your call.
   Menu links for Formula, Calibrate, Cost, What's real and Proof open
   the Your call page and land on that section. Legacy section hashes
   still route to the right page. */
(function () {
  "use strict";
  var PAGES = {
    home: ["hero", "tools-1224", "marquee", "quickActions", "stats"],
    import: ["import"],
    board: ["boardSection"],
    brief: ["brief"],
    saved: ["saved"],
    call: ["call", "backtest", "super", "cost", "real", "proof"]
  };
  var ANCHOR_PAGE = {
    top: "home", hero: "home", "tools-1224": "home", marquee: "home", quickActions: "home", stats: "home",
    import: "import", boardSection: "board", brief: "brief",
    saved: "saved", call: "call", backtest: "call", super: "call",
    cost: "call", real: "call", proof: "call"
  };
  /* Dock href for each page, used for the single active dock item. */
  var PAGE_DOCK = {
    home: "#top", import: "#import", board: "#boardSection",
    brief: "#brief", saved: "#saved", call: "#call"
  };
  var current = "";
  function sections() {
    return Array.prototype.slice.call(document.querySelectorAll("main > section, main > .marquee, main > .quickActions"));
  }
  function sectionKey(sec) {
    if (sec.id) return sec.id;
    if (sec.classList.contains("hero")) return "hero";
    if (sec.classList.contains("stats")) return "stats";
    if (sec.classList.contains("marquee")) return "marquee";
    if (sec.classList.contains("quickActions")) return "quickActions";
    return "";
  }
  function closeMenu() {
    document.body.classList.remove("menuOpen");
    var btn = document.getElementById("menuBtn");
    var menu = document.getElementById("siteMenu");
    var backdrop = document.getElementById("menuBackdrop");
    if (btn) {
      btn.setAttribute("aria-expanded", "false");
      btn.setAttribute("aria-label", "Open menu");
    }
    if (menu) menu.setAttribute("aria-hidden", "true");
    if (backdrop) backdrop.hidden = true;
  }
  function setDockActive(page) {
    var want = PAGE_DOCK[page];
    document.querySelectorAll(".n15-links a").forEach(function (a) {
      var on = a.getAttribute("href") === want;
      a.classList.toggle("active", on);
      if (on) a.setAttribute("aria-current", "true");
      else a.removeAttribute("aria-current");
    });
    /* Quick action tiles on Home follow the same page, one active. */
    document.querySelectorAll(".quickActions .qa").forEach(function (t) {
      var on = ANCHOR_PAGE[(t.getAttribute("href") || "").slice(1)] === page;
      t.classList.toggle("isActive", on);
      if (on) t.setAttribute("aria-current", "true");
      else t.removeAttribute("aria-current");
    });
  }
  function show(page, anchor, push) {
    if (!PAGES[page]) page = "home";
    current = page;
    var keep = {};
    PAGES[page].forEach(function (k) { keep[k] = true; });
    sections().forEach(function (sec) {
      var key = sectionKey(sec);
      sec.classList.toggle("page-hidden", !keep[key]);
      sec.setAttribute("data-page", ANCHOR_PAGE[key] || "");
    });
    document.body.setAttribute("data-loop-page", page);
    setDockActive(page);
    closeMenu();
    if (push) {
      var hash = "#/" + page + (anchor && anchor !== PAGE_DOCK[page].slice(1) ? "/" + anchor : "");
      try { history.pushState(null, "", hash); } catch (e) {}
    }
    var target = anchor && anchor !== "top" ? document.getElementById(anchor) : null;
    if (target && PAGES[page].indexOf(anchor) > 0) {
      var y = target.getBoundingClientRect().top + window.scrollY - 84;
      window.scrollTo({ top: Math.max(0, y), behavior: "instant" });
    } else {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }
  function routeFromHash(push) {
    var hash = location.hash || "";
    if (hash.indexOf("#/") === 0) {
      var parts = hash.slice(2).split("/");
      var page = parts[0] || "home";
      var anchor = parts[1] || "";
      if (PAGES[page]) { show(page, anchor, push); return true; }
    }
    var id = hash.slice(1);
    if (id && ANCHOR_PAGE[id]) { show(ANCHOR_PAGE[id], id, push); return true; }
    show("home", "", push);
    return true;
  }
  /* Capture phase: page routing wins over the dock scroll handler, the
     menu jump handler and audit-fix, so nothing scrolls to a hidden
     section. Blur after tap keeps the dock single-shadow fix intact. */
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a) return;
    var href = a.getAttribute("href");
    if (href.indexOf("#/") === 0) {
      e.preventDefault(); e.stopPropagation();
      var parts = href.slice(2).split("/");
      show(parts[0], parts[1] || "", true);
      if (e.detail) a.blur();
      return;
    }
    var id = href.slice(1);
    if (!ANCHOR_PAGE[id]) return;
    e.preventDefault(); e.stopPropagation();
    show(ANCHOR_PAGE[id], id, true);
    if (e.detail) a.blur();
  }, true);
  /* Flows that finish on the board open the Board page. */
  document.addEventListener("submit", function (e) {
    if (e.target && (e.target.id === "searchForm" || e.target.id === "menuSearchForm")) {
      setTimeout(function () { show("board", "boardSection", true); }, 0);
    }
  });
  document.addEventListener("click", function (e) {
    var chip = e.target.closest && e.target.closest("#chips button, #chips .chip");
    var load = e.target.closest && e.target.closest("[data-load-board]");
    if (chip || load) setTimeout(function () { show("board", "boardSection", true); }, 0);
  });
  var importResult = document.getElementById("importResult");
  if (importResult && "MutationObserver" in window) {
    new MutationObserver(function () {
      if (importResult.querySelector(".importOk")) show("board", "boardSection", true);
    }).observe(importResult, { childList: true, subtree: true });
  }
  window.addEventListener("hashchange", function () { routeFromHash(false); });
  window.addEventListener("popstate", function () { routeFromHash(false); });
  window.__loopPages = { show: show, current: function () { return current; }, PAGES: PAGES };
  routeFromHash(false);
})();
