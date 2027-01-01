// Ed's console: how he looks. Brass frames and typewriter text for the old
// school, holographic rings for the new. What he does is decided in ed.js.
(function (root) {
  'use strict';

  var CSS =
    '#ed{--cy:#52e0ff;--br:#d2a95a;--ink:#dcecf5;--dim:#6f8698;--ok:#5dffb0;--bad:#ff7b72;position:fixed;inset:0;z-index:100001;overflow:auto;overscroll-behavior:contain;' +
      'color:var(--ink);font:15px/1.45 Bahnschrift,"DIN Alternate","Roboto Condensed",system-ui,sans-serif;color-scheme:dark;box-sizing:border-box;' +
      'background:radial-gradient(ellipse at 50% 28%,#0d2236 0,#060b13 52%,#020305 100%)}' +
    '#ed *{box-sizing:border-box}#ed [hidden]{display:none!important}' +
    // Faint grid, CRT lines and one slow sweep.
    '#ed::before{content:"";position:fixed;inset:0;pointer-events:none;z-index:5;background:repeating-linear-gradient(0deg,rgba(0,0,0,.22) 0 1px,transparent 1px 3px)}' +
    '#ed::after{content:"";position:fixed;left:0;right:0;top:-20vh;height:18vh;pointer-events:none;z-index:5;background:linear-gradient(transparent,rgba(82,224,255,.07),transparent);animation:ed-sweep 7s linear infinite}' +
    '#ed .ed-grid{display:grid;gap:14px;max-width:1280px;margin:0 auto;padding:calc(12px + env(safe-area-inset-top)) 14px 0;grid-template-columns:minmax(0,1fr);' +
      'grid-template-areas:"head" "core" "today" "next" "train" "vitals" "log" "setup" "dock";' +
      'background-image:linear-gradient(rgba(82,224,255,.045) 1px,transparent 1px),linear-gradient(90deg,rgba(82,224,255,.045) 1px,transparent 1px);background-size:44px 44px}' +
    '@media(min-width:960px){#ed .ed-grid{grid-template-columns:minmax(0,1fr) minmax(380px,460px) minmax(0,1fr);' +
      'grid-template-areas:"head head head" "today core train" "next core vitals" "log log setup" "dock dock dock";align-items:start}}' +
    // Header
    '#ed .ed-head{grid-area:head;display:flex;flex-wrap:wrap;align-items:center;gap:10px 18px;padding:10px 4px;border-top:1px solid var(--br);border-bottom:3px double var(--br)}' +
    '#ed .ed-name{font-weight:700;font-size:24px;letter-spacing:.55em;color:var(--br);text-shadow:0 0 14px rgba(210,169,90,.5)}' +
    '#ed .ed-clock{font:14px "Courier New",Courier,monospace;color:var(--cy);letter-spacing:.08em}' +
    '#ed .ed-nav{display:flex;flex-wrap:wrap;gap:6px;margin-left:auto}' +
    '#ed .ed-nav a{color:var(--ink);text-decoration:none;font-size:12px;letter-spacing:.14em;text-transform:uppercase;padding:7px 10px;border:1px solid #1c3b55;background:rgba(8,20,32,.7)}' +
    '#ed .ed-nav a:hover,#ed .ed-nav a:focus-visible{border-color:var(--cy);color:var(--cy)}' +
    '@media(max-width:700px){#ed .ed-nav{order:3;width:100%;margin:0}#ed .ed-nav a{flex:1;text-align:center;padding:7px 4px;letter-spacing:.06em}#ed .ed-head .ed-buttons{margin-left:auto}}' +
    // Panels, with cut corners and brass ticks
    '#ed .ed-panel{position:relative;padding:14px 16px 16px;background:linear-gradient(160deg,rgba(13,34,52,.82),rgba(4,10,18,.88));border:1px solid #1c3b55;' +
      'clip-path:polygon(14px 0,100% 0,100% calc(100% - 14px),calc(100% - 14px) 100%,0 100%,0 14px);animation:ed-boot .6s cubic-bezier(.2,.8,.2,1) both}' +
    '#ed .ed-panel::before,#ed .ed-panel::after{content:"";position:absolute;width:26px;height:26px;border:2px solid var(--br);pointer-events:none}' +
    '#ed .ed-panel::before{top:4px;right:4px;border-width:2px 2px 0 0}#ed .ed-panel::after{left:4px;bottom:4px;border-width:0 0 2px 2px}' +
    '#ed h2{margin:0 0 10px;font-size:12px;font-weight:700;letter-spacing:.34em;text-transform:uppercase;color:var(--br);display:flex;justify-content:space-between;gap:8px;border-bottom:1px solid rgba(210,169,90,.35);padding-bottom:7px}' +
    '#ed h2 span{color:var(--dim);letter-spacing:.1em}' +
    '#ed ul{list-style:none;margin:0;padding:0}#ed li{display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px dashed rgba(82,224,255,.14)}' +
    '#ed li b{flex:1;font-weight:400;min-width:0;overflow-wrap:anywhere}#ed li i{font:12px "Courier New",Courier,monospace;font-style:normal;color:var(--cy);white-space:nowrap}' +
    '#ed li.done b{color:var(--dim);text-decoration:line-through}#ed li.late i{color:var(--bad)}' +
    '#ed .ed-box,#ed .ed-x{flex:none;width:28px;height:28px;padding:0;background:none;cursor:pointer;font:16px system-ui;line-height:1}' +
    '#ed .ed-box{border:1px solid var(--cy);color:var(--ok)}#ed .ed-x{border:1px solid transparent;color:var(--dim)}#ed .ed-x:hover,#ed .ed-x:focus-visible{border-color:var(--bad);color:var(--bad)}' +
    '#ed .ed-empty{color:var(--dim);margin:4px 0}#ed .ed-row{display:flex;gap:8px;margin-top:10px}' +
    '#ed input,#ed select{min-width:0;padding:10px 12px;background:#06111d;border:1px solid #1c3b55;color:var(--ink);font:inherit;border-radius:0}' +
    '#ed input:focus,#ed select:focus{outline:1px solid var(--cy)}#ed .ed-row input{flex:1}' +
    '#ed button{font-family:inherit;color:var(--ink);cursor:pointer}' +
    '#ed .ed-small,#ed .ed-george,#ed .ed-buttons button{padding:9px 14px;background:#0a1a29;border:1px solid #2a5273;font-size:12px;letter-spacing:.12em;text-transform:uppercase}' +
    '#ed .ed-small:hover,#ed .ed-george:hover,#ed .ed-buttons button:hover{border-color:var(--cy);color:var(--cy)}' +
    '#ed .ed-stat{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}#ed .ed-stat div{border:1px solid #17324a;padding:8px 10px}' +
    '#ed .ed-stat small{display:block;color:var(--dim);font-size:10px;letter-spacing:.2em;text-transform:uppercase}' +
    '#ed .ed-stat strong{font:700 22px "Courier New",Courier,monospace;color:var(--cy)}' +
    '#ed .ed-bar{height:5px;background:#0c2030;margin:3px 0 8px}#ed .ed-bar u{display:block;height:100%;background:linear-gradient(90deg,var(--br),var(--cy));animation:ed-fill 1s ease-out both}' +
    '#ed .ed-big{font-size:20px;letter-spacing:.14em;text-transform:uppercase;color:var(--br);margin:0 0 6px}' +
    // The core: rings around his face
    '#ed .ed-core{grid-area:core;display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center}' +
    '#ed .ed-stage{position:relative;width:min(100%,460px,62vh);aspect-ratio:1;flex:none}' +
    '#ed .ed-rings{position:absolute;inset:0;width:100%;height:100%;display:block}' +
    '#ed .ed-ring{position:absolute;inset:19%;border:0;padding:0;background:none;border-radius:50%}' +
    '#ed .ed-face{position:absolute;inset:0;border-radius:50%;overflow:hidden;box-shadow:0 0 0 2px var(--br),0 0 46px rgba(82,224,255,.45)}' +
    '#ed .ed-face img,#ed .ed-face canvas{position:absolute;inset:0;width:100%;height:100%;display:block}#ed .ed-face canvas{opacity:0}' +
    '#ed .ed-states{display:flex;flex-wrap:wrap;justify-content:center;gap:4px}#ed .ed-states span{font-size:10px;letter-spacing:.22em;padding:4px 10px;border:1px solid #17324a;color:var(--dim);transition:.25s}' +
    '#ed[data-state=STANDBY] [data-s=STANDBY]{color:var(--ok);border-color:var(--ok);box-shadow:0 0 10px rgba(93,255,176,.35)}' +
    '#ed[data-state=LISTENING] [data-s=LISTENING]{color:#ffd166;border-color:#ffd166;box-shadow:0 0 10px rgba(255,209,102,.4)}' +
    '#ed[data-state=THINKING] [data-s=THINKING]{color:#c99bff;border-color:#c99bff;box-shadow:0 0 10px rgba(201,155,255,.4)}' +
    '#ed[data-state=SPEAKING] [data-s=SPEAKING]{color:var(--cy);border-color:var(--cy);box-shadow:0 0 10px rgba(82,224,255,.45)}' +
    '#ed .ed-status{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}' +
    '#ed .ed-say{min-height:3em;max-width:520px;font-size:19px;line-height:1.5;text-shadow:0 0 12px rgba(82,224,255,.45)}' +
    '#ed .ed-confirm{display:flex;gap:10px}#ed .ed-confirm button{padding:12px 24px;border:1px solid var(--ok);background:#0a2016;color:var(--ok);font-weight:700;letter-spacing:.18em;text-transform:uppercase;animation:ed-glow 1.4s ease-in-out infinite}' +
    '#ed .ed-confirm button+button{border-color:var(--bad);background:#220e0f;color:var(--bad);animation:none}' +
    // Console
    '#ed .ed-console{grid-area:log}#ed .ed-log{height:150px;overflow:auto;text-align:left;font:13px/1.65 "Courier New",Courier,monospace;color:var(--cy);scrollbar-width:thin;scrollbar-color:#1c3b55 transparent}' +
    '#ed .ed-log div{animation:ed-type .35s ease-out;white-space:pre-wrap}#ed .ed-log .ok{color:var(--ok)}#ed .ed-log .wait{color:#ffd166}#ed .ed-log .bad{color:var(--bad)}#ed .ed-log .old{opacity:.5}' +
    '#ed .ed-setup{grid-area:setup;display:flex;flex-direction:column;gap:8px;align-items:stretch}#ed .ed-count{font-size:12px;color:var(--dim)}' +
    // The dock: always within reach
    '#ed .ed-dock{grid-area:dock;position:sticky;bottom:0;z-index:4;display:flex;flex-direction:column;align-items:center;gap:8px;margin:0 -14px;padding:10px 14px calc(12px + env(safe-area-inset-bottom));' +
      'background:linear-gradient(transparent,#03060a 22%);}' +
    '#ed .ed-chips{display:flex;gap:6px;max-width:100%;overflow-x:auto}#ed .ed-chips button{white-space:nowrap;padding:6px 12px;border:1px solid #1c3b55;background:#07131f;color:#a8dcf5;font:12px "Courier New",Courier,monospace}' +
    '#ed .ed-ask{display:flex;gap:8px;width:min(760px,100%)}#ed .ed-ask input{flex:1;border-color:var(--br);font-size:16px}' +
    '#ed .ed-ask button{flex:none;width:56px;height:52px;border-radius:50%;border:2px solid var(--cy);background:radial-gradient(#123a55,#06111d);font-size:22px;box-shadow:0 0 18px rgba(82,224,255,.45)}' +
    '#ed[data-state=LISTENING] .ed-ask button{border-color:#ffd166;animation:ed-glow .9s ease-in-out infinite}' +
    // After signing in: only him and his name.
    '#ed.brief{display:flex;flex-direction:column;align-items:center;justify-content:safe center;gap:14px;padding:16px}' +
    '#ed.brief .ed-stage{width:min(92vw,66vh,520px)}#ed.brief .ed-say{display:none}#ed.brief.hint .ed-say{display:block;text-align:center}' +
    '@keyframes ed-sweep{to{transform:translateY(140vh)}}@keyframes ed-boot{from{opacity:0;transform:translateY(16px) scale(.97);filter:brightness(2.4)}to{opacity:1;transform:none;filter:none}}' +
    '@keyframes ed-fill{from{width:0}}@keyframes ed-glow{50%{box-shadow:0 0 22px currentColor}}@keyframes ed-type{from{opacity:0;transform:translateX(-8px)}to{opacity:1;transform:none}}' +
    '@media (prefers-reduced-motion:reduce){#ed *,#ed *::before,#ed *::after,#ed::after{animation:none!important}}';

  var PAGES = [['index.html', 'Main'], ['gym.html', 'Fitness'], ['health.html', 'Health'], ['timeline.html', 'Timeline'], ['finance.html', 'Finance']];
  var TAU = Math.PI * 2;

  function el(tag, props, children) {
    var node = document.createElement(tag);
    Object.assign(node, props);
    (children || []).forEach(function (c) { if (c) node.append(c); });
    return node;
  }

  // The rings. `level` is how loud he is, 0 to 1.
  function rings(canvas) {
    var g = canvas.getContext('2d'), size = canvas.width, mid = size / 2, energy = 0;
    var COLOUR = { STANDBY: '82,224,255', LISTENING: '255,209,102', THINKING: '201,155,255', SPEAKING: '82,224,255' };
    function arc(radius, from, length, width, colour) {
      g.beginPath();
      g.arc(0, 0, radius, from, from + length);
      g.lineWidth = width;
      g.strokeStyle = colour;
      g.stroke();
    }
    return {
      draw: function (t, level, state) {
        var c = COLOUR[state] || COLOUR.STANDBY, fast = state === 'THINKING' ? 3.5 : 1, i;
        var wave = state === 'SPEAKING' ? level : state === 'LISTENING' ? 0.35 + 0.25 * Math.sin(t * 9) : state === 'THINKING' ? 0.25 : 0.06;
        energy += (wave - energy) * 0.3;
        g.clearRect(0, 0, size, size);
        g.save();
        g.translate(mid, mid);
        g.scale(size / 800, size / 800);
        g.globalCompositeOperation = 'lighter';

        // Voice bars, just outside his face.
        for (i = 0; i < 120; i++) {
          var a = i / 120 * TAU, n = Math.abs(Math.sin(i * 0.53 + t * 5.1) * Math.sin(i * 0.21 - t * 3.3));
          var inner = 256, outer = inner + 7 + n * energy * 66;
          g.beginPath();
          g.moveTo(Math.cos(a) * inner, Math.sin(a) * inner);
          g.lineTo(Math.cos(a) * outer, Math.sin(a) * outer);
          g.lineWidth = 3;
          g.strokeStyle = 'rgba(' + c + ',' + (0.35 + n * 0.5) + ')';
          g.stroke();
        }
        // A brass dial, like an old instrument.
        g.save();
        g.rotate(t * 0.05 * fast);
        for (i = 0; i < 180; i++) {
          var long = i % 15 === 0, b = i / 180 * TAU;
          g.beginPath();
          g.moveTo(Math.cos(b) * (long ? 326 : 334), Math.sin(b) * (long ? 326 : 334));
          g.lineTo(Math.cos(b) * 343, Math.sin(b) * 343);
          g.lineWidth = long ? 3 : 1.2;
          g.strokeStyle = 'rgba(210,169,90,' + (long ? 0.95 : 0.5) + ')';
          g.stroke();
        }
        g.restore();
        arc(348, 0, TAU, 1.5, 'rgba(210,169,90,0.45)');
        // Segmented rings turning against each other.
        for (i = 0; i < 3; i++) arc(362, t * 0.5 * fast + i * TAU / 3, 1.25, 6, 'rgba(' + c + ',0.85)');
        for (i = 0; i < 4; i++) arc(376, -t * 0.32 * fast + i * TAU / 4, 0.62, 2.5, 'rgba(210,169,90,0.9)');
        for (i = 0; i < 2; i++) arc(390, t * 0.18 * fast + i * Math.PI, 2.1, 1.2, 'rgba(' + c + ',0.45)');
        arc(310, -t * 0.9 * fast, 0.9, 2, 'rgba(' + c + ',0.7)');
        arc(310, -t * 0.9 * fast + Math.PI, 0.9, 2, 'rgba(' + c + ',0.7)');
        // Two orbits with a bright point on each.
        [[0.42, 0.22, '210,169,90'], [-0.55, -0.31, c]].forEach(function (o) {
          g.save();
          g.rotate(o[0] + Math.sin(t * 0.2) * 0.12);
          g.beginPath();
          g.ellipse(0, 0, 385, 118, 0, 0, TAU);
          g.lineWidth = 1.4;
          g.strokeStyle = 'rgba(' + o[2] + ',0.33)';
          g.stroke();
          var p = t * o[1] * 4 * fast;
          g.beginPath();
          g.arc(Math.cos(p) * 385, Math.sin(p) * 118, 5, 0, TAU);
          g.fillStyle = 'rgba(' + o[2] + ',1)';
          g.fill();
          g.restore();
        });
        g.restore();
      }
    };
  }

  // Lays out the console around the parts ed.js made.
  // api: data() for what to show, act(request) to change something.
  function build(p, api, brief) {
    if (!document.getElementById('edStyle')) document.head.append(el('style', { id: 'edStyle', textContent: CSS }));
    var rim = el('canvas', { className: 'ed-rings', width: 800, height: 800 });
    var dial = rings(rim), name = el('div', { className: 'ed-name', textContent: 'ED' });
    var stage = el('div', { className: 'ed-stage' }, [rim, p.ring]);

    if (brief) {
      var face = el('div', { id: 'ed', className: 'brief' }, [stage, name, p.say]);
      return { box: face, refresh: function () {}, draw: dial.draw };
    }

    var clock = el('div', { className: 'ed-clock' });
    function panel(area, title, note, delay) {
      var body = el('div'), hint = el('span', { textContent: note || '' });
      var node = el('section', { className: 'ed-panel' }, [el('h2', {}, [title, hint]), body]);
      node.style.gridArea = area;
      node.style.animationDelay = delay + 's';
      return { node: node, body: body, hint: hint };
    }
    var today = panel('today', 'Today', '', 0.05), next = panel('next', 'Coming up', '', 0.12);
    var train = panel('train', 'Training', '', 0.19), vitals = panel('vitals', 'Vitals', '', 0.26);

    function button(cls, label, title, onclick) {
      var b = el('button', { type: 'button', className: cls, textContent: label, onclick: onclick, title: title });
      b.setAttribute('aria-label', title);
      return b;
    }
    // One line in a list. `tick` and `remove` are the requests its buttons make.
    function line(text, side, tick, remove, cls, done) {
      return el('li', { className: cls || '' }, [
        tick || done ? button('ed-box', done ? '✓' : '', (done ? 'Done: ' : 'Tick off ') + text, function () { if (!done) api.act(tick); }) : null,
        el('b', { textContent: text }),
        side ? el('i', { textContent: side }) : null,
        remove ? button('ed-x', '✕', 'Remove ' + text, function () { api.act(remove); }) : null
      ]);
    }
    // A small form. It is rebuilt with the panel, so what was typed is kept by id.
    var typed = {};
    function form(id, placeholder, label, make, type) {
      var input = el('input', { type: type || 'text', placeholder: placeholder, value: typed[id] || '' });
      input.setAttribute('aria-label', placeholder);
      input.oninput = function () { typed[id] = input.value; };
      function send() {
        var value = input.value.trim();
        if (!value) return;
        typed[id] = '';
        input.value = '';
        api.act(make(value));
      }
      input.onkeydown = function (e) { if (e.key === 'Enter') send(); };
      return el('div', { className: 'ed-row' }, [input, button('ed-small', label, placeholder, send)]);
    }
    function list(items, empty) {
      return items.length ? el('ul', {}, items) : el('p', { className: 'ed-empty', textContent: empty });
    }

    function refresh() {
      var d = api.data();
      today.hint.textContent = d.todos.filter(function (x) { return x.done; }).length + ' / ' + d.todos.length;
      today.body.replaceChildren(
        list(d.todos.map(function (x) {
          return line(x.text, x.time, x.done ? null : { type: 'complete_todo', text: x.text }, { type: 'remove_todo', text: x.text }, x.done ? 'done' : '', x.done);
        }), 'Nothing on your list yet.'),
        form('todo', 'Add a task for today', 'Add', function (v) { return { type: 'add_todo', text: v }; }));

      next.body.replaceChildren(list(d.upcoming.map(function (x) {
        var kind = x.task ? 'task' : 'event';
        return line(x.text, x.date.slice(5), x.task ? { type: 'complete_task', text: x.text } : null,
          { type: 'remove_' + kind, text: x.text }, x.late ? 'late' : '');
      }), 'No deadlines or events ahead.'));

      train.hint.textContent = d.next ? 'Next: ' + d.next : '';
      var w = d.workout;
      train.body.replaceChildren(
        el('p', { className: 'ed-big', textContent: w ? w.name + (w.done ? ' · done' : ' day') : d.restDay ? 'Rest day' : 'No plan yet' }),
        w ? list(w.exercises.map(function (x) { return line(x.name, x.last || 'not logged'); }), 'No exercises set for this day.') : el('span'));

      function stat(label, value) { return el('div', {}, [el('small', { textContent: label }), el('strong', { textContent: value })]); }
      var goals = d.goals.slice(0, 4).map(function (x) {
        var bar = el('div', { className: 'ed-bar' }, [el('u')]);
        bar.firstChild.style.width = x.progress + '%';
        return el('div', {}, [el('div', { textContent: x.name + ' · ' + x.progress + '%' }), bar]);
      });
      vitals.body.replaceChildren(
        el('div', { className: 'ed-stat' }, [stat('Streak', d.streak + ' d'), stat('Water', d.water), stat('Weight', d.weight ? d.weight.latest : '–'), stat('Bedtime', d.bed)]),
        el('div', { className: 'ed-row' }, [button('ed-small', '+ 1 drink of water', 'Log one drink of water', function () { api.act({ type: 'log_water', count: 1 }); })]),
        form('weight', 'Body weight today', 'Log', function (v) { return { type: 'log_weight', value: Number(v.replace(',', '.')) }; }, 'text'),
        el('div', {}, goals));
    }

    var nav = el('nav', { className: 'ed-nav' }, PAGES.map(function (x) { return el('a', { href: x[0], textContent: x[1] }); }));
    var head = el('header', { className: 'ed-head' }, [name, clock, nav, el('div', { className: 'ed-buttons' }, [p.skip])]);
    var states = el('div', { className: 'ed-states' }, ['STANDBY', 'LISTENING', 'THINKING', 'SPEAKING'].map(function (s) {
      var tag = el('span', { textContent: s });
      tag.dataset.s = s;
      return tag;
    }));
    var core = el('div', { className: 'ed-core' }, [stage, states, p.status, p.say, p.confirm, p.undo]);
    var log = el('section', { className: 'ed-panel ed-console' }, [el('h2', {}, ['Activity', el('span', { textContent: 'what Ed is doing' })]), p.log]);
    var setup = el('section', { className: 'ed-panel ed-setup' }, [el('h2', {}, ['Voice and settings']), p.wake, p.george, p.voices, p.count]);
    var dock = el('div', { className: 'ed-dock' }, [p.chips, p.ask]);
    var box = el('div', { id: 'ed' }, [el('div', { className: 'ed-grid' }, [head, core, today.node, next.node, train.node, vitals.node, log, setup, dock])]);
    refresh();

    var second = 0;
    return {
      box: box,
      refresh: refresh,
      draw: function (t, level, state) {
        var now = new Date();
        if (now.getSeconds() !== second) {
          second = now.getSeconds();
          clock.textContent = now.toLocaleTimeString('en-GB') + '  ·  ' + now.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
        }
        dial.draw(t, level, state);
      }
    };
  }

  root.EdHud = { build: build };
})(this);
