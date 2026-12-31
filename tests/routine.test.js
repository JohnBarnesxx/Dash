const test = require('node:test');
const assert = require('node:assert');
const R = require('../routine.js');

// 2026-01-05 is a Monday.
const at = (day, h, m = 0) => new Date(2026, 0, day, h, m);

test('each weekday has its own wake-up and bedtime', () => {
  const h = R.defaultHours();
  h[1] = { wake: '06:30', bed: '22:00' };
  assert.deepEqual(R.dayWindow(h, at(5, 12)), { wake: 390, bed: 1320, now: 720 });
  assert.deepEqual(R.dayWindow(h, at(6, 12)), { wake: 480, bed: 1440, now: 720 });
});

test('a bedtime after midnight keeps the previous day going', () => {
  const h = R.defaultHours();
  h[5] = { wake: '07:00', bed: '01:30' };
  assert.deepEqual(R.dayWindow(h, at(10, 1)), { wake: 420, bed: 1530, now: 1500 });
  assert.equal(R.dayWindow(h, at(10, 2)).now, 120);
});

test('everyday tasks are added once a day, without duplicates', () => {
  const tasks = [{ text: 'read' }, { text: 'stretch' }];
  const goals = [{ text: 'read', done: false }];
  assert.equal(R.addDaily(tasks, goals, '2026-01-05'), true);
  assert.deepEqual(goals.map((g) => g.text), ['read', 'stretch']);
  goals.pop();
  assert.equal(R.addDaily(tasks, goals, '2026-01-05'), false);
  assert.equal(goals.length, 1);
  R.addDaily(tasks, goals, '2026-01-06');
  assert.equal(goals.length, 2);
});
