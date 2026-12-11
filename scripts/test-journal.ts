import assert from 'node:assert/strict';
import { currentStreak, moodSummary, weekDays, ymd } from '../apps/web/src/journal/stats.ts';

const today = new Date(2026, 11, 11); // Fri 11 Dec 2026
const d = (offset: number) => ymd(new Date(2026, 11, 11 + offset));

assert.equal(currentStreak([d(0), d(-1), d(-2), d(-4)], today), 3);
assert.equal(currentStreak([d(-1), d(-2)], today), 2, 'today not yet recorded keeps streak');
assert.equal(currentStreak([d(-2)], today), 0, 'missed yesterday breaks streak');
assert.equal(currentStreak([], today), 0);

const w = weekDays([d(0), d(-3)], today);
assert.equal(w.length, 7);
assert.equal(w[0].date, '2026-12-07', 'week starts Monday');
assert.equal(w.find((x) => x.isToday)?.date, '2026-12-11');
assert.deepEqual(w.filter((x) => x.has).map((x) => x.date), ['2026-12-08', '2026-12-11']);
assert.equal(w.filter((x) => x.future).length, 2);

const m = moodSummary(
  [
    { dream_date: d(0), mood: 'weird' },
    { dream_date: d(-1), mood: 'weird' },
    { dream_date: d(-2), mood: 'calm' },
    { dream_date: d(-40), mood: 'scary' },
  ],
  30,
  today,
);
assert.equal(m.total, 3);
assert.equal(m.top, 'weird');
assert.equal(m.counts.scary, 0);
assert.equal(moodSummary([], 30, today).top, null);
console.log('all journal stats tests passed');
