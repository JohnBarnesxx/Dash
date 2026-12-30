// Run with: node --test tests/timeline.test.js
const test = require('node:test');
const assert = require('node:assert');
const P = require('../planner.js');
const T = require('../timeline-core.js');

const MONDAY = '2027-01-04';
const task = (id, extra) => Object.assign({ id, text: id, category: 'education', priority: 'medium', duration: 60, done: false }, extra);
const data = (extra) => Object.assign({ tasks: [], goals: [], projects: [], events: [], schedule: {}, availability: P.defaultAvailability() }, extra);

test('project and goal progress follow finished tasks and milestones', () => {
  const project = { id: 'p', goalId: 'g', milestones: [{ done: true }] };
  const tasks = [task('a', { projectId: 'p', done: true }), task('b', { projectId: 'p' })];
  assert.strictEqual(T.projectProgress(project, tasks), 67);
  assert.strictEqual(T.goalProgress({ id: 'g', progress: '' }, [project], tasks), 67);
  assert.strictEqual(T.goalProgress({ id: 'g', progress: '40' }, [project], tasks), 40);
});

test('focus puts overdue and urgent work first and says why', () => {
  const list = T.focus([task('low', { priority: 'low' }), task('late', { deadline: '2027-01-01' })], MONDAY);
  assert.strictEqual(list[0].task.id, 'late');
  assert.match(list[0].why, /overdue by 3/);
});

test('flags overload, impossible deadlines and neglected goals', () => {
  const found = T.attention(data({
    tasks: [task('big', { duration: 900, deadline: MONDAY, goalId: 'g' })],
    goals: [{ id: 'g', name: 'IB', progress: '' }],
    schedule: { [MONDAY]: [{ taskId: 'x', start: 960, end: 1260 }] }
  }), MONDAY).map((a) => a.text).join('|');
  assert.match(found, /Not enough time/);
  assert.match(found, /Overloaded/);
  assert.match(found, /Neglected goal: IB/);
});

test('moving a block refuses clashes and changes nothing', () => {
  const d = data({ schedule: { [MONDAY]: [{ taskId: 'a', title: 'a', start: 960, end: 1020 }, { taskId: 'b', title: 'b', start: 1030, end: 1090 }] } });
  const before = JSON.stringify(d.schedule);
  assert.strictEqual(T.moveBlock(d, MONDAY, 0, MONDAY, 1040, 1100).length, 1);
  assert.strictEqual(JSON.stringify(d.schedule), before);
  const tomorrow = P.addDays(MONDAY, 1);
  assert.deepStrictEqual(T.moveBlock(d, MONDAY, 0, tomorrow, 960, 1020), []);
  assert.strictEqual(d.schedule[tomorrow].length, 1);
  assert.strictEqual(d.schedule[MONDAY].length, 1);
});

test('a task is done once enough of its blocks are done', () => {
  const d = data({ tasks: [task('a', { duration: 120 })], schedule: { [MONDAY]: [{ taskId: 'a', start: 960, end: 1020 }, { taskId: 'a', start: 1030, end: 1090 }] } });
  T.setBlockDone(d, MONDAY, 0, true);
  assert.strictEqual(d.tasks[0].done, false);
  T.setBlockDone(d, MONDAY, 1, true);
  assert.strictEqual(d.tasks[0].done, true);
});
