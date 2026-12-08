/**
 * Telegram, the optional second channel: plain HTTPS to api.telegram.org, no
 * library and no webhook.
 *
 * The bot token lives only in the environment (TELEGRAM_BOT_TOKEN). Telegram
 * puts it in the request path, so no address and no raw error from this module
 * is ever logged or returned — only Telegram's own short description.
 *
 * Linking a chat without a webhook: the admin page asks for a one-time code,
 * the developer sends it to the bot, and "Verifică" reads the bot's pending
 * messages (getUpdates) looking for that code in a private chat.
 */
const crypto = require('crypto');
const { request: guardedRequest } = require('./http');

const API = 'https://api.telegram.org';
const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 8;
const LINK_CODE_MINUTES = 10;
const MAX_TEXT = 4000;
const UPDATE_PAGES = 3;

class TelegramError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'TelegramError';
    this.code = code;
  }
}

function readToken() {
  return String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
}

function isTokenSet() {
  return /^\d+:[A-Za-z0-9_-]{20,}$/.test(readToken());
}

function newLinkCode() {
  let code = '';
  for (let i = 0; i < CODE_LENGTH; i += 1) code += CODE_LETTERS[crypto.randomInt(CODE_LETTERS.length)];
  return code;
}

/**
 * @param options.request the HTTP layer (tests pass a fake); same shape as lib/monitor/http.js request
 */
function createTelegram({ request = guardedRequest } = {}) {
  async function call(method, params) {
    if (!isTokenSet()) throw new TelegramError('NO_TOKEN', 'TELEGRAM_BOT_TOKEN lipsește');
    let res;
    try {
      res = await request(`${API}/bot${readToken()}/${method}`, {
        method: 'POST',
        body: params || {},
        maxBytes: 1024 * 1024,
      });
    } catch {
      // The original error can carry the address, and the address carries the token.
      throw new TelegramError('UNREACHABLE', 'Telegram nu a răspuns');
    }
    let body = null;
    try {
      body = JSON.parse(res.text);
    } catch {
      body = null;
    }
    if (!body || body.ok !== true) {
      const description = body && typeof body.description === 'string' ? body.description.slice(0, 160) : `cod ${res.status}`;
      const code = res.status === 401 || res.status === 404 ? 'BAD_TOKEN' : res.status === 409 ? 'WEBHOOK_SET' : 'REFUSED';
      throw new TelegramError(code, `Telegram a refuzat cererea (${description})`);
    }
    return body.result;
  }

  /** The bot's own name, to show the developer which bot to open. */
  async function getMe() {
    const me = await call('getMe');
    return { username: String((me && me.username) || ''), name: String((me && me.first_name) || '') };
  }

  async function sendMessage(chatId, text) {
    await call('sendMessage', {
      chat_id: chatId,
      text: String(text).slice(0, MAX_TEXT),
      disable_web_page_preview: true,
    });
  }

  /**
   * Looks through the bot's pending messages for `code` sent in a private
   * chat after `notBefore` (ms). Returns { chat, nextOffset }: `chat` is
   * { id, label } or null; `nextOffset` is where the next reading starts.
   */
  async function findLinkMessage(code, { offset, notBefore = 0 } = {}) {
    const wanted = String(code).toUpperCase();
    let nextOffset = Number.isInteger(offset) ? offset : undefined;
    let chat = null;
    for (let page = 0; page < UPDATE_PAGES; page += 1) {
      const updates = await call('getUpdates', {
        ...(nextOffset !== undefined ? { offset: nextOffset } : {}),
        limit: 100,
        timeout: 0,
        allowed_updates: ['message'],
      });
      if (!Array.isArray(updates) || updates.length === 0) break;
      for (const update of updates) {
        if (Number.isInteger(update && update.update_id)) nextOffset = update.update_id + 1;
        const message = update && update.message;
        if (!message || !message.chat || message.chat.type !== 'private') continue;
        if (typeof message.text !== 'string' || !message.text.toUpperCase().includes(wanted)) continue;
        if (Number(message.date) * 1000 < notBefore) continue;
        const who = message.chat.username ? `@${message.chat.username}` : String(message.chat.first_name || 'chat privat');
        chat = { id: message.chat.id, label: who.slice(0, 60) };
      }
      if (chat || updates.length < 100) break;
    }
    return { chat, nextOffset };
  }

  return { getMe, sendMessage, findLinkMessage };
}

const LINKED_TEXT = 'Gata: acest chat este legat de hub-ul Blueprint. Aici vor veni alertele site-urilor.';

/**
 * The three steps behind the admin page's Telegram buttons.
 *
 * @param deps.telegram from createTelegram()
 * @param deps.settings { get(): Promise<object>, set(value): Promise<void> } — where the link is kept
 * @param deps.now      () => ms
 */
function createLinker({ telegram, settings, now = Date.now }) {
  /** "Leagă Telegram": a fresh one-time code, valid ten minutes. */
  async function start() {
    const me = await telegram.getMe();
    if (!me.username) throw new TelegramError('NO_USERNAME', 'Botul nu are un nume de utilizator');
    const at = now();
    const code = newLinkCode();
    const link = (await settings.get()) || {};
    await settings.set({ ...link, botUsername: me.username, linkCode: code, linkCodeAt: at });
    return {
      botUsername: me.username,
      code,
      expiresAt: at + LINK_CODE_MINUTES * 60000,
      openUrl: `https://t.me/${encodeURIComponent(me.username)}?start=${code}`,
    };
  }

  /**
   * "Verifică": looks for the code among the bot's pending private messages.
   * On success the chat is stored and a confirmation is sent to it.
   * @returns {{ linked: true, chatLabel: string } | { linked: false, reason: 'no_code' | 'expired' | 'not_found' }}
   */
  async function verify() {
    const at = now();
    const link = (await settings.get()) || {};
    if (!link.linkCode || !link.linkCodeAt) return { linked: false, reason: 'no_code' };
    const { linkCode, linkCodeAt, ...rest } = link;
    if (at - linkCodeAt > LINK_CODE_MINUTES * 60000) {
      await settings.set(rest);
      return { linked: false, reason: 'expired' };
    }
    const found = await telegram.findLinkMessage(linkCode, { offset: link.updateOffset, notBefore: linkCodeAt - 60000 });
    const updateOffset = found.nextOffset === undefined ? link.updateOffset : found.nextOffset;
    if (!found.chat) {
      await settings.set({ ...link, updateOffset });
      return { linked: false, reason: 'not_found' };
    }
    // The confirmation goes first: a chat the bot cannot write to is not linked.
    await telegram.sendMessage(found.chat.id, LINKED_TEXT);
    await settings.set({
      botUsername: link.botUsername || null,
      chatId: found.chat.id,
      chatLabel: found.chat.label,
      linkedAt: at,
      updateOffset,
    });
    return { linked: true, chatLabel: found.chat.label };
  }

  /** "Dezleagă": forgets the chat. */
  async function unlink() {
    const link = (await settings.get()) || {};
    await settings.set({ botUsername: link.botUsername || null, updateOffset: link.updateOffset });
  }

  return { start, verify, unlink };
}

module.exports = { createTelegram, createLinker, isTokenSet, newLinkCode, TelegramError, LINK_CODE_MINUTES };
