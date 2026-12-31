// Runs the Edge Function with a fake Deno and fake network.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const code = fs.readFileSync(path.join(__dirname, '..', 'supabase', 'functions', 'ed', 'index.ts'), 'utf8');

function start({ signedIn = true, key = 'k', groq = 200 } = {}) {
  let handler;
  const sent = [];
  vm.runInNewContext(code, {
    Response, console: { error() {} },
    Deno: { serve: (f) => { handler = f; }, env: { get: (n) => (n === 'GROQ_API_KEY' ? key : 'https://x.supabase.co') } },
    fetch: async (url, init) => {
      if (url.endsWith('/auth/v1/user')) return { ok: signedIn };
      sent.push(JSON.parse(init.body));
      return { ok: groq === 200, status: groq, text: async () => '', json: async () => ({ choices: [{ message: { content: ' Very good. ' } }] }) };
    },
  });
  const ask = async (body) => {
    const res = await handler(new Request('https://x/ed', { method: 'POST', body: JSON.stringify(body) }));
    return { status: res.status, body: await res.json() };
  };
  return { ask, sent };
}

test('a signed-in question gets an answer, with the data and history passed on', async () => {
  const f = start();
  const res = await f.ask({ question: 'How am I doing?', data: { streak: 3 }, history: [{ role: 'system', content: 'x' }, { role: 'user', content: 'hi' }] });
  assert.deepEqual(res, { status: 200, body: { answer: 'Very good.', actions: [] } });
  assert.deepEqual(f.sent[0].messages.map((m) => m.role), ['system', 'user', 'user']);
  assert.match(f.sent[0].messages[0].content, /"streak":3/);
});

test('nothing is sent to Groq without a sign-in, a key or a question', async () => {
  for (const [options, body, status] of [[{ signedIn: false }, { question: 'hi' }, 401], [{ key: '' }, { question: 'hi' }, 500], [{}, {}, 400]]) {
    const f = start(options);
    assert.equal((await f.ask(body)).status, status);
    assert.equal(f.sent.length, 0);
  }
});

test('a used-up allowance is reported', async () => {
  assert.deepEqual(await start({ groq: 429 }).ask({ question: 'hi' }), { status: 502, body: { error: 'limit', detail: '' } });
});
