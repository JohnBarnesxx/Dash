// Run with: node --test tests/planner.test.js
const test = require('node:test');
const assert = require('node:assert');
const P = require('../planner.js');

const MONDAY = '2027-01-04';
function availability(extra) {
  return Object.assign(P.defaultAvailability(), extra);
}
function task(id, extra) {
  return Object.assign({ id, text: id, category: 'education', priority: 'medium', duration: 60, flexible: true }, extra);
}
function plan(tasks, extra) {
  return P.plan(Object.assign({ tasks, availability: availability(), dates: [MONDAY], today: MONDAY, now: 0, schedule: {} }, extra));
}
const week = [0, 1, 2, 3, 4, 5, 6].map((n) => P.addDays(MONDAY, n));
const total = (blocks) => blocks.reduce((n, b) => n + b.end - b.start, 0);

test('blocks stay in working hours, never overlap and keep breaks', () => {
  const avail = availability({ commitments: [{ title: 'Dinner', start: '18:00', end: '19:00', days: [1] }] });
  const blocks = plan([task('a'), task('b'), task('c'), task('d')], { availability: avail }).days[MONDAY];
  assert.ok(blocks.length > 1);
  assert.deepStrictEqual(P.validate(blocks, avail, MONDAY), []);
  blocks.forEach((b, i) => {
    assert.ok(b.start >= 960 && b.end <= 1260);
    if (i) assert.ok(b.start - blocks[i - 1].end >= 10);
  });
});

test('does not fill all free time', () => {
  const r = plan([task('big', { duration: 600 })]);
  assert.ok(total(r.days[MONDAY]) <= 210);
  assert.match(r.unscheduled[0].reason, /did not fit/);
});

test('nothing is planned on days off or before now', () => {
  assert.strictEqual(plan([task('a')], { dates: ['2027-01-03'], today: '2027-01-03' }).days['2027-01-03'].length, 0);
  assert.ok(plan([task('a')], { now: 1100 }).days[MONDAY].every((b) => b.start >= 1100));
});

test('urgent work with a near deadline comes first', () => {
  const r = plan([task('later', { priority: 'low' }), task('due', { priority: 'urgent', deadline: MONDAY })]);
  assert.strictEqual(r.days[MONDAY][0].taskId, 'due');
});

test('weekly plan respects deadlines and spreads the load', () => {
  const r = plan([task('essay', { duration: 270, deadline: P.addDays(MONDAY, 2) }), task('code', { category: 'business', duration: 270 })], { dates: week });
  week.forEach((d) => {
    assert.ok(total(r.days[d]) <= 210);
    if (d > P.addDays(MONDAY, 2)) assert.ok(r.days[d].every((b) => b.taskId !== 'essay'));
  });
  assert.strictEqual(week.filter((d) => r.days[d].length).length > 1, true);
});

test('fixed tasks keep their time, and clashes are reported', () => {
  const fixed = task('class', { flexible: false, preferred: MONDAY, time: '17:00' });
  assert.strictEqual(plan([fixed]).days[MONDAY][0].start, 1020);
  const clash = availability({ commitments: [{ title: 'Work', start: '17:00', end: '18:00', days: [1] }] });
  assert.strictEqual(plan([fixed], { availability: clash }).unscheduled.length, 1);
});

test('replanning keeps finished blocks and does not change the approved schedule', () => {
  const schedule = { [MONDAY]: [
    { taskId: 'a', title: 'a', start: 960, end: 1020, done: true },
    { taskId: 'b', title: 'b', start: 1030, end: 1090, done: false }
  ] };
  const before = JSON.stringify(schedule);
  const r = plan([task('a'), task('b')], { schedule, now: 1140 });
  assert.strictEqual(JSON.stringify(schedule), before);
  assert.strictEqual(r.days[MONDAY].filter((x) => x.taskId === 'a').length, 1);
  assert.ok(r.days[MONDAY].find((x) => x.taskId === 'b').start >= 1140);
});

test('time approved on another day is not planned twice', () => {
  const schedule = { [P.addDays(MONDAY, 1)]: [{ taskId: 'a', start: 960, end: 1020 }] };
  assert.strictEqual(plan([task('a')], { schedule }).days[MONDAY].length, 0);
});

test('invalid edits are rejected', () => {
  const a = availability();
  assert.strictEqual(P.validate([{ title: 'x', start: 1000, end: 990 }], a, MONDAY).length, 1);
  assert.strictEqual(P.validate([{ title: 'x', start: 960, end: 1020 }, { title: 'y', start: 1000, end: 1030 }], a, MONDAY).length, 1);
});
