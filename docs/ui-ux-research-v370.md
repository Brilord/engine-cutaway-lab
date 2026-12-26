# Engine Cutaway Lab v3.7.0 — UI/UX research, diagnosis and simplification ("focus")

The user asked for more research and a bolder simplification: *"더 연구하고 UI UX가 아직 복잡하니까 좀 계선하고"*. v3.4.0 split Simple/Pro and added KO/EN; v3.5.0 and v3.6.0 then added comparison, drag race, fault injection and exhaust tuning. This pass starts by measuring the real v3.6.0 screens (headless Chromium 1366×900 / 412×915 / 320×480, default first load), diagnoses what got crowded, and then removes the clutter without removing any feature.

## 1. Diagnosis of the v3.6.0 first screen (before)

Measured on the untouched v3.6.0 build (`before-*` screenshots; all counts are **visible** elements on the first frame):

| Metric (first screen) | Desktop Simple 1366×900 | Pixel 7 Simple 412×915 | 320×480 Simple |
|---|---|---|---|
| Buttons on screen | **30** | **27** | **24** |
| Status badges + fault badge | 5 + 1 | 5 + 1 | 4 visible of 5 + 1 (strip scrolls) |
| Visible text nodes | 80 | 39 | 36 |
| Numeric readouts (text nodes with digits) | 35 | 7 | 6 |
| Header height | 56 px | 46 px | 46 px |
| 3D cutaway height | **400 px (44 %)** | 525 px (57 %) | **109 px (23 %)** |
| Instrument cluster height | 221 px | 46 px | 42 px |
| Cluster footer (badges) | 34 px | 31 px | 31 px |
| Bottom cockpit bar | 70 px | **207 px (23 %)** | **192 px (40 %)** |

Pro first screen: 39 buttons / 137 text nodes / 55 numeric readouts on desktop.

### What was wrong

1. **Header was a control panel.** Brand + Compare + Sound + 한/EN + Pro mode + big mint **Switch engine** + `?` + `⚙` + Install = **7–9 controls**; on phones they squeezed next to the brand and the Simple bottom bar repeated Sound / language / Compare / Pro (and Settings repeated language and mode again).
2. **Same action in several places.** Switch engine existed as header button *and* stage-header button *and* a "Change" pill; Reset view / Orbit / Inspect existed both as floating stage tools and again in Engineering; Rev ceiling appeared in both Drive and Engineering; Sound, language and mode each had 2–3 entry points.
3. **Badges shouted "normal".** Five green badges (`Temp Normal 25°C`, `Knock Low 0%`, `Fuel Flowing`, `Brakes Normal 0%`, `Boost Idle 0.00 bar`) plus `Diagnose Healthy` plus an unlabelled `0.0 L/h · 100%` filled the 34 px footer — 7 items of all-green noise on an idle engine. On 320×480 the strip scrolled and the last badges were reachable only by swiping.
4. **Simple mode was not actually simpler for "understanding the engine".** Cutaway controls (playback speed, pause, step, explode/assemble, orbit, reset view, housing opacity) only existed in Pro → Engineering. Tapping a part in 3D in Simple showed a pill with the part name whose `›` went nowhere (the workspace panel is not rendered in Simple) — a dead end.
5. **Phones spent a third of the screen on chrome.** The Simple bottom bar (5-button gear row + pedals + 5-button quick row + orphan Pause) was 192 px at 320×480, leaving a 109 px 3D view. The gear row P R N D M (5 buttons) is a rarely changed setting.
6. **Dialogs were floating boxes with lots of prose.** Fault dialog printed SYMPTOM/CAUSE paragraphs for all three faults even when healthy; Compare, Drag and Fault were three different entry points (header button, cluster-footer badge).
7. **Jargon without context.** `0.0 L/h · 100%` (fuel flow · bench health), `D1 GEAR`, `Real-time · 0°/720°`, `Educational simulation` sat permanently on the first screen.

### Journey friction (taps to result, v3.6.0)

| Journey | v3.6.0 path | Taps | Friction |
|---|---|---|---|
| ① Pick an engine | Switch engine → Vehicles tab → card | **3** | Picker opens on generic engines; big mint button competes with the 3D view |
| ② Start · accelerate · hear it | Sound → Start → hold accelerator | **2 + hold** | Sound is a separate toggle (off by default) |
| ③ Cutaway / understand a part | Tap part → `›` (dead in Simple); controls in Pro → Engineering | 1 (name only) / **3** for controls | Cutaway tools unreachable in Simple; part info dead-ends |
| ④ Compare · drag · fault | Compare → Drag tab → Start; fault badge → toggle | 1–2 / **2–3** | Three different entrances; on 320 the fault badge can sit off-screen in the scrolling strip |

## 2. Simplification design (v3.7.0)

