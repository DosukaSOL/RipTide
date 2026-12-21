// End-to-end checks for the RipTide Tools shell and classic Studio.
// Run after `npm run build`:  node scripts/e2e-tools.mjs [--chrome /path/to/chrome] [--shots dir]
import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { extname, join, normalize, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { chromium } from "playwright";

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".json": "application/json", ".ttf": "font/ttf", ".otf": "font/otf", ".txt": "text/plain; charset=utf-8", ".webmanifest": "application/manifest+json" };
/** Serves a built copy of the app on localhost only. */
async function serveDir(dir) {
  const root = resolve(dir);
  const server = createServer(async (req, res) => {
    const p = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
    const f = join(root, p || "index.html");
    if (!f.startsWith(root + sep) && f !== root) return res.writeHead(403).end();
    try {
      res.writeHead(200, { "content-type": types[extname(f)] ?? "application/octet-stream" }).end(await readFile(f));
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  return { server, url: `http://127.0.0.1:${server.address().port}` };
}
const main = await serveDir("apps/studio/dist");
const server = main.server;
const base = main.url;
const arg = (n) => {
  const i = process.argv.indexOf(n);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const shots = arg("--shots");
if (shots) await mkdir(shots, { recursive: true });
const browser = await chromium.launch(arg("--chrome") ? { executablePath: arg("--chrome") } : {});

let passed = 0;
const failures = [];
const only = arg("--only");
async function check(name, fn) {
  if (only && !name.toLowerCase().includes(only.toLowerCase())) return;
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failures.push(name);
    console.log(`  ✗ ${name}\n    ${String(e.message ?? e).split("\n").slice(0, 4).join("\n    ")}`);
  }
}

async function fresh(viewport = { width: 1920, height: 1080 }, dpr = 1, extra = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: dpr, ...extra });
  const page = await ctx.newPage();
  const errors = [];
  const watch = (p) => {
    p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    p.on("pageerror", (e) => errors.push(String(e)));
    p.on("response", (r) => r.status() >= 400 && errors.push(`${r.status()} ${new URL(r.url()).pathname}`));
    p.on("requestfailed", (r) => errors.push(`failed ${new URL(r.url()).pathname}`));
  };
  watch(page);
  ctx.on("page", watch);
  return { ctx, page, errors };
}
const tools = (hash) => `${base}/?shell=tools&splash=0#/${hash}`;

// A realistic PresentMon capture: steady 120 fps with a few stutters.
const fixture = join(tmpdir(), `riptide-presentmon-${process.pid}.csv`);
{
  const rows = ["Application,ProcessID,SwapChainAddress,Runtime,SyncInterval,PresentFlags,Dropped,TimeInSeconds,MsBetweenPresents"];
  let t = 0;
  for (let i = 0; i < 3600; i++) {
    const ms = i % 400 === 0 ? 33.4 : 8.33 + ((i * 7) % 5) * 0.1;
    t += ms / 1000;
    rows.push(`GTA5.exe,4242,0x1,DXGI,0,0,0,${t.toFixed(5)},${ms.toFixed(3)}`);
  }
  await writeFile(fixture, rows.join("\n"));
}

console.log("\nClassic Studio");
await check("classic Studio is still the default and works", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(`${base}/?splash=0#/economy`);
  await page.waitForSelector(".shell .nav");
  assert.equal(await page.locator(".rt-root").count(), 0, "new shell must not load without the flag");
  await page.getByRole("heading", { name: "Economy" }).waitFor();
  await page.click('a[data-id="rules"]');
  await page.getByRole("heading", { name: "Rulebook" }).waitFor();
  assert.ok(await page.locator(".try-tools").isVisible(), "preview link offered");
  assert.deepEqual(errors, []);
  await ctx.close();
});

