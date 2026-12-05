'use strict';
/* POST /api/pagamentos/checkout
   Gera um pagamento Pix via EXPAY e retorna o QR code / link.
   Corpo: { tenantId, plano: 'mensal'|'anual', valor, email }
   Requer SUPER_ADMIN_EMAILS (somente super-admin pode gerar pagamento para empresa).

   Documentação EXPAY: https://expaybrasil.com/docs
   - Base URL: expaybrasil.com/api/v1
   - Auth: header X-API-Key
   - POST /charges  (amount em reais, currency BRL, payment_method pix)
   - Header Idempotency-Key para evitar duplicação
   - Webhooks: charge.paid, charge.failed, charge.refunded */

const {
  ok, fail, methodGuard, handler, readBody, guardMutation, limit,
  clean, dbFrom
} = require('./_lib/http');
const { currentUser, clientIp } = require('./_lib/security');
const { audit } = require('./_lib/db');
const { extrairPix, garantirQrCode } = require('./_lib/pix');

const SUPER_ADMIN_ENV = 'SUPER_ADMIN_EMAILS';

function superAdminEmails() {
  const raw = process.env[SUPER_ADMIN_ENV] || '';
  return raw.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);
}

async function isSuperAdmin(req, db) {
  const ctx = await currentUser(req, db);
  if (!ctx) return null;
  const emails = superAdminEmails();
  if (emails.length && emails.indexOf(String(ctx.user.email || '').toLowerCase()) >= 0) {
    return ctx;
  }
  return null;
}

const PLANOS = {
  mensal: { valor: 35.00, descricao: 'Plano Mensal', dias: 30 },
  anual: { valor: 350.00, descricao: 'Plano Anual', dias: 365 } /* R$ 350,00 = 10 meses pagos */
};

const EXPAY_BASE = 'https://expaybrasil.com/api/v1';

