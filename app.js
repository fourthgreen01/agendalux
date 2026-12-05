/* ═══════════════════════════════════════════════════════════════════
   APP.JS — site público, agendamento em etapas, obrigado, login/cadastro
   ═══════════════════════════════════════════════════════════════════ */

function slugOkFront(v) {
  return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v) && v.length >= 3 && v.length <= 40;
}

/* ═════════ ROUTER ═════════ */
window.addEventListener('hashchange', route);
async function route() {
  const h = location.hash || '#/home';
  /* trial expirado → força tela de pagamento (exceto login/cadastro/admin) */
  if (window.__TRIAL_EXPIRED && !['#/login', '#/cadastro', '#/admin'].includes(h)) {
    return go('#/pagamento');
  }
  const map = {
    '#/home': renderHome, '#/booking': renderBooking, '#/obrigado': renderThanks,
    '#/admin': renderAdmin, '#/login': renderLogin, '#/cadastro': renderRegister,
    '#/login-empresa': renderLoginEmpresa, '#/cadastro-empresa': renderCadastroEmpresa,
    '#/pagamento': renderTrialExpired, '#/planos': renderPlanos, '#/checkout': renderCheckout
  };
  const fn = map[h] || renderHome;
  const me = session();
  if (h === '#/admin' && !(me && me.role === 'admin')) {
    toast('Faça login como gestor para acessar o painel', false);
    return go('#/login');
  }
  if (h === '#/obrigado' && !readStore(K.last, null)) return go('#/home');
  window.scrollTo(0, 0);
  try { await fn(); } catch (e) { console.error(e); toast('Erro ao renderizar página: ' + e.message, false); }
  refreshIcons();
}

function renderTrialExpired() {
  const name = (CONFIG.company && CONFIG.company.name) || 'Sua empresa';
  $('#app').innerHTML =
    '<div class="auth-shell">'
    + '<div class="auth-card" style="max-width:460px">'
    + '<div class="brand-logo">' + logoHTML() + '</div>'
    + '<h2>Trial gratuito encerrado</h2>'
    + '<p class="asub">O teste gratuito de 15 dias de <b>' + esc(name) + '</b> terminou.</p>'
    + '<div class="field"><label>Plano</label>'
    + '<select class="input" id="tp-plan">'
    + '<option value="mensal">Mensal — R$ 49,00/mês</option>'
    + '<option value="anual">Anual — R$ 490,00/ano (2 meses grátis)</option>'
    + '</select></div>'
    + '<div class="field"><label>E-mail para cobrança</label>'
    + '<input class="input" id="tp-email" type="email" placeholder="seu@email.com"></div>'
    + '<button class="btn btn-accent" style="width:100%" id="tp-go">Assinar plano <i data-lucide="credit-card"></i></button>'
    + '<p class="auth-alt" style="text-align:center;margin-top:14px">Quer mais tempo? <a href="https://wa.me/5544988074466" target="_blank" rel="noopener">fale conosco no WhatsApp</a></p>'
    + '</div></div>';
  refreshIcons();
  $('#tp-go').onclick = function () {
    const email = $('#tp-email').value.trim();
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Informe um e-mail válido', false);
    toast('Plano selecionado — entraremos em contato para ativar');
  };
}

/* navegação genérica por atributo data-go */
document.addEventListener('click', (e) => {
  const g = e.target && e.target.closest && e.target.closest('[data-go]');
  if (g) go(g.dataset.go);
});

/* ═════════ 1. HOME ═════════ */
function renderHome() {
  const c = CONFIG.company, st = openStatus(), hours = CONFIG.hours;
  const firstWord = (c.name || '?').trim().split(/\s+/)[0];
  const nameWords = (c.name || '?').trim().split(/\s+/);
  const nameA = nameWords.slice(0, -1).join(' ') || c.name;
  const nameB = nameWords.length > 1 ? nameWords[nameWords.length - 1] : '';
  const mapsQ = encodeURIComponent(c.address || '');
  const today = new Date().getDay();
  const wa = waLink('Olá! Vim pelo site de ' + (c.name || '') + ' e gostaria de agendar um horário.');

  $('#app').innerHTML =
    '<div class="wordmark">' + esc(firstWord) + '</div>'
    + '<div class="container">'
    + '<div class="topbar"><span>Est. 2016 · São Paulo</span>'
    + '<a href="#/login">Acesso do gestor</a></div>'
    + '<section class="hero"><div>'
    + '<div class="brand-logo">' + logoHTML() + '</div>'
    + '<h1>' + esc(nameA) + (nameB ? ' <em>' + esc(nameB) + '</em>' : '') + '</h1>'
    + '<p class="tagline">' + esc(c.tagline) + '</p>'
    + '<div class="amenities">'
    + (CONFIG.amenities || []).map((a) =>
      '<span class="amenity"><i data-lucide="' + esc(a.icon) + '"></i>' + esc(a.label) + '</span>').join('')
    + '</div>'
    + '<div class="cta-row">'
    + '<button class="btn btn-solid" data-go="#/booking">Agende agora <i data-lucide="arrow-right"></i></button>'
    + (wa ? '<a class="btn btn-ghost" href="' + esc(wa) + '" target="_blank" rel="noopener">'
      + '<i data-lucide="message-circle"></i>WhatsApp</a>' : '')
    + '<a class="cta-phone" href="tel:' + esc(String(c.phone).replace(/\D/g, '')) + '">'
    + '<i data-lucide="phone"></i>' + esc(c.phone) + '</a>'
    + '</div>'
    + '</div>'
    + '<aside class="info-panel">'
    + '<span class="status-badge ' + (st.open ? '' : 'closed') + '"><span class="status-dot"></span>' + esc(st.label) + '</span>'
    + '<div class="info-block"><h3><i data-lucide="clock-3"></i>Horários de atendimento</h3>'
    + '<div class="hours-list">'
    + [1, 2, 3, 4, 5, 6, 0].map((i) => {
      const d = hours[i] || {};
      return '<div class="row ' + (i === today ? 'today' : '') + '"><span class="day">' + DOW[i] + '</span>'
        + '<span>' + (d.open ? d.from + ' — ' + d.to : 'Fechado') + '</span></div>';
    }).join('')
    + '</div></div>'
    + '<div class="info-block"><h3><i data-lucide="map-pin"></i>Endereço</h3>'
    + '<p class="address">' + esc(c.address) + '</p></div>'
    + '<div class="info-block"><h3><i data-lucide="at-sign"></i>Redes sociais</h3>'
    + '<div class="social-row">'
    + (c.instagram ? '<a class="social-pill" href="' + esc(c.instagram) + '" target="_blank" rel="noopener">'
      + '<i data-lucide="instagram"></i>Instagram</a>' : '')
    + (c.facebook ? '<a class="social-pill" href="' + esc(c.facebook) + '" target="_blank" rel="noopener">'
      + '<i data-lucide="facebook"></i>Facebook</a>' : '')
    + '</div></div>'
    + '</aside></section>'
    + '<div class="map-wrap">'
    + '<iframe src="https://maps.google.com/maps?q=' + mapsQ + '&output=embed" loading="lazy" '
    + 'title="Mapa" referrerpolicy="no-referrer-when-downgrade"></iframe>'
    + '<div class="map-caption">'
    + '<span><a href="https://maps.google.com/?q=' + mapsQ + '" target="_blank" rel="noopener">'
    + esc(c.address) + '</a></span><span>Como chegar</span></div>'
    + '</div>'
    + '<footer class="site"><span>© ' + new Date().getFullYear() + ' ' + esc(c.name) + '</span>'
    + '<span>Cuidar de você é o nosso ofício</span></footer>'
    + '</div>';
}

