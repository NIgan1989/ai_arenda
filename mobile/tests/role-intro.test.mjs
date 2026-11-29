import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {loadPure} from './helpers/pure.mjs';

const {INTRO, introKey} = await loadPure('mobile/src/intro-scenes.ts');
const {tIn} = await loadPure('lib/i18n.ts');
const clips = readdirSync(new URL('../assets/intro/', import.meta.url)).filter(f => f.endsWith('.mp4')).map(f => f.slice(0, -4));
const player = readFileSync(new URL('../src/RoleIntro.tsx', import.meta.url), 'utf8');

test('each role has a short set of clips, and every clip is in the app and loaded by the player', () => {
  const used = Object.values(INTRO).flat().map(scene => scene.clip);
  for (const [role, scenes] of Object.entries(INTRO)) {
    assert.ok(scenes.length >= 3 && scenes.length <= 7, role);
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
