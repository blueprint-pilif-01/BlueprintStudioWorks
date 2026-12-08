/**
 * The words of an alert: short Romanian text — which site, what is wrong in
 * plain words, since when, and where to look. One text serves both channels
 * (the e-mail gets the same lines as HTML).
 *
 * Nothing here may carry a site key; the texts are built only from the site's
 * name, the hub's own reasons and what the summary reported.
 */
const TIME_ZONE = 'Europe/Bucharest';
const MAX_DIGEST_LINES = 10;

const KIND_LABELS = {
  server_error: 'Eroare de server',
  browser_error: 'Eroare în browser',
  job_failed: 'Sarcină programată eșuată',
  email_failed: 'E-mail netrimis',
  payment_unclear: 'Plată cu rezultat neclar',
  other: 'Altă problemă',
};

function kindLabel(kind) {
  return KIND_LABELS[kind] || `Altă problemă (${kind})`;
}

const dateTime = new Intl.DateTimeFormat('ro-RO', {
  timeZone: TIME_ZONE,
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});
const timeOnly = new Intl.DateTimeFormat('ro-RO', { timeZone: TIME_ZONE, hour: '2-digit', minute: '2-digit' });
const dayOnly = new Intl.DateTimeFormat('ro-RO', { timeZone: TIME_ZONE, day: 'numeric', month: 'short', year: 'numeric' });

/** "7 dec., 14:32" in Romanian time. */
function formatTime(ms) {
  return dateTime.format(new Date(ms));
}

/** "14:32" when it is the same day as `now`, otherwise "7 dec., 14:32". */
function formatTimeNear(ms, now) {
  return dayOnly.format(new Date(ms)) === dayOnly.format(new Date(now)) ? timeOnly.format(new Date(ms)) : formatTime(ms);
}

// Romanian counts: 1 minut, 2 minute, 19 minute, 20 de minute, 101 minute, 120 de minute.
function count(n, one, many) {
  if (n === 1) return one;
  const tail = n % 100;
  return `${n} ${n >= 20 && (tail === 0 || tail >= 20) ? 'de ' : ''}${many}`;
}

/** "sub un minut", "38 de minute", "o oră și 5 minute", "2 zile și 3 ore". */
function formatDuration(ms) {
  const minutes = Math.floor(Math.max(0, ms) / 60000);
  if (minutes < 1) return 'sub un minut';
  if (minutes < 60) return count(minutes, 'un minut', 'minute');
  const hours = Math.floor(minutes / 60);
  if (hours < 24) {
    const rest = minutes % 60;
    return count(hours, 'o oră', 'ore') + (rest ? ` și ${count(rest, 'un minut', 'minute')}` : '');
  }
  const days = Math.floor(hours / 24);
  const rest = hours % 24;
  return count(days, 'o zi', 'zile') + (rest ? ` și ${count(rest, 'o oră', 'ore')}` : '');
}

