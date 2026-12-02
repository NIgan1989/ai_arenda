import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {loadPure} from './helpers/pure.mjs';

const {INTRO, introKey, firstScenes} = await loadPure('mobile/src/intro-scenes.ts');
const {tIn} = await loadPure('lib/i18n.ts');
const clips = readdirSync(new URL('../assets/intro/', import.meta.url)).filter(f => f.endsWith('.mp4')).map(f => f.slice(0, -4));
const player = readFileSync(new URL('../src/RoleIntro.tsx', import.meta.url), 'utf8');

test('each role has a short set of clips, and every clip is in the app and loaded by the player', () => {
  const used = Object.values(INTRO).flat().map(scene => scene.clip);
  for (const [role, scenes] of Object.entries(INTRO)) {
    // The first entry stays about a minute; the menu page shows every clip of the role.
    assert.ok(firstScenes(role).length >= 3 && firstScenes(role).length <= 7, role);
    assert.ok(scenes.length <= 16, role);
    for (const scene of scenes) assert.ok(scene.clip.startsWith(role + '-'), scene.clip);
  }
  assert.deepEqual([...used].sort(), [...clips].sort());
  for (const clip of clips) assert.ok(player.includes(`'${clip}':require('../assets/intro/${clip}.mp4')`), clip);
  assert.deepEqual(['guest', 'owner', 'cleaner'].map(introKey), ['aiqonaq-intro-guest-v1', 'aiqonaq-intro-owner-v1', 'aiqonaq-intro-cleaner-v1']);
});

test('the words of every clip read in Kazakh and English', () => {
  for (const scene of Object.values(INTRO).flat())
    for (const text of [scene.title, scene.text])
      // A word may stay the same in Kazakh («Автопилот»); English shows that the line is in the dictionary.
      assert.doesNotMatch(tIn('en', text), /[а-яё]/i, text);
});

test('the full film of the menu page lies on the site in parts the hosting accepts', () => {
  const page = readFileSync(new URL('../src/HowItWorks.tsx', import.meta.url), 'utf8');
  const folder = new URL(`../../public/video/${page.match(/API_URL\+'\/video\/([a-z-]+)\/index\.m3u8'/)[1]}/`, import.meta.url);
  const parts = readFileSync(new URL('index.m3u8', folder), 'utf8').split('\n').filter(line => line.endsWith('.m4s'));
  assert.ok(parts.length > 10);
  // Workers assets take files up to 25 MiB.
  for (const part of ['init.mp4', ...parts]) assert.ok(statSync(new URL(part, folder)).size < 25 * 1024 * 1024, part);
});

test('the film of each role lies on the site in parts the hosting accepts, with its poster in the app', () => {
  const films = readFileSync(new URL('../src/role-films.ts', import.meta.url), 'utf8');
  const found = [...films.matchAll(/API_URL\+'\/video\/([a-z-]+)\/index\.m3u8',poster:require\('\.\.\/assets\/intro\/([a-z-]+\.jpg)'\)/g)];
  assert.ok(found.length >= 1);
  for (const [, dir, poster] of found) {
    const folder = new URL(`../../public/video/${dir}/`, import.meta.url);
    const parts = readFileSync(new URL('index.m3u8', folder), 'utf8').split('\n').filter(line => line.endsWith('.m4s'));
    assert.ok(parts.length > 10, dir);
    for (const part of ['init.mp4', ...parts]) assert.ok(statSync(new URL(part, folder)).size < 25 * 1024 * 1024, part);
    assert.ok(statSync(new URL(`../assets/intro/${poster}`, import.meta.url)).size > 0, poster);
  }
});

test('each role film has a short one under a minute on the site (tester, 2026-12-02)', () => {
  const films = readFileSync(new URL('../src/role-films.ts', import.meta.url), 'utf8');
  const shorts = [...films.matchAll(/short:\{url:API_URL\+'\/video\/([a-z-]+)\/index\.m3u8',length:'0:(\d\d)'/g)];
  assert.equal(shorts.length, 3);
  for (const [, dir, secs] of shorts) {
    assert.ok(Number(secs) <= 60, dir);
    const folder = new URL(`../../public/video/${dir}/`, import.meta.url);
    const parts = readFileSync(new URL('index.m3u8', folder), 'utf8').split('\n').filter(line => line.endsWith('.m4s'));
    assert.ok(parts.length >= 5, dir);
    for (const part of ['init.mp4', ...parts]) assert.ok(statSync(new URL(part, folder)).size < 25 * 1024 * 1024, part);
  }
});
