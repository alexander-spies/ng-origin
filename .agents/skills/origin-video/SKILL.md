---
name: origin-video
description: Use when making or changing the ng-origin product film (the tour) with HyperFrames (HTML + GSAP rendered to MP4 on this machine), or when the film needs ng-origin's title, end card, captions, code or terminal cards, interstitials, the exploded view, music, sound, narration, voice-over, sonic logo, or its web and YouTube versions, thumbnail and subtitles.
---

# Product film with HyperFrames

A film is a [HyperFrames](https://github.com/heygen-com/hyperframes) project that this skill generates and renders on
this machine: one composition per scene, HTML and GSAP. The picture is a **real Angular app running ng-origin**: its
DOM and used CSS, lifted from a build, animated with a camera and a cursor, sharp at any zoom. The film is described in
one file, `.videos/reference/<film>/film.mjs`; the scripts measure, voice, build, render and deliver it. The film is
public and meant to catch Angular developers: fancy is welcome, kitsch is not.

There is one film, the **tour**: `<film>` is `tour`, its sources are in `.videos/reference/tour/`, `kind` is `'tour'`.

`.videos/` at the repo root is gitignored and belongs to the maintainer:

- `.videos/reference/<film>/`: what rebuilds a film. `film.mjs`, the lift configs, `music/`, `credits.json`, a still
  per scene.
- `.videos/work/<film>/`: throwaway. Lift output, `coords.json`, the voice as WAV, the generated `project/`, the
  60 fps master, the contact sheet.
- `.videos/ng-origin-<film>.mp4`: the finished web version, next to `-youtube.mp4`, `-youtube-thumbnail.png` and
  `.en.srt`.
- `.videos/narration-cache/`: every voice line ever generated.

## The film's shape

| Scene                | Kind                                             | Length   | Per film                                              |
| -------------------- | ------------------------------------------------ | -------- | ----------------------------------------------------- |
| hook                 | `app`                                            | ~3 s     | the picture alone, no title before it                 |
| title                | `title`                                          | ~4 s     | the tagline and the sonic logo                        |
| beats                | `app`, `explode`, `code`, `terminal`, `tourCode` | 5–10 s   | pick, exploded view, the block, paste, more, dev mode |
| 1–2 interstitials    | `slash`, `split`, `kinetic`                      | 1.5–3 s  | text and objects; no voice line                       |
| end                  | `end`                                            | 5.5 s    | `command` and its voice line                          |
| music, sound effects | `film.music`, automatic                          | the film | the track and where it comes in                       |

The story, from the film's design: **1** hook (the outline gliding over a real-looking app, Alt held), **2** title,
**3** pick (Alt+Click, the toast `ng-origin: copied Widget`), **4** exploded view (the picked element's layers in depth, a ray
back to the declaring component), **5** the block, verbatim, **6** paste into a neutral terminal agent, which edits the
right file, **7** more (overlay, second block, translation key), **8** dev mode only (a kinetic line), **9** end card
with `npm i -D ng-origin`. About 50 s.

The title and the end card only take their text from a film; the sonic logo is never changed unasked. The web version
**starts on the hook**: it has no title frame swapped in; the thumbnail is the title's lockup.

## House style

- **Palette and type:** ground `#0D1117`, brand and highlight `#FF00C8`, dark surfaces `#1A1A1A`, text `#F5F2F7`,
  muted `#A7A0B2`; diffs use success `#36C28A` and error `#FF6B81`. Inter for words, JetBrains Mono for code, both
  local (`assets/fonts/`, the full releases, OFL; families 'Inter Origin' and 'JBM Origin'); the lifted app is shown in
  them too (`lift.mjs` maps its font stacks onto `--sans` and `--mono`). 1920×1080; the master has
  60 fps, the web version 30. `look.mjs` holds it as `BRAND`, and the window's place on the stage as `WIN`. Every
  pattern paints in these colours only: no gradients of several colours, no spectrum.
- **Title and end card, plain:** the shield lockup (drawn from `docs/assets/brand/logo-horizontal-dark.svg` at build
  time) comes in, the letters one after another out of a soft blur; one magenta shine runs in a single sweep from the
  shield's left edge to the end of the name; then the tagline or the command (`npm i -D ng-origin`). Nothing moves on
  once it has landed. `title({ fold: true })` opens with a 2 px magenta outline folding into the shield. No light beam,
  no particles, no stars.
- **The overlay as drawn in the film:** the real overlay lives in a shadow root and is not lifted, so `lib/overlay.mjs`
  draws it at measured boxes with the look and placement of `projects/ng-origin/runtime/src/overlay/overlay.ts`: a 2 px
  `#FF00C8` outline 2 px outside the element; a label in `12px/16px monospace`, white on `#1A1A1A`, padding `2px 6px`,
  at the outline's left with its bottom 4 px above the element (under it when the element is within 24 px of the
  window's top; never left of the window; like the tool, it runs off the window's right edge rather than flip); the
  toast 16 px from the window's bottom right for 2 s, with the tool's text, which names the declaring component
  (`ng-origin: copied Widget`). The outline is on what lies under the pointer: each hover step starts when the
  pointer enters its element (`enters(cur, box)`), and while the pointer crosses elements without a real label the
  outline is hidden (`mark: null`). The text of labels, toasts and blocks comes from real output (`real-output.json`:
  `labels`, `toasts`, `blocks`), never from imagination. The toast sits low in the window: frame the pick so it stays
  above the caption band.
