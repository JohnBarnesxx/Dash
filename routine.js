// Wake-up and bedtime per weekday, and tasks that come back every day.
// Saved data (synced by sync.js): day_hours_v1, daily_tasks_v1.
(function (root) {
  'use strict';
  var HOURS = 'day_hours_v1', DAILY = 'daily_tasks_v1';

  // Keyed like Date.getDay(): 0 is Sunday.
  function defaultHours() {
    var h = {};
    for (var i = 0; i < 7; i++) h[i] = { wake: '08:00', bed: '00:00' };
    return h;
  }
  function minutes(t) { var p = t.split(':'); return p[0] * 60 + +p[1]; }
  // A bedtime at or before the wake-up time means it is after midnight.
  function span(day) {
    var wake = minutes(day.wake), bed = minutes(day.bed);
    return { wake: wake, bed: bed <= wake ? bed + 1440 : bed };
  }
  // Which waking day `now` belongs to, and where it is in it (minutes).
  function dayWindow(hours, now) {
    var t = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
    var before = span(hours[(now.getDay() + 6) % 7]);
    var w = t + 1440 < before.bed ? before : span(hours[now.getDay()]);
    return { wake: w.wake, bed: w.bed, now: w === before ? t + 1440 : t };
  }

  // Adds each everyday task to the day's goals once, so deleting it for one day sticks.
  function addDaily(tasks, goals, date) {
    var changed = false;
    tasks.forEach(function (task) {
      if (task.added === date) return;
      task.added = date;
      changed = true;
      if (!goals.some(function (g) { return g.text === task.text; })) goals.push({ text: task.text, done: false });
    });
    return changed;
  }

  function read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
  }
  var api = { defaultHours: defaultHours, dayWindow: dayWindow, addDaily: addDaily,
    hours: function () { return read(HOURS, defaultHours()); } };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.Routine = api;

  // ---------- Main page card ----------
  function write(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
  function pad(n) { return String(n).padStart(2, '0'); }
  // Goal lists change day at 6 AM, matching the rest of the page.
  function goalDate() {
    var d = new Date(Date.now() - 6 * 3600e3);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  function fillToday() {
    var tasks = read(DAILY, []), key = 'goals:' + goalDate(), goals = read(key, []);
    if (!addDaily(tasks, goals, goalDate())) return;
    write(key, goals);
    write(DAILY, tasks);
    window.dispatchEvent(new Event('storage'));
    window.dispatchEvent(new CustomEvent('goals-changed'));
  }
  // Only after the cloud copy has arrived, so another device's list is not overwritten.
  window.addEventListener('dash-ready', fillToday);

  function el(tag, props, children) {
    var node = document.createElement(tag);
    Object.assign(node, props);
    (children || []).forEach(function (c) { node.append(c); });
    return node;
  }

  document.addEventListener('DOMContentLoaded', function () {
    var page = document.querySelector('.page');
    var list = el('div'), hourRows = el('div');
    var title = el('input', { type: 'text', className: 'gm-input', placeholder: 'e.g. Read 20 minutes' });
    title.style.flex = '1 1 160px';

    function add() {
      var text = title.value.trim(), tasks = read(DAILY, []);
      if (!text || tasks.some(function (t) { return t.text === text; })) return;
      tasks.push({ text: text });
      write(DAILY, tasks);
      title.value = '';
      fillToday();
      renderTasks();
    }
    title.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); add(); } });

    function renderTasks() {
      list.replaceChildren();
      read(DAILY, []).forEach(function (task) {
        list.append(el('div', { className: 'pl-row' }, [
          el('span', { className: 'pl-title', textContent: task.text }),
          el('button', { type: 'button', className: 'gm-polish', textContent: '×', ariaLabel: 'Stop repeating ' + task.text,
            onclick: function () {
              write(DAILY, read(DAILY, []).filter(function (t) { return t.text !== task.text; }));
              renderTasks();
            } })
        ]));
      });
    }

    function renderHours() {
      var hours = api.hours();
      hourRows.replaceChildren(el('div', { className: 'pl-row pl-sub' }, [
        el('span', { style: 'width:34px' }),
        el('span', { textContent: 'Wake up', style: 'width:122px' }),
        el('span', { textContent: 'Bedtime' })
      ]));
      [1, 2, 3, 4, 5, 6, 0].forEach(function (n) {
        var name = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][n];
        var row = el('div', { className: 'pl-row' }, [el('span', { textContent: name, style: 'width:34px' })]);
        ['wake', 'bed'].forEach(function (key) {
          row.append(el('input', { type: 'time', className: 'gm-input', value: hours[n][key],
            ariaLabel: name + (key === 'wake' ? ' wake up' : ' bedtime'),
            onchange: function () {
              if (!this.value) return;
              var saved = api.hours();
              saved[n][key] = this.value;
              write(HOURS, saved);
              window.dispatchEvent(new Event('routine-changed'));
            } }));
        });
        hourRows.append(row);
      });
    }

    var card = el('div', { className: 'gm-card pl', id: 'routineCard' }, [
      el('div', { className: 'gm-eyebrow', textContent: 'Daily routine' }),
      el('details', {}, [
        el('summary', { textContent: 'Everyday tasks' }),
        el('div', { className: 'pl-sub', textContent: 'Added to your To Do List each day.' }),
        list,
        el('div', { className: 'pl-row' }, [title, el('button', { type: 'button', className: 'gm-add', textContent: '+ Add', onclick: add })])
      ]),
      el('details', {}, [
        el('summary', { textContent: 'Wake-up and bedtime' }),
        el('div', { className: 'pl-sub', textContent: 'Sets the day ring. A bedtime after midnight is fine.' }),
        hourRows
      ])
    ]);
    page.insertBefore(card, document.getElementById('plannerCard'));
    renderTasks();
    renderHours();
  });
})(this);
