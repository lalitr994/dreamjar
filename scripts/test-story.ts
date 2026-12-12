import assert from 'node:assert/strict';
import { parseStory } from '../packages/shared/src/index.ts';
import { softenPrompt, softenStory } from '../apps/worker/src/safety.ts';

// parseStory: fenced/prose-wrapped JSON, trimming, page cap, bad pages dropped
const wrapped = 'Sure! Here it is:\n```json\n' + JSON.stringify({
  title: '  The Cloud House  ',
  pages: [
    { text: 'You float up.', scene_prompt: 'a girl on a cloud' },
    { text: 'Cat talks.', scene_prompt: 'a cat and moon' },
    { text: '', scene_prompt: 'dropped: empty text' },
    { text: 'Tea.', scene_prompt: 'tea with the moon' },
    { text: 'Sleep.', scene_prompt: 'hammock between stars' },
    { text: 'Extra.', scene_prompt: 'fifth page kept' },
    { text: 'More.', scene_prompt: 'sixth page kept' },
    { text: 'Too many.', scene_prompt: 'seventh page capped' },
  ],
}) + '\n```';
const s = parseStory(wrapped);
assert.equal(s.title, 'The Cloud House');
assert.equal(s.pages.length, 6); // capped at LIMITS.pagesMax
assert.equal(s.pages[2].text, 'Tea.');
assert.throws(() => parseStory({ title: 'x', pages: [{ text: 'a', scene_prompt: 'b' }] }), /usable pages/);
assert.throws(() => parseStory('no json here'), /No JSON/);
assert.throws(() => parseStory({ pages: [] }), /title/);
assert.deepEqual(parseStory({ title: 'Obj', pages: [1, 2, 3].map((n) => ({ text: `t${n}`, scene_prompt: `p${n}` })) }).pages.length, 3);

// softening
assert.equal(softenPrompt('A monster with a knife chases you.'), 'A fluffy shy creature with a bubble wand chases you.');
assert.equal(softenPrompt('Two zombies with guns.'), 'Two sleepy pajama friends with bubble wands.');
const p = softenPrompt('A zombie in a burning house. Two people kissing on a bed. Blood on the floor.');
assert.ok(!/zombie|burning|kiss|blood/i.test(p), p);
assert.ok(/sleepy pajama friend/.test(p) && /glitter/.test(p), p);
assert.equal(softenPrompt('Naked people.'), 'a cozy dreamy night scene with soft clouds, stars and a smiling moon');
assert.equal(softenPrompt('A Bloodhound puppy'), 'A Bloodhound puppy'); // word boundary: no false hit
// Grown-up styles keep monsters and mood but never show graphic harm or adult content.
assert.equal(softenPrompt('A monster with a knife chases you.', 'cinematic'), 'A monster with a flashlight chases you.');
assert.equal(softenPrompt('Blood on the floor of a dark hallway.', 'cinematic'), 'shadows on the floor of a dark hallway.');
assert.equal(softenPrompt('Naked people.', 'painterly'), 'a quiet moonlit landscape under drifting clouds and stars');
const st = softenStory({ title: 'T', pages: [{ text: 'You were nude. Then you flew.', scene_prompt: 'a ghost' }] });
assert.equal(st.pages[0].text, 'Then you flew.');
assert.equal(st.pages[0].scene_prompt, 'a friendly little ghost');
console.log('all story/safety tests passed');

// Page count follows how much was remembered.
{
  const { pageCountFor } = await import('../packages/shared/src/index.ts');
  assert.equal(pageCountFor('I was flying over a city.'), 2);
  assert.equal(pageCountFor('word '.repeat(60)), 3);
  assert.equal(pageCountFor('word '.repeat(150)), 4);
  assert.equal(pageCountFor('word '.repeat(190)), 5);
  assert.equal(pageCountFor('word '.repeat(260)), 6);
  console.log('page count tests passed');
}

// Shrunk copies are named so they are never shrunk twice.
{
  const { compactPath, isCompact } = await import('../apps/worker/src/storage.ts');
  assert.equal(compactPath('u/d/2-1.jpg', 'image/webp'), 'u/d/2-1-c.webp');
  assert.equal(compactPath('u/d/2-1.png', 'image/jpeg'), 'u/d/2-1-c.jpg');
  assert.ok(isCompact('u/d/2-1-c.webp') && !isCompact('u/d/2-1.jpg'));
  console.log('compact path tests passed');
}