/* ═════════ 2. AGENDAMENTO ═════════ */
let bk = { step: 0, serviceId: null, date: '', time: '', staffId: null, busy: null, loading: false };
function bkReset() { bk = { step: 0, serviceId: null, date: '', time: '', staffId: null, busy: null, loading: false }; }

function loadBusy() {
  if (!bk.date || bk.loading) return;
  bk.loading = true;
  Data.availability(bk.date)
    .then((busy) => { bk.busy = busy; bk.loading = false; if (document.getElementById('bk-content')) paintStep(); })
    .catch((e) => {
      bk.busy = {}; bk.loading = false;
      if (document.getElementById('bk-content')) paintStep();
      toast('Não foi possível verificar horários: ' + e.message, false);
    });
}

function renderBooking() {
  const steps = ['Serviço', 'Data & hora', 'Profissional', 'Confirmação'];
  let stepper = '';
  steps.forEach((s, i) => {
    if (i > 0) stepper += '<div class="step-bar ' + (i <= bk.step ? 'done' : '') + '"></div>';
    const inner = i < bk.step ? '<i data-lucide="check"></i>' : String(i + 1);
    stepper += '<div class="step ' + (i === bk.step ? 'active' : (i < bk.step ? 'done' : '')) + '">'
      + '<span class="dot">' + inner + '</span><span class="lbl">' + s + '</span></div>';
  });

  $('#app').innerHTML =
    '<div class="wordmark">' + esc((CONFIG.company.name || '?').split(' ')[0]) + '</div>'
    + '<div class="page-head"><h2>Faça seu agendamento</h2>'
    + '<p>' + esc(CONFIG.company.name) + ' — leve menos de um minuto</p></div>'
    + '<div class="booking-shell">'
    + '<div class="stepper">' + stepper + '</div>'
    + '<div class="step-content" id="bk-content"></div>'
    + '<div class="booking-footer">'
    + '<button class="btn btn-ghost btn-sm" id="bk-back"' + (bk.step === 0 ? ' style="visibility:hidden"' : '') + '>'
    + '<i data-lucide="arrow-left"></i>Voltar</button>'
    + '<button class="btn btn-solid btn-sm" id="bk-next"' + (canNext() ? '' : ' disabled') + '>Continuar '
    + '<i data-lucide="arrow-right"></i></button>'
    + '</div>'
    + '</div>';

  if (bk.date && bk.busy === null && !bk.loading) loadBusy();
  paintStep(); refreshIcons();
  $('#bk-back').onclick = function () {
    if (bk.step === 2) { bk.time = ''; bk.staffId = null; }
    if (bk.step > 0) bk.step--;
    renderBooking();
  };
  $('#bk-next').onclick = function () { bk.step++; renderBooking(); };
}
function canNext() { return [!!bk.serviceId, !!(bk.date && bk.time), !!bk.staffId, true][bk.step]; }

function paintStep() {
  const el = $('#bk-content'); if (!el) return;
  if (bk.step === 0) el.innerHTML = stepServices();
  if (bk.step === 1) el.innerHTML = stepDateTime();
  if (bk.step === 2) el.innerHTML = stepStaff();
  if (bk.step === 3) { el.innerHTML = stepSummary(); const n = $('#bk-next'); if (n) n.style.display = 'none'; }
  refreshIcons(); wireStep();
}

/* — etapa 1: serviços — */
function stepServices() {
  let list = '';
  (CONFIG.services || []).forEach((s) => {
    list += '<div class="service-row ' + (bk.serviceId === s.id ? 'sel' : '') + '" data-svc="' + esc(s.id) + '" role="button" tabindex="0">'
      + '<span><span class="svc-name">' + esc(s.name) + '</span>'
      + '<div class="svc-desc">' + esc(s.desc) + '</div></span>'
      + '<span class="svc-dots"></span>'
      + '<span class="svc-meta"><div class="svc-price">' + BRL(s.price) + '</div>'
      + '<div class="svc-dur">' + esc(s.dur) + ' min</div></span></div>';
  });
  if (!list) return '<p class="step-title">Nenhum serviço publicado</p><p class="step-sub">Volte mais tarde.</p>';
  return '<p class="step-title">Escolha o serviço</p>'
    + '<p class="step-sub">Toque em uma opção para selecioná-la</p><div>' + list + '</div>';
}

