# Full Spectrum Audit: Kwarto ni Jaztin (personal website)

**Date**: 2026-11-22
**Mode**: Repo Health (the live code: GitHub `main` with Room v2 merged, plus this session's uncommitted fixes, on branch `site-polish`)
**Source**: `site-polish` (from `origin/main` 29e6ea2)
**Lenses Run**: 9/10
**Lenses Skipped**: Backend Engineer (a static site: no server, no Rust/Tauri)

How it was checked: the code was read, the site was run in a browser (desktop 1440×900 and phone 375×812, keyboard-only on the landing page), the production build and lint were run, and the live site's headers were fetched from GitHub Pages.

---

## Master Verdict: APPROVE WITH CHANGES

The site is well built: content is separated from presentation, unfinished details never reach visitors, the room is baked so it runs on modest hardware, it has a no-JavaScript résumé version, and failures of outside services (weather, posters) fall back gracefully. The changes that matter are about **keyboard users**: nothing in the 3D room can be opened without a mouse or touch, and Tab moves focus to content that isn't on screen. Beyond that, the repo had drifted from GitHub (fixed by working on a branch from GitHub's `main`), and there are a few performance and polish wins.

## Verdict by Lens

| # | Lens | Verdict | Critical | Recommendations |
|---|------|---------|----------|-----------------|
| 1 | Design Engineer | APPROVE WITH CHANGES | 0 | 3 |
| 2 | UX Engineer | APPROVE WITH CHANGES | 1 | 3 |
| 3 | Frontend Engineer | APPROVE | 0 | 2 |
| 4 | Backend Engineer | Skipped | – | – |
| 5 | Structural Engineer | APPROVE | 0 | 3 |
| 6 | Repo Maintainer | APPROVE WITH CHANGES | 1 | 3 |
| 7 | Production Readiness | APPROVE WITH CHANGES | 1 | 3 |
| 8 | DX Engineer | APPROVE | 0 | 2 |
| 9 | Performance Engineer | APPROVE WITH CHANGES | 0 | 2 |
| 10 | Accessibility Engineer | NEEDS REWORK | 2 | 4 |

## All Critical Issues (Must Fix)

| # | Issue | Lens(es) | File(s) | Impact | Fix |
|---|-------|----------|---------|--------|-----|
| C1 | The room's 12 objects (including the computer, the way into the projects) open only by mouse or touch: they are 3D meshes picked by raycast, and their labels are plain `div`s | A11y, UX | `room/BakedScene.tsx` (HoverLabel), `App.tsx` | Keyboard and screen-reader users can look around but can't open anything in the room | Add a keyboard path: a "Things in the room" list of real buttons (hidden until focused) that calls each object's `onClick` |
| C2 | On the landing page, Tab moves focus into the simple version's links, which are below the fold, and the landing scroll-snap doesn't follow focus | A11y, UX | `App.tsx` (`useLandingSnap`) | The focused element is invisible (WCAG 2.4.7 / 2.4.11) | When focus enters `#simple` while on the welcome screen, glide to the simple version |
| C3 | The local repo had diverged from GitHub: Room v2 was merged and the README edited on GitHub, and local `main` was 19 commits behind with rewritten history | Prod, Repo | git | Publishing from local `main` would have conflicted or overwritten Room v2 | Done: work moved to `site-polish` from `origin/main`. Publish from there. |
| C4 | `README.md` on GitHub is empty. The commit "Revise README…" deleted all 39 lines, though its message says it added detail | Repo | `README.md` | The repo page tells visitors nothing | Done: restored, with this session's notes added. Update the room description for v2. |

## Cross-Cutting Concerns

| Concern | Flagged By | Root Cause | Unified Fix |
|---------|-----------|------------|-------------|
| Keyboard parity | A11y, UX, Design | The site was designed pointer-first (3D picking, edge-hover, swipe); keyboard support was added only in places (← →, Esc on the corkboard) | One keyboard model: a focusable list of room objects, Esc closes any card or overlay, a visible focus style everywhere |
| Motion | A11y, Design | `prefers-reduced-motion` is handled for the scroll glide and a few CSS animations, but not for the camera (fly-in, landing drift, edge pan, spring head) or the remaining keyframes | Read the media query once (`reducedMotion()`), snap the camera instead of flying, and freeze the drift and the label bob |
| Design tokens | Design, Structural | Palette tokens exist, but ~30 one-off hex values and a second set of `--paper/--ink` values inside `.sv` grew alongside them | `DESIGN.md` names every role. Move the one-offs into named tokens. |

