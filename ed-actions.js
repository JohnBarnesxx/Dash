// What Ed may change in the dashboard. Each request from the AI is turned into a
// step that can be shown, committed and undone. Additions and ticks are safe and
// happen at once; anything that edits or removes waits for a confirmation.
// Items are changed the same way the Timeline and dashboard pages change them.
(function (root) {
  'use strict';

  var CATEGORIES = ['education', 'business', 'fitness', 'languages', 'personal development', 'other'];
  var PRIORITIES = ['low', 'medium', 'high', 'urgent'];
  var MAX = 8;

  function pad(n) { return String(n).padStart(2, '0'); }
  function dayKey(ms) { var d = new Date(ms); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function clean(v) { return String(v == null ? '' : v).trim().slice(0, 120); }
  function date(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v) && !isNaN(new Date(v + 'T12:00:00')) ? v : ''; }
  function time(v) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : ''; }
  function category(v) { return CATEGORIES.indexOf(v) !== -1 ? v : 'other'; }
  function uid(prefix) { return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  // The one item a name refers to: an exact match first, else the only partial one.
  function find(list, field, name) {
    var q = clean(name).toLowerCase();
    if (!q) return null;
    var hit = list.filter(function (x) { return String(x[field]).toLowerCase() === q; });
    if (!hit.length) hit = list.filter(function (x) { return String(x[field]).toLowerCase().indexOf(q) !== -1; });
    return hit.length === 1 ? hit[0] : null;
  }

  // `store` is localStorage or anything with the same three methods.
  function create(store, clock) {
    clock = clock || Date.now;
    function read(key, fallback) {
      try { return JSON.parse(store.getItem(key)) || fallback; } catch (e) { return fallback; }
    }
    // Goal lists change day at 6 AM, matching the rest of the dashboard.
    function goalKey(day) { return 'goals:' + dayKey(clock() - 6 * 3600e3 + (day === 'tomorrow' ? 86400e3 : 0)); }
    function calendar() { return dayKey(clock()); }

    // Turns one request into {verb, label, risky, say, run(save)}, or null if it
    // is not allowed or nothing matches. `run` returns false if nothing changed.
    function step(a) {
      var type = a && a.type, text = clean(a && (a.text || a.title || a.name));
      var day = a && a.day === 'tomorrow' ? 'tomorrow' : 'today';
      function make(verb, label, say, run, risky) { return { verb: verb, label: label, say: say, run: run, risky: !!risky }; }

      // Change one saved list: `change` returns the new list, or null for no change.
      function edit(key, fallback, change) {
        return function (save) {
          var next = change(read(key, fallback));
          if (!next) return false;
          save(key, next);
          return true;
        };
      }
      // Change the one item in a list that matches by name.
      function onItem(key, field, name, change) {
        return edit(key, [], function (list) {
          var item = find(list, field, name);
          return item ? change(list, item) : null;
        });
      }
      function without(list, item) { return list.filter(function (x) { return x !== item; }); }
      function addGoalLine(save, key, value) {
        var goals = read(key, []);
        if (goals.some(function (g) { return g.text === value; })) return false;
        save(key, goals.concat({ text: value, done: false }));
        return true;
      }
      function found(key, field) { return find(read(key, []), field, text); }

      if (type === 'add_todo' && text) {
        return make('ADD', 'to do (' + day + '): ' + text,
          'I have added ' + text + (day === 'tomorrow' ? ' for tomorrow.' : ' to today.'),
          function (save) { return addGoalLine(save, goalKey(day), text); });
      }
      if (type === 'complete_todo' && text) {
        var open = read(goalKey(), []).filter(function (g) { return !g.done; });
        var todo = find(open, 'text', text);
        return todo && make('DONE', 'to do: ' + todo.text, 'I have ticked off ' + todo.text + '.',
          onItem(goalKey(), 'text', todo.text, function (list, g) { g.done = true; g.doneAt = clock(); return list; }));
      }
      if (type === 'remove_todo' && text) {
        var line = found(goalKey(day), 'text');
        return line && make('REMOVE', 'to do (' + day + '): ' + line.text, 'I have removed ' + line.text + '.',
          onItem(goalKey(day), 'text', line.text, without), true);
      }
      if (type === 'rename_todo' && text && clean(a.new_text)) {
        var old = found(goalKey(day), 'text'), to = clean(a.new_text);
        return old && make('EDIT', 'to do: ' + old.text + ' -> ' + to, old.text + ' is now ' + to + '.',
          onItem(goalKey(day), 'text', old.text, function (list, g) { g.text = to; return list; }), true);
      }
      if (type === 'add_daily' && text) {
        var at = time(a.time);
        return make('ADD', 'everyday task: ' + text + (at ? ' at ' + at : ''),
          text + ' is now an everyday task' + (at ? ' at ' + at : '') + '.',
          function (save) {
            var daily = read('daily_tasks_v1', []);
            if (daily.some(function (t) { return t.text === text; })) return false;
            save('daily_tasks_v1', daily.concat({ text: text, time: at, added: dayKey(clock() - 6 * 3600e3) }));
            addGoalLine(save, goalKey(), text);
            return true;
          });
      }
      if (type === 'remove_daily' && text) {
        var routine = found('daily_tasks_v1', 'text');
        return routine && make('REMOVE', 'everyday task: ' + routine.text, routine.text + ' is no longer an everyday task.',
          onItem('daily_tasks_v1', 'text', routine.text, without), true);
      }

      if (type === 'add_event' && text && date(a.date)) {
        return make('ADD', 'event ' + a.date + ': ' + text, 'I have put ' + text + ' on your timeline for ' + a.date + '.',
          edit('planner_events_v1', [], function (list) {
            if (list.some(function (e) { return e.title === text && e.date === a.date; })) return null;
            return list.concat({ id: uid('e'), title: text, date: a.date, category: category(a.category) });
          }));
      }
      if (type === 'edit_event' && text && (date(a.date) || clean(a.new_text))) {
        var ev = found('planner_events_v1', 'title');
        if (!ev) return null;
        var title = clean(a.new_text) || ev.title, when = date(a.date) || ev.date;
        return make('EDIT', 'event: ' + ev.title + ' -> ' + title + ', ' + when, 'I have updated the event ' + title + '.',
          onItem('planner_events_v1', 'title', ev.title, function (list, e) { e.title = title; e.date = when; return list; }), true);
      }
      if (type === 'remove_event' && text) {
        var gone = found('planner_events_v1', 'title');
        return gone && make('REMOVE', 'event ' + gone.date + ': ' + gone.title, 'I have removed the event ' + gone.title + '.',
          onItem('planner_events_v1', 'title', gone.title, without), true);
      }

      if (type === 'add_goal' && text) {
        return make('ADD', 'goal: ' + text, 'I have added the goal ' + text + '.',
          edit('planner_goals_v1', [], function (list) {
            if (list.some(function (g) { return g.name === text; })) return null;
            return list.concat({ id: uid('g'), milestones: [], name: text, description: '', category: category(a.category),
              target: date(a.date), outcome: '', progress: '' });
          }));
      }
      if (type === 'set_goal_progress' && text && a.value !== '' && a.value >= 0 && a.value <= 100) {
        var goal = found('planner_goals_v1', 'name'), percent = Math.round(Number(a.value));
        return goal && make('EDIT', 'goal: ' + goal.name + ' -> ' + percent + '%', goal.name + ' now stands at ' + percent + ' percent.',
          onItem('planner_goals_v1', 'name', goal.name, function (list, g) { g.progress = String(percent); return list; }), true);
      }
      if (type === 'remove_goal' && text) {
        var dropped = found('planner_goals_v1', 'name');
        return dropped && make('REMOVE', 'goal: ' + dropped.name, 'I have removed the goal ' + dropped.name + '.', function (save) {
          var goals = read('planner_goals_v1', []), g = find(goals, 'name', dropped.name);
          if (!g) return false;
          save('planner_goals_v1', without(goals, g));
          // Unlink what pointed at it, as the Timeline page does.
          ['planner_projects_v1', 'planner_tasks_v1'].forEach(function (key) {
            var list = read(key, []);
            if (!list.some(function (x) { return x.goalId === g.id; })) return;
            list.forEach(function (x) { if (x.goalId === g.id) x.goalId = ''; });
            save(key, list);
          });
          return true;
        }, true);
      }

      if (type === 'add_task' && text) {
        var due = date(a.date), priority = PRIORITIES.indexOf(a.priority) !== -1 ? a.priority : 'medium';
        var minutes = Math.min(1200, Math.max(5, Math.round(a.minutes) || 30));
        return make('ADD', 'task: ' + text + (due ? ', due ' + due : ''),
          'I have added the task ' + text + (due ? ', due ' + due : '') + '.',
          edit('planner_tasks_v1', [], function (list) {
            if (list.some(function (t) { return !t.done && t.text === text; })) return null;
            return list.concat({ id: uid('t'), done: false, text: text, description: '', category: category(a.category),
              priority: priority, duration: minutes, deadline: due, preferred: '', time: '', flexible: true });
          }));
      }
      if (type === 'complete_task' || type === 'edit_task' || type === 'remove_task') {
        var pending = read('planner_tasks_v1', []).filter(function (t) { return !t.done; });
        var task = find(pending, 'text', text);
        if (!task) return null;
        if (type === 'complete_task') {
          return make('DONE', 'task: ' + task.text, 'I have marked ' + task.text + ' as done.',
            onItem('planner_tasks_v1', 'id', task.id, function (list, t) { t.done = true; return list; }));
        }
        if (type === 'edit_task') {
          var change = {};
          if (clean(a.new_text)) change.text = clean(a.new_text);
          if (date(a.date)) change.deadline = a.date;
          if (PRIORITIES.indexOf(a.priority) !== -1) change.priority = a.priority;
          var summary = Object.keys(change).map(function (k) { return k + ' ' + change[k]; }).join(', ');
          return summary ? make('EDIT', 'task: ' + task.text + ' -> ' + summary, 'I have updated ' + task.text + '.',
            onItem('planner_tasks_v1', 'id', task.id, function (list, t) { Object.assign(t, change); return list; }), true) : null;
        }
        return make('REMOVE', 'task: ' + task.text, 'I have removed the task ' + task.text + '.', function (save) {
          var list = read('planner_tasks_v1', []);
          save('planner_tasks_v1', list.filter(function (t) { return t.id !== task.id; }));
          var schedule = read('planner_schedule_v1', {});
          Object.keys(schedule).forEach(function (d) {
            schedule[d] = schedule[d].filter(function (b) { return b.taskId !== task.id || b.done; });
          });
          save('planner_schedule_v1', schedule);
          return true;
        }, true);
      }

      if (type === 'log_water') {
        var n = Math.min(10, Math.max(1, Math.round(a.count) || 1));
        var drinks = n === 1 ? '1 drink' : n + ' drinks';
        return make('LOG', 'water: ' + drinks, 'I have logged ' + drinks + ' of water.', function (save) {
          var water = read('po_water_v1', { unit: 'bottle', bottleMl: 500, glassMl: 250, weightUnit: 'kg',
            profile: { weightKg: 75, age: 25, sex: 'm', activityHrsPerWeek: 5 }, caffeineMgPerDay: 200, substances: [], logs: {} });
          water.logs = water.logs || {};
          water.logs[calendar()] = (water.logs[calendar()] || 0) + n;
          save('po_water_v1', water);
          return true;
        });
      }
      if (type === 'log_weight' && a.value >= 20 && a.value <= 500) {
        return make('LOG', 'weight: ' + Number(a.value), 'I have recorded your weight as ' + Number(a.value) + '.',
          edit('po_coach_weights', [], function (list) {
            return list.filter(function (w) { return w.dateKey !== calendar(); })
              .concat({ dateKey: calendar(), weight: Number(a.value) })
              .sort(function (x, y) { return x.dateKey.localeCompare(y.dateKey); });
          }));
      }
      return null;
    }

    // Splits the requests into those ready to run and those that could not be matched.
    function prepare(actions) {
      var steps = [], missed = [];
      (Array.isArray(actions) ? actions : []).slice(0, MAX).forEach(function (a) {
        var s = step(a);
        if (s) steps.push(s);
        else if (a && a.type) missed.push(String(a.type).replace(/_/g, ' ') + ': ' + clean(a.text || a.title || a.name));
      });
      return { steps: steps, missed: missed };
    }

    // Runs the steps. `undo` puts every touched key back as it was.
    function commit(steps) {
      var before = {}, done = [];
      function save(key, value) {
        if (!(key in before)) before[key] = store.getItem(key);
        store.setItem(key, JSON.stringify(value));
      }
      steps.forEach(function (s) { if (s.run(save)) done.push(s); });
      return { done: done, undo: function () {
        Object.keys(before).forEach(function (k) {
          if (before[k] === null) store.removeItem(k); else store.setItem(k, before[k]);
        });
      } };
    }

    return { prepare: prepare, commit: commit };
  }

  var api = { create: create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.EdActions = api;
})(this);
