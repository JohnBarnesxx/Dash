const test = require('node:test');
const assert = require('node:assert');
const G = require('../gym-core.js');

const set = (day, weight, reps) => ({ date: `2026-01-0${day}T12:00:00`, weight, reps });

test('a session is the strongest set of each day, oldest first', () => {
  const s = G.sessions([set(3, 60, 8), set(1, 60, 5), set(3, 70, 2), set(3, 50, 8)], false);
  assert.deepEqual(s.map((l) => [l.weight, l.reps]), [[60, 5], [60, 8]]);
});

test('strength rises with reps and weight; bodyweight counts reps', () => {
  assert.ok(G.strength({ weight: 60, reps: 9 }) > G.strength({ weight: 60, reps: 8 }));
  assert.ok(G.strength({ weight: 62.5, reps: 8 }) > G.strength({ weight: 60, reps: 8 }));
  assert.equal(G.strength({ weight: 0, reps: 12 }, true), 12);
});

test('the week has three workouts and four rest days', () => {
  const plan = G.weekPlan(undefined, [{ id: 'push' }, { id: 'pull' }, { id: 'legs' }]);
  assert.deepEqual(plan, { 1: 'push', 3: 'pull', 5: 'legs' });
  assert.equal(G.planError(plan), '');
  assert.match(G.planError({ 1: 'push' }), /exactly 3/);
});