- **Captions:** one line, at most ~45 characters not counting the `**` markers, a full stop, one `**…**` part in the
  highlight colour that closes the line, full stop included. Lower third on a scrim, word by word with a blur, in at
  0.3 s. One developer showing another: no superlatives, no emojis.
- **Pace:** the picture and its caption come in during the first 0.5 s; the cursor shows from ~1.0 s; typing and clicks
  start at ~1.4 s or later, so the caption is read first. Every effect holds 1.2 s or longer. One camera push in per
  beat; at most one highlight per beat.
- **Framing:** a camera key `{ cx, cy, z }` shows the stage from `cx ± 960/z` and `cy ± 540/z`. Keep that inside the
  window, or the ground shows at the edge; keep controls out of the caption's band, the bottom 200 px of the frame.
- **Transitions:** app beats whip: out 0.24 s to the left with blur, in 0.32 s from the right, a short whoosh.
- **Clicks:** the cursor presses in, a ring widens at the point, and the lifted before state cross-fades into the after
  state 0.04 s later. The cursor lives in camera space, counter-scaled so it keeps its size.
- **Origin blocks:** the block a pick copied shows as a code card with `Clipboard` on top (`code` with `block: true`):
  every line verbatim in ng-origin's order, keys muted, the lines that matter lit by magenta bands; in an app beat, a
  small `Clipboard` card
  (`clipboard`) holds a slice of it beside the picked element. Its lines, like labels and toasts, come from
  `real-output.json`; the build checks every one (step 9).
- **Code and terminal cards:** the file name on top, a contiguous slice of the file's lines **verbatim**, one line typed
  at 34 cps with a magenta caret. The terminal (`lib/terminal.mjs`) is neutral: no vendor name, colours or logo, only
  the palette. The instruction types after a plain `>`, the pasted block shows as `[Pasted text: N lines]`, then the
  agent's lines (`Read <file>`, `Update <file>`, no search step) and a two-line diff of the edited line, before in the
  error colour and after in the success colour, exactly as the file has it.
- **Exploded view:** `lib/explode.mjs` is the motion of the prototype the maintainer approved: the picked element's
  layers come apart in depth as silhouettes of the film app (generated plates; they may tilt), each with its line of the
  block in a label column, a magenta ray runs from the element back through them, the wrapper and the library dim, the
  component that declares the element lights up, and the camera dives along the ray onto the `Template` line. three.js
  inside HyperFrames: `pose(t)` is a pure function of time, drawn only in the `hf-seek` listener, with fonts and
  textures behind `window.__hf.buildReady`; `build.mjs` copies the skill's own three.js into `assets/`.
- **Interstitials:** 1–2 per film, 1.5–3 s, between two beats whose content they bridge, without a voice line. A
  `kinetic` line holds about 20 characters on one line; a longer one breaks before its closing part onto a second
  line. The agent proposes them with the beats; the maintainer approves them with the voice lines.
- **Sound:** CC0 music under the voice, ducked while it speaks; sound effects from HyperFrames' library come with the
  beats.
- **Narration:** the sonic logo (Lily whispering "N G origin" in a hall; `sonic-logo.mjs` renders it to
  `.videos/reference/<film>/sonic-logo.flac`, next to `film.mjs`, gitignored with the whisper take beside it) opens the
  title, 0.45 s in; everything after it
  is the ElevenLabs voice Chris at tempo 1.05, an advertising read. No thanks for watching: the last word is the one
  thing to do.
