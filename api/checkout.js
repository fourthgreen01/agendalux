'use strict';
/* POST /api/checkout
   POST /api/checkout?action=identify { email }
   Cria/recupera uma empresa pendente, valida a conta do responsável e gera Pix. */

const {
  ok, fail, methodGuard, handler, readBody, guardMutation, limit,
  clean, cleanPhone, digits, isEmail, passwordOk, slugOk, toE164, dbFrom
} = require('./_lib/http');
const { hashPassword, verifyPassword } = require('./_lib/security');
const { audit } = require('./_lib/db');
const { extrairPix, garantirQrCode } = require('./_lib/pix');

const PLANOS = {
  mensal: { valor: 35.00, dias: 30 },
  anual: { valor: 350.00, dias: 365 }
};
const EXPAY_BASE = 'https://expaybrasil.com/api/v1';

function cpfValido(value) {
  const cpf = digits(value);
  if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) return false;
  let sum = 0;
  for (let i = 0; i < 9; i += 1) sum += Number(cpf[i]) * (10 - i);
  let digit = (sum * 10) % 11;
  if (digit === 10) digit = 0;
  if (digit !== Number(cpf[9])) return false;
  sum = 0;
  for (let i = 0; i < 10; i += 1) sum += Number(cpf[i]) * (11 - i);
  digit = (sum * 10) % 11;
  if (digit === 10) digit = 0;
  return digit === Number(cpf[10]);
}

function respostaPix(pagamento, data, valor) {
  const extraido = extrairPix(data);
  Object.keys(extraido).forEach((key) => {
    if (extraido[key]) pagamento[key] = extraido[key];
  });
  pagamento.valor = valor;
  return pagamento;
}

async function localizarConta(db, email) {
  const { data, error } = await db.from('users')
    .select('id, tenant_id, email, name, phone, password_hash, role, is_active')
    .eq('email', email).limit(25);
  if (error) throw error;
  return data || [];
}

