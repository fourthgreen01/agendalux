'use strict';
/* CRUD de empresas/tenants (somente super-admin).
   GET    /api/admin?section=tenants     — lista todos
   POST   /api/admin?section=tenants     — cria nova empresa
   DELETE /api/admin?section=tenants&id= — desativa/exclui empresa
   Requer SUPER_ADMIN_EMAILS (variavel de ambiente, emails separados por virgula). */

const {
  ok, fail, methodGuard, handler, readBody, guardMutation, limit,
  clean, cleanMultiline, slugOk, dbFrom
} = require('../http');
const { currentUser, clientIp } = require('../security');
const { audit } = require('../db');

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

module.exports = handler(async (req, res) => {
  const method = (req.method || 'GET').toUpperCase();
  const db = dbFrom(req);

  /* super-admin obrigatorio para qualquer operacao */
  const ctx = await isSuperAdmin(req, db);
  if (!ctx) return fail(res, 403, 'Acesso restrito a super-administrador');

  if (method === 'GET') {
    if (!methodGuard(res, req, ['GET'])) return;
    const { data, error } = await db.from('tenants')
      .select('id, slug, name, tagline, phone, address, instagram, facebook, is_active, is_default, plano, plano_ate, trial_ends_at, created_at, updated_at')
      .order('created_at', { ascending: false });
    if (error) return fail(res, 500, 'Erro ao listar empresas');
    ok(res, { tenants: (data || []).map((t) => ({
      id: t.id, slug: t.slug, name: t.name, descricao: t.tagline || '',
      phone: t.phone || '', address: t.address || '',
      instagram: t.instagram || '', facebook: t.facebook || '',
      is_active: !!t.is_active, is_default: !!t.is_default,
      plano: t.plano || null,
      plano_ate: t.plano_ate || null,
      trial_ends_at: t.trial_ends_at || null,
      created_at: t.created_at, updated_at: t.updated_at
    })) });
    return;
  }

  const bad = guardMutation(req);
  if (bad) return fail(res, 403, bad);

  const wait = limit(req, 'admin-tenants', 30, 60 * 1000);
  if (wait) return fail(res, 429, wait);

  if (method === 'POST') {
    if (!methodGuard(res, req, ['POST'])) return;
    const b = await readBody(req, 8000);
    const slug = clean(b.slug, 40).toLowerCase();
    const name = clean(b.name, 80);
    const tagline = cleanMultiline(b.descricao !== undefined ? b.descricao : b.tagline, 120);
    const phone = clean(b.phone, 24);
    const address = cleanMultiline(b.address, 180);

    if (!slugOk(slug)) {
      return fail(res, 400, 'Endereco invalido: use letras minusculas, numeros e hifen (3 a 40)');
    }
    if (name.length < 2) return fail(res, 400, 'Nome muito curto');

    const { data: dup } = await db.from('tenants')
      .select('id').eq('slug', slug).maybeSingle();
    if (dup) return fail(res, 409, 'Ja existe uma empresa com esse endereco');

    const { data: created, error } = await db.from('tenants').insert({
      slug, name, tagline, phone, address,
      country: 'BR', timezone: 'America/Sao_Paulo',
      is_active: true, is_default: false,
      trial_ends_at: new Date(Date.now() + 15 * 86400000).toISOString(),
      theme: { bg: '#F4EFE6', surface: '#FDFAF3', ink: '#1D1A16', accent: '#B4652E', line: '#E2D9C8' },
      amenities: [],
      hours: {
        '0': { open: false, from: '09:00', to: '14:00', slot: 30 },
        '1': { open: true, from: '09:00', to: '19:00', slot: 30 },
        '2': { open: true, from: '09:00', to: '19:00', slot: 30 },
        '3': { open: true, from: '09:00', to: '19:00', slot: 30 },
        '4': { open: true, from: '09:00', to: '20:00', slot: 30 },
        '5': { open: true, from: '09:00', to: '20:00', slot: 30 },
        '6': { open: true, from: '09:00', to: '18:00', slot: 30 }
      }
    }).select('id, slug, name, is_active').single();

    if (error) {
      if (error.code === '23505') return fail(res, 409, 'Ja existe uma empresa com esse endereco');
      console.error('[tenant-create]', error);
      return fail(res, 500, 'Não foi possível criar a empresa');
    }

    try { await audit(db, {
      tenantId: created.id, userId: ctx.user.id, action: 'tenant.create', entity: 'tenant',
      entityId: created.id, meta: { slug, name }, ip: clientIp(req)
    }); } catch (e) { console.error('[audit create]', e.message); }

    ok(res, { ok: true, tenant: { id: created.id, slug: created.slug, name: created.name, is_active: created.is_active } });
    return;
  }

  /* ─────── PATCH: atualizar campos específicos da empresa ─────── */
  if (method === 'PATCH') {
    if (!methodGuard(res, req, ['PATCH'])) return;
    const id = (req.query && req.query.id) || '';
    if (!/^[0-9a-f-]{10,64}$/i.test(id)) return fail(res, 400, 'Identificador invalido');
    const b = await readBody(req, 8000);
    const patch = {};
    if (b.name !== undefined) {
      const name = clean(b.name, 80);
      if (name.length < 2) return fail(res, 400, 'Nome muito curto');
      patch.name = name;
    }
    if (b.descricao !== undefined) patch.tagline = cleanMultiline(b.descricao, 120);
    if (b.phone !== undefined) patch.phone = clean(b.phone, 24);
    if (b.address !== undefined) patch.address = cleanMultiline(b.address, 180);
    if (b.is_active !== undefined) patch.is_active = !!b.is_active;
    if (b.trial_ends_at !== undefined || b.plano_ate !== undefined) {
      const fields = ['trial_ends_at', 'plano_ate'];
      for (const field of fields) {
        if (b[field] === undefined) continue;
        if (b[field] === null || b[field] === '') { patch[field] = null; continue; }
        const rawDate = String(b[field]);
        const parts = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s]|$)/);
        let datePartsValid = true;
        if (parts) {
          const year = Number(parts[1]);
          const month = Number(parts[2]);
          const day = Number(parts[3]);
          const check = new Date(Date.UTC(year, month - 1, day));
          datePartsValid = check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day;
        }
        const timestamp = datePartsValid ? Date.parse(rawDate) : NaN;
        if (!Number.isFinite(timestamp)) return fail(res, 400, 'Data de vencimento inválida');
        patch[field] = new Date(timestamp).toISOString();
      }
    }

    if (!Object.keys(patch).length) return fail(res, 400, 'Nada para atualizar');

    const { error } = await db.from('tenants').update(patch).eq('id', id);
    if (error) return fail(res, 500, 'Não foi possível atualizar');
    try { await logAction(ctx, req, 'tenant.patch', 'tenant', id, { fields: Object.keys(patch).join(',') }); } catch (e) { console.error('[audit patch]', e.message); }
    ok(res, { ok: true });
    return;
  }

  if (method === 'DELETE') {
    if (!methodGuard(res, req, ['DELETE'])) return;
    const id = (req.query && req.query.id) || '';
    if (!/^[0-9a-f-]{10,64}$/i.test(id)) return fail(res, 400, 'Identificador invalido');

    const { data: current } = await db.from('tenants')
      .select('id, slug, name, is_default, is_active').eq('id', id).maybeSingle();
    if (!current) return fail(res, 404, 'Empresa não encontrada');
    if (current.is_default) return fail(res, 403, 'Não é possível desativar a empresa padrão');

    /* desativa em vez de excluir fisicamente (preserva agendamentos e auditoria) */
    const { error } = await db.from('tenants')
      .update({ is_active: false }).eq('id', id);
    if (error) return fail(res, 500, 'Não foi possível desativar a empresa');

    try { await audit(db, {
      tenantId: id, userId: ctx.user.id, action: 'tenant.deactivate', entity: 'tenant',
      entityId: id, meta: { slug: current.slug, name: current.name }, ip: clientIp(req)
    }); } catch (e) { console.error('[audit deactivate]', e.message); }

    ok(res, { ok: true, message: 'Empresa desativada' });
    return;
  }

  fail(res, 405, 'Método não permitido');
});
