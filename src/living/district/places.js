// Places between the four opening shots, so a walk through the world never runs into an empty stretch.
// Each module exports buildDistrict(THREE, { seed }) like crossing.js, plus `locals` (district/locals.js).
// Loaded by the player only, never by record.mjs: adding a place cannot change a tape.
import * as harbourfront from './place-harbourfront.js';
import * as lanes from './place-lanes.js';
import * as tramstreet from './place-tramstreet.js';
import * as mainroad from './place-mainroad.js';
import * as interiors from './place-interiors.js';
import { WALKING } from './walking.js';

export const PLACES = [harbourfront, lanes, tramstreet, mainroad, interiors];
if (WALKING) PLACES.push(await import('./place-shops.js')); // open shops and a picture house along the neon frontage, for walkers only
// ?locals=row: a test row with one person per act (qa/locals-row.js), for looking at the people close up
if (new URLSearchParams(globalThis.location?.search ?? '').get('locals') === 'row') PLACES.push(await import('../qa/locals-row.js'));
