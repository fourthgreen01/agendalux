# Comunicação com clientes existentes — Novas funcionalidades

Comunicados prontos para enviar à base de clientes que já usa a página de agendamento, avisando que agora recebem lembretes automáticos por WhatsApp e e-mail.

Tom: acolhedor, claro, em português do Brasil. Sem mensagens de voz — apenas texto.

---

## 1. E-mail — Anúncio para clientes existentes

**Assunto (opção A):**
```
Suas consultas agora têm lembrete automático 📲 — {nome_negocio}
```

**Assunto (opção B, mais direto):**
```
Não esqueça mais o seu horário: lembrete no WhatsApp está ativo
```

**Corpo (HTML):**

```html
<h2>Olá, {nome_cliente}! 👋</h2>

<p>Temos uma novidade para facilitar a sua rotina: a partir de agora, quando você agendar um horário pela nossa página, recebe um <b>lembrete automático no WhatsApp e por e-mail</b>, com 2 horas de antecedência.</p>

<p>É assim que funciona:</p>

<ol>
  <li>Você marca o serviço, o dia e o horário pelo link <a href="{link_agendamento}">{nome_negocio}</a>.</li>
  <li>Recebe uma confirmação por e-mail e WhatsApp logo em seguida.</li>
  <li>Duas horas antes do horário, enviamos um lembrete com todos os dados — serviço, profissional, data e hora.</li>
  <li>Você confirma a presença com um toque, ou reagenda se precisar.</li>
</ol>

<p><b>Por que isso ajuda você:</b> nada de esquecer o horário, nada de ligações perdidas. Tudo fica registrado e você chega no dia e hora certos.</p>

<p style="margin-top:24px;">
  <a href="{link_agendamento}" style="background:#B4652E;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;display:inline-block;">Ver meus próximos horários</a>
</p>

<p style="margin-top:24px;font-size:14px;color:#666;">
  Qualquer dúvida, é só responder este e-mail ou nos chamar no WhatsApp: {whatsapp_negocio}<br>
  Até breve,<br>
  <b>{nome_negocio}</b><br>
  {endereco}
</p>
```

**Corpo (texto puro, fallback):**

```
Olá, {nome_cliente}!

Temos uma novidade: a partir de agora, quando você agendar um horário pela nossa página, recebe um lembrete automático no WhatsApp e por e-mail, com 2 horas de antecedência.

Como funciona:
1. Você marca o serviço, dia e horário pelo link {link_agendamento}.
2. Recebe confirmação por e-mail e WhatsApp.
3. Duas horas antes, enviamos o lembrete com serviço, profissional, data e hora.
4. Você confirma com um toque, ou reagenda se precisar.

Vantagem para você: nada de esquecer o horário, nada de ligações perdidas.

Acesse seus horários: {link_agendamento}

Dúvidas? {whatsapp_negocio}

Até breve,
{nome_negocio}
{endereco}
```

---

## 2. WhatsApp — Anúncio curto para clientes existentes

**Disparo:** mensagem de texto única (transmissão ou individual), sem áudio.

```
Oi, {nome_cliente}! 👋

Boa notícia da {nome_negocio}: agora você recebe lembrete automático por WhatsApp e e-mail, 2 horas antes do seu horário agendado.

É só marcar pelo nosso link: {link_agendamento}

Confirmar ou reagendar é um toque. Até a próxima!

Dúvidas: {whatsapp_negocio}
```

---

## 3. Mensagem fixa para a página de agendamento (widget/avisos)

Texto curto para exibir na página pública do cliente, abaixo do botão de agendamento:

> "Agende agora e receba lembretes automáticos por WhatsApp e e-mail, 2 horas antes do seu horário. Menos esquecimento, mais organização."

---

## 4. Script para o gestor (uso no atendimento presencial/telefone)

Se o cliente perguntar sobre os lembretes:

> "Oi! Sim, agora enviamos lembretes automáticos pelo WhatsApp e e-mail, duas horas antes do seu horário. É só agendar pelo nosso link que você recebe a confirmação e o lembrete direto no celular. Se preferir não receber, é só nos avisar."

---

## Quem receber e quando

| Grupo | Quando enviar | Canal |
|---|---|---|
| Clientes com agendamento futuro (próximos 30 dias) | Imediatamente, ao ativar o recurso | E-mail + WhatsApp |
| Clientes que agendaram nos últimos 90 dias | Na semana seguinte ao lançamento | E-mail |
| Todos os contatos da base | Na divulgação geral (Fase 3 do plano) | WhatsApp texto + redes sociais |

---

## Regras importantes

- Apenas texto no WhatsApp. Nenhum áudio de voz (VM).
- Respeitar opt-out: se o cliente pedir para parar de receber, não reenviar lembretes.
- Telefone da empresa para contato: {whatsapp_negocio} (ex.: (44) 98807-4466).
- Link de agendamento: {link_agendamento} (ex.: https://agendalux.vercel.app/seu-slug).
