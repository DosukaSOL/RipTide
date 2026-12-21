<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="brand/logo-animated-dark.svg">
    <img src="brand/logo-animated-light.svg" alt="RipTide" width="440">
  </picture>
</p>

<p align="center">
  <b>Every tool for your GTA life. One app.</b><br>
  The official map of Leonida, real benchmarks, crew plans, a no-code server studio and multi-monitor workspaces. Built for GTA VI on PC.
</p>

<p align="center">
  <img alt="Status: preview" src="https://img.shields.io/badge/status-preview-FFB36B?style=flat-square&labelColor=130F26">
  <img alt="Interactive Map: official GTA VI map" src="https://img.shields.io/badge/map-official%20Leonida-3DF2D0?style=flat-square&labelColor=130F26">
  <img alt="GTA V on FiveM: server.cfg export" src="https://img.shields.io/badge/GTA%20V%20%2F%20FiveM-config%20export-3DF2D0?style=flat-square&labelColor=130F26">
  <img alt="GTA VI on PC: waiting on Rockstar" src="https://img.shields.io/badge/GTA%20VI%20on%20PC-waiting%20on%20Rockstar-FF4F9A?style=flat-square&labelColor=130F26">
  <img alt="License: all rights reserved" src="https://img.shields.io/badge/license-all%20rights%20reserved-A69DC9?style=flat-square&labelColor=130F26">
</p>

<p align="center">
  <a href="https://dosukasol.github.io/RipTide/app/?shell=tools"><b>Open in your browser</b></a>
  &nbsp;·&nbsp;
  <a href="https://dosukasol.github.io/RipTide/#download"><b>Download for Windows, macOS and Linux</b></a>
  &nbsp;·&nbsp;
  <a href="https://dosukasol.github.io/RipTide/"><b>Website</b></a>
  &nbsp;·&nbsp;
  <a href="https://dosukasol.github.io/RipTide/#trailer">Trailer</a>
  &nbsp;·&nbsp;
  <a href="https://discord.gg/N88znNpSgC">Discord</a>
</p>

---

> [!IMPORTANT]
> **We're building ahead of GTA VI on PC.** GTA VI is out on consoles, and RipTide's Interactive Map already uses the official map of Leonida. Rockstar hasn't announced the PC release, GTA VI Online, or how community servers will work, so everything that needs the game on PC waits for that. Press reports point to PC in early 2027 and online no earlier than summer 2027; neither is confirmed. Unofficial GTA VI multiplayer projects exist, but they need ports of a leaked console build, so RipTide doesn't support them.
>
> Expect **lots of updates and some big changes** as we learn more about GTA VI on PC and GTA VI Online. Until then, RipTide Studio designs GTA V servers and exports their FiveM `server.cfg`, and every Blueprint you design is made to move to GTA VI when support lands.

<p align="center">
  <img src="docs/screenshots/tools-map-full.png" alt="RipTide Tools Interactive Map showing the official map of Leonida with place markers, progress and filters" width="100%">
</p>

## What is RipTide?

RipTide is one app for your whole GTA setup. Its tools live side by side, stay running while you switch between them, and pop out onto a second monitor when you want them there. Everything runs on your PC: no account, nothing uploaded, and nothing that touches the game.