function capitalize(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/** The lines that say what is wrong, from a site's observed state. */
function reasonLines(observed) {
  const lines = [];
  for (const check of (observed && observed.failingChecks) || []) {
    lines.push(`• ${check.label}${check.detail ? `: ${check.detail}` : ''}`);
  }
  if (observed && observed.error) lines.push(observed.state === 'down' ? `Motiv: ${observed.error}.` : `${capitalize(observed.error)}.`);
  return lines;
}

function withLink(lines, adminUrl) {
  return (adminUrl ? [...lines, `Detalii: ${adminUrl}`] : lines).join('\n');
}

/**
 * @param event    from rules.decideState
 * @param site     { name }
 * @param observed { state, error, failingChecks }
 */
function stateMessage(event, site, observed, { now, adminUrl }) {
  const name = site.name;
  if (event.type === 'recovered') {
    return {
      type: 'recovered',
      subject: `${name} și-a revenit`,
      text: withLink(
        [`${name} și-a revenit la ${formatTime(event.recoveredAt)}. A durat ${formatDuration(event.durationMs)} (din ${formatTime(event.badSince)}).`],
        adminUrl
      ),
    };
  }
  const down = event.state === 'down';
  if (event.type === 'reminder') {
    const start = down ? event.since : event.badSince;
    return {
      type: 'reminder',
      subject: down ? `${name} tot nu răspunde` : `${name} are în continuare probleme`,
      text: withLink(
        [
          down
            ? `${name} tot nu răspunde, de ${formatDuration(now - start)} (din ${formatTime(start)}).`
            : `${name} are în continuare probleme, de ${formatDuration(now - start)} (din ${formatTime(start)}).`,
          ...reasonLines(observed),
        ],
        adminUrl
      ),
    };
  }
  if (down) {
    return {
      type: 'down',
      subject: `${name} nu răspunde`,
      text: withLink([`${name} nu răspunde din ${formatTime(event.since)}.`, ...reasonLines(observed)], adminUrl),
    };
  }
  return {
    type: 'degraded',
    subject: `${name} are probleme`,
    text: withLink([`${name} are probleme din ${formatTime(event.badSince)}.`, ...reasonLines(observed)], adminUrl),
  };
}

/** One message for all the incident groups not announced yet. */
function digestMessage(site, groups, { now, adminUrl }) {
  const name = site.name;
  const title = groups.length === 1 ? 'o eroare nouă' : `${count(groups.length, 'o eroare nouă', 'erori noi')}`;
  const lines = [`${name}: ${title}.`];
  for (const group of groups.slice(0, MAX_DIGEST_LINES)) {
    const times = group.count === 1 ? 'o dată' : `de ${count(group.count, 'o dată', 'ori')}`;
    lines.push(
      `• ${kindLabel(group.kind)}: ${group.summary}${group.detail ? ` (${group.detail})` : ''} — ${times} în ultimele 24 h, ultima la ${formatTimeNear(group.lastAt, now)}`
    );
  }
  if (groups.length > MAX_DIGEST_LINES) lines.push(`… și încă ${groups.length - MAX_DIGEST_LINES}.`);
  return { type: 'digest', subject: `${name}: ${title}`, text: withLink(lines, adminUrl) };
}

function testMessage({ adminUrl }) {
  return {
    type: 'test',
    subject: 'Mesaj de probă din hub-ul Blueprint',
    text: withLink(['Acesta este un mesaj de probă din pagina Monitorizare. Pe aici vor veni alertele site-urilor.'], adminUrl),
  };
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/** The same lines as a plain HTML e-mail, in the look of lib/email-templates.js. */
function toHtml(message) {
  const lines = message.text.split('\n').map((line) => {
    const link = /^Detalii: (https?:\/\/\S+)$/.exec(line);
    if (link) return `<p style="margin: 20px 0 0;"><a href="${escapeHtml(link[1])}" style="color: #2c5ab4;">Deschide pagina Monitorizare</a></p>`;
    return `<p style="margin: 0 0 8px;">${escapeHtml(line)}</p>`;
  });
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${escapeHtml(message.subject)}</title></head>
<body style="font-family: system-ui, sans-serif; line-height: 1.6; color: #333; max-width: 560px; margin: 0 auto; padding: 24px;">
  <h1 style="color: #0f1730; font-size: 20px;">${escapeHtml(message.subject)}</h1>
  ${lines.join('\n  ')}
  <p style="color: #666; font-size: 12px; margin-top: 32px;">— Monitorizare, Blueprint Studio Works</p>
</body>
</html>`;
}

/** Where the admin page is, from the same variable the reset e-mails use. */
function adminPageUrl() {
  const base = String(process.env.FRONTEND_URL || '').split(',')[0].trim().replace(/\/+$/, '');
  return base ? `${base}/admin/monitoring` : '';
}

module.exports = {
  stateMessage,
  digestMessage,
  testMessage,
  toHtml,
  adminPageUrl,
  kindLabel,
  formatTime,
  formatDuration,
  KIND_LABELS,
};
