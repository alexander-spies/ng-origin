import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  clobbered,
  docsCopies,
  dropouts,
  posterArgs,
  targets,
  titleOf,
  titleStart,
  webArgs,
  youtubeArgs,
} from '../deliver.mjs';
import { TITLE_LOCKUP } from '../lib/cards.mjs';

const has = (args, ...seq) => args.some((_, i) => seq.every((s, k) => args[i + k] === s));

test('refuses to overwrite', () => {
  assert.deepEqual(
    clobbered(['a.mp4', 'b.png'], (p) => p === 'b.png'),
    ['b.png'],
  );
});

test('targets are the four deliverables and the docs copy of the tour', () => {
  const t = targets('tour');
  assert.ok(t.some((p) => p.endsWith('docs/assets/video/ng-origin-tour.mp4')));
  assert.ok(t.some((p) => p.endsWith('docs/assets/video/poster.png')));
  for (const end of [
    '.videos/ng-origin-tour.mp4',
    '.videos/ng-origin-tour-youtube.mp4',
    '.videos/ng-origin-tour-youtube-thumbnail.png',
    '.videos/ng-origin-tour.en.srt',
  ])
    assert.ok(
      t.some((p) => p.endsWith(end)),
      end,
    );
});

test('the title credits the voice', () => {
  assert.equal(titleOf('tour'), 'ng-origin tour · voice: elevenlabs.io');
});

test('web encode starts on the first scene: no frame is swapped in', () => {
  const a = webArgs({ master: 'm.mp4', out: 'o.mp4', crf: 20, title: titleOf('tour') });
  assert.ok(!a.includes('-filter_complex'));
  assert.ok(!a.some((x) => /trim=|concat/.test(x)));
  assert.ok(has(a, '-i', 'm.mp4', '-vf', 'fps=30'));
  assert.ok(has(a, '-crf', '20'));
  assert.ok(has(a, '-movflags', '+faststart'));
  assert.ok(has(a, '-metadata', 'title=ng-origin tour · voice: elevenlabs.io'));
  assert.ok(has(a, '-preset', 'slow', '-tune', 'animation'));
  assert.ok(!a.includes('-af'));
  assert.ok(
    has(
      webArgs({ master: 'm.mp4', out: 'o.mp4', crf: 20, title: 't', loudnorm: 'loudnorm=I=-16' }),
      '-af',
      'loudnorm=I=-16',
    ),
  );
});

test('youtube is 1440p60', () => {
  const a = youtubeArgs({ master: 'm.mp4', out: 'y.mp4', title: titleOf('tour') });
  assert.ok(a.some((x) => x.includes('scale=2560:1440:flags=lanczos')));
  assert.ok(has(a, '-r', '60'));
  assert.ok(has(a, '-crf', '18'));
  assert.ok(has(a, '-metadata', 'title=ng-origin tour · voice: elevenlabs.io'));
});

test('thumbnail and poster come from the lockup', () => {
  const t = posterArgs({ master: 'm.mp4', out: 't.png', width: 1280, height: 720 });
  assert.ok(has(t, '-ss', String(TITLE_LOCKUP)));
  assert.ok(t.some((x) => x.includes('scale=1280:720')));
});

test('the lockup is found inside the title scene, wherever the film puts it', () => {
  const t = posterArgs({ master: 'm.mp4', out: 't.png', width: 1280, height: 720, from: 5 });
  assert.ok(has(t, '-ss', String(5 + TITLE_LOCKUP)));
});

test('the docs page gets the web version and the thumbnail, under the names it plays', () => {
  const [[video, videoTo], [poster, posterTo]] = docsCopies('tour');
  assert.ok(video.endsWith('.videos/ng-origin-tour.mp4'));
  assert.ok(videoTo.endsWith('docs/assets/video/ng-origin-tour.mp4'));
  assert.ok(poster.endsWith('.videos/ng-origin-tour-youtube-thumbnail.png'));
  assert.ok(posterTo.endsWith('docs/assets/video/poster.png'));
});

test('dropouts finds frames that leave the light and come back', () => {
  // one frame dark, two frames bright: both are dropouts; times in seconds at 10 fps
  assert.deepEqual(dropouts([100, 100, 40, 100, 100, 100, 160, 160, 100, 100], 10), [0.2, 0.6]);
});

test('dropouts leaves cuts, ramps and flashes that fade alone', () => {
  assert.deepEqual(dropouts([100, 100, 40, 40, 40, 40], 10), []);
  assert.deepEqual(dropouts([10, 20, 30, 40, 50, 60], 10), []);
  assert.deepEqual(dropouts([60, 60, 200, 170, 140, 110, 80, 60], 10), []);
});

test('the title scene starts where the scenes before it end', () => {
  const scenes = [
    { id: 'hook', kind: 'app', dur: 5 },
    { id: 'title', kind: 'title', dur: 4.1 },
  ];
  assert.equal(titleStart(scenes, { logo: 3.42 }), 5);
  assert.equal(titleStart([{ id: 'a', kind: 'app', dur: 2 }], {}), 0);
});
