// Planner card on the Main page. Uses the existing gm-* styles.
// Saved data (synced by sync.js): planner_tasks_v1, planner_avail_v1, planner_schedule_v1.
// A proposal stays in memory until you approve it.
(function () {
  'use strict';
  var P = window.Planner;
  var page = document.querySelector('.page');
  if (!P || !page) return;

  var TASKS = 'planner_tasks_v1', AVAIL = 'planner_avail_v1', SCHEDULE = 'planner_schedule_v1';
  var DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  var proposal = null, editing = null;

  function read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
  }
  function write(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
  function pad(n) { return String(n).padStart(2, '0'); }
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return dateKey(new Date()); }
  // Goal lists change day at 6 AM, matching the rest of the page.
  function goalKey() { return 'goals:' + dateKey(new Date(Date.now() - 6 * 3600e3)); }

  function tasks() { return read(TASKS, []); }
  function availability() { return read(AVAIL, P.defaultAvailability()); }
  function schedule() { return read(SCHEDULE, {}); }
  // Today's unticked goals are planned too, as 30 minute tasks.
  function goalTasks() {
    return read(goalKey(), []).filter(function (g) { return !g.done && g.text; }).map(function (g) {
      return { id: 'goal:' + g.text, text: g.text, category: 'other', priority: 'medium', duration: 30, flexible: true };
    });
  }

  // ---------- small DOM helpers (user text is only ever set as text) ----------
  function el(tag, props, children) {
    var node = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) { node[k] = props[k]; });
    (children || []).forEach(function (c) { if (c) node.append(c); });
    return node;
  }
  function button(label, className, onclick) {
    return el('button', { type: 'button', className: className, textContent: label, onclick: onclick });
  }
  function input(type, value, extra) {
    return el('input', Object.assign({ type: type, className: 'gm-input', value: value == null ? '' : value }, extra));
  }
  function select(options, value) {
    var node = el('select', { className: 'gm-input' }, options.map(function (o) { return el('option', { value: o, textContent: o }); }));
    node.value = value;
    return node;
  }
  function field(label, control) { return el('label', { className: 'pl-field' }, [el('span', { textContent: label }), control]); }
  function dayLabel(date) {
    var d = new Date(date + 'T12:00:00');
    return DAY_NAMES[d.getDay()] + ' ' + d.getDate() + '/' + (d.getMonth() + 1);
  }

  var style = el('style', { textContent:
    '.pl input,.pl select{color-scheme:dark}.pl .pl-row input[type=time].gm-input{flex:0 0 122px;width:122px;padding-left:8px;padding-right:4px}' +
    '.pl{margin-top:18px}.pl-row{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0}' +
    '.pl .gm-input{min-width:0;max-width:100%;box-sizing:border-box}.pl-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:8px}' +
    '.pl-field{display:flex;flex-direction:column;gap:4px;font-size:11px;color:var(--text-tertiary)}' +
    '.pl-title{flex:1 1 140px;min-width:0;overflow-wrap:anywhere}.pl-sub{font-size:12px;color:var(--text-tertiary)}' +
    '.pl details{margin-top:14px}.pl summary{cursor:pointer;color:var(--text-secondary)}.pl-warn{color:var(--warning);font-size:12px}' });
  document.head.append(style);

  var output = el('div'), message = el('div', { className: 'pl-warn' }), taskBox = el('div'), availBox = el('div');
  var card = el('div', { className: 'gm-card pl', id: 'plannerCard' }, [
    el('div', { className: 'gm-eyebrow', textContent: 'Planner' }),
    el('div', { className: 'pl-row' }, [
      button('Plan today', 'gm-add', function () { propose(1); }),
      button('Plan next 7 days', 'gm-add', function () { propose(7); })
    ]),
    message, output,
    el('details', {}, [el('summary', { textContent: 'Tasks' }), taskBox]),
    el('details', {}, [el('summary', { textContent: 'Availability and commitments' }), availBox])
  ]);
  page.append(card);

  // ---------- proposals ----------
  function propose(count) {
    var now = new Date(), dates = [];
    for (var i = 0; i < count; i++) dates.push(P.addDays(today(), i));
    proposal = P.plan({ tasks: tasks().concat(goalTasks()), availability: availability(), dates: dates,
      today: today(), now: now.getHours() * 60 + now.getMinutes(), schedule: schedule() });
    message.textContent = '';
    renderPlan();
  }

  function approve() {
    var errors = [];
    Object.keys(proposal.days).forEach(function (date) {
      P.validate(proposal.days[date], availability(), date).forEach(function (e) { errors.push(dayLabel(date) + ': ' + e); });
    });
    if (errors.length) { message.textContent = errors.join(' '); return; }
    var saved = schedule(), cutoff = P.addDays(today(), -30);
    Object.keys(proposal.days).forEach(function (date) { saved[date] = proposal.days[date]; });
    Object.keys(saved).forEach(function (date) { if (date < cutoff) delete saved[date]; });
    write(SCHEDULE, saved);
    proposal = null;
    message.textContent = '';
    renderPlan();
  }

  function setDone(date, index, done) {
    var saved = schedule(), block = saved[date][index];
    block.done = done;
    write(SCHEDULE, saved);
    var spent = 0;
    Object.keys(saved).forEach(function (d) {
      saved[d].forEach(function (b) { if (b.taskId === block.taskId && b.done) spent += b.end - b.start; });
    });
    if (block.taskId.indexOf('goal:') === 0) {
      var goals = read(goalKey(), []);
      goals.forEach(function (g) { if ('goal:' + g.text === block.taskId) { g.done = done; if (done) g.doneAt = Date.now(); else delete g.doneAt; } });
      write(goalKey(), goals);
      window.dispatchEvent(new Event('storage'));
      window.dispatchEvent(new CustomEvent('goals-changed'));
    } else {
      var list = tasks();
      list.forEach(function (t) { if (t.id === block.taskId) t.done = spent >= t.duration; });
      write(TASKS, list);
      renderTasks();
    }
    renderPlan();
  }

  function renderPlan() {
    output.replaceChildren();
    var source = proposal ? proposal.days : schedule();
    var dates = Object.keys(source).filter(function (d) { return d >= today(); }).sort();
    output.append(el('div', { className: 'gm-eyebrow', textContent: proposal ? 'Proposed: not saved yet' : 'Approved schedule' }));
    if (!proposal && !dates.some(function (d) { return source[d].length; })) {
      output.append(el('div', { className: 'empty-state', textContent: 'Nothing approved yet. Add tasks, then plan.' }));
    }
    dates.forEach(function (date) {
      if (!source[date].length) return;
      output.append(el('div', { className: 'pl-sub', textContent: date === today() ? 'Today' : dayLabel(date) }));
      source[date].forEach(function (b, i) {
        var row = el('div', { className: 'pl-row' });
        if (proposal) {
          ['start', 'end'].forEach(function (key) {
            row.append(input('time', P.toTime(b[key]), { ariaLabel: key + ' time', disabled: b.done,
              onchange: function () { var v = P.toMin(this.value); if (v !== null) b[key] = v; } }));
          });
          row.append(el('span', { className: 'pl-title', textContent: b.title }));
          if (!b.done) row.append(button('×', 'gm-polish', function () { source[date].splice(i, 1); renderPlan(); }));
        } else {
          row.append(el('input', { type: 'checkbox', className: 'gm-check', checked: !!b.done,
            onchange: function () { setDone(date, i, this.checked); } }));
          row.append(el('span', { className: 'pl-sub', textContent: P.toTime(b.start) + '–' + P.toTime(b.end) }));
          row.append(el('span', { className: 'pl-title', textContent: b.title }));
        }
        output.append(row);
      });
    });
    if (proposal) {
      if (!dates.some(function (d) { return proposal.days[d].length; })) {
        output.append(el('div', { className: 'empty-state', textContent: 'No time blocks to propose. Check your availability and tasks.' }));
      }
      proposal.unscheduled.forEach(function (u) { output.append(el('div', { className: 'pl-warn', textContent: 'Not fully planned: ' + u.title + ' (' + u.reason + ')' })); });
      if (proposal.neglected.length) output.append(el('div', { className: 'pl-warn', textContent: 'No time for: ' + proposal.neglected.join(', ') }));
      var totals = Object.keys(proposal.minutes).map(function (c) { return c + ' ' + proposal.minutes[c] + ' min'; });
      if (totals.length) output.append(el('div', { className: 'pl-sub', textContent: totals.join(' · ') }));
      output.append(el('div', { className: 'pl-row' }, [
        button('Approve', 'gm-add', approve),
        button('Reject', 'gm-polish', function () { proposal = null; message.textContent = ''; renderPlan(); })
      ]));
    } else if ((schedule()[today()] || []).length) {
      output.append(el('div', { className: 'pl-sub', textContent: 'Missed something? Plan again. Nothing changes until you approve.' }));
    }
  }

  // ---------- tasks ----------
  function renderTasks() {
    var t = editing || {};
    var f = {
      text: input('text', t.text, { placeholder: 'Title' }),
      description: input('text', t.description),
      category: select(P.CATEGORIES, t.category || 'education'),
      priority: select(P.PRIORITIES, t.priority || 'medium'),
      duration: input('number', t.duration || 30, { min: 5, max: 1200, step: 5 }),
      deadline: input('date', t.deadline),
      preferred: input('date', t.preferred),
      project: input('text', t.project),
      flexible: select(['flexible', 'fixed'], t.flexible === false ? 'fixed' : 'flexible'),
      time: input('time', t.time)
    };
    var error = el('div', { className: 'pl-warn' });
    function save() {
      var next = Object.assign({}, t, { id: t.id || 't' + Date.now(), done: !!t.done });
      Object.keys(f).forEach(function (k) { next[k] = f[k].value.trim(); });
      next.duration = Math.round(Number(next.duration));
      next.flexible = next.flexible === 'flexible';
      if (!next.text) { error.textContent = 'Give the task a title.'; return; }
      if (!(next.duration >= 5 && next.duration <= 1200)) { error.textContent = 'Duration must be 5 to 1200 minutes.'; return; }
      if (!next.flexible && (!next.preferred || !next.time)) { error.textContent = 'A fixed task needs a preferred date and a start time.'; return; }
      var list = tasks().filter(function (x) { return x.id !== next.id; });
      list.push(next);
      write(TASKS, list);
      editing = null;
      renderTasks();
    }
    taskBox.replaceChildren(
      el('div', { className: 'pl-grid' }, [
        field('Title', f.text), field('Description', f.description), field('Category', f.category),
        field('Priority', f.priority), field('Minutes', f.duration), field('Deadline', f.deadline),
        field('Preferred date', f.preferred), field('Project or goal', f.project),
        field('Timing', f.flexible), field('Start time (fixed)', f.time)
      ]),
      error,
      el('div', { className: 'pl-row' }, [
        button(editing ? 'Save task' : '+ Add task', 'gm-add', save),
        editing ? button('Cancel', 'gm-polish', function () { editing = null; renderTasks(); }) : null
      ])
    );
    tasks().sort(function (a, b) { return a.done - b.done || (a.deadline || '9').localeCompare(b.deadline || '9'); }).forEach(function (task) {
      var info = [task.category, task.priority, task.duration + ' min'];
      if (task.project) info.push(task.project);
      if (task.deadline) info.push('due ' + dayLabel(task.deadline));
      taskBox.append(el('div', { className: 'pl-row' }, [
        el('input', { type: 'checkbox', className: 'gm-check', checked: !!task.done, onchange: function () {
          var done = this.checked;
          write(TASKS, tasks().map(function (x) { if (x.id === task.id) x.done = done; return x; }));
          renderTasks();
        } }),
        el('div', { className: 'pl-title' }, [el('div', { textContent: task.text, title: task.description || '' }),
          el('div', { className: 'pl-sub', textContent: info.join(' · ') })]),
        button('Edit', 'gm-polish', function () { editing = task; renderTasks(); }),
        button('×', 'gm-polish', function () {
          if (!confirm('Delete "' + task.text + '"?')) return;
          write(TASKS, tasks().filter(function (x) { return x.id !== task.id; }));
          renderTasks();
        })
      ]));
    });
  }

  // ---------- availability ----------
  function renderAvailability() {
    var a = availability();
    function save() { write(AVAIL, a); }
    availBox.replaceChildren(el('div', { className: 'pl-sub', textContent: 'Hours when tasks may be planned' }));
    [1, 2, 3, 4, 5, 6, 0].forEach(function (n) {
      var d = a.days[n];
      availBox.append(el('div', { className: 'pl-row' }, [
        el('input', { type: 'checkbox', className: 'gm-check', checked: d.on, ariaLabel: DAY_NAMES[n], onchange: function () { d.on = this.checked; save(); } }),
        el('span', { textContent: DAY_NAMES[n], style: 'width:34px' }),
        input('time', d.start, { onchange: function () { d.start = this.value; save(); } }),
        input('time', d.end, { onchange: function () { d.end = this.value; save(); } })
      ]));
    });
    availBox.append(el('div', { className: 'pl-grid' }, [
      field('Break between blocks (min)', input('number', a.buffer, { min: 0, max: 60, onchange: function () { a.buffer = Number(this.value); save(); } })),
      field('Most of free time to fill (%)', input('number', a.fill, { min: 10, max: 90, onchange: function () { a.fill = Number(this.value); save(); } }))
    ]));

    availBox.append(el('div', { className: 'pl-sub', textContent: 'Commitments, meals and time off (never planned over)' }));
    a.commitments.forEach(function (c, i) {
      var when = c.date ? dayLabel(c.date) : c.days.map(function (n) { return DAY_NAMES[n]; }).join(', ');
      availBox.append(el('div', { className: 'pl-row' }, [
        el('span', { className: 'pl-title', textContent: c.title + ' · ' + when + ' · ' + c.start + '–' + c.end }),
        button('×', 'gm-polish', function () { a.commitments.splice(i, 1); save(); renderAvailability(); })
      ]));
    });
    var title = input('text', '', { placeholder: 'e.g. School, dinner, training' });
    var date = input('date', ''), start = input('time', ''), end = input('time', '');
    var boxes = [1, 2, 3, 4, 5, 6, 0].map(function (n) { return el('input', { type: 'checkbox', className: 'gm-check', value: String(n) }); });
    var error = el('div', { className: 'pl-warn' });
    availBox.append(
      el('div', { className: 'pl-grid' }, [field('What', title), field('From', start), field('To', end), field('Only on this date', date)]),
      el('div', { className: 'pl-row' }, [el('span', { className: 'pl-sub', textContent: 'Or every:' })].concat(boxes.map(function (box) {
        return el('label', { className: 'pl-sub' }, [box, ' ' + DAY_NAMES[box.value]]);
      }))),
      error,
      button('+ Add commitment', 'gm-add', function () {
        var days = boxes.filter(function (b) { return b.checked; }).map(function (b) { return Number(b.value); });
        if (!title.value.trim() || !(P.toMin(end.value) > P.toMin(start.value)) || (!date.value && !days.length)) {
          error.textContent = 'Add a name, a start before the end, and a date or weekdays.';
          return;
        }
        a.commitments.push({ title: title.value.trim(), start: start.value, end: end.value, date: date.value, days: date.value ? [] : days });
        save();
        renderAvailability();
      })
    );
  }

  renderPlan();
  renderTasks();
  renderAvailability();
})();
