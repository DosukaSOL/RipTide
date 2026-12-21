import { Blueprint, validateBlueprint } from "./blueprint";
import { CATALOG } from "./catalog";

/**
 * Bring an existing FiveM server into RipTide.
 *
 * Everything here works on text and file names the user picked on their own device: nothing is
 * fetched or uploaded. Secrets (license keys, database strings, passwords, tokens) are never kept:
 * only the name of the setting is recorded, so the user knows it was left out.
 */

export interface ParsedCfg {
  hostname?: string;
  projectName?: string;
  projectDesc?: string;
  tags: string[];
  locale?: string;
  maxClients?: number;
  gameBuild?: string;
  /** Resources started with ensure/start/restart, in order, without duplicates. */
  resources: string[];
  /** Category folders started as a whole, such as "[qb]". */
  categories: string[];
  /** Other config files pulled in with exec. RipTide can't read them from here. */
  execs: string[];
  /** Names of settings that hold secrets. Their values are never read into RipTide. */
  skippedSecrets: string[];
  /** add_ace and add_principal lines. RipTide doesn't import permissions. */
  permissionLines: number;
}

const SECRET_NAME = /(license|key|token|secret|pass(word)?|webhook|connection_string|api)/i;
const SECRET_EXACT = new Set(["sv_licensekey", "steam_webapikey", "rcon_password", "mysql_connection_string", "sv_tebexsecret"]);

/** Split a config line into words, keeping "quoted text" together and dropping a trailing comment. */
function words(line: string): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < line.length) {
    while (i < line.length && /\s/.test(line[i]!)) i++;
    if (i >= line.length) break;
    if (line[i] === '"') {
      const end = line.indexOf('"', i + 1);
      out.push(end === -1 ? line.slice(i + 1) : line.slice(i + 1, end));
      i = end === -1 ? line.length : end + 1;
      continue;
    }
    if (line[i] === "#" || line.startsWith("//", i)) break;
    let j = i;
    while (j < line.length && !/\s/.test(line[j]!)) j++;
    out.push(line.slice(i, j));
    i = j;
  }
  return out;
}

const isSecret = (name: string) => SECRET_EXACT.has(name.toLowerCase()) || SECRET_NAME.test(name);

/** Read a FiveM server.cfg. Unknown lines are ignored; nothing in it is executed. */
export function parseServerCfg(text: string): ParsedCfg {
  const out: ParsedCfg = { tags: [], resources: [], categories: [], execs: [], skippedSecrets: [], permissionLines: 0 };
  const seen = new Set<string>();
  const secret = (name: string) => {
    if (!out.skippedSecrets.includes(name)) out.skippedSecrets.push(name);
  };
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const w = words(raw.trim());
    if (!w.length) continue;
    const cmd = w[0]!.toLowerCase();
    if (cmd === "ensure" || cmd === "start" || cmd === "restart") {
      const r = w[1];
      if (!r) continue;
      if (/^\[.+\]$/.test(r)) {
        if (!out.categories.includes(r)) out.categories.push(r);
      } else if (!seen.has(r.toLowerCase())) {
        seen.add(r.toLowerCase());
        out.resources.push(r);
      }
      continue;
    }
    if (cmd === "stop") {
      const r = w[1]?.toLowerCase();
      if (r && seen.delete(r)) out.resources = out.resources.filter((x) => x.toLowerCase() !== r);
      continue;
    }
    if (cmd === "exec") {
      if (w[1]) out.execs.push(w[1]);
      continue;
    }
    if (cmd === "add_ace" || cmd === "add_principal" || cmd === "remove_ace" || cmd === "remove_principal") {
      out.permissionLines++;
      continue;
    }
    // A convar, set either as "set name value" or with its own command ("sv_hostname value").
    const isSet = cmd === "set" || cmd === "sets" || cmd === "setr" || cmd === "seta";
    const name = isSet ? w[1] : w[0];
    const value = isSet ? w[2] : w[1];
    if (!name) continue;
    if (isSecret(name)) {
      secret(name);
      continue;
    }
    if (value === undefined) continue;
    switch (name.toLowerCase()) {
      case "sv_hostname":
        out.hostname = value;
        break;
      case "sv_projectname":
        out.projectName = value;
        break;
      case "sv_projectdesc":
        out.projectDesc = value;
        break;
      case "tags":
        out.tags = value.split(",").map((t) => t.trim()).filter(Boolean);
        break;
      case "locale":
        out.locale = value;
        break;
      case "sv_maxclients": {
        const n = Number(value);
        if (Number.isInteger(n) && n > 0) out.maxClients = n;
        break;
      }
      case "sv_enforcegamebuild":
        if (/^\d{1,6}$/.test(value)) out.gameBuild = value;
        break;
    }
  }
  return out;
}

