import { useMemo, useRef, useState } from "react";
import { LuFileText, LuFolderOpen, LuTriangleAlert } from "react-icons/lu";
import {
  applyImport,
  CATALOG_BY_ID,
  checkEnhanced,
  parseServerCfg,
  planImport,
  scanResources,
  type ParsedCfg,
  type ResourceFile,
  type ResourceInfo,
} from "@riptide/core";
import { useStore } from "../lib/store";
import { PageHead } from "../components/ui";

const MAX_TEXT = 1024 * 1024;
const MANIFEST = /(^|\/)(fxmanifest|__resource)\.lua$/i;

/** Read a picked folder: manifests as text, everything else by name only. */
async function readFolder(list: FileList): Promise<{ files: ResourceFile[]; cfg?: string }> {
  const files: ResourceFile[] = [];
  let cfgFile: { path: string; file: File } | undefined;
  for (const f of Array.from(list)) {
    const path = (f.webkitRelativePath || f.name).replace(/\\/g, "/");
    if (MANIFEST.test(path) && f.size <= MAX_TEXT) files.push({ path, text: await f.text() });
    else files.push({ path });
    // A server folder usually has server.cfg near the top: use the one closest to it.
    if (/(^|\/)server\.cfg$/i.test(path) && f.size <= MAX_TEXT && (!cfgFile || path.length < cfgFile.path.length)) cfgFile = { path, file: f };
  }
  return { files, ...(cfgFile ? { cfg: await cfgFile.file.text() } : {}) };
}

