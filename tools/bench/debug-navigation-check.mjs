// Backtick-menu tour routes. Pure Node: no browser or WebGL required.
import assert from 'node:assert/strict';
import { DEBUG_DESTINATIONS, REVIEW_DESTINATIONS, destinationUrl } from '../../src/ui/debug-destinations.js';
import { HUD } from '../../src/world/data/color-bible.js';

const destinations = [...DEBUG_DESTINATIONS, ...REVIEW_DESTINATIONS];
const byId = new Map(destinations.map((destination) => [destination.id, destination]));
const base = 'https://example.test/snack/?world=proc&dive=1&rain=heavy#old';

assert.equal(byId.size, destinations.length, 'location ids must be unique');
assert.deepEqual(DEBUG_DESTINATIONS.map(({ id }) => id), ['stunt-delivery', 'current-seoul', 'drain-jump']);
assert.ok(destinations.every(({ label }) => label.includes(' · ')), 'location labels must be bilingual');
for (const place of destinations) {
  const url = new URL(destinationUrl(base, place));
  assert.equal(url.hash, '');
  assert.equal(url.searchParams.get('rain'), place.params.rain ?? null, 'stale weather cleared or explicitly replaced');
  if (place.id === 'current-seoul') {
    for (const flag of ['gameplay', 'building', 'overdub', 'dive']) assert.equal(url.searchParams.has(flag), false);
  }
}

assert.equal(
  destinationUrl(base, byId.get('street-drive')),
  'https://example.test/snack/?world=pilot&building=street-assembly&intro=off&props=off',
);
assert.equal(
  destinationUrl(base, byId.get('stunt-delivery')),
  'https://example.test/snack/?world=pilot&building=stunt-block&gameplay=stunt&intro=off&time=dusk',
);
assert.equal(
  destinationUrl(base, byId.get('overdub-review')),
  'https://example.test/snack/?world=pilot&building=stunt-block&gameplay=stunt&intro=off&overdub=review&time=dusk',
);
assert.equal(
  destinationUrl(base, byId.get('building-kit')),
  'https://example.test/snack/building-pilot.html',
);
assert.equal(
  destinationUrl(base, byId.get('drain-jump')),
  'https://example.test/snack/?world=expanse2&dive=ramp&intro=off&time=night',
);
assert.equal(
  destinationUrl(base, byId.get('colour-bible')),
  'https://example.test/snack/color-bible.html',
);
assert.equal(HUD.nav, 0x3fd2e6, 'tour affordance must use the bible navigation cyan');

console.log(`PASS  ${DEBUG_DESTINATIONS.length} deterministic backtick-menu tour destinations`);
console.log('PASS  Snack Street is first, inspection routes are separate, stale flags are cleared');
console.log('PASS  tour accent is the colour-bible navigation cyan');
