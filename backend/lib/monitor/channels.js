/**
 * Where an alert goes: e-mail (through lib/email.js, to MONITOR_ALERT_EMAIL)
 * and, when a chat is linked, the Telegram bot. One message per event to
 * every channel that is on.
 *
 * `send` never throws. It reports, per channel, 'sent', 'failed' or 'off',
 * and `delivered`: true when at least one channel took the message, or when
 * no channel is on at all (then there is nobody to tell and nothing to retry).
 */
const emailLib = require('../email');
const store = require('./store');
const { toHtml } = require('./messages');
const { createTelegram, isTokenSet } = require('./telegram');

const TELEGRAM_SETTING = 'telegram';
const ADDRESS = /^[^\s@,]+@[^\s@,]+\.[^\s@,]+$/;

/** The alert address(es) from the environment; empty when e-mail is off. */
function alertRecipients() {
  return String(process.env.MONITOR_ALERT_EMAIL || '')
    .split(',')
    .map((part) => part.trim())
    .filter((part) => ADDRESS.test(part));
}

/** "a•••@example.ro": enough to recognise the address, not to read it off a screenshot. */
function maskAddress(address) {
  const at = address.indexOf('@');
  return `${address.slice(0, 1)}•••${address.slice(at)}`;
}

/**
 * @param deps.sendEmail (to, subject, html) => Promise — defaults to lib/email.js
 * @param deps.telegram  from createTelegram() — tests pass a fake
 * @param deps.emailReady () => boolean — is SMTP configured
 */
function createChannels(deps = {}) {
  const sendEmail = deps.sendEmail || emailLib.sendEmail;
  const emailReady = deps.emailReady || emailLib.isEmailConfigured;
  const telegram = deps.telegram || createTelegram();
  const log = deps.log || (() => {});

  async function telegramLink(db) {
    return (await store.getSetting(db, TELEGRAM_SETTING)) || {};
  }

  /** What the admin page shows about each channel. No secrets, no full address. */
  async function status(db) {
    const recipients = alertRecipients();
    const link = await telegramLink(db);
    return {
      email: {
        on: recipients.length > 0 && emailReady(),
        addressSet: recipients.length > 0,
        smtpReady: emailReady(),
        to: recipients.map(maskAddress),
      },
      telegram: {
        on: isTokenSet() && link.chatId != null,
        tokenSet: isTokenSet(),
        linked: link.chatId != null,
        chatLabel: link.chatId != null ? link.chatLabel || 'chat privat' : null,
        botUsername: link.botUsername || null,
      },
    };
  }

  /**
   * @param message { subject, text }
   * @param options.only 'email' | 'telegram' — a test message for one channel
   */
  async function send(db, message, options = {}) {
    const result = { email: 'off', telegram: 'off', delivered: false, errors: {} };
    const recipients = alertRecipients();

    if (options.only !== 'telegram' && recipients.length > 0 && emailReady()) {
      try {
        await sendEmail(recipients.join(', '), message.subject, toHtml(message));
        result.email = 'sent';
      } catch (err) {
        result.email = 'failed';
        result.errors.email = String((err && err.code) || 'EMAIL_SEND_FAILED');
        log(`[monitor] e-mail not sent (${result.errors.email})`);
      }
    }

    if (options.only !== 'email' && isTokenSet()) {
      let link = {};
      try {
        link = await telegramLink(db);
      } catch {
        link = {};
      }
      if (link.chatId != null) {
        try {
          await telegram.sendMessage(link.chatId, message.text);
          result.telegram = 'sent';
        } catch (err) {
          result.telegram = 'failed';
          result.errors.telegram = String((err && err.message) || 'Telegram nu a răspuns');
          log(`[monitor] Telegram message not sent (${String((err && err.code) || 'error')})`);
        }
      }
    }

    const tried = [result.email, result.telegram].filter((value) => value !== 'off');
    result.delivered = tried.length === 0 || tried.includes('sent');
    return result;
  }

  return { status, send };
}

module.exports = { createChannels, alertRecipients, maskAddress, TELEGRAM_SETTING };
