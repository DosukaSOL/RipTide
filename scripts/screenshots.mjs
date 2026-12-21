// Renders every Studio screen to docs/screenshots. Run after build:studio.
// Usage: node scripts/screenshots.mjs [--chrome /path/to/chrome]
import { createServer } from "node:http";
import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, normalize, resolve, sep } from "node:path";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";

const root = resolve("apps/studio/dist");
const outDir = resolve("docs/screenshots");
mkdirSync(outDir, { recursive: true });

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".otf": "font/otf" };
const server = createServer(async (req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^([/\\])+/, "");
  const file = join(root, path || "index.html");
  if (!file.startsWith(root + sep) && file !== root) return res.writeHead(403).end();
  try {
    const body = await readFile(file.endsWith(sep) ? join(file, "index.html") : file);
    res.writeHead(200, { "content-type": types[extname(file)] ?? "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;

const chromeFlag = process.argv.indexOf("--chrome");
const browser = await chromium.launch(chromeFlag > 0 ? { executablePath: process.argv[chromeFlag + 1] } : {});
const errors = [];
// Each shot gets its own browser profile, so an edit made for one screen (the Mods conflict) can
// never be saved into the next one when the page closes.
async function freshPage(height = 900) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height }, deviceScaleFactor: 2, colorScheme: "dark" });
  const p = await ctx.newPage();
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  p.on("pageerror", (e) => errors.push(String(e)));
  return p;
}
let page = await freshPage();

const shots = [
  { route: "overview", name: "overview" },
  { route: "economy", name: "economy" },
  { route: "rules", name: "rulebook" },
  { route: "mods", name: "mods", action: async () => { await page.click('.cat-tabs button:has-text("Framework")'); await page.click('button[aria-label="Add ESX Legacy"]'); await page.waitForTimeout(700); } },
  { route: "roles", name: "roles" },
  { route: "world", name: "world" },
  { route: "access", name: "joining" },
  { route: "deploy", name: "deploy", height: 1080, action: async () => { await page.click(".launch"); await page.waitForTimeout(2900); } },
  {
    route: "import",
    name: "import",
    height: 1000,
    action: async () => {
      await page.locator("#rt-import-folder-files").setInputFiles(importDir);
      await page.getByRole("heading", { name: "What RipTide found" }).waitFor();
      await page.getByText("Test before you switch").click();
      await page.waitForTimeout(600);
    },
  },
];

// The import shot reads a real server folder: the starter's own exported server.cfg, and the
// catalog's real resource folders. Nothing in it is made up.
const importRoot = join(tmpdir(), `riptide-shot-${process.pid}`);
const importDir = join(importRoot, "neon-coast");
{
  await page.goto(`${base}/?splash=0#/deploy`);
  const dl = page.waitForEvent("download");
  await page.click('button:has-text("Download server.cfg")');
  const cfg = await readFile(await (await dl).path(), "utf8");
  await mkdir(importDir, { recursive: true });
  await writeFile(join(importDir, "server.cfg"), cfg);
  for (const m of cfg.matchAll(/^ensure (\S+)$/gm)) {
    await mkdir(join(importDir, "resources", m[1]), { recursive: true });
    await writeFile(join(importDir, "resources", m[1], "fxmanifest.lua"), "fx_version 'cerulean'\ngame 'gta5'\n");
  }
}

// The startup animation, caught mid-build and at rest.
await page.goto(`${base}/#/overview`);
await page.waitForTimeout(1250);
await page.screenshot({ path: join(outDir, "splash.png") });
console.log("  splash.png");

for (const s of shots) {
  await page.context().close();
  page = await freshPage(s.height ?? 900);
  await page.goto(`${base}/?splash=0&shot=${s.name}#/${s.route}`);
  await page.waitForLoadState("networkidle");
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(1500);
  if (s.action) await s.action();
  await page.screenshot({ path: join(outDir, `${s.name}.png`) });
  console.log(`  ${s.name}.png`);
}

await rm(importRoot, { recursive: true, force: true });
await browser.close();
server.close();
if (errors.length) {
  console.error("Console errors:\n" + errors.join("\n"));
  process.exit(1);
}