| Tool | What it does |
| --- | --- |
| **Today** | Say how long you've got and get a short list from goals you set yourself, with the reason for each pick, a session checklist, a summary at the end and routes between places. Distances are straight lines; RipTide never reads the game or ticks anything off for you. |
| **Journal** | Notes and milestones with tags and places, next to everything you finished in Today, in one searchable timeline. Deleted notes can be restored for 30 days. |
| **Garage** | The vehicles you own or want, properties with their spaces, and savings goals, with your own prices. "Hunt in Today" turns a wanted car into a goal. |
| **Interactive Map** | The official map of Leonida with 1,028 places to find in nine categories, your own map image, or RipTide's schematic grid. Also works as a plain list. Search, region filters, found tracking across up to eight playthroughs, favourites, your own markers, Add to Today, routes and a second-screen pop-out. |
| **ViceLab** | Real frame times from PresentMon, CapFrameX, MangoHud, OCAT and FrameView: average FPS, 1% and 0.1% lows, stability. Screenshot compare and settings picked from your own runs. |
| **Heist Ops** | Plan the job with your crew: roles, phases, checklists and shared notes. Share a plan as a file. |
| **RipTide Studio** | Design a roleplay or community server without code, check it fits together, and export its FiveM `server.cfg`. More below. |
| **Workspaces** | Detach tools into their own windows. They remember where they were and come back on screen if a monitor is unplugged. |

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/tools-map.png" alt="Interactive Map zoomed into Vice Beach with Y Vice City selected and its place details"><br><sub><b>Interactive Map.</b> Real places, real details, marked found in one click.</sub></td>
    <td width="50%"><img src="docs/screenshots/tools-vicelab.png" alt="ViceLab frame-time chart with average FPS, 1% low FPS and frame-time stability"><br><sub><b>ViceLab.</b> 1% lows from your own captures, not guesses.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/tools-heist.png" alt="Heist Ops crew plan with assigned roles and a four-phase timeline"><br><sub><b>Heist Ops.</b> Roles, phases and checklists for your crew.</sub></td>
    <td><img src="docs/screenshots/tools-home.png" alt="RipTide Tools home with every tool and the tools that are running"><br><sub><b>Home.</b> Every tool, and what's running.</sub></td>
  </tr>
</table>

What works today, what's a demonstration and what waits for GTA VI on PC: **[docs/TOOLS.md](docs/TOOLS.md)**.

## Why RipTide

- **All in one app.** Every tool in one window, one workspace.
- **Two screens, one setup.** Pop any tool out and it remembers where it was.
- **Stays on your PC.** No account needed, nothing is uploaded.
- **Never touches the game.** No memory reads, no injection, no bots. ViceLab only reads files your capture tool saved.
- **Honest data.** Numbers come from your own runs, map data is credited, nothing is made up.
- **Getting ready for GTA VI on PC.** Support comes when the PC release and Rockstar's own tools allow it.

## RipTide Studio

Running a good server today means juggling a dozen config files, a Discord bot, a hosting panel, a spreadsheet for the economy and a rules doc nobody reads. Studio puts all of it in one place.

You describe your server once as a **Blueprint**: rules, roles, economy, mods, visuals, who can join. RipTide checks that it all fits together, shows you what will happen before players arrive, and builds it for your server. No scripting needed, and nothing hidden if you do know how.

<p align="center">
  <img src="docs/screenshots/overview.png" alt="RipTide Studio overview: server summary, launch readiness shown as a rising sun, checklist, and the server.cfg it builds" width="100%">
</p>

### What Studio does differently

Most of these already work in the preview. Each row says when something isn't built yet, and [docs/INTEGRATIONS.md](docs/INTEGRATIONS.md) has the full list.

| | |
| --- | --- |
| **Economy forecast** | Simulates 60 days of your players' wallets before launch, so you see inflation and broke newcomers coming. Inside the forecast, autopilot can nudge taxes to keep things steady. |
| **Plain-English rulebook** | Write *"Police need at least 4 officers online before bank robberies."* RipTide reads the rules it understands into machine-readable form, leaves the rest to staff, and produces one rules page plus a Discord post preview that never drift apart. RipTide doesn't post to Discord yet, and in-game enforcement needs a RipTide server runtime, which doesn't ship yet. |
| **Mod compatibility check** | Spots duplicate systems, missing dependencies and wrong-game mods *before* you install, with one-click fixes and a worked-out start order. |
| **Import your server** | Pick an existing server.cfg or server folder and RipTide reads it into your Blueprint: name, slots, tags, game build and the catalog mods it starts. It's read on your device, and license keys and passwords are left out. |
| **Ready for GTA V Enhanced?** | The same import checks your resources folder for what needs work on FiveM for GTA V Enhanced: escrowed resources that won't start, Legacy 3D assets to convert with Alchemist, C#, Mumble voice and graphic mods. |
| **Launch readiness** | A single score, drawn as a sun rising over the water. At 100 it clears the horizon. |
| **Preview servers** | Branch your server, let staff test a change, then merge it. Coming with RipTide hosting. |
| **Share codes** | Turn a whole server into a code that others can remix, with `riptide share` and `riptide import` in the CLI. |
| **Engine-agnostic Blueprints** | The same Blueprint exports FiveM config today and is designed to move to GTA VI later. Only the adapter changes. |

