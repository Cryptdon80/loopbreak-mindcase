const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const read = (f) => fs.readFileSync(path.join(__dirname, "..", f), "utf8");

test("pages: dock icons own pages, single active preserved", () => {
  const html = read("index.html");
  const js = read("pages.js");
  const css = read("pages.css");
  assert.ok(html.includes("pages.css?v=pages20261225"));
  assert.ok(html.includes("pages.js?v=pages20261225"));
  assert.ok(html.indexOf("nav15.js") < html.indexOf("pages.js"), "dock builds before routing");
  for (const page of ["home", "import", "board", "brief", "saved", "call"]) {
    assert.ok(js.includes(page + ":"), page + " page defined");
  }
  for (const anchor of ["boardSection", "backtest", "super", "cost", "real", "proof"]) {
    assert.ok(js.includes(anchor), anchor + " routed");
  }
  assert.ok(js.includes('a.classList.toggle("active", on)'), "one active dock item");
  assert.ok(js.includes("page-hidden"), "other pages hidden");
  assert.ok(css.includes("display:none!important"));
  assert.ok(!js.includes("\u2014"), "no em dash");
});
