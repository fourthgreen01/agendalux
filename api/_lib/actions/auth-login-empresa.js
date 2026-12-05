'use strict';
/* POST /api/auth?action=login-empresa  { email, password, slug? }
   Login de empresa (super-admin). Com slug entra direto no tenant;
   sem slug busca o admin por e-mail em todos os tenants. */

const {
  ok, fail, methodGuard, handler, readBody, guardMutation, limit,
  isEmail, clean, dbFrom
} = require('../http');
const { verifyPassword, setSessionCookie, createSession } = require('../security');
const { audit } = require('../db');

let DUMMY = null;
function dummyVerify(password) {
  if (!DUMMY) DUMMY = require('../security').hashPassword('agenda-lux-empresa-phantom-000');
  verifyPassword(password, DUMMY);
}

module.exports = handler(async (req, res) => {
  if (!methodGuard(res, req, ['POST'])) return;

  const bad = guardMutation(req);
  if (bad) return fail(res, 403, bad);

  const wait = limit(req, 'login-empresa', 8, 10 * 60 * 1000);
  if (wait) return fail(res, 429, wait);

  const body = await readBody(req, 8000);
  const email = clean(body.email, 120).toLowerCase();
  const password = String(body.password || '');
  const slug = clean(body.slug, 40).toLowerCase();

  if (!isEmail(email)) return fail(res, 400, 'Informe um e-mail válido');
  if (!password || password.length > 200) return fail(res, 400, 'Informe a senha');

  const db = dbFrom(req);

  let user = null;
  let tenant = null;

  if (slug) {
    /* login dentro de uma empresa conhecida */
    const { data: t } = await db.from('tenants').select('*').eq('slug', slug).maybeSingle();
    if (!t) {
      dummyVerify(password);
      return fail(res, 404, 'Empresa não encontrada');
    }
    tenant = t;
    const { data: u } = await db.from('users')
      .select('id, tenant_id, email, name, phone, password_hash, role, is_active')
      .eq('tenant_id', tenant.id).eq('email', email).eq('role', 'admin').maybeSingle();
    user = u;
  } else {
    /* login genérico: descobre o tenant pelo e-mail do admin */
    const { data: u } = await db.from('users')
      .select('id, tenant_id, email, name, phone, password_hash, role, is_active')
      .eq('email', email).eq('role', 'admin').maybeSingle();
    user = u;
    if (user) {
      const { data: t } = await db.from('tenants').select('*').eq('id', user.tenant_id).maybeSingle();
      tenant = t;
    }
  }

  if (!user || !user.password_hash || !tenant || !tenant.is_active) {
    dummyVerify(password);
    return fail(res, 401, 'E-mail ou senha incorretos');
  }

  const valid = verifyPassword(password, user.password_hash);
  if (!valid || !user.is_active) {
    return fail(res, 401, 'E-mail ou senha incorretos');
  }

  const token = await createSession(db, user, req);
  setSessionCookie(res, token);

  db.from('users').update({ last_login_at: new Date().toISOString() })
    .eq('id', user.id).then(() => {}, () => {});
  await audit(db, {
    tenantId: tenant.id, userId: user.id, action: 'auth.login-empresa', entity: 'user',
    entityId: user.id, ip: require('../security').clientIp(req)
  });

  ok(res, {
    user: { id: user.id, name: user.name, email: user.email, phone: user.phone || '', role: user.role },
    tenant: { id: tenant.id, slug: tenant.slug, name: tenant.name, is_active: tenant.is_active }
  });
});