/* ---------- Resources folder ---------- */

export interface ResourceFile {
  /** Path relative to the folder the user picked, with / separators. */
  path: string;
  /** Text of fxmanifest.lua or __resource.lua. Other files are only looked at by name. */
  text?: string;
}

export interface ResourceInfo {
  name: string;
  /** Category folder it sits in, such as "[qb]". */
  category?: string;
  /** Catalog entry this resource is, when RipTide knows it. */
  catalogId?: string;
  files: number;
  /** Asset Escrow (.fxap), the paid-resource lock. */
  escrow: boolean;
  /** Streamed 3D assets: models, textures, maps, collisions. */
  assets: number;
  /** Ships compiled C# (.dll). */
  csharp: boolean;
  /** Has in-game menus (ui_page in its manifest). */
  nui: boolean;
  /** Uses Mumble voice. */
  mumble: boolean;
  /** Changes how the game looks (timecycle or visual settings files). */
  graphics: boolean;
}

const MANIFESTS = ["fxmanifest.lua", "__resource.lua"];
const ASSET_EXT = /\.(ydr|yft|ytd|ydd|ybn|ymap|ytyp|ycd|ypt|ynv|ymf|rpf)$/i;
const BY_RESOURCE = new Map(CATALOG.map((c) => [c.resource.toLowerCase(), c.id]));

/**
 * Find the resources in a picked folder and what each one contains. A resource is a folder with a
 * fxmanifest.lua (or the older __resource.lua); each file belongs to the deepest resource around it.
 */