## All Recommendations

| # | Recommendation | Lens | File(s) | Fix |
|---|---------------|------|---------|-----|
| R1 | No designed focus style. Only `.desk-icon` has `:focus-visible`; everything else shows the browser default ring | Design, A11y | `index.css` | Global `:focus-visible` in the film palette (2px tungsten outline, 2px offset) |
| R2 | Reduced motion misses the camera and several keyframes (`bob`, `rise`, `pop`, `fade-in`, `sweep`) | A11y, Design | `FirstPersonRig.tsx`, `index.css` | See Cross-Cutting: Motion |
| R3 | The room's object card (`role="dialog"`) doesn't take focus or close on Esc; the Scenes call sheet doesn't close on Esc | A11y, UX | `App.tsx`, `guide.tsx` | Focus the close button on open, Esc closes, return focus afterwards |
| R4 | Browser Back leaves the site from inside the room or desktop (URL state uses `replaceState` only) | UX | `App.tsx` | `pushState` on entering the room or desktop, and a `popstate` listener that steps back out |
| R5 | TypeScript `strict` is off, though the code already passes `--strict` with zero errors | Frontend | `tsconfig.app.json` | Turn on `"strict": true` (free) |
| R6 | All three lightmaps (day, night and cozy: 1.5 MB) download up front; only one is shown | Perf | `room/BakedScene.tsx` | Load the current one first, the others after the room is up |
| R7 | `room_baked.glb` is 5.1 MB (2.0 MB gzipped on the wire), and 4.2 MB of it is uncompressed geometry | Perf | `public/room/room_baked.glb` | Meshopt compression (drei's `useGLTF` already decodes it). Keep lightmap UVs at 16-bit and re-check for seams. |
| R8 | The deploy workflow still builds a `/v2/` preview from `room-v2`, which no longer exists | Prod, Repo | `.github/workflows/deploy.yml` | Remove the step |
| R9 | `site/README.md` is the Vite starter template | DX, Repo | `site/README.md` | Replace with a pointer to the root README |
| R10 | One-off colours and duplicate token values | Design | `index.css` | Via `DESIGN.md` (see Cross-Cutting) |
| R11 | `profile.md`/`llms.txt` are built by hand in `prerender.mjs`, repeating `Plain.tsx`'s content choices | Structural | `scripts/prerender.mjs`, `plain/Plain.tsx` | Share one "public profile" selector in `data/publish.ts` |
| R12 | `Desktop.tsx` ↔ `apps.tsx` import each other (types one way, components the other) | Structural | `desktop/` | Move the shared types (`AppId`, `OpenApp`) to `desktop/types.ts` |
| R13 | WebGL context loss (phones backgrounding the tab) isn't handled; the room can come back black | Prod | `room/Room.tsx` | On `webglcontextlost`, remount the canvas or show the simple version |
| R14 | No `404.html`, so a mistyped URL gets GitHub's generic 404 | Prod | `public/` | A small 404 in the film style that links home and to `/#simple` |
| R15 | Oxlint reports ~40 warnings (mostly the React Compiler rules `immutability`/`refs`/`set-state-in-effect` on deliberate three.js mutation, plus 3× `only-export-components`) | Repo | `room/*`, `App.tsx` | Turn off the compiler rules that don't fit imperative three.js code in `.oxlintrc.json`, then keep the count at zero |
| R16 | Dock buttons are named only by `title` | A11y | `desktop/Desktop.tsx` | Add `aria-label` |

---

# Lens Reports

---

## 1. Design Engineer

**Verdict**: APPROVE WITH CHANGES

**Summary**: a strong, specific visual concept (the site as a film: letterbox bars, viewfinder corners, slate cards, a press-kit résumé), carried through consistently. The gaps are in the system behind it, not the look.

### Files Reviewed
| File | Visual Role | Risk |
|------|-------------|------|
| `site/src/index.css` (2,191 lines) | All styling, tokens on `:root` | Medium: one large file with one-off values |
| `site/src/App.tsx` | Landing, HUD, room cards | Low |
| `site/src/plain/Plain.tsx` | Press-kit simple version | Low |
| `site/src/desktop/*` | Darkroom desktop | Low |

### Critical Issues
None.

### Recommendations
| # | Issue | File(s) | Why | Fix |
|---|-------|---------|-----|-----|
| 1 | No designed `:focus-visible`; only `.desk-icon` has one | `index.css` | The default ring clashes with the film look and is thin on cream buttons | A global focus style from the palette |
| 2 | ~30 one-off hex values (traffic-light dots, terminal greens, `#fff` ×7) and a second `--paper/--ink` set inside `.sv` | `index.css` | Fragments the palette; the press kit's paper isn't the root `--paper` | Name each role in `DESIGN.md` and tokenise |
| 3 | Reduced motion covers only 3 animations | `index.css` | `bob`, `rise`, `pop`, `fade-in` and `sweep` still run | Add them to the reduced-motion block |

### Nice-to-Haves
| # | Suggestion | Rationale |
|---|------------|-----------|
| 1 | Radius scale: 0 (film elements), 6, 10/12, 999 (pills), 50% | Already mostly followed; write it down |

### Design System Compliance
Tokens exist for the film palette (`--night`, `--cream`, `--tungsten`, `--rec`, `--subtitle`) and the paper theme (`--paper`, `--ink`, `--muted`, `--line`). Dark mode switches the paper theme via `prefers-color-scheme`. The simple version is intentionally light-only (a printed press kit) and redefines its own tokens locally. Fine as a choice, but it should be a documented one.

### Visual State Coverage
| Element | Hover | Focus | Active | Disabled | Loading | Empty | Error | Dark Mode |
|---------|-------|-------|--------|----------|---------|-------|-------|-----------|
| `.btn--cine` / `.btn--ghost` | ✓ | default only | – | n/a | n/a | n/a | n/a | ✓ (always dark) |
| `.btn` (desktop) | ✓ lift | default only | – | n/a | n/a | n/a | n/a | ✓ |
| Desk icons | ✓ | ✓ | – | n/a | n/a | n/a | n/a | ✓ |
| Room labels | ✓ glow | ✗ not focusable | – | n/a | n/a | n/a | n/a | ✓ |
| Room loading | n/a | n/a | n/a | n/a | ✓ "Setting up the room…" | n/a | ✓ falls back to the realtime room | ✓ |
| Resume window | n/a | n/a | n/a | n/a | ✓ | ✓ "coming soon" | ✓ | ✓ |
| Simple version links | ✓ | default only | – | n/a | n/a | ✓ TODOs hidden | n/a | light only (by design) |

### Verdict Details
- Design Token Fidelity: CONCERNS (one-offs)
- Visual State Coverage: CONCERNS (focus)
- Dark Mode Parity: PASS
- Animation Quality: PASS (transform and opacity, custom easing), with reduced motion partly covered
- Visual Consistency: PASS

---

## 2. UX Engineer

**Verdict**: APPROVE WITH CHANGES

### User Journey Map
1. Land on the welcome page; the room drifts behind the title. **OK**
2. Choose: "Enter the room" (main action) or scroll for the simple version. **OK**: one clear primary action
3. The room loads ("Setting up the room…"), then the camera flies in. **OK**
4. Director's commentary on the first visit walks you around. **OK**: good onboarding
5. Look around (arrows, edge hover, swipe, shot list). **OK**
6. Open objects by clicking what glows. **OK** with a pointer · **FAIL** by keyboard (C1)
7. Click the monitor and lean into the desktop; open apps. **OK** with a pointer · **FAIL** by keyboard
8. Leave: "← Room" or the dock button. **OK** · browser Back leaves the site. **WARN** (R4)
9. Close an object card: × button. **OK** · Esc does nothing. **WARN** (R3)
10. Simple version: Tab from the landing page lands on links that aren't on screen. **FAIL** (C2)

### Critical Issues
| # | Issue | Step | Impact on User | Fix |
|---|-------|------|----------------|-----|
| 1 | No keyboard path to room objects or the computer | 6–7 | The main content is unreachable without a pointer | Focusable list of room objects |

### Recommendations
| # | Issue | Impact | Fix |
|---|-------|--------|-----|
| 1 | Back button leaves the site | Visitors who press Back to "step out" lose the site | `pushState` and `popstate` |
| 2 | Esc is inconsistent (works on the corkboard and credits, not on object cards or the call sheet) | Broken muscle memory | Esc closes the topmost layer everywhere |
| 3 | Tab on the landing page goes off-screen | See C2 | Follow focus |

### Interaction Consistency Check
Close buttons, the slate and the shot list are consistent. The one inconsistency is Esc, which works on the corkboard close-up and the credits but nowhere else.

### Verdict Details
- Discoverability: PASS (commentary, glowing labels, scenes slate)
- Flow Completeness: CONCERNS (keyboard)
- Error Recovery: PASS (loading safety nets, realtime fallback, no-WebGL fallback)
- Feedback & Status: PASS
- Consistency: CONCERNS (Esc, Back)

---

## 3. Frontend Engineer

**Verdict**: APPROVE

### Files Reviewed
| File | Frontend Role | Risk |
|------|--------------|------|
| `App.tsx` (663 lines, ~19 hooks) | View state machine, landing snap, HUD | Medium: large |
| `room/*` | R3F scene, camera rig | Low |
| `guide.tsx` | Commentary and scenes (localStorage) | Low |

### Critical Issues
None.

### Recommendations
| # | Issue | File(s) | Why | Fix |
|---|-------|---------|-----|-----|
| 1 | `strict` off in `tsconfig.app.json` | tsconfig | Free safety: the code already passes `tsc --strict` | Enable it |
| 2 | `App.tsx` mixes the landing scroll engine, view state and HUD | `App.tsx` | Harder to change one without touching the others | Extract `useLandingSnap`/`glideTo` to `hooks/` |

### Render Path Analysis
The canvas uses `frameloop="demand"` and pauses during scroll glides; the landing transition writes transforms directly, not through React state. Room state changes (`night`, `cozy`) swap lightmaps through effects, without re-creating materials. Listeners are added and removed in effects. No render-path problems.

### Type Safety Assessment
No `any`, no `@ts-ignore`. 4 `exhaustive-deps` suppressions in the rig and props, each deliberate and commented. Passes `--strict`.

### Verdict Details
- Component Architecture: PASS (App.tsx is large)
- State Management: PASS
- Type Safety: PASS (enable strict)
- Rendering Performance: PASS
- Bundle Impact: PASS (room lazy-loaded; dev export dynamically imported)

---

## 4. Backend Engineer

**Skipped**: static site, no backend.

---

## 5. Structural Engineer

**Verdict**: APPROVE

### Dependency Map
```
data/content.ts ─┬─> data/publish.ts ─┬─> plain/Plain.tsx ─┐
                 │                    ├─> desktop/apps.tsx ─┼─> App.tsx
                 │                    └─> room/props.tsx    │
                 ├─> room/liveTextures.ts ─> room/BakedScene│
                 └─> guide.tsx ─────────────────────────────┘
desktop/Desktop.tsx <──> desktop/apps.tsx   (cycle: types ↔ components)
scripts/prerender.mjs ─> Plain.tsx + content + publish (and repeats Plain's choices for profile.md)
```
Data is a leaf, views depend on data, and the room is lazy-loaded behind `App`.

### Recommendations
| # | Issue | Why | Fix |
|---|-------|-----|-----|
| 1 | `profile.md` builder repeats `Plain.tsx`'s content choices | A new field must be added twice | Shared selector in `publish.ts` |
| 2 | `Desktop ↔ apps` cycle | Fragile import order | `desktop/types.ts` |
| 3 | `index.css` is 2,191 lines for every surface | Hard to find things | Split by surface (landing, room HUD, desktop, press kit) |

### Boundary Crossing Analysis
| Crossing | From -> To | Clean? | Notes |
|----------|-----------|--------|-------|
| Content to views | `content.ts` -> all views | ✓ | via `publish.ts` filters |
| App to room | `App` -> `room/Room` (lazy) | ✓ | |
| Room to DOM | `screenPortal` | ✓ | desktop rendered into the 3D screen |

### Verdict Details
- Dependency Direction: PASS · Module Coupling: PASS · Cohesion: CONCERNS (big files) · Layer Boundaries: PASS · Change Propagation: CONCERNS (R11)

---

## 6. Repo Maintainer

**Verdict**: APPROVE WITH CHANGES

### Critical Issues
| # | Issue | File(s) | Convention Violated | Fix |
|---|-------|---------|-------------------|-----|
| 1 | Local and GitHub history diverged; GitHub README emptied | git, `README.md` | Single source of truth | Branch from `origin/main` (done); README restored (done) |

### Recommendations
| # | Issue | Why | Fix |
|---|-------|-----|-----|
| 1 | Stale `/v2/` step in the deploy workflow | Dead code | Remove |
| 2 | `site/README.md` is the Vite template | Misleading | Point to the root README |
| 3 | ~40 lint warnings | Noise hides new warnings | Tune `.oxlintrc.json` for three.js code, then hold at zero |

### Convention Compliance Checklist
| Convention | Status | Notes |
|-----------|--------|-------|
| File placement | ✓ | data / room / desktop / plain / hooks |
| Naming conventions | ✓ | |
| Barrel exports | n/a | small project, direct imports |
| Import ordering | ✓ | |
| Type imports separated | ✓ | `import type` used |
| Path aliases used | n/a | relative imports throughout |
| No dead code left | ✗ | `/v2/` workflow step |
| Structured logging | ✓ | no stray `console.log` |
| No lint suppressions | ~ | 4 deliberate `exhaustive-deps` |
| Docs present | ~ | root and blender READMEs good; `site/README.md` boilerplate |

### Reuse Opportunities
`publish.ts` (`pub`, `pubList`, `isPublicProject`) should also drive the Markdown builder (R11).

---

## 7. Production Readiness

**Verdict**: APPROVE WITH CHANGES

### Critical Issues
| # | Issue | File(s) | Production Failure Mode | Fix |
|---|-------|---------|------------------------|-----|
| 1 | Publishing from the out-of-date local `main` | git | Push rejected, or a force push wipes Room v2 | Publish from `site-polish` (rebased on `origin/main`) |

### Recommendations
| # | Issue | Why | Fix |
|---|-------|-----|-----|
| 1 | WebGL context loss | Phones drop GPU contexts when backgrounded | Recover or fall back |
| 2 | No `404.html` | Generic GitHub page | Branded 404 |
| 3 | Stale `/v2/` deploy step | Extra CI work and confusion | Remove |

### Failure Mode Analysis
| Scenario | What Fails | User Impact | Recovery | Handled? |
|----------|-----------|-------------|----------|----------|
| No WebGL | 3D room | Gets the simple version | Automatic | ✓ |
| Baked files missing | Baked room | Realtime-lit room | Automatic | ✓ |
| Room slow to load | Fly-in | "Setting up the room…" | Safety timeouts | ✓ |
| Open-Meteo down | Weather | Default sky | `catch`, abort | ✓ |
| TMDB down | Posters | Typographic placeholder posters | Placeholder drawn first | ✓ |
| Google Fonts down | Fonts | System fallback fonts | `display=swap` | ✓ |
| localStorage blocked | Scene progress | Not remembered | try/catch | ✓ |
| GPU context lost | Canvas | Black room | – | ✗ |
| resume.pdf missing | Resume links | Hidden | Build-time flag | ✓ (this session) |

### Environment Checklist
| Concern | Dev | Prod | Gap? |
|---------|-----|------|------|
| File paths | `/` | `./` relative base | No |
| Network | localhost | GitHub Pages (gzip, 10-min cache) | No |
| Permissions | – | – | No |
| Config | `__HAS_RESUME__` at server start | at build | Restart dev after adding the PDF (documented) |
| Build output | `dist/` + prerender | CI `npm ci && npm run build` | No |

---

## 8. DX Engineer

**Verdict**: APPROVE

### Developer Journey
- **First use**: the root README explains running and editing; `content.ts` is the single place for content, with a TODO convention that hides unfinished details automatically. Good.
- **Daily use**: edit content, push, auto-deploy. Re-bake (2 h) and the OG render (`make_og.sh`, ~6 s) are documented.
- **Friction**: `site/README.md` is boilerplate; there is no CI check on pull requests (only deploy on `main`).

### Recommendations
| # | Issue | Why | Fix |
|---|-------|-----|-----|
| 1 | Boilerplate `site/README.md` | Misleads | Pointer to the root README |
| 2 | No PR check | Broken builds are found only on deploy | Run `npm run build && npm run lint` on pull requests |

### Error Message Audit
| Scenario | Current | Needed | Suggested |
|----------|---------|--------|-----------|
| `exportScene` outside dev | dev-only endpoint, 404 | Clear | Fine (documented as dev-only) |
| `make_og.sh` without Blender | shell error | Clear hint | Says to set `BLENDER=` (already supported via env) |

---

## 9. Performance Engineer

**Verdict**: APPROVE WITH CHANGES

### Resource Budget
| Resource | Current | Concern? |
|----------|---------|----------|
| Main JS | 289 KB (88 KB gz) | No |
| Room JS (lazy) | 1.46 MB (~460 KB gz) | Acceptable (three.js + post-processing) |
| Room model | 5.1 MB (2.0 MB gz on the wire) | Yes: 4.2 MB is uncompressed geometry (R7) |
| Lightmaps | 3 × ~500 KB, all loaded up front | Yes: 2 of 3 not needed at first (R6) |
| Fonts | 5 families from Google Fonts | Minor (Caveat and Noto Sans Tagalog used in small places) |
| Frame loop | on demand; paused during glides | No |

### Hot Path Analysis
Mouse move: edge-pan and the hover raycast are throttled by the on-demand frame loop. Scroll: compositor-only transforms. Landing drift: one camera update per frame, paused off-screen. Nothing hot is unbounded; no memory growth over time (poster/cork texture caches are fixed size).

---

## 10. Accessibility Engineer

**Verdict**: NEEDS REWORK (two blockers for keyboard users; the rest is good)

### Critical Issues
| # | Issue | WCAG Criterion | File(s) | Impact | Fix |
|---|-------|---------------|---------|--------|-----|
| 1 | Room objects and the computer can't be reached by keyboard | 2.1.1 Keyboard | `BakedScene.tsx`, `App.tsx` | Main content unreachable | Focusable object list |
| 2 | Tab on the landing page focuses off-screen links | 2.4.7 / 2.4.11 Focus visible / not obscured | `App.tsx` | Invisible focus | Glide to the simple version on focus |

### Recommendations
| # | Issue | WCAG Criterion | Fix |
|---|-------|---------------|-----|
| 1 | Reduced motion skips the camera flight, drift and keyframes | 2.3.3 Animation from Interactions | Snap instead of fly; freeze the drift |
| 2 | Object card dialog: no focus move, no Esc | 2.4.3 Focus Order | Focus on open, Esc closes, focus returns |
| 3 | No designed focus style | 2.4.7 | Global `:focus-visible` |
| 4 | Dock buttons named by `title` only | 4.1.2 | `aria-label` |

### Keyboard Navigation Walkthrough
| Step | Action | Expected Focus | Expected Announcement | Handles? |
|------|--------|---------------|----------------------|----------|
| 1 | Load | "Enter the room" (autofocus) | "Enter the room, button" | ✓ |
| 2 | Tab | "Simple version ↓" | button | ✓ |
| 3 | Tab | Email link in the simple version | link | ✗ off-screen |
| 4 | Enter on "Enter the room" | Room HUD | – | ✓ |
| 5 | ← → / shot list | Look around | "Desk, current" | ✓ |
| 6 | Open the computer | – | – | ✗ no keyboard path |
| 7 | Desktop: Tab through icons and dock | Icons have a focus ring | button names | ✓ (dock via `title`) |
| 8 | Esc in an object card | Card closes | – | ✗ |

### ARIA Checklist
| Element | Role | Label | States | Keyboard | Notes |
|---------|------|-------|--------|----------|-------|
| Welcome | `section` | "Welcome" | – | – | ✓ |
| Shot list | `nav` | "Look around" | `aria-current` | ✓ | ✓ |
| Scenes slate | button | text | `aria-expanded` | ✓ | call sheet lacks Esc |
| Object card | `dialog` | title | – | ✗ no focus or Esc | |
| Window controls | button | Close / Minimize / Maximize | – | ✓ | ✓ |
| Loading | `status` | text | – | – | ✓ |

### Verdict Details
- Screen Reader Compatibility: PASS for the simple version (semantic, pre-rendered); CONCERNS for the room
- Keyboard Navigation: CONCERNS
- Focus Management: CONCERNS
- Color Contrast: PASS (checked: press-kit `--ink-2` on paper ≈ 6:1; cream on night ≈ 16:1)
- Motion Sensitivity: CONCERNS
