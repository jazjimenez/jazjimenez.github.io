# DESIGN.md: Kwarto ni Jaztin

**The idea: the site is a film about my room.** It opens on a title sequence, you walk onto the set, you lean into a computer that works like a darkroom, and the press kit is there for anyone who wants the facts on paper. Every surface borrows from film production: letterbox bars, a viewfinder, slates, subtitles, call sheets and end credits. If something new doesn't have a film reason to look the way it does, it should look like the press kit.

Tokens live on `:root` in `site/src/index.css`. Pages use the names, never raw values. These decisions document the site as built; they were not compared against other real sites.

## Surfaces

| Surface | Where | Feel | Ground |
|---|---|---|---|
| **Title sequence** | Welcome page | Night, tungsten, cinematic | `--night`, warm glow from below |
| **Set** | Inside the room (HUD over the 3D room) | Out of the way: viewfinder corners, shot list, lower third | Transparent over the room |
| **Darkroom** | The computer's desktop | Warm, lit by a safelight; windows are paper | Tungsten and safelight gradient; windows `--paper` |
| **Press kit** | Simple version (`#simple`, no-WebGL, pre-rendered HTML) | Printed, quiet, made to skim | Paper (`.sv` tokens), light only on purpose (it is a printout) |

## Color

| Token | Value | Role |
|---|---|---|
| `--night` | `#0b0a09` | Film-stock black: title sequence, bars, HUD |
| `--cream` | `#f4ead8` | Text and primary buttons on night |
| `--tungsten` | `#f2a93b` | The one warm accent: italic title, eyebrows, focus ring, active shot |
| `--rec` | `#ff4a2b` | The REC light: the hard shadow on the main button, the recording dot. Never body text. |
| `--subtitle` | `#ffd84d` | Burned-in subtitles (commentary, the definition under the title) only |
| `--accent` | `#c8402a` | REC printed on paper: links and section numbers in the press kit, primary desktop button |
| `--paper` / `--ink` / `--muted` / `--line` / `--chip` / `--bg` | see `:root` | Darkroom windows. Follow `prefers-color-scheme`. |
| Inside `.sv`: `--paper` `#f4ead8`, `--ink` `#16120e`, `--ink-2` `#5f564b`, `--rule` `#dccdb2`, `--hot` `#c8402a`, `--amber` `#a8701c` | | Press kit: the same names, re-scoped to the printed page |
| `--term-green` `#7fe0a0` | | Terminal prompt and caret only |
| `--traffic-red/yellow/green` | macOS window dots | Window controls only |

Contrast: cream on night ≈ 16:1; `--ink-2` on press-kit paper ≈ 6:1; tungsten on night ≈ 9:1. Tungsten is never text on paper (it fails there); use `--amber` inside `.sv`.

No violet, no gradient text, no glass panels. The only gradients are light: the tungsten glow behind the title and the darkroom safelight.

## Typography

| Family | Role |
|---|---|
| **Instrument Serif** (`--display`) | Titles and headings: "Kwarto / *ni Jaztin*", press-kit name and section heads, window titles. Italic is the voice of the accent. |
| **Inter** (`--font`) | Everything people read: body, lede, buttons in the darkroom |
| **JetBrains Mono** (`--mono`) | Production labels: eyebrows, slates, bars, timecode, film buttons. Uppercase, tracked 0.12–0.18em. |
| **Caveat** | Handwriting on corkboard notes only |
| **Noto Sans Tagalog** | Baybayin only |

Scale (use these, not new sizes):

| Step | Size | Use |
|---|---|---|
| label | 11px / 12px mono, uppercase | Bars, eyebrows, keys (`sv-k`) |
| small | 13px / 14px | Buttons, meta lines, hints |
| body | 16px (press kit 16.5px), line-height 1.65 | Reading text. Never below 16px for paragraphs. |
| lede | 19px / 20px | The headline line under a title |
| h3 | 24px / 26px display | Project and window titles |
| h2 | 34px display | Press-kit sections |
| display | 64px; title `clamp(64px, 11vw, 148px)`, press-kit name `clamp(48px, 9vw, 92px)` | One per surface |

Lines stay under 75 characters (the press kit is capped at 820px).

## Spacing

A 4px base: 4, 8, 12, 16, 24, 32, 44, 64. Odd values (6, 10, 14, 18, 22) exist in tight chrome (window title bars, chips) and shouldn't spread. Section spacing in the press kit is 44–64px. Side gutter on phones: 18px minimum (`clamp(18px, 5vw, 44px)`).

## Shape and depth

- **Film elements are square** (`border-radius: 0`): film buttons, slates, cards in the room, bars.
- **The darkroom is rounded like an OS**: 6px controls, 10–12px windows, 999px chips and pills.
- **One hard shadow** marks the main action on night: `Npx Npx 0 var(--rec)` (a misregistered print). It grows on hover and shrinks on press.
- **One soft shadow** for floating windows and cards: `0 6px 16px rgba(0,0,0,.25)`.

## Components

- **Buttons.** Night: `btn--cine` (primary, cream with the REC shadow) and `btn--ghost` (outline). Darkroom: `btn` and `btn--primary`. One primary per screen. Every button lifts 1px on hover and presses on click. Labels are a verb and an object ("Enter the room", "Download PDF").
- **Links.** Press kit: ink text, 2px `--accent` underline that thickens on hover. Night: cream, tungsten on hover.
- **Focus.** Every control: `outline: 2px solid var(--tungsten); outline-offset: 2px` on `:focus-visible` (on the press kit: `--hot`). Never removed without a replacement.
- **Slates and cards.** Square, mono header strip, display title, body in Inter. They close with ×, Esc, or clicking away.
- **Subtitles.** `--subtitle` on a 70% night box, the only place yellow appears.
- **Windows.** macOS-style: traffic lights, display title, paper body.

## Motion

- Only `transform` and `opacity` animate. Hover 150ms; enter 200–300ms `cubic-bezier(0.16, 1, 0.3, 1)`; the title sequence and camera may take longer because they are the film.
- **Reduced motion**: the camera cuts instead of flying, the landing drift and label bob stop, and the scroll glide jumps. Nothing stays hidden.
- No parallax on text and no carousels. The press kit reveals its sections once as you arrive (a short rise), and under reduced motion they're simply there.

## Imagery and icons

- The room is the hero image: baked in Blender, never replaced by stock photos.
- Real artwork only: TMDB posters for the top 4, real certificates, real project screenshots when added.
- Desktop icons are the drawn set in `desktop/icons.tsx`; no emoji as icons in new UI (the few in Finder's sidebar are legacy).
- The link preview (`site/public/og.jpg`) is rendered from the room (`blender/og/make_og.sh`).

## Voice

First person, plain and a little warm: "Take a seat at my desk." Tagalog where it's natural (*kwarto*, *Mabuhay*), always with the meaning nearby. No hype words, no invented numbers. The press kit is third person and factual, written for recruiters and AI screeners.
