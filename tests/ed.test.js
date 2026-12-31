const test = require('node:test');
const assert = require('node:assert');
const { script } = require('../ed.js');

const day = (extra) => Object.assign({ now: new Date(2026, 0, 5, 8), tasks: [], blocks: [], due: [], events: [], workout: null, restDay: false, bed: '23:00' }, extra);

test('timed tasks come first, in order, then the rest and the workout', () => {
  const text = script(day({
    tasks: [{ text: 'Stretch' }, { text: 'Read', time: '20:00' }, { text: 'Spanish', time: '17:00' }],
    workout: { name: 'Push', done: false, exercises: [{ name: 'Bench press', last: '45 kilos for 8' }] },
  })).join(' ');
  assert.match(text, /^Good morning\..*3 tasks.*At 17:00, Spanish\. At 20:00, Read\. Any time today: Stretch\./);
  assert.match(text, /It is Push day\. Bench press, last time 45 kilos for 8\. Bedtime is 23:00\./);
});

test('an empty rest day is said plainly', () => {
  const text = script(day({ restDay: true })).join(' ');
  assert.match(text, /Nothing is left/);
  assert.match(text, /rest day/);
});