<table>
  <tr>
    <td width="50%"><img src="docs/screenshots/economy.png" alt="Economy forecast chart with tax and job controls"><br><sub><b>Economy.</b> Wallet forecast, taxes, jobs and autopilot.</sub></td>
    <td width="50%"><img src="docs/screenshots/rulebook.png" alt="Rulebook editor with plain-English rules sorted into parsed rules and staff rules"><br><sub><b>Rulebook.</b> Write it in English, see what RipTide can read.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/mods.png" alt="Mods screen with real FiveM resources, their folder names, sources and licences, and a one-click fix for a conflict"><br><sub><b>Mods.</b> Real resources, with conflicts caught and fixed.</sub></td>
    <td><img src="docs/screenshots/roles.png" alt="Roles permission matrix showing inherited permissions"><br><sub><b>Roles.</b> Who can do what, inheritance at a glance.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/world.png" alt="World and look screen with a live neon city preview"><br><sub><b>World & look.</b> Time, weather, streets and a live visual preview.</sub></td>
    <td><img src="docs/screenshots/deploy.png" alt="Deploy screen with game targets, the FiveM edition, and a check-and-build log"><br><sub><b>Deploy.</b> Check your Blueprint and download server.cfg.</sub></td>
  </tr>
  <tr>
    <td><img src="docs/screenshots/import.png" alt="Import server screen reading a server folder, listing what RipTide found, the secrets it left out, and a GTA V Enhanced check"><br><sub><b>Import server.</b> Bring your FiveM server in and check it for GTA V Enhanced.</sub></td>
    <td><img src="docs/screenshots/joining.png" alt="Joining screen with whitelist, Discord, account age and application questions"><br><sub><b>Joining.</b> Who gets in, and how.</sub></td>
  </tr>
</table>

### What you can plug in

Frameworks, inventories, voice, phones, HUDs, housing, garages, jobs, police and EMS tools, interiors, clothing, anti-cheat, admin panels, Discord, streaming tools, stores, analytics, visual presets and accessibility. The full map, with what works today and what's waiting on GTA VI, lives in **[docs/INTEGRATIONS.md](docs/INTEGRATIONS.md)**.

## Try it

