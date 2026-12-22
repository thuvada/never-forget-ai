// Run: node --experimental-strip-types lib/mileage.test.ts
import assert from 'node:assert/strict';
import { mileageState, shouldNotify, nextDueMileage, addMonths } from './mileage.ts';

const base = { interval_miles: 5000, last_service_mileage: 40000, lead_miles: 300, last_notified_for: null };
assert.equal(nextDueMileage(base), 45000);
assert.equal(mileageState(base, 43900).status, 'ok');
assert.equal(mileageState(base, 43900).remaining, 1100);
assert.equal(mileageState(base, 44700).status, 'soon');
assert.equal(mileageState(base, 45000).status, 'overdue');
assert.equal(mileageState(base, 46000).remaining, -1000);
// interval not configured: never assumed
assert.equal(mileageState({ ...base, interval_miles: null }, 50000).status, 'unset');
assert.equal(mileageState(base, null).status, 'unset');
// notify once per due mileage
assert.equal(shouldNotify(base, 43900), false);
assert.equal(shouldNotify(base, 44800), true);
assert.equal(shouldNotify({ ...base, last_notified_for: 45000 }, 44900), false);
// after a new service the due mileage changes, so it can notify again
assert.equal(shouldNotify({ ...base, last_service_mileage: 45200, last_notified_for: 45000 }, 49900), true);
// months
assert.equal(addMonths('2026-08-31', 6), '2027-02-28');
assert.equal(addMonths('2026-11-15', 3), '2027-02-15');
console.log('mileage tests passed');
