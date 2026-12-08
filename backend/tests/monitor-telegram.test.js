const test = require('node:test');
const assert = require('node:assert/strict');

// A made-up token in Telegram's shape. No test here reaches the network:
// the HTTP layer is replaced by `fakeApi`.
const TOKEN = '123456789:TEST-token_abcdefghijklmnopqrstuvwxyz';
process.env.TELEGRAM_BOT_TOKEN = TOKEN;
const { createTelegram, createLinker, isTokenSet, newLinkCode, LINK_CODE_MINUTES } = require('../lib/monitor/telegram');

const MIN = 60000;
const T0 = Date.UTC(2026, 11, 7, 10, 0, 0);

/** Stands in for api.telegram.org: answers from `methods`, remembers the calls. */
function fakeApi(methods) {
  const calls = [];
  const request = async (url, options) => {
    const match = /^https:\/\/api\.telegram\.org\/bot([^/]+)\/(\w+)$/.exec(url);
    assert.ok(match, 'only api.telegram.org over https is ever asked');
    assert.equal(match[1], TOKEN);
    assert.equal(options.method, 'POST');
    const call = { method: match[2], params: options.body };
    calls.push(call);
    const answer = methods[call.method];
    if (!answer) return { status: 404, text: JSON.stringify({ ok: false, description: 'Not Found' }) };
    const result = typeof answer === 'function' ? await answer(call.params) : answer;
    if (result && result.__http) return { status: result.__http, text: JSON.stringify({ ok: false, description: result.description }) };
    return { status: 200, text: JSON.stringify({ ok: true, result }) };
  };
  return { request, calls };
}

function memorySettings(initial = {}) {
  let value = initial;
  return {
    get: async () => value,
    set: async (next) => {
      value = JSON.parse(JSON.stringify(next));
    },
    peek: () => value,
  };
}

const privateMessage = (updateId, text, at, chat = {}) => ({
  update_id: updateId,
  message: { date: Math.floor(at / 1000), text, chat: { id: 5550001, type: 'private', first_name: 'Dev', ...chat } },
});

test('the token is recognised by its shape and link codes avoid look-alike characters', () => {
  assert.equal(isTokenSet(), true);
  process.env.TELEGRAM_BOT_TOKEN = '';
  assert.equal(isTokenSet(), false);
  process.env.TELEGRAM_BOT_TOKEN = 'not a token';
  assert.equal(isTokenSet(), false);
  process.env.TELEGRAM_BOT_TOKEN = TOKEN;
  for (let i = 0; i < 50; i += 1) assert.match(newLinkCode(), /^[A-HJ-NP-Z2-9]{8}$/);
});