export function scanResources(files: ResourceFile[]): ResourceInfo[] {
  const norm = files.map((f) => ({ ...f, path: f.path.replace(/\\/g, "/").replace(/^\/+/, "") }));
  const roots = new Map<string, { manifest: string }>();
  for (const f of norm) {
    const slash = f.path.lastIndexOf("/");
    const base = f.path.slice(slash + 1).toLowerCase();
    if (!MANIFESTS.includes(base)) continue;
    const dir = f.path.slice(0, Math.max(slash, 0));
    const prev = roots.get(dir);
    // fxmanifest.lua wins over __resource.lua when a folder has both.
    if (!prev || base === "fxmanifest.lua") roots.set(dir, { manifest: f.text ?? "" });
  }
  const dirs = [...roots.keys()].sort((a, b) => b.length - a.length);
  const byDir = new Map<string, ResourceInfo>();
  for (const dir of roots.keys()) {
    const parts = dir.split("/").filter(Boolean);
    const name = parts[parts.length - 1] ?? dir;
    const category = [...parts].slice(0, -1).reverse().find((p) => /^\[.+\]$/.test(p));
    const m = roots.get(dir)!.manifest;
    byDir.set(dir, {
      name,
      ...(category ? { category } : {}),
      ...(BY_RESOURCE.has(name.toLowerCase()) ? { catalogId: BY_RESOURCE.get(name.toLowerCase())! } : {}),
      files: 0,
      escrow: false,
      assets: 0,
      csharp: /\.net\.dll|mono_rt2/i.test(m),
      nui: /\bui_page\b/i.test(m),
      mumble: /mumble/i.test(m) || /^(pma-voice|mumble-voip)$/i.test(name),
      graphics: /TIMECYCLEMOD_FILE|visualsettings/i.test(m),
    });
  }
  for (const f of norm) {
    const dir = dirs.find((d) => d === "" || f.path.startsWith(d + "/"));
    if (dir === undefined) continue;
    const r = byDir.get(dir)!;
    const base = f.path.slice(f.path.lastIndexOf("/") + 1).toLowerCase();
    r.files++;
    if (base.endsWith(".fxap")) r.escrow = true;
    if (ASSET_EXT.test(base)) r.assets++;
    if (base.endsWith(".dll")) r.csharp = true;
    if (base === "visualsettings.dat") r.graphics = true;
  }
  return [...byDir.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/* ---------- Ready for FiveM for GTA V Enhanced? ---------- */

export interface EnhancedFinding {
  resource: string;
  message: string;
}

export interface EnhancedCheck {
  /** Won't start on Enhanced today. */
  blocked: EnhancedFinding[];
  /** Custom assets to convert with Alchemist, Cfx.re's converter. */
  convert: EnhancedFinding[];
  /** Worth testing before you switch. */
  check: EnhancedFinding[];
  /** Resources with in-game menus: NUI callbacks are strict by default on Enhanced. */
  nui: number;
  total: number;
}

/**
 * What in a resources folder needs attention before moving to FiveM for GTA V Enhanced, from
 * Cfx.re's own list of changes (docs.fivem.net/docs/developers/legacy-vs-enhanced, checked 21 December 2026).
 * It only looks at file names and manifests, so it can't promise anything runs: it says what to look at.
 */
export function checkEnhanced(resources: ResourceInfo[]): EnhancedCheck {
  const out: EnhancedCheck = { blocked: [], convert: [], check: [], nui: 0, total: resources.length };
  for (const r of resources) {
    if (r.escrow) out.blocked.push({ resource: r.name, message: "Escrowed (paid, locked) resource. Asset Escrow isn't implemented on Enhanced yet, so it won't start." });
    if (r.assets) out.convert.push({ resource: r.name, message: `${r.assets} custom asset file${r.assets === 1 ? "" : "s"} made for Legacy. Convert them with Alchemist.` });
    if (r.csharp) out.check.push({ resource: r.name, message: "C# resource. Enhanced runs C# on .NET 10 instead of Mono, so it may need a rebuild." });
    if (r.mumble) out.check.push({ resource: r.name, message: "Uses Mumble voice, which is deprecated on Enhanced." });
    if (r.graphics) out.check.push({ resource: r.name, message: "Changes how the game looks. Graphic mods can't be used on Enhanced during early access." });
    if (r.nui) out.nui++;
  }
  return out;
}

/* ---------- Turning it into a Blueprint ---------- */

export interface ImportPlan {
  name?: string;
  /** The server.cfg named the server: its description and tags replace the old ones too, even when empty. */
  identity: boolean;
  tagline?: string;
  tags: string[];
  language?: string;
  maxPlayers?: number;
  build?: string;
  /** Catalog mods found, in start order. */
  mods: string[];
  /** Whether the server's mod list came from its server.cfg (then it replaces the Blueprint's mods). */
  modsFromCfg: boolean;
  /** Resources RipTide doesn't have in its catalog. They stay in the owner's own server.cfg. */
  unknown: string[];
  skippedSecrets: string[];
  execs: string[];
  permissionLines: number;
  /** Category folders that couldn't be looked into, because no resources folder was picked. */
  unopenedCategories: string[];
}

/** FiveM colour codes (^1, ^7 …) and anything that isn't a single printable line. */
function cleanLine(s: string, max: number): string {
  return s
    .replace(/\^\d/g, "")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max)
    .trim();
}

export function planImport(cfg?: ParsedCfg, resources?: ResourceInfo[]): ImportPlan {
  const plan: ImportPlan = { identity: false, tags: [], mods: [], modsFromCfg: false, unknown: [], skippedSecrets: [], execs: [], permissionLines: 0, unopenedCategories: [] };
  const addMod = (resource: string) => {
    const id = BY_RESOURCE.get(resource.toLowerCase());
    if (id) {
      if (!plan.mods.includes(id)) plan.mods.push(id);
    } else if (!plan.unknown.includes(resource)) plan.unknown.push(resource);
  };
  if (cfg) {
    const name = cleanLine(cfg.projectName ?? cfg.hostname ?? "", 48);
    if (name.length >= 2) {
      plan.name = name;
      plan.identity = true;
    }
    const tagline = cleanLine(cfg.projectDesc ?? "", 120);
    if (tagline) plan.tagline = tagline;
    plan.tags = cfg.tags.map((t) => cleanLine(t, 24).replace(/[",]/g, "")).filter(Boolean).slice(0, 20);
    const lang = cfg.locale?.match(/^([a-z]{2})(?:[-_]([A-Za-z]{2}))?$/i);
    if (lang) plan.language = lang[2] ? `${lang[1]!.toLowerCase()}-${lang[2].toUpperCase()}` : lang[1]!.toLowerCase();
    if (cfg.maxClients) plan.maxPlayers = Math.min(Math.max(cfg.maxClients, 1), 2048);
    if (cfg.gameBuild) plan.build = cfg.gameBuild;
    plan.skippedSecrets = [...cfg.skippedSecrets];
    plan.execs = [...cfg.execs];
    plan.permissionLines = cfg.permissionLines;
    plan.modsFromCfg = cfg.resources.length > 0 || cfg.categories.length > 0;
    for (const r of cfg.resources) addMod(r);
    for (const cat of cfg.categories) {
      const inside = resources?.filter((r) => r.category === cat);
      if (inside?.length) inside.forEach((r) => addMod(r.name));
      else plan.unopenedCategories.push(cat);
    }
  } else if (resources) {
    resources.forEach((r) => addMod(r.name));
  }
  return plan;
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");

/**
 * Apply an import to a Blueprint. Only the server's identity, slots, game build and catalog mods
 * change; roles, rules, economy and the rest stay as they are. Each field is checked on its own,
 * so one odd value is skipped instead of failing the whole import.
 */
export function applyImport(bp: Blueprint, plan: ImportPlan): { blueprint: Blueprint; skipped: string[] } {
  const skipped: string[] = [];
  let cur = structuredClone(bp);
  const tryStep = (label: string, fn: (d: Blueprint) => void) => {
    const next = structuredClone(cur);
    fn(next);
    const r = validateBlueprint(next);
    if (r.ok) cur = r.blueprint;
    else skipped.push(label);
  };
  if (plan.name) {
    tryStep("server name", (d) => {
      d.meta.name = plan.name!;
      const slug = slugify(plan.name!);
      if (/^[a-z0-9]/.test(slug)) d.meta.slug = slug;
    });
  }
  if (plan.tagline || plan.identity) tryStep("description", (d) => void (d.meta.tagline = plan.tagline ?? ""));
  if (plan.tags.length || plan.identity) tryStep("tags", (d) => void (d.meta.tags = plan.tags));
  if (plan.language) tryStep("language", (d) => void (d.meta.language = plan.language!));
  if (plan.maxPlayers) tryStep("max players", (d) => void (d.meta.maxPlayers = plan.maxPlayers!));
  if (plan.build) tryStep("game build", (d) => void (d.engine.build = plan.build!));
  if (plan.modsFromCfg || plan.mods.length) tryStep("mods", (d) => void (d.mods = plan.mods.map((id) => ({ id, enabled: true }))));
  // Make sure the result is a complete, valid Blueprint before handing it back.
  const final = Blueprint.safeParse(cur);
  return final.success ? { blueprint: final.data, skipped } : { blueprint: bp, skipped: ["everything (the result wasn't a valid Blueprint)"] };
}
