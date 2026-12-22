// Run: node --experimental-strip-types lib/geofence-rules.test.ts
import assert from 'node:assert/strict';
import { shouldFire, inWindow, pickNearest, COOLDOWN_MS } from './geofence-rules.ts';

const mon10 = new Date(2026, 11, 21, 10, 0); // Monday 10:00
const sat23 = new Date(2026, 11, 26, 23, 30);
const any = { on: 'arrive' as const, days: null, from: null, to: null };

assert.equal(shouldFire(any, 'enter', mon10), true);
assert.equal(shouldFire(any, 'exit', mon10), false);               // arrive rule ignores leaving
assert.equal(shouldFire({ ...any, on: 'leave' }, 'exit', mon10), true);
assert.equal(shouldFire({ ...any, days: [1, 2] }, 'enter', mon10), true);
assert.equal(shouldFire({ ...any, days: [0, 6] }, 'enter', mon10), false);
assert.equal(inWindow({ ...any, from: '09:00', to: '17:00' }, mon10), true);
assert.equal(inWindow({ ...any, from: '11:00', to: '17:00' }, mon10), false);
assert.equal(inWindow({ ...any, from: '22:00', to: '06:00' }, sat23), true);   // overnight window
assert.equal(inWindow({ ...any, from: '22:00', to: '06:00' }, mon10), false);
assert.equal(shouldFire({ ...any, lastFiredAt: mon10.getTime() - 1000 }, 'enter', mon10), false); // cooldown
assert.equal(shouldFire({ ...any, lastFiredAt: mon10.getTime() - COOLDOWN_MS - 1 }, 'enter', mon10), true);

const pts = Array.from({ length: 30 }, (_, i) => ({ latitude: 40 + i * 0.01, longitude: -74, i }));
const near = pickNearest(pts, { latitude: 40, longitude: -74 }, 20);
assert.equal(near.length, 20);
assert.equal(near[0].i, 0);
assert.ok(!near.some((p) => p.i >= 20));
console.log('geofence rule tests passed');