console.log("\nShell, flag and routing");
await check("?shell=tools turns the shell on and remembers it", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(tools("home"));
  await page.waitForSelector(".rt-root .rt-nav");
  await page.goto(`${base}/?splash=0#/home`);
  await page.waitForSelector(".rt-root");
  await page.goto(`${base}/?shell=classic&splash=0#/overview`);
  await page.waitForSelector(".shell .nav");
  assert.equal(await page.locator(".rt-root").count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("every module opens from the sidebar without errors", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(tools("home"));
  for (const id of ["today", "journal", "garage", "studio", "vicelab", "heist", "map", "workspaces", "roadmap", "settings", "help", "home"]) {
    await page.click(`.rt-navitem[data-tool="${id}"]`);
    await page.waitForSelector(`section[data-module="${id}"]:not([hidden])`);
    assert.equal(await page.locator(`.rt-navitem[data-tool="${id}"]`).getAttribute("aria-current"), "page");
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("old Studio links move under #/studio and Studio keeps its section", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(`${base}/?shell=tools&splash=0#/economy`);
  await page.waitForFunction(() => location.hash === "#/studio/economy");
  await page.getByRole("heading", { name: "Economy" }).waitFor();
  await page.click('.rt-navitem[data-tool="map"]');
  await page.click('.rt-navitem[data-tool="studio"]');
  await page.getByRole("heading", { name: "Economy" }).waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("tools stay mounted and keep state while another tool is used", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(tools("heist"));
  await page.getByRole("button", { name: "Create plan" }).click();
  await page.fill("#rt-plan-notes", "Meet at the pier at 9");
  await page.click('.rt-navitem[data-tool="vicelab"]');
  assert.equal(await page.locator('section[data-module="heist"]').count(), 1, "Heist Ops still mounted");
  assert.equal(await page.locator('section[data-module="vicelab"]:not([hidden])').count(), 1);
  await page.click('.rt-navitem[data-tool="home"]');
  await page.getByText("2 active").waitFor();
  await page.click('.rt-navitem[data-tool="heist"]');
  assert.equal(await page.inputValue("#rt-plan-notes"), "Meet at the pier at 9");
  await page.reload();
  await page.waitForSelector("#rt-plan-notes");
  assert.equal(await page.inputValue("#rt-plan-notes"), "Meet at the pier at 9", "persisted");
  assert.deepEqual(errors, []);
  await ctx.close();
});

console.log("\nViceLab");
await check("imports a PresentMon capture and computes real stats", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(tools("vicelab"));
  assert.ok(await page.getByRole("button", { name: "Start benchmark" }).isDisabled(), "needs a game first");
  await page.getByLabel("Game").selectOption("gtav");
  await page.getByRole("button", { name: "Import a capture" }).click();
  await page.locator('input[type="file"]').first().setInputFiles(fixture);
  await page.locator(".rt-chart svg").waitFor();
  const avg = Number(await page.locator(".rt-stat-v").first().innerText());
  assert.ok(avg > 110 && avg < 125, `average fps ${avg}`);
  await page.getByRole("tab", { name: "History" }).click();
  await page.getByRole("cell", { name: /Grand Theft Auto V/ }).waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("rejects a file that isn't a capture with a readable message", async () => {
  const { ctx, page } = await fresh();
  await page.goto(tools("vicelab"));
  await page.getByLabel("Game").selectOption("gtav");
  await page.getByRole("button", { name: "Import a capture" }).click();
  const bad = join(tmpdir(), `riptide-bad-${process.pid}.csv`);
  await writeFile(bad, "hello,world\n1,2");
  await page.locator('input[type="file"]').first().setInputFiles(bad);
  await page.getByRole("alert").filter({ hasText: /usable frames|couldn't/ }).waitFor();
  await ctx.close();
});

await check("start benchmark runs an honest timed session", async () => {
  const { ctx, page } = await fresh();
  await page.clock.install();
  await page.goto(tools("vicelab"));
  await page.getByLabel("Game").selectOption("rdr2");
  await page.getByRole("button", { name: "Start benchmark" }).click();
  await page.getByText(/This is only a timer\. RipTide doesn't record the game/).waitFor();
  assert.equal(await page.locator(".rt-timer").innerText(), "1:00");
  // The countdown follows the clock, not the number of timer ticks: jumping 25 s ahead (as after
  // a background tab or sleep) shows 0:35 straight away.
  await page.clock.fastForward(25_000);
  await page.waitForFunction(() => document.querySelector(".rt-timer")?.textContent === "0:35");
  await page.getByRole("button", { name: "I'm done" }).click();
  await page.getByRole("heading", { name: "Import your capture" }).waitFor();
  await ctx.close();
});

console.log("\nInteractive Map");
const placesJson = JSON.parse(await readFile("apps/studio/dist/map/leonida/places.json", "utf8"));
const safehouse = placesJson.places.find((p) => p[0] === "L16");
const stageCentre = async (page) => {
  const b = await page.locator(".rt-map-stage").boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

await check("official map loads tiles, places and credits with no failed requests", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(tools("map"));
  await page.locator(".rt-tiles image").first().waitFor({ state: "attached" });
  await page.getByText(new RegExp(`${placesJson.places.length.toLocaleString("en-US")} places shown`)).waitFor();
  assert.ok((await page.locator(".rt-marker").count()) >= placesJson.places.length);
  await page.locator(".rt-map-credit").getByText(/Rockstar Games/).waitFor();
  assert.equal(await page.locator('.rt-map-credit a[href="https://map.gtadb.org"]').getAttribute("rel"), "noopener noreferrer");
  // Zoom all the way in and pan around: every tile requested must exist.
  const c = await stageCentre(page);
  await page.mouse.move(c.x, c.y);
  for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -400);
  for (const [dx, dy] of [[300, 0], [0, 300], [-600, 0], [0, -600]]) {
    await page.mouse.move(c.x, c.y);
    await page.mouse.down();
    await page.mouse.move(c.x + dx, c.y + dy, { steps: 5 });
    await page.mouse.up();
  }
  await page.waitForTimeout(500);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("search finds a place and the map centres exactly on its marker", async () => {
  const { ctx, page, errors } = await fresh({ width: 1920, height: 1080 }, 1, { reducedMotion: "reduce" });
  await page.goto(tools("map"));
  await page.getByText(/places shown/).waitFor();
  await page.fill("#rt-map-q", "y vice");
  await page.getByRole("option", { name: /Y Vice City.*Safehouse/ }).click();
  await page.getByRole("heading", { name: "Y Vice City" }).waitFor();
  await page.getByText(safehouse[8]).waitFor(); // real-world inspiration
  await page.getByText("You can go in").waitFor();
  await page.waitForTimeout(300);
  const m = await page.locator(".rt-selected circle").nth(1).boundingBox();
  const c = await stageCentre(page);
  assert.ok(Math.abs(m.x + m.width / 2 - c.x) < 2 && Math.abs(m.y + m.height / 2 - c.y) < 2, "marker is drawn where the projection says");
  await page.locator(".rt-place-pos").getByText(`X ${Math.round(safehouse[5]).toLocaleString("en-US")} · Y ${Math.round(safehouse[6]).toLocaleString("en-US")}`).waitFor();
  await page.fill("#rt-map-q", "qqqqzzzz");
  await page.getByText("Nothing matches these filters.").waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("found tracking, hide found and separate playthroughs", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(tools("map"));
  await page.getByText(/places shown/).waitFor();
  await page.fill("#rt-map-q", "Y Vice City");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Mark as found" }).click();
  await page.locator(".rt-progress-head").getByText(/^1$/).waitFor();
  await page.locator(".rt-cat", { hasText: "Safehouses" }).getByText(/^1\/\d+$/).waitFor();
  await page.fill("#rt-map-q", "");
  await page.getByLabel("Hide found").check();
  await page.getByText(new RegExp(`${(placesJson.places.length - 1).toLocaleString("en-US")} places shown`)).waitFor();
  await page.getByRole("button", { name: "New", exact: true }).click();
  await page.fill("#rt-prof-name", "Second run");
  await page.keyboard.press("Enter");
  await page.locator(".rt-progress-head").getByText(/^0$/).waitFor();
  await page.selectOption("#rt-prof", { label: "Main playthrough" });
  await page.locator(".rt-progress-head").getByText(/^1$/).waitFor();
  await page.reload();
  await page.locator(".rt-progress-head").getByText(/^1$/).waitFor();
  await page.locator(".rt-map-stage").focus();
  await page.keyboard.press("n");
  await page.locator(".rt-place-title").waitFor();
  assert.notEqual(await page.locator(".rt-place-title").innerText(), "Y Vice City", "next unfound skips found places");
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("map art switched off: grid instead, same places, progress and markers", async () => {
  const { ctx, page, errors } = await fresh();
  const jpgs = [];
  page.on("request", (r) => r.url().endsWith(".jpg") && jpgs.push(r.url()));
  await page.goto(tools("map"));
  await page.locator(".rt-tiles image").first().waitFor({ state: "attached" });
  await page.fill("#rt-map-q", "Y Vice City");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Mark as found" }).click();
  await page.locator(".rt-progress-head").getByText(/^1$/).waitFor();
  await page.fill("#rt-map-q", "");
  await page.waitForTimeout(500);
  await page.goto(tools("settings"));
  await page.selectOption("#rt-basemap", "schematic");
  await page.goto(tools("map"));
  await page.locator('.rt-map-stage[data-basemap="schematic"] .rt-grid').waitFor({ state: "attached" });
  jpgs.length = 0;
  assert.equal(await page.locator(".rt-tiles image").count(), 0, "no map art drawn");
  await page.getByText(new RegExp(`${placesJson.places.length.toLocaleString("en-US")} places shown`)).waitFor();
  assert.ok((await page.locator(".rt-marker").count()) >= placesJson.places.length);
  await page.locator(".rt-progress-head").getByText(/^1$/).waitFor();
  await page.locator(".rt-map-badges").getByText("Schematic grid").waitFor();
  assert.equal(await page.locator(".rt-map-credit").getByText(/Rockstar/).count(), 0, "no map art credit without map art");
  await page.locator(".rt-map-credit").getByText(/Places/).waitFor();
  // Zoom and pan: still no map art requested.
  const c = await stageCentre(page);
  await page.mouse.move(c.x, c.y);
  for (let i = 0; i < 8; i++) await page.mouse.wheel(0, -400);
  await page.waitForTimeout(300);
  assert.deepEqual(jpgs, []);
  await page.locator(".rt-grid-labels span").first().waitFor();
  // A marker placed on the grid is at the same coordinates on the map art.
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem("riptide.map.v2") ?? "{}"));
  await page.getByRole("button", { name: "Add a personal marker" }).click();
  await page.mouse.click(c.x + 37, c.y + 23);
  await page.waitForFunction(() => (JSON.parse(localStorage.getItem("riptide.map.v2") ?? "{}").markers ?? []).length > 0);
  const before = (await stored()).markers.at(-1);
  await page.goto(tools("settings"));
  await page.selectOption("#rt-basemap", "official");
  await page.goto(tools("map"));
  await page.locator(".rt-tiles image").first().waitFor({ state: "attached" });
  await page.locator(".rt-progress-head").getByText(/^1$/).waitFor();
  const after = (await stored()).markers.at(-1);
  assert.deepEqual([after.id, after.x, after.y], [before.id, before.x, before.y]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("map as a list: same places, select one, back to the map", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(tools("map"));
  await page.getByText(/places shown/).waitFor();
  await page.getByRole("button", { name: "Show as list" }).click();
  const rows = page.locator(".rt-map-listrow");
  await rows.first().waitFor();
  assert.equal(await rows.count(), 400);
  await page.getByText(`Showing the first 400 of ${placesJson.places.length}.`, { exact: false }).waitFor();
  await page.fill("#rt-map-q", "Y Vice City");
  await page.waitForFunction(() => document.querySelectorAll(".rt-map-listrow").length < 400);
  await page.fill("#rt-map-q", "");
  await page.locator(".rt-map-listrow", { hasText: "Albany Hotel" }).click();
  await page.locator(".rt-place-title", { hasText: "Albany Hotel" }).waitFor();
  await page.getByRole("button", { name: "Show map" }).click();
  assert.equal(await page.locator(".rt-map-list").count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("your own map image: stays on the device, lines up with places, survives a reload, can be removed", async () => {
  const { ctx, page, errors } = await fresh();
  const outside = [];
  page.on("request", (r) => !r.url().startsWith(base) && !r.url().startsWith("blob:") && !r.url().startsWith("data:") && outside.push(r.url()));
  await page.goto(tools("settings"));
  const input = page.locator('.rt-mapimg input[type="file"]');
  // Anything that isn't a real PNG, JPEG or WebP is refused, whatever its name.
  await input.setInputFiles({ name: "map.png", mimeType: "image/png", buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>') });
  await page.getByText("That isn't a PNG, JPEG or WebP image.").waitFor();
  const png = await page.evaluate(async () => {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 1024;
    const g = c.getContext("2d");
    g.fillStyle = "#335";
    g.fillRect(0, 0, 1024, 1024);
    g.fillStyle = "#fc6";
    g.fillRect(500, 300, 200, 200);
    return c.toDataURL("image/png").split(",")[1];
  });
  await input.setInputFiles({ name: "my-map.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
  await page.getByText(/Using my-map\.png \(1024 × 1024\)/).waitFor();
  assert.equal(await page.inputValue("#rt-basemap"), "custom");
  // Line it up with three places.
  for (const [name, x, y] of [["Y Vice City", 0.62, 0.4], ["Albany Hotel", 0.62, 0.37], ["Vice Beach Marina", 0.58, 0.52]]) {
    await page.fill("#rt-mi-q", name);
    await page.locator(".rt-mapimg-results button", { hasText: name }).first().click();
    const img = page.locator(".rt-mapimg-canvas img");
    const box = await img.boundingBox();
    await img.click({ position: { x: box.width * x, y: box.height * y } });
  }
  await page.locator(".rt-fit").waitFor();
  assert.equal(await page.locator(".rt-mapimg-pin").count(), 3);
  await page.goto(tools("map"));
  const own = page.locator(".rt-own-map");
  await own.waitFor({ state: "attached" });
  assert.match(await own.getAttribute("href"), /^blob:/);
  assert.equal(await page.locator(".rt-tiles image").count(), 0);
  await page.locator(".rt-map-badges").getByText("Your map image").waitFor();
  assert.equal(await page.locator(".rt-map-credit").getByText(/Rockstar/).count(), 0);
  // Still there after a reload: it's stored on this device.
  await page.reload();
  await page.locator(".rt-own-map").waitFor({ state: "attached" });
  await page.goto(tools("settings"));
  await page.locator(".rt-mapimg").getByRole("button", { name: "Remove", exact: true }).click();
  await page.getByText("Image removed from this device.").waitFor();
  await page.goto(tools("map"));
  await page.locator(".rt-tiles image").first().waitFor({ state: "attached" });
  assert.equal(await page.locator(".rt-own-map").count(), 0);
  assert.deepEqual(outside, [], "nothing leaves the device");
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("a build without map art works and never asks for it", async () => {
  const out = join(tmpdir(), `riptide-noart-${process.pid}`);
  execFileSync(process.execPath, ["scripts/build-studio.mjs"], { env: { ...process.env, RIPTIDE_MAP_ART: "off", RIPTIDE_STUDIO_OUT: out }, stdio: "ignore" });
  const noart = await serveDir(out);
  try {
    const { ctx, page, errors } = await fresh();
    const asked = [];
    page.on("request", (r) => /\/map\/leonida\/(manifest\.json|\d+\/)/.test(r.url()) && asked.push(r.url()));
    await page.goto(`${noart.url}/?shell=tools&splash=0#/map`);
    await page.locator('.rt-map-stage[data-basemap="schematic"] .rt-grid').waitFor({ state: "attached" });
    await page.getByText(new RegExp(`${placesJson.places.length.toLocaleString("en-US")} places shown`)).waitFor();
    assert.equal(await page.locator(".rt-banner, [role=alert]").count(), 0, "no error banner");
    await page.goto(`${noart.url}/?shell=tools&splash=0#/settings`);
    assert.deepEqual(await page.locator("#rt-basemap option").evaluateAll((o) => o.map((x) => x.value)), ["custom", "schematic"], "no map art to choose");
    await page.goto(`${noart.url}/?shell=tools&splash=0#/help`);
    await page.locator(".rt-credits").getByText(/doesn't include map art/).waitFor();
    await page.getByRole("button", { name: "Show licences" }).click();
    await page.locator(".rt-licenses").getByText(/react-dom/).first().waitFor();
    assert.deepEqual(asked, []);
    assert.deepEqual(errors, []);
    await ctx.close();
  } finally {
    noart.server.close();
  }
});

await check("personal marker, categories and pop-out keep their state", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(tools("map"));
  await page.getByText(/places shown/).waitFor();
  await page.getByRole("button", { name: "Add a personal marker" }).click();
  const c = await stageCentre(page);
  await page.mouse.click(c.x + 40, c.y + 30);
  await page.locator("#rt-mk-t").waitFor();
  await page.fill("#rt-mk-t", "Hideout");
  await page.selectOption("#rt-mk-c", "collectibles");
  await page.locator(".rt-cat", { hasText: "Collectibles" }).getByText("0/1").waitFor();
  await page.getByRole("button", { name: "Mark as found" }).click();
  await page.locator(".rt-cat", { hasText: "Collectibles" }).getByText("1/1").waitFor();
  await page.locator(".rt-cat", { hasText: "My markers" }).getByText("1").waitFor();
  await page.locator(".rt-cat", { hasText: "Landmarks" }).locator("input").uncheck();
  await page.waitForTimeout(400);
  const [popup] = await Promise.all([page.waitForEvent("popup"), page.getByRole("button", { name: /Pop out map/ }).click()]);
  await popup.waitForSelector('section[data-module="map"]');
  await popup.getByText(/places shown/).waitFor();
  assert.equal(await popup.locator(".rt-cat", { hasText: "Landmarks" }).locator("input").isChecked(), false, "filter kept in the new window");
  await popup.fill("#rt-map-q", "hideout");
  await popup.getByRole("option", { name: /Hideout/ }).waitFor();
  await page.getByText("Interactive Map is open in its own window").waitFor();
  await popup.close();
  await page.locator(".rt-map-stage").waitFor({ timeout: 10000 });
  assert.equal(await page.locator(".rt-cat", { hasText: "Landmarks" }).locator("input").isChecked(), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("map packs are reviewed first; packs for the old placeholder map are refused", async () => {
  const { ctx, page } = await fresh();
  await page.goto(tools("map"));
  await page.getByText(/places shown/).waitFor();
  const before = await page.locator(".rt-marker").count();
  const pack = join(tmpdir(), `riptide-pack-${process.pid}.json`);
  await writeFile(pack, JSON.stringify({ format: "riptide-map-pack", schema: 1, id: "test", name: "Test pack", version: "1.0.0", map: "leonida-v1", publisher: "QA", provenance: "official", records: [{ id: "a", title: "QA Pier", category: "activities", x: 1500, y: 300 }] }));
  await page.locator('input[type="file"]').last().setInputFiles(pack);
  await page.getByText(/isn't signed/).waitFor();
  assert.equal(await page.locator(".rt-marker").count(), before, "hidden until reviewed");
  await page.getByText("Reviewed, show on the map").click();
  await page.waitForFunction((n) => document.querySelectorAll(".rt-marker").length === n + 1, before);
  const old = join(tmpdir(), `riptide-oldpack-${process.pid}.json`);
  await writeFile(old, JSON.stringify({ format: "riptide-map-pack", schema: 1, id: "old", name: "Old", version: "1.0.0", map: "schematic-v1", provenance: "community", records: [] }));
  await page.locator('input[type="file"]').last().setInputFiles(old);
  await page.getByRole("alert").filter({ hasText: /old placeholder map/ }).waitFor();
  await ctx.close();
});

await check("old placeholder-map data is cleaned up honestly", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(tools("home"));
  await page.evaluate(() => localStorage.setItem("riptide.map.v1", JSON.stringify({ markers: [{ id: "me:1" }, { id: "me:2" }] })));
  await page.goto(tools("map"));
  await page.getByText("You have 2 markers from the old placeholder map").waitFor();
  await page.getByRole("button", { name: "Remove old markers" }).click();
  assert.equal(await page.evaluate(() => localStorage.getItem("riptide.map.v1")), null);
  await page.evaluate(() => localStorage.setItem("riptide.map.v1", JSON.stringify({ markers: [] })));
  await page.reload();
  await page.getByText(/places shown/).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem("riptide.map.v1")), null, "empty old data removed silently");
  assert.equal(await page.getByText(/old placeholder map/).count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("keyboard: map pans and zooms, Alt+number switches tools, focus is visible", async () => {
  const { ctx, page } = await fresh();
  await page.goto(tools("map"));
  const zoomOf = () => page.evaluate(() => Number(/zoom (-?[\d.]+)/.exec(document.querySelector(".rt-map-stage")?.getAttribute("aria-label") ?? "")?.[1]));
  await page.getByText(/places shown/).waitFor();
  await page.waitForTimeout(300);
  const home = await zoomOf();
  await page.locator(".rt-map-stage").focus();
  await page.keyboard.press("+");
  await page.waitForFunction((z) => Number(/zoom (-?[\d.]+)/.exec(document.querySelector(".rt-map-stage")?.getAttribute("aria-label") ?? "")?.[1]) >= z + 0.4, home);
  await page.keyboard.press("0");
  await page.waitForTimeout(400);
  assert.equal(await zoomOf(), home, "0 shows all of Leonida again");
  await page.keyboard.press("/");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "rt-map-q");
  await page.locator(".rt-map-stage").focus(); // tool shortcuts are ignored while typing
  await page.keyboard.press("Alt+6");
  await page.waitForFunction(() => location.hash === "#/vicelab");
  await page.goto(tools("home"));
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  const outline = await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  assert.notEqual(outline, "none", "focus ring visible");
  await ctx.close();
});

console.log("\nToday");
await check("today: map places become goals, a session is planned, ticked off and summed up", async () => {
  const { ctx, page, errors } = await fresh();
  const addFromMap = async (q, option) => {
    await page.fill("#rt-map-q", q);
    await page.getByRole("option", { name: option }).first().click();
    await page.getByRole("button", { name: "Add to Today" }).click();
    await page.getByRole("button", { name: "In Today" }).waitFor();
  };
  await page.goto(tools("map"));
  await page.getByText(/places shown/).waitFor();
  await addFromMap("Y Vice City", /Y Vice City.*Safehouse/);
  await addFromMap("Vice Beach Marina", /Vice Beach Marina/);
  await addFromMap("Albany Hotel", /Albany Hotel/);
  await page.getByRole("button", { name: "Start a route" }).click();
  await page.locator(".rt-route-badge").waitFor();
  await page.click('.rt-navitem[data-tool="today"]');
  await page.getByRole("heading", { name: "Plan your next session." }).waitFor();
  // A goal of the player's own, with their estimate.
  await page.fill("#rt-td-new", "Photograph the sunset from the pier");
  await page.selectOption("#rt-td-type", "photo");
  await page.fill("#rt-td-mins", "20");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.locator(".rt-td-goals").getByText("Photograph the sunset from the pier").waitFor();
  // 30 minutes: three 10-minute map goals fit, the 20-minute photo doesn't.
  await page.getByRole("button", { name: /^30\s*min$/ }).click();
  const queue = page.locator(".rt-td-queue > li");
  await page.waitForFunction(() => document.querySelectorAll(".rt-td-queue > li").length === 3);
  await page.getByText("1 more open goal didn't fit in 30 minutes.").waitFor();
  assert.match(await queue.first().innerText(), /rough/);
  assert.ok((await page.locator(".rt-td-why").allInnerTexts()).some((t) => /straight line/.test(t)));
  // Save the suggestion as a route, then run the session.
  await page.getByRole("button", { name: "Save as route" }).click();
  await page.locator(".rt-td-routes").getByText(/Session route/).waitFor();
  await page.getByRole("button", { name: "Start session" }).click();
  await page.getByRole("heading", { name: "Session in progress" }).waitFor();
  await page.locator(".rt-td-check input[type=checkbox]").first().check();
  await page.getByText("1 of 3 done").waitFor();
  await page.fill("#rt-td-notes", "Marina was closed");
  await page.waitForTimeout(400);
  await page.reload();
  await page.getByRole("heading", { name: "Session in progress" }).waitFor();
  assert.equal(await page.inputValue("#rt-td-notes"), "Marina was closed", "notes survive a reload");
  await page.getByRole("button", { name: "Finish session" }).click();
  await page.getByRole("heading", { name: "Session finished" }).waitFor();
  await page.getByText("Still open").waitFor();
  await page.getByRole("button", { name: "Plan the next one" }).click();
  // The finished goal isn't suggested again; with an hour, everything left fits.
  await page.getByRole("button", { name: /^60\s*min$/ }).click();
  await page.waitForFunction(() => document.querySelectorAll(".rt-td-queue > li").length === 3);
  assert.ok((await queue.allInnerTexts()).some((t) => /Photograph the sunset/.test(t)));
  // The route is drawn on the map, on either background, at the same places.
  await page.click('.rt-navitem[data-tool="map"]');
  await page.waitForFunction(() => document.querySelectorAll(".rt-route-stop").length >= 3);
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem("riptide.journey.v1")).objectives.map((o) => [o.id, o.place?.x, o.place?.y]));
  await page.goto(tools("settings"));
  await page.selectOption("#rt-basemap", "schematic");
  await page.goto(tools("map"));
  await page.locator(".rt-grid").waitFor({ state: "attached" });
  await page.waitForFunction(() => document.querySelectorAll(".rt-route-stop").length >= 3);
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem("riptide.journey.v1")).objectives.map((o) => [o.id, o.place?.x, o.place?.y]));
  assert.deepEqual(after, before, "changing the background doesn't move goals");
  await page.getByRole("button", { name: "Hide the route" }).click();
  assert.equal(await page.locator(".rt-route-stop").count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("today: a route can be reordered, shortened and downloaded", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(tools("map"));
  await page.getByText(/places shown/).waitFor();
  for (const [q, o] of [["Y Vice City", /Y Vice City.*Safehouse/], ["Albany Hotel", /Albany Hotel/], ["Vice Beach Marina", /Vice Beach Marina/]]) {
    await page.fill("#rt-map-q", q);
    await page.getByRole("option", { name: o }).first().click();
    await page.getByRole("button", { name: /Start a route|Add to route/ }).click();
  }
  await page.click('.rt-navitem[data-tool="today"]');
  await page.getByRole("button", { name: /Route 1/ }).click();
  const stops = () => page.locator(".rt-td-stops .rt-td-stop").allInnerTexts();
  const first = await stops();
  assert.equal(first.length, 3);
  await page.getByRole("button", { name: `Move ${first[1]} up` }).click();
  assert.deepEqual(await stops(), [first[1], first[0], first[2]]);
  await page.getByRole("button", { name: "Shorten the order" }).click();
  await page.getByText(/Reordered: .* in straight lines/).waitFor();
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download" }).click();
  const file = JSON.parse(await readFile(await (await dl).path(), "utf8"));
  assert.equal(file.format, "riptide-route");
  assert.equal(file.method, "straight-line");
  assert.equal(file.stops.length, 3);
  assert.deepEqual(errors, []);
  await ctx.close();
});

console.log("\nJournal, Garage and debriefs");
await check("journal: notes, places from the map, finished goals, search, delete and restore", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(tools("map"));
  await page.getByText(/places shown/).waitFor();
  await page.fill("#rt-map-q", "Y Vice City");
  await page.getByRole("option", { name: /Y Vice City.*Safehouse/ }).click();
  await page.getByRole("button", { name: "Save to Journal" }).click();
  await page.click('.rt-navitem[data-tool="journal"]');
  await page.getByRole("heading", { name: "Keep the story of your run." }).waitFor();
  await page.locator(".rt-jn-list").getByText("Visited Y Vice City").waitFor();
  await page.fill("#rt-jn-title", "First heist");
  await page.fill("#rt-jn-body", "We got away by boat");
  await page.fill("#rt-jn-tags", "heist, boats");
  await page.getByLabel("This is a milestone").check();
  await page.getByRole("button", { name: "Add to journal" }).click();
  await page.locator(".rt-jn-ms").getByText("First heist").waitFor();
  await page.fill("#rt-jn-q", "#boats");
  assert.equal(await page.locator(".rt-jn-item").count(), 1);
  await page.fill("#rt-jn-q", "");
  // The place link opens it on the map.
  await page.locator(".rt-jn-place", { hasText: "Y Vice City" }).click();
  await page.locator(".rt-place-title", { hasText: "Y Vice City" }).waitFor();
  await page.click('.rt-navitem[data-tool="journal"]');
  await page.getByRole("button", { name: "Delete First heist" }).click();
  await page.getByRole("button", { name: /Recently deleted \(1\)/ }).click();
  await page.getByRole("button", { name: "Restore" }).click();
  await page.locator(".rt-jn-ms").getByText("First heist").waitFor();
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download as text" }).click();
  assert.match(await readFile(await (await dl).path(), "utf8"), /First heist[\s\S]*#heist #boats/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("garage: vehicles, properties and savings with the player's own numbers", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(tools("garage"));
  await page.getByRole("heading", { name: "Your cars, places and plans." }).waitFor();
  await page.fill("#rt-gr-name", "Red convertible");
  await page.fill("#rt-gr-price", "lots");
  await page.getByText("Prices look like 250000, 250k or 1.5m.").waitFor();
  await page.fill("#rt-gr-price", "1.2m");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.fill("#rt-gr-name", "Old pickup");
  await page.selectOption("#rt-gr-own", "owned");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.locator(".rt-stat", { hasText: "Wish list cost" }).getByText("$1,200,000").waitFor();
  await page.getByRole("button", { name: "Hunt in Today" }).click();
  await page.getByRole("tab", { name: "Properties" }).click();
  await page.fill("#rt-pr-name", "Beach garage");
  await page.selectOption("#rt-pr-kind", "garage");
  await page.fill("#rt-pr-spaces", "6");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("Beach garage owned").check();
  await page.locator(".rt-stat", { hasText: "Owned" }).getByText("5 spaces left").waitFor();
  await page.getByRole("tab", { name: "Savings" }).click();
  await page.selectOption("#rt-sv-for", { label: "Red convertible" });
  assert.equal(await page.inputValue("#rt-sv-target"), "1200000", "target taken from the wanted car's price");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.fill('input[id^="rt-sv-a-"]', "300k");
  await page.locator(".rt-gr-amt").getByRole("button", { name: "Add" }).click();
  await page.getByText("$300,000 of $1,200,000 · $900,000 to go").waitFor();
  await page.click('.rt-navitem[data-tool="today"]');
  await page.locator(".rt-td-goals").getByText("Find: Red convertible").waitFor();
  await page.reload();
  await page.goto(tools("garage"));
  await page.locator('section[data-module="garage"]').getByText("Red convertible").first().waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("heist debrief: outcome and notes, run added to Today, saved to the journal", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(tools("heist"));
  await page.getByRole("button", { name: "Create plan" }).click();
  await page.getByRole("button", { name: "Add the run to Today" }).click();
  await page.getByRole("button", { name: "In Today" }).waitFor();
  await page.getByRole("group", { name: "How did it go?" }).getByRole("button", { name: "Partly" }).click();
  await page.fill("#rt-debrief-notes", "Driver was late");
  await page.getByRole("button", { name: "Save to Journal" }).click();
  await page.click('.rt-navitem[data-tool="journal"]');
  await page.locator(".rt-jn-ms").getByText(/: Partly$/).waitFor();
  await page.locator(".rt-jn-ms").getByText("Driver was late").waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

console.log("\nPhones and offline");
await check("phone: tab bar and menu reach every tool, nothing scrolls sideways", async () => {
  const { ctx, page, errors } = await fresh({ width: 390, height: 844 }, 2, { isMobile: true, hasTouch: true });
  await page.goto(tools("home"));
  await page.locator(".rt-bottomnav").waitFor();
  assert.equal(await page.locator(".rt-side").isVisible(), false, "sidebar hidden on phones");
  for (const id of ["today", "map", "journal", "home"]) {
    await page.click(`.rt-bottomnav [data-bottom="${id}"]`);
    await page.waitForSelector(`section[data-module="${id}"]:not([hidden])`);
  }
  for (const id of ["today", "journal", "garage", "vicelab", "heist", "map", "workspaces", "roadmap", "settings", "help", "studio", "home"]) {
    await page.click('.rt-bottomnav [data-bottom="more"]');
    await page.locator(`.rt-side .rt-navitem[data-tool="${id}"]`).click();
    await page.waitForSelector(`section[data-module="${id}"]:not([hidden])`);
    assert.equal(await page.locator(".rt-root.rt-drawer").count(), 0, "menu closes after choosing");
    await page.waitForTimeout(150);
    const over = await page.evaluate((m) => {
      const el = document.querySelector(`section[data-module="${m}"]`);
      return [document.documentElement.scrollWidth - innerWidth, el.scrollWidth - el.clientWidth];
    }, id);
    assert.deepEqual(over, [0, 0], `${id} fits a phone`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("installable and works offline once opened", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(`${base}/?shell=tools&splash=0&sw=1#/today`);
  const manifest = await page.evaluate(async () => (await fetch(document.querySelector('link[rel="manifest"]').href)).json());
  assert.equal(manifest.display, "standalone");
  assert.ok(manifest.icons.some((i) => i.sizes === "512x512"));
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    for (let i = 0; i < 50 && !navigator.serviceWorker.controller; i++) await new Promise((r) => setTimeout(r, 100));
  });
  await page.reload();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await ctx.setOffline(true);
  await page.reload();
  await page.getByRole("heading", { name: "Plan your next session." }).waitFor();
  await page.goto(`${base}/?shell=tools&splash=0&sw=1#/map`);
  await page.getByText(/places shown/).waitFor();
  await ctx.setOffline(false);
  // Map tiles you haven't viewed yet can't load offline; everything else must.
  const left = errors.filter((e) => !/failed|ERR_INTERNET_DISCONNECTED/i.test(e));
  if (left.length) console.log("    errors:", JSON.stringify(left).slice(0, 600));
  assert.deepEqual(left, []);
  await ctx.close();
});

console.log("\nDesktop app storage");
await check("desktop: saved files load first and every change is written to disk", async () => {
  const { ctx, page, errors } = await fresh();
  // A stand-in for the desktop preload bridge, backed by an object instead of files.
  await ctx.addInitScript(() => {
    const files = JSON.parse(sessionStorage.getItem("__files") || "null") ?? {
      "riptide.heist.v1": JSON.stringify({ plans: [{ schema: 1, id: "p1", name: "From disk", description: "", createdAt: 1, updatedAt: 1, roles: [], phases: [], notes: "saved on disk" }], activeId: "p1" }),
    };
    window.__writes = [];
    window.riptideDesktop = {
      readAll: () => ({ ...files }),
      write: (k, v) => {
        window.__writes.push([k, v]);
        if (v === null) delete files[k];
        else files[k] = v;
        sessionStorage.setItem("__files", JSON.stringify(files));
        return true;
      },
      dataDir: () => "C:\\Users\\you\\Documents\\RipTide",
      openDataDir: () => (window.__opened = true),
      version: () => "0.1.0",
    };
  });
  await page.goto(tools("heist"));
  await page.getByRole("heading", { name: "From disk" }).waitFor();
  assert.equal(await page.inputValue("#rt-plan-notes"), "saved on disk", "files win over browser storage");
  await page.fill("#rt-plan-notes", "changed in the app");
  await page.waitForFunction(() => window.__writes.some(([k, v]) => k === "riptide.heist.v1" && v && v.includes("changed in the app")));
  assert.ok(!(await page.evaluate(() => window.__writes.some(([k]) => !k.startsWith("riptide.")))), "only RipTide keys are written");
  await page.goto(tools("settings"));
  await page.getByText("Saved as files on this computer").waitFor();
  await page.getByRole("button", { name: "Open folder" }).click();
  assert.equal(await page.evaluate(() => window.__opened), true);
  await page.reload();
  await page.goto(tools("heist"));
  assert.equal(await page.inputValue("#rt-plan-notes"), "changed in the app", "survives a restart");
  assert.deepEqual(errors, []);
  await ctx.close();
});

async function withDesktop(ctx, { files, backups = {}, ls = {}, failWrites = false, failCommit = null }) {
  await ctx.addInitScript(({ files, backups, ls, failWrites, failCommit }) => {
    if (!sessionStorage.getItem("__seeded")) {
      sessionStorage.setItem("__seeded", "1");
      sessionStorage.setItem("__files", JSON.stringify(files));
      for (const [k, v] of Object.entries(ls)) localStorage.setItem(k, v);
    }
    const store = JSON.parse(sessionStorage.getItem("__files"));
    window.__writes = [];
    window.riptideDesktop = {
      readAll: () => ({ ...store }),
      readBackup: (k) => backups[k] ?? null,
      write: (k, v) => {
        if (failWrites || window.__failWrites) return false;
        window.__writes.push([k, v]);
        if (v === null) delete store[k];
        else store[k] = v;
        sessionStorage.setItem("__files", JSON.stringify(store));
        return true;
      },
      writeMany: (entries) => {
        if (failCommit) return { ok: false, error: failCommit };
        for (const { key, value } of entries) {
          window.__writes.push([key, value]);
          if (value === null) delete store[key];
          else store[key] = value;
        }
        sessionStorage.setItem("__files", JSON.stringify(store));
        return { ok: true };
      },
      dataDir: () => "C:\\Users\\you\\Documents\\RipTide",
      openDataDir: () => {},
      version: () => "0.1.0",
    };
  }, { files, backups, ls, failWrites, failCommit });
}
const plan = (id, name, notes) => ({ schema: 1, id, name, description: "", createdAt: 1, updatedAt: 1, roles: [], phases: [], notes });

await check("desktop: a data file deleted outside the app isn't brought back", async () => {
  const { ctx, page, errors } = await fresh();
  // This key had a file before; now the file is gone but the browser engine still has a copy.
  await withDesktop(ctx, {
    files: {},
    ls: { "riptide.heist.v1": JSON.stringify({ plans: [plan("p1", "Stale copy", "old")], activeId: "p1" }), "rt-desktop-on-disk-v1": JSON.stringify(["riptide.heist.v1"]) },
  });
  await page.goto(tools("heist"));
  await page.getByRole("button", { name: "Create plan" }).waitFor();
  assert.equal(await page.getByText("Stale copy").count(), 0, "stale copy not shown");
  assert.ok(!(await page.evaluate(() => window.__writes.some(([k]) => k === "riptide.heist.v1"))), "stale copy not written back");
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("desktop: data that never reached disk is copied there once", async () => {
  const { ctx, page } = await fresh();
  await withDesktop(ctx, { files: {}, ls: { "riptide.heist.v1": JSON.stringify({ plans: [plan("p1", "From the browser era", "keep me")], activeId: "p1" }) } });
  await page.goto(tools("heist"));
  await page.getByRole("heading", { name: "From the browser era" }).waitFor();
  assert.ok(await page.evaluate(() => window.__writes.some(([k, v]) => k === "riptide.heist.v1" && v.includes("keep me"))));
  await ctx.close();
});

await check("desktop: a damaged save is recovered from its backup, and says so", async () => {
  const { ctx, page, errors } = await fresh();
  await withDesktop(ctx, {
    files: { "riptide.heist.v1": JSON.stringify({ plans: [{ schema: 99 }] }) }, // valid JSON, wrong shape
    backups: { "riptide.heist.v1": JSON.stringify({ plans: [plan("p1", "Good backup", "recovered")], activeId: "p1" }) },
  });
  await page.goto(tools("heist"));
  await page.getByRole("heading", { name: "Good backup" }).waitFor();
  await page.getByText(/restored the previous version from its backup/).waitFor();
  await page.waitForFunction(() => window.__writes.some(([k, v]) => k === "riptide.heist.v1" && v && v.includes("recovered")));
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("desktop: a change that can't be saved to disk says so and isn't treated as saved", async () => {
  const { ctx, page, errors } = await fresh();
  await withDesktop(ctx, { files: {} });
  await page.goto(tools("heist"));
  await page.getByRole("button", { name: "Create plan" }).click();
  await page.waitForTimeout(400);
  await page.evaluate(() => (window.__failWrites = true));
  await page.fill("#rt-plan-notes", "this can't reach the disk");
  await page.getByText(/couldn't save your latest change to disk/).waitFor();
  // The working copy wasn't updated either, so it never claims a save that didn't happen.
  assert.doesNotMatch((await page.evaluate(() => localStorage.getItem("riptide.heist.v1"))) ?? "", /can't reach the disk/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("desktop: a restore the disk refuses shows why and changes nothing", async () => {
  const { ctx, page, errors } = await fresh();
  await withDesktop(ctx, { files: { "riptide.settings.v1": JSON.stringify({ motion: "full", splash: true }) }, failCommit: "ENOSPC" });
  await page.goto(tools("settings"));
  const backup = { format: "riptide-tools-backup", version: 1, exportedAt: "2026-11-20T00:00:00Z", "riptide.settings.v1": { motion: "reduced", splash: false } };
  const file = join(tmpdir(), `riptide-backup-full-${process.pid}.json`);
  await writeFile(file, JSON.stringify(backup));
  await page.setInputFiles('#rt-restore-file', file);
  await page.getByRole("button", { name: "Restore", exact: true }).click();
  await page.getByText(/The disk is full, so nothing was changed/).waitFor();
  assert.equal(await page.getByText(/Reloading/).count(), 0, "no success message");
  assert.match(await page.evaluate(() => localStorage.getItem("riptide.settings.v1")), /"full"/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("two windows editing the same tool at once keep both changes", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(tools("heist"));
  await page.getByRole("button", { name: "Create plan" }).click();
  await page.fill("#rt-plan-notes", "start");
  await page.waitForTimeout(300);
  const other = await ctx.newPage();
  await other.goto(tools("heist"));
  await other.waitForSelector("#rt-plan-notes");
  // Within the save delay: one window edits notes, the other adds a plan.
  await Promise.all([page.fill("#rt-plan-notes", "notes from window one"), other.getByRole("button", { name: "New plan" }).click()]);
  await page.waitForTimeout(800);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("riptide.heist.v1")));
  assert.equal(stored.plans.length, 2, "the plan added in window two survived");
  assert.ok(stored.plans.some((p) => p.notes === "notes from window one"), "the notes typed in window one survived");
  for (const p of [page, other]) {
    await p.reload();
    await p.waitForSelector("#rt-plan-pick");
    assert.equal(await p.locator("#rt-plan-pick option").count(), 2);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("backups: checked before restoring, all or nothing, and complete", async () => {
  const { ctx, page, errors } = await fresh({ width: 1920, height: 1080 }, 1, { acceptDownloads: true });
  await page.goto(tools("heist"));
  await page.getByRole("button", { name: "Create plan" }).click();
  await page.fill("#rt-plan-notes", "in the backup");
  await page.waitForTimeout(300);
  await page.goto(tools("settings"));
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export everything" }).click()]);
  const backup = JSON.parse(await readFile(await dl.path(), "utf8"));
  assert.equal(backup.version, 2);
  assert.ok(backup.parts["riptide.heist.v1"].checksum, "parts carry checksums");
  assert.ok(backup.parts["riptide.flags.v1"], "interface choice is included");
  // Change the plan, then restore the backup.
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem("riptide.heist.v1"));
    s.plans[0].notes = "changed after the backup";
    localStorage.setItem("riptide.heist.v1", JSON.stringify(s));
  });
  const good = join(tmpdir(), `riptide-backup-${process.pid}.json`);
  await writeFile(good, JSON.stringify(backup));
  // A damaged copy: one part edited without its checksum. Must change nothing.
  const bad = join(tmpdir(), `riptide-backup-bad-${process.pid}.json`);
  const tampered = structuredClone(backup);
  tampered.parts["riptide.heist.v1"].data.plans[0].notes = "tampered";
  await writeFile(bad, JSON.stringify(tampered));
  await page.setInputFiles('#rt-restore-file', bad);
  await page.getByText(/Nothing was restored/).waitFor();
  assert.equal(await page.getByRole("button", { name: "Restore", exact: true }).count(), 0);
  assert.match(await page.evaluate(() => localStorage.getItem("riptide.heist.v1")), /changed after the backup/);
  await page.setInputFiles('#rt-restore-file', good);
  await page.getByText("This backup is valid. Restoring will:").waitFor();
  await page.getByRole("button", { name: "Restore", exact: true }).click();
  await page.waitForTimeout(1500);
  await page.goto(tools("heist"));
  assert.equal(await page.inputValue("#rt-plan-notes"), "in the backup");
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("browser: settings explain where data is kept", async () => {
  const { ctx, page } = await fresh();
  await page.goto(tools("settings"));
  await page.getByText("Saved in this browser").waitFor();
  assert.equal(await page.getByRole("link", { name: /Get the app/ }).getAttribute("href"), "https://dosukasol.github.io/RipTide/#download");
  await ctx.close();
});

console.log("\nCheck and build");
await check("check and build runs the real check and build and reports mods left out", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(`${base}/?splash=0#/mods`);
  await page.getByRole("button", { name: "Remove oxmysql" }).click();
  await page.click('a[data-id="deploy"]');
  await page.getByRole("button", { name: "Check and build" }).click();
  const log = page.locator(".log");
  await log.getByText("Checked Blueprint: no problems").waitFor();
  await log.getByText(/Built server\.cfg: 2 of 4 enabled mods start \(2 left out, see Mods\)/).waitFor();
  await log.getByText("Ready: download server.cfg and run it on your own FiveM server.").waitFor({ timeout: 8000 });
  // What the screen reported matches the file it downloads.
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download server.cfg" }).click();
  const file = await (await dl).path();
  const cfg = await readFile(file, "utf8");
  assert.deepEqual([...cfg.matchAll(/^ensure (\S+)$/gm)].map((m) => m[1]), ["ox_lib", "pma-voice"]);
  assert.doesNotMatch(cfg, /^ensure oxmysql$/m);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("FiveM for GTA V Enhanced: no build pin, graphic mods left out, and back to Legacy", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(`${base}/?splash=0#/deploy`);
  const cfgNow = async () => {
    const dl = page.waitForEvent("download");
    await page.getByRole("button", { name: "Download server.cfg" }).click();
    return readFile(await (await dl).path(), "utf8");
  };
  assert.match(await cfgNow(), /^sv_enforceGameBuild \d+$/m);
  await page.getByRole("group", { name: "FiveM edition" }).getByRole("button", { name: /GTA V Enhanced/ }).click();
  const cfg = await cfgNow();
  assert.doesNotMatch(cfg, /^sv_enforceGameBuild/m);
  assert.match(cfg, /^set sv_syncTickRate 60$/m);
  assert.doesNotMatch(cfg, /^ensure graphics-/m, "graphic mods can't run on Enhanced in early access");
  await page.getByRole("button", { name: "Check and build" }).click();
  await page.locator(".log").getByText(/notes? from the build/).waitFor();
  await page.getByRole("group", { name: "FiveM edition" }).getByRole("button", { name: /GTA V Legacy/ }).click();
  assert.match(await cfgNow(), /^sv_enforceGameBuild \d+$/m);
  assert.deepEqual(errors, []);
  await ctx.close();
});

console.log("\nImport a server");
// A real-looking FiveM server folder: secrets in server.cfg, a paid escrowed resource, custom cars.
const serverDir = join(tmpdir(), `riptide-server-${process.pid}`);
{
  const files = {
    "server.cfg": [
      'sv_hostname "^1Sunset ^7City"',
      'sets sv_projectName "Sunset City"',
      "sv_maxclients 64",
      "sv_enforceGameBuild 3258",
      'sv_licenseKey "cfxk_E2E_SECRET"',
      'set mysql_connection_string "mysql://root:e2epass@localhost/db"',
      "ensure oxmysql",
      "ensure ox_lib",
      "ensure [qb]",
      "ensure my-cars",
      "ensure fancy-hud",
      "add_ace group.admin command allow",
    ].join("\n"),
    "resources/[qb]/qbx_core/fxmanifest.lua": "fx_version 'cerulean'\nui_page 'html/index.html'",
    "resources/[standalone]/oxmysql/fxmanifest.lua": "fx_version 'cerulean'",
    "resources/[standalone]/ox_lib/fxmanifest.lua": "fx_version 'cerulean'",
    "resources/[paid]/fancy-hud/fxmanifest.lua": "fx_version 'cerulean'",
    "resources/[paid]/fancy-hud/.fxap": "x",
    "resources/[cars]/my-cars/fxmanifest.lua": "fx_version 'cerulean'",
    "resources/[cars]/my-cars/stream/car.yft": "x",
    "resources/[cars]/my-cars/stream/car.ytd": "x",
  };
  for (const [path, text] of Object.entries(files)) {
    await mkdir(join(serverDir, path, ".."), { recursive: true });
    await writeFile(join(serverDir, path), text);
  }
}

await check("importing a server folder brings in catalog mods, leaves secrets out and checks it for Enhanced", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(`${base}/?splash=0#/import`);
  await page.getByRole("heading", { name: "Import server" }).waitFor();
  await page.locator("#rt-import-folder-files").setInputFiles(serverDir);
  const found = page.locator("section", { has: page.getByRole("heading", { name: "What RipTide found" }) });
  await found.waitFor();
  await found.getByText("Sunset City", { exact: true }).waitFor();
  await found.getByText(/Secrets stay out of RipTide: sv_licenseKey, mysql_connection_string/).waitFor();
  await found.getByText(/2 resources aren't in RipTide's catalog yet/).waitFor();
  const enh = page.locator("section", { has: page.getByRole("heading", { name: "Ready for GTA V Enhanced?" }) });
  await enh.getByText("Won't start on Enhanced").click();
  await enh.getByText(/fancy-hud/).waitFor();
  await enh.getByText("Convert with Alchemist").click();
  await enh.getByText(/2 custom asset files made for Legacy/).waitFor();
  assert.doesNotMatch(await page.content(), /cfxk_E2E_SECRET|e2epass/, "secret values never reach the page");

  await page.getByRole("button", { name: "Import into Neon Coast" }).click();
  await page.locator(".toast").getByText(/Imported into Sunset City/).waitFor();
  await page.waitForTimeout(500);
  const stored = await page.evaluate(() => localStorage.getItem("riptide.blueprint.v1"));
  assert.doesNotMatch(stored, /cfxk_E2E_SECRET|e2epass/, "secret values are never saved");
  assert.match(stored, /"maxPlayers":64/);

  await page.click('a[data-id="deploy"]');
  const dl = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download server.cfg" }).click();
  const cfg = await readFile(await (await dl).path(), "utf8");
  assert.match(cfg, /^sv_hostname "Sunset City"$/m);
  assert.match(cfg, /^sv_enforceGameBuild 3258$/m);
  assert.deepEqual([...cfg.matchAll(/^ensure (\S+)$/gm)].map((m) => m[1]), ["oxmysql", "ox_lib", "qbx_core"]);
  assert.doesNotMatch(cfg, /cfxk_E2E_SECRET|e2epass/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("importing only a server.cfg says which folders it couldn't read, and undo brings the old Blueprint back", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(`${base}/?splash=0#/import`);
  await page.locator("#rt-import-cfg-file").setInputFiles(join(serverDir, "server.cfg"));
  await page.getByText(/server\.cfg starts whole folders \(\[qb\]\)/).waitFor();
  await page.getByText(/1 permission line/).waitFor();
  await page.getByRole("button", { name: "Import into Neon Coast" }).click();
  await page.locator(".switcher-name").getByText("Sunset City").waitFor();
  await page.locator("main").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Control+z");
  await page.locator(".switcher-name").getByText("Neon Coast").waitFor();
  assert.deepEqual(errors, []);
  await ctx.close();
});

console.log("\nResilience");
await check("corrupt stored data never breaks the app", async () => {
  const { ctx, page, errors } = await fresh();
  await page.goto(tools("home"));
  await page.evaluate(() => {
    localStorage.setItem("riptide.map.v2", "{not json");
    localStorage.setItem("riptide.map.v1", "{also not json");
    localStorage.setItem("riptide.heist.v1", JSON.stringify({ plans: [{ schema: 99 }] }));
    localStorage.setItem("riptide.workspaces.v1", JSON.stringify({ list: [] }));
    localStorage.setItem("riptide.blueprint.v1", "garbage");
  });
  for (const id of ["map", "heist", "workspaces", "studio"]) {
    await page.goto(tools(id));
    await page.waitForSelector(`section[data-module="${id}"]`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

await check("reduced motion skips the startup animation", async () => {
  const { ctx, page } = await fresh({ width: 1600, height: 900 }, 1, { reducedMotion: "reduce" });
  await page.goto(`${base}/?shell=tools#/home`);
  await page.waitForSelector(".rt-root");
  assert.equal(await page.locator(".splash").count(), 0);
  await ctx.close();
});

console.log("\nLayouts and display scaling");
const SIZES = [
  { name: "1920x1080", vp: { width: 1920, height: 1080 }, dpr: 1 },
  { name: "1600x900", vp: { width: 1600, height: 900 }, dpr: 1 },
  { name: "1366x768", vp: { width: 1366, height: 768 }, dpr: 1 },
  { name: "1080p at 125%", vp: { width: 1536, height: 864 }, dpr: 1.25 },
  { name: "1080p at 150%", vp: { width: 1280, height: 720 }, dpr: 1.5 },
  { name: "1080p at 200%", vp: { width: 960, height: 540 }, dpr: 2 },
];
for (const s of SIZES) {
  await check(`${s.name}: every tool fits with no sideways scrolling`, async () => {
    const { ctx, page, errors } = await fresh(s.vp, s.dpr);
    for (const id of ["home", "today", "journal", "garage", "vicelab", "heist", "map", "workspaces", "roadmap", "settings", "help", "studio"]) {
      await page.goto(tools(id));
      await page.waitForSelector(`section[data-module="${id}"]:not([hidden])`);
      await page.waitForTimeout(250);
      const over = await page.evaluate((m) => {
        const sec = document.querySelector(`section[data-module="${m}"]`);
        const doc = document.documentElement;
        return { doc: doc.scrollWidth - doc.clientWidth, sec: sec.scrollWidth - sec.clientWidth };
      }, id);
      assert.ok(over.doc <= 1 && over.sec <= 1, `${id} overflows sideways by ${Math.max(over.doc, over.sec)}px`);
      if (shots && ["home", "map"].includes(id)) await page.screenshot({ path: join(shots, `${s.name.replace(/\W+/g, "-")}-${id}.png`) });
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

await browser.close();
server.close();
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) process.exit(1);
