/**
 * HTML email templates for notifications
 */

function escapeHtml(s) {
  if (typeof s !== 'string') return '';
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function contractGenerated({ signUrl, contractNumber, packageName, clientName }) {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Contract Ready</title></head>
<body style="font-family: system-ui, sans-serif; line-height: 1.6; color: #333; max-width: 560px; margin: 0 auto; padding: 24px;">
  <h1 style="color: #0f1730;">Contract Ready to Sign</h1>
  <p>Hi ${clientName || 'there'},</p>
  <p>A new contract (${contractNumber}) for <strong>${packageName || 'your package'}</strong> has been prepared for you.</p>
  <p><a href="${signUrl}" style="display: inline-block; background: #00d0ff; color: #0f1730; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: 600;">Sign Contract</a></p>
  <p style="color: #666; font-size: 14px;">If the button doesn't work, copy and paste this link into your browser:<br><a href="${signUrl}">${signUrl}</a></p>
  <p style="color: #666; font-size: 12px; margin-top: 32px;">— The Blueprint</p>
</body>
</html>`;
}

function contractSigned({ contractNumber, clientName, templateTitle, signedAt }) {
  const signedLabel = signedAt
    ? new Date(signedAt).toLocaleString('ro-RO')
    : new Date().toLocaleString('ro-RO');
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Contract Signed</title></head>
<body style="font-family: system-ui, sans-serif; line-height: 1.6; color: #333; max-width: 560px; margin: 0 auto; padding: 24px;">
  <h1 style="color: #0f1730;">Contract semnat</h1>
  <p><strong>${escapeHtml(clientName || 'Un client')}</strong> a semnat contractul <strong>${escapeHtml(contractNumber)}</strong>.</p>
  ${templateTitle ? `<p><strong>Șablon:</strong> ${escapeHtml(templateTitle)}</p>` : ''}
  <p><strong>Data semnării:</strong> ${escapeHtml(signedLabel)}</p>
  <p style="color: #666; font-size: 12px; margin-top: 32px;">— Blueprint Studio Works</p>
</body>
</html>`;
}

function contractSignedClient({
  clientName,
  contractNumber,
  templateTitle,
  signedAt,
  contractsUrl,
  termsUrl,
  summaryExcerpt,
}) {
  const signedLabel = signedAt
    ? new Date(signedAt).toLocaleString('ro-RO')
    : new Date().toLocaleString('ro-RO');
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Contractul tău a fost semnat</title></head>
<body style="font-family: system-ui, sans-serif; line-height: 1.6; color: #333; max-width: 560px; margin: 0 auto; padding: 24px;">
  <h1 style="color: #0f1730;">Contract semnat cu succes</h1>
  <p>Bună ${escapeHtml(clientName || '')},</p>
  <p>Contractul tău a fost semnat electronic și înregistrat în portalul Blueprint Studio Works.</p>
  <table style="width: 100%; border-collapse: collapse; margin: 20px 0; background: #f4f7fb; border-radius: 8px;">
    <tr><td style="padding: 12px 16px; font-weight: 600; color: #555;">Număr contract</td><td style="padding: 12px 16px;">${escapeHtml(contractNumber)}</td></tr>
    ${templateTitle ? `<tr><td style="padding: 12px 16px; font-weight: 600; color: #555;">Document</td><td style="padding: 12px 16px;">${escapeHtml(templateTitle)}</td></tr>` : ''}
    <tr><td style="padding: 12px 16px; font-weight: 600; color: #555;">Semnat la</td><td style="padding: 12px 16px;">${escapeHtml(signedLabel)}</td></tr>
  </table>
  ${summaryExcerpt ? `<p style="color: #555; font-size: 14px;"><strong>Rezumat:</strong> ${escapeHtml(summaryExcerpt)}</p>` : ''}
  <p>PDF-ul semnat este atașat la acest email. Poți descărca oricând o copie din portal:</p>
  <p><a href="${contractsUrl}" style="display: inline-block; background: #00d0ff; color: #0f1730; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: 600;">Deschide contractele mele</a></p>
  <p style="color: #666; font-size: 14px;">Semnarea electronică s-a făcut conform <a href="${termsUrl}">Termenilor și Condițiilor</a> Blueprint Studio Works.</p>
  <p style="color: #666; font-size: 12px; margin-top: 32px;">— Blueprint Studio Works</p>
</body>
</html>`;
}

function feedbackSubmitted({ clientName, clientEmail, subject, messagePreview }) {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>New Feedback</title></head>
<body style="font-family: system-ui, sans-serif; line-height: 1.6; color: #333; max-width: 560px; margin: 0 auto; padding: 24px;">
  <h1 style="color: #0f1730;">New Feedback Received</h1>
  <p>From: <strong>${clientName || clientEmail}</strong> (${clientEmail})</p>
  ${subject ? `<p>Subject: ${subject}</p>` : ''}
  <p>${messagePreview}</p>
  <p style="color: #666; font-size: 12px; margin-top: 32px;">— The Blueprint</p>
</body>
</html>`;
}

function feedbackReplied({ adminReply }) {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Admin Replied to Your Feedback</title></head>
<body style="font-family: system-ui, sans-serif; line-height: 1.6; color: #333; max-width: 560px; margin: 0 auto; padding: 24px;">
  <h1 style="color: #0f1730;">Reply to Your Feedback</h1>
  <p>Your admin has replied to your feedback:</p>
  <div style="background: #f4f7fb; padding: 16px; border-radius: 8px; margin: 16px 0;">${escapeHtml(adminReply).replace(/\n/g, '<br>')}</div>
  <p style="color: #666; font-size: 12px; margin-top: 32px;">— The Blueprint</p>
</body>
</html>`;
}

function packageAssigned({ packageName, clientName }) {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Package Assigned</title></head>
<body style="font-family: system-ui, sans-serif; line-height: 1.6; color: #333; max-width: 560px; margin: 0 auto; padding: 24px;">
  <h1 style="color: #0f1730;">New Package Assigned</h1>
  <p>Hi ${clientName || 'there'},</p>
  <p>The package <strong>${packageName}</strong> has been assigned to you. You may need to sign a contract to activate it.</p>
  <p style="color: #666; font-size: 12px; margin-top: 32px;">— The Blueprint</p>
</body>
</html>`;
}

function contactFormReceived({ fullName, email, phone, siteName, domain, packageLabel, packagePrice, servicesSummary, totalEstimate, description }) {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>New Contact Form</title></head>
<body style="font-family: system-ui, sans-serif; line-height: 1.6; color: #333; max-width: 560px; margin: 0 auto; padding: 24px;">
  <h1 style="color: #0f1730;">New Project Inquiry</h1>
  <table style="width: 100%; border-collapse: collapse; margin: 16px 0;">
    <tr><td style="padding: 8px; font-weight: 600; color: #555;">Name</td><td style="padding: 8px;">${escapeHtml(fullName)}</td></tr>
    <tr style="background: #f9fafb;"><td style="padding: 8px; font-weight: 600; color: #555;">Email</td><td style="padding: 8px;"><a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></td></tr>
    <tr><td style="padding: 8px; font-weight: 600; color: #555;">Phone</td><td style="padding: 8px;">${escapeHtml(phone)}</td></tr>
    <tr style="background: #f9fafb;"><td style="padding: 8px; font-weight: 600; color: #555;">Site Name</td><td style="padding: 8px;">${escapeHtml(siteName || '—')}</td></tr>
    <tr><td style="padding: 8px; font-weight: 600; color: #555;">Domain</td><td style="padding: 8px;">${escapeHtml(domain || '—')}</td></tr>
    <tr style="background: #f9fafb;"><td style="padding: 8px; font-weight: 600; color: #555;">Package</td><td style="padding: 8px;">${escapeHtml(packageLabel)} (${escapeHtml(packagePrice)})</td></tr>
    <tr><td style="padding: 8px; font-weight: 600; color: #555;">Services</td><td style="padding: 8px;">${escapeHtml(servicesSummary)}</td></tr>
    <tr style="background: #f9fafb;"><td style="padding: 8px; font-weight: 600; color: #555;">Initial pricing guidance</td><td style="padding: 8px; font-weight: 700; color: #0f1730;">${escapeHtml(totalEstimate)}</td></tr>
  </table>
  ${description ? `<div style="background: #f4f7fb; padding: 16px; border-radius: 8px; margin: 16px 0;"><strong>Project description:</strong><br>${escapeHtml(description).replace(/\n/g, '<br>')}</div>` : ''}
  <p style="color: #666; font-size: 12px; margin-top: 32px;">— The Blueprint</p>
</body>
</html>`;
}

function contactAutoReply({ fullName }) {
  const firstName = String(fullName || '').trim().split(/\s+/)[0];
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Inquiry received</title></head>
<body style="font-family: system-ui, sans-serif; line-height: 1.6; color: #333; max-width: 560px; margin: 0 auto; padding: 24px;">
  <h1 style="color: #0f1730;">We received your inquiry</h1>
  <p>Hi ${escapeHtml(firstName || 'there')},</p>
  <p>Thank you for reaching out to Blueprint Studio Works. We will reply within 2-5 days and see how we can make your vision come to life.</p>
  <p style="color: #666; font-size: 14px;">Package prices are starting points only; the final scope and quote will be confirmed after we understand the functionality, content, and direction your project needs.</p>
  <p style="color: #666; font-size: 12px; margin-top: 32px;">— Blueprint Studio Works</p>
</body>
</html>`;
}

function publicFeedbackReceived({ pageName, siteName, feedback, timestamp }) {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Public Feedback</title></head>
<body style="font-family: system-ui, sans-serif; line-height: 1.6; color: #333; max-width: 560px; margin: 0 auto; padding: 24px;">
  <h1 style="color: #0f1730;">New Feedback</h1>
  <p><strong>Site:</strong> ${escapeHtml(siteName || 'Blueprint Studio Works')}</p>
  <p><strong>Page:</strong> ${escapeHtml(pageName || '—')}</p>
  <div style="background: #f4f7fb; padding: 16px; border-radius: 8px; margin: 16px 0;">${escapeHtml(feedback).replace(/\n/g, '<br>')}</div>
  <p style="color: #999; font-size: 12px;">${escapeHtml(timestamp || new Date().toISOString())}</p>
  <p style="color: #666; font-size: 12px; margin-top: 32px;">— The Blueprint</p>
</body>
</html>`;
}

function passwordReset({ resetUrl, name }) {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Reset your password</title></head>
<body style="font-family: system-ui, sans-serif; line-height: 1.6; color: #333; max-width: 560px; margin: 0 auto; padding: 24px;">
  <h1 style="color: #0f1730;">Resetare parolă</h1>
  <p>Bună ${escapeHtml(name || '')},</p>
  <p>Am primit o cerere de resetare a parolei pentru contul tău Blueprint Studio Works. Apasă butonul de mai jos pentru a seta o parolă nouă:</p>
  <p><a href="${resetUrl}" style="display: inline-block; background: #00d0ff; color: #0f1730; padding: 12px 24px; text-decoration: none; border-radius: 8px; font-weight: 600;">Setează parolă nouă</a></p>
  <p style="color: #666; font-size: 14px;">Dacă butonul nu funcționează, copiază acest link în browser:<br><a href="${resetUrl}">${resetUrl}</a></p>
  <p style="color: #666; font-size: 14px;">Linkul expiră în <strong>60 de minute</strong> și poate fi folosit o singură dată.</p>
  <p style="color: #666; font-size: 14px;">Dacă nu tu ai cerut asta, ignoră acest email — parola ta rămâne neschimbată.</p>
  <p style="color: #666; font-size: 12px; margin-top: 32px;">— Blueprint Studio Works</p>
</body>
</html>`;
}

function passwordChanged({ name }) {
  return `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>Password changed</title></head>
<body style="font-family: system-ui, sans-serif; line-height: 1.6; color: #333; max-width: 560px; margin: 0 auto; padding: 24px;">
  <h1 style="color: #0f1730;">Parolă schimbată</h1>
  <p>Bună ${escapeHtml(name || '')},</p>
  <p>Parola contului tău Blueprint Studio Works a fost schimbată cu succes pe ${escapeHtml(new Date().toLocaleString('ro-RO'))}.</p>
  <p style="color: #b00020; font-size: 14px;"><strong>Nu tu ai făcut asta?</strong> Contactează-ne imediat la adresa din footer pentru a-ți securiza contul.</p>
  <p style="color: #666; font-size: 12px; margin-top: 32px;">— Blueprint Studio Works</p>
</body>
</html>`;
}

module.exports = {
  contractGenerated,
  contractSigned,
  contractSignedClient,
  feedbackSubmitted,
  feedbackReplied,
  packageAssigned,
  contactFormReceived,
  contactAutoReply,
  publicFeedbackReceived,
  passwordReset,
  passwordChanged,
};
