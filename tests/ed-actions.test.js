const test = require('node:test');
const assert = require('node:assert');
const { create } = require('../ed-actions.js');

const NOW = new Date(2026, 0, 5, 12).getTime();
function setup(data) {
  const map = new Map(Object.entries(data || {}).map(([k, v]) => [k, JSON.stringify(v)]));
  const store = { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
  const acts = create(store, () => NOW);
  return { get: (k) => JSON.parse(store.getItem(k)), map, acts,
    run: (actions) => { const p = acts.prepare(actions); return { ...p, ...acts.commit(p.steps) }; } };
}

test('additions are safe, happen once and can be undone', () => {
  const f = setup();
  const actions = [{ type: 'add_todo', text: 'Revise' }, { type: 'add_todo', text: 'Run', day: 'tomorrow' },
    { type: 'add_event', text: 'Mock exam', date: '2026-02-01', category: 'education' },
    { type: 'add_goal', text: 'Pass the IB' }, { type: 'add_task', text: 'Essay', date: '2026-01-20', priority: 'high' }];
  const r = f.run(actions);
  assert.ok(r.steps.every((s) => !s.risky));
  assert.equal(r.done.length, 5);
  assert.equal(f.get('goals:2026-01-05')[0].text, 'Revise');
  assert.equal(f.get('goals:2026-01-06')[0].text, 'Run');
  assert.equal(f.get('planner_events_v1')[0].title, 'Mock exam');
  assert.equal(f.get('planner_tasks_v1')[0].priority, 'high');
  assert.equal(f.run(actions).done.length, 0);   // asked twice, added once
  r.undo();
  assert.equal(f.map.size, 0);
});

test('edits and removals are marked as needing a confirmation, and change nothing until run', () => {
  const f = setup({ 'goals:2026-01-05': [{ text: 'Read', done: false }], planner_events_v1: [{ id: 'e1', title: 'Mock exam', date: '2026-02-01' }] });
  const p = f.acts.prepare([{ type: 'remove_todo', text: 'read' }, { type: 'edit_event', text: 'mock', date: '2026-02-03' }]);
  assert.deepEqual(p.steps.map((s) => s.risky), [true, true]);
  assert.equal(f.get('goals:2026-01-05').length, 1);
  f.acts.commit(p.steps);
  assert.deepEqual(f.get('goals:2026-01-05'), []);
  assert.equal(f.get('planner_events_v1')[0].date, '2026-02-03');
  assert.equal(f.get('planner_events_v1')[0].id, 'e1');
});

test('removing a task or goal tidies what pointed at it', () => {
  const f = setup({ planner_goals_v1: [{ id: 'g1', name: 'IB' }], planner_tasks_v1: [{ id: 't1', text: 'Essay', goalId: 'g1' }, { id: 't2', text: 'Lab', goalId: 'g1' }],
    planner_schedule_v1: { '2026-01-06': [{ taskId: 't1', done: false }, { taskId: 't2', done: false }] } });
  f.run([{ type: 'remove_task', text: 'Essay' }, { type: 'remove_goal', text: 'IB' }]);
  assert.deepEqual(f.get('planner_tasks_v1'), [{ id: 't2', text: 'Lab', goalId: '' }]);
  assert.deepEqual(f.get('planner_schedule_v1')['2026-01-06'], [{ taskId: 't2', done: false }]);
  assert.deepEqual(f.get('planner_goals_v1'), []);
});

test('unclear names, bad values and unknown requests do nothing', () => {
  const f = setup({ 'goals:2026-01-05': [{ text: 'Read book' }, { text: 'Read notes' }] });
  const p = f.acts.prepare([{ type: 'remove_todo', text: 'read' }, { type: 'add_event', text: 'X', date: 'soon' },
    { type: 'log_weight', value: 5000 }, { type: 'delete_everything' }]);
  assert.equal(p.steps.length, 0);
  assert.equal(p.missed.length, 4);
});
