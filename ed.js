// Ed: the spoken briefing shown after signing in. Uses the browser's own voices,
// so there is no key, cost or download. Load after routine.js and gym-core.js.
(function (root) {
  'use strict';

  function list(items) {
    return items.length < 2 ? items.join('') : items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
  }
  function count(n, word) { return n + ' ' + word + (n === 1 ? '' : 's'); }

  // What Ed says, one sentence per entry. `d` is today's data, already filtered.
  // Sentences that never change. George saves their audio on the device, so he
  // can start speaking after sign-in without first loading his voice.
  var HELLO = ['Good morning', 'Good afternoon', 'Good evening'].map(function (g) {
    return g + '. What a pleasure it is to see you. As your devoted assistant, may I walk you through your day?';
  });
  var NOTHING = 'I am delighted to report that nothing remains on your to do list.';
  var REST = 'Today is a rest day, so do take it easy. You have earned it.';
  var FAREWELL = 'That is everything. I am always at your service. Whenever you need me, kindly tap my face at the top.';
  var SERVICE = 'At your service.';
  var FIXED = HELLO.concat(NOTHING, REST, FAREWELL, SERVICE);

  function script(d) {
    var h = d.now.getHours();
    var lines = [HELLO[h >= 5 && h < 12 ? 0 : h >= 12 && h < 18 ? 1 : 2]];
    var timed = d.tasks.filter(function (t) { return t.time; }).sort(function (a, b) { return a.time.localeCompare(b.time); });
    var rest = d.tasks.filter(function (t) { return !t.time; });
    if (!d.tasks.length) lines.push(NOTHING);
    else {
      lines.push('You have ' + count(d.tasks.length, 'task') + ' awaiting your attention.');
      timed.forEach(function (t) { lines.push('At ' + t.time + ', ' + t.text + ', if you please.'); });
      if (rest.length) lines.push((timed.length ? 'And whenever it suits you today: ' : '') + list(rest.map(function (t) { return t.text; })) + '.');
    }
    if (d.blocks.length) lines.push('I have you down for ' + list(d.blocks.map(function (b) { return b.title + ' at ' + b.time; })) + '.');
    if (d.due.length) lines.push('If I may gently remind you, these are now due: ' + list(d.due) + '.');
    if (d.events.length) lines.push('On your timeline today: ' + list(d.events) + '.');
    if (d.workout) {
      lines.push(d.workout.done ? 'Your ' + d.workout.name + ' session is already complete. Splendid work.' : 'It is ' + d.workout.name + ' day.');
      if (!d.workout.done) d.workout.exercises.forEach(function (x) {
        lines.push(x.name + (x.last ? ', where you last managed ' + x.last : '') + '.');
      });
    } else if (d.restDay) lines.push(REST);
    if (d.bed) lines.push('May I suggest retiring at ' + d.bed + '.');
    lines.push(FAREWELL);
    return lines;
  }

  // Answers to questions about the statistics. Keyword matching, no AI.
  // `s` is collected by stats() below.
  function answer(question, s) {
    var q = String(question).toLowerCase();
    var named = s.exercises.filter(function (x) {
      return x.name.toLowerCase().split(/\s+/).some(function (w) { return w.length > 2 && q.indexOf(w) !== -1; });
    });
    function lift(x) {
      if (!x.sessions) return 'You have not logged ' + x.name + ' yet.';
      var line = x.name + ': your latest best set was ' + x.latest + ', and your finest ever was ' + x.best + '.';
      if (x.sessions > 1) line += x.change > 0 ? ' Your strength is up ' + x.change + ' percent over ' + count(x.sessions, 'session') + '.'
        : x.change < 0 ? ' It is ' + -x.change + ' percent below where you began, which happens to the best of us.'
        : ' It is level with where you began.';
      return line;
    }
    if (/thank/.test(q)) return ['You are most welcome. It is an honour to be your assistant.'];
    if (named.length) return named.slice(0, 3).map(lift);
    if (/streak/.test(q)) return ['Your day streak stands at ' + count(s.streak, 'day') + '.'];
    if (/water|drink|hydrat/.test(q)) return ['You have logged ' + count(s.water, 'drink') + ' of water today.'];
    if (/sleep|bed|wake/.test(q)) return ['Today you planned to wake at ' + s.wake + ' and retire at ' + s.bed + '.'];
    if (/deadline|due/.test(q)) return s.deadlines.length
      ? ['Your next deadlines, if I may.'].concat(s.deadlines.slice(0, 5).map(function (d) { return d.text + ', on ' + d.date + '.'; }))
      : ['You have no open deadlines. How very civilised.'];
    if (/body|weigh/.test(q)) {
      if (!s.weight) return ['I am afraid you have not logged your body weight yet.'];
      var w = s.weight, line = 'Your latest weight is ' + w.latest + ' ' + w.unit + '.';
      if (w.change !== null) line += ' That is ' + (w.change === 0 ? 'unchanged' : (w.change > 0 ? 'up ' : 'down ') + Math.abs(w.change) + ' ' + w.unit) + ' over the last 30 days.';
      return [line];
    }
    if (/workout|training|session|gym/.test(q)) return ['You have trained on ' + count(s.trained7, 'day') + ' in the last week, and ' +
      count(s.trained30, 'day') + ' in the last thirty.', s.next ? 'Your next session is ' + s.next + '.' : 'You have no training days set.'];
    if (/strength|strong|progress|lift|exercise/.test(q)) {
      var logged = s.exercises.filter(function (x) { return x.sessions; }).sort(function (a, b) { return b.change - a.change; });
      return logged.length ? logged.slice(0, 4).map(lift) : ['No lifts are logged yet. I look forward to the first one.'];
    }
    if (/goal|task|to ?do|today/.test(q)) {
      var out = [s.open.length ? 'For today, you still have ' + list(s.open) + '.' : 'Every task for today is done. Marvellous.'];
      if (s.done) out.push('You have already completed ' + s.done + '.');
      if (s.goals.length) out.push('As for your long term goals.');
      s.goals.forEach(function (g) { out.push(g.name + ', ' + g.progress + ' percent complete' + (g.target ? ', due ' + g.target : '') + '.'); });
      return out;
    }
    return ["I do beg your pardon, I didn't quite follow. You may ask about your goals, strength, a particular exercise, body weight, workouts, deadlines, streak, water or sleep."];
  }

  // Mouth movement for a sentence: one pulse per syllable, timed in seconds.
  function visemes(text) {
    var out = [], t = 0, re = /[a-z0-9']+|[.,;:!?]/gi, m;
    while ((m = re.exec(text))) {
      if (!/[a-z0-9]/i.test(m[0])) { t += 0.22; continue; }
      (m[0].toLowerCase().match(/[aeiouy]+|[0-9]/g) || ['e']).forEach(function (v) {
        out.push({ at: t, len: 0.19, open: /[ao]/.test(v) ? 1 : /[uw]/.test(v) ? 0.5 : 0.7, index: m.index });
        t += 0.17;
      });
      t += 0.05;
    }
    return out;
  }

  if (typeof module !== 'undefined' && module.exports) { module.exports = { script: script, answer: answer, visemes: visemes }; return; }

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

  function stats() {
    var G = root.GymCore, T = root.TimelineCore, now = new Date(), t = today();
    var calendar = G.dayKey(now), goalDay = G.dayKey(Date.now() - 6 * 3600e3);
    var coach = read('po_coach_v1', {}), logs = coach.logs || {}, unit = coach.units || 'kg';
    var tasks = read('planner_tasks_v1', []), projects = read('planner_projects_v1', []);
    var days = {};
    var exercises = (coach.exercises || []).map(function (x) {
      (logs[x.id] || []).forEach(function (l) { days[G.dayKey(l.date)] = true; });
      var list = G.sessions(logs[x.id], x.bw);
      if (!list.length) return { name: x.name, sessions: 0, change: 0 };
      var text = function (l) { return x.bw ? l.reps + ' reps' : l.weight + ' ' + (unit === 'lb' ? 'pounds' : 'kilos') + ' for ' + l.reps; };
      var best = list.reduce(function (a, b) { return G.strength(b, x.bw) > G.strength(a, x.bw) ? b : a; });
      return { name: x.name, sessions: list.length, latest: text(list[list.length - 1]), best: text(best),
        change: Math.round((G.strength(list[list.length - 1], x.bw) / G.strength(list[0], x.bw) - 1) * 100) };
    });
    function within(n) { return Object.keys(days).filter(function (k) { return k > G.dayKey(Date.now() - n * 864e5) && k <= calendar; }).length; }

    var weights = read('po_coach_weights', []).slice().sort(function (a, b) { return a.dateKey.localeCompare(b.dateKey); });
    var weight = null;
    if (weights.length) {
      var latest = weights[weights.length - 1], from = G.dayKey(Date.now() - 30 * 864e5);
      var first = weights.filter(function (w) { return w.dateKey >= from; })[0];
      weight = { latest: latest.weight, unit: unit, change: first && first !== latest ? Math.round((latest.weight - first.weight) * 10) / 10 : null };
    }

    var next = '', plan = coach.days ? G.weekPlan(coach.weekPlan, coach.days) : {};
    for (var i = 1; i <= 7 && !next; i++) {
      var wd = (now.getDay() + i) % 7;
      var day = (coach.days || []).filter(function (d) { return d.id === plan[wd]; })[0];
      if (day) next = day.name + ' on ' + ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][wd];
    }

    var all = read('goals:' + goalDay, []);
    var hours = root.Routine.hours()[now.getDay()];
    return {
      open: t.tasks.map(function (x) { return x.text; }),
      done: all.filter(function (g) { return g.done; }).length,
      goals: read('planner_goals_v1', []).map(function (g) {
        return { name: g.name, target: g.target, progress: Math.round(T ? T.goalProgress(g, projects, tasks) : +g.progress || 0) };
      }),
      deadlines: tasks.filter(function (x) { return !x.done && x.deadline; })
        .sort(function (a, b) { return a.deadline.localeCompare(b.deadline); })
        .map(function (x) { return { text: x.text, date: x.deadline }; }),
      exercises: exercises, trained7: within(7), trained30: within(30), next: next, weight: weight,
      streak: (read('goal_streak_v1', {}).count) || 0,
      water: (read('po_water_v1', {}).logs || {})[calendar] || 0,
      wake: hours.wake, bed: hours.bed,
      // Names he may need when changing things. Last, as long data is cut off.
      everyday: read('daily_tasks_v1', []).map(function (x) { return { text: x.text, time: x.time }; }),
      tomorrow: read('goals:' + G.dayKey(Date.now() + 18 * 3600e3), []).map(function (x) { return x.text; }),
      events: read('planner_events_v1', []).filter(function (e) { return e.date >= calendar; })
        .sort(function (a, b) { return a.date.localeCompare(b.date); }).slice(0, 15).map(function (e) { return { title: e.title, date: e.date }; }),
      tasks: tasks.filter(function (x) { return !x.done; }).slice(0, 25).map(function (x) { return x.text; })
    };
  }

  // A fixed number of AI questions a day, safely inside Groq's free allowance.
  var LIMIT = 40, USAGE = 'ed_usage_v1';
  function used() {
    var u = read(USAGE, {});
    return u.date === new Date().toDateString() ? u.used : 0;
  }
  function remaining() { return Math.max(0, LIMIT - used()); }
  function countOne() { localStorage.setItem(USAGE, JSON.stringify({ date: new Date().toDateString(), used: used() + 1 })); }
  function leftText() { return remaining() + ' of ' + LIMIT + ' AI questions left today'; }

  // ---------- George, the downloaded voice ----------
  var GEORGE = 'dash_sync_ed_george';   // downloaded on this device
  var worker = null, jobs = {}, jobId = 0, onProgress = null, audio = null;
  // Long sentences are made a phrase at a time, so the first words come sooner.
  function phrases(line) {
    if (line.length <= 60 || FIXED.indexOf(line) !== -1) return [line];
    return (line.match(/[\s\S]+?(?:[,;:](?=\s)|$)/g) || [line]).reduce(function (out, part) {
      var last = out.length - 1;
      if (last >= 0 && out[last].length < 25) out[last] += part; else out.push(part.trim());
      return out;
    }, []);
  }
  var CLIPS = 'ed-voice-northern-v1';
  function george(text) {
    if (FIXED.indexOf(text) === -1 || !root.caches) return synthesize(text);
    var url = 'ed-clip?' + encodeURIComponent(text);
    return root.caches.open(CLIPS).then(function (store) {
      return store.match(url).then(function (hit) {
        if (hit) return hit.arrayBuffer().then(function (wav) { return { wav: wav }; });
        return synthesize(text).then(function (out) {
          return store.put(url, new Response(out.wav.slice(0))).catch(function () {}).then(function () { return out; });
        });
      });
    }).catch(function () { return synthesize(text); });
  }
  // Load the voice and save any fixed sentence not saved yet, one at a time.
  function prepare() {
    if (!localStorage.getItem(GEORGE) || !root.Worker) return;
    FIXED.reduce(function (done, line) { return done.then(function () { return george(line); }); }, synthesize(''))
      .catch(function () {});
  }
  function synthesize(text) {
    if (!worker) {
      worker = new Worker('ed-voice.js', { type: 'module' });
      worker.onmessage = function (e) {
        var m = e.data;
        if (m.progress !== undefined) { if (onProgress) onProgress(m.progress); return; }
        var job = jobs[m.id];
        delete jobs[m.id];
        if (!job) return;
        if (!m.error) { job.resolve(m); return; }
        job.reject(new Error(m.error));
        discard(m.error);   // a failed engine cannot be reused
      };
      worker.onerror = function () { discard('the voice engine did not start'); };
    }
    return new Promise(function (resolve, reject) {
      jobs[++jobId] = { resolve: resolve, reject: reject };
      worker.postMessage({ id: jobId, text: text });
    });
  }
  function discard(why) {
    Object.keys(jobs).forEach(function (k) { jobs[k].reject(new Error(why)); });
    jobs = {};
    if (worker) worker.terminate();
    worker = null;
  }
  // Must first be called from a tap, or the browser stays silent.
  function audioContext() {
    var Ctx = root.AudioContext || root.webkitAudioContext;
    if (!audio && Ctx) audio = new Ctx();
    if (audio && audio.state !== 'running') audio.resume().catch(function () {});
    return audio;
  }

  // Why the AI did not answer, in words.
  function explain(error) {
    var response = error && error.context;
    if (!response || !response.json) return Promise.resolve('I could not reach it. Please check your connection');
    return response.json().catch(function () { return {}; }).then(function (b) {
      if (response.status === 404) return 'the function named ed was not found';
      if (b.error === 'limit') return 'Groq says its allowance is used up for now';
      return b.detail || (b.error && b.error !== 'unavailable' ? b.error : 'Groq refused the request, error ' + response.status);
    });
  }

  // ---------- screen ----------
  var CSS = '#ed{position:fixed;inset:0;z-index:100001;background:radial-gradient(circle at 50% 35%,#0e1a2b,#050608 70%);color:#eee;' +
    'display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:14px;font:16px system-ui,sans-serif;' +
    'padding:calc(16px + env(safe-area-inset-top)) 16px calc(16px + env(safe-area-inset-bottom));box-sizing:border-box;overflow:auto}' +
    '#ed .ed-ring{position:relative;width:min(72vw,38vh,400px);aspect-ratio:1;flex:none;border:0;padding:0;background:none;cursor:pointer;border-radius:50%}' +
    '#ed .ed-ring::before,#ed .ed-ring::after{content:"";position:absolute;inset:-8px;border-radius:50%;border:2px solid #2fb4ff;animation:ed-pulse 3s ease-out infinite}' +
    '#ed .ed-ring::after{animation-delay:1.5s}' +
    '#ed .ed-face{position:absolute;inset:0;border-radius:50%;overflow:hidden;box-shadow:0 0 40px rgba(47,180,255,0.35)}' +
    '#ed .ed-face img,#ed .ed-face canvas{position:absolute;inset:0;width:100%;height:100%;display:block}' +
    '#ed .ed-face canvas{opacity:0}' +
    '#ed.talking .ed-ring::before,#ed.talking .ed-ring::after{animation-duration:1.1s}#ed.talking .ed-ring::after{animation-delay:.55s}' +
    '#ed .ed-name{font-weight:800;letter-spacing:.4em;color:#7fd2ff}' +
    '#ed.brief .ed-say,#ed.brief .ed-chips,#ed.brief .ed-ask,#ed.brief .ed-buttons,#ed.brief select,#ed.brief .ed-count,#ed.brief .ed-george{display:none}' +
    '#ed.brief.hint .ed-say{display:block}#ed .ed-count{font-size:12px;color:#7a8594}' +
    '#ed .ed-george{padding:8px 14px;border-radius:10px;border:1px solid #2fb4ff;background:none;color:#9fd8ff;font:13px system-ui}' +
    '#ed .ed-say{max-width:520px;min-height:3em;text-align:center;line-height:1.5}' +
    '#ed .ed-buttons{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}' +
    '#ed .ed-buttons button,#ed select{padding:10px 18px;border-radius:10px;border:1px solid #2a3442;background:#10141b;color:#eee;font:inherit}' +
    '#ed select{max-width:80vw;font-size:13px;color:#9aa}' +
    '#ed .ed-status{font:700 11px ui-monospace,Consolas,monospace;letter-spacing:.3em;color:#3dff9a;border:1px solid currentColor;border-radius:99px;padding:3px 12px}' +
    '#ed[data-state=LISTENING] .ed-status{color:#ffd166}#ed[data-state=THINKING] .ed-status{color:#c58bff}#ed[data-state=SPEAKING] .ed-status{color:#2fb4ff}' +
    '#ed[data-state=THINKING] .ed-ring::before{border-style:dashed;animation:ed-spin 2s linear infinite}' +
    '#ed .ed-log{width:min(520px,100%);flex:none;height:118px;overflow:auto;box-sizing:border-box;padding:8px 10px;text-align:left;color-scheme:dark;scrollbar-width:thin;scrollbar-color:#16364f transparent;' +
    'font:12px/1.6 ui-monospace,Consolas,monospace;color:#7fd2ff;border:1px solid #16364f;border-radius:10px;' +
    'background:repeating-linear-gradient(0deg,rgba(47,180,255,.06) 0 1px,transparent 1px 4px),rgba(4,12,22,.75)}' +
    '#ed .ed-log div{animation:ed-type .35s ease-out;white-space:pre-wrap}#ed .ed-chips{display:flex;flex-wrap:wrap;gap:8px;justify-content:center}#ed .ed-chips button{padding:7px 12px;border-radius:99px;border:1px solid #16364f;background:rgba(4,12,22,.75);color:#9fd8ff;font:12px ui-monospace,Consolas,monospace}#ed .ed-ask{display:flex;gap:8px}#ed .ed-ask input,#ed .ed-ask button{padding:10px 12px;border-radius:10px;border:1px solid #16364f;background:#0b121c;color:#eee;font:inherit}#ed .ed-ask input{width:min(320px,64vw)}#ed.brief .ed-ask,#ed.brief .ed-chips{display:none}' +
    '#ed .ed-log .ok{color:#3dff9a}#ed .ed-log .wait{color:#ffd166}#ed .ed-log .bad{color:#ff7b7b}#ed .ed-log .old{opacity:.55}' +
    '#ed.brief .ed-status,#ed.brief .ed-log,#ed.brief .ed-confirm{display:none}#ed .ed-confirm[hidden]{display:none}' +
    '#ed .ed-confirm{display:flex;gap:10px}#ed .ed-confirm button{padding:9px 18px;border-radius:10px;border:1px solid #3dff9a;background:#0b1a12;color:#3dff9a;font:700 13px system-ui}' +
    '#ed .ed-confirm button+button{border-color:#ff7b7b;background:#1d0f11;color:#ff7b7b}' +
    '@keyframes ed-spin{to{transform:rotate(360deg)}}@keyframes ed-type{from{opacity:0;transform:translateX(-8px)}to{opacity:1;transform:none}}' +
    '@keyframes ed-pulse{0%{transform:scale(1);opacity:.7}100%{transform:scale(1.14);opacity:0}}' +
    '@media (prefers-reduced-motion:reduce){#ed *,#ed *::before,#ed *::after{animation:none!important}}';

  function el(tag, props, children) {
    var node = document.createElement(tag);
    Object.assign(node, props);
    (children || []).forEach(function (c) { if (c) node.append(c); });
    return node;
  }

  var synth = root.speechSynthesis;
  // English voices, British ones first.
  function englishVoices() {
    var all = synth ? synth.getVoices().filter(function (v) { return /^en/i.test(v.lang); }) : [];
    var british = function (v) { return /^en[-_]GB/i.test(v.lang) ? 0 : 1; };
    return all.sort(function (a, b) { return british(a) - british(b); });
  }
  function bestVoice(voices) {
    var wanted = [/(ryan|thomas).*natural/i, /google uk english male/i, /^(daniel|arthur|oliver)/i, /george/i];
    var saved = localStorage.getItem(VOICE);
    var match = voices.filter(function (v) { return v.name === saved; })[0];
    for (var i = 0; !match && i < wanted.length; i++) {
      match = voices.filter(function (v) { return /^en[-_]GB/i.test(v.lang) && wanted[i].test(v.name); })[0];
    }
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

  var openPanel = null, panel = null;   // panel: what the wake word needs from it

  // ---------- calling him by name ----------
  var WAKE = 'dash_sync_ed_wake';       // per device, so not synced
  var NAME = /\b(?:hey |ok )?(?:ed|edd|eddie)\b[\s,.!?]*/i;
  var wakeRec = null, wakeAfter = 0, ready = false;
  // What was said after his name, or null if he was not called.
  function called(transcript) {
    var m = NAME.exec(transcript);
    return m ? transcript.slice(m.index + m[0].length).trim() : null;
  }
  function stopWake() {
    if (!wakeRec) return;
    var rec = wakeRec;
    wakeRec = null;
    rec.abort();
    showWake();
  }
  // His small face turns green while the microphone is open.
  function showWake() {
    var face = document.getElementById('edFace');
    if (face) face.style.borderColor = wakeRec ? '#3dff9a' : '#2fb4ff';
  }
  // Runs every second: listens whenever it should, and only then.
  function watchForName() {
    var Recognition = root.SpeechRecognition || root.webkitSpeechRecognition;
    var wanted = ready && Recognition && localStorage.getItem(WAKE) && !document.hidden && !(panel && panel.busy());
    if (!wanted) { stopWake(); return; }
    if (wakeRec || Date.now() < wakeAfter) return;
    var rec = new Recognition();
    rec.lang = 'en-GB';
    rec.continuous = true;
    rec.onresult = function (e) {
      for (var i = e.resultIndex; i < e.results.length; i++) {
        var rest = e.results[i].isFinal ? called(e.results[i][0].transcript) : null;
        if (rest === null || wakeRec !== rec) continue;
        stopWake();
        wakeAfter = Date.now() + 1500;
        if (!openPanel) show('wake');
        if (panel) panel.heard(rest);
        return;
      }
    };
    rec.onerror = function (e) {
      wakeAfter = Date.now() + 5000;
      // Refused for good: switch it off rather than ask again and again.
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') localStorage.removeItem(WAKE);
    };
    rec.onend = function () { if (wakeRec === rec) { wakeRec = null; showWake(); } };
    wakeRec = rec;
    try { rec.start(); } catch (err) { wakeRec = null; wakeAfter = Date.now() + 5000; }
    showWake();
  }

  // mode 'brief': after signing in, he starts by himself.
  // mode 'goals': his small face was tapped.
  function show(mode) {
    if (openPanel || window.self !== window.top) return;
    var run = 0, current = [], frame = 0, watch = 0, open = 0, changedSomething = false;
    var lips = [], lipStart = 0, lines = [], listening = null;
    var source = null, meter = null, wave = null, leaving = 0, drawn = 0;
    var brief = mode === 'brief';
    if (!document.getElementById('edStyle')) document.head.append(el('style', { id: 'edStyle', textContent: CSS }));
    var canvas = el('canvas', { width: 720, height: 720 });
    var still = root.matchMedia && root.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var portrait = !still && root.EdFace ? root.EdFace.create(canvas) : null;
    var blinkAt = performance.now() + 1500, talking = 0;

    var say = el('div', { className: 'ed-say' });
    say.setAttribute('aria-live', 'polite');
    var ring = el('button', { type: 'button', className: 'ed-ring', ariaLabel: 'Hear it from Ed', onclick: function () {
      if (box.classList.contains('talking')) { if (brief) close(); else { stop(); idle(); } } else speak(lines);
    } }, [
      el('span', { className: 'ed-face' }, [el('img', { src: 'ed.webp', alt: '' }), canvas])
    ]);

    var history = [], asked = 0, thinking = false, waiting = [], followUp = false;
    var acts = root.EdActions && root.EdActions.create(localStorage);
    var status = el('div', { className: 'ed-status', textContent: 'STANDBY' });
    var screen = el('div', { className: 'ed-log' });
    screen.setAttribute('aria-label', 'What Ed is doing');
    function log(line, kind) {
      screen.append(el('div', { className: kind || '', textContent: '> ' + line }));
      screen.scrollTop = screen.scrollHeight;
    }
    // A lasting record of what he changed.
    function record(verb, label) {
      var entries = read('ed_log_v1', []).concat({ at: Date.now(), verb: verb, label: label });
      localStorage.setItem('ed_log_v1', JSON.stringify(entries.slice(-40)));
    }
    function commit(steps) {
      var made = acts.commit(steps);
      made.done.forEach(function (s) { log('[' + s.verb + '] ' + s.label, 'ok'); record(s.verb, s.label); });
      if (made.done.length) {
        log('committed ' + made.done.length + ' change(s)', 'ok');
        changedSomething = true;
        undo.hidden = false;
        undo.onclick = function () {
          made.undo();
          undo.hidden = true;
          log('rolled back', 'wait');
          record('UNDO', made.done.length + ' change(s)');
          speak(['Very good. I have put that back as it was.']);
        };
      }
      return made.done.map(function (s) { return s.say; });
    }
    // Edits and removals wait here until you say so.
    function settle(yes) {
      var steps = waiting;
      waiting = [];
      confirmBar.hidden = true;
      if (!steps.length) return;
      if (!yes) { log('cancelled, nothing changed', 'wait'); speak(['Of course. I have left everything as it was.']); return; }
      var lines = commit(steps);
      speak(lines.length ? lines : ['I am afraid there was nothing left to change.']);
    }
    var confirmBar = el('div', { className: 'ed-confirm', hidden: true }, [
      el('button', { type: 'button', textContent: 'Confirm', onclick: function () { settle(true); } }),
      el('button', { type: 'button', textContent: 'Cancel', onclick: function () { settle(false); } })
    ]);
    var undo = el('button', { type: 'button', className: 'ed-george', textContent: 'Undo that', hidden: true });
    // Typed and spoken questions go to the AI (see supabase/functions/ed). If it
    // cannot be reached, Ed answers from the figures by keyword as before.
    function ask(question) {
      question = question.trim();
      if (!question) return;
      log(question);
      if (waiting.length && /^(confirm|yes|commit|do it|go ahead)\b/i.test(question)) { settle(true); return; }
      if (waiting.length && /^(cancel|no|stop|do not|don't)\b/i.test(question)) { settle(false); return; }
      if (waiting.length) { waiting = []; confirmBar.hidden = true; log('earlier changes dropped', 'wait'); }
      var data = stats(), turn = ++asked, sync = root.dashSync;
      if (!sync) { speak(answer(question, data)); return; }
      if (!remaining()) {
        speak(['I have answered all ' + LIMIT + ' of my questions for today, so I shall reply from your figures until midnight.']
          .concat(answer(question, data)));
        return;
      }
      // Sound must be unlocked during the tap. George would spend seconds preparing
      // a holding phrase and delay the answer behind it, so it is only shown.
      if (localStorage.getItem(GEORGE) && root.Worker) { stop(); audioContext(); say.textContent = 'One moment, please.'; }
      else speak(['One moment, please.']);
      data.now = new Date().toString().slice(0, 21);
      thinking = true;
      var sent = performance.now();
      log('uplink open, processing...', 'wait');
      var timeout = new Promise(function (resolve) { setTimeout(resolve, 15000, {}); });
      Promise.race([sync.client.functions.invoke('ed', { body: { question: question, data: data, history: history } }), timeout])
        .catch(function () { return {}; })
        .then(function (res) {
          if (turn !== asked || openPanel !== box) return;
          thinking = false;
          var text = res.data && res.data.answer;
          log(text ? 'reply in ' + ((performance.now() - sent) / 1000).toFixed(1) + ' s' : 'no reply', text ? 'ok' : 'bad');
          if (!text) {
            explain(res.error).then(function (why) {
              if (turn !== asked || openPanel !== box) return;
              speak(['I could not use my A I, because ' + why + '. From your figures.'].concat(answer(question, data)));
            });
            return;
          }
          countOne();
          counter.textContent = leftText();
          var found = acts ? acts.prepare(res.data.actions) : { steps: [], missed: [] };
          var said = commit(found.steps.filter(function (s) { return !s.risky; }));
          waiting = found.steps.filter(function (s) { return s.risky; });
          waiting.forEach(function (s) { log('[' + s.verb + '?] ' + s.label, 'wait'); });
          found.missed.forEach(function (m) { log('no match for ' + m, 'bad'); });
          if (said.length) text += ' ' + said.join(' ');
          if (found.missed.length) text += ' I am afraid I could not find ' + found.missed.length + ' of those items.';
          if (waiting.length) {
            confirmBar.hidden = false;
            text += ' Shall I commit ' + (waiting.length === 1 ? 'that change' : 'those ' + waiting.length + ' changes') + '? Say confirm, or cancel.';
          }
          history = history.concat({ role: 'user', content: question }, { role: 'assistant', content: text }).slice(-6);
          // One caption per sentence, without breaking numbers such as 2.5.
          speak((text.match(/[\s\S]+?(?:[.!?]+(?=\s|$)|$)/g) || [text]).map(function (x) { return x.trim(); })
            .concat('That leaves ' + count(remaining(), 'question') + ' for today.'));
        });
    }
    var field = el('input', { type: 'text', placeholder: 'Ask me anything', ariaLabel: 'Ask Ed', enterKeyHint: 'send' });
    field.onkeydown = function (e) { if (e.key === 'Enter') { ask(field.value); field.value = ''; } };
    var Recognition = root.SpeechRecognition || root.webkitSpeechRecognition;
    var mic = Recognition && el('button', { type: 'button', textContent: '🎤', ariaLabel: 'Ask aloud', onclick: listen });
    var WHY = {
      'not-allowed': 'the microphone is blocked. Allow it for this site in your browser settings',
      'service-not-allowed': 'speech recognition is switched off on this device. On an iPhone, turn on Siri and Dictation, and open the dashboard in Safari',
      'audio-capture': 'I cannot find a microphone',
      'no-speech': 'I heard nothing',
      network: 'your browser could not reach its speech service'
    };
    function listen() {
      if (listening) { listening.stop(); return; }   // second tap: done talking
      stop(); idle();
      var wasOpen = !!wakeRec;
      stopWake();
      var rec = new Recognition(), heard = '', sent = false, problem = '', timer = 0;
      // Stops after a silence. Some browsers never report the end, so it is forced.
      function wait(ms) {
        clearTimeout(timer);
        timer = setTimeout(function () {
          rec.stop();
          timer = setTimeout(function () { problem = problem || (heard ? '' : 'no-speech'); rec.onend(); rec.abort(); }, 1500);
        }, ms);
      }
      function send() { if (!sent && heard) { sent = true; ask(heard); } }
      listening = rec;
      rec.lang = 'en-GB';
      rec.interimResults = true;
      rec.onresult = function (e) {
        heard = Array.prototype.map.call(e.results, function (x) { return x[0].transcript; }).join(' ');
        field.value = heard;
        wait(2000);
        if (e.results[e.results.length - 1].isFinal) { rec.stop(); send(); }
      };
      rec.onerror = function (e) { problem = e.error; };
      rec.onend = function () {
        clearTimeout(timer);
        if (listening !== rec) return;
        listening = null;
        mic.textContent = '🎤';
        if (openPanel !== box) return;
        send();
        if (!sent) {
          box.classList.add('hint');
          say.textContent = 'My apologies, ' + (WHY[problem] || 'I did not catch that' + (problem ? ' (' + problem + ')' : '')) +
            '. You can also use the microphone on your keyboard.';
        }
      };
      mic.textContent = '⏹';
      say.textContent = 'I am listening. Tap the square when you have finished.';
      audioContext();   // the tap lets him answer aloud
      wait(9000);
      log('microphone open', 'wait');
      // The other listener needs a moment to let the microphone go.
      setTimeout(function () {
        if (listening !== rec) return;
        try { rec.start(); } catch (err) { problem = err.name; rec.onend(); }
      }, wasOpen ? 300 : 0);
    }
    var wakeButton = el('button', { type: 'button', className: 'ed-george' });
    function labelWake() {
      wakeButton.textContent = localStorage.getItem(WAKE) ? 'Calling me "Ed": on' : 'Let me answer when you say "Ed"';
    }
    wakeButton.onclick = function () {
      if (localStorage.getItem(WAKE)) { localStorage.removeItem(WAKE); stopWake(); log('wake word off'); }
      else {
        localStorage.setItem(WAKE, '1');
        audioContext();
        log('wake word on. Your browser speech service hears the microphone while this tab is in view.', 'wait');
      }
      labelWake();
    };
    labelWake();
    var chips = el('div', { className: 'ed-chips' }, ['My goals', 'My strength', 'Workouts', 'Body weight', 'Streak'].map(function (label) {
      // Shortcuts read the figures directly, without using the AI allowance.
      return el('button', { type: 'button', textContent: label, onclick: function () { asked++; speak(answer(label, stats())); } });
    }));

    var voiceSelect = el('select', { ariaLabel: "Ed's voice", onchange: function () {
      localStorage.setItem(VOICE, this.value);
      speak(lines);
    } });
    function fillVoices() {
      var voices = englishVoices(), best = bestVoice(voices);
      voiceSelect.replaceChildren.apply(voiceSelect, voices.map(function (v) { return el('option', { value: v.name, textContent: v.name }); }));
      if (best) voiceSelect.value = best.name;
      voiceSelect.hidden = !voices.length || !!localStorage.getItem(GEORGE);
    }

    var skip = el('button', { type: 'button', onclick: close });
    var counter = el('div', { className: 'ed-count', textContent: leftText() });
    var useGeorge = el('button', { type: 'button', className: 'ed-george' });
    function labelGeorge() {
      useGeorge.textContent = localStorage.getItem(GEORGE) ? "Use the device's voice instead" : "Download George's British voice (about 90 MB)";
      voiceSelect.hidden = !!localStorage.getItem(GEORGE) || !voiceSelect.options.length;
    }
    useGeorge.onclick = function () {
      stop();
      if (localStorage.getItem(GEORGE)) {
        localStorage.removeItem(GEORGE);
        labelGeorge();
        speak(['Very well. I shall use the voice of this device.']);
        return;
      }
      audioContext();
      useGeorge.disabled = true;
      useGeorge.textContent = 'Downloading… keep this open';
      onProgress = function (p) { useGeorge.textContent = 'Downloading… ' + p + '%'; };
      george('').then(function () {
        localStorage.setItem(GEORGE, '1');
        if (openPanel === box) speak(['Splendid. This is my new voice. I do hope you like it.']);
      }, function (e) {
        say.textContent = 'My apologies, the voice could not be downloaded on this device. The reason given: ' + String(e.message).slice(0, 140);
      }).then(function () { onProgress = null; useGeorge.disabled = false; labelGeorge(); });
    };
    labelGeorge();
    var box = el('div', { id: 'ed' }, [ring, el('div', { className: 'ed-name', textContent: 'ED' }), status, say,
      confirmBar, undo, screen, counter, chips, el('div', { className: 'ed-ask' }, [field, mic]),
      el('div', { className: 'ed-buttons' }, [skip]), Recognition && wakeButton, useGeorge, voiceSelect]);
    if (brief) {
      box.className = 'brief';
      // Skip: tap anywhere around him.
      box.onclick = function (e) { if (e.target === box) close(); };
    }
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Ed');

    // Jaw follows the voice; eyelids close every few seconds.
    function animate() {
      var t = (performance.now() - lipStart) / 1000, target = 0;
      if (box.classList.contains('talking')) lips.forEach(function (p) {
        if (t > p.at && t < p.at + p.len) target = Math.max(target, p.open * Math.sin(Math.PI * (t - p.at) / p.len));
      });
      if (source && meter) {
        meter.getByteTimeDomainData(wave);
        var sum = 0;
        for (var i = 0; i < wave.length; i++) sum += Math.pow((wave[i] - 128) / 128, 2);
        target = Math.min(1, Math.sqrt(sum / wave.length) * 6);
      }
      var state = listening ? 'LISTENING' : thinking ? 'THINKING' : box.classList.contains('talking') ? 'SPEAKING' : 'STANDBY';
      if (box.dataset.state !== state) { box.dataset.state = state; status.textContent = state; }
      open += (target - open) * 0.4;
      talking += ((box.classList.contains('talking') ? 1 : 0) - talking) * 0.06;
      var now = performance.now(), since = (now - blinkAt) / 170, shut = 0;
      if (since >= 1) blinkAt = now + 2200 + Math.random() * 3800;
      else if (since > 0) shut = Math.sin(Math.PI * since);
      box.style.setProperty('--open', open.toFixed(3));
      // Fewer frames while his voice is being made, which needs the processor.
      if (portrait && now - drawn >= (Object.keys(jobs).length ? 66 : 30)) {
        drawn = now;
        portrait.draw({ t: now / 1000, open: open, blink: shut, talk: talking });
      }
      frame = requestAnimationFrame(animate);
    }

    // After being called by name he listens for what you say next.
    function idle() { skip.textContent = 'Close'; say.textContent = 'Tap me to hear it again, or ask me anything.'; }
    function stop() {
      run++;
      clearTimeout(watch);
      clearTimeout(leaving);
      box.classList.remove('talking');
      if (source) { source.onended = null; source.stop(); source = null; }
      if (synth) synth.cancel();
    }
    // After the last sentence: the welcome screen leaves by itself.
    function finished() {
      box.classList.remove('talking');
      chirp(false);
      if (followUp && mic) { followUp = false; listen(); return; }
      if (brief) leaving = setTimeout(close, 1500); else idle();
    }
    function blocked() {
      stop();
      box.classList.add('hint');
      skip.textContent = 'Skip';
      say.textContent = 'Kindly tap me and I shall begin.';
    }

    // George: each sentence is made while the one before it is playing.
    function speakGeorge(auto) {
      var mine = run, ctx = audioContext();
      if (!ctx || (auto && ctx.state !== 'running' && !ctx.resume)) { blocked(); return; }
      var made = [], retried = false;
      var parts = lines.reduce(function (all, line) { return all.concat(phrases(line)); }, []);
      function make(i) { if (i < parts.length && !made[i]) made[i] = george(parts[i]); return made[i]; }
      // He keeps to his own voice: one fresh try, and after that the words alone.
      function failed(i) {
        if (mine !== run) return;
        if (!retried) {
          retried = true;
          made = [];
          // Saved audio might be the fault.
          Promise.resolve(root.caches && root.caches.delete(CLIPS)).catch(function () {}).then(function () { play(i); });
          return;
        }
        stop();
        box.classList.add('hint');
        skip.textContent = 'Close';
        say.textContent = 'My apologies, my voice is unavailable just now. ' + lines.join(' ');
      }
      say.textContent = brief ? '' : 'One moment, please.';
      function play(i) {
        if (mine !== run) return;
        // The words appear at once; his voice follows when it is ready.
        if (!brief) say.textContent = parts[i];
        // Decoding empties the data it is given, so it gets a copy.
        make(i).then(function (out) { return ctx.decodeAudioData(out.wav.slice(0)); }).then(function (buffer) {
          if (mine !== run) return;
          if (ctx.state !== 'running') { blocked(); return; }
          source = ctx.createBufferSource();
          source.buffer = buffer;
          meter = ctx.createAnalyser();
          meter.fftSize = 512;
          wave = new Uint8Array(meter.fftSize);
          source.connect(meter);
          meter.connect(ctx.destination);
          // A very short echo gives him a faint metallic edge.
          var delay = ctx.createDelay(), mix = ctx.createGain();
          delay.delayTime.value = 0.007;
          mix.gain.value = 0.28;
          meter.connect(delay); delay.connect(mix); mix.connect(ctx.destination);
          say.textContent = parts[i];
          box.classList.add('talking');
          source.onended = function () {
            source = null;
            if (i + 1 < parts.length) play(i + 1); else finished();
          };
          source.start();
          var next = make(i + 1);
          if (next) next.catch(function () {});
        }, function () { failed(i); });
      }
      play(0);
    }
    function close() {
      stop();
      if (listening) { var rec = listening; listening = null; rec.abort(); }
      cancelAnimationFrame(frame);
      if (portrait) portrait.destroy();
      if (changedSomething) location.reload(); else if (brief) prepare();
      sessionStorage.removeItem(PENDING);
      document.removeEventListener('keydown', onKey);
      if (synth) synth.removeEventListener('voiceschanged', fillVoices);
      box.remove();
      openPanel = null;
      panel = null;
    }
    function onKey(e) { if (e.key === 'Escape') close(); }

    // `auto` means nobody tapped, which some browsers refuse to voice.
    function speak(text, auto) {
      stop();
      lines = text;
      skip.textContent = 'Skip';
      box.classList.remove('hint');
      if (localStorage.getItem(GEORGE) && root.Worker) {
        if (!auto) chirp(true);
        speakGeorge(auto);
        return;
      }
      if (!synth) { box.classList.add('hint'); say.textContent = lines.join(' '); skip.textContent = 'Close'; return; }
      var mine = run, voice = bestVoice(englishVoices()), started = false;
      function failed() {
        if (mine !== run) return;
        if (auto) { blocked(); return; }
        stop();
        box.classList.add('hint');
        skip.textContent = 'Close';
        say.textContent = "My apologies, I can't use my voice here. " + lines.join(' ');
      }
      say.textContent = '';
      chirp(true);
      current = lines.map(function (line, i) {
        var u = new SpeechSynthesisUtterance(line), pulses = visemes(line);
        if (voice) { u.voice = voice; u.lang = voice.lang; } else u.lang = 'en-GB';
        u.pitch = 0.85;
        u.rate = 0.98;
        u.onstart = function () {
          if (mine !== run) return;
          started = true;
          say.textContent = line;
          lips = pulses;
          lipStart = performance.now();
          box.classList.add('talking');
        };
        // Where the browser reports words, keep the mouth in step with them.
        u.onboundary = function (e) {
          var p = pulses.filter(function (x) { return x.index >= e.charIndex; })[0];
          if (p && mine === run) lipStart = performance.now() - p.at * 1000;
        };
        u.onerror = failed;
        u.onend = function () {
          if (mine !== run || i !== lines.length - 1) return;
          finished();
        };
        return u;
      });
      current.forEach(function (u) { synth.speak(u); });
      watch = setTimeout(function () { if (!started) failed(); }, 4000);
    }

    openPanel = box;
    document.addEventListener('keydown', onKey);
    if (synth) synth.addEventListener('voiceschanged', fillVoices);
    fillVoices();
    document.body.append(box);
    animate();

    // While he is busy the name is not listened for, so he cannot call himself.
    panel = {
      busy: function () { return brief || !!listening || thinking || box.classList.contains('talking'); },
      heard: function (words) {
        log('wake word detected', 'ok');
        if (words) { ask(words); return; }
        followUp = true;
        speak([SERVICE]);
      }
    };
    if (!brief) {
      read('ed_log_v1', []).slice(-3).forEach(function (l) { log('earlier [' + l.verb + '] ' + l.label, 'old'); });
      log('systems online. ' + stats().open.length + ' task(s) open today.', 'ok');
    }

    if (mode === 'brief') {
      lines = script(today());
      skip.textContent = 'Skip';
      say.textContent = 'One moment, please.';
      // Voices can arrive a moment after the page does.
      var mine = run;
      setTimeout(function () { if (mine === run && openPanel === box) speak(lines, true); }, localStorage.getItem(GEORGE) ? 0 : 600);
    } else if (mode !== 'wake') {
      speak(answer('my goals', stats()).concat('You may ask me ' + LIMIT + ' questions a day, and ' + remaining() + ' remain today.'));
    }
  }

  // His small face, at the left of the top bar.
  function addFace() {
    if (window.self !== window.top || document.getElementById('edFace')) return;
    var bar = document.querySelector('.topbar');
    var face = el('button', { type: 'button', id: 'edFace', ariaLabel: 'Talk to Ed', title: 'Talk to Ed', onclick: function () { show('goals'); } },
      [el('img', { src: 'ed.webp', alt: '' })]);
    face.style.cssText = 'width:42px;height:42px;flex:none;border-radius:50%;overflow:hidden;padding:0;cursor:pointer;' +
      'border:2px solid #2fb4ff;background:#07090d;box-shadow:0 0 12px rgba(47,180,255,0.45);';
    face.firstChild.style.cssText = 'width:100%;height:100%;display:block;transform:scale(1.9);transform-origin:54% 45%';
    if (bar) { face.style.marginRight = 'auto'; bar.prepend(face); }
    else {
      face.style.cssText += 'position:fixed;z-index:9999;right:12px;top:calc(10px + env(safe-area-inset-top))';
      document.body.append(face);
    }
  }

  // Timeline's progress rules, so his figures match that page.
  function loadRules() {
    ['planner.js', 'timeline-core.js', 'ed-face.js', 'ed-actions.js'].forEach(function (src) {
      if (document.querySelector('script[src="' + src + '"]')) return;
      var tag = el('script', { src: src });
      tag.async = false;
      document.head.append(tag);
    });
  }

  root.Ed = { show: show, script: script, answer: answer };
  setInterval(watchForName, 1000);
  // A first tap anywhere lets him speak when he is later called by name.
  document.addEventListener('pointerdown', function () { if (localStorage.getItem(WAKE)) audioContext(); }, { once: true });
  window.addEventListener('dash-ready', function () {
    ready = true;
    addFace();
    if (sessionStorage.getItem(PENDING)) show('brief');
    // Warm George up early. After sign-in this waits until his welcome is over.
    else if (window.self === window.top) prepare();
  });
  window.addEventListener('pagehide', function () { stopWake(); if (synth) synth.cancel(); });

  document.addEventListener('DOMContentLoaded', function () {
    if (window.self !== window.top) return;
    addFace();
    loadRules();
  });
})(this);
