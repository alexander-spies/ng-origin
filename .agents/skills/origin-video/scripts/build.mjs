// Generates a film's HyperFrames project from its description, the measured marks and the voice.
//   node build.mjs <film>
// Reads .videos/reference/<film>/film.mjs, .videos/work/<film>/coords.json (measure.mjs) and voice.json (narrate.mjs),
// and writes .videos/work/<film>/project/: index.html (the scenes back to back, voice, sound effects, music ducked
// under the voice), compositions/<scene>.html, and assets/ (GSAP, three.js for an exploded view, fonts, logo, the
// lifted CSS, voice, music, sound effects). Everything the render needs is local; a lift that would load something
// from the network stops the build.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { app, code, sceneCtx, tourCode } from './lib/beats.mjs';
import { kinetic, slash, split } from './lib/interstitials.mjs';
import { end, title } from './lib/cards.mjs';
import { explode } from './lib/explode.mjs';
import { fontFetches } from './lib/fonts.mjs';
import { terminal } from './lib/terminal.mjs';
import { FONTS, n2 } from './lib/look.mjs';
import { LEVELS, duck, layout } from './lib/mix.mjs';
import { MODULES, SKILL, SYMBOL, loadFilm, paths } from './lib/paths.mjs';
import { loadCss, loadState, missingCss } from './lib/states.mjs';

const SFX = join(MODULES, 'hyperframes/dist/skills/media-use/audio/assets/sfx');
// The music comes in on a beat at the title's impact (0.6 s): `from` is that beat's time in the track.
const MUSIC_AT = 0.58;

const KINDS = {
  title: (s, c) => title({ id: s.id, dur: s.dur, line: c.film.line, fold: c.film.fold }),
  end: (s, c) => end({ id: s.id, dur: s.dur, command: c.film.command, line: c.film.endLine }),
  app: (s, c) => app(s, c.ctx),
  code: (s, c) => code(s, c.ctx),
  tourCode: (s) => tourCode(s),
  terminal: (s) => terminal(s),
  explode: (s) => explode(s),
  slash: (s) => slash(s),
  split: (s) => split(s),
  kinetic: (s) => kinetic(s),
};

