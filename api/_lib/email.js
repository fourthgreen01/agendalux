'use strict';
/* ═══════════════════════════════════════════════════════════════════════════════
   E-MAIL — cliente SMTP Brevo (só no servidor)
   Variáveis de ambiente:
     BREVO_SMTP_HOST   (ex: smtp.brevo.com)
     BREVO_SMTP_PORT   (587 | 465 | 2525 | 8889)
     BREVO_SMTP_USER   (login SMTP do Brevo)
     BREVO_SMTP_PASS   (senha SMTP do Brevo)
     BREVO_FROM_EMAIL  (remetente, ex: contato@empresa.com)
     BREVO_FROM_NAME   (nome do remetente, ex: AgendaLux)
   Se faltar alguma variável, o envio é pulado com log — nunca derruba o fluxo.
   ═══════════════════════════════════════════════════════════════════════════════ */

const nodemailer = require('nodemailer');

let _transporter = null;

function transporter() {
  if (_transporter) return _transporter;
  const host = process.env.BREVO_SMTP_HOST || '';
  const port = Number(process.env.BREVO_SMTP_PORT) || 587;
  const user = process.env.BREVO_SMTP_USER || '';
  const pass = process.env.BREVO_SMTP_PASS || '';
  if (!host || !user || !pass) return null; /* não configurado */
  _transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass }
  });
  return _transporter;
}

function configured() { return !!transporter(); }

/* Envia um e-mail genérico. Devolve {ok, messageId} ou {ok:false, skipped|error}. */
async function sendMail({to, subject, html, text}) {
  const tr = transporter();
  if (!tr) {
    console.error('[email] Brevo não configurado (BREVO_SMTP_* / BREVO_FROM_*)');
    return { ok: false, skipped: true, reason: 'nao_configurado' };
  }
  const from = `"${process.env.BREVO_FROM_NAME || 'AgendaLux'}" <${process.env.BREVO_FROM_EMAIL || ''}>`;
  try {
    const info = await tr.sendMail({ from, to, subject, html, text });
    return { ok: true, messageId: info.messageId };
  } catch (e) {
    console.error('[email] falha no envio via Brevo:', e.message);
    return { ok: false, error: e.message };
  }
}

/* ─────────────────────── data/hora do agendamento no fuso do tenant ───────── */
/* Constrói o instante (UTC) de "dateStr timeStr" interpretado no fuso tz,
   igual ao que o trigger enqueue_reminder faz no Postgres. */
function wallPseudoUtc(instant, tz) {
  /* Wall-clock de `instant` no fuso tz, expressa como um instante pseudo-UTC.
     Date.UTC(...) dos componentes do fuso = instant + offset desse fuso. */
  const df = new Intl.DateTimeFormat('en-CA', {
    timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
    fractionalSecondDigits: 3
  });
  const p = df.formatToParts(instant);
  const get = (t) => Number(p.find((x) => x.type === t).value);
  const frac = p.find((x) => x.type === 'fractionalSecond');
  const ms = frac ? Number('0.' + frac.value) * 1000 : 0;
  return Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'), ms);
}

function instantInTz(dateStr, timeStr, tz) {
  const tz0 = tz || 'America/Sao_Paulo';
  const x0 = new Date(`${dateStr}T${timeStr}:00Z`); /* palpite: wall clock lido como UTC */
  const offset = wallPseudoUtc(x0, tz0) - x0.getTime(); /* offset real do fuso em ms */
  return new Date(x0.getTime() - offset); /* instante cujo wall-clock em tz é dateStr timeStr */
}

/* ─────────────────────── conteúdo dos e-mails ─────────────────────────────── */

