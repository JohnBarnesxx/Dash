const test = require('node:test');
const assert = require('node:assert');
const { script, answer, visemes } = require('../ed.js');

const day = (extra) => Object.assign({ now: new Date(2026, 0, 5, 8), tasks: [], blocks: [], due: [], events: [], workout: null, restDay: false, bed: '23:00' }, extra);

test('timed tasks come first, in order, then the rest and the workout', () => {
  const text = script(day({
    tasks: [{ text: 'Stretch' }, { text: 'Read', time: '20:00' }, { text: 'Spanish', time: '17:00' }],
    workout: { name: 'Push', done: false, exercises: [{ name: 'Bench press', last: '45 kilos for 8' }] },
  })).join(' ');
  assert.match(text, /^Good morning\..*3 tasks.*At 17:00, Spanish, if you please\. At 20:00, Read, if you please\. And whenever it suits you today: Stretch\./);
  assert.match(text, /It is Push day\. Bench press, where you last managed 45 kilos for 8\. May I suggest retiring at 23:00\./);
});

test('an empty rest day is said plainly', () => {
  const text = script(day({ restDay: true })).join(' ');
  assert.match(text, /nothing remains/);
  assert.match(text, /rest day/);
});

const stats = { open: ['Read'], done: 1, goals: [{ name: 'Pass the IB', progress: 40, target: '2027-05-01' }], deadlines: [], streak: 3, water: 2,
  wake: '07:00', bed: '23:00', trained7: 2, trained30: 9, next: 'Legs on Friday', weight: { latest: 74, unit: 'kg', change: -1.5 },
  exercises: [{ name: 'Bench press', sessions: 3, latest: '45 kilos for 8', best: '45 kilos for 8', change: 12 }, { name: 'Squat', sessions: 0, change: 0 }] };
const ask = (q) => answer(q, stats).join(' ');

test('questions are answered from the figures', () => {
  assert.match(ask('how is my bench?'), /Bench press: your latest best set was 45 kilos for 8.*up 12 percent/);
  assert.match(ask('My goals'), /still have Read.*completed 1.*Pass the IB, 40 percent complete, due 2027-05-01/);
  assert.match(ask('what is my body weight'), /74 kg.*down 1.5 kg/);
  assert.match(ask('streak?'), /3 days/);
  assert.match(ask('workouts'), /2 days.*9 days.*Legs on Friday/);
  assert.match(ask('squat'), /not logged Squat/);
  assert.match(ask('tell me a joke'), /beg your pardon/);
});

test('the mouth gets one movement per syllable, in order', () => {
  const v = visemes('Hello there.');
  assert.ok(v.length >= 3);
  assert.ok(v.every((p, i) => !i || p.at > v[i - 1].at));
});
