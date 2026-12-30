// Timeline page screens. Shares tasks, availability and schedule with the Main page planner.
(function () {
  'use strict';
  var P = window.Planner, T = window.TimelineCore;
  var KEYS = { tasks: 'planner_tasks_v1', availability: 'planner_avail_v1', schedule: 'planner_schedule_v1',
    goals: 'planner_goals_v1', projects: 'planner_projects_v1', events: 'planner_events_v1' };
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var VIEWS = { overview: 'Overview', day: 'Day', week: 'Week', long: 'Long-term', goals: 'Goals' };
  var CATEGORY_OPTIONS = P.CATEGORIES.map(function (c) { return [c, T.LABELS[c]]; });

  var view = location.hash.slice(1) in VIEWS ? location.hash.slice(1) : 'overview';
  var selected = today(), proposal = null, message = '';
  var root = document.getElementById('view'), nav = document.getElementById('views'), dialog = document.getElementById('dialog');

  function pad(n) { return String(n).padStart(2, '0'); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function uid(prefix) { return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function read(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; } }
  function load() {
    return { tasks: read(KEYS.tasks, []), availability: read(KEYS.availability, P.defaultAvailability()),
      schedule: read(KEYS.schedule, {}), goals: read(KEYS.goals, []), projects: read(KEYS.projects, []), events: read(KEYS.events, []) };
  }
  function save(data, names) {
    names.forEach(function (n) { localStorage.setItem(KEYS[n], JSON.stringify(data[n])); });
    render();
  }

  // ---------- DOM helpers (user text is only ever set as text) ----------
  function el(tag, props, children) {
    var node = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) { node[k] = props[k]; });
    (children || []).forEach(function (c) { if (c) node.append(c); });
    return node;
  }
  function text(tag, className, value) { return el(tag, { className: className, textContent: value }); }
  function btn(label, className, onclick) { return el('button', { type: 'button', className: className, textContent: label, onclick: onclick }); }
  function primary(label, fn) { return btn(label, 'po-btn-primary tl-auto', fn); }
  function secondary(label, fn) { return btn(label, 'po-btn-secondary', fn); }
  function row(children) { return el('div', { className: 'tl-row' }, children); }
  function card(title, children) { return el('section', { className: 'card' }, [text('div', 'po-sub-title', title)].concat(children)); }
  function empty(value) { return text('div', 'po-no-ex', value); }
  function dot(category) { return el('span', { className: 'tl-dot c-' + String(category || 'other').split(' ')[0] }); }
  function main(title, sub) { return el('div', { className: 'tl-main' }, [el('div', { textContent: title }), sub ? text('div', 'tl-sub', sub) : null]); }
  function bar(percent) {
    var fill = el('span'); fill.style.width = Math.min(100, percent) + '%';
    return el('div', { className: 'tl-bar' }, [fill]);
  }
  function dayLabel(date) { var d = new Date(date + 'T12:00:00'); return DAYS[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1); }
  function check(checked, label, onchange) {
    return el('input', { type: 'checkbox', className: 'tl-check', checked: !!checked, ariaLabel: label, onchange: function () { onchange(this.checked); } });
  }

  // ---------- one dialog for every form ----------
  // fields: [key, label, type, options]. onSave returns an error message or nothing.
  function form(title, fields, values, onSave, onDelete) {
    var controls = {}, error = text('div', 'tl-warn', '');
    var grid = el('div', { className: 'tl-grid' }, fields.map(function (f) {
      var control;
      if (f[2] === 'select') {
        control = el('select', {}, f[3].map(function (o) { return el('option', { value: o[0], textContent: o[1] }); }));
      } else if (f[2] === 'textarea') control = el('textarea', { rows: 2 });
      else control = el('input', { type: f[2] });
      var value = values[f[0]];
      control.value = value == null || value === '' ? (f[2] === 'select' ? f[3][0][0] : '') : value;
      controls[f[0]] = control;
      return el('label', { className: f[2] === 'textarea' ? 'tl-field tl-wide' : 'tl-field' }, [el('span', { textContent: f[1] }), control]);
    }));
    dialog.replaceChildren(text('div', 'po-title', title), grid, error, row([
      primary('Save', function () {
        var out = {};
        Object.keys(controls).forEach(function (k) { out[k] = controls[k].value.trim(); });
        var problem = onSave(out);
        if (problem) error.textContent = problem; else dialog.close();
      }),
      secondary('Cancel', function () { dialog.close(); }),
      onDelete ? secondary('Delete', function () { if (confirm('Delete this?')) { dialog.close(); onDelete(); } }) : null
    ]));
    dialog.showModal();
  }

  function none(list, nameKey) { return [['', 'None']].concat(list.map(function (x) { return [x.id, x[nameKey]]; })); }

  function editTask(task, defaults) {
    var data = load(), t = task || defaults || {};
    form(task ? 'Edit task' : 'New task', [
      ['text', 'Title', 'text'], ['description', 'Description', 'textarea'], ['category', 'Category', 'select', CATEGORY_OPTIONS],
      ['priority', 'Priority', 'select', P.PRIORITIES.map(function (p) { return [p, p]; })], ['duration', 'Minutes', 'number'],
      ['deadline', 'Deadline', 'date'], ['preferred', 'Preferred date', 'date'],
      ['timing', 'Timing', 'select', [['flexible', 'Flexible'], ['fixed', 'Fixed']]], ['time', 'Start time (fixed)', 'time'],
      ['projectId', 'Project', 'select', none(data.projects, 'name')], ['goalId', 'Goal', 'select', none(data.goals, 'name')]
    ], Object.assign({ category: 'education', priority: 'medium', duration: 30 }, t, { timing: t.flexible === false ? 'fixed' : 'flexible' }), function (v) {
      v.duration = Math.round(Number(v.duration));
      v.flexible = v.timing !== 'fixed';
      delete v.timing;
      if (!v.text) return 'Give the task a title.';
      if (!(v.duration >= 5 && v.duration <= 1200)) return 'Duration must be 5 to 1200 minutes.';
      if (!v.flexible && (!v.preferred || !v.time)) return 'A fixed task needs a preferred date and a start time.';
      var project = data.projects.filter(function (p) { return p.id === v.projectId; })[0];
      v.project = project ? project.name : '';
      var next = Object.assign({ id: uid('t'), done: false }, task, v);
      data.tasks = data.tasks.filter(function (x) { return x.id !== next.id; }).concat(next);
      data.schedule = renamed(data.schedule, next);
      save(data, ['tasks', 'schedule']);
    }, task && function () {
      data.tasks = data.tasks.filter(function (x) { return x.id !== task.id; });
      Object.keys(data.schedule).forEach(function (d) {
        data.schedule[d] = data.schedule[d].filter(function (b) { return b.taskId !== task.id || b.done; });
      });
      save(data, ['tasks', 'schedule']);
    });
  }
  function renamed(schedule, task) {
    Object.keys(schedule).forEach(function (d) {
      schedule[d].forEach(function (b) { if (b.taskId === task.id) { b.title = task.text; b.category = task.category; } });
    });
    return schedule;
  }

  // A new timed activity is a task plus its block.
  function addActivity(date, task) {
    var data = load();
    form(task ? 'Schedule "' + task.text + '"' : 'Add activity', (task ? [] : [['text', 'What', 'text'], ['category', 'Category', 'select', CATEGORY_OPTIONS]])
      .concat([['date', 'Date', 'date'], ['start', 'Start', 'time'], ['minutes', 'Minutes', 'number']]),
      { date: date, category: 'other', minutes: task ? task.duration : 30 }, function (v) {
        var start = P.toMin(v.start), length = Math.round(Number(v.minutes));
        if (!v.date || start === null || !(length >= 5) || start + length > 1440) return 'Enter a date, a start time and the minutes.';
        var item = task || { id: uid('t'), text: v.text, category: v.category, priority: 'medium', duration: length, done: false, flexible: true };
        if (!item.text) return 'Give it a title.';
        var block = { taskId: item.id, title: item.text, category: item.category, start: start, end: start + length, done: false };
        var blocks = (data.schedule[v.date] || []).concat(block);
        var errors = P.validate(blocks, data.availability, v.date);
        if (errors.length) return errors.join(' ');
        data.schedule[v.date] = blocks.sort(function (a, b) { return a.start - b.start; });
        if (!task) data.tasks.push(item);
        selected = v.date;
        save(data, ['tasks', 'schedule']);
      });
  }

  function editBlock(date, index) {
    var data = load(), block = data.schedule[date][index];
    form('Reschedule "' + block.title + '"', [['date', 'Date', 'date'], ['start', 'Start', 'time'], ['end', 'End', 'time']],
      { date: date, start: P.toTime(block.start), end: P.toTime(block.end) }, function (v) {
        var start = P.toMin(v.start), end = P.toMin(v.end);
        if (!v.date || start === null || end === null) return 'Enter a date and both times.';
        var errors = T.moveBlock(data, date, index, v.date, start, end);
        if (errors.length) return errors.join(' ');
        save(data, ['schedule']);
      }, function () {
        data.schedule[date].splice(index, 1);
        save(data, ['schedule']);
      });
  }

  function editGoal(goal) {
    var data = load();
    form(goal ? 'Edit goal' : 'New goal', [
      ['name', 'Name', 'text'], ['description', 'Description', 'textarea'], ['category', 'Category', 'select', CATEGORY_OPTIONS],
      ['target', 'Target date', 'date'], ['outcome', 'Measurable outcome', 'text'], ['progress', 'Progress % (blank = automatic)', 'number']
    ], goal || { category: 'education' }, function (v) {
      if (!v.name) return 'Give the goal a name.';
      if (v.progress !== '' && !(v.progress >= 0 && v.progress <= 100)) return 'Progress must be 0 to 100.';
      var next = Object.assign({ id: uid('g'), milestones: [] }, goal, v);
      data.goals = data.goals.filter(function (g) { return g.id !== next.id; }).concat(next);
      save(data, ['goals']);
    }, goal && function () {
      data.goals = data.goals.filter(function (g) { return g.id !== goal.id; });
      data.projects.forEach(function (p) { if (p.goalId === goal.id) p.goalId = ''; });
      data.tasks.forEach(function (t) { if (t.goalId === goal.id) t.goalId = ''; });
      save(data, ['goals', 'projects', 'tasks']);
    });
  }

  function editProject(project, goalId) {
    var data = load();
    form(project ? 'Edit project' : 'New project', [
      ['name', 'Name', 'text'], ['description', 'Description', 'textarea'],
      ['status', 'Status', 'select', [['planned', 'Planned'], ['active', 'Active'], ['paused', 'Paused'], ['done', 'Done']]],
      ['deadline', 'Deadline', 'date'], ['goalId', 'Goal', 'select', none(data.goals, 'name')]
    ], project || { status: 'active', goalId: goalId }, function (v) {
      if (!v.name) return 'Give the project a name.';
      var next = Object.assign({ id: uid('p'), milestones: [] }, project, v);
      data.projects = data.projects.filter(function (p) { return p.id !== next.id; }).concat(next);
      data.tasks.forEach(function (t) { if (t.projectId === next.id) t.project = next.name; });
      save(data, ['projects', 'tasks']);
    }, project && function () {
      data.projects = data.projects.filter(function (p) { return p.id !== project.id; });
      data.tasks.forEach(function (t) { if (t.projectId === project.id) { t.projectId = ''; t.project = ''; } });
      save(data, ['projects', 'tasks']);
    });
  }

  // Milestones belong to a goal or a project; "kind" is 'goals' or 'projects'.
  function editMilestone(kind, ownerId, milestone) {
    var data = load(), owner = data[kind].filter(function (x) { return x.id === ownerId; })[0];
    form(milestone ? 'Edit milestone' : 'New milestone', [['title', 'Title', 'text'], ['date', 'Date', 'date']], milestone || {}, function (v) {
      if (!v.title) return 'Give the milestone a title.';
      var next = Object.assign({ id: uid('m'), done: false }, milestone, v);
      owner.milestones = (owner.milestones || []).filter(function (m) { return m.id !== next.id; }).concat(next);
      save(data, [kind]);
    }, milestone && function () {
      owner.milestones = owner.milestones.filter(function (m) { return m.id !== milestone.id; });
      save(data, [kind]);
    });
  }

  function editEvent(event) {
    var data = load();
    form(event ? 'Edit event' : 'New event', [['title', 'Title', 'text'], ['date', 'Date', 'date'], ['category', 'Category', 'select', CATEGORY_OPTIONS]],
      event || { category: 'education' }, function (v) {
        if (!v.title || !v.date) return 'Give it a title and a date.';
        var next = Object.assign({ id: uid('e') }, event, v);
        data.events = data.events.filter(function (e) { return e.id !== next.id; }).concat(next);
        save(data, ['events']);
      }, event && function () {
        data.events = data.events.filter(function (e) { return e.id !== event.id; });
        save(data, ['events']);
      });
  }

  // ---------- proposals: nothing is saved until approved ----------
  function propose(dates) {
    var data = load(), now = new Date();
    proposal = P.plan({ tasks: data.tasks, availability: data.availability, dates: dates, today: today(),
      now: now.getHours() * 60 + now.getMinutes(), schedule: data.schedule });
    message = '';
    render();
  }

  function proposalCard() {
    if (!proposal) return null;
    var data = load(), nodes = [], any = false;
    Object.keys(proposal.days).sort().forEach(function (date) {
      var blocks = proposal.days[date];
      if (!blocks.length) return;
      any = true;
      nodes.push(text('div', 'tl-sub', dayLabel(date)));
      blocks.forEach(function (b, i) {
        var task = data.tasks.filter(function (t) { return t.id === b.taskId; })[0];
        var why = b.done ? 'already done' : !task ? '' : [(task.priority || 'medium') + ' priority',
          task.deadline ? 'due ' + dayLabel(task.deadline) : '', task.flexible === false ? 'fixed time' : 'first suitable free slot',
          T.LABELS[task.category]].filter(Boolean).join(', ');
        nodes.push(row([dot(b.category), text('span', 'tl-time', P.toTime(b.start) + '–' + P.toTime(b.end)), main(b.title, why),
          b.done ? null : btn('×', 'po-btn-icon', function () { blocks.splice(i, 1); render(); })]));
      });
    });
    if (!any) nodes.push(empty('No time blocks to propose. Check your tasks and availability.'));
    proposal.unscheduled.forEach(function (u) { nodes.push(text('div', 'tl-warn', 'Not fully planned: ' + u.title + ' (' + u.reason + ')')); });
    nodes.push(row([
      primary('Approve', function () {
        var fresh = load(), errors = [];
        Object.keys(proposal.days).forEach(function (date) {
          errors = errors.concat(P.validate(proposal.days[date], fresh.availability, date));
          fresh.schedule[date] = proposal.days[date];
        });
        if (errors.length) { message = errors.join(' '); render(); return; }
        proposal = null;
        save(fresh, ['schedule']);
      }),
      secondary('Reject', function () { proposal = null; message = ''; render(); })
    ]), text('div', 'tl-warn', message));
    return card('Proposed schedule: not saved yet', nodes);
  }

  // ---------- shared rows ----------
  function blockRow(data, date, block, index) {
    return row([
      check(block.done, 'Done: ' + block.title, function (done) { T.setBlockDone(data, date, index, done); save(data, ['schedule', 'tasks']); }),
      dot(block.category), text('span', 'tl-time', P.toTime(block.start) + '–' + P.toTime(block.end)),
      main(block.title, T.LABELS[block.category]),
      secondary('Move', function () { editBlock(date, index); })
    ]);
  }
  function taskRow(data, task, extra) {
    var info = [T.LABELS[task.category], task.priority, task.duration + ' min'];
    if (task.project) info.push(task.project);
    if (task.deadline) info.push('due ' + dayLabel(task.deadline));
    return row([
      check(task.done, 'Done: ' + task.text, function (done) { task.done = done; save(data, ['tasks']); }),
      dot(task.category), main(task.text, info.join(' · ')), extra, secondary('Edit', function () { editTask(task); })
    ]);
  }
  function datedRow(item) {
    return row([dot(item.category), text('span', 'tl-time', dayLabel(item.date)),
      main(item.title, item.kind + (item.done ? ' · done' : '')), item.progress == null ? null : text('span', 'tl-sub', item.progress + '%')]);
  }
  function unscheduled(data) {
    var planned = {};
    Object.keys(data.schedule).forEach(function (d) { if (d >= today()) data.schedule[d].forEach(function (b) { planned[b.taskId] = true; }); });
    return data.tasks.filter(function (t) { return !t.done && !planned[t.id]; });
  }

  // ---------- views ----------
  var render_ = {
    overview: function (data) {
      var now = today(), items = T.dated(data), attention = T.attention(data, now), focus = T.focus(data.tasks, now, 3);
      var deadlines = items.filter(function (i) { return !i.done && i.kind !== 'Milestone' && i.date >= now && i.date <= P.addDays(now, 14); });
      var milestones = items.filter(function (i) { return !i.done && i.kind === 'Milestone' && i.date >= now; }).slice(0, 5);
      var week = [];
      for (var i = 0; i < 7; i++) week.push(P.addDays(now, i));
      return [
        card('Focus next', focus.length ? focus.map(function (f) { return row([dot(f.task.category), main(f.task.text, 'Why: ' + f.why)]); })
          : [empty('No open tasks yet.'), primary('+ Add task', function () { editTask(); })]),
        card('Needs attention', attention.length ? attention.map(function (a) { return row([main(a.text, 'Why: ' + a.why)]); })
          : [empty('Nothing flagged.')]),
        card('Next 14 days', deadlines.length ? deadlines.map(datedRow) : [empty('No deadlines or events.')]),
        card('Upcoming milestones', milestones.length ? milestones.map(datedRow) : [empty('No milestones yet.')]),
        card('Long-term goals', data.goals.length ? data.goals.map(function (g) {
          var p = T.goalProgress(g, data.projects, data.tasks);
          return el('div', {}, [row([dot(g.category), main(g.name, p + '%')]), bar(p)]);
        }) : [empty('No goals yet.'), primary('+ Add goal', function () { editGoal(); })]),
        card('This week', week.map(function (date) {
          var l = T.load(data.availability, data.schedule, date);
          return row([text('span', 'tl-time', dayLabel(date)), main((data.schedule[date] || []).length + ' block(s)', l.planned + ' of ' + l.capacity + ' min')]);
        }))
      ];
    },

    day: function (data) {
      var blocks = data.schedule[selected] || [];
      var items = blocks.map(function (b, i) { return { start: b.start, node: blockRow(data, selected, b, i) }; });
      var weekday = new Date(selected + 'T12:00:00').getDay();
      data.availability.commitments.forEach(function (c) {
        if (c.date ? c.date !== selected : c.days.indexOf(weekday) === -1) return;
        items.push({ start: P.toMin(c.start), node: row([text('span', 'tl-time', c.start + '–' + c.end), main(c.title, 'Commitment')]) });
      });
      items.sort(function (a, b) { return a.start - b.start; });
      var date = el('input', { type: 'date', value: selected, ariaLabel: 'Day', onchange: function () { if (this.value) { selected = this.value; proposal = null; render(); } } });
      var open = unscheduled(data);
      return [
        row([btn('‹', 'po-btn-icon', function () { selected = P.addDays(selected, -1); proposal = null; render(); }), date,
          btn('›', 'po-btn-icon', function () { selected = P.addDays(selected, 1); proposal = null; render(); })]),
        proposalCard(),
        card('Schedule', (items.length ? items.map(function (i) { return i.node; }) : [empty('Nothing planned for this day.')]).concat(row([
          primary('+ Add activity', function () { addActivity(selected); }),
          selected >= today() ? secondary('Suggest a plan', function () { propose([selected]); }) : null
        ]))),
        card('Unscheduled tasks', (open.length ? open.map(function (t) {
          return taskRow(data, t, secondary('Schedule', function () { addActivity(selected, t); }));
        }) : [empty('Every open task has a time.')]).concat(row([secondary('+ Add task', function () { editTask(); })])))
      ];
    },

    week: function (data) {
      var dates = [];
      for (var i = 0; i < 7; i++) dates.push(P.addDays(selected, i));
      var priorities = T.focus(data.tasks, today(), 5);
      var free = 0, planned = 0;
      var days = dates.map(function (date) {
        var l = T.load(data.availability, data.schedule, date), weekday = new Date(date + 'T12:00:00').getDay();
        planned += l.planned;
        free += Math.max(0, l.capacity - l.planned);
        var nodes = [text('div', l.over ? 'tl-warn' : 'tl-sub', l.planned + ' of ' + l.capacity + ' min planned' + (l.over ? ': overloaded' : '')),
          bar(l.capacity ? 100 * l.planned / l.capacity : 0)];
        data.availability.commitments.forEach(function (c) {
          if (c.date ? c.date === date : c.days.indexOf(weekday) !== -1) nodes.push(text('div', 'tl-sub', c.start + '–' + c.end + ' ' + c.title));
        });
        (data.schedule[date] || []).forEach(function (b, n) { nodes.push(blockRow(data, date, b, n)); });
        nodes.push(row([secondary('+ Add', function () { addActivity(date); })]));
        return card(dayLabel(date), nodes);
      });
      function shift(n) { selected = P.addDays(selected, n); proposal = null; render(); }
      return [
        row([btn('‹', 'po-btn-icon', function () { shift(-7); }), main(dayLabel(dates[0]) + ' to ' + dayLabel(dates[6]), planned + ' min planned, ' + free + ' min still open'),
          btn('›', 'po-btn-icon', function () { shift(7); })]),
        proposalCard(),
        card('Weekly priorities', (priorities.length ? priorities.map(function (f) { return row([dot(f.task.category), main(f.task.text, f.why)]); })
          : [empty('No open tasks.')]).concat(row([
          selected >= today() ? primary('Suggest a week', function () { propose(dates); }) : null
        ])))
      ].concat(days);
    },

    long: function (data) {
      var now = today(), end = P.addDays(now, 730), months = {}, out = [];
      T.dated(data).forEach(function (i) {
        if (i.date > end || (i.date < now && i.done)) return;
        var key = i.date < now ? 'Overdue' : new Date(i.date + 'T12:00:00').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
        (months[key] = months[key] || []).push(i);
      });
      Object.keys(months).forEach(function (month) {
        out.push(el('div', { className: 'tl-month' }, [card(month, months[month].map(function (i) {
          return el('div', {}, [datedRow(i), i.progress == null ? null : bar(i.progress)]);
        }))]));
      });
      return [row([primary('+ Add event', function () { editEvent(); }), secondary('+ Add goal', function () { editGoal(); })]),
        el('div', { className: 'tl-line' }, out.length ? out : [empty('Add goals, deadlines or events to build your timeline. It shows the next two years.')]),
        data.events.length ? card('Events', data.events.slice().sort(function (a, b) { return a.date.localeCompare(b.date); }).map(function (e) {
          return row([dot(e.category), main(e.title, dayLabel(e.date)), secondary('Edit', function () { editEvent(e); })]);
        })) : null];
    },

    goals: function (data) {
      function milestones(kind, owner) {
        return (owner.milestones || []).map(function (m) {
          return row([check(m.done, 'Done: ' + m.title, function (done) { m.done = done; save(data, [kind]); }),
            main(m.title, 'Milestone' + (m.date ? ' · ' + dayLabel(m.date) : '')), secondary('Edit', function () { editMilestone(kind, owner.id, m); })]);
        });
      }
      function projectCard(p) {
        var percent = T.projectProgress(p, data.tasks);
        return el('div', { className: 'tl-project' }, [
          row([main(p.name, [p.status, percent + '%', p.deadline ? 'due ' + dayLabel(p.deadline) : '', p.description].filter(Boolean).join(' · ')),
            secondary('Edit', function () { editProject(p); })]), bar(percent)
        ].concat(data.tasks.filter(function (t) { return t.projectId === p.id; }).map(function (t) { return taskRow(data, t); }))
          .concat(milestones('projects', p))
          .concat(row([secondary('+ Task', function () { editTask(null, { projectId: p.id, goalId: p.goalId }); }),
            secondary('+ Milestone', function () { editMilestone('projects', p.id); })])));
      }
      var cards = data.goals.map(function (g) {
        var percent = T.goalProgress(g, data.projects, data.tasks);
        return card(T.LABELS[g.category], [
          row([dot(g.category), main(g.name, [percent + '%', g.target ? 'by ' + dayLabel(g.target) + ' ' + g.target.slice(0, 4) : '', g.outcome].filter(Boolean).join(' · ')),
            secondary('Edit', function () { editGoal(g); })]), bar(percent),
          g.description ? text('div', 'tl-sub', g.description) : null
        ].concat(milestones('goals', g))
          .concat(data.tasks.filter(function (t) { return t.goalId === g.id && !t.projectId; }).map(function (t) { return taskRow(data, t); }))
          .concat(data.projects.filter(function (p) { return p.goalId === g.id; }).map(projectCard))
          .concat(row([secondary('+ Project', function () { editProject(null, g.id); }), secondary('+ Task', function () { editTask(null, { goalId: g.id, category: g.category }); }),
            secondary('+ Milestone', function () { editMilestone('goals', g.id); })])));
      });
      var loose = data.projects.filter(function (p) { return !data.goals.some(function (g) { return g.id === p.goalId; }); });
      var other = data.tasks.filter(function (t) { return !t.goalId && !t.projectId; });
      return [row([primary('+ New goal', function () { editGoal(); }), secondary('+ New project', function () { editProject(); })])]
        .concat(cards.length ? cards : [empty('No goals yet.')])
        .concat(loose.length ? [card('Projects without a goal', loose.map(projectCard))] : [])
        .concat(other.length ? [card('Other tasks', other.map(function (t) { return taskRow(data, t); }))] : []);
    }
  };

  function render() {
    nav.replaceChildren.apply(nav, Object.keys(VIEWS).map(function (key) {
      return btn(VIEWS[key], 'po-seg-btn' + (key === view ? ' active' : ''), function () {
        view = key; proposal = null; message = ''; selected = today();
        history.replaceState(null, '', '#' + key);
        render();
      });
    }));
    root.replaceChildren.apply(root, render_[view](load()).filter(Boolean));
  }

  render();
  window.addEventListener('storage', function () { if (!dialog.open) render(); });
})();