// Where a page would load something from the network: src/srcset/poster, url(), @import, and href on elements that
// load (link, use, image, script). A link a viewer would click (<a href>) or an XML namespace loads nothing.
const REMOTE = [
  /\b(?:src|srcset|poster)\s*=\s*["']?\s*https?:\/\/[^"'\s>]*/gi,
  /url\(\s*["']?\s*https?:\/\/[^)]*\)/gi,
  /@import\s+["']https?:\/\/[^"']*["']/gi,
  /<(?:link|use|image|script|img|source|iframe)\b[^>]*\s(?:xlink:)?href\s*=\s*["']https?:\/\/[^"']*["']/gi,
];
export const remoteRefs = (text) => REMOTE.flatMap((re) => text.match(re) ?? []);

const probe = (file) =>
  Number(
    execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file], {
      encoding: 'utf8',
    }),
  );

/**
 * film: the description (with `scenes(ctx)`, `builds`, `music`, `line`, `command`); coords: coords.json; voice:
 * voice.json; out: the project dir; liftDir(build),
 * voiceDir, musicDir: where the inputs are. Writes only under `out` and returns { files }.
 */
export function build({ film, coords, voice, out, liftDir, voiceDir, musicDir }) {
  const marks = sceneCtx(coords);
  const scenes = film.scenes(marks);
  const { total, scenes: placed, lines } = layout(scenes, voice);
  const lifted = { builds: film.builds, liftDir };
  const noCss = missingCss(lifted);
  if (noCss.length) throw new Error(noCss.join('\n'));
  const c = { film, ctx: { state: (ref, wid) => loadState(lifted, ref, wid), box: marks.box } };
  for (const d of ['compositions', 'assets']) rmSync(join(out, d), { recursive: true, force: true });
  for (const d of [
    'compositions',
    'assets/fonts',
    'assets/img',
    'assets/voice',
    'assets/sfx',
    ...(film.music ? ['assets/music'] : []),
  ])
    mkdirSync(join(out, d), { recursive: true });
  const files = [];
  const write = (rel, text) => {
    const f = join(out, rel);
    writeFileSync(f, text);
    files.push(f);
  };
  const copy = (from, rel) => {
    const f = join(out, rel);
    copyFileSync(from, f);
    files.push(f);
  };

  // scenes; their sounds move to film time
  const sfx = [];
  scenes.forEach((s, i) => {
    const make = KINDS[s.kind];
    if (!make) throw new Error(`scene '${s.id}': unknown kind '${s.kind}' (${Object.keys(KINDS).join(', ')})`);
    const { html, sfx: own } = make(s, c);
    write(`compositions/${s.id}.html`, html);
    for (const [file, at, vol, dur] of own) sfx.push([file, n2(placed[i].start + at), vol, dur]);
  });

  // assets
  copy(join(MODULES, 'gsap/dist/gsap.min.js'), 'assets/gsap.min.js');
  // the exploded view imports three.module.js, which imports three.core.js next to it
  if (scenes.some((s) => s.kind === 'explode'))
    for (const f of ['three.module.js', 'three.core.js']) copy(join(MODULES, 'three/build', f), `assets/${f}`);
  for (const f of ['InterVariable.woff2', 'JetBrainsMono[wght].woff2'])
    copy(join(SKILL, 'assets/fonts', f), `assets/fonts/${f}`);
  copy(SYMBOL, 'assets/img/symbol.png');
  const sheets = Object.keys(film.builds);
  for (const b of sheets) write(`assets/ui-${b}.css`, loadCss(lifted, b));
  for (const l of lines) copy(join(voiceDir, `${l.id}.wav`), `assets/voice/${l.id}.wav`);
  const used = [...new Set(sfx.map((s) => s[0]))];
  const sfxLen = Object.fromEntries(used.map((f) => [f, probe(join(SFX, `${f}.mp3`))]));
  for (const f of used) copy(join(SFX, `${f}.mp3`), `assets/sfx/${f}.mp3`);
  const music = film.music ? { ...film.music, at: film.music.at ?? MUSIC_AT } : null;
  if (music) copy(join(musicDir, music.file), `assets/music/${basename(music.file)}`);

  // index: scenes back to back, then the audio
  const hosts = placed.map(
    (s, i) =>
      `      <div id="${s.id}" data-composition-id="${s.id}" data-composition-src="compositions/${s.id}.html" data-start="${s.start}" data-duration="${n2(s.dur)}" data-track-index="${i + 1}" data-track-kind="graphics" data-width="1920" data-height="1080" style="z-index:${i + 1}"></div>`,
  );
  const audio = [];
  if (music) {
    const auto = JSON.stringify({
      version: 1,
      lanes: [{ target: 'volume', points: duck(lines, music.at, total) }],
    }).replace(/"/g, '&quot;');
    audio.push(
      `      <audio id="music" class="clip" src="assets/music/${basename(music.file)}" data-start="${music.at}" data-duration="${n2(total - music.at)}" data-media-start="${music.from}" data-volume="1" data-fade-out="2.2" data-track-index="20" data-timeline-role="music" data-automation="${auto}"></audio>`,
    );
  }
  for (const l of lines)
    audio.push(
      `      <audio id="vo-${l.id}" class="clip" src="assets/voice/${l.id}.wav" data-start="${l.start}" data-duration="${n2(l.dur)}" data-volume="${LEVELS.voice}" data-track-index="${l.id === 'logo' ? 22 : 21}"></audio>`,
    );
  sfx.forEach(([f, t, v, d], i) =>
    audio.push(
      `      <audio id="sfx${i}" class="clip" src="assets/sfx/${f}.mp3" data-start="${t}" data-duration="${n2(Math.min(d ?? sfxLen[f], sfxLen[f], total - t))}" data-volume="${v}" data-track-index="${30 + i}"></audio>`,
    ),
  );
  write(
    'index.html',
    `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <title>ng-origin ${film.id ?? ''}</title>
    <script src="assets/gsap.min.js"></script>
${sheets.map((b) => `    <link rel="stylesheet" href="assets/ui-${b}.css" />`).join('\n')}
    <style>
${FONTS}
      * { box-sizing: border-box; }
      html, body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: #0D1117; }
      #root { position: relative; width: 1920px; height: 1080px; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${total}" data-width="1920" data-height="1080" data-fps="30">
${hosts.join('\n')}
${audio.join('\n')}
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      window.__timelines["main"] = gsap.timeline({ paused: true });
    </script>
  </body>
</html>
`,
  );

  // nothing may load from the network while the film renders
  const remote = files
    .filter((f) => /\.(html|css)$/.test(f))
    .flatMap((f) => remoteRefs(readFileSync(f, 'utf8')).map((r) => `${basename(f)}: ${r}`));
  if (remote.length)
    throw new Error(`the project would load from the network; fix the lift or the film:\n${remote.join('\n')}`);
  // nor may HyperFrames' compiler fetch fonts for it from Google Fonts (lib/fonts.mjs says when it does)
  const fonts = files
    .filter((f) => /\.(html|css)$/.test(f))
    .flatMap((f) => fontFetches(readFileSync(f, 'utf8')).map((d) => `${basename(f)}: ${d}`));
  if (fonts.length)
    throw new Error(
      `the project would make HyperFrames fetch fonts from Google Fonts; lift again (lift.mjs maps the app's fonts onto --sans and --mono) or name only the film's faces:\n${fonts.join('\n')}`,
    );
  return { files, total, scenes: placed, lines, sfx: sfx.length };
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const name = process.argv[2];
  if (!name) {
    console.error('usage: node build.mjs <film>');
    process.exit(2);
  }
  const p = paths(name);
  const film = await loadFilm(name);
  for (const [f, by] of [
    [p.coords, 'measure.mjs'],
    [p.voiceJson, 'narrate.mjs'],
  ])
    if (!existsSync(f)) {
      console.error(`${f} is missing: run ${by} ${name} first`);
      process.exit(1);
    }
  try {
    const r = build({
      film,
      coords: JSON.parse(readFileSync(p.coords, 'utf8')),
      voice: JSON.parse(readFileSync(p.voiceJson, 'utf8')),
      out: p.project,
      liftDir: film.liftDir,
      voiceDir: p.voiceDir,
      musicDir: join(p.ref, 'music'),
    });
    console.log(
      `${p.project}: ${r.scenes.length} scenes, ${r.total} s, ${r.lines.length} voice clips, ${r.sfx} sound effects`,
    );
    console.log(`scene starts: ${r.scenes.map((s) => `${s.id}@${s.start}`).join(' ')}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