export function Import() {
  const { bp, edit, toast } = useStore();
  const [cfg, setCfg] = useState<{ name: string; parsed: ParsedCfg } | null>(null);
  const [folder, setFolder] = useState<{ name: string; files: number; resources: ResourceInfo[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string[] | null>(null);
  const cfgInput = useRef<HTMLInputElement>(null);
  const dirInput = useRef<HTMLInputElement>(null);

  const plan = useMemo(() => (cfg || folder ? planImport(cfg?.parsed, folder?.resources) : null), [cfg, folder]);
  const enhanced = useMemo(() => (folder ? checkEnhanced(folder.resources) : null), [folder]);

  const pickCfg = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > MAX_TEXT) return toast("That file is too big to be a server.cfg.");
    setCfg({ name: f.name, parsed: parseServerCfg(await f.text()) });
    setDone(null);
  };
  const pickFolder = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    try {
      const { files, cfg: found } = await readFolder(list);
      const top = files[0]?.path.split("/")[0] ?? "folder";
      setFolder({ name: top, files: files.length, resources: scanResources(files) });
      if (found && !cfg) setCfg({ name: `${top}/server.cfg`, parsed: parseServerCfg(found) });
      setDone(null);
    } finally {
      setBusy(false);
    }
  };

  const run = () => {
    if (!plan) return;
    const { blueprint, skipped } = applyImport(bp, plan);
    edit((d) => void Object.assign(d, structuredClone(blueprint)));
    setDone(skipped);
    toast(skipped.length ? `Imported, except: ${skipped.join(", ")}` : `Imported into ${blueprint.meta.name}. Undo brings back what was there.`);
  };

  const modNames = plan?.mods.map((id) => CATALOG_BY_ID.get(id)?.resource ?? id) ?? [];

  return (
    <>
      <PageHead
        title="Import server"
        sub="Bring an existing FiveM server into this Blueprint and check it for GTA V Enhanced. Files are read here on your device: nothing is uploaded, and license keys, passwords and database settings are left out."
      />
      <div className="grid g-main">
        <div className="grid">
          <section className="panel panel-pad">
            <h2 style={{ marginBottom: 14 }}>Your server</h2>
            <button className="target" onClick={() => dirInput.current?.click()} disabled={busy}>
              <span className="tic" style={{ color: "var(--seafoam)" }}><LuFolderOpen /></span>
              <span><b>{folder ? `${folder.resources.length} resource${folder.resources.length === 1 ? "" : "s"} in ${folder.name}` : "Choose your server folder"}</b><span>{busy ? "Reading…" : "Its resources folder, or the folder with server.cfg in it. Only file names and manifests are read."}</span></span>
              <span className="chip dim">{folder ? "Change" : "Choose"}</span>
            </button>
            <button className="target" onClick={() => cfgInput.current?.click()}>
              <span className="tic" style={{ color: "var(--flamingo)" }}><LuFileText /></span>
              <span><b>{cfg ? cfg.name : "Choose server.cfg"}</b><span>Name, slots, tags, game build and the mods it starts.</span></span>
              <span className="chip dim">{cfg ? "Change" : "Choose"}</span>
            </button>
            <input ref={cfgInput} id="rt-import-cfg-file" type="file" accept=".cfg,.txt,text/plain" hidden onChange={(e) => { void pickCfg(e.target.files?.[0]); e.target.value = ""; }} />
            <input
              ref={(el) => {
                dirInput.current = el;
                el?.setAttribute("webkitdirectory", "");
              }}
              id="rt-import-folder-files"
              type="file"
              multiple
              hidden
              onChange={(e) => { void pickFolder(e.target.files); e.target.value = ""; }}
            />
          </section>

          {plan && (
            <section className="panel" aria-live="polite">
              <div className="panel-head"><h2>What RipTide found</h2></div>
              <div className="panel-pad grid" style={{ gap: 12 }}>
                <div>
                  {plan.name && <div className="cost-line"><span>Name</span><span>{plan.name}</span></div>}
                  {plan.tagline && <div className="cost-line"><span>Description</span><span>{plan.tagline}</span></div>}
                  {plan.maxPlayers && <div className="cost-line"><span>Max players</span><span className="num">{plan.maxPlayers}</span></div>}
                  {plan.tags.length > 0 && <div className="cost-line"><span>Tags</span><span>{plan.tags.join(", ")}</span></div>}
                  {plan.language && <div className="cost-line"><span>Language</span><span>{plan.language}</span></div>}
                  {plan.build && <div className="cost-line"><span>Game build</span><span className="num">{plan.build}</span></div>}
                  <div className="cost-line"><span>Mods RipTide knows</span><span>{modNames.length ? modNames.join(", ") : "None"}</span></div>
                </div>
                {plan.unknown.length > 0 && (
                  <details className="issue info" style={{ display: "block" }}>
                    <summary className="t" style={{ cursor: "pointer" }}>{plan.unknown.length} resource{plan.unknown.length === 1 ? " isn't" : "s aren't"} in RipTide's catalog yet. Keep {plan.unknown.length === 1 ? "it" : "them"} in your own server.cfg: RipTide's export only has catalog mods.</summary>
                    <p className="muted small" style={{ margin: "10px 0 0", lineHeight: 1.7 }}>{plan.unknown.map((r, i) => <span key={r}>{i > 0 && ", "}<code>{r}</code></span>)}</p>
                  </details>
                )}
                {plan.skippedSecrets.length > 0 && (
                  <div className="issue info"><span className="chip sea">Left out</span><span className="t">Secrets stay out of RipTide: {plan.skippedSecrets.join(", ")}.</span></div>
                )}
                {plan.unopenedCategories.length > 0 && (
                  <div className="issue info"><span className="chip dim">Not read</span><span className="t">server.cfg starts whole folders ({plan.unopenedCategories.join(", ")}). Choose the server folder too, so RipTide can see what's inside.</span></div>
                )}
                {plan.execs.length > 0 && (
                  <div className="issue info"><span className="chip dim">Not read</span><span className="t">Settings in other files ({plan.execs.join(", ")}) aren't imported. Choose one as the server.cfg to read it.</span></div>
                )}
                {plan.permissionLines > 0 && (
                  <div className="issue info"><span className="chip dim">Not imported</span><span className="t">{plan.permissionLines} permission line{plan.permissionLines === 1 ? "" : "s"} (add_ace, add_principal). Set up who can do what in Roles.</span></div>
                )}
                <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
                  <button className="btn primary" onClick={run}>Import into {bp.meta.name}</button>
                  <span className="muted small">
                    {plan.modsFromCfg || plan.mods.length ? "Replaces this Blueprint's mods" : "Keeps this Blueprint's mods"}
                    {plan.name ? ", name and server details" : ""}. Roles, rules and economy stay as they are.
                  </span>
                </div>
                {done && <p className="muted small" style={{ margin: 0 }}>{done.length ? `Imported, except: ${done.join(", ")}.` : "Imported. Undo (Ctrl+Z) brings back what was there."}</p>}
              </div>
            </section>
          )}
        </div>

        <aside className="grid">
          <section className="panel">
            <div className="panel-head"><h2>Ready for GTA V Enhanced?</h2></div>
            <div className="panel-pad grid" style={{ gap: 12 }}>
              {!enhanced ? (
                <p className="muted small" style={{ margin: 0 }}>Choose your server folder to see what needs work before moving to FiveM for GTA V Enhanced.</p>
              ) : enhanced.total === 0 ? (
                <p className="muted small" style={{ margin: 0 }}>No resources found. Choose the folder that has fxmanifest.lua files in it, usually <code>resources</code>.</p>
              ) : (
                <>
                  <div>
                    <div className="cost-line"><span>Resources checked</span><span className="num">{enhanced.total}</span></div>
                    <div className="cost-line"><span>Won't start</span><span className={`num ${enhanced.blocked.length ? "" : "muted"}`}>{enhanced.blocked.length}</span></div>
                    <div className="cost-line"><span>Assets to convert</span><span className="num">{enhanced.convert.length}</span></div>
                    <div className="cost-line"><span>Worth testing</span><span className="num">{enhanced.check.length}</span></div>
                  </div>
                  {[
                    { title: "Won't start on Enhanced", list: enhanced.blocked, chip: "pink" },
                    { title: "Convert with Alchemist", list: enhanced.convert, chip: "sun" },
                    { title: "Test before you switch", list: enhanced.check, chip: "dim" },
                  ].map((g) => g.list.length > 0 && (
                    <details key={g.title} className="enh-group">
                      <summary><span className={`chip ${g.chip}`}>{g.list.length}</span>{g.title}</summary>
                      <ul>
                        {g.list.map((f, i) => <li key={`${f.resource}-${i}`}><code>{f.resource}</code> {f.message}</li>)}
                      </ul>
                    </details>
                  ))}
                  {enhanced.nui > 0 && <p className="muted small" style={{ margin: 0 }}>{enhanced.nui} resource{enhanced.nui === 1 ? " has" : "s have"} in-game menus. Their callbacks are strict by default on Enhanced, so test them.</p>}
                  {!enhanced.blocked.length && !enhanced.convert.length && !enhanced.check.length && (
                    <p className="small" style={{ margin: 0, color: "var(--seafoam)" }}>Nothing RipTide can see stands in the way. Test on a separate Enhanced server before you move players.</p>
                  )}
                  <div className="notice"><LuTriangleAlert /><div>RipTide reads file names and manifests only, so this is what to look at, not a promise that everything runs. Cfx.re's guides: <a href="https://docs.fivem.net/docs/alchemist/" target="_blank" rel="noopener noreferrer">Alchemist</a> and <a href="https://docs.fivem.net/docs/developers/legacy-vs-enhanced/" target="_blank" rel="noopener noreferrer">what changed on Enhanced</a>.</div></div>
                </>
              )}
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