module.exports = handler(async (req, res) => {
  const action = String((req.query && req.query.action) || '').toLowerCase();
  if (action !== 'checkout') return fail(res, 400, 'Ação inválida (use ?action=checkout)');

  if ((req.method || 'GET').toUpperCase() !== 'POST') {
    return fail(res, 405, 'Método não permitido');
  }

  const bad = guardMutation(req);
  if (bad) return fail(res, 403, bad);

  const wait = limit(req, 'pagamentos-checkout', 10, 60 * 1000);
  if (wait) return fail(res, 429, wait);

  const ctx = await isSuperAdmin(req, dbFrom(req));
  if (!ctx) return fail(res, 403, 'Acesso restrito a super-administrador');

  const b = await readBody(req, 4000);
  const tenantId = String(b.tenantId || '');
  const plano = String(b.plano || '').toLowerCase();
  const email = clean(b.email, 120);

  if (!/^[0-9a-f-]{10,64}$/i.test(tenantId)) return fail(res, 400, 'Identificador da empresa inválido');
  if (!PLANOS[plano]) return fail(res, 400, 'Plano inválido (mensal ou anual)');
  if (!email) return fail(res, 400, 'E-mail obrigatório');

  const p = PLANOS[plano];
  const valor = Number(b.valor) || p.valor; /* reais */

  /* Verifica se o tenant existe */
  const db = dbFrom(req);
  const { data: tenant } = await db.from('tenants')
    .select('id, slug, name, plano, plano_ate')
    .eq('id', tenantId).maybeSingle();
  if (!tenant) return fail(res, 404, 'Empresa não encontrada');

  const expayKey = process.env.EXPAY_API_KEY;
  if (!expayKey) return fail(res, 500, 'EXPAY não configurado');

  /* Gera pagamento via EXPAY */
  const idempotencyKey = 'agendalux-' + tenantId + '-' + plano + '-' + Date.now();

  let pagamento = null;

  function statusEhInvalido(status) {
    const s = String(status || '').toLowerCase();
    return s === 'failed' || s === 'expired' || s === 'canceled';
  }

  function logResposta(prefix, httpStatus, data) {
    const d = data || {};
    const pix = d.pix_data && typeof d.pix_data === 'object' ? d.pix_data : {};
    console.log(prefix, {
      statusHttp: httpStatus,
      chargeId: d.id || d.charge_id || null,
      chargeStatus: d.status || null,
      reference: d.reference || null,
      temQrCode: !!(pix.qr_code_base64 || pix.qr_code || d.qr_code_base64 || d.qr_code),
      temPixCopiaCola: !!(pix.copy_paste || pix.qr_code || d.copy_paste)
    });
  }

  try {
    const resp = await fetch(EXPAY_BASE + '/charges', {
      method: 'POST',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        'X-API-Key': expayKey,
        'Idempotency-Key': idempotencyKey,
        'X-Request-Id': 'agendalux-' + Date.now()
      },
      body: JSON.stringify({
        amount: Math.round(valor * 100) / 100,
        currency: 'BRL',
        payment_method: 'pix',
        reference: 'agendalux-' + tenantId + '-' + plano,
        customer: {
          name: tenant.name,
          email: email
        }
      })
    });

    const data = await resp.json().catch(() => ({}));
    logResposta('[expay] criar cobrança', resp.status, data);

    if (!resp.ok) {
      const msg = (data && (data.error || data.message || data.detail)) || ('Expay HTTP ' + resp.status);
      console.error('[expay] erro ao gerar pagamento', {
        statusHttp: resp.status,
        motivo: String(msg).slice(0, 300),
        chargeId: data.id || data.charge_id || null
      });
      return fail(res, 502, 'Erro ao gerar pagamento: ' + String(msg).slice(0, 180));
    }

    if (statusEhInvalido(data.status)) {
      console.error('[expay] cobrança criada com status de falha', {
        chargeId: data.id || data.charge_id || null,
        chargeStatus: data.status,
        reference: data.reference || null
      });
      return fail(res, 502, 'A cobrança não pôde ser criada (status: ' + String(data.status) + '). Tente novamente.');
    }

    pagamento = extrairPix(data);
    pagamento.valor = valor;

    /* Se a Expay não devolveu os dados Pix na criação, consulta o charge pelo ID */
    if (pagamento.id && (!pagamento.qrCode && !pagamento.qrCodeLink && !pagamento.pixCopiaCola)) {
      try {
        const det = await fetch(EXPAY_BASE + '/charges/' + encodeURIComponent(pagamento.id), {
          method: 'GET',
          headers: {
            'Accept': 'application/json',
            'X-API-Key': expayKey,
            'Content-Type': 'application/json'
          }
        });
        const detData = await det.json().catch(() => ({}));
        logResposta('[expay] consultar cobrança', det.status, detData);
        if (det.ok && !statusEhInvalido(detData.status)) {
          const detPix = extrairPix(detData);
          Object.keys(detPix).forEach((key) => { if (detPix[key]) pagamento[key] = detPix[key]; });
        } else if (det.ok) {
          console.error('[expay] consulta retornou status de falha', {
            chargeId: pagamento.id,
            chargeStatus: detData.status
          });
        }
      } catch (e) {
        console.error('[expay] erro ao consultar charge', e.message);
      }
    }
    await garantirQrCode(pagamento);
  } catch (e) {
    console.error('[expay]', e.message);
    return fail(res, 502, 'Erro na integração EXPAY: ' + e.message);
  }

  /* Registra no log de auditoria */
  try {
    await audit(db, {
      tenantId: tenantId, userId: ctx.user.id, action: 'pagamento.checkout', entity: 'pagamento',
      entityId: pagamento.id || tenantId, meta: { plano, valor, email }, ip: clientIp(req)
    });
  } catch (e) { console.error('[audit pagamento]', e.message); }

  ok(res, {
    ok: true,
    pagamento: pagamento,
    plano: plano,
    valor: valor,
    tenant: { id: tenant.id, name: tenant.name, slug: tenant.slug }
  });
});
