// Run: TZ=America/New_York node --experimental-strip-types lib/recurrence.test.ts
import assert from 'node:assert/strict';
import { nextOccurrence, nextAfter } from './recurrence.ts';

const d = (s: string) => new Date(s);
const iso = (x: Date | null) => x && `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}T${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`;

// daily keeps wall-clock time across the March 2026 DST jump (US: Mar 8)
assert.equal(iso(nextOccurrence({ freq: 'daily', interval: 1 }, d('2026-03-07T09:00:00'))), '2026-03-08T09:00');
assert.equal(iso(nextOccurrence({ freq: 'daily', interval: 1 }, d('2026-03-08T09:00:00'))), '2026-03-09T09:00');
// monthly on the 25th
assert.equal(iso(nextOccurrence({ freq: 'monthly', interval: 1, byMonthDay: 25 }, d('2026-12-25T08:00:00'))), '2027-01-25T08:00');
// month-end clamping
assert.equal(iso(nextOccurrence({ freq: 'monthly', interval: 1, byMonthDay: 31 }, d('2027-01-31T08:00:00'))), '2027-02-28T08:00');
// weekly, specific weekdays (Mon=1, Wed=3)
assert.equal(iso(nextOccurrence({ freq: 'weekly', interval: 1, byWeekday: [1, 3] }, d('2026-12-21T07:00:00'))), '2026-12-23T07:00');
assert.equal(iso(nextOccurrence({ freq: 'weekly', interval: 1, byWeekday: [1, 3] }, d('2026-12-23T07:00:00'))), '2026-12-28T07:00');
// every other Monday
assert.equal(iso(nextOccurrence({ freq: 'weekly', interval: 2, byWeekday: [1] }, d('2026-12-21T07:00:00'))), '2027-01-04T07:00');
// yearly leap day
assert.equal(iso(nextOccurrence({ freq: 'yearly', interval: 1 }, d('2028-02-29T10:00:00'))), '2029-02-28T10:00');
// until stops the series
assert.equal(nextOccurrence({ freq: 'daily', interval: 1, until: '2026-12-21' }, d('2026-12-21T09:00:00')), null);
// skipping missed occurrences
assert.equal(iso(nextAfter({ freq: 'daily', interval: 1 }, d('2026-12-01T09:00:00'), d('2026-12-21T10:00:00'))), '2026-12-22T09:00');

console.log('recurrence tests passed');