/* — etapa 2: data + horários — */
function stepDateTime() {
  let slotsHTML = '';
  if (bk.date) {
    const p = bk.date.split('-').map(Number);
    const dw = new Date(p[0], p[1] - 1, p[2]).getDay();
    const cfg = (CONFIG.hours || {})[dw];
    if (!cfg || !cfg.open) {
      slotsHTML = '<div class="closed-note"><i data-lucide="calendar-x"></i>'
        + 'Estamos fechados neste dia — escolha outra data</div>';
    } else if (bk.loading) {
      slotsHTML = '<div class="closed-note"><i data-lucide="loader-circle" class="spin"></i>'
        + 'Verificando horários disponíveis…</div>';
    } else {
      const occ = bk.busy || {};
      const now = new Date(), isToday = (bk.date === todayISO());
      const cur = now.getHours() * 60 + now.getMinutes();
      const slots = [];
      let m = toMin(cfg.from); const end = toMin(cfg.to), step = +cfg.slot || 30;
      while (m < end) {
        slots.push(String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'));
        m += step;
      }
      slotsHTML = '<p class="step-sub" style="margin:14px 0 4px">Horários disponíveis</p><div class="slots">';
      slots.forEach((t) => {
        const busyN = (occ[t] || []).length;
        const allBusy = busyN >= (CONFIG.staff || []).length;
        const past = isToday && toMin(t) <= cur;
        const off = allBusy || past;
        const why = allBusy ? 'Sem profissionais disponíveis' : 'Horário já passou';
        slotsHTML += '<button class="slot ' + (bk.time === t ? 'sel' : '') + (off ? ' off' : '')
          + '" data-slot="' + t + '"' + (off ? ' disabled title="' + why + '"' : '') + '>' + t + '</button>';
      });
      slotsHTML += '</div>';
    }
  }
  return '<p class="step-title">Quando você quer vir?</p>'
    + '<p class="step-sub">Datas anteriores a hoje não são permitidas</p>'
    + '<div class="date-row"><div class="field"><label for="bk-date">Data</label>'
    + '<input class="input" type="date" id="bk-date" value="' + esc(bk.date) + '" min="' + todayISO() + '"></div></div>'
    + (bk.date ? '<div class="summary" style="margin-bottom:6px"><div class="srow">'
      + '<span>Escolhido</span><strong>' + fmtDate(bk.date) + (bk.time ? ' · ' + bk.time : '') + '</strong></div></div>' : '')
    + slotsHTML;
}

/* — etapa 3: profissional — */
function stepStaff() {
  const occ = (bk.busy && bk.busy[bk.time]) || [];
  let list = '';
  (CONFIG.staff || []).forEach((p) => {
    const busy = occ.indexOf(p.id) >= 0;
    const ini = (p.name || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
    const avatar = p.photo
      ? '<span class="avatar"><img src="' + esc(p.photo) + '" alt="' + esc(p.name) + '" loading="lazy"></span>'
      : '<span class="avatar">' + esc(ini) + '</span>';
    list += '<div class="staff-card ' + (bk.staffId === p.id ? 'sel' : '') + (busy ? ' off' : '')
      + '" data-staff="' + esc(p.id) + '" role="button" tabindex="0">'
      + avatar
      + '<span><span class="staff-name">' + esc(p.name) + '</span>'
      + '<div class="staff-role">' + esc(p.role) + '</div></span>'
      + (busy ? '<span class="staff-busy">Horário ocupado</span>' : '')
      + '</div>';
  });
  return '<p class="step-title">Quem vai te atender?</p>'
    + '<p class="step-sub">' + fmtDate(bk.date) + ' · ' + bk.time + '</p>'
    + '<div class="staff-list">' + list + '</div>';
}

/* — etapa 4: resumo — */
function stepSummary() {
  const s = (CONFIG.services || []).find((x) => x.id === bk.serviceId);
  const p = (CONFIG.staff || []).find((x) => x.id === bk.staffId);
  if (!s || !p) return '<p class="hint">Selecione tudo e volte uma etapa.</p>';
  return '<p class="step-title">Revise o agendamento</p>'
    + '<p class="step-sub">Tudo certo? Confirme para finalizar</p>'
    + '<div class="summary">'
    + '<div class="srow"><span>Serviço</span><strong>' + esc(s.name) + '</strong></div>'
    + '<div class="srow"><span>Profissional</span><strong>' + esc(p.name) + '</strong></div>'
    + '<div class="srow"><span>Data</span><strong>' + fmtDate(bk.date) + ' · ' + bk.time + '</strong></div>'
    + '<div class="srow"><span>Duração</span><strong>' + esc(s.dur) + ' minutos</strong></div>'
    + '<div class="srow total"><span>Valor</span><strong>' + BRL(s.price) + '</strong></div></div>'
    + '<p class="hint" style="margin-top:14px">O valor é confirmado pelo estabelecimento no atendimento.</p>'
    + '<div style="margin-top:20px;text-align:center">'
    + '<button class="btn btn-accent" id="bk-confirm">Continuar <i data-lucide="arrow-right"></i></button></div>';
}

/* — eventos da etapa atual — */
function wireStep() {
  $$('[data-svc]').forEach((r) => {
    r.onclick = function () {
      bk.serviceId = r.dataset.svc; paintStep();
      const n = $('#bk-next'); if (n) n.disabled = !canNext();
    };
  });

  const dt = $('#bk-date');
  if (dt) dt.onchange = function () {
    if (dt.value && dt.value < todayISO()) {
      toast('Não é possível agendar em datas passadas', false); dt.value = bk.date;
      return;
    }
    bk.date = dt.value; bk.time = ''; bk.busy = null;
    paintStep();
    const n = $('#bk-next'); if (n) n.disabled = !canNext();
    if (bk.date) loadBusy();
  };

  $$('[data-slot]').forEach((b) => {
    b.onclick = function () {
      bk.time = b.dataset.slot; paintStep();
      const n = $('#bk-next'); if (n) n.disabled = !canNext();
    };
  });

  $$('[data-staff]').forEach((c) => {
    c.onclick = function () {
      bk.staffId = c.dataset.staff; paintStep();
      const n = $('#bk-next'); if (n) n.disabled = !canNext();
    };
  });

  const cf = $('#bk-confirm'); if (cf) cf.onclick = openAuthModal;
}

/* ═════════ MODAL: sem cadastro / cadastrar-se + pagamento ═════════ */
function openAuthModal() {
  const user = session();
  if (user && user.role === 'customer') return payModalPage(user); /* logado → direto ao pagamento */
  authChoicePage();
}

function authChoicePage() {
  openModal('<h3>Quase lá!</h3><p class="msub">Como você quer finalizar seu agendamento?</p>'
    + '<div class="auth-choice">'
    + '<button class="choice" id="ch-guest"><i data-lucide="user-round"></i>'
    + '<span><b>Continuar sem cadastro</b><small>Rápido — só nome e telefone</small></span></button>'
    + '<button class="choice" id="ch-signup"><i data-lucide="user-round-plus"></i>'
    + '<span><b>Criar uma conta</b><small>Guarde seu histórico e agende mais rápido</small></span></button>'
    + '</div>');
  $('#ch-guest').onclick = guestFormPage;
  $('#ch-signup').onclick = signupFormPage;
}

function guestFormPage(err) {
  openModal('<h3>Seus dados</h3><p class="msub">É só o essencial, prometo</p>'
    + '<div class="field ' + (err === 'name' ? 'invalid' : '') + '"><label>Nome completo</label>'
    + '<input class="input" id="g-name" placeholder="Como devemos te chamar?">'
    + '<span class="err">Informe seu nome</span></div>'
    + '<div class="field ' + (err === 'phone' ? 'invalid' : '') + '"><label>Telefone / WhatsApp</label>'
    + '<input class="input" id="g-phone" inputmode="tel" placeholder="(11) 90000-0000">'
    + '<span class="err">Telefone inválido (mínimo 10 dígitos)</span></div>'
    + '<div class="field ' + (err === 'email' ? 'invalid' : '') + '"><label>E-mail (opcional)</label>'
    + '<input class="input" id="g-email" type="email" placeholder="voce@email.com">'
    + '<span class="err">Informe um e-mail válido</span></div>'
    + '<div class="modal-actions"><button class="btn btn-ghost btn-sm" data-close>Voltar</button>'
    + '<button class="btn btn-solid btn-sm" id="g-go">Ir ao pagamento <i data-lucide="arrow-right"></i></button></div>');
  const ph = $('#g-phone'); ph.oninput = function () { ph.value = maskPhone(ph.value); };
  $('#g-go').onclick = function () {
    const name = $('#g-name').value.trim(), phone = $('#g-phone').value,
      email = $('#g-email').value.trim();
    if (name.length < 2) return guestFormPage('name');
    if (phone.replace(/\D/g, '').length < 10) return guestFormPage('phone');
    if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return guestFormPage('email');
    payModalPage({ name: name, phone: phone, email: email });
  };
}

function signupFormPage(err) {
  const F = (id, lbl, ph, type) =>
    '<div class="field ' + (err === id ? 'invalid' : '') + '"><label>' + lbl + '</label>'
    + '<input class="input" id="' + id + '" type="' + (type || 'text') + '" placeholder="' + ph + '"></div>';
  openModal('<h3>Criar conta</h3><p class="msub">Seus dados ficam salvos para os próximos agendamentos</p>'
    + F('s-name', 'Nome completo', 'Seu nome')
    + F('s-phone', 'Telefone / WhatsApp', '(11) 90000-0000')
    + F('s-email', 'E-mail', 'voce@email.com', 'email')
    + '<div class="field ' + (err === 'pass' ? 'invalid' : '') + '"><label>Senha</label>'
    + '<input class="input" id="s-pass" type="password" placeholder="8+ caracteres, com letra e número">'
    + '<span class="err">Use 8+ caracteres, com letras e números</span></div>'
    + '<div class="modal-actions"><button class="btn btn-ghost btn-sm" data-close>Voltar</button>'
    + '<button class="btn btn-solid btn-sm" id="s-go">Criar conta <i data-lucide="arrow-right"></i></button></div>');
  const ph = $('#s-phone'); ph.oninput = function () { ph.value = maskPhone(ph.value); };
  $('#s-go').onclick = async function () {
    const btn = $('#s-go');
    const name = $('#s-name').value.trim(), phone = $('#s-phone').value,
      email = $('#s-email').value.trim(), pass = $('#s-pass').value;
    if (name.length < 2) return signupFormPage('name');
    if (phone.replace(/\D/g, '').length < 10) return signupFormPage('phone');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return signupFormPage('email');
    if (pass.length < 8 || !/[A-Za-z]/.test(pass) || !/\d/.test(pass)) return signupFormPage('pass');
    btn.disabled = true;
    try {
      const user = await Data.register({ name: name, email: email, phone: phone, password: pass });
      toast('Conta criada! Bem-vindo(a) ' + String(user.name).split(' ')[0]);
      payModalPage(user);
    } catch (e) {
      btn.disabled = false;
      if (e.status === 409) { toast(e.message, false); closeModal(); return go('#/login'); }
      toast(e.message, false);
    }
  };
}

function payModalPage(user) {
  const s = (CONFIG.services || []).find((x) => x.id === bk.serviceId);
  if (!s) return closeModal();
  openModal('<h3>Forma de pagamento</h3>'
    + '<p class="msub">' + esc(s.name) + ' · ' + fmtDate(bk.date) + ' às ' + bk.time + ' — ' + BRL(s.price) + '</p>'
    + '<div class="pay-options">'
    + '<button class="pay-opt" data-pay="pix"><i data-lucide="qr-code"></i>'
    + '<span><b>Pix</b><small>Reserve agora — a equipe confirma o Pix no WhatsApp</small></span>'
    + '<span class="tag">Reserva</span></button>'
    + '<button class="pay-opt" data-pay="card"><i data-lucide="credit-card"></i>'
    + '<span><b>Cartão</b><small>No local, na hora do atendimento</small></span>'
    + '<span class="tag">No local</span></button>'
    + '<button class="pay-opt" data-pay="cash"><i data-lucide="banknote"></i>'
    + '<span><b>Dinheiro</b><small>No local, na hora do atendimento</small></span>'
    + '<span class="tag">No local</span></button>'
    + '</div>'
    + '<div class="field" style="margin-top:20px"><label>Observações (opcional)</label>'
    + '<textarea class="input" id="p-notes" placeholder="Alguma preferência ou detalhe?"></textarea></div>'
    + '<div class="field" style="margin-top:20px"><label style="display:flex;align-items:flex-start;gap:8px;cursor:pointer">'
    + '<input type="checkbox" id="p-email-reminder" style="margin-top:4px">'
    + '<span>Receber lembrete por e-mail antes do agendamento</span></label>'
    + '<span class="hint" style="display:block;margin-top:4px">Enviaremos um lembrete para o e-mail informado.</span></div>'
    + '<div class="modal-actions"><button class="btn btn-ghost btn-sm" data-close>Cancelar</button>'
    + '<button class="btn btn-accent btn-sm" id="p-go" disabled>Confirmar agendamento '
    + '<i data-lucide="check"></i></button></div>');

  let pay = null;
  $$('.pay-opt').forEach((b) => {
    b.onclick = function () {
      pay = b.dataset.pay;
      $$('.pay-opt').forEach((x) => x.classList.toggle('sel', x === b));
      $('#p-go').disabled = false;
    };
  });
  $('#p-go').onclick = function () {
    if (!pay) return;
    finalizeBooking(user, pay, $('#p-notes').value.trim());
  };
}

async function finalizeBooking(user, payment, notes) {
  const s = (CONFIG.services || []).find((x) => x.id === bk.serviceId);
  const p = (CONFIG.staff || []).find((x) => x.id === bk.staffId);
  if (!s || !p) return;
  const btn = $('#p-go');
  if (btn) { btn.disabled = true; btn.textContent = 'Confirmando…'; }
  try {
    const booking = await Data.createBooking({
      serviceId: s.id, staffId: p.id, date: bk.date, time: bk.time,
      payment: payment, notes: notes,
      customer: { name: user.name, phone: user.phone || '', email: user.email || '' },
      emailReminder: ($('#p-email-reminder') && $('#p-email-reminder').checked) || false
    });
    writeStore(K.last, booking);
    delete AVAIL[bk.date];
    bkReset();
    closeModal();
    toast('Agendamento confirmado!');
    go('#/obrigado');
  } catch (e) {
    if (btn) { btn.disabled = false; btn.textContent = 'Confirmar agendamento'; refreshIcons(); }
    toast(e.message || 'Não foi possível concluir', false);
    if (e.status === 409) {
      closeModal();
      bk.busy = null;
      bk.step = 1;
      renderBooking();
      setTimeout(loadBusy, 30);
    }
  }
}

/* ═════════ 3. OBRIGADO ═════════ */
function renderThanks() {
  const b = readStore(K.last, null); if (!b) return go('#/home');
  const c = CONFIG.company;
  const payLbl = PAY_LABEL[b.payment] || b.payment;
  const firstName = String((b.customer && b.customer.name) || '').split(' ')[0] || 'tudo bom';
  const willEmail = b.emailReminder && b.customer.email;

  /* mensagem pronta para o WhatsApp do estabelecimento */
  const msg = 'Olá, ' + (c.name || '') + '! Aqui é ' + firstName + '. '
    + 'Quero ser avisado(a) com antecedência sobre meu agendamento nº ' + (b.code || String(b.id).slice(-6)) + ' — '
    + b.serviceName + ', em ' + fmtDate(b.date) + ' às ' + b.time
    + ', com ' + b.staffName + '. Cliente: ' + (b.customer ? b.customer.name : '') + '. '
    + 'Pode me confirmar?';
  const wa = waLink(msg);

  $('#app').innerHTML =
    '<div class="wordmark">' + esc((c.name || '?').split(' ')[0]) + '</div>'
    + '<div class="thanks-shell">'
    + '<div class="check-ring"><i data-lucide="check"></i></div>'
    + '<h2>Até breve, ' + esc(firstName) + '!</h2>'
    + '<p class="sub">Seu horário está reservado. Chegue com 5 minutinhos de folga.</p>'
    + '<div class="ticket">'
    + '<span class="ticket-notch l"></span><span class="ticket-notch r"></span>'
    + '<div class="ticket-head"><span class="tbrand">' + esc(c.name) + '</span>'
    + '<span class="tnum">Nº ' + esc(b.code || String(b.id).slice(-6)) + '</span></div>'
    + '<div class="ticket-body">'
    + '<div class="srow"><span>Serviço</span><strong>' + esc(b.serviceName) + '</strong></div>'
    + '<div class="srow"><span>Profissional</span><strong>' + esc(b.staffName) + '</strong></div>'
    + '<div class="srow"><span>Data</span><strong>' + fmtDate(b.date) + ' · ' + esc(b.time) + '</strong></div>'
    + '<div class="srow"><span>Cliente</span><strong>' + esc(b.customer.name) + ' · ' + esc(b.customer.phone) + '</strong></div>'
    + '<div class="srow"><span>Pagamento</span><strong>' + esc(payLbl) + '</strong></div>'
    + '<div class="srow total"><span>Valor</span><strong>' + BRL(b.price) + '</strong></div>'
    + '</div></div>'
    + (wa
      ? '<a class="remind-btn" id="remind" href="' + esc(wa) + '" target="_blank" rel="noopener">'
      + '<i data-lucide="message-circle"></i>Avisar pelo WhatsApp</a>'
      + '<p class="hint" style="margin-top:12px">Abrimos o WhatsApp com a mensagem pronta — '
      + 'é só enviar para ser avisado(a) com antecedência.</p>'
      : '<button class="remind-btn" id="remind"><i data-lucide="bell-ring"></i>Avise-me</button>'
        + '<p class="hint" style="margin-top:12px">Cadastre o WhatsApp da empresa no painel para liberar o aviso.</p>')
    + (willEmail
      ? '<p class="hint" style="margin-top:12px"><i data-lucide="mail"></i> Enviaremos um lembrete por e-mail para '
      + esc(b.customer.email) + ' antes do seu horário.</p>'
      : '')
    + '<div class="thanks-links">'
    + '<a class="link-arrow" href="#/booking">Agendar outro serviço <i data-lucide="arrow-right"></i></a>'
    + '<a class="link-arrow" href="#/home">Voltar ao início <i data-lucide="arrow-right"></i></a>'
    + '</div>'
    + '</div>';

  const btn = $('#remind');
  if (btn && !wa) {
    btn.onclick = function () {
      btn.classList.add('on');
      btn.innerHTML = '<i data-lucide="bell-check"></i>Lembrete ativado';
      refreshIcons();
      toast('Pronto! Você será avisado(a) antes do horário');
    };
  }
}

/* ═════════ 4. LOGIN / 5. CADASTRO ═════════ */
function renderLogin() {
  const firstWord = (CONFIG.company.name || '?').split(' ')[0];
  $('#app').innerHTML =
    '<div class="wordmark">' + esc(firstWord) + '</div>'
    + '<div class="auth-shell">'
    + '<a class="link-arrow auth-back" href="#/home"><i data-lucide="arrow-left"></i>Início</a>'
    + '<div class="auth-card">'
    + '<div class="brand-logo">' + logoHTML() + '</div>'
    + '<h2>Entrar</h2><p class="asub">Bem-vindo(a) de volta ao ' + esc(CONFIG.company.name) + '</p>'
    + '<div class="field"><label>E-mail</label>'
    + '<input class="input" id="l-email" type="email" autocomplete="username" placeholder="voce@email.com"></div>'
    + '<div class="field"><label>Senha</label>'
    + '<input class="input" id="l-pass" type="password" autocomplete="current-password" placeholder="••••••••"></div>'
    + '<button class="btn btn-solid" style="width:100%;justify-content:center" id="l-go">Entrar</button>'
    + '<p class="auth-alt">Ainda não tem conta? <a href="#/cadastro">Cadastre-se</a></p>'
    + (OFFLINE
      ? '<div class="demo-hint"><b>Demonstração (offline)</b><br>'
      + 'Gestor: admin@solano.com · admin123<br>Cliente: cliente@exemplo.com · 123456</div>'
      : '')
    + '</div></div>';
  refreshIcons();

  const tryLogin = async function () {
    const btn = $('#l-go');
    const email = $('#l-email').value.trim(), pass = $('#l-pass').value;
    if (!email || !pass) return toast('Informe e-mail e senha', false);
    btn.disabled = true; btn.textContent = 'Verificando…';
    try {
      const u = await Data.login(email, pass);
      toast('Olá, ' + String(u.name).split(' ')[0] + '!');
      btn.disabled = false; btn.textContent = 'Entrar';
      go(u.role === 'admin' ? '#/admin' : '#/home');
    } catch (e) {
      btn.disabled = false; btn.textContent = 'Entrar';
      toast(e.message, false);
    }
  };
  $('#l-go').onclick = tryLogin;
  $('#l-pass').onkeydown = (e) => { if (e.key === 'Enter') tryLogin(); };
}

function renderRegister() {
  const firstWord = (CONFIG.company.name || '?').split(' ')[0];
  $('#app').innerHTML =
    '<div class="wordmark">' + esc(firstWord) + '</div>'
    + '<div class="auth-shell">'
    + '<a class="link-arrow auth-back" href="#/home"><i data-lucide="arrow-left"></i>Início</a>'
    + '<div class="auth-card">'
    + '<div class="brand-logo">' + logoHTML() + '</div>'
    + '<h2>Criar conta</h2><p class="asub">Agende mais rápido e guarde seu histórico</p>'
    + '<div class="field"><label>Nome completo</label>'
    + '<input class="input" id="r-name" placeholder="Seu nome"></div>'
    + '<div class="field"><label>Endereço da sua página (slug)</label>'
    + '<input class="input" id="r-slug" placeholder="minha-empresa" spellcheck="false" '
    + 'title="só letras minúsculas, números e hífen">'
    + '<span class="hint" style="font-size:11px">Sua página ficará em /seu-slug</span></div>'
    + '<div class="field"><label>Telefone / WhatsApp</label>'
    + '<input class="input" id="r-phone" placeholder="(11) 90000-0000"></div>'
    + '<div class="field"><label>E-mail</label>'
    + '<input class="input" id="r-email" type="email" placeholder="voce@email.com"></div>'
    + '<div class="field"><label>Senha</label>'
    + '<input class="input" id="r-pass" type="password" placeholder="8+ caracteres, com letra e número"></div>'
    + '<button class="btn btn-solid" style="width:100%;justify-content:center" id="r-go">Criar minha conta</button>'
    + '<p class="auth-alt">Já tem conta? <a href="#/login">Entrar</a></p>'
    + '</div></div>';
  refreshIcons();

  $('#r-phone').oninput = (e) => { e.target.value = maskPhone(e.target.value); };
  $('#r-go').onclick = async function () {
    const name = $('#r-name').value.trim(), phone = $('#r-phone').value,
      email = $('#r-email').value.trim(), pass = $('#r-pass').value,
      slug = String($('#r-slug').value || '').trim().toLowerCase();
    if (name.length < 2) return toast('Informe seu nome', false);
    if (!slugOkFront(slug)) return toast('Slug inválido: use letras minúsculas, números e hífen (3 a 40)', false);
    if (phone.replace(/\D/g, '').length < 10) return toast('Telefone inválido', false);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('E-mail inválido', false);
    if (pass.length < 8 || !/[A-Za-z]/.test(pass) || !/\d/.test(pass)) {
      return toast('Senha precisa de 8+ caracteres, com letras e números', false);
    }
    const btn = $('#r-go');
    btn.disabled = true; btn.textContent = 'Criando…';
    try {
      await Data.register({ name: name, email: email, phone: phone, password: pass, slug: slug });
      toast('Conta criada! Bem-vindo(a)');
      go('#/admin');
    } catch (e) {
      btn.disabled = false; btn.textContent = 'Criar minha conta';
      toast(e.message, false);
    }
  };
}

/* ═════════ PLANOS (landing) ═════════ */
async function renderPlanos() {
  const planos = await Data.planos().catch(() => []);
  let cards = '';
  planos.forEach((p) => {
    const destaque = p.id === 'anual';
    cards += '<div class="plano-card' + (destaque ? ' destaque' : '') + '">'
      + '<div class="plano-nome">' + esc(p.nome) + '</div>'
      + (destaque ? '<div class="plano-economia">Mais escolhido</div>' : '')
      + '<div class="plano-preco">R$ ' + (p.valor / 100).toFixed(2) + '<span>/' + (p.id === 'mensal' ? 'mês' : 'ano') + '</span></div>'
      + '<div class="plano-desc">' + esc(p.descricao) + '</div>'
      + '<button class="btn btn-accent btn-sm plano-btn" data-plano="' + p.id + '">Escolher</button>'
      + '</div>';
  });
  $('#app').innerHTML =
    '<div class="wordmark">' + esc((CONFIG.company.name || 'Agende Já').split(' ')[0]) + '</div>'
    + '<div class="planos-section">'
    + '<div class="container">'
    + '<div class="planos-head"><h2>Escolha seu plano</h2>'
    + '<p>Comece grátis por 15 dias ou assine um plano para continuar usando o aplicativo.</p></div>'
    + '<div class="planos-grid">' + cards + '</div>'
    + '<div style="text-align:center;margin-top:30px">'
    + '<button class="btn btn-ghost btn-sm" id="planos-cadastro">Criar minha empresa <i data-lucide="arrow-right"></i></button>'
    + '</div></div></div>';
  refreshIcons();
  $$('.plano-btn').forEach((b) => {
    b.onclick = function () {
      const plano = b.dataset.plano;
      const p = planos.find((x) => x.id === plano);
      sessionStorage.setItem('al.plano', plano);
      sessionStorage.setItem('al.planoValor', p.valor);
      go('#/checkout');
    };
  });
  $('#planos-cadastro').onclick = function () { go('#/cadastro'); };
}

/* ═════════ CHECKOUT ═════════ */
async function renderCheckout() {
  const plano = sessionStorage.getItem('al.plano') || 'mensal';
  const valor = Number(sessionStorage.getItem('al.planoValor') || (plano === 'anual' ? 35000 : 3500));
  const nome = plano === 'anual' ? 'Plano Anual' : 'Plano Mensal';
  const desc = plano === 'anual' ? 'R$ 350,00 por ano' : 'R$ 35,00 por mês';

  $('#app').innerHTML =
    '<div class="wordmark">' + esc((CONFIG.company.name || 'Agende Já').split(' ')[0]) + '</div>'
    + '<div class="checkout-shell">'
    + '<div class="checkout-head">'
    + '<h2>Finalize sua inscrição</h2>'
    + '<div class="checkout-progress">'
    + '<div class="checkout-step on"></div>'
    + '<div class="checkout-step"></div>'
    + '<div class="checkout-step"></div>'
    + '</div></div>'
    + '<div class="checkout-form">'
    + '<div class="field"><label>Nome completo</label>'
    + '<input class="input" id="ck-name" placeholder="Seu nome"></div>'
    + '<div class="field"><label>CPF</label>'
    + '<input class="input" id="ck-cpf" placeholder="000.000.000-00"></div>'
    + '<div class="field"><label>E-mail</label>'
    + '<input class="input" id="ck-email" type="email" placeholder="seu@email.com"></div>'
    + '<div class="field"><label>Escolha como pagar</label>'
    + '<div class="pag-metodos">'
    + '<button class="pag-metodo sel" data-metodo="pix">'
    + '<span class="pag-icone">📱</span><div class="pag-nome">Pix</span><div class="pag-sub">Pague agora</span></button>'
    + '<button class="pag-metodo" data-metodo="card">'
    + '<span class="pag-icone">💳</span><div class="pag-nome">Cartão</span><div class="pag-sub">Em breve</span></button>'
    + '<button class="pag-metodo" data-metodo="boleto">'
    + '<span class="pag-icone">🧾</span><div class="pag-nome">Boleto</span><div class="pag-sub">Em breve</span></button>'
    + '</div></div>'
    + '<button class="btn btn-accent" style="width:100%" id="ck-pagar">Pagar R$ ' + (valor / 100).toFixed(2) + ' <i data-lucide="arrow-right"></i></button>'
    + '</div>'
    + '<div class="checkout-resumo">'
    + '<h3>Resumo</h3>'
    + '<div class="checkout-item"><span>' + nome + '</span><span>R$ ' + (valor / 100).toFixed(2) + '</span></div>'
    + '<div class="checkout-item total"><span>Total</span><span>R$ ' + (valor / 100).toFixed(2) + '</span></div>'
    + '</div>'
    + '</div>'
    + '</div>';
  refreshIcons();

  let metodo = 'pix';
  $$('.pag-metodo').forEach((b) => {
    b.onclick = function () {
      metodo = b.dataset.metodo;
      $$('.pag-metodo').forEach((x) => x.classList.remove('sel'));
      b.classList.add('sel');
      if (metodo !== 'pix') {
        toast('Método ' + metodo + ' disponível em breve', false);
      }
    };
  });

  $('#ck-pagar').onclick = async function () {
    const btn = $('#ck-pagar');
    const name = $('#ck-name').value.trim();
    const email = $('#ck-email').value.trim();
    if (!name) return toast('Informe seu nome', false);
    if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('Informe um e-mail válido', false);
    if (metodo !== 'pix') return toast('Método em breve', false);
    btn.disabled = true; btn.textContent = 'Gerando Pix…';
    try {
      /* Pega o tenant do usuário logado */
      const me = session();
      if (!me) return go('#/login');
      const r = await Data.criarPagamento(me.tenantId || '', plano, email, valor);
      if (r.error) throw new Error(r.error);
      const pag = r.pagamento || {};
      $('#app').innerHTML =
        '<div class="checkout-shell">'
        + '<div class="checkout-head"><h2>Pagamento Pix</h2></div>'
        + '<div class="checkout-form" style="text-align:center">'
        + (pag.qrCodeLink ? '<a href="' + pag.qrCodeLink + '" target="_blank" rel="noopener">'
        + '<img src="' + (pag.qrCode || '') + '" alt="QR Pix" style="width:220px;margin:20px 0"></a>' : '<p>QR code não disponível</p>')
        + '<div class="checkout-item"><span>Valor</span><span>R$ ' + (valor / 100).toFixed(2) + '</span></div>'
        + '<div class="checkout-item total"><span>Total</span><span>R$ ' + (valor / 100).toFixed(2) + '</span></div>'
        + '<p class="hint">Após o pagamento, seu plano será ativado automaticamente.</p>'
        + '<div class="modal-actions" style="justify-content:center">'
        + '<button class="btn btn-accent" id="ck-confirmado">Já paguei <i data-lucide="check"></i></button>'
        + '</div></div></div>';
      refreshIcons();
      $('#ck-confirmado').onclick = async function () {
        try {
          const { error } = await Data.updateTenant(me.tenantId || '', {
            plano: plano,
            plano_ate: new Date(Date.now() + (plano === 'anual' ? 365 : 30) * 86400000).toISOString(),
            is_active: true
          });
          if (error) throw new Error(error.message || 'Erro ao ativar');
          toast('Plano ativado!');
          go('#/admin');
        } catch (e) { toast(e.message, false); }
      };
    } catch (e) {
      btn.disabled = false; btn.textContent = 'Pagar R$ ' + (valor / 100).toFixed(2);
      toast(e.message, false);
    }
  };
}

/* ═════════ 6. LOGIN DE EMPRESA (super-admin, sem slug) ═════════ */
function renderLoginEmpresa() {
  $('#app').innerHTML =
    '<div class="wordmark">Agende Já</div>'
    + '<div class="auth-shell">'
    + '<div class="auth-card">'
    + '<div class="brand-logo brand-logo-text"><span class="ui-logo">A</span><span class="ui-bname">Agende Já</span></div>'
    + '<h2>Entrar — Gestor</h2>'
    + '<p class="asub">Acesso ao painel da sua empresa</p>'
    + '<div class="field"><label>E-mail</label>'
    + '<input class="input" id="le-email" type="email" autocomplete="username" placeholder="seu@email.com"></div>'
    + '<div class="field"><label>Senha</label>'
    + '<input class="input" id="le-pass" type="password" autocomplete="current-password" placeholder="••••••••"></div>'
    + '<div class="field"><label>Endereço da sua página (opcional)</label>'
    + '<input class="input" id="le-slug" placeholder="minha-empresa" spellcheck="false" '
    + 'title="só letras minúsculas, números e hífen">'
    + '<span class="hint" style="font-size:11px">Deixe em branco para entrar com apenas e-mail e senha</span></div>'
    + '<button class="btn btn-solid" style="width:100%;justify-content:center" id="le-go">Entrar</button>'
    + '<p class="auth-alt">Ainda não tem empresa? <a href="#/cadastro-empresa">Criar minha empresa</a></p>'
    + '</div></div>';
  refreshIcons();

  const tryLogin = async function () {
    const btn = $('#le-go');
    const email = $('#le-email').value.trim(), pass = $('#le-pass').value;
    const slug = String($('#le-slug').value || '').trim().toLowerCase();
    if (!email || !pass) return toast('Informe e-mail e senha', false);
    btn.disabled = true; btn.textContent = 'Entrando…';
    try {
      const r = await Data.loginEmpresa(email, pass, slug || undefined);
      toast('Olá, ' + String(r.user.name).split(' ')[0] + '!');
      btn.disabled = false; btn.textContent = 'Entrar';
      go(r.tenant && r.tenant.slug ? '#/' + r.tenant.slug + '#/admin' : '#/admin');
    } catch (e) {
      btn.disabled = false; btn.textContent = 'Entrar';
      toast(e.message, false);
    }
  };
  $('#le-go').onclick = tryLogin;
  $('#le-pass').onkeydown = (e) => { if (e.key === 'Enter') tryLogin(); };
}

/* ═════════ 7. CADASTRO DE EMPRESA (super-admin, sem slug) ═════════ */
function renderCadastroEmpresa() {
  $('#app').innerHTML =
    '<div class="wordmark">Agende Já</div>'
    + '<div class="auth-shell">'
    + '<div class="auth-card">'
    + '<div class="brand-logo brand-logo-text"><span class="ui-logo">A</span><span class="ui-bname">Agende Já</span></div>'
    + '<h2>Criar minha empresa</h2>'
    + '<p class="asub">Sua página de agendamento fica em /seu-slug</p>'
    + '<div class="field"><label>Nome da empresa</label>'
    + '<input class="input" id="ce-name" placeholder="Bella Hair"></div>'
    + '<div class="field"><label>Endereço da página (slug)</label>'
    + '<input class="input" id="ce-slug" placeholder="bella-hair" spellcheck="false" '
    + 'title="só letras minúsculas, números e hífen">'
    + '<span class="hint" style="font-size:11px">Sua página ficará em /bella-hair</span></div>'
    + '<div class="field"><label>Seu nome (responsável)</label>'
    + '<input class="input" id="ce-responsible" placeholder="Seu nome completo"></div>'
    + '<div class="field"><label>Telefone / WhatsApp</label>'
    + '<input class="input" id="ce-phone" placeholder="(11) 90000-0000"></div>'
    + '<div class="field"><label>E-mail</label>'
    + '<input class="input" id="ce-email" type="email" placeholder="seu@email.com"></div>'
    + '<div class="field"><label>Senha</label>'
    + '<input class="input" id="ce-pass" type="password" placeholder="8+ caracteres, com letra e número"></div>'
    + '<button class="btn btn-solid" style="width:100%;justify-content:center" id="ce-go">Criar minha empresa</button>'
    + '<p class="auth-alt">Já tem empresa? <a href="#/login-empresa">Entrar</a></p>'
    + '</div></div>';
  refreshIcons();

  $('#ce-phone').oninput = (e) => { e.target.value = maskPhone(e.target.value); };

  $('#ce-go').onclick = async function () {
    const name = $('#ce-name').value.trim(), slug = String($('#ce-slug').value || '').trim().toLowerCase(),
      responsible = $('#ce-responsible').value.trim(), phone = $('#ce-phone').value,
      email = $('#ce-email').value.trim(), pass = $('#ce-pass').value;
    if (name.length < 2) return toast('Informe o nome da empresa', false);
    if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length < 3 || slug.length > 40) {
      return toast('Slug inválido: use letras minúsculas, números e hífen (3 a 40)', false);
    }
    if (responsible.length < 2) return toast('Informe seu nome completo', false);
    if (phone.replace(/\D/g, '').length < 10) return toast('Telefone inválido', false);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return toast('E-mail inválido', false);
    if (pass.length < 8 || !/[A-Za-z]/.test(pass) || !/\d/.test(pass)) {
      return toast('Senha precisa de 8+ caracteres, com letras e números', false);
    }
    const btn = $('#ce-go');
    btn.disabled = true; btn.textContent = 'Criando…';
    try {
      const r = await Data.registerEmpresa({ name, slug, email, phone, password: pass, responsible });
      toast('Empresa criada! Bem-vindo(a) ' + String(r.user.name).split(' ')[0]);
      go(r.tenant && r.tenant.slug ? '#/' + r.tenant.slug + '#/admin' : '#/admin');
    } catch (e) {
      btn.disabled = false; btn.textContent = 'Criar minha empresa';
      toast(e.message, false);
    }
  };
}
