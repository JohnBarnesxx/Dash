// Progress and recommendation rules for the Timeline page. No AI, no network.
(function (root) {
  'use strict';
  var P = typeof require === 'function' ? require('./planner.js') : root.Planner;

  var LABELS = { education: 'Education', business: 'Business & Software', fitness: 'Fitness',
    languages: 'Languages', 'personal development': 'Personal Development', other: 'Other' };
  var WEIGHT = { low: 1, medium: 2, high: 4, urgent: 7 };

  function between(a, b) { return Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 864e5); }
  function minutes(blocks) { return blocks.reduce(function (n, b) { return n + b.end - b.start; }, 0); }

  // Percentage of a project's tasks and milestones that are finished.
  function projectProgress(project, tasks) {
    if (project.status === 'done') return 100;
    var items = tasks.filter(function (t) { return t.projectId === project.id; }).concat(project.milestones || []);
    if (!items.length) return 0;
    return Math.round(100 * items.filter(function (i) { return i.done; }).length / items.length);
  }

  // A typed-in value wins. Otherwise average the projects, milestones and direct tasks.
  function goalProgress(goal, projects, tasks) {
    if (goal.progress !== '' && goal.progress != null) return Math.min(100, Math.max(0, Number(goal.progress)));
    var parts = projects.filter(function (p) { return p.goalId === goal.id; })
      .map(function (p) { return projectProgress(p, tasks); })
      .concat((goal.milestones || []).map(function (m) { return m.done ? 100 : 0; }))
      .concat(tasks.filter(function (t) { return t.goalId === goal.id && !t.projectId; })
        .map(function (t) { return t.done ? 100 : 0; }));
    return parts.length ? Math.round(parts.reduce(function (a, b) { return a + b; }, 0) / parts.length) : 0;
  }

  // Every dated item, oldest first.
  function dated(data) {
    var out = [];
    function add(date, kind, title, category, done, progress) {
      if (date) out.push({ date: date, kind: kind, title: title, category: category || 'other', done: !!done, progress: progress });
    }
    data.goals.forEach(function (g) {
      var p = goalProgress(g, data.projects, data.tasks);
      add(g.target, 'Goal', g.name, g.category, p >= 100, p);
      (g.milestones || []).forEach(function (m) { add(m.date, 'Milestone', m.title, g.category, m.done); });
    });
    data.projects.forEach(function (p) {
      var goal = data.goals.filter(function (g) { return g.id === p.goalId; })[0];
      var category = goal && goal.category;
      add(p.deadline, 'Project', p.name, category, p.status === 'done', projectProgress(p, data.tasks));
      (p.milestones || []).forEach(function (m) { add(m.date, 'Milestone', m.title, category, m.done); });
    });
    data.tasks.forEach(function (t) { add(t.deadline, 'Deadline', t.text, t.category, t.done); });
    data.events.forEach(function (e) { add(e.date, 'Event', e.title, e.category, false); });
    return out.sort(function (a, b) { return a.date.localeCompare(b.date) || a.title.localeCompare(b.title); });
  }

  // Planned minutes against the most the planner would fill on a date.
  function load(availability, schedule, date) {
    var trial = P.plan({ tasks: [{ id: '_', text: '_', duration: 1440, flexible: true }], availability: availability,
      dates: [date], today: date, now: 0, schedule: {} });
    var capacity = minutes(trial.days[date]);
    var planned = minutes(schedule[date] || []);
    return { planned: planned, capacity: capacity, over: planned > capacity && planned > 0 };
  }

  function focus(tasks, today, limit) {
    return tasks.filter(function (t) { return !t.done; }).map(function (t) {
      var score = WEIGHT[t.priority] || 2, why = [(t.priority || 'medium') + ' priority'];
      if (t.deadline) {
        var d = between(today, t.deadline);
        score += d < 0 ? 12 : Math.max(0, 10 - d);
        why.push(d < 0 ? 'overdue by ' + -d + ' day(s)' : d === 0 ? 'due today' : 'due in ' + d + ' day(s)');
      }
      why.push((t.duration || 30) + ' min');
      return { task: t, score: score, why: why.join(', ') };
    }).sort(function (a, b) { return b.score - a.score || (a.task.duration || 30) - (b.task.duration || 30); })
      .slice(0, limit || 3);
  }

  // Things that need a decision, each with the rule that raised it.
  function attention(data, today) {
    var out = [], week = [], i;
    for (i = 0; i < 7; i++) week.push(P.addDays(today, i));
    var open = data.tasks.filter(function (t) { return !t.done; });

    open.filter(function (t) { return t.deadline && t.deadline < today; }).forEach(function (t) {
      out.push({ text: 'Overdue: ' + t.text, why: 'its deadline was ' + t.deadline });
    });

    // Is there enough time before each upcoming deadline?
    var due = open.filter(function (t) { return t.deadline >= today && between(today, t.deadline) <= 14; })
      .sort(function (a, b) { return a.deadline.localeCompare(b.deadline); });
    var needed = 0, capacity = 0, day = 0;
    due.some(function (t) {
      needed += Number(t.duration) || 30;
      for (; day <= between(today, t.deadline); day++) capacity += load(data.availability, {}, P.addDays(today, day)).capacity;
      if (needed > capacity) {
        out.push({ text: 'Not enough time before ' + t.deadline, why: needed + ' min of work is due by then, with room for ' + capacity + ' min' });
        return true;
      }
      return false;
    });

    week.forEach(function (date) {
      var l = load(data.availability, data.schedule, date);
      if (l.over) out.push({ text: 'Overloaded: ' + date, why: l.planned + ' min planned, limit ' + l.capacity + ' min' });
    });

    var recent = P.addDays(today, -14), active = {};
    Object.keys(data.schedule).forEach(function (date) {
      data.schedule[date].forEach(function (b) {
        if ((date >= today && date <= week[6]) || (b.done && date >= recent && date < today)) active[b.taskId] = true;
      });
    });
    data.goals.forEach(function (g) {
      if (goalProgress(g, data.projects, data.tasks) >= 100) return;
      var ids = data.projects.filter(function (p) { return p.goalId === g.id; }).map(function (p) { return p.id; });
      var linked = data.tasks.filter(function (t) { return t.goalId === g.id || ids.indexOf(t.projectId) !== -1; });
      if (!linked.some(function (t) { return !t.done; })) out.push({ text: 'No next step: ' + g.name, why: 'no open task is linked to this goal' });
      else if (!linked.some(function (t) { return active[t.id]; })) out.push({ text: 'Neglected goal: ' + g.name, why: 'nothing done in 14 days or planned in the next 7' });
    });
    Object.keys(LABELS).forEach(function (c) {
      var mine = open.filter(function (t) { return t.category === c; });
      if (mine.length && !mine.some(function (t) { return active[t.id]; })) {
        out.push({ text: 'Neglected area: ' + LABELS[c], why: mine.length + ' open task(s), none planned this week or done recently' });
      }
    });
    return out;
  }

  // Ticks a block, and the task once enough of its blocks are done.
  function setBlockDone(data, date, index, done) {
    var block = data.schedule[date][index];
    block.done = done;
    var spent = 0;
    Object.keys(data.schedule).forEach(function (d) {
      spent += minutes(data.schedule[d].filter(function (b) { return b.taskId === block.taskId && b.done; }));
    });
    data.tasks.forEach(function (t) { if (t.id === block.taskId) t.done = spent >= t.duration; });
    return block;
  }

  // Moves or resizes a block. Returns problems; nothing changes if there are any.
  function moveBlock(data, fromDate, index, toDate, start, end) {
    var block = Object.assign({}, data.schedule[fromDate][index], { start: start, end: end });
    var others = (data.schedule[toDate] || []).filter(function (b, i) { return fromDate !== toDate || i !== index; });
    var errors = P.validate(others.concat(block), data.availability, toDate);
    if (errors.length) return errors;
    data.schedule[fromDate].splice(index, 1);
    data.schedule[toDate] = (data.schedule[toDate] || []).concat(block).sort(function (a, b) { return a.start - b.start; });
    return [];
  }

  var api = { LABELS: LABELS, projectProgress: projectProgress, goalProgress: goalProgress, dated: dated,
    load: load, focus: focus, attention: attention, setBlockDone: setBlockDone, moveBlock: moveBlock };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TimelineCore = api;
})(this);
