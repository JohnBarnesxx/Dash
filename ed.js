// Ed: the spoken briefing shown after signing in. Uses the browser's own voices,
// so there is no key, cost or download. Load after routine.js and gym-core.js.
(function (root) {
  'use strict';

  function list(items) {
    return items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
  }
  function count(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  // What Ed says, one sentence per entry. `d` is today's data, already filtered.
  function script(d) {
    var h = d.now.getHours();
    var lines = [(h >= 5 && h < 12 ? 'Good morning.' : h >= 12 && h < 18 ? 'Good afternoon.' : 'Good evening.') + " I'm Ed. Here is your day."];
    var timed = d.tasks.filter(function (t) { return t.time; }).sort(function (a, b) { return a.time.localeCompare(b.time); });
    var rest = d.tasks.filter(function (t) { return !t.time; });
    if (!d.tasks.length) lines.push('Nothing is left on your to do list.');
    else {
      lines.push('You have ' + count(d.tasks.length, 'task') + ' to do.');
      timed.forEach(function (t) { lines.push('At ' + t.time + ', ' + t.text + '.'); });
      if (rest.length) lines.push((timed.length ? 'Any time today: ' : '') + list(rest.map(function (t) { return t.text; })) + '.');
    }
    if (d.blocks.length) lines.push('Planned: ' + list(d.blocks.map(function (b) { return b.title + ' at ' + b.time; })) + '.');
    if (d.due.length) lines.push('Due now: ' + list(d.due) + '.');
    if (d.events.length) lines.push('On your timeline today: ' + list(d.events) + '.');
    if (d.workout) {
      lines.push(d.workout.done ? d.workout.name + ' day is already marked done. Good work.' : 'It is ' + d.workout.name + ' day.');
      if (!d.workout.done) d.workout.exercises.forEach(function (x) {
        lines.push(x.name + (x.last ? ', last time ' + x.last : '') + '.');
      });
    } else if (d.restDay) lines.push('Today is a rest day. Recover well.');
    if (d.bed) lines.push('Bedtime is ' + d.bed + '.');
    lines.push("That's everything. Get to it.");
    return lines;
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { script: script }; return; }

  var PENDING = 'ed_pending';            // set by sync.js on sign-in
  var VOICE = 'dash_sync_ed_voice';      // voices differ per device, so not synced

  function read(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; }
  }

  function today() {
    var now = new Date(), G = root.GymCore;
    // Goal lists change day at 6 AM, matching the rest of the dashboard.
    var date = G.dayKey(Date.now() - 6 * 3600e3), calendar = G.dayKey(now);
    var daily = read('daily_tasks_v1', []);
    var tasks = read('goals:' + date, []).filter(function (g) { return !g.done && g.text; }).map(function (g) {
      var r = daily.filter(function (t) { return t.text === g.text; })[0];
      return { text: g.text, time: r && r.time };
    });
    var blocks = (read('planner_schedule_v1', {})[calendar] || []).filter(function (b) {
      return !b.done && !tasks.some(function (t) { return t.text === b.title; });
    }).map(function (b) {
      return { title: b.title, time: String(Math.floor(b.start / 60)).padStart(2, '0') + ':' + String(b.start % 60).padStart(2, '0') };
    });
    var due = read('planner_tasks_v1', []).filter(function (t) { return !t.done && t.deadline && t.deadline <= calendar; })
      .map(function (t) { return t.text; });
    var events = read('planner_events_v1', []).filter(function (e) { return e.date === calendar; }).map(function (e) { return e.title; });

    var coach = read('po_coach_v1', null), workout = null, restDay = false;
    if (coach && coach.days) {
      var id = G.weekPlan(coach.weekPlan, coach.days)[now.getDay()];
      var day = coach.days.filter(function (x) { return x.id === id; })[0];
      restDay = !day;
      if (day) workout = {
        name: day.name,
        done: !!read('po_coach_workout_done', {})[calendar],
        exercises: (coach.exercises || []).filter(function (x) {
          return x.day === id && (x.gym === coach.filterGym || x.gym === 'both');
        }).map(function (x) {
          var s = G.sessions((coach.logs || {})[x.id], x.bw), l = s[s.length - 1];
          return { name: x.name, last: l && (x.bw ? l.reps + ' reps' : l.weight + (coach.units === 'lb' ? ' pounds' : ' kilos') + ' for ' + l.reps) };
        })
      };
    }
    var hours = root.Routine && root.Routine.hours()[now.getDay()];
    return { now: now, tasks: tasks, blocks: blocks, due: due, events: events, workout: workout, restDay: restDay, bed: hours && hours.bed };
  }

  // ---------- screen ----------
  var CSS = '#ed{position:fixed;inset:0;z-index:100001;background:radial-gradient(circle at 50% 35%,#0e1a2b,#050608 70%);color:#eee;' +
    'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;font:16px system-ui,sans-serif;' +
    'padding:calc(16px + env(safe-area-inset-top)) 16px calc(16px + env(safe-area-inset-bottom));box-sizing:border-box;overflow:auto}' +
    '#ed .ed-ring{position:relative;width:min(78vw,48vh,440px);aspect-ratio:1;flex:none;border:0;padding:0;background:none;cursor:pointer;border-radius:50%}' +
    '#ed .ed-ring::before,#ed .ed-ring::after{content:"";position:absolute;inset:-8px;border-radius:50%;border:2px solid #2fb4ff;animation:ed-pulse 3s ease-out infinite}' +
    '#ed .ed-ring::after{animation-delay:1.5s}' +
    '#ed .ed-face{position:absolute;inset:0;border-radius:50%;overflow:hidden;box-shadow:0 0 40px rgba(47,180,255,0.35)}' +
    '#ed .ed-body{position:absolute;inset:0;transform-origin:50% 90%;animation:ed-breathe 5s ease-in-out infinite}' +
    '#ed img{position:absolute;inset:0;width:100%;height:100%;display:block}' +
    // The jaw is a copy of the chin that moves down, over a dark gap at the lips.
    '#ed .ed-jaw{clip-path:polygon(48.6% 62.1%,54.4% 62.4%,60.2% 62.1%,61% 68%,58% 73%,51% 73%,47.8% 68%)}' +
    '#ed .ed-gap{position:absolute;left:50%;top:61.8%;width:8.8%;height:1.3%;border-radius:50%;background:#0a0d12;opacity:0}' +
    '#ed .ed-glow{position:absolute;width:6%;height:3.4%;border-radius:50%;transform:translate(-50%,-50%);mix-blend-mode:screen;' +
    'background:radial-gradient(closest-side,rgba(90,210,255,0.9),transparent);opacity:0.35}' +
    '#ed .ed-ember{width:8%;height:6%;background:radial-gradient(closest-side,rgba(255,150,40,0.9),transparent);animation:ed-ember 2.6s ease-in-out infinite}' +
    '#ed.talking .ed-jaw{animation:ed-jaw .62s ease-in-out infinite}' +
    '#ed.talking .ed-gap{animation:ed-gap .62s ease-in-out infinite}' +
    '#ed.talking .ed-glow:not(.ed-ember){animation:ed-eyes 1.1s ease-in-out infinite}' +
    '#ed.talking .ed-body{animation:ed-nod 2.3s ease-in-out infinite}' +
    '#ed.talking .ed-ring::before,#ed.talking .ed-ring::after{animation-duration:1.1s}#ed.talking .ed-ring::after{animation-delay:.55s}' +
    '#ed .ed-name{font-weight:800;letter-spacing:.4em;color:#7fd2ff}' +
    '#ed .ed-say{max-width:520px;min-height:3em;text-align:center;line-height:1.5}' +
    '#ed .ed-buttons{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}' +
    '#ed .ed-buttons button,#ed select{padding:10px 18px;border-radius:10px;border:1px solid #2a3442;background:#10141b;color:#eee;font:inherit}' +
    '#ed select{max-width:80vw;font-size:13px;color:#9aa}' +
    '@keyframes ed-pulse{0%{transform:scale(1);opacity:.7}100%{transform:scale(1.14);opacity:0}}' +
    '@keyframes ed-breathe{50%{transform:scale(1.012)}}' +
    '@keyframes ed-nod{25%{transform:translateY(.5%) rotate(-.5deg)}65%{transform:translateY(-.3%) rotate(.5deg) scale(1.012)}}' +
    '@keyframes ed-jaw{20%{transform:translateY(.7%)}40%{transform:translateY(.15%)}65%{transform:translateY(.9%)}85%{transform:translateY(.35%)}}' +
    '@keyframes ed-gap{20%,65%{opacity:.95}40%{opacity:.2}85%{opacity:.5}}' +
    '@keyframes ed-eyes{50%{opacity:.95}}@keyframes ed-ember{50%{opacity:.9}}' +
    '@media (prefers-reduced-motion:reduce){#ed *,#ed *::before,#ed *::after{animation:none!important}}';

  function el(tag, props, children) {
    var node = document.createElement(tag);
    Object.assign(node, props);
    (children || []).forEach(function (c) { if (c) node.append(c); });
    return node;
  }

  var synth = root.speechSynthesis;
  function englishVoices() {
    return synth ? synth.getVoices().filter(function (v) { return /^en/i.test(v.lang); }) : [];
  }
  // Prefer a natural-sounding male voice; the low pitch gives the robotic edge.
  function bestVoice(voices) {
    var wanted = [/(guy|ryan|andrew|brian|christopher|eric).*natural/i, /natural/i, /google uk english male/i,
      /daniel|arthur|aaron/i, /david|george|mark|male/i];
    var saved = localStorage.getItem(VOICE);
    var match = voices.filter(function (v) { return v.name === saved; })[0];
    for (var i = 0; !match && i < wanted.length; i++) match = voices.filter(function (v) { return wanted[i].test(v.name); })[0];
    return match || voices[0] || null;
  }

  // A short synthetic chirp before and after he speaks.
  function chirp(up) {
    try {
      var Ctx = root.AudioContext || root.webkitAudioContext, ctx = new Ctx();
      var osc = ctx.createOscillator(), gain = ctx.createGain(), t = ctx.currentTime;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(up ? 320 : 720, t);
      osc.frequency.exponentialRampToValueAtTime(up ? 960 : 240, t + 0.22);
      gain.gain.setValueAtTime(0.07, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
      osc.connect(gain); gain.connect(ctx.destination);
      osc.start(t); osc.stop(t + 0.26);
      osc.onended = function () { ctx.close(); };
    } catch (e) {}
  }

  function show() {
    if (document.getElementById('ed') || window.self !== window.top) return;
    var lines = script(today()), run = 0, current = [];
    if (!document.getElementById('edStyle')) document.head.append(el('style', { id: 'edStyle', textContent: CSS }));
    var img = function (cls) { return el('img', { src: 'ed.webp', alt: '', className: cls || '' }); };
    var spot = function (cls, x, y) { var s = el('span', { className: cls }); s.style.left = x; s.style.top = y; return s; };

    var say = el('div', { className: 'ed-say', textContent: 'Tap Ed to hear your day.' });
    say.setAttribute('aria-live', 'polite');
    var ring = el('button', { type: 'button', className: 'ed-ring', ariaLabel: 'Hear your briefing from Ed', onclick: speak }, [
      el('span', { className: 'ed-face' }, [el('span', { className: 'ed-body' }, [
        img(), el('span', { className: 'ed-gap' }), img('ed-jaw'),
        spot('ed-glow', '46.4%', '46.4%'), spot('ed-glow', '60.9%', '46.4%'), spot('ed-glow ed-ember', '27.4%', '65.6%')
      ])])
    ]);
    var voiceSelect = el('select', { ariaLabel: "Ed's voice", onchange: function () {
      localStorage.setItem(VOICE, this.value);
      speak();
    } });
    function fillVoices() {
      var voices = englishVoices(), best = bestVoice(voices);
      voiceSelect.replaceChildren.apply(voiceSelect, voices.map(function (v) { return el('option', { value: v.name, textContent: v.name }); }));
      if (best) voiceSelect.value = best.name;
      voiceSelect.hidden = !voices.length;
    }

    var skip = el('button', { type: 'button', textContent: 'Skip', onclick: close });
    var box = el('div', { id: 'ed' }, [ring, el('div', { className: 'ed-name', textContent: 'ED' }), say,
      el('div', { className: 'ed-buttons' }, [skip]), voiceSelect]);
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Daily briefing');

    function stop() {
      run++;
      box.classList.remove('talking');
      if (synth) synth.cancel();
    }
    function close() {
      stop();
      sessionStorage.removeItem(PENDING);
      document.removeEventListener('keydown', onKey);
      if (synth) synth.removeEventListener('voiceschanged', fillVoices);
      box.remove();
    }
    function onKey(e) { if (e.key === 'Escape') close(); }

    // Called straight from a tap: browsers block speech that was not asked for.
    function speak() {
      stop();
      if (!synth) { say.textContent = lines.join(' '); return; }
      var mine = run, voice = bestVoice(englishVoices());
      chirp(true);
      current = lines.map(function (line, i) {
        var u = new SpeechSynthesisUtterance(line);
        if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = 'en-GB';
        u.pitch = 0.7;
        u.rate = 1.02;
        u.onstart = function () { if (mine === run) { say.textContent = line; box.classList.add('talking'); } };
        // No sound on this device: show the words instead.
        u.onerror = function () {
          if (mine !== run) return;
          stop();
          skip.textContent = 'Close';
          say.textContent = "I can't play my voice here, so read this: " + lines.join(' ');
        };
        u.onend = function () {
          if (mine !== run || i !== lines.length - 1) return;
          box.classList.remove('talking');
          chirp(false);
          skip.textContent = 'Close';
          say.textContent = 'Tap Ed to hear it again.';
        };
        return u;
      });
      skip.textContent = 'Skip';
      current.forEach(function (u) { synth.speak(u); });
    }

    document.addEventListener('keydown', onKey);
    if (synth) synth.addEventListener('voiceschanged', fillVoices);
    fillVoices();
    document.body.append(box);
  }

  root.Ed = { show: show, script: script };
  window.addEventListener('dash-ready', function () { if (sessionStorage.getItem(PENDING)) show(); });
  window.addEventListener('pagehide', function () { if (synth) synth.cancel(); });

  // A way to call him again from the Daily routine card on Main.
  document.addEventListener('DOMContentLoaded', function () {
    var card = document.getElementById('routineCard');
    if (card) card.append(el('div', { className: 'pl-row' }, [
      el('button', { type: 'button', className: 'gm-add', textContent: 'Hear Ed', onclick: show })
    ]));
  });
})(this);
