// =============================================================
// Shared cloud-sync helper. Each page calls initCloudSync({...}).
// NOTE: there is no login. Anyone who can reach the site can read
// and change whatever the database allows the publishable key to.
// =============================================================
(function () {
  'use strict';
  const SUPABASE_URL = 'https://ksfcakylsfyqkoecnzoh.supabase.co';
  const SUPABASE_KEY = 'sb_publishable_JJzAWku6x1ohEbA_u5oKNw_ZC-lC8GI';

  // Key order is ignored, because the database does not preserve it.
  function canon(v) {
    if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
    if (v && typeof v === 'object') {
      return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
    }
    return JSON.stringify(v);
  }
  function parse(s) { try { return JSON.parse(s); } catch (e) { return s; } }

  window.initCloudSync = function (config) {
    const appKey = config && config.appKey;
    const syncedKeys = (config && config.syncedKeys) || [];
    const syncedPrefixes = (config && config.syncedPrefixes) || [];
    const onApplied = config && config.onApplied;
    if (!appKey || !window.supabase) return;

    let supa = null, pushTimer = null, lastRemote = null, queue = Promise.resolve();
    const dirty = new Set();   // keys changed on this page since the last upload

    function matches(k) {
      return !!k && (syncedKeys.indexOf(k) !== -1 || syncedPrefixes.some(p => k.indexOf(p) === 0));
    }
    function listAllKeys() {
      const out = [];
      for (let i = 0; i < localStorage.length; i++) {
        if (matches(localStorage.key(i))) out.push(localStorage.key(i));
      }
      return out;
    }
    const origSet = localStorage.setItem.bind(localStorage);
    const origRemove = localStorage.removeItem.bind(localStorage);
    localStorage.setItem = function (k, v) {
      const before = localStorage.getItem(k);
      origSet(k, v);
      if (matches(k) && before !== String(v)) { dirty.add(k); schedulePush(); }
    };
    localStorage.removeItem = function (k) {
      origRemove(k);
      if (matches(k)) { dirty.add(k); schedulePush(); }
    };

    // Several pages share one row, so start from the saved row and change
    // only the keys edited here. Everything else is left as it was.
    function merge(remote) {
      const out = Object.assign({}, remote);
      for (const k of dirty) {
        const v = localStorage.getItem(k);
        if (v == null) delete out[k]; else out[k] = parse(v);
      }
      // Add anything only this device has.
      for (const k of listAllKeys()) if (!(k in out)) out[k] = parse(localStorage.getItem(k));
      return out;
    }
    async function fetchRow() {
      const { data, error } = await supa.from('app_state').select('data').eq('key', appKey).maybeSingle();
      if (error) throw error;
      return (data && data.data) || {};
    }
    function applyRemote(remote) {
      if (!remote || typeof remote !== 'object') return;
      let changed = false;
      for (const k of Object.keys(remote)) {
        if (!matches(k) || dirty.has(k)) continue;
        const local = localStorage.getItem(k);
        if (local == null || canon(parse(local)) !== canon(remote[k])) {
          origSet(k, JSON.stringify(remote[k])); changed = true;
        }
      }
      // Remove only keys that another device deleted, never ones the row never had.
      for (const k of Object.keys(lastRemote || {})) {
        if (matches(k) && !(k in remote) && !dirty.has(k) && localStorage.getItem(k) != null) {
          origRemove(k); changed = true;
        }
      }
      lastRemote = remote;
      if (changed && typeof onApplied === 'function') { try { onApplied(); } catch (e) {} }
      // These pages keep data in memory, so reload them to show the new data.
      // The time limit prevents a reload loop.
      if (changed && appKey !== 'goals') {
        const mark = 'sync-reload:' + location.pathname;
        if (Date.now() - Number(sessionStorage.getItem(mark) || 0) > 10000) {
          sessionStorage.setItem(mark, String(Date.now()));
          location.reload();
        }
      }
    }
    async function pushNow() {
      const sent = [...dirty].map(k => [k, localStorage.getItem(k)]);
      try {
        const remote = await fetchRow();
        const merged = merge(remote);
        if (canon(merged) !== canon(remote)) {
          const { error } = await supa.from('app_state').upsert(
            { key: appKey, data: merged, updated_at: new Date().toISOString() },
            { onConflict: 'key' }
          );
          if (error) return;
        }
        for (const [k, v] of sent) if (localStorage.getItem(k) === v) dirty.delete(k);
        applyRemote(merged);
      } catch (e) {}
    }
    function enqueue() { queue = queue.then(pushNow); }
    function schedulePush() {
      if (!supa) return;
      clearTimeout(pushTimer);
      pushTimer = setTimeout(enqueue, 250);
    }
    // Last-chance save when the page closes. Skipped until the row has been read.
    function flushOnUnload() {
      if (!lastRemote || !dirty.size) return;
      try {
        fetch(SUPABASE_URL + '/rest/v1/app_state?on_conflict=key', {
          method: 'POST',
          headers: {
            'apikey': SUPABASE_KEY,
            'Authorization': 'Bearer ' + SUPABASE_KEY,
            'Content-Type': 'application/json',
            'Prefer': 'resolution=merge-duplicates',
          },
          body: JSON.stringify({ key: appKey, data: merge(lastRemote), updated_at: new Date().toISOString() }),
          keepalive: true,
        }).catch(() => {});
      } catch (e) {}
    }

    supa = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
    (async function init() {
      try { applyRemote(await fetchRow()); enqueue(); } catch (e) {}
      supa.channel('app_state_' + appKey)
        .on('postgres_changes', {
          event: '*', schema: 'public', table: 'app_state', filter: 'key=eq.' + appKey,
        }, (payload) => {
          if (payload.new && payload.new.data) applyRemote(payload.new.data);
        })
        .subscribe();
    })();
    window.addEventListener('beforeunload', flushOnUnload);
    window.addEventListener('pagehide', flushOnUnload);
    window.addEventListener('storage', (e) => { if (e.key && matches(e.key)) { dirty.add(e.key); schedulePush(); } });
  };
})();
