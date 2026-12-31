// Sign-in and cloud sync for every dashboard page.
// Load after supabase-js and before any script that reads localStorage.
// Each localStorage key is one row in the dash_state table. Database rules
// (see supabase.sql) let a signed-in user read and write only their own rows.
(function () {
  'use strict';

  var URL = 'https://ksfcakylsfyqkoecnzoh.supabase.co';
  var KEY = 'sb_publishable_JJzAWku6x1ohEbA_u5oKNw_ZC-lC8GI';
  var TABLE = 'dash_state';
  var DIRTY = 'dash_sync_dirty';   // keys changed here but not yet uploaded
  var OWNER = 'dash_sync_user';    // whose data this browser holds
  var SEEN = 'dash_sync_seen';     // cloud version of each key this browser last had

  // Set when the page was opened from a password email.
  var recovering = location.hash.indexOf('type=recovery') !== -1;
  var linkError = location.hash.indexOf('error_code=') !== -1;

  var rawSet = Storage.prototype.setItem;
  var rawRemove = Storage.prototype.removeItem;
  var client = null, userId = null, ready = false, timer = null, busy = null;
  var loadWrites = {};             // keys changed while opening: did each exist before?

  function isData(k) { return k.indexOf('sb-') !== 0 && k.indexOf('dash_sync_') !== 0; }
  function dataKeys() {
    var out = [];
    for (var i = 0; i < localStorage.length; i++) {
      if (isData(localStorage.key(i))) out.push(localStorage.key(i));
    }
    return out;
  }
  function readDirty() {
    try { return JSON.parse(localStorage.getItem(DIRTY)) || {}; } catch (e) { return {}; }
  }
  function writeDirty(d) { rawSet.call(localStorage, DIRTY, JSON.stringify(d)); }
  function readSeen() {
    try { return JSON.parse(localStorage.getItem(SEEN)) || {}; } catch (e) { return {}; }
  }
  function writeSeen(s) { rawSet.call(localStorage, SEEN, JSON.stringify(s)); }

  // Writes made while a page is still loading may only be the page's own
  // defaults, so they are not uploaded until pull() has compared them.
  function changed(k, existed) {
    if (!isData(k)) return;
    if (!ready) { if (!(k in loadWrites)) loadWrites[k] = existed; return; }
    var d = readDirty();
    d[k] = Date.now() + Math.random();
    writeDirty(d);
    clearTimeout(timer);
    timer = setTimeout(push, 400);
  }

  Storage.prototype.setItem = function (k, v) {
    var before = this === localStorage ? localStorage.getItem(k) : null;
    rawSet.call(this, k, v);
    if (this === localStorage && before !== String(v)) changed(String(k), before !== null);
  };
  Storage.prototype.removeItem = function (k) {
    var had = this === localStorage && localStorage.getItem(k) !== null;
    rawRemove.call(this, k);
    if (had) changed(String(k), true);
  };

  function row(k) {
    return { user_id: userId, key: k, value: localStorage.getItem(k), updated_at: new Date().toISOString() };
  }

  // Uploads one key at a time so one oversized item cannot block the rest.
  function push() {
    if (busy) return busy.then(push);
    busy = (async function () {
      var pending = readDirty();
      var failed = false;
      for (var k in pending) {
        var sent = row(k);
        var res = await client.from(TABLE).upsert(sent, { onConflict: 'user_id,key' });
        if (res.error) { failed = true; continue; }
        var seen = readSeen();
        seen[k] = Date.parse(sent.updated_at);
        writeSeen(seen);
        var now = readDirty();
        if (now[k] === pending[k]) { delete now[k]; writeDirty(now); }
      }
      status(failed ? 'Not saved to cloud yet' : '');
    })().catch(function () { status('Offline: saved on this device only'); })
      .then(function () { busy = null; });
    return busy;
  }

  // Downloads cloud data. Returns true if anything on this device changed.
  async function pull() {
    var res = await client.from(TABLE).select('key,value,updated_at');
    if (res.error) throw res.error;
    var dirty = readDirty(), seen = readSeen(), remote = {}, applied = false;
    // Has the cloud moved on since this browser last saw it? If so, whatever the
    // page worked out while opening came from old data and is done again.
    var fresh = res.data.some(function (r) {
      return !dirty[r.key] && isData(r.key) && seen[r.key] !== Date.parse(r.updated_at) &&
        localStorage.getItem(r.key) !== r.value;
    });
    res.data.forEach(function (r) {
      remote[r.key] = true;
      if (dirty[r.key] || !isData(r.key)) return;
      seen[r.key] = Date.parse(r.updated_at);
      if (localStorage.getItem(r.key) === r.value) return;
      // The page tidied data it already had (such as the daily goal rollover):
      // keep that and upload it. Restoring the cloud copy would reload forever.
      if (!fresh && r.key in loadWrites) { dirty[r.key] = Date.now(); return; }
      if (r.value === null) rawRemove.call(localStorage, r.key);
      else rawSet.call(localStorage, r.key, r.value);
      applied = true;
    });
    if (fresh) {
      Object.keys(loadWrites).forEach(function (k) {
        if (loadWrites[k] || remote[k]) return;
        rawRemove.call(localStorage, k);
        delete dirty[k];
      });
    }
    // Anything only this device has gets uploaded.
    dataKeys().forEach(function (k) { if (!remote[k]) dirty[k] = Date.now(); });
    writeDirty(dirty);
    writeSeen(seen);
    return applied;
  }

  function wipeLocal() {
    dataKeys().forEach(function (k) { rawRemove.call(localStorage, k); });
    rawRemove.call(localStorage, DIRTY);
    rawRemove.call(localStorage, SEEN);
    rawRemove.call(localStorage, OWNER);
  }

  // ---- screen elements ----
  var embedded = window.self !== window.top;

  var cover = document.createElement('div');
  cover.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#0a0a0b;color:#eee;' +
    'display:flex;align-items:center;justify-content:center;font:16px system-ui,sans-serif';
  cover.textContent = 'Loading…';
  if (!embedded) document.documentElement.appendChild(cover);

  var note = null;
  function status(text) {
    if (!note) return;
    note.textContent = text;
    note.style.display = text ? 'block' : 'none';
  }

  function addControls() {
    var out = document.createElement('button');
    out.textContent = 'Sign out';
    out.style.cssText = 'position:fixed;right:10px;bottom:calc(82px + env(safe-area-inset-bottom));z-index:9999;padding:6px 10px;' +
      'border-radius:8px;border:1px solid #333;background:#151517;color:#aaa;font:12px system-ui';
    out.onclick = async function () {
      await push();
      if (Object.keys(readDirty()).length &&
          !confirm('Some changes are not saved to the cloud and will be lost. Sign out anyway?')) return;
      ready = false;
      await client.auth.signOut();
      wipeLocal();
      location.reload();
    };
    note = document.createElement('div');
    note.style.cssText = 'display:none;position:fixed;left:10px;bottom:calc(82px + env(safe-area-inset-bottom));z-index:9999;padding:6px 10px;' +
      'border-radius:8px;background:#5a1d1d;color:#fff;font:12px system-ui';
    document.body.appendChild(out);
    document.body.appendChild(note);
  }

  var KEYWORD_HASH = 'eb315619cee275c9ab5bb8308406f2c81d2b8153e81319d4752c372b1317725f';
  async function sha256(text) {
    var bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(bytes), function (b) { return b.toString(16).padStart(2, '0'); }).join('');
  }

  function showLogin(message) {
    cover.innerHTML =
      '<form style="display:flex;flex-direction:column;gap:12px;width:min(300px,85vw)">' +
      '<strong style="font-size:20px">Sign in</strong>' +
      '<input name="email" type="email" placeholder="Email" autocomplete="username" required>' +
      '<input name="password" type="password" placeholder="Password" autocomplete="current-password" required>' +
      '<button type="submit">Sign in</button>' +
      '<button type="button" name="change" hidden>Change</button>' +
      '<input name="keyword" type="password" placeholder="Keyword" autocomplete="off" hidden>' +
      '<button type="button" name="unlock" hidden>Unlock</button>' +
      '<div role="alert" style="color:#f88"></div></form>';
    cover.querySelectorAll('input,button').forEach(function (el) {
      el.style.cssText = 'padding:10px;border-radius:8px;border:1px solid #333;background:#151517;color:#eee;font:inherit';
    });
    var form = cover.querySelector('form'), alertBox = cover.querySelector('[role=alert]');
    alertBox.textContent = message || '';
    // "Change" appears after a wrong password and asks for a keyword. The keyword
    // only hides the option: the real protection is that the link goes by email.
    form.change.onclick = function () {
      form.keyword.hidden = form.unlock.hidden = false;
      form.keyword.focus();
    };
    form.keyword.onkeydown = function (e) {
      if (e.key === 'Enter') { e.preventDefault(); form.unlock.onclick(); }
    };
    form.unlock.onclick = async function () {
      if (await sha256(form.keyword.value) !== KEYWORD_HASH) { alertBox.textContent = 'Wrong keyword.'; return; }
      if (!form.email.value) { alertBox.textContent = 'Type your email first.'; return; }
      var res = await client.auth.resetPasswordForEmail(form.email.value, { redirectTo: location.origin + '/' });
      alertBox.textContent = res.error ? res.error.message : 'Check your email for a link to change your password.';
    };
    form.onsubmit = async function (e) {
      e.preventDefault();
      alertBox.textContent = '';
      var res = await client.auth.signInWithPassword({ email: form.email.value, password: form.password.value });
      if (!res.error) { sessionStorage.setItem('ed_pending', '1'); location.reload(); return; }
      alertBox.textContent = res.error.message;
      if (/invalid login credentials/i.test(res.error.message)) form.change.hidden = false;
    };
  }

  function showNewPassword() {
    cover.innerHTML =
      '<form style="display:flex;flex-direction:column;gap:12px;width:min(300px,85vw)">' +
      '<strong style="font-size:20px">Choose your password</strong>' +
      '<input name="first" type="password" placeholder="New password" autocomplete="new-password" minlength="8" required>' +
      '<input name="second" type="password" placeholder="Repeat password" autocomplete="new-password" minlength="8" required>' +
      '<button type="submit">Save password</button><div role="alert" style="color:#f88"></div></form>';
    cover.querySelectorAll('input,button').forEach(function (el) {
      el.style.cssText = 'padding:10px;border-radius:8px;border:1px solid #333;background:#151517;color:#eee;font:inherit';
    });
    var form = cover.querySelector('form'), alertBox = cover.querySelector('[role=alert]');
    form.onsubmit = async function (e) {
      e.preventDefault();
      if (form.first.value !== form.second.value) { alertBox.textContent = 'The passwords do not match.'; return; }
      var res = await client.auth.updateUser({ password: form.first.value });
      if (res.error) { alertBox.textContent = res.error.message; return; }
      location.replace(location.pathname);
    };
  }

  async function refresh() {
    if (!ready || document.visibilityState !== 'visible') return;
    var el = document.activeElement;
    if (el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
    try {
      await push();
      if (await pull()) location.reload();
    } catch (e) { status('Offline: saved on this device only'); }
  }

  async function start() {
    if (!window.supabase) { cover.textContent = 'Could not load sign-in. Check your connection and refresh.'; return; }
    // The sign-in is kept only while this tab or app stays open.
    client = window.supabase.createClient(URL, KEY, { auth: { storage: window.sessionStorage } });
    // Remove sign-ins that earlier versions saved permanently.
    for (var i = localStorage.length - 1; i >= 0; i--) {
      var saved = localStorage.key(i);
      if (saved.indexOf('sb-') === 0) rawRemove.call(localStorage, saved);
    }
    var session = (await client.auth.getSession()).data.session;
    // A page shown inside another page only uploads its own changes;
    // the outer page handles sign-in and downloading.
    if (embedded) {
      if (session) { userId = session.user.id; ready = true; }
      return;
    }
    if (!session) {
      showLogin(linkError ? 'That email link has expired or was already used. Request a new one.' : '');
      return;
    }
    if (recovering) { showNewPassword(); return; }
    userId = session.user.id;

    var owner = localStorage.getItem(OWNER);
    if (owner && owner !== userId) { wipeLocal(); location.reload(); return; }

    var problem = '';
    try {
      var applied = await pull();
      rawSet.call(localStorage, OWNER, userId);
      // Reload so the page redraws from the downloaded data.
      if (applied) { location.reload(); return; }
    } catch (e) {
      problem = 'Cloud sync unavailable: saved on this device only';
    }
    ready = !problem;
    cover.remove();
    addControls();
    if (problem) status(problem);
    else {
      push();
      window.dashSync = { client: client, userId: userId };
      window.dispatchEvent(new Event('dash-ready'));
    }
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('online', refresh);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
