'use strict';
/* POST /api/auth?action=register-empresa  { name, slug, email, phone, password }
   Cadastro de NOVA empresa (super-admin). Não exige slug existente: cria o
   tenant + o primeiro usuário admin + inicia a sessão. */

const {
  ok, fail, methodGuard, handler, readBody, guardMutation, limit,
  isEmail, clean, cleanPhone, passwordOk, dbFrom
} = require('../http');
const { hashPassword, setSessionCookie, createSession } = require('../security');
const { audit } = require('../db');

const TRIAL_DAYS = 15;

module.exports = handler(async (req, res) => {
  if (!methodGuard(res, req, ['POST'])) return;

  const bad = guardMutation(req);
  if (bad) return fail(res, 403, bad);

  const wait = limit(req, 'register-empresa', 5, 60 * 60 * 1000);
  if (wait) return fail(res, 429, wait);

  const body = await readBody(req, 8000);
  const name = clean(body.name, 80);
  const slug = clean(body.slug, 40).toLowerCase();
  const email = clean(body.email, 120).toLowerCase();
  const phone = cleanPhone(body.phone);
  const password = String(body.password || '');

  if (name.length < 2) return fail(res, 400, 'Informe o nome da empresa');
  if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length < 3 || slug.length > 40) {
    return fail(res, 400, 'Slug inválido: use letras minúsculas, números e hífen (3 a 40)');
  }
  if (!isEmail(email)) return fail(res, 400, 'E-mail inválido');
  if (!phone) return fail(res, 400, 'Telefone inválido (mínimo 10 dígitos)');
  if (!passwordOk(password)) {
    return fail(res, 400, 'A senha precisa de 8+ caracteres, com letras e números');
  }

  const db = dbFrom(req);

  /* slug não pode já existir */
  const { data: existente } = await db.from('tenants').select('id').eq('slug', slug).maybeSingle();
  if (existente) return fail(res, 409, 'Este endereço já está em uso');

  /* e-mail não pode já ter cadastro como admin em nenhum tenant */
  const { data: dupEmail } = await db.from('users')
    .select('id, tenant_id').eq('email', email).eq('role', 'admin').maybeSingle();
  if (dupEmail) return fail(res, 409, 'Este e-mail já tem cadastro de empresa');

  const trialEnds = new Date(Date.now() + TRIAL_DAYS * 86400000).toISOString();

  const { data: tenant, error: terr } = await db.from('tenants').insert({
    slug, name, tagline: '', phone: phone || '', phone_e164: '',
    country: 'BR', timezone: 'America/Sao_Paulo', address: '', instagram: '', facebook: '',
    is_active: true, is_default: false, trial_ends_at: trialEnds, plano: null, plano_ate: null
  }).select('id, slug, name, is_active, trial_ends_at').single();

  if (terr) {
    console.error('[register-empresa] tenant', terr);
    return fail(res, 500, 'Não foi possível criar a empresa');
  }

  const { data: created, error: uerr } = await db.from('users').insert({
    tenant_id: tenant.id,
    email,
    name: clean(body.responsible || name, 80),
    phone: phone || '',
    phone_e164: '',
    password_hash: hashPassword(password),
    role: 'admin',
    is_active: true
  }).select('id, tenant_id, email, name, phone, role').single();

  if (uerr) {
    console.error('[register-empresa] user', uerr);
    /* desfaz o tenant se o usuário falhar (transação simples) */
    await db.from('tenants').delete().eq('id', tenant.id);
    if (uerr.code === '23505') return fail(res, 409, 'Este e-mail já tem cadastro');
    return fail(res, 500, 'Não foi possível criar o administrador');
  }

  const token = await createSession(db, created, req);
  setSessionCookie(res, token);

  await audit(db, {
    tenantId: tenant.id, userId: created.id, action: 'auth.register-empresa', entity: 'user',
    entityId: created.id, ip: require('../security').clientIp(req)
  });

  ok(res, {
    user: { id: created.id, name: created.name, email: created.email, phone: created.phone || '', role: created.role },
    tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name, is_active: tenant.is_active, trial_ends_at: tenant.trial_ends_at }
  });
});
