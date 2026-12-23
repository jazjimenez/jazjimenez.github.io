# DESIGN.md: Kwarto ni Jaztin

**The idea: the site is a film about my room, told with restraint.** It opens on a shot of the monitor that pulls back out of the room onto a printed title card, you walk onto the set, you lean into a computer that works like a darkroom, and the press kit is there for anyone who wants the facts on paper. The film is in the pacing (the slow drift, the fly-in, the letterbox that pulls away, subtitles), not in props. **No production costume:** no REC lights, timecodes, viewfinder corners, slates, call-sheet stripes or credit lines on screen. Each screen has one title, one line, one action, and the room. The title card is the one place with decoration, and all of it is print: two-tone blue and white, like a screen-printed poster (halftone dots, outlined lettering, sparkles, a sticker). Nothing there in any other colour, and none of it on the set or the darkroom. When in doubt, take something away.

Tokens live on `:root` in `site/src/index.css`. Pages use the names, never raw values. These decisions document the site as built; they were not compared against other real sites.

## Surfaces

| Surface | Where | Feel | Ground |
|---|---|---|---|
| **Loader** | While the room loads (any entry point) | The title card's print in miniature: white paper, the KWARTO masthead, one blue sparkle turning with a small outlined one twinkling beside it, "Setting up the room…" in navy, halftone dots fading in from the top-right and bottom-left corners. Stays up until the room is ready (never falling through to an unloaded title card); after 4s, offers "Browse the simple version →" while the room keeps loading in the background | `#ffffff`; `--halftone` and navy `#16185e` only |
| **Title card** | Welcome page | White paper printed in two tones, navy/blue and white. Left: the poster (KWARTO KO in outlined block letters, a framed portrait over outlined JAZTIN rows and sparkles, a round sticker on its top-right corner), then the headline, three tag chips, one line, one button. Right: the room on the same white (the canvas is see-through here), framed in the space beside the text, with halftone dot fields fading in from the top-right and bottom-right corners and a few twinkling sparkles. Name and Manila time in the bars. On phones the room sits on top, the poster and text below, and the chips, bottom dot field and one sparkle are dropped | `--night` (white inside `.welcome`); the bars are transparent and only move during the fly-in |
| **Set** | Inside the room (HUD over the 3D room) | Out of the way: name card top left, Scenes and CV top right, shot list and one hint at the bottom | Transparent over the room, with a soft shade at top and bottom |
| **Darkroom** | The computer's desktop | Warm, lit by a safelight; windows are paper | Tungsten and safelight gradient; windows `--paper` |
| **Press kit** | The CV page (labelled "CV"; `#simple`, no-WebGL, pre-rendered HTML) | A CV: white, navy and blue, a halftone strip along the top, all Inter: a top line (*Kwarto ni Jaztin* · CV, and "Enter the room →" in ink), the name, one line, contact, then plain sections. No strips, scene numbers or red rules. | Paper (`.sv` tokens), light in both colour schemes on purpose (it is a printout) |

## Color

| Token | Value | Role |
|---|---|---|
| `--night` | `#0b0a09` | Film-stock black: HUD backings (white inside `.welcome`) |
| `--cream` | `#f4ead8` | Text and the primary button on night |
| `--cream-2` / `--cream-3` | cream at 72% / 50% | Secondary and tertiary text on night (lede, links, meta, hints) |
| `--halftone` | `#3034b8` | The halftone blue (from the GitHub profile header): everything printed on the title card (poster, sticker, dot fields, sparkles, tag chips, the main button) and the ink transition; the press kit's top strip, links and labels |
| `--tungsten` | `#f2a93b` | Focus ring on night |
| `--rec` | `#ff4a2b` | The darkroom's menubar mark only. Not used on the title card or the set. |
| `--subtitle` | `#ffd84d` | Retired from the set (subtitles are cream now); kept for the desktop's few legacy uses |
| `--accent` | `#c8402a` | REC printed on paper: links and section numbers in the press kit, primary desktop button |
| `--paper` / `--ink` / `--muted` / `--line` / `--chip` / `--bg` | see `:root` | Darkroom windows. Follow `prefers-color-scheme`. |
| Inside `.welcome`: `--night` white, `--cream` `#16185e`, `--cream-2`/`--cream-3` navy at 74% / 55%, `--tungsten-soft` and `--focus` `#3034b8` | | Title card: navy ink on white; the poster, sticker, dots, sparkles, chips and main button in the halftone blue; white is the only other colour |
| Inside `.sv`: `--paper` `#ffffff`, `--ink` `#16185e`, `--ink-2` `#4a4d9c`, `--rule` blue at 16%, `--hot` `#3034b8` | | Press kit: white paper, navy ink, blue for links, section labels, bullets and the focus ring |
| `--term-green` `#7fe0a0` | | Terminal prompt and caret only |
| `--traffic-red/yellow/green` | macOS window dots | Window controls only |

