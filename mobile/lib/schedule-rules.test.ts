// Run: node --experimental-strip-types lib/schedule-rules.test.ts
import assert from 'node:assert/strict';
import { computeFireTimes, DEFAULT_PREFS, planSync, shiftOutOfQuiet } from './schedule-rules.ts';

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m);
const hm = (d: Date) => `${d.getDate()} ${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;

// quiet hours, overnight window 22:00 to 07:00
assert.equal(hm(shiftOutOfQuiet(at(21, 23, 30), '22:00', '07:00')), '22 7:00');  // late evening goes to next morning
assert.equal(hm(shiftOutOfQuiet(at(21, 3, 15), '22:00', '07:00')), '21 7:00');   // early morning goes to same morning
assert.equal(hm(shiftOutOfQuiet(at(21, 12, 0), '22:00', '07:00')), '21 12:00');  // daytime untouched
assert.equal(hm(shiftOutOfQuiet(at(21, 7, 0), '22:00', '07:00')), '21 7:00');    // boundary: end is not quiet
assert.equal(hm(shiftOutOfQuiet(at(21, 22, 0), '22:00', '07:00')), '22 7:00');   // boundary: start is quiet
// same-day window 13:00 to 15:00
assert.equal(hm(shiftOutOfQuiet(at(21, 14, 0), '13:00', '15:00')), '21 15:00');
assert.equal(hm(shiftOutOfQuiet(at(21, 9, 0), null, null)), '21 9:00');

const now = at(21, 8);
const prefs = { ...DEFAULT_PREFS, followUpMinutes: 30, maxFollowUps: 2 };
// follow-ups
assert.deepEqual(computeFireTimes(at(21, 9), null, 'normal', prefs, now).map(hm), ['21 9:00', '21 9:30', '21 10:00']);
// past times dropped (the due time passed, follow-ups still in the future)
assert.deepEqual(computeFireTimes(at(21, 7, 45), null, 'normal', prefs, now).map(hm), ['21 8:15', '21 8:45']);
// follow-ups disabled
assert.equal(computeFireTimes(at(21, 9), null, 'normal', { ...prefs, followUpMinutes: 0 }, now).length, 1);
// snooze later than due wins
assert.equal(hm(computeFireTimes(at(21, 9), at(21, 11), 'normal', { ...prefs, maxFollowUps: 0 }, now)[0]), '21 11:00');
// quiet hours push, high priority does not
const q = { ...prefs, quietStart: '22:00', quietEnd: '07:00', maxFollowUps: 0 };
assert.equal(hm(computeFireTimes(at(21, 23), null, 'normal', q, now)[0]), '22 7:00');
assert.equal(hm(computeFireTimes(at(21, 23), null, 'high', q, now)[0]), '21 23:00');
// collisions deduplicate (follow-up lands on same instant after shifting)
const dup = computeFireTimes(at(21, 22, 10), null, 'normal', { ...q, maxFollowUps: 1 }, now);
assert.equal(dup.length, 1);

// planSync
const items = [
  { id: 'a', next: 300, sig: 's1' }, { id: 'b', next: 100, sig: 's1' }, { id: 'c', next: 200, sig: 's2' }, { id: 'd', next: null, sig: 's1' },
];
let p = planSync(items, {}, 2);
assert.deepEqual(p.toSchedule.sort(), ['b', 'c']);       // soonest two only
assert.deepEqual(p.toCancel, []);
p = planSync(items, { b: 's1', c: 's2', a: 's1', z: 's1' }, 2);
assert.deepEqual(p.toSchedule, []);                       // unchanged, nothing rescheduled
assert.deepEqual(p.toCancel.sort(), ['a', 'z']);          // beyond cap and unknown ids cancelled
p = planSync(items, { b: 'old', c: 's2' }, 3);
assert.deepEqual(p.toSchedule.sort(), ['a', 'b']);        // changed signature or newly chosen

console.log('schedule rule tests passed');
