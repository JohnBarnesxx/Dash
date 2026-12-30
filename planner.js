// Rule-based scheduling. No network, no AI: the same input gives the same plan.
// Times are minutes after midnight. Dates are 'YYYY-MM-DD'.
(function (root) {
  'use strict';

  var CATEGORIES = ['education', 'business', 'fitness', 'languages', 'personal development', 'other'];
  var PRIORITY = { low: 1, medium: 2, high: 4, urgent: 7 };
  var MIN_BLOCK = 15, MAX_SESSION = 90;

  function toMin(t) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(t || '');
    if (!m || +m[1] > 24 || +m[2] > 59) return null;
    return Math.min(1440, +m[1] * 60 + +m[2]);
  }
  function toTime(n) {
    return String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');
  }
  function weekday(date) { return new Date(date + 'T12:00:00').getDay(); }
  function addDays(date, n) {
    var d = new Date(date + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function daysBetween(a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5); }

  function defaultAvailability() {
    var days = {};
    for (var i = 0; i < 7; i++) days[i] = { on: i > 0 && i < 6, start: '16:00', end: '21:00' };
    return { days: days, buffer: 10, fill: 70, commitments: [] };
  }

  // Commitments that apply on a date: one-off ({date}) or weekly ({days}).
  function commitmentsOn(avail, date) {
    var wd = weekday(date);
    return (avail.commitments || []).filter(function (c) {
      return c.date ? c.date === date : (c.days || []).indexOf(wd) !== -1;
    }).map(function (c) { return { start: toMin(c.start), end: toMin(c.end), title: c.title }; })
      .filter(function (c) { return c.start !== null && c.end !== null && c.end > c.start; });
  }

  function windowOn(avail, date) {
    var d = avail.days && avail.days[weekday(date)];
    if (!d || !d.on) return null;
    var s = toMin(d.start), e = toMin(d.end);
    return s !== null && e !== null && e > s ? { start: s, end: e } : null;
  }

  function subtract(slots, from, to) {
    var out = [];
    slots.forEach(function (s) {
      if (to <= s.start || from >= s.end) { out.push(s); return; }
      if (from > s.start) out.push({ start: s.start, end: from });
      if (to < s.end) out.push({ start: to, end: s.end });
    });
    return out;
  }

  function length(b) { return b.end - b.start; }
  function sum(list) { return list.reduce(function (n, b) { return n + length(b); }, 0); }

  // Problems that must be fixed before a day can be saved.
  function validate(blocks, avail, date) {
    var errors = [], busy = commitmentsOn(avail, date);
    var sorted = blocks.slice().sort(function (a, b) { return a.start - b.start; });
    sorted.forEach(function (b, i) {
      if (!Number.isInteger(b.start) || !Number.isInteger(b.end) || b.start < 0 || b.end > 1440 || b.end <= b.start) {
        errors.push(b.title + ': the end time must be after the start time.');
        return;
      }
      if (i && b.start < sorted[i - 1].end) errors.push(b.title + ' overlaps ' + sorted[i - 1].title + '.');
      busy.forEach(function (c) {
        if (b.start < c.end && b.end > c.start) errors.push(b.title + ' overlaps ' + c.title + '.');
      });
    });
    return errors;
  }

  // input: { tasks, availability, dates, today, now, schedule }
  // schedule holds approved blocks and is never changed here.
  function plan(input) {
    var avail = input.availability, dates = input.dates, schedule = input.schedule || {};
    var buffer = Math.max(0, +avail.buffer || 0);
    var fill = Math.min(90, Math.max(10, +avail.fill || 70)) / 100;
    var days = {}, unscheduled = [], minutes = {};

    var state = dates.map(function (date) {
      var kept = (schedule[date] || []).filter(function (b) { return b.done; });
      var w = windowOn(avail, date);
      var slots = w ? [w] : [];
      if (date === input.today) slots = subtract(slots, 0, Math.ceil(input.now / 5) * 5);
      if (date < input.today) slots = [];
      commitmentsOn(avail, date).forEach(function (c) { slots = subtract(slots, c.start - buffer, c.end + buffer); });
      var room = Math.floor(sum(slots) * fill);
      kept.forEach(function (b) { slots = subtract(slots, b.start - buffer, b.end + buffer); });
      days[date] = kept.slice();
      return { date: date, slots: slots, room: room, load: 0 };
    });

    // Minutes still to plan: subtract finished work and approvals on other days.
    function remaining(task) {
      var used = 0;
      Object.keys(schedule).forEach(function (date) {
        var replaced = dates.indexOf(date) !== -1;
        schedule[date].forEach(function (b) {
          if (b.taskId === task.id && (b.done || (!replaced && date >= input.today))) used += length(b);
        });
      });
      return Math.max(0, (+task.duration || 30) - used);
    }

    function place(day, task, start, len) {
      var block = { taskId: task.id, title: task.text, category: task.category, start: start, end: start + len, done: false };
      days[day.date].push(block);
      day.slots = subtract(day.slots, start - buffer, start + len + buffer);
      day.load += len;
      minutes[task.category] = (minutes[task.category] || 0) + len;
    }

    var open = input.tasks.filter(function (t) { return !t.done; });

    // Fixed tasks go exactly where they were set, or are reported.
    open.filter(function (t) { return t.flexible === false; }).forEach(function (t) {
      var day = state.filter(function (d) { return d.date === t.preferred; })[0];
      var start = toMin(t.time), len = remaining(t);
      if (!day || !len) return;
      if (start === null) { unscheduled.push({ title: t.text, reason: 'fixed task without a start time' }); return; }
      var block = { title: t.text, start: start, end: start + len };
      if ((day.date === input.today && start < input.now) ||
          validate(days[day.date].concat(block), avail, day.date).length) {
        unscheduled.push({ title: t.text, reason: 'its fixed time has passed or clashes' });
        return;
      }
      place(day, t, start, len);
    });

    var queue = open.filter(function (t) { return t.flexible !== false; })
      .map(function (t) { return { task: t, left: remaining(t) }; })
      .filter(function (q) { return q.left > 0; });

    function score(q) {
      var t = q.task, s = PRIORITY[t.priority] || 2;
      if (t.deadline) {
        var d = daysBetween(input.today, t.deadline);
        s += d < 0 ? 10 : Math.max(0, 8 - d);
      }
      // Time already given to a category lowers its next pick.
      return s - (minutes[t.category] || 0) / 60;
    }

    // Place one session at a time so categories take turns.
    var stuck = [];
    while (queue.length) {
      queue.sort(function (a, b) { return score(b) - score(a) || String(a.task.id).localeCompare(b.task.id); });
      var q = queue[0], t = q.task;
      var need = Math.min(q.left, MAX_SESSION), min = Math.min(need, MIN_BLOCK);
      var options = [];
      state.forEach(function (day) {
        if (t.preferred && day.date < t.preferred) return;
        if (t.deadline && t.deadline >= input.today && day.date > t.deadline) return;
        var room = day.room - day.load;
        var want = Math.min(need, room);
        if (want < min) return;
        var slot = day.slots.filter(function (s) { return length(s) >= want; })[0] ||
                   day.slots.slice().sort(function (a, b) { return length(b) - length(a); })[0];
        if (!slot || length(slot) < min) return;
        options.push({ day: day, start: slot.start, len: Math.min(want, length(slot)) });
      });
      if (!options.length) { stuck.push(queue.shift()); continue; }
      // Preferred date first, then the day with the lightest share used.
      options.sort(function (a, b) {
        return (b.day.date === t.preferred) - (a.day.date === t.preferred) ||
               a.day.load / a.day.room - b.day.load / b.day.room ||
               a.day.date.localeCompare(b.day.date);
      });
      place(options[0].day, t, options[0].start, options[0].len);
      q.left -= options[0].len;
      if (q.left <= 0) queue.shift();
    }

    stuck.forEach(function (q) {
      var late = q.task.deadline && daysBetween(q.task.deadline, dates[dates.length - 1]) >= 0;
      unscheduled.push({ title: q.task.text, reason: q.left + ' min did not fit' + (late ? ' before its deadline' : '') });
    });
    dates.forEach(function (d) { days[d].sort(function (a, b) { return a.start - b.start; }); });

    var neglected = CATEGORIES.filter(function (c) {
      return !minutes[c] && open.some(function (t) { return t.category === c; });
    });
    return { days: days, unscheduled: unscheduled, neglected: neglected, minutes: minutes };
  }

  var api = { CATEGORIES: CATEGORIES, PRIORITIES: Object.keys(PRIORITY), plan: plan, validate: validate,
    toMin: toMin, toTime: toTime, addDays: addDays, defaultAvailability: defaultAvailability };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Planner = api;
})(this);
