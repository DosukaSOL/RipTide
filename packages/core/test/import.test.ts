import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { validateBlueprint, type Blueprint } from "../src/blueprint";
import { fivemAdapter } from "../src/adapters/fivem";
import { applyImport, checkEnhanced, parseServerCfg, planImport, scanResources } from "../src/server-import";

const raw = JSON.parse(readFileSync(fileURLToPath(new URL("../../../examples/neon-coast.riptide.json", import.meta.url)), "utf8"));
const load = (): Blueprint => {
  const r = validateBlueprint(structuredClone(raw));
  if (!r.ok) throw new Error("starter invalid");
  return r.blueprint;
};

const REAL_CFG = `# My server
endpoint_add_tcp "0.0.0.0:30120"
endpoint_add_udp "0.0.0.0:30120"

sv_hostname "^1Sunset ^7City RP | Serious roleplay"
sets sv_projectName "^4Sunset City"
sets sv_projectDesc "Serious roleplay since 2021"
sets tags "roleplay, serious, economy, \\"quoted\\""
sets locale "en_GB"
sv_maxclients 64
sv_enforceGameBuild 3258
sv_licenseKey "cfxk_SECRET_LICENSE_123"
set mysql_connection_string "mysql://root:hunter2@localhost/db"
set steam_webApiKey "STEAMKEY999"
rcon_password supersecretrcon
set discord_bot_token "DISCORDTOKEN"

ensure oxmysql
ensure ox_lib
start qbx_core # framework
ensure ox_lib
ensure [standalone]
ensure my-custom-garage
// ensure commented_out
ensure pma-voice
stop my-custom-garage
exec permissions.cfg
add_ace group.admin command allow
add_principal identifier.fivem:1 group.admin
`;

test("server.cfg import reads identity, slots, build and start order, and never keeps a secret", () => {
  const p = parseServerCfg(REAL_CFG);
  assert.equal(p.hostname, "^1Sunset ^7City RP | Serious roleplay");
  assert.equal(p.projectName, "^4Sunset City");
  assert.equal(p.maxClients, 64);
  assert.equal(p.gameBuild, "3258");
  assert.deepEqual(p.resources, ["oxmysql", "ox_lib", "qbx_core", "pma-voice"], "duplicates, comments and stopped resources are dropped");
  assert.deepEqual(p.categories, ["[standalone]"]);
  assert.deepEqual(p.execs, ["permissions.cfg"]);
  assert.equal(p.permissionLines, 2);
  assert.deepEqual(p.skippedSecrets.sort(), ["discord_bot_token", "mysql_connection_string", "rcon_password", "steam_webApiKey", "sv_licenseKey"].sort());
  const everything = JSON.stringify(p) + JSON.stringify(planImport(p));
  for (const s of ["cfxk_SECRET", "hunter2", "STEAMKEY", "supersecretrcon", "DISCORDTOKEN"]) assert.ok(!everything.includes(s), `${s} must never be kept`);
});