- **Never:** naming or showing a specific coding agent or vendor; Angular's logo, shield artwork or colours; "zero
  bytes" or a production claim stronger than "Production builds drop it."; particles, ray bursts, stars; tilting real
  lifted UI (only generated plates tilt); the macOS system voices.

## HyperFrames, privately

- Run HyperFrames **only** through `node .agents/skills/origin-video/scripts/hf.mjs <command>`: it switches telemetry,
  update checks and auto and optional installs off, keeps the keys of outside services (HeyGen, Gemini, ElevenLabs, …)
  out of its environment and refuses everything that uploads, signs in or reads credentials. Never run
  `hyperframes usage` (it reads Claude Code's credentials), `publish`, `cloud`, `lambda`, `auth`, `audio` (its best
  quality uploads the sound to HeyGen), nor `snapshot --describe` (it sends frames to Gemini). No HeyGen account is
  needed. The only outside services are ElevenLabs text to speech and Openverse. HyperFrames' compiler would also fetch
  from Google Fonts any family it finds no `@font-face` for, and it has no switch for that: the film names only its own
  faces (`lib/fonts.mjs`), and `build.mjs` stops on a page or stylesheet that would make it fetch.
- HyperFrames, GSAP and three.js are pinned exactly in the skill's own `package.json`, with its lockfile and an `.npmrc`
  for the public registry. Install once with `npm ci` inside `.agents/skills/origin-video/`. The repo root installs none
  of them; Playwright comes from the root. Chrome for HyperFrames comes once:
  `node .agents/skills/origin-video/scripts/hf.mjs browser ensure`. `hf.mjs doctor` reports `ok: false` without Docker,
  Kokoro and MusicGen, which no film needs; Node, FFmpeg, FFprobe and Chrome must be ok.
- What HyperFrames itself knows (timeline rules, `data-*` attributes, lint and check codes, audio, captions, 3D) is in
  the package: `.agents/skills/origin-video/node_modules/hyperframes/dist/skills/hyperframes/SKILL.md` and its
  `references/`. Read them before writing a new pattern; don't install HyperFrames' own skills or plugin.

## Making a film

`scripts/` and `templates/` are in this skill's folder; `.videos/` is at the repo root. Run everything from the repo
root (`S=.agents/skills/origin-video/scripts`).

1. **The source must exist.** The picture comes from the film app (`projects/tour`). Every label, toast and block line
   in the film is real output of that app, not typed from memory: `node $S/real-output.mjs` records them into
   `.videos/reference/<film>/real-output.json`, next to `template-check.json` (the `Template:` line Angular 22 adds,
   checked once on a real Angular 22 app). `film.mjs` reads both files instead of quoting them. No committed script
   regenerates `template-check.json`; it is `{ angular, ok, block, templateLine }` (the Angular version, whether the
   line appeared, the whole block copied, and its `Template: <file>:<line>` line). It was made by a one-time check in
   a throwaway Angular app, version 22.1.4 or newer, with ng-origin installed, `enableTemplateSourceLocations` set in
   its development tsconfig and the app served in development: Alt+Click the element, read `window.ngOrigin.last`. The tour app runs
   Angular 20.3, so its blocks hold no Template line; a block the film shows takes it where ng-origin prints it,
   after the projection line (`Projected into` or `Rendered in`) and before `Find:` (the order of
   `projects/ng-origin/runtime/src/format/block.ts`: Page, Outlet…, Element, Inside, Declared in, projection,
   Template, Find, Chain, Context).
2. **Build and serve** the film app, statically, on port `4430` (check `lsof -i :4430` first; stop only what you
   started, by PID).
3. **Lift** each state the film shows: a config like `templates/lift-config.example.json` in
   `.videos/reference/<film>/`, then `node $S/lift.mjs <config> .videos/work/<film>/lift/<build>`, where `<build>` is
   the key the film gives it in `builds`. A click needs a before and an after state; marks put `data-v` hooks on what
   the camera and cursor aim at.
4. **Check the lift:** `node $S/verify-lift.mjs .videos/work/<film>/lift/<build> <css> <state…>` and read every
   `cmp-*.png` (real left, lift right). Fix the lift until they match.