Principles: **one-focus-first** (3D cutaway is the hero), **progressive disclosure** (frequent controls in the thumb zone, everything else in one sheet), **quiet by default** (a calm engine shows one calm chip), **three core controls only**:

1. **Engine** — the bottom **engine chip**: tap the name to open the picker (now opening on the 7 stock vehicles with photos), tap **⇄** to switch to the next vehicle in **one tap** (cycles the 7 cars).
2. **Start / accelerate / sound** — **Start** now also starts engine sound unless the user explicitly muted it (one tap gives ignition + exhaust note); Sound stays a one-tap mute in the core bar; Brake + Accelerator are the big thumb-zone row.
3. **Lab (실험)** — one **Lab** sheet with four tabs: **Cutaway · Compare · Drag race · Faults**. It replaces the header Compare button, the fault dialog and the hidden Pro cutaway controls in Simple. The component sheet opens when you tap a part in 3D in Simple mode (name, plain-language description, live values, part chips).

### What changed

- **Header**: brand + one **⋯ More** button (48 px desktop / 40 px phone). More menu rows: Pro/Simple mode, Quick guide, Language, Workspace settings (quality, volume, exhaust tuning, tips, panel width, reset), Install/download. Version string moved into the menu footer.
- **Quiet status strip**: `statusSummary()` in `uiPrefs.js` returns only warn/danger badges and an actively boosting badge; while everything is normal the footer shows a single `● All normal` chip (tap → all five readings, values included). The diagnostics chip (`FaultBadge`) is **not rendered while healthy**; when a fault is active it appears in warn/danger colour and opens Lab → Faults. The unlabelled `L/h · %` metric now lives in Pro only.
- **Simple instrument cluster (desktop)**: rpm + speed dials and hp/torque/gear only; mini meters and the data-page switcher are Pro-only. Dials shrink 204→150 px max so the 3D view gains height. Phone Simple strip (gear · km/h · RPM · hp) unchanged.
- **Stage**: the title is plain text (engine switching is the bottom chip only); the floating view tools, colour legend and the long hint line are Pro-only in Simple; at most one small hint line ("Tap a part to learn it · drag to orbit", or the slow-motion state when set). Tapping a part in Simple opens the **Component sheet** instead of a dead-end pill.
- **Bottom bar (both modes)**: `[Engine chip |⇄] [Start] [Sound] [Lab]` · `[Gear] [Brake] [Accelerator]` · Pro additionally `[Drive][Engine][Dyno][Testing][Systems][Pause]` on phones (desktop keeps the mode rail, the P R N D M selector and Pause in the bar). On phones the gear selector is a compact **gear chip (D ⌄)** that opens a 44 px P/R/N/D/M popover; in M mode the −/+ paddles appear next to it. Every phone bar button is ≥44 px; the bar is 123 px (Simple) instead of 192–207 px.
- **Dialogs**: all `workDialog` sheets are **bottom sheets on phones** (full width, rounded top, ≤92 dvh); desktop keeps centred dialogs. Lab is one sheet (`labDialog`) with four role=tab tabs (remembers the last tab; the fault chip jumps straight to Faults). Component sheet (`partDialog`) and More menu (`moreDialog`) follow the same pattern.
- **Picker**: opens on **Vehicles (7)** first; Engines (31) and All (38) are one tab away; search unchanged. Recent list unchanged.
- **Pro mode**: everything is still there — workspace rail (desktop) / 6-button phone tab row, all workspace panels, sliders, dyno, tests, systems, Part tag → Engineering, Pause, fuel metric, stage tools, fault sliders in the Drive workspace.

### Before → after numbers (same harness, v3.7.0 build)

| Metric | Desktop Simple | Pixel 7 Simple | 320×480 Simple |
|---|---|---|---|
| Buttons on screen | 30 → **16** | 27 → **10** | 24 → **10** |
| Badges on an idle engine | 6 → **0** (+1 quiet chip) | 6 → **0** (+1) | 5 → **0** (+1) |
| Visible text nodes | 80 → **51** | 39 → **22** | 36 → **21** |
| Numeric readouts | 35 → **29** | 7 → 6 | 6 → 6 |
| Header height | 56 → **48** | 46 → **40** | 46 → **40** |
| 3D cutaway height | 400 → **511 px (+28 %)** | 525 → **602 px (+15 %)** | 109 → **180 px (+65 %)** |
| Instrument cluster | 221 → **163** | 46 → 46 | 42 → 42 |
| Bottom bar | 70 → **64** | 207 → **123 px (−41 %)** | 192 → **123 px (−36 %)** |

Pro first screen (desktop): 39 → 30 buttons, 137 → 120 text nodes, 3D 400 → 422 px (header/footer slimmed; cluster unchanged, all Pro widgets kept). Phone Pro: the unified bar is 163 px (Simple 123) so the 3D view is 452 px on Pixel 7 (was 509) and 81 px at 320×480 (102) — the cost of putting Engine/Start/Sound/Lab and the 5 workspace tabs in one bar; when a workspace panel is opened on a short portrait screen the analog cluster hides so the panel + 3D stay usable.