test("an import plan maps resources to the catalog, cleans names and lists the rest", () => {
  const plan = planImport(parseServerCfg(REAL_CFG));
  assert.equal(plan.name, "Sunset City", "FiveM colour codes are removed");
  assert.equal(plan.tagline, "Serious roleplay since 2021");
  assert.equal(plan.language, "en-GB");
  assert.deepEqual(plan.mods, ["oxmysql", "ox-lib", "qbox", "pma-voice"]);
  assert.deepEqual(plan.unknown, []);
  assert.deepEqual(plan.unopenedCategories, ["[standalone]"], "a whole folder can't be read without the folder");
  assert.ok(plan.tags.every((t) => !/[",]/.test(t)));
});

test("applying an import keeps roles, rules and economy, and the result builds a clean server.cfg", () => {
  const bp = load();
  const plan = planImport(parseServerCfg(REAL_CFG));
  const { blueprint, skipped } = applyImport(bp, plan);
  assert.deepEqual(skipped, []);
  assert.ok(validateBlueprint(blueprint).ok);
  assert.equal(blueprint.meta.name, "Sunset City");
  assert.equal(blueprint.meta.slug, "sunset-city");
  assert.equal(blueprint.meta.maxPlayers, 64);
  assert.equal(blueprint.engine.build, "3258");
  assert.deepEqual(blueprint.roles, bp.roles);
  assert.equal(blueprint.rulebook, bp.rulebook);
  assert.deepEqual(blueprint.economy, bp.economy);
  const cfg = fivemAdapter.build(blueprint).files.find((f) => f.path === "server.cfg")!.contents;
  assert.deepEqual([...cfg.matchAll(/^ensure (\S+)$/gm)].map((m) => m[1]), ["oxmysql", "ox_lib", "qbx_core", "pma-voice"]);
  assert.match(cfg, /\{\{secret:CFX_LICENSE_KEY\}\}/, "the license stays a placeholder");
  assert.doesNotMatch(cfg, /cfxk_|hunter2/);
});

test("RipTide's own server.cfg imports back to the same mods and name", () => {
  const bp = load();
  const own = fivemAdapter.build(bp).files.find((f) => f.path === "server.cfg")!.contents;
  const { blueprint } = applyImport(structuredClone(bp), planImport(parseServerCfg(own)));
  assert.equal(blueprint.meta.name, bp.meta.name);
  assert.deepEqual(blueprint.mods.map((m) => m.id), ["oxmysql", "ox-lib", "qbox", "ox-inventory", "pma-voice"]);
});

test("hostile values can't break out of the exported server.cfg", () => {
  const evil = [
    'sets sv_projectName "Evil\\" ensure malware ;"',
    'sets sv_projectDesc "x"; exec http://bad"',
    'sets tags "a,b"',
    "sv_maxclients 99999",
    'sets locale "not a locale"',
    "sv_enforceGameBuild 99999999",
    "ensure malware",
  ].join("\n");
  const plan = planImport(parseServerCfg(evil));
  assert.equal(plan.maxPlayers, 2048, "slots are clamped");
  assert.equal(plan.language, undefined);
  assert.equal(plan.build, undefined);
  assert.deepEqual(plan.unknown, ["malware"]);
  const { blueprint } = applyImport(load(), plan);
  const cfg = fivemAdapter.build(blueprint).files.find((f) => f.path === "server.cfg")!.contents;
  assert.ok(![...cfg.matchAll(/^ensure (\S+)$/gm)].some((m) => m[1] === "malware"), "unknown resources never reach the export");
  assert.ok(!/^exec /m.test(cfg));
  for (const line of cfg.split("\n").filter((l) => /^sv_hostname|^sets sv_project/.test(l))) {
    assert.match(line, /^[\w ]+ "(?:[^"\\]|\\.)*"$/, `one quoted value per line: ${line}`);
  }
});

test("odd values are skipped one by one instead of failing the import", () => {
  const { blueprint, skipped } = applyImport(load(), { ...planImport(), name: "X".repeat(48), tags: ["ok"], mods: ["qbox"], modsFromCfg: true });
  assert.deepEqual(skipped, []);
  assert.equal(blueprint.meta.name.length, 48);
  assert.deepEqual(blueprint.mods, [{ id: "qbox", enabled: true }]);
  const one = applyImport(load(), { ...planImport(), name: "A" });
  assert.deepEqual(one.skipped, ["server name"], "a one-letter name isn't valid");
});

test("a server.cfg that names the server replaces the old description and tags, even with none of its own", () => {
  const { blueprint } = applyImport(load(), planImport(parseServerCfg('sv_hostname "Bare Server"\nensure oxmysql')));
  assert.equal(blueprint.meta.name, "Bare Server");
  assert.equal(blueprint.meta.tagline, "");
  assert.deepEqual(blueprint.meta.tags, []);
  const cfg = fivemAdapter.build(blueprint).files.find((f) => f.path === "server.cfg")!.contents;
  assert.match(cfg, /^sv_hostname "Bare Server"$/m);
  // Without a name in the file, the Blueprint keeps its own identity.
  const kept = applyImport(load(), planImport(parseServerCfg("ensure oxmysql")));
  assert.equal(kept.blueprint.meta.tagline, load().meta.tagline);
});

const FOLDER = [
  { path: "resources/[qb]/qbx_core/fxmanifest.lua", text: "fx_version 'cerulean'\ngame 'gta5'\nui_page 'html/index.html'" },
  { path: "resources/[qb]/qbx_core/server/main.lua" },
  { path: "resources/[standalone]/pma-voice/fxmanifest.lua", text: "fx_version 'cerulean'" },
  { path: "resources/[standalone]/ox_lib/fxmanifest.lua", text: "fx_version 'cerulean'\nui_page 'web/build/index.html'" },
  { path: "resources/[paid]/fancy-hud/fxmanifest.lua", text: "fx_version 'cerulean'\nescrow_ignore { 'config.lua' }" },
  { path: "resources/[paid]/fancy-hud/.fxap" },
  { path: "resources/[cars]/my-cars/fxmanifest.lua", text: "fx_version 'cerulean'\ndata_file 'VEHICLE_METADATA_FILE' 'data/vehicles.meta'" },
  { path: "resources/[cars]/my-cars/stream/car.yft" },
  { path: "resources/[cars]/my-cars/stream/car_hi.yft" },
  { path: "resources/[cars]/my-cars/stream/car.ytd" },
  { path: "resources/[cars]/my-cars/data/vehicles.meta" },
  { path: "resources/csharp-thing/fxmanifest.lua", text: "fx_version 'cerulean'\nserver_script 'Server.net.dll'" },
  { path: "resources/csharp-thing/Server.net.dll" },
  { path: "resources/graphics-pack/__resource.lua", text: "data_file 'TIMECYCLEMOD_FILE' 'tc.xml'" },
  { path: "resources/graphics-pack/visualsettings.dat" },
  { path: "resources/outer/fxmanifest.lua", text: "fx_version 'cerulean'" },
  { path: "resources/outer/inner/fxmanifest.lua", text: "fx_version 'cerulean'" },
  { path: "resources/outer/inner/stream/x.ydr" },
  { path: "resources/notes.txt" },
];

test("a resources folder is scanned by file names and manifests", () => {
  const res = scanResources(FOLDER);
  const by = (n: string) => res.find((r) => r.name === n)!;
  assert.deepEqual(res.map((r) => r.name), ["csharp-thing", "fancy-hud", "graphics-pack", "inner", "my-cars", "outer", "ox_lib", "pma-voice", "qbx_core"]);
  assert.equal(by("qbx_core").category, "[qb]");
  assert.equal(by("qbx_core").catalogId, "qbox");
  assert.equal(by("qbx_core").nui, true);
  assert.equal(by("fancy-hud").escrow, true);
  assert.equal(by("my-cars").assets, 3);
  assert.equal(by("csharp-thing").csharp, true);
  assert.equal(by("pma-voice").mumble, true);
  assert.equal(by("graphics-pack").graphics, true);
  assert.equal(by("inner").assets, 1, "files belong to the deepest resource");
  assert.equal(by("outer").assets, 0);
});

test("the Enhanced check sorts findings into won't start, convert and test", () => {
  const c = checkEnhanced(scanResources(FOLDER));
  assert.deepEqual(c.blocked.map((f) => f.resource), ["fancy-hud"]);
  assert.deepEqual(c.convert.map((f) => f.resource), ["inner", "my-cars"]);
  assert.deepEqual(c.check.map((f) => f.resource).sort(), ["csharp-thing", "graphics-pack", "pma-voice"]);
  assert.equal(c.nui, 2);
  assert.equal(c.total, 9);
  assert.match(c.convert.find((f) => f.resource === "my-cars")!.message, /3 custom asset files.*Alchemist/);
});

test("whole-folder starts are read through the scanned folder", () => {
  const cfg = parseServerCfg("ensure [qb]\nensure [standalone]\nensure [cars]");
  const plan = planImport(cfg, scanResources(FOLDER));
  assert.deepEqual(plan.mods, ["qbox", "ox-lib", "pma-voice"]);
  assert.deepEqual(plan.unknown, ["my-cars"]);
  assert.deepEqual(plan.unopenedCategories, []);
  // Only a folder, no server.cfg: the catalog resources found in it are used.
  const folderOnly = planImport(undefined, scanResources(FOLDER));
  assert.equal(folderOnly.modsFromCfg, false);
  assert.deepEqual(folderOnly.mods, ["ox-lib", "pma-voice", "qbox"]);
});