5. **Describe the film** in `.videos/reference/<film>/film.mjs`, starting from `templates/film.example.mjs`. It exports
   `{ kind: 'tour', line, command, builds, marks, music, scenes(ctx) }`:
   - `builds`: `{ tour: { scope: 'ngo', css: 'ui-tour.css' } }`; the scope keeps several builds' styles apart (the
     lift's own scope is `ngo`).
   - `music`: `{ file, from }` (step 8), or `null` for none.
   - `marks`: `{ 'build/state': { name: selector } }`, everything camera, cursor and highlights aim at.
   - `scenes({ box, mid, pointer, enters, leaves })` returns the scenes in order. `box('state.name')` is a measured
     mark in stage space, `mid(box, dx, dy)` its centre; `pointer(cur, t)` is where a cursor with keys `cur` is at
     scene time t (eased as the timeline moves it), `enters(cur, box, from?)` and `leaves(cur, box, from?)` the first
     time it is inside or outside a box (or `null`), for timing overlay steps to the pointer; times inside a scene are
     scene time. Every scene has `id`, `kind`, `dur` and
     optionally `vo: { at, text, seed?, sub? }`:

   | `kind`     | Fields                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
   | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | `title`    | `dur`, the title's voice line                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
   | `end`      | `dur: 5.5`, `vo: { at: 1.55, text: … }`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
   | `app`      | `wins: [['build/state', alt?]…]` (a window per state; `alt` is HTML or a function that changes the lifted HTML), `cap`, `cam: [{ t, cx, cy, z, hold?, drift? }]`, `cur: [{ t, x, y }]`, `vis: [in0, in1, out0?, out1?]`, `clicks`, `fades: [{ win, at }]`, `his: [{ name, box, at }]`, `scan`, `light: [t0, t1]`, `extra(tl, sfx)`, `overlay: { hover: [{ t, mark: 'state.mark' \| null, label }], pick?: { t, mark, toast } }` (the tool's outline and label at each hover step, `null` hides them; the toast at the pick, which must land on the hovered mark; labels and the toast's text from `real-output.json`), `clipboard: [{ at, until?, lines, lit?: [i…], x, y }]` (what a pick copied, on a card at stage (x, y) outside the camera; lines from `real-output.json`'s blocks, in their order; `lit` names the lines to light) |
   | `code`     | `file`, `src` (lines, verbatim), `typedLine?` (none: nothing typed), `t0`, `cap`, `win: { states: [before, after], hide?, after?, cam? }` (none: the card in the middle), `veil`, `width`, `fs` (18), `block` (`src` is an origin block: keys muted, lines checked against real output), `lit: { lines: [i…], at }` (the lines it names lit at once, a band per run of neighbours)                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
   | `tourCode` | `file`, `src`, `typed` (lines), `t0`, `seconds`, `cap`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
   | `terminal` | `prompt` (the typed instruction), `pasted` (lines in the pasted block), `steps` (`['Read <file>', 'Update <file>']`), `diff: { line, before, after }` (verbatim), `t0`, `cap`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
   | `explode`  | `plates` (back to front, `{ label, line, role }`, roles `page`, `page`, `component`, `wrapper`, `library`, `element`; `line` is the block's line, verbatim), `ray` (the line the dive lands on, `'Template: src/app/widget/widget.html:2'`), `cap`; `dur` at least 6.3 (it lands at 6 s and holds)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
   | `slash`    | `chip` (a file name), `head` (`'Plain **text.**'`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
   | `split`    | `outs: [[label, css]…]` (real values from the lifted CSS), `cap`, `label`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
   | `kinetic`  | `text` (`'Fast. **Really fast.**'`; longer than ~20 characters: two lines, `'Dev mode only. **Production builds drop it.**'`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

   A new beat is a description plus a few lines of arithmetic on `box`, not a new generator. A new pattern goes into
   `scripts/lib/` with a test.

6. **Measure:** `node $S/measure.mjs <film>` writes `.videos/work/<film>/coords.json` and a screenshot per state in
   `measure/`. A state that was not lifted or a mark that matches nothing stops it, naming both.
7. **Voice:** write each line for a listener (starting 0.35–0.8 s into its scene). **The maintainer approves the lines
   and the interstitials before anything is generated.** Spell what Chris would read wrongly as it should sound
   (`N G origin`, `A P I`). `node $S/narrate.mjs <film> --dry` calls no API: it measures the lines already cached,
   estimates the others and says how many characters a real run would spend. `node $S/narrate.mjs <film>` generates
   what is missing (needs `ELEVENLABS_API_KEY`), writes the WAVs and `voice.json`, and stops if a line runs past its
   scene. Chris speaks about 2.6 words a second at the tempo of 1.05. The sonic logo is a step before it: `node
$S/sonic-logo.mjs .videos/reference/<film>/sonic-logo.flac` (needs the key; `--take` renders a kept whisper instead).
   `--dry` counts its 22 characters and reports it "to be generated" while the file is missing; a real run stops there.
8. **Music:** `node $S/music.mjs search <words…>` lists CC0 tracks from Openverse, nothing else. Suggest one, and let
   the maintainer listen and confirm track and licence. Then `node $S/music.mjs get <film> <id>` downloads it to
   `music/` and records it in `credits.json`. Set `music: { file, from }`; after a build,
   `node $S/hf.mjs beats .videos/work/<film>/project` writes `beats/<track>.json`: choose `from` on a strong beat.
9. **Build:** `node $S/build.mjs <film>` measures the name for title and end card and generates
   `.videos/work/<film>/project/`. It stops on a lift that would load anything from the network, and on any text of
   ng-origin's that ng-origin did not print: it reads `real-output.json` and `template-check.json` from
   `.videos/reference/<film>/`, next to `film.mjs`, and every block line a scene shows (the exploded view's plate lines
   and `ray`, the `src` of a `code` card with `block: true`, the lines of an app beat's `clipboard`) must be a line of
   one of `real-output.json`'s `blocks` or `template-check.json`'s `templateLine`; every overlay label one of its
   `labels`, every toast one of its `toasts`. The lines a block card or a clipboard card shows together must follow
   each other in one real block, in ng-origin's order, with the Template line only at its slot (step 1). Block text
   goes into a film only through these fields. Before the voice
   exists (step 7), `node $S/build.mjs <film> --no-voice` builds the picture alone, without sonic logo and lines, for
   checking and snapshots; never deliver that build.
10. **Check,** in `.videos/work/<film>/project/`: `node ../../../../$S/hf.mjs lint` (0 errors) and
    `… hf.mjs check --json` (`"ok": true`; expected are the warnings `negative_z_index` from the lifted CSS,
    `dead_stretch` in app, code, terminal and explode beats (`check` sees no canvas, and windows and cards are
    layout-ignored), `line_unread` or `text_below_floor` in interstitials,
    `composition_file_too_large` for the exploded view, whose scene code is inlined). Then
    `… hf.mjs snapshot --at <times> --no-end -o ../snap` at every scene's key moments and read every contact sheet and
    the frames that matter at full size.
11. **Show it before rendering:** `… hf.mjs preview --port 4432` opens HyperFrames' Studio on localhost, where the
    maintainer can scrub the film with sound. Fix what they find from step 5 on.
12. **Render and deliver:** `node $S/deliver.mjs <film>` renders the 60 fps master, checks its length against the film,
    measures loudness (−16 LUFS ±1, true peak ≤ −1.5 dBFS, else a two-pass loudnorm in the encodes), and writes the web
    version (30 fps, x264, CRF 20, starting on the first scene), the YouTube version (2560×1440, 60 fps, CRF 18), the
    thumbnail (1280×720 from the title's lockup), the subtitles and the contact sheet
    `.videos/work/<film>/sheet.jpg`. It also names any frame where the picture drops out or flashes up for a moment;
    look at those frames. It overwrites nothing without `--force`; `--skip-render` encodes the existing master again.
    Every MP4 is titled `ng-origin <film> · voice: elevenlabs.io`. Play the film to the maintainer
    (`open -a "QuickTime Player" .videos/ng-origin-<film>.mp4`) before it goes anywhere.
13. **Publish,** only after the maintainer's OK: the web version for the product page (`node $S/deliver.mjs tour --docs`
    copies it and the thumbnail to `docs/assets/video/ng-origin-tour.mp4` and `poster.png`, which `docs/index.html`
    plays; `--force` replaces the ones there) and the Reddit post, the
    `-youtube.mp4` with its thumbnail and the `.en.srt` for YouTube (and the dev.to embed). ElevenLabs' free plan is
    non-commercial and wants "elevenlabs.io" wherever the film is published: the MP4 title, a `Voice: elevenlabs.io`
    line below the film, in the post text and in the YouTube description. A still of every scene at its main moment goes
    to `.videos/reference/<film>/<scene id>.jpg` (960×540, from the snapshots).

## When something goes wrong

| Symptom                                                   | Cause and fix                                                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A lifted element has lost its background or gradient      | Chrome serialises `background: var(…)` followed by a longhand as empty longhands; `lift.mjs` re-reads such rules from the raw stylesheet.                                                                                                                                                                                    |
| A popover is missing or cut off in the lift               | It lived in the top layer. `lift.mjs` pins it `position: fixed` with a high `z-index` and `position-area: none`.                                                                                                                                                                                                             |
| A popover sits in the wrong place in the film             | Top-layer popovers are `position: fixed`; `.ngo { contain: layout paint }` makes the window their reference.                                                                                                                                                                                                                 |
| A later state still shows an earlier one's inputs         | The app keeps control values across navigation: reset it and `goto` again before lifting the next beat.                                                                                                                                                                                                                      |
| `check` fails on fonts                                    | The CSS names a family that doesn't come along: the film's fonts are loaded from `assets/fonts/` under their own family names (`--sans`, `--mono`).                                                                                                                                                                          |
| The build stops: "would make HyperFrames fetch fonts"     | HyperFrames fetches from Google Fonts every family it finds no `@font-face` for (system fonts are aliased, bundled ones supplemented) and puts Inter before a generic first family. `lift.mjs` maps the app's stacks onto `var(--sans, sans-serif)` and `var(--mono, monospace)`; lift again, or name only the film's faces. |
| `css_transition_used` in `lint`                           | Transitions and animations run on the browser's clock: the build strips them from the lifted CSS. Something that should move is driven from the timeline.                                                                                                                                                                    |
| Duplicate ids, broken SVG references                      | Several windows per page: the build prefixes ids per window, `url(#…)` and `href="#…"` with them. An id you add in `alt` is yours to keep unique.                                                                                                                                                                            |
| An element shows too early                                | A `fromTo` renders its start value at once: later tweens on the same property need `immediateRender: false`.                                                                                                                                                                                                                 |
| Camera or cursor aim beside the element                   | The mark was measured in another state: give it to the state the element is in, and measure again.                                                                                                                                                                                                                           |
| Monospace widths or the name's letters are off            | A page under `about:blank` loads no `file://` fonts: measuring pages are files (`measure.mjs`, `build.mjs` do this).                                                                                                                                                                                                         |
| `dead_stretch` in app beats                               | Windows carry `data-layout-ignore`, so `check` doesn't see them move: the snapshots decide.                                                                                                                                                                                                                                  |
| `text_occluded` on the name                               | The sheen is a layer over the name on purpose: both carry `data-layout-allow-occlusion`. Anything else covering text is a real finding.                                                                                                                                                                                      |
| The cursor sits at (0, 0)                                 | A scene without a cursor: it stays hidden unless `cur` is set.                                                                                                                                                                                                                                                               |
| The exploded view stays black                             | It draws once three.js and the fonts are in: `build.mjs` copies `three.module.js` and `three.core.js` into `assets/` for a film with an `explode` scene, imported relative to `index.html`. Read the console in the preview.                                                                                                 |
| The overlay's label is cut off at the window's right edge | So is the tool's: its label never flips at the right edge and the viewport clips it. Hover a mark further left if it matters.                                                                                                                                                                                                |
| The build stops: "text ng-origin did not print"           | A block line, label or toast in `film.mjs` is not in `real-output.json` (or is not `template-check.json`'s `templateLine`): take it from those files, or record them again with `real-output.mjs` if the app changed. The message names the scene and the line.                                                              |
| The toast looks grey                                      | It lies under the caption's scrim: at the pick, frame the window's bottom above the caption band.                                                                                                                                                                                                                            |
| A gradient word shows the whole gradient in every letter  | Split letters need `background-size` = word width and `background-position` = −the letter's left edge (the title does this from the measured name).                                                                                                                                                                          |
| The build stops: "would load from the network"            | The lift or a pattern references a remote file (`url(https://…)`, `@import`, `src`): make it local.                                                                                                                                                                                                                          |
| `narrate.mjs` stops: a line runs past its scene           | Shorten the line, start it earlier, or lengthen the scene; the message names scene and overhang.                                                                                                                                                                                                                             |
| `narrate.mjs` gets 401 or `quota_exceeded`                | 401: the key is wrong or lacks the Text to Speech permission. `quota_exceeded`: the month's free characters are spent; cached lines still work.                                                                                                                                                                              |
| `music.mjs` hangs or gets HTML                            | Openverse throttles anonymous clients; the script waits and retries. Try again a minute later.                                                                                                                                                                                                                               |