### Journey friction (v3.7.0)

| Journey | v3.7.0 path | Taps |
|---|---|---|
| ① Pick an engine | engine chip → vehicle card (picker opens on Vehicles) — or chip **⇄** for the next car | **2** / **1** |
| ② Start · accelerate · hear it | Start (sound starts with it) → hold accelerator | **1 + hold** |
| ③ Understand a part / cutaway | tap part in 3D → component sheet; Lab → Cutaway (default tab) for playback, pause, step, explode, orbit, reset, opacity | **1** / **2** |
| ④ Compare · drag · fault | Lab → tab (remembers last tab) → act; an active fault shows its chip → Lab Faults directly | Compare **2**, drag **2** + Start, fault **3** (**2** with active chip) |

Compare and fault-from-healthy take one extra tap compared with v3.6.0's dedicated header/footer buttons; in exchange the first screen loses 14 buttons and the all-green badge noise, and everything "view & experiment" lives in one predictable place.

## 3. Implementation file map

- New: `src/LabDialog.jsx` (4-tab Lab sheet + cutaway controls), `src/PartSheet.jsx` (component sheet), `src/MoreDialog.jsx` (menu), `tests/v370-improvements.test.js`, `docs/ui-ux-research-v370.md`.
- Changed: `src/Workbench.jsx` (slim header, unified bottom bar, engine chip, phone gear chip/popover, Lab/Part/More/Install wiring, settings trimmed to quality/volume/exhaust/width/tips), `src/EngineStage.jsx` (plain title, Pro-only tools/legend/partTag/fuel metric, quiet footer), `src/UiWidgets.jsx` (`StatusBadges` quiet strip + popover), `src/FaultDiagnostics.jsx` (`FaultBadge` hidden while healthy, `FaultPanel` for the Lab), `src/CompareDialog.jsx` (`ComparePanel` for the Lab), `src/Showroom.jsx` (opens on Vehicles), `src/InstallControl.jsx` (`InstallDialog` top-level + native check), `src/EngineControls.jsx` (icons: dots, flask, globe, list, download), `src/useEngineLab.js` (ignition starts audio unless muted), `src/uiPrefs.js` (V3.7 strings, tips, `statusSummary()`, `shouldStartAudioOnIgnition()`), `src/powertrainCatalog.js` (`nextStockVehicleId()`, `vehicleChipName()`, `engineChipName()`, `compactPowertrainName()`), `src/workbench.css` (v3.7 focus UI section + responsive refinements), `scripts/smoke.mjs`, `package.json`, `CHANGELOG.md`, `README.md`.

## 4. Verification

- `npm test` — **240/240** Node tests (230 existing + 10 new in `tests/v370-improvements.test.js`: quiet status summary, ignition-sound rule, 1-tap vehicle cycle, short chip labels, EN/KO string coverage, quick-guide content, header/bar structural contract, More menu single entry, Simple folds, Showroom/Lab/CSS contract). `tests/v360-improvements.test.js` version assertion bumped to V3.7.
- `npm run build` — production bundle + single-file `dist/downloads/Engine-Lab-Full.html` (V3.7).
- `node scripts/smoke.mjs` (Playwright Chromium) — **PASS**: desktop 1366×900 (Simple quiet status + popover, quick guide via More, KO/EN via More, sound, Lab cutaway/compare/drag race/faults, part sheet by tapping 3D, 1-tap ⇄ switch, More menu, Pro rail + all workspaces, settings exhaust tuning via More, gear M paddles, dyno, thermal, benchmarks, install download), Pixel 7 (ignition auto-sound + explicit mute, gear popover, Lab compare/drag/faults fit, Pro sliders, Korean, back to Simple), 320×480, 915×412 landscape and the offline standalone file.
- Visual review of before/after screenshots at 1366×900, 412×915 and 320×480 (Simple/Pro, Lab tabs, More menu, picker, part sheet, Korean).

## 5. Limitations (as is)

- All UI verification is headless Chromium (SwiftShader). Real-phone touch feel, safe-area insets and audible playback of the auto-started sound were not tested on a physical device.
- The English engine names (e.g. "0.25 L · Single cylinder") remain untranslated in Korean, as in earlier versions; only UI chrome and explanations are localised.
- On 320×480 Pro with a workspace panel open the analog cluster is hidden to keep the panel and 3D visible; the full cluster returns when the panel is collapsed.
- Phone Pro's unified bar is 40–56 px taller than v3.6's compact Pro bar; the 3D view is correspondingly smaller on phones in Pro mode (Simple mode gained height).
- None of the physics, audio synthesis, vehicle data, fault coefficients or drag/benchmark numbers changed in this release.