- **In your browser or on your phone:** [open RipTide Tools](https://dosukasol.github.io/RipTide/app/?shell=tools). Nothing to install, everything stays on your device, and you can add it to your home screen to use it offline.
- **Desktop app:** [download it](https://github.com/DosukaSOL/RipTide/releases/latest) for Windows, macOS or Linux. Your data is saved as files in `Documents/RipTide`, it works offline, it never gets cleared with your browser data, and it updates itself with one click when a new version is out. The builds aren't code-signed yet, so the first launch shows a warning: on Windows click **More info → Run anyway**, on macOS right-click the app and choose **Open**.
- **Stay safe:** RipTide doesn't contain or run GTA VI. There's no PC version of GTA VI yet, and "GTA 6 PC downloads" are fake and often steal accounts. Only download RipTide from its [GitHub releases](https://github.com/DosukaSOL/RipTide/releases), where every file is listed in `SHA256SUMS.txt`.

To run it yourself, you'll need Node 20 or newer.

```bash
npm install
npm run build
npm test
npm run e2e   # browser tests, needs Playwright

# Open the app at http://127.0.0.1:5173 (add ?shell=tools for RipTide Tools)
npm run dev

# Or build the website and the app together at http://127.0.0.1:4173
npm run site

# Or use the CLI
npm run riptide -- check examples/neon-coast.riptide.json
npm run riptide -- forecast examples/neon-coast.riptide.json
npm run riptide -- build examples/neon-coast.riptide.json --target fivem --out dist/neon-coast
```

The app runs entirely on your machine or in your browser and never uploads your data. The only network request is the desktop app asking GitHub whether a new version is out, which you can switch off. Hosted deploys are a simulation until RipTide hosting opens.

## How it's built

```mermaid
flowchart LR
  T[RipTide Tools] --> S[RipTide Studio]
  T --> M[Map · ViceLab · Heist Ops · Workspaces]
  S --> B((Blueprint))
  C[riptide CLI] --> B
  B --> K{Checks}
  K -->|compatibility,<br>economy, readiness| B
  B --> F[FiveM adapter]
  B --> G[GTA VI adapter]
  G -. waiting on Rockstar .-> V[GTA VI servers]
  F --> H[Your server]
```

- **`packages/core`**: the Studio engine. Blueprint schema, catalog of real resources, compatibility, economy simulation, rulebook compiler, readiness, share codes, diffs and adapters. No UI, fully tested.
- **`packages/tools`**: logic for the other tools: frame-time parsing and stats, heist plans, map places and packs, window layout recovery, validated storage. Fully tested.
- **`packages/cli`**: `riptide` on the command line, for people who like files and git.
- **`apps/studio`**: the app itself, with RipTide Tools and Studio.
- **`desktop`**: the desktop app for Windows, macOS and Linux, saving data as files. See [docs/design/desktop-shell.md](docs/design/desktop-shell.md).
- **`site`**: the website, published to GitHub Pages with the app at `/app/`.

More detail in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Roadmap

- [x] Blueprint format, compatibility check against real FiveM resources
- [x] Economy forecast with autopilot
- [x] Plain-English rulebook with a rules page and a Discord post preview
- [x] FiveM `server.cfg` export (mods, roles, settings), for GTA V Legacy or Enhanced
- [x] Import an existing FiveM server, with a GTA V Enhanced check
- [ ] RipTide server runtime: applying world, economy and rules in-game
- [x] Studio design and startup animation
- [x] RipTide Tools preview: ViceLab, Heist Ops, Interactive Map, Workspaces
- [x] Official map of Leonida with places, found tracking and playthroughs
- [x] Website with the app in your browser
- [x] Desktop app for Windows, macOS and Linux, saving to files
- [ ] Live crew rooms for Heist Ops
- [ ] Discord bot: role sync, applications, rules post
- [ ] RipTide hosting with preview servers and rollbacks
- [x] One-click desktop updates
- [ ] Signed installers
- [ ] **GTA VI on PC: benchmarks, presets and the server adapter, the moment Rockstar's PC tools exist**

The longer version is in [docs/ROADMAP.md](docs/ROADMAP.md).

## FAQ

**Is it free?** Yes. The preview is free to use, in your browser or on your own machine.

**Is this made by Rockstar?** No. RipTide is an independent project and isn't affiliated with Rockstar Games, Take-Two or Cfx.re. "Official map" means the map Rockstar released, not that Rockstar endorses RipTide.

**Does it work with GTA VI right now?** The Interactive Map does: it uses the official map of Leonida. Everything that needs the game on PC, like benchmarks and servers, waits for GTA VI on PC, which Rockstar hasn't announced yet.

**Can I run a GTA VI server today?** Not in any official way. Rockstar hasn't announced GTA VI Online, a PC version or server tools. Community multiplayer projects exist, but every player needs an unofficial port of a leaked console build, which Take-Two is having taken down, so RipTide won't support them. To run your own server today, use FiveM on GTA V: RipTide Studio builds its server.cfg, and can import the one you have.

**Where is my data saved?** In the desktop app, as files in `Documents/RipTide`, with a backup of each. In the browser, in that browser's storage on your device. Nothing is ever uploaded, and you can export a backup in Settings.

**Is it safe to use with my game?** RipTide never reads game memory, injects anything or automates gameplay. ViceLab only reads capture files your own tools saved.

**Will RipTide follow Rockstar's rules for community servers?** Yes. We follow the platform's terms, including its rules on monetization, and refuse leaked or stolen assets.

**Is it open source?** Not right now. The code is public so you can see what we're building, but all rights are reserved. That may change later.

## License

Copyright © 2026 Dosuka. All rights reserved. See [LICENSE](LICENSE).

The Interactive Map isn't ours: the map of Leonida is © Rockstar Games, and the place data comes from [gtadb.org](https://map.gtadb.org) and contributors under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Details in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Grand Theft Auto, GTA V and GTA VI are trademarks of their respective owners and are mentioned only to describe compatibility.

<p align="center"><sub>Made by <a href="https://github.com/DosukaSOL">DosukaSOL</a>, creator of PushFPS. Built for the people who keep the city running after midnight.</sub></p>