module.exports = handler(async (req, res) => {
  if (!methodGuard(res, req, ['GET', 'POST'])) return;
  const blocked = guardMutation(req);
  if (blocked) return fail(res, 403, blocked);

  const action = String((req.query && req.query.action) || '').toLowerCase();
  const db = dbFrom(req);
  const expayKey = process.env.EXPAY_API_KEY;
  if (!expayKey) {
    if (action === 'status') return fail(res, 500, 'Pagamento indisponível no momento.');
    return fail(res, 500, 'Pagamento indisponível no momento. Tente novamente mais tarde.');
  }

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

  async function consultarCharge(chargeId) {
    if (!expayKey) throw new Error('EXPAY_API_KEY não configurada');
    const resp = await fetch(EXPAY_BASE + '/charges/' + encodeURIComponent(chargeId), {
      method: 'GET',
      headers: { 'Accept': 'application/json', 'X-API-Key': expayKey, 'Content-Type': 'application/json' }
    });
    const data = await resp.json().catch(() => ({}));
    logResposta('[expay] consultar cobrança (status)', resp.status, data);
    if (!resp.ok) {
      const msg = (data && (data.error || data.message || data.detail)) || ('Expay HTTP ' + resp.status);
      throw new Error(String(msg).slice(0, 200));
    }
    return { data, status: resp.status };
  }

  if (action === 'status') {
    const chargeId = String((req.query && req.query.chargeId) || (req.query && req.query.id) || '').trim();
    if (!chargeId) return fail(res, 400, 'Informe o ID da cobrança');
    if (!expayKey) return fail(res, 500, 'Pagamento indisponível no momento.');
    try {
      const { data } = await consultarCharge(chargeId);
      const st = String(data.status || 'pending').toLowerCase();
      const pago = st === 'paid';
      const fechado = statusEhInvalido(st);
      return ok(res, {
        ok: true,
        chargeId: data.id || data.charge_id || chargeId,
        status: st,
        pago: pago,
        fechado: fechado,
        reference: data.reference || null,
        expiresAt: data.expires_at || null,
        amount: data.amount || null
      });
    } catch (e) {
      console.error('[expay] erro ao consultar status', e.message);
      return fail(res, 502, 'Não foi possível consultar o status do pagamento.');
    }
  }

  if (action === 'login-pay') {
    const wait = limit(req, 'checkout-login-pay', 8, 10 * 60 * 1000);
    if (wait) return fail(res, 429, wait);

    const body = await readBody(req, 4000);
    const email = clean(body.email, 120).toLowerCase();
    const password = String(body.password || '');
    const plano = String(body.plano || '').toLowerCase();

    if (!isEmail(email)) return fail(res, 400, 'Informe um e-mail válido');
    if (!password) return fail(res, 400, 'Informe sua senha');
    if (!PLANOS[plano]) return fail(res, 400, 'Plano inválido');

    const users = await localizarConta(db, email);
    const user = users.find((u) => u.is_active && u.password_hash && verifyPassword(password, u.password_hash));
    if (!user) return fail(res, 401, 'E-mail ou senha incorretos');

    const { data: tenant, error: tenantError } = await db.from('tenants')
      .select('id, slug, name, is_active, plano, plano_ate')
      .eq('id', user.tenant_id).maybeSingle();
    if (tenantError) throw tenantError;
    if (!tenant) return fail(res, 404, 'Empresa não encontrada para esta conta');

    const planoInfo = PLANOS[plano];
    const idempotencyKey = 'agendalux-login-' + tenant.id + '-' + plano + '-' + Date.now();
    const reference = 'agendalux-login-' + tenant.id + '-' + plano;

    let pagamento = null;
    try {
      const resp = await fetch(EXPAY_BASE + '/charges', {
        method: 'POST',
        headers: {
          'Accept': 'application/json',
          'Content-Type': 'application/json',
          'X-API-Key': expayKey,
          'Idempotency-Key': idempotencyKey,
          'X-Request-Id': idempotencyKey
        },
        body: JSON.stringify({
          amount: Math.round(planoInfo.valor * 100) / 100,
          currency: 'BRL',
          payment_method: 'pix',
          reference,
          customer: {
            name: user.name || tenant.name,
            email: user.email,
            document: undefined
          }
        })
      });

      const data = await resp.json().catch(() => ({}));
      logResposta('[expay] criar cobrança (login)', resp.status, data);

      if (!resp.ok) {
        const msg = (data && (data.error || data.message || data.detail)) || ('Expay HTTP ' + resp.status);
        console.error('[expay] erro ao gerar cobrança (login)', {
          statusHttp: resp.status,
          motivo: String(msg).slice(0, 300),
          chargeId: data.id || data.charge_id || null
        });
        return fail(res, 502, 'Não foi possível gerar o Pix: ' + String(msg).slice(0, 180));
      }

      if (statusEhInvalido(data.status)) {
        console.error('[expay] cobrança criada com status de falha (login)', {
          chargeId: data.id || data.charge_id || null,
          chargeStatus: data.status,
          reference: data.reference || null
        });
        return fail(res, 502, 'A cobrança não pôde ser criada (status: ' + String(data.status) + '). Tente novamente.');
      }

      pagamento = respostaPix({}, data, planoInfo.valor);
      if (pagamento.id && !pagamento.qrCode && !pagamento.qrCodeLink && !pagamento.pixCopiaCola) {
        try {
          const detailResponse = await fetch(EXPAY_BASE + '/charges/' + encodeURIComponent(pagamento.id), {
            method: 'GET',
            headers: { 'Accept': 'application/json', 'X-API-Key': expayKey, 'Content-Type': 'application/json' }
          });
          const detailData = await detailResponse.json().catch(() => ({}));
          logResposta('[expay] consultar cobrança (login)', detailResponse.status, detailData);
          if (detailResponse.ok && !statusEhInvalido(detailData.status)) {
            pagamento = respostaPix(pagamento, detailData, planoInfo.valor);
          }
        } catch (e) {
          console.error('[expay] erro ao consultar cobrança (login)', e.message);
        }
      }

      await garantirQrCode(pagamento);
    } catch (e) {
      console.error('[expay]', e.message);
      return fail(res, 502, 'Não foi possível conectar ao serviço de pagamento. Tente novamente.');
    }

    ok(res, {
      ok: true,
      tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name },
      plano,
      valor: planoInfo.valor,
      pagamento
    });
    return;
  }

  if (action === 'identify') {
    const wait = limit(req, 'checkout-identify', 20, 60 * 1000);
    if (wait) return fail(res, 429, wait);
    const body = await readBody(req, 2000);
    const email = clean(body.email, 120).toLowerCase();
    if (!isEmail(email)) return fail(res, 400, 'Informe um e-mail válido');
    const users = await localizarConta(db, email);
    ok(res, { exists: users.length > 0 });
    return;
  }

  const wait = limit(req, 'checkout-create', 8, 10 * 60 * 1000);
  if (wait) return fail(res, 429, wait);

  const body = await readBody(req, 8000);
  const companyName = clean(body.companyName || body.name, 80);
  const slug = clean(body.slug, 40).toLowerCase();
  const ownerName = clean(body.ownerName || body.nameResponsavel, 80);
  const email = clean(body.email, 120).toLowerCase();
  const phone = clean(body.phone, 24);
  const cpf = digits(body.cpf).slice(0, 11);
  const password = String(body.password || '');
  const plano = String(body.plano || '').toLowerCase();

  if (companyName.length < 2) return fail(res, 400, 'Informe o nome da empresa');
  if (!slugOk(slug)) return fail(res, 400, 'Endereço inválido. Use letras, números e hífen (3 a 40 caracteres)');
  if (ownerName.length < 2) return fail(res, 400, 'Informe o nome do responsável');
  if (!isEmail(email)) return fail(res, 400, 'Informe um e-mail válido');
  if (!cleanPhone(phone)) return fail(res, 400, 'Informe um telefone válido com DDD');
  if (!cpfValido(cpf)) return fail(res, 400, 'Informe um CPF válido');
  if (!PLANOS[plano]) return fail(res, 400, 'Plano inválido');

  const accounts = await localizarConta(db, email);
  let authenticatedAccount = null;
  if (accounts.length) {
    authenticatedAccount = accounts.find((user) => user.is_active && user.password_hash && verifyPassword(password, user.password_hash));
    if (!authenticatedAccount) return fail(res, 401, 'E-mail ou senha incorretos');
  } else if (!passwordOk(password)) {
    return fail(res, 400, 'A senha precisa ter 8 caracteres, letras e números');
  }

  const { data: existingTenant, error: tenantLookupError } = await db.from('tenants')
    .select('id, slug, name, is_active, plano, plano_ate')
    .eq('slug', slug).maybeSingle();
  if (tenantLookupError) throw tenantLookupError;

  let tenant = existingTenant;
  let owner = null;
  let createdTenant = false;

  if (tenant) {
    owner = accounts.find((user) => user.tenant_id === tenant.id && user.id === authenticatedAccount?.id) || null;
    if (!owner || tenant.is_active || tenant.plano || tenant.plano_ate) {
      return fail(res, 409, 'Esse endereço já está em uso. Escolha outro endereço para sua empresa.');
    }
    const { error } = await db.from('tenants').update({ name: companyName, phone, phone_e164: toE164(phone, 'BR') }).eq('id', tenant.id);
    if (error) throw error;
  } else {
    const hours = {
      '0': { open: false, from: '09:00', to: '14:00', slot: 30 },
      '1': { open: true, from: '09:00', to: '19:00', slot: 30 },
      '2': { open: true, from: '09:00', to: '19:00', slot: 30 },
      '3': { open: true, from: '09:00', to: '19:00', slot: 30 },
      '4': { open: true, from: '09:00', to: '20:00', slot: 30 },
      '5': { open: true, from: '09:00', to: '20:00', slot: 30 },
      '6': { open: true, from: '08:00', to: '18:00', slot: 30 }
    };
    const { data, error } = await db.from('tenants').insert({
      slug, name: companyName, tagline: '', phone, phone_e164: toE164(phone, 'BR'),
      country: 'BR', timezone: 'America/Sao_Paulo',
      is_active: false, is_default: false, plano: null, plano_ate: null,
      trial_ends_at: null, hours,
      theme: { bg: '#F4EFE6', surface: '#FDFAF3', ink: '#1D1A16', accent: '#B4652E', line: '#E2D9C8' },
      amenities: []
    }).select('id, slug, name, is_active').single();
    if (error) {
      if (error.code === '23505') return fail(res, 409, 'Esse endereço já está em uso. Escolha outro endereço para sua empresa.');
      console.error('[checkout] erro ao criar empresa', error);
      return fail(res, 500, 'Não foi possível criar a empresa');
    }
    tenant = data;
    createdTenant = true;
  }

  if (!owner) {
    const { data, error } = await db.from('users').insert({
      tenant_id: tenant.id, email, name: ownerName,
      phone, phone_e164: toE164(phone, 'BR'),
      password_hash: authenticatedAccount ? authenticatedAccount.password_hash : hashPassword(password),
      role: 'admin', is_active: true
    }).select('id, tenant_id').single();
    if (error) {
      if (error.code === '23505') return fail(res, 409, 'Já existe uma conta com esses dados nesta empresa.');
      console.error('[checkout] erro ao criar responsável', error);
      return fail(res, 500, 'Não foi possível criar a conta do responsável');
    }
    owner = data;
  } else {
    const { error } = await db.from('users').update({ name: ownerName, phone, phone_e164: toE164(phone, 'BR'), role: 'admin' }).eq('id', owner.id);
    if (error) throw error;
  }

  if (createdTenant) {
    await audit(db, {
      tenantId: tenant.id, userId: owner.id, action: 'checkout.company_created', entity: 'tenant',
      entityId: tenant.id, meta: { slug, plano }
    });
  }

  const planoInfo = PLANOS[plano];
  const idempotencyKey = 'agendalux-novo-' + slug + '-' + plano + '-' + Date.now();
  const reference = 'agendalux-novo-' + slug + '-' + plano;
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
        'X-Request-Id': idempotencyKey
      },
      body: JSON.stringify({
        amount: Math.round(planoInfo.valor * 100) / 100,
        currency: 'BRL',
        payment_method: 'pix',
        reference,
        customer: {
          name: ownerName,
          email,
          document: cpf || undefined
        }
      })
    });

    const data = await resp.json().catch(() => ({}));
    logResposta('[expay] criar cobrança', resp.status, data);

    if (!resp.ok) {
      const msg = (data && (data.error || data.message || data.detail)) || ('Expay HTTP ' + resp.status);
      console.error('[expay] erro ao gerar cobrança', {
        statusHttp: resp.status,
        motivo: String(msg).slice(0, 300),
        chargeId: data.id || data.charge_id || null
      });
      return fail(res, 502, 'Não foi possível gerar o Pix: ' + String(msg).slice(0, 180));
    }

    if (statusEhInvalido(data.status)) {
      console.error('[expay] cobrança criada com status de falha', {
        chargeId: data.id || data.charge_id || null,
        chargeStatus: data.status,
        reference: data.reference || null
      });
      return fail(res, 502, 'A cobrança não pôde ser criada (status: ' + String(data.status) + '). Tente novamente.');
    }

    pagamento = respostaPix({}, data, planoInfo.valor);
    if (pagamento.id && !pagamento.qrCode && !pagamento.qrCodeLink && !pagamento.pixCopiaCola) {
      try {
        const detailResponse = await fetch(EXPAY_BASE + '/charges/' + encodeURIComponent(pagamento.id), {
          method: 'GET',
          headers: { 'Accept': 'application/json', 'X-API-Key': expayKey, 'Content-Type': 'application/json' }
        });
        const detailData = await detailResponse.json().catch(() => ({}));
        logResposta('[expay] consultar cobrança', detailResponse.status, detailData);
        if (detailResponse.ok && !statusEhInvalido(detailData.status)) {
          pagamento = respostaPix(pagamento, detailData, planoInfo.valor);
        } else if (detailResponse.ok) {
          console.error('[expay] consulta retornou status de falha', {
            chargeId: pagamento.id,
            chargeStatus: detailData.status
          });
        }
      } catch (e) {
        console.error('[expay] erro ao consultar cobrança', e.message);
      }
    }

    await garantirQrCode(pagamento);
  } catch (e) {
    console.error('[expay]', e.message);
    return fail(res, 502, 'Não foi possível conectar ao serviço de pagamento. Tente novamente.');
  }

  ok(res, {
    ok: true,
    tenant: { id: tenant.id, slug: tenant.slug, name: companyName },
    plano,
    valor: planoInfo.valor,
    pagamento
  });
});