Contrast: cream on night ≈ 16:1; `--ink-2` on press-kit paper ≈ 6:1; tungsten on night ≈ 9:1. Tungsten is never text on paper (it fails there); use `--amber` inside `.sv`.

No violet, no gradient text, no glass panels. The only gradients are light (the darkroom safelight) and the masks that fade the title card's halftone fields out toward the middle.

## Typography

| Family | Role |
|---|---|
| **Inter** (`--display` too) | One family everywhere; titles are Inter 600 with tight tracking. No italics on titles. |
| **Rubik Mono One** | The poster's block lettering only (KWARTO masthead, the JAZTIN rows, the sticker's rim) |
| **Inter** (`--font`) | Everything people read, and the whole press kit, set like a CV (name 38px/600, section labels 13px/700 uppercase blue, entry titles 16.5px/600, body 15.5px) |
| **JetBrains Mono** (`--mono`) | Code only: the terminal, the TagaBaybay app, the screens in the room. Not for UI chrome or labels anywhere. |
| **Caveat** | Handwriting on corkboard notes only |
| **Noto Sans Tagalog** | Baybayin only |

Scale (use these, not new sizes):

| Step | Size | Use |
|---|---|---|
| label | 13px Inter, `--ink-2` / `--cream-2`, sentence case | Keys (`sv-k`, Email, Focus…), meta lines |
| small | 12px / 13px Inter, sentence case | Bars, links, meta, hints, labels on night |
| button | 15px Inter 500 | The main action |
| body | 16px (press kit 16.5px), line-height 1.65 | Reading text. Never below 16px for paragraphs. |
| lede | 18px, cream-2, line-height 1.55 | The one line under a title |
| h3 | 24px / 26px display | Project and window titles |
| h2 | 34px display | Press-kit sections |
| display | title card headline 26px Inter 600 (30px on very wide screens, 18px on phones; the poster is the display there), press-kit name `clamp(48px, 9vw, 92px)`, desktop hello 64px | One per surface |
| tag | 12px Inter 600, uppercase, 0.02em tracking | The title card's chips only |

Lines stay under 75 characters (the press kit is capped at 820px).

## Spacing

A 4px base: 4, 8, 12, 16, 24, 32, 44, 64. Odd values (6, 10, 14, 18, 22) exist in tight chrome (window title bars, chips) and shouldn't spread. Section spacing in the press kit is 44–64px. Side gutter on phones: 18px minimum (`clamp(18px, 5vw, 44px)`).

## Shape and depth

- **On night, nearly square**: 2px on buttons and labels, 4px on cards, 6px on the HUD's name card. **Pills (999px)** only for the shot list and the Scenes counter (the two segmented controls) and the title card's tag chips.
- **The poster is square-cornered print**: a hard blue frame, no radius, no shadow; the sticker is a full circle.
- **The darkroom is rounded like an OS**: 6px controls, 10–12px windows.
- **No hard or coloured shadows.** One soft shadow for floating windows and cards: `0 24px 60px rgba(0,0,0,.5)` on night, `0 6px 16px rgba(0,0,0,.25)` on paper.

## Components

