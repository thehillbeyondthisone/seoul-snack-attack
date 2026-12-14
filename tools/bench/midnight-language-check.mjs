import assert from 'node:assert/strict';
import { isKorean, setKorean } from '../../src/midnight/language.js';
import { Night, KEY, STAMPS, byId, SINGERS, ORDERS, CHAPTERS } from '../../src/midnight/night.js';
import { RECIPES } from '../../src/midnight/recipes.js';

// Hold references the way the open journal, deck and orders menu do.
const stamps = [...STAMPS], orders = Object.values(ORDERS), recipes = Object.values(RECIPES);
const singers = JSON.stringify(SINGERS);
const read = () => [
  ...stamps.flatMap(s => [s.name, s.hint, s.reward]),
  ...orders.flat(), ...CHAPTERS, ...recipes.flatMap(r => [r.label, r.hint]),
];
assert.ok(orders.every(order => Array.isArray(order) && order.length === 2));
assert.ok(Array.isArray(CHAPTERS) && CHAPTERS.length === 6);
assert.equal(isKorean(), false);
const english = read();
assert.ok(english.every(text => typeof text === 'string' && /[A-Za-z]/.test(text)));
for (const s of SINGERS) {
  assert.equal(byId[s.id].name, s.name);
  assert.equal(byId[s.id].reward, s.line);
}
let saved = JSON.stringify({preferences: {korean: 'false'}});
const storage = {getItem: () => saved, setItem(key, value) { assert.equal(key, KEY); saved = value; }};
const night = new Night(storage);
assert.equal(new Night(null).preferences.korean, false);
assert.equal(night.preferences.korean, false);
night.start();
night.stamp('fish');
night.preferences.korean = true;
night.save();
const loaded = new Night(storage);
assert.ok(loaded.preferences.korean && loaded.has('fish'));
setKorean(loaded.preferences.korean);
assert.equal(JSON.stringify(SINGERS), singers, 'singer metadata stays unchanged');
for (const s of stamps) assert.equal(byId[s.id], s);
const korean = read();
assert.equal(korean.length, english.length);
for (const [i, text] of korean.entries()) {
  assert.match(text, /[가-힣]/, english[i]);
  assert.doesNotMatch(text, /[A-Za-z]/, english[i]);
}
setKorean(false);
assert.deepEqual(read(), english);
assert.deepEqual(loaded.run, night.run);
console.log('PASS Korean and English switching, save preference and', english.length, 'localized strings');