function pageHtml({title, preheader, body, company}) {
  const name = company && company.name ? company.name : 'AgendaLux';
  return `<!DOCTYPE html>
<html lang="pt-BR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<body style="margin:0;padding:0;background:#F4EFE6;font-family:sans-serif,system-ui;color:#1D1A16;">
  <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%">
    <tr>
      <td align="center" style="padding:24px 12px;">
        <table role="presentation" cellspacing="0" cellpadding="0" border="0" width="100%"
            style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;">
          <tr>
            <td align="center" style="background:#B4652E;padding:24px 20px;">
              <h1 style="margin:0;font-size:20px;color:#ffffff;font-weight:700;letter-spacing:0.4px;">
                ${title}
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 20px;color:#1D1A16;font-size:15px;line-height:1.6;">
              ${preheader ? `<p style="margin:0 0 12px 0;color:#6E6458;font-size:14px;">${preheader}</p>` : ''}
              ${body}
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:20px;color:#8A7F72;font-size:12px;line-height:1.5;">
              ${name} — AgendaLux<br>
              Este é um e-mail automático, não responda a ele.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

function fmtDateBR(dateStr) {
  const [y, mo, d] = String(dateStr).split('-');
  return `${d}/${mo}/${y}`;
}

function bookingConfirmation({booking, tenant}) {
  const company = tenant && tenant.name ? {name: tenant.name} : {name: 'AgendaLux'};
  const title = 'Confirmação de agendamento';
  const preheader = `Olá, ${booking.customer_name.split(' ')[0]}! Seu horário está confirmado.`;
  const body = `
    <p style="margin:0 0 12px 0;">Seu agendamento foi confirmado com ${company.name}:</p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:12px 0;">
      <tr><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;"><b>Serviço:</b></td><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;">${booking.service_name}</td></tr>
      <tr><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;"><b>Profissional:</b></td><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;">${booking.staff_name}</td></tr>
      <tr><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;"><b>Data e horário:</b></td><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;">${fmtDateBR(booking.date)} às ${booking.time}</td></tr>
      <tr><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;"><b>Valor:</b></td><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;">R$ ${Number(booking.price || 0).toFixed(2)}</td></tr>
    </table>
    <p style="margin:0 0 12px 0;">Chegue com alguns minutos de antecedência. Em caso de imprevisto, entre em contato para remarcar.</p>
    ${booking.notes ? `<p style="margin:0 0 12px 0;"><b>Observações:</b> ${booking.notes}</p>` : ''}
  `;
  return {
    subject: `${company.name} — agendamento confirmado para ${fmtDateBR(booking.date)} às ${booking.time}`,
    html: pageHtml({title, preheader, body, company}),
    text: `Olá ${booking.customer_name.split(' ')[0]}, seu agendamento com ${company.name} está confirmado: ${booking.service_name} com ${booking.staff_name} em ${fmtDateBR(booking.date)} às ${booking.time}. Valor: R$ ${Number(booking.price || 0).toFixed(2)}.`
  };
}

function bookingReminder({booking, tenant}) {
  const company = tenant && tenant.name ? {name: tenant.name} : {name: 'AgendaLux'};
  const title = 'Lembrete: seu agendamento é daqui a 2 horas';
  const preheader = `Olá, ${booking.customer_name.split(' ')[0]}! Não esqueça do seu horário.`;
  const body = `
    <p style="margin:0 0 12px 0;">Lembrete: seu agendamento com ${company.name} começa daqui a 2 horas.</p>
    <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:12px 0;">
      <tr><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;"><b>Serviço:</b></td><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;">${booking.service_name}</td></tr>
      <tr><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;"><b>Profissional:</b></td><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;">${booking.staff_name}</td></tr>
      <tr><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;"><b>Data e horário:</b></td><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;">${fmtDateBR(booking.date)} às ${booking.time}</td></tr>
    </table>
    <p style="margin:0 0 12px 0;">Se precisar cancelar ou remarcar, avise com antecedência.</p>
  `;
  return {
    subject: `Lembrete — ${company.name}: ${booking.service_name} daqui a 2 horas`,
    html: pageHtml({title, preheader, body, company}),
    text: `Olá ${booking.customer_name.split(' ')[0]}, lembrete: seu ${booking.service_name} com ${booking.staff_name} na ${company.name} é em ${fmtDateBR(booking.date)} às ${booking.time}, daqui a 2 horas.`
  };
}

/* ─────────────────────── disparo após criar agendamento ───────────────────── */

/* E-mail de confirmação ao cliente (disparado logo após o agendamento). */
async function sendBookingConfirmation({booking, tenant}) {
  const email = String(booking.customer_email || '').toLowerCase();
  if (!email) return { ok: false, skipped: true, reason: 'sem_email' };
  const {subject, html, text} = bookingConfirmation({booking, tenant});
  return sendMail({to: email, subject, html, text});
}

/* Enfileira (e tenta enviar) o e-mail de lembrete 2h antes do atendimento. */
async function enqueueBookingReminderEmail({db, booking, tenant}) {
  const email = String(booking.customer_email || '').toLowerCase();
  if (!email) return { ok: false, skipped: true, reason: 'sem_email' };
  const tz = (tenant && tenant.timezone) || 'America/Sao_Paulo';
  const at = instantInTz(booking.date, booking.time, tz);
  at.setHours(at.getHours() - 2);
  const scheduledFor = new Date(Math.max(at.getTime(), Date.now())).toISOString();
  const tzName = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const {subject} = bookingReminder({booking, tenant});
  const body = `Oi, ${booking.customer_name.split(' ')[0]}! Lembrete: ${booking.service_name} em ${fmtDateBR(booking.date)} às ${booking.time}. Até logo!`;
  try {
    const {error} = await db.from('message_queue').insert({
      tenant_id: booking.tenant_id,
      booking_id: booking.id,
      to_e164: '',
      kind: 'reminder',
      channel: 'email',
      to_email: email,
      body,
      scheduled_for: scheduledFor,
      status: 'pending'
    });
    if (error) throw error;
    return { ok: true, scheduled_for: scheduledFor };
  } catch (e) {
    console.error('[email] falha ao enfileirar lembrete:', e.message);
    return { ok: false, error: e.message };
  }
}

/* Processa a fila de e-mails pendentes (chamado por um cron/worker).
   Devolve {processed, sent, failed}. */
async function processEmailQueue(db) {
  const now = new Date().toISOString();
  const {data: rows, error} = await db.from('message_queue')
    .select('*')
    .eq('channel', 'email')
    .eq('status', 'pending')
    .lte('scheduled_for', now)
    .order('scheduled_for', {ascending: true})
    .limit(100);
  if (error) throw error;
  let sent = 0, failed = 0;
  for (const row of (rows || [])) {
    let to = String(row.to_email || '');
    let subject = 'AgendaLux';
    let html = row.body;
    let text = row.body;
    if (!to) {
      /* fallback: tentativa de recuperar o e-mail do agendamento */
      const {data: b} = await db.from('bookings').select('customer_email').eq('id', row.booking_id).maybeSingle();
      to = String((b && b.customer_email) || '');
    }
    if (row.booking_id) {
      const {data: b} = await db.from('bookings').select('customer_name, service_name, staff_name, date, time, tenant_id').eq('id', row.booking_id).maybeSingle();
      if (b) {
        subject = `Lembrete — seu ${b.service_name} é em ${fmtDateBR(b.date)} às ${b.time}`;
        html = pageHtml({
          title: 'Lembrete de agendamento',
          preheader: `Olá, ${(b.customer_name || '').split(' ')[0]}!`,
          body: `<p style="margin:0 0 12px 0;">Lembrete: seu agendamento começa daqui a pouco.</p>
            <table role="presentation" cellspacing="0" cellpadding="0" border="0" style="margin:12px 0;">
              <tr><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;"><b>Serviço:</b></td><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;">${b.service_name}</td></tr>
              <tr><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;"><b>Profissional:</b></td><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;">${b.staff_name}</td></tr>
              <tr><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;"><b>Data e horário:</b></td><td style="padding:6px 8px;background:#FDFAF3;border:1px solid #E2D9C8;">${fmtDateBR(b.date)} às ${b.time}</td></tr>
            </table>`,
          company: {name: 'AgendaLux'}
        });
        text = `Lembrete: ${b.service_name} com ${b.staff_name} em ${fmtDateBR(b.date)} às ${b.time}.`;
      }
    }
    const result = await sendMail({to, subject, html, text});
    const update = {
      attempts: (row.attempts || 0) + 1,
      last_error: result.ok ? '' : String(result.error || result.reason || 'falha'),
      sent_at: result.ok ? new Date().toISOString() : null,
      status: result.ok ? 'sent' : 'failed'
    };
    const {error: uerr} = await db.from('message_queue').update(update).eq('id', row.id);
    if (uerr) console.error('[email] falha ao atualizar fila:', uerr.message);
    if (result.ok) sent++; else failed++;
  }
  return { processed: (rows || []).length, sent, failed };
}

module.exports = {
  transporter, configured, sendMail, instantInTz,
  bookingConfirmation, bookingReminder,
  sendBookingConfirmation, enqueueBookingReminderEmail, processEmailQueue
};
