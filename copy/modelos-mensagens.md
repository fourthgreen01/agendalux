# Modelos de mensagem — Lembretes automáticos (e-mail + WhatsApp)

Modelos prontos para disparo pelo worker do Baileys (WhatsApp) e por e-mail. A tabela `message_queue` já suporta os tipos `reminder`, `confirm`, `cancel` e `custom`. Os textos usam placeholders entre chaves que o back-end deve substituir pelos dados reais do agendamento.

Tom: acolhedor, direto, profissional, português do Brasil. Sem mensagens de voz (VM) — apenas texto.

---

## 1. WhatsApp — Lembrete (2 horas antes)

**Tipo:** `reminder`  
**Disparo:** 2 horas antes do horário agendado (trigger `enqueue_reminder` já enfileira)

```
Oi, {nome_cliente}! 👋

Lembrete: você tem {servico} amanhã, {data} às {hora}, com {profissional}.
📍 {nome_negocio} — {endereco}

Tudo certo? Responda:
1 ✅ Confirmar
2 🔁 Reagendar
3 ❌ Cancelar

Até logo!
```

**Versão curta (se preferir mais enxuta):**

```
Oi {nome_cliente}! Lembrete: {servico} em {data} às {hora} com {profissional} ({nome_negocio}). Confirma? Responda 1 para sim, 2 para reagendar.
```

---

## 2. WhatsApp — Confirmação de agendamento (logo após marcar)

**Tipo:** `confirm`  
**Disparo:** imediatamente após o agendamento ser confirmado

```
✅ Agendamento confirmado!

{servico}
📅 {data} às {hora}
👩‍💼 {profissional}
💰 {preco}

{nome_negocio} — {endereco}

Lembrete: avisamos por WhatsApp 2 horas antes. Qualquer dúvida, é só chamar.
```

---

## 3. WhatsApp — Cancelamento / Reagendamento

**Tipo:** `cancel`  
**Disparo:** quando o cliente cancela ou o negócio cancela/remarca

```
Oi, {nome_cliente}! 👋

Seu agendamento de {servico} em {data} às {hora} foi cancelado.

Quer marcar um novo horário? Acesse: {link_agendamento}

Até a próxima, {nome_negocio}.
```

---

## 4. E-mail — Lembrete (assunto + corpo)

**Tipo:** `reminder`  
**Disparo:** 2 horas antes do horário agendado (mesmo gatilho do WhatsApp)

**Assunto:**
```
Lembrete: seu {servico} é amanhã às {hora} — {nome_negocio}
```

**Corpo (HTML):**

```html
<h2>Olá, {nome_cliente}! 👋</h2>

<p>Este é um lembrete do seu agendamento:</p>

<table style="border-collapse:collapse;font-family:sans-serif;color:#1D1A16;">
  <tr><td style="padding:6px 0;"><b>Serviço:</b></td><td style="padding:6px 0;">{servico}</td></tr>
  <tr><td style="padding:6px 0;"><b>Data e hora:</b></td><td style="padding:6px 0;">{data} às {hora}</td></tr>
  <tr><td style="padding:6px 0;"><b>Profissional:</b></td><td style="padding:6px 0;">{profissional}</td></tr>
  <tr><td style="padding:6px 0;"><b>Valor:</b></td><td style="padding:6px 0;">{preco}</td></tr>
  <tr><td style="padding:6px 0;"><b>Local:</b></td><td style="padding:6px 0;">{nome_negocio} — {endereco}</td></tr>
</table>

<p style="margin-top:16px;">Você receberá um lembrete também no WhatsApp 2 horas antes.</p>

<p style="margin-top:24px;">
  <a href="{link_confirmar}" style="background:#B4652E;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;">Confirmar presença</a>
  &nbsp;
  <a href="{link_reagendar}" style="background:#1D1A16;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;">Reagendar</a>
</p>

<p style="margin-top:24px;font-size:14px;color:#666;">
  Dúvidas? Responda este e-mail ou chame no WhatsApp: {whatsapp_negocio}<br>
  {nome_negocio} — {endereco}
</p>
```

**Versão texto puro (fallback):**

```
Olá, {nome_cliente}!

Lembrete do seu agendamento:
- Serviço: {servico}
- Data e hora: {data} às {hora}
- Profissional: {profissional}
- Valor: {preco}
- Local: {nome_negocio} — {endereco}

Confirme ou reagende pelos links acima. Avisamos também por WhatsApp 2 horas antes.

Dúvidas? {whatsapp_negocio}

{nome_negocio}
```

---

## 5. E-mail — Confirmação de agendamento (assunto + corpo)

**Assunto:**
```
✅ Agendamento confirmado — {servico} em {data} às {hora}
```

**Corpo (texto curto):**

```
Olá, {nome_cliente}!

Seu agendamento foi confirmado:
- Serviço: {servico}
- Data e hora: {data} às {hora}
- Profissional: {profissional}
- Valor: {preco}
- Local: {nome_negocio} — {endereco}

Lembrete: avisamos por WhatsApp e e-mail 2 horas antes do horário.

Até logo,
{nome_negocio}
```

---

## Placeholders disponíveis

| Placeholder | Descrição | Exemplo |
|---|---|---|
| `{nome_cliente}` | Primeiro nome do cliente | Mariana |
| `{servico}` | Nome do serviço | Corte Feminino |
| `{data}` | Data do agendamento | 10/10/2026 |
| `{hora}` | Horário | 10:30 |
| `{profissional}` | Nome do profissional | Juliana Castro |
| `{preco}` | Preço formatado | R$ 220,00 |
| `{nome_negocio}` | Nome da empresa/tenant | Atelier Solano |
| `{endereco}` | Endereço da empresa | Rua Harmonia, 182 — Vila Madalena |
| `{whatsapp_negocio}` | WhatsApp da empresa (com link wa.me) | (11) 98765-4321 |
| `{link_agendamento}` | Link da página pública de agendamento | https://agendalux.vercel.app/atelier-solano |
| `{link_confirmar}` | Link para confirmar presença | (gerado pelo back-end) |
| `{link_reagendar}` | Link para reagendar | (gerado pelo back-end) |

---

## Observações técnicas

- O trigger `enqueue_reminder` no `schema.sql` já monta um corpo padrão: `Oi, %s! Lembrete: %s em %s às %s. Até logo!` — substitua pelo corpo acima ou passe o `body` desejado ao inserir na `message_queue`.
- Todos os telefones são armazenados em E.164 (ex.: `5511987654321`) para o Baileys.
- Sem áudio de voz (VM): apenas texto, compatível com o limite "sem VM por enquanto".
- Os links de confirmação/reagendamento devem ser gerados pelo back-end e incluídos no `body` da fila antes do disparo.
