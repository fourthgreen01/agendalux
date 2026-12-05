'use strict';

(function () {
  const $ = (selector) => document.querySelector(selector);
  const form = $('#checkout-form');
  const submit = $('#checkout-submit');
  const error = $('#checkout-error');
  const status = $('#account-status');
  const telaEscolha = $('#tela-escolha');
  const prices = { mensal: 35, anual: 350 };
  let plan = new URLSearchParams(location.search).get('plano') === 'anual' ? 'anual' : 'mensal';
  let mode = 'cadastro'; /* 'cadastro' | 'login' */

  function money(value) {
    return Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function showError(message) {
    error.textContent = message || '';
    error.classList.toggle('visible', !!message);
  }

  function setStatus(message, kind) {
    status.textContent = message || '';
    status.className = 'checkout-account-status';
    if (kind === 'good') status.classList.add('good');
    else if (kind === 'bad') status.classList.add('bad');
  }

  function activeFields() {
    const group = mode === 'login' ? $('#fields-login') : $('#fields-cadastro');
    return Array.from(group.querySelectorAll('input, select, textarea'));
  }

  function camposValidos(report) {
    for (const field of activeFields()) {
      if (!field.checkValidity()) {
        if (report) field.reportValidity();
        return false;
      }
    }
    return true;
  }

  function updateSubmitState() {
    submit.disabled = !camposValidos(false);
  }

  function resetSubmit() {
    submit.querySelector('span').textContent = 'Gerar Pix e finalizar inscrição';
    updateSubmitState();
  }

  function updatePlan(next) {
    plan = next === 'anual' ? 'anual' : 'mensal';
    document.querySelectorAll('.checkout-plan-option').forEach((button) => {
      const selected = button.dataset.plan === plan;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', selected ? 'true' : 'false');
    });
    $('#checkout-total').textContent = 'R$ ' + money(prices[plan]);
    const url = new URL(location.href);
    url.searchParams.set('plano', plan);
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  }

  function slugify(value) {
    return String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
  }

  function updateSlug() {
    const slug = $('#company-slug').value.trim().toLowerCase();
    $('#slug-preview').textContent = slug || 'seu-negocio';
  }

  function mostrarTelaEscolha() {
    telaEscolha.style.display = '';
    form.style.display = 'none';
    showError('');
    setStatus('');
    submit.disabled = true;
  }

  function mostrarFormulario(next) {
    mode = next;
    $('#checkout-mode').value = next;
    $('#fields-cadastro').style.display = next === 'cadastro' ? '' : 'none';
    $('#fields-login').style.display = next === 'login' ? '' : 'none';
    $('#btn-voltar-escolha').style.display = '';
    telaEscolha.style.display = 'none';
    form.style.display = '';
    showError('');
    setStatus('');
    updateSubmitState();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  document.querySelectorAll('.checkout-plan-option').forEach((button) => {
    button.addEventListener('click', () => updatePlan(button.dataset.plan));
  });
  updatePlan(plan);

  $('#btn-cadastro').addEventListener('click', () => mostrarFormulario('cadastro'));
  $('#btn-login').addEventListener('click', () => mostrarFormulario('login'));

  $('#btn-voltar-escolha').addEventListener('click', mostrarTelaEscolha);

  $('#company-slug').addEventListener('input', () => { updateSlug(); });
  $('#company-name').addEventListener('input', (event) => {
    $('#company-slug').value = slugify(event.target.value);
    updateSlug();
  });
  $('#owner-cpf').addEventListener('input', (event) => {
    const d = event.target.value.replace(/\D/g, '').slice(0, 11);
    event.target.value = d.replace(/^(\d{3})(\d)/, '$1.$2')
      .replace(/^(\d{3})\.(\d{3})(\d)/, '$1.$2.$3')
      .replace(/(\d{3})(\d{1,2})$/, '$1-$2');
  });

  $('#link-to-cadastro').addEventListener('click', () => mostrarFormulario('cadastro'));
  $('#link-to-login').addEventListener('click', () => mostrarFormulario('login'));

  form.addEventListener('input', updateSubmitState);
  form.addEventListener('change', updateSubmitState);

  function cpfValido(cpf) {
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

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showError('');
    setStatus('');
    if (!camposValidos(true)) return;

    submit.disabled = true;
    submit.querySelector('span').textContent = 'Processando…';

    try {
      if (mode === 'login') {
        const email = $('#login-email').value.trim().toLowerCase();
        const password = $('#login-password').value;
        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          showError('Informe um e-mail válido');
          resetSubmit();
          return;
        }
        const response = await fetch('/api/checkout?action=login-pay', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password, plano: plan })
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Não foi possível gerar o pagamento.');
        mostrarPagamento(data.pagamento || {}, data.tenant || {}, data.plano || plan);
      } else {
        const email = $('#owner-email').value.trim().toLowerCase();
        const cpf = $('#owner-cpf').value.replace(/\D/g, '');
        const password = $('#owner-password').value;
        const passwordConfirm = $('#owner-password-confirm').value;

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          showError('Informe um e-mail válido');
          resetSubmit();
          return;
        }
        if (cpf.length !== 11) {
          showError('Informe um CPF válido');
          resetSubmit();
          return;
        }
        if (!cpfValido(cpf)) {
          showError('CPF inválido. Confira os dígitos.');
          resetSubmit();
          return;
        }
        if (password !== passwordConfirm) {
          showError('As senhas não são iguais.');
          resetSubmit();
          return;
        }
        if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
          showError('A senha precisa ter pelo menos 8 caracteres, com letras e números.');
          resetSubmit();
          return;
        }

        const payload = {
          companyName: $('#company-name').value.trim(),
          slug: $('#company-slug').value.trim().toLowerCase(),
          ownerName: $('#owner-name').value.trim(),
          cpf: cpf,
          email: email,
          phone: $('#owner-phone').value.trim(),
          password: password,
          plano: plan
        };
        const response = await fetch('/api/checkout', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Não foi possível gerar o pagamento.');
        mostrarPagamento(data.pagamento || {}, data.tenant || {}, data.plano || plan);
      }
    } catch (e) {
      showError(e.message || 'Não foi possível gerar o pagamento. Tente novamente.');
      resetSubmit();
    }
  });

  function mostrarPagamento(pagamento, tenant, planoSelecionado) {
    const main = $('#checkout-main');
    const result = $('#checkout-result');
    main.style.display = 'none';
    result.classList.add('visible');
    $('#checkout-result-copy').textContent = 'Pagamento de R$ ' + money(prices[planoSelecionado] || prices[plan])
      + ' para ' + (tenant && tenant.name ? tenant.name : 'sua empresa') + '. Escaneie o QR Code no aplicativo do seu banco.';

    const qr = $('#checkout-qr');
    const noQr = $('#checkout-no-qr');
    const remoteLink = $('#pix-qr-link');
    const copyCode = $('#pix-copy-code');
    const copyButton = $('#copy-pix');
    if (pagamento.qrCode && /^(data:image\/|https?:\/\/)/i.test(String(pagamento.qrCode))) {
      qr.src = pagamento.qrCode;
      qr.hidden = false;
    } else if (pagamento.qrCodeLink && /^https?:\/\//i.test(String(pagamento.qrCodeLink))) {
      remoteLink.href = pagamento.qrCodeLink;
      remoteLink.hidden = false;
    }
    if (pagamento.pixCopiaCola) {
      copyCode.value = pagamento.pixCopiaCola;
      copyCode.hidden = false;
      copyButton.hidden = false;
    }
    if (!pagamento.qrCode && !pagamento.qrCodeLink) {
      noQr.textContent = pagamento.pixCopiaCola
        ? 'O provedor não enviou a imagem do QR. Use o código Pix copia e cola abaixo.'
        : 'O provedor não retornou os dados do Pix. Volte aos planos e gere uma nova cobrança.';
      noQr.hidden = false;
      noQr.classList.add('checkout-no-qr');
    }
    if (window.lucide) window.lucide.createIcons();
    window.scrollTo({ top: 0, behavior: 'smooth' });

    if (pagamento.id) iniciarPolling(pagamento.id, planoSelecionado);
  }

  let pollingTimer = null;
  function iniciarPolling(chargeId, planoSelecionado) {
    if (!chargeId) return;
    if (pollingTimer) clearInterval(pollingTimer);

    const intervalMs = 5000;

    pollingTimer = setInterval(async () => {
      try {
        const res = await fetch('/api/checkout?action=status&chargeId=' + encodeURIComponent(chargeId), {
          method: 'GET',
          headers: { 'Accept': 'application/json' }
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) return;

        if (data.pago) {
          clearInterval(pollingTimer);
          pollingTimer = null;
          mostrarPagamentoConfirmado(planoSelecionado);
          return;
        }
        if (data.fechado) {
          clearInterval(pollingTimer);
          pollingTimer = null;
          const noQr = $('#checkout-no-qr');
          if (noQr) {
            noQr.hidden = false;
            noQr.classList.remove('checkout-no-qr');
            noQr.style.color = 'var(--danger)';
            noQr.textContent = 'O pagamento não foi identificado. Tente gerar uma nova cobrança.';
          }
          return;
        }
      } catch (e) {
        /* segue tentando no próximo intervalo */
      }
    }, intervalMs);
  }

  function mostrarPagamentoConfirmado(planoSelecionado) {
    const result = $('#checkout-result');
    result.classList.add('visible');
    $('#checkout-result-copy').textContent = 'Pagamento de R$ ' + money(prices[planoSelecionado] || prices[plan])
      + ' confirmado. Sua empresa será ativada em instantes. Você receberá a confirmação por e-mail.';
    const qr = $('#checkout-qr');
    const remoteLink = $('#pix-qr-link');
    const copyCode = $('#pix-copy-code');
    const copyButton = $('#copy-pix');
    const noQr = $('#checkout-no-qr');
    if (qr) qr.hidden = true;
    if (remoteLink) remoteLink.hidden = true;
    if (copyCode) copyCode.hidden = true;
    if (copyButton) copyButton.hidden = true;
    if (noQr) {
      noQr.hidden = false;
      noQr.classList.remove('checkout-no-qr');
      noQr.style.color = 'var(--ok)';
      noQr.textContent = 'Pagamento confirmado! Sua empresa será ativada em instantes. Confira seu e-mail com a confirmação.';
    }
    if (window.lucide) window.lucide.createIcons();
    window.scrollTo({ top: 0, behavior: 'smooth' });

    setTimeout(() => {
      location.href = '/';
    }, 3000);
  }

  $('#copy-pix').addEventListener('click', async () => {
    const code = $('#pix-copy-code').value;
    try {
      await navigator.clipboard.writeText(code);
      $('#copy-pix').textContent = 'Código copiado';
    } catch (e) {
      $('#pix-copy-code').focus();
      $('#pix-copy-code').select();
      $('#copy-pix').textContent = 'Selecione e copie o código';
    }
  });

  if (window.lucide) window.lucide.createIcons();

  /* Inicia na tela de escolha */
  mostrarTelaEscolha();
})();
