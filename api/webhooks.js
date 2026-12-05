'use strict';
/* POST /api/webhooks/expay
   Recebe webhooks da EXPAY (charge.paid, charge.failed, charge.refunded).
   References:
     - agendalux-<tenantId>-<plano>        (admin gera pagamento para empresa existente)
     - agendalux-novo-<slug>-<plano>       (landing page cria empresa nova)
   Quando charge.paid, ativa o plano do tenant.
   Endpoint aberto (servidor->servidor da Expay, sem Origin header). */

const crypto = require('crypto');
const { ok, fail, handler, readRawBody, dbFrom } = require('./_lib/http');

const EXPAY_WEBHOOK_SECRET = process.env.EXPAY_WEBHOOK_SECRET || '';

function verificarAssinaturaExpay(rawBody, signature) {
  if (!EXPAY_WEBHOOK_SECRET || !signature) return false;
  try {
    const hex = String(signature).startsWith('sha256=') ? String(signature).slice(7) : String(signature);
    const esperado = crypto.createHmac('sha256', EXPAY_WEBHOOK_SECRET).update(rawBody).digest('hex');
    const esperadoBuf = Buffer.from(esperado, 'hex');
    const recebidoBuf = Buffer.from(hex, 'hex');
    if (esperadoBuf.length !== recebidoBuf.length) return false;
    return crypto.timingSafeEqual(esperadoBuf, recebidoBuf);
  } catch (e) {
    return false;
  }
}

function diasDoPlano(plano) {
  return plano === 'anual' ? 365 : 30;
}

function estaPago(status, event) {
  const s = String(status || '').toLowerCase();
  const e = String(event || '').toLowerCase();
  return e === 'charge.paid' || s === 'paid' || s === 'approved';
}

function estaFalhou(status, event) {
  const s = String(status || '').toLowerCase();
  const e = String(event || '').toLowerCase();
  return e === 'charge.failed' || s === 'failed';
}

function estaEstornado(status, event) {
  const s = String(status || '').toLowerCase();
  const e = String(event || '').toLowerCase();
  return e === 'charge.refunded' || s === 'refunded';
}

module.exports = handler(async (req, res) => {
  if ((req.method || 'POST').toUpperCase() !== 'POST') {
    return fail(res, 405, 'Método não permitido');
  }

  const raw = await readRawBody(req, 4000);

  if (EXPAY_WEBHOOK_SECRET) {
    const sig = (req.headers && (req.headers['x-expay-signature'] || req.headers['x-signature'] || '')) || '';
    if (!sig) return fail(res, 401, 'Assinatura do webhook não informada');
    if (!verificarAssinaturaExpay(raw, sig)) return fail(res, 401, 'Assinatura do webhook inválida');
  }

  let b = {};
  try { b = raw.length ? JSON.parse(raw.toString('utf8')) : {}; } catch (e) { b = {}; }
  const event = String(b.event || b.type || '').toLowerCase();
  const charge = b.charge || b.data || b;
  const reference = String(charge.reference || charge.reference_id || b.reference || '');
  const status = String(charge.status || b.status || '').toLowerCase();

  if (!reference) return fail(res, 400, 'Reference não encontrada no webhook');

  /* Formato 1: agendalux-<tenantId>-<plano> */
  let m = reference.match(/^agendalux-(?:login-)?([0-9a-f-]+)-(mensal|anual)$/i);
  let modo = 'tenantId';
  if (m) {
    var tenantId = m[1];
    var plano = m[2].toLowerCase();
  } else {
    /* Formato 2: agendalux-novo-<slug>-<plano> */
    m = reference.match(/^agendalux-novo-([a-z0-9-]+)-(mensal|anual)$/i);
    if (!m) return fail(res, 400, 'Reference fora do padrão AgendaLux');
    modo = 'slug';
    var slug = m[1];
    var plano = m[2].toLowerCase();
  }

  const db = dbFrom(req);

  if (estaPago(status, event)) {
    const planoAte = new Date(Date.now() + diasDoPlano(plano) * 86400000).toISOString();
    const update = { plano, plano_ate: planoAte, is_active: true };
    let alvo;
    if (modo === 'slug') {
      const { data } = await db.from('tenants').select('id').eq('slug', slug).maybeSingle();
      if (!data) return fail(res, 404, 'Tenant não encontrado para o slug do webhook');
      alvo = data.id;
    } else {
      alvo = tenantId;
    }
    const { error } = await db.from('tenants').update(update).eq('id', alvo);
    if (error) {
      console.error('[expay webhook] erro ao ativar plano', error);
      return fail(res, 500, 'Erro ao ativar plano');
    }
    console.log('[expay webhook] plano ativado', alvo, plano, planoAte);
    return ok(res, { ok: true, action: 'plano_ativado', id: alvo, plano });
  }

  if (estaFalhou(status, event)) {
    console.log('[expay webhook] pagamento falhou', modo === 'slug' ? slug : tenantId, plano);
    return ok(res, { ok: true, action: 'pagamento_falhou' });
  }

  if (estaEstornado(status, event)) {
    let alvo;
    if (modo === 'slug') {
      const { data } = await db.from('tenants').select('id').eq('slug', slug).maybeSingle();
      if (!data) return fail(res, 404, 'Tenant não encontrado para o slug do webhook');
      alvo = data.id;
    } else {
      alvo = tenantId;
    }
    const { error } = await db.from('tenants').update({ plano: null, plano_ate: null, is_active: false }).eq('id', alvo);
    if (error) return fail(res, 500, 'Erro ao estornar plano');
    console.log('[expay webhook] plano estornado', alvo);
    return ok(res, { ok: true, action: 'plano_estornado', id: alvo });
  }

  return ok(res, { ok: true, action: 'ignorado', event });
});