- **Buttons.** Night: `btn--enter` (the one primary: solid cream on the set, solid halftone blue with white text on the title card, darker navy on hover; Inter, an arrow that nudges on hover) and `btn--ghost` (outline, for ← Back). Darkroom: `btn` and `btn--primary`. One primary per screen. Every button lifts 1px on hover and settles on click. Labels are a verb and an object ("Enter the room", "Download PDF").
- **Links.** Press kit: ink text with a 1px underline at 28% ink that turns red on hover. Night: plain text in `--cream-2` that brightens to cream (`welcome__more`, `welcome__link`, `hud__link`); no boxes.
- **Focus.** Every control: `outline: 2px solid var(--tungsten); outline-offset: 2px` on `:focus-visible` (on the press kit: `--hot`). Never removed without a replacement.
- **Cards.** Paper, 4px radius, display title, body in Inter, a quiet ×. They close with ×, Esc, or clicking away.
- **Room labels.** Cream Inter on a night chip, sentence case, shown on hover or as a hint.
- **Subtitles.** Cream on a 78% night box, cut in without a fade.
- **Windows.** macOS-style: traffic lights, display title, paper body.
- **Title card print pieces** (`Poster.tsx`, `.welcome` in `index.css`), all decorative (`aria-hidden`; the h1 carries the words):
  - *Poster*: KWARTO KO masthead (white faces, thin blue line, white gap, heavy blue band), the portrait over outlined JAZTIN rows with four sparkles. Sized in container units, so everything on it scales together.
  - *Sticker*: a blue disc tilted 12° on the poster's top-right corner, a white ring, "Full-Stack · Databases · Filipino NLP" in white Rubik Mono One around the rim, a white sparkle in the middle.
  - *Halftone fields*: blue dot fields fading out from the top-right (below the clock) and bottom-right corners. Kept off the text column; behind the text and room.
  - *Cursor halftone* (`CursorHalftone.tsx`): a page-anchored hexagonal lattice of `--halftone` blue dots shared with the landing page's corner halftones (`16px` pitch) and aligned sub-pixel with the press kit's top halftone strip (`22px` pitch, tracking scroll position). A critically-damped spring lead and chained fluid wake ribbon send a smooth circular halftone wave gliding along the page with gentle radial dot displacement, an open center beneath the pointer so text stays clear, seamless bridging into the background halftones, and a soft click ripple. Off on touch devices and under reduced motion (falling back to static corner halftones).
  - *Sparkles* (`.twinkle`): the poster's four-point star, outlined blue on white or solid blue, in the room's space only.
  - *Tag chips*: one solid blue (Full-Stack), two outlined (Databases, Filipino NLP), under the headline. A list, so screen readers hear them.

## Motion

- **Loader**: the big sparkle turns once every 2.4s on an ease-in-out (a turn, a rest), the small one twinkles on 1.8s. Nothing else moves. Both stop under reduced motion. If loading passes 4s, a quiet option rises in to browse the simple version while the room keeps loading; once ready in the background, a two-tone halftone side slip slides in from the right edge of the simple version with the loader's sparkles settling into place.
- **Opening shot** (`FirstPersonRig.tsx`, first visit to the welcome page only): only the loader shows while the room loads; then the camera starts square on to the monitor (its psql screen filling the view), holds for 0.6s, and pulls back out of the room over 6s on a sine ease, landing exactly where the slow drift begins. The gaze lingers on the monitor a beat longer than the camera, and the room slides from centre frame to its place beside the text. The page fades in, the poster and text rise together and the bars slide in at about 5.3s, as it lands. Skipped for `#simple` and `#room` links, coming back from the room, and reduced motion. Scrolling away pauses it.
- **Landing → CV**: the room shrinks into a rounded card (to 80%, lifted slightly, corners to 28px; most of it early in the scroll) and fades into the white paper, while printer's ink (`site/src/inkTransition.ts`, one canvas driven by the scroll): a dotted halftone edge of ink rises from the bottom of the screen (the rising page always under it) until the screen is solid blue, then keeps travelling up and leaves off the top, its trailing edge of shrinking dots revealing the CV and running into its blue strip. Scrolling up reverses it (in from the top, out at the bottom); nothing drawn at rest. The room's canvas measures its layout size, not its on-screen box, so the shrink never resizes or re-frames it.
- **Title card ambient**: the sticker's rim lettering turns once every 28s; the sparkles shrink and turn on a 3.6s loop, out of step. Nothing else moves on the title card at rest except the room's drift.

- Only `transform` and `opacity` animate. Hover 150ms; enter 200–300ms `cubic-bezier(0.16, 1, 0.3, 1)`; the title sequence and camera may take longer because they are the film.
- **Reduced motion**: no opening shot, the loader's sparkles hold still, the camera cuts instead of flying, the landing drift, label bob, sticker spin and twinkle stop, and the scroll glide jumps. Nothing stays hidden.
- No parallax on text, no carousels, and nothing fades in on scroll: every section of the press kit is there from the start. The only motion on the way down is the room shrinking away under the ink.

## Imagery and icons

- The room is the hero image: baked in Blender, never replaced by stock photos.
- Real artwork only: TMDB posters for the top 4, real certificates, real project screenshots when added.
- Desktop icons are the drawn set in `desktop/icons.tsx`; no emoji as icons in new UI (the few in Finder's sidebar are legacy).
- The link preview (`site/public/og.jpg`) is rendered from the room (`blender/og/make_og.sh`).
- **Favicon** (`site/public/favicon.svg`): a `--halftone` blue tile (12/64 radius) with a thin white inner border, the poster's four-point sparkle large in white, and a small white sparkle in the top-right corner. Two tones only; it holds up at 16px.

## Voice

First person, plain and a little warm: "*Kwarto* is Tagalog for room. This one's mine." Tagalog where it's natural, always with the meaning nearby. Short: one line beats two. No hype words, no invented numbers. The press kit is third person and factual, written for recruiters and AI screeners.
