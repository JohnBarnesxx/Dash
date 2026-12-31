// Runs sync.js against a fake browser and a fake cloud table.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = fs.readFileSync(path.join(__dirname, '..', 'sync.js'), 'utf8');

function browser(cloud, local = {}) {
  class Storage {
    constructor(data) { this.data = new Map(Object.entries(data)); }
    get length() { return this.data.size; }
    key(i) { return [...this.data.keys()][i]; }
    getItem(k) { return this.data.has(k) ? this.data.get(k) : null; }
    setItem(k, v) { this.data.set(k, String(v)); }
    removeItem(k) { this.data.delete(k); }
  }
  const proto = { setItem: Storage.prototype.setItem, removeItem: Storage.prototype.removeItem };
  const localStorage = new Storage(local), sessionStorage = new Storage({});

  // Opens one page. pageScript stands for the page's own code that runs while it loads.
  async function load(pageScript) {
    Object.assign(Storage.prototype, proto);
    let reloaded = false, start;
    const element = () => ({ style: {}, appendChild() {}, remove() {} });
    const window = {
      addEventListener() {}, dispatchEvent() {},
      supabase: { createClient: () => ({
        auth: { getSession: async () => ({ data: { session: { user: { id: 'me' } } } }) },
        from: () => ({
          select: async () => ({ data: Object.entries(cloud).map(([key, r]) => ({ key, ...r })) }),
          upsert: async (r) => { cloud[r.key] = { value: r.value, updated_at: r.updated_at }; return {}; },
        }),
      }) },
    };
    window.self = window.top = window;
    vm.runInNewContext(code, {
      window, Storage, localStorage, sessionStorage, Event: class {},
      location: { hash: '', reload() { reloaded = true; } },
      document: {
        readyState: 'loading', createElement: element, documentElement: element(), body: element(),
        addEventListener(type, fn) { if (type === 'DOMContentLoaded') start = fn; },
      },
      setTimeout, clearTimeout,
    });
    if (pageScript) pageScript(localStorage);
    await start();
    await new Promise((r) => setTimeout(r, 20));
    return reloaded;
  }

  // Opens a page and follows its reloads. Returns how many there were.
  async function open(pageScript) {
    let reloads = 0;
    while (await load(pageScript)) {
      reloads++;
      assert.ok(reloads < 5, 'the page keeps reloading');
    }
    return reloads;
  }
  return { open, localStorage };
}

const row = (value, day = 1) => ({ value, updated_at: `2026-01-0${day}T10:00:00+00:00` });

// Like the Main page: on a new day, move the old list into today and delete it.
function rollover(s) {
  const old = s.getItem('goals:yesterday');
  if (old === null) return;
  s.setItem('goals:today', old);
  s.removeItem('goals:yesterday');
}

test('a page that tidies old data while loading does not reload forever', async () => {
  const cloud = { 'goals:yesterday': row('["read"]') };
  const b = browser(cloud);
  await b.open(rollover);
  assert.equal(b.localStorage.getItem('goals:today'), '["read"]');
  assert.equal(b.localStorage.getItem('goals:yesterday'), null);
  assert.equal(cloud['goals:yesterday'].value, null);
  assert.equal(cloud['goals:today'].value, '["read"]');
  assert.equal(await b.open(rollover), 0);
});

test('a new day on a device that already synced needs no reload', async () => {
  const cloud = { 'goals:yesterday': row('["read"]') };
  const b = browser(cloud);
  await b.open();
  assert.equal(await b.open(rollover), 0);
  assert.equal(cloud['goals:today'].value, '["read"]');
});

test('a fresh device takes the cloud copy, not the page defaults', async () => {
  const cloud = { water: row('cloud') };
  const b = browser(cloud);
  await b.open((s) => { if (s.getItem('water') === null) s.setItem('water', 'default'); });
  assert.equal(b.localStorage.getItem('water'), 'cloud');
  assert.equal(cloud.water.value, 'cloud');
});

test('a newer change from another device still wins over a load-time write', async () => {
  const cloud = { water: row('one') };
  const b = browser(cloud);
  await b.open();
  cloud.water = row('from phone', 2);
  await b.open((s) => { if (s.getItem('water') === 'one') s.setItem('water', 'tidied'); });
  assert.equal(b.localStorage.getItem('water'), 'from phone');
  assert.equal(cloud.water.value, 'from phone');
});

// Like the Main page: count yesterday for the streak, then move it into today.
function newDay(s) {
  const old = s.getItem('goals:yesterday');
  if (old === null) return;
  const list = JSON.parse(old);
  s.setItem('streak', list.every((g) => g.done) ? '1' : '0');
  s.setItem('goals:today', JSON.stringify(list.filter((g) => !g.done)));
  s.removeItem('goals:yesterday');
}

test('a device with an old copy does not decide the streak or carried goals', async () => {
  const cloud = { 'goals:yesterday': row('[{"done":false}]'), streak: row('0') };
  const laptop = browser(cloud);
  await laptop.open();
  cloud['goals:yesterday'] = row('[{"done":true}]', 2); // ticked on the phone
  await laptop.open(newDay);
  assert.equal(cloud.streak.value, '1');
  assert.equal(laptop.localStorage.getItem('streak'), '1');
  assert.equal(cloud['goals:today'].value, '[]');
  assert.equal(await laptop.open(newDay), 0);
});
