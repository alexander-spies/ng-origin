// Where a film's files live. Sources that rebuild it: .videos/reference/<film>/; everything that can be thrown away:
// .videos/work/<film>/; the finished film and its YouTube version, thumbnail and subtitles: .videos/ng-origin-<film>*.
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SKILL = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const ROOT = resolve(SKILL, '../../..');
// HyperFrames, GSAP and three come from the skill's own node_modules; the repo root keeps no video dependency.
export const MODULES = join(SKILL, 'node_modules');
// the mark every film shows, from the brand kit
export const SYMBOL = join(ROOT, 'docs/assets/brand/logo-symbol-512.png');
const VIDEOS = join(ROOT, '.videos');

export function paths(film) {
  const ref = join(VIDEOS, 'reference', film);
  const work = join(VIDEOS, 'work', film);
  const out = join(VIDEOS, `ng-origin-${film}`);
  return {
    ref,
    work,
    lift: (build) => join(work, 'lift', build),
    coords: join(work, 'coords.json'),
    measureDir: join(work, 'measure'),
    voiceDir: join(work, 'voice'),
    voiceJson: join(work, 'voice.json'),
    project: join(work, 'project'),
    master: join(work, 'master-60.mp4'),
    web: `${out}.mp4`,
    youtube: `${out}-youtube.mp4`,
    thumb: `${out}-youtube-thumbnail.png`,
    srt: `${out}.en.srt`,
    credits: join(ref, 'credits.json'),
    // the film's sonic logo (sonic-logo.mjs) and the whisper it was rendered from, kept next to film.mjs, never committed
    logo: join(ref, 'sonic-logo.flac'),
    logoTake: join(ref, 'sonic-logo-take.mp3'),
    // what ng-origin really printed (real-output.mjs) and the Angular 22 check of the Template line: build.mjs holds
    // every block line, label and toast of the film against them
    realOutput: join(ref, 'real-output.json'),
    templateCheck: join(ref, 'template-check.json'),
  };
}

// The film description, .videos/reference/<film>/film.mjs, with the lift dirs of this film attached.
export async function loadFilm(film) {
  const p = paths(film);
  const { default: f } = await import(pathToFileURL(join(p.ref, 'film.mjs')).href);
  return { ...f, id: film, liftDir: p.lift };
}