test('"Leagă Telegram" makes a ten-minute code and names the bot to open', async () => {
  const api = fakeApi({ getMe: { id: 1, is_bot: true, first_name: 'Blueprint alerte', username: 'blueprint_alerte_bot' } });
  const settings = memorySettings();
  const linker = createLinker({ telegram: createTelegram({ request: api.request }), settings, now: () => T0 });
  const started = await linker.start();
  assert.equal(started.botUsername, 'blueprint_alerte_bot');
  assert.match(started.code, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.equal(started.expiresAt, T0 + LINK_CODE_MINUTES * MIN);
  assert.equal(started.openUrl, `https://t.me/blueprint_alerte_bot?start=${started.code}`);
  assert.deepEqual(settings.peek(), { botUsername: 'blueprint_alerte_bot', linkCode: started.code, linkCodeAt: T0 });
  assert.deepEqual(api.calls.map((c) => c.method), ['getMe']);
});

test('"Verifică" finds the code in a private message, stores the chat and confirms there', async () => {
  let clock = T0;
  let updates = [];
  const api = fakeApi({
    getMe: { username: 'blueprint_alerte_bot', first_name: 'Blueprint alerte' },
    getUpdates: () => updates,
    sendMessage: { message_id: 1 },
  });
  const settings = memorySettings();
  const linker = createLinker({ telegram: createTelegram({ request: api.request }), settings, now: () => clock });
  const { code } = await linker.start();

  // Nothing sent yet.
  clock = T0 + MIN;
  assert.deepEqual(await linker.verify(), { linked: false, reason: 'not_found' });

  // Messages that must not link: a group, another text, the code from before it existed.
  updates = [
    { update_id: 10, message: { date: Math.floor(clock / 1000), text: code, chat: { id: -100200300, type: 'group', title: 'Un grup' } } },
    privateMessage(11, 'salut', clock, { id: 777 }),
    privateMessage(12, code, T0 - 30 * MIN, { id: 888 }),
    { update_id: 13, edited_message: { text: code } },
  ];
  assert.deepEqual(await linker.verify(), { linked: false, reason: 'not_found' });
  assert.equal(settings.peek().chatId, undefined);
  assert.equal(settings.peek().updateOffset, 14);
  // The next reading starts after what was already seen.
  updates = [];
  await linker.verify();
  assert.equal(api.calls.filter((c) => c.method === 'getUpdates').at(-1).params.offset, 14);

  // The developer opens the bot and presses Start: Telegram sends "/start <code>".
  clock = T0 + 3 * MIN;
  updates = [privateMessage(14, `/start ${code.toLowerCase()}`, clock, { id: 5550001, username: 'dev_user' })];
  assert.deepEqual(await linker.verify(), { linked: true, chatLabel: '@dev_user' });
  assert.deepEqual(settings.peek(), {
    botUsername: 'blueprint_alerte_bot',
    chatId: 5550001,
    chatLabel: '@dev_user',
    linkedAt: clock,
    updateOffset: 15,
  });
  const confirmation = api.calls.filter((c) => c.method === 'sendMessage');
  assert.equal(confirmation.length, 1);
  assert.equal(confirmation[0].params.chat_id, 5550001);
  assert.match(confirmation[0].params.text, /este legat de hub-ul Blueprint/);
  // Only messages are asked for, without waiting.
  const asked = api.calls.find((c) => c.method === 'getUpdates').params;
  assert.deepEqual(asked.allowed_updates, ['message']);
  assert.equal(asked.timeout, 0);

  // The code is used up.
  assert.deepEqual(await linker.verify(), { linked: false, reason: 'no_code' });
});

test('a code older than ten minutes no longer links anything', async () => {
  let clock = T0;
  const api = fakeApi({ getMe: { username: 'bot_bot' }, getUpdates: () => [privateMessage(1, 'cod', clock)], sendMessage: {} });
  const settings = memorySettings();
  const linker = createLinker({ telegram: createTelegram({ request: api.request }), settings, now: () => clock });
  await linker.start();
  clock = T0 + 10 * MIN + 1000;
  assert.deepEqual(await linker.verify(), { linked: false, reason: 'expired' });
  assert.equal(settings.peek().linkCode, undefined);
  assert.equal(api.calls.filter((c) => c.method === 'getUpdates').length, 0);
});

test('a chat the bot cannot write to is not linked', async () => {
  let code = '';
  const api = fakeApi({
    getMe: { username: 'bot_bot' },
    getUpdates: () => [privateMessage(1, code, T0)],
    sendMessage: { __http: 403, description: 'Forbidden: bot was blocked by the user' },
  });
  const settings = memorySettings();
  const linker = createLinker({ telegram: createTelegram({ request: api.request }), settings, now: () => T0 });
  code = (await linker.start()).code;
  await assert.rejects(linker.verify(), (err) => {
    assert.equal(err.name, 'TelegramError');
    assert.match(err.message, /bot was blocked by the user/);
    return true;
  });
  assert.equal(settings.peek().chatId, undefined);
});

test('"Dezleagă" forgets the chat and keeps nothing else about it', async () => {
  const settings = memorySettings({ botUsername: 'bot_bot', chatId: 5550001, chatLabel: '@dev_user', linkedAt: T0, updateOffset: 15 });
  const linker = createLinker({ telegram: createTelegram({ request: fakeApi({}).request }), settings });
  await linker.unlink();
  assert.deepEqual(settings.peek(), { botUsername: 'bot_bot', updateOffset: 15 });
});

test('a message is sent as plain text to the linked chat, cut to what Telegram accepts', async () => {
  const api = fakeApi({ sendMessage: { message_id: 2 } });
  const telegram = createTelegram({ request: api.request });
  await telegram.sendMessage(5550001, `Calul Alb nu răspunde\n${'x'.repeat(5000)}`);
  const params = api.calls[0].params;
  assert.equal(params.chat_id, 5550001);
  assert.equal(params.text.length, 4000);
  assert.equal(params.parse_mode, undefined);
  assert.equal(params.disable_web_page_preview, true);
});

test('no error ever carries the token, whatever goes wrong', async () => {
  const leaky = async (url) => {
    throw new Error(`connect ECONNREFUSED ${url}`);
  };
  const cases = [
    createTelegram({ request: leaky }).getMe(),
    createTelegram({ request: async () => ({ status: 200, text: '<html>proxy error</html>' }) }).getMe(),
    createTelegram({ request: fakeApi({ getMe: { __http: 401, description: 'Unauthorized' } }).request }).getMe(),
    createTelegram({ request: fakeApi({ getUpdates: { __http: 409, description: "Conflict: can't use getUpdates method while webhook is active" } }).request }).findLinkMessage('ABCDEFGH'),
  ];
  const codes = [];
  for (const attempt of cases) {
    await assert.rejects(attempt, (err) => {
      assert.equal(err.name, 'TelegramError');
      assert.ok(!err.message.includes(TOKEN));
      assert.ok(!String(err.stack).includes(TOKEN));
      codes.push(err.code);
      return true;
    });
  }
  assert.deepEqual(codes, ['UNREACHABLE', 'REFUSED', 'BAD_TOKEN', 'WEBHOOK_SET']);

  process.env.TELEGRAM_BOT_TOKEN = '';
  await assert.rejects(createTelegram({ request: leaky }).getMe(), { code: 'NO_TOKEN' });
  process.env.TELEGRAM_BOT_TOKEN = TOKEN;
});
