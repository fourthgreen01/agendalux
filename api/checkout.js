'use strict';
/* POST /api/checkout
   Checkout da landing page: cria (ou reativa) um tenant e gera pagamento Pix via EXPAY.
   Corpo: { name, slug, email, plano }
   Qualquer pessoa pode chamar (não exige login). */

const {
  ok, fail, handler, readBody, clean, dbFrom
} = require('./_lib/http');

const PLANOS = {
  mensal: { valor: 35.00, dias: 30 },
  anual: { valor: 350.00, dias: 365 }
};

const EXPAY_BASE = 'https://expaybrasil.com/api/v1';

function slugValido(s) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(s) && s.length >= 3 && s.length <= 40;
}

module.exports = handler(async (req, res) => {
  if ((req.method || 'POST').toUpperCase() !== 'POST') {
    return fail(res, 405, 'Método não permitido');
  }

  const b = await readBody(req, 4000);
  const name = clean(b.name, 80);
  const slug = clean(b.slug || '', 40).toLowerCase();
  const email = clean(b.email, 120);
  const plano = String(b.plano || '').toLowerCase();

  if (!name) return fail(res, 400, 'Nome da empresa obrigatório');
  if (!slugValido(slug)) return fail(res, 400, 'Endereço (slug) inválido. Use apenas letras, números e hífens (mín. 3 caracteres)');
  if (!email) return fail(res, 400, 'E-mail obrigatório');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail(res, 400, 'E-mail inválido');
  if (!PLANOS[plano]) return fail(res, 400, 'Plano inválido (mensal ou anual)');

  const db = dbFrom(req);

  /* Busca tenant existente ou cria novo */
  let tenant = null;
  const { data: existente } = await db.from('tenants').select('*').eq('slug', slug).maybeSingle();
  if (existente) {
    tenant = existente;
  } else {
    const horas = {
      '0': { open: false, from: '09:00', to: '14:00', slot: 30 },
      '1': { open: true, from: '09:00', to: '19:00', slot: 30 },
      '2': { open: true, from: '09:00', to: '19:00', slot: 30 },
      '3': { open: true, from: '09:00', to: '19:00', slot: 30 },
      '4': { open: true, from: '09:00', to: '20:00', slot: 30 },
      '5': { open: true, from: '09:00', to: '20:00', slot: 30 },
      '6': { open: true, from: '08:00', to: '18:00', slot: 30 }
    };
    const { data: criado, error: errCriar } = await db.from('tenants').insert({
      slug, name, tagline: '', is_active: false,
      hours: horas,
      trial_ends_at: new Date(Date.now() + 15 * 86400000).toISOString()
    }).select().maybeSingle();
    if (errCriar) {
      console.error('[checkout] erro ao criar tenant', errCriar);
      return fail(res, 500, 'Não foi possível criar a empresa');
    }
    tenant = criado;
  }

  const p = PLANOS[plano];
  const valor = p.valor;

  const expayKey = process.env.EXPAY_API_KEY;
  if (!expayKey) return fail(res, 500, 'EXPAY não configurado');

  const idempotencyKey = 'agendalux-novo-' + slug + '-' + plano + '-' + Date.now();
  const reference = 'agendalux-novo-' + slug + '-' + plano;

  let pagamento = null;
  try {
    const resp = await fetch(EXPAY_BASE + '/charges', {
      method: 'POST',
      headers: {
        'X-API-Key': expayKey,
        'Idempotency-Key': idempotencyKey,
        'X-Request-Id': 'agendalux-novo-' + Date.now(),
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        amount: valor,
        currency: 'BRL',
        payment_method: 'pix',
        reference,
        customer: {
          name: name,
          email: email,
          document: ''
        }
      })
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      console.error('[expay]', resp.status, data);
      return fail(res, 502, 'Erro ao gerar pagamento: ' + (data.message || data.error || resp.statusText));
    }

    const pix = data.pix || data.pix_code || data.qr_code || {};
    pagamento = {
      id: data.id || data.charge_id || data.transaction_id,
      status: data.status || 'pending',
      valor,
      expiresAt: data.expires_at || data.expiration_date || data.expire_date,
      qrCode: data.pix_qr_code || data.qr_code || data.qrcode || pix.qrcode || pix.qr_code,
      qrCodeLink: data.pix_qr_code_link || data.qr_code_url || pix.qrcode_url || pix.qr_code_url,
      pixCopiaCola: data.pix_copia_cola || data.pix_code || pix.pix_copia_cola || pix.pix_code
    };
  } catch (e) {
    console.error('[expay]', e.message);
    return fail(res, 502, 'Erro na integração EXPAY: ' + e.message);
  }

  ok(res, {
    ok: true,
    tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name },
    plano,
    valor,
    pagamento
  });
});
