'use strict';
/* GET /api/whatsapp/process
   Prepara as mensagens de WhatsApp prontas para disparar (visto em public.v_ready_messages).
   O worker Baileys (futuro, rodando em VM 24h) consome este endpoint para montar
   e enviar as mensagens.
   
   Flag WHATSAPP_AUTO_ENABLED:
     - ausente ou diferente de 'true': WhatsApp automático DESLIGADO (offline).
       O endpoint lista/monta as mensagens, mas NÃO dispara nada.
     - 'true': dispara (quando o worker Baileys estiver integrado aqui).

   Requer SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY (service_role só no servidor). */

const { ok, fail, handler, dbFrom } = require('../_lib/http');

function isEnabled() { return process.env.WHATSAPP_AUTO_ENABLED === 'true'; }

function mountMessage(m) {
  const firstName = String(m.customer_name || m.name || '').split(' ')[0] || '';
  const corpo = m.body || `Oi, ${firstName}! Você tem uma mensagem da AgendaLux.`;
  return {
    id: m.id,
    tenant_slug: m.slug || '',
    to: m.to_e164 || '',            /* destino (E.164, só dígitos) */
    from: m.from_e164 || '',        /* whatsapp_e164 do tenant */
    country: m.country || '',
    booking_id: m.booking_id || null,
    kind: m.kind || 'reminder',
    body: corpo,
    scheduled_for: m.scheduled_for || null,
    status: m.status || 'pending'
  };
}

module.exports = handler(async (req, res) => {
  if ((req.method || 'GET').toUpperCase() !== 'GET') {
    return fail(res, 405, 'Método não permitido');
  }

  const db = dbFrom(req);

  /* mensagens pendentes e já na hora de disparar */
  const { data, error } = await db.from('v_ready_messages').select('*').order('scheduled_for', { ascending: true });
  if (error) {
    console.error('[whatsapp/process]', error);
    return fail(res, 500, 'Não foi possível ler a fila de mensagens');
  }

  const messages = (data || []).map(mountMessage);

  if (!isEnabled()) {
    /* OFFLINE: WhatsApp automático desligado até existir a VM do worker Baileys */
    return ok(res, {
      ok: true,
      enabled: false,
      offline: true,
      reason: 'whatsapp_automatico_desligado',
      total: messages.length,
      mensagens: messages,
      aviso: 'Defina WHATSAPP_AUTO_ENABLED=true e rode o worker Baileys para habilitar o envio.'
    });
  }

  /* AQUI o worker Baileys faria o envio real de cada mensagem e marcaria status='sent'. */
  return ok(res, {
    ok: true,
    enabled: true,
    total: messages.length,
    mensagens: messages
  });
});
