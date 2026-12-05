# Plano de divulgação — Ativação do WhatsApp automático (sem VM)

Objetivo: comunicar o lançamento dos lembretes automáticos por WhatsApp (e e-mail) para clientes e prospects, gerando adesão e reduzindo faltas, sem usar mensagens de voz.

Público-alvo:
- Donos de salões, clínicas, estúdios e prestadores de serviço (clientes potenciais do AgendaLux).
- Clientes atuais que já usam a página de agendamento.

Canais: e-mail, WhatsApp (texto), redes sociais (Instagram/Facebook), landing page, painel do gestor.

---

## Fase 1 — Pré-lançamento (semana 1): aquecimento interno

**Meta:** preparar a base e o suporte antes de anunciar.

- Treinar o time de suporte sobre como funcionam os lembretes (2h antes, texto apenas, sem VM).
- Validar no banco de dados que os telefones estão em E.164 (`55DDD9...`) para clientes e profissionais.
- Confirmar o worker Baileys lendo `v_ready_messages` e disparando `status='sent'`.
- Criar o conteúdo de anúncio (copy da landing, modelos de e-mail e WhatsApp — veja `lembrar-landing.md` e `modelos-mensagens.md`).
- Definir o número de contato oficial: (44) 98807-4466.

---

## Fase 2 — Lançamento para clientes existentes (semana 2)

**Meta:** avisar quem já tem agendamentos que os lembretes automáticos estão ativos.

Enviar comunicação por e-mail e WhatsApp (texto) para todos os clientes com agendamentos futuros ou recentes. Conteúdo: "A partir de agora você recebe lembrete automático 2 horas antes do seu horário."

---

## Fase 3 — Divulgação externa (semanas 3 a 6)

**Meta:** atrair novos negócios usando o lembrete como diferencial.

### Landing page
- Adicionar a nova seção "Menos cliente esquecido, mais agenda cheia" com os benefícios do lembrete automático (ver `lembrar-landing.md`).
- Atualizar o H1/tagline para incluir "lembrete no WhatsApp".
- Atualizar meta tags para SEO (agendamento online com lembrete WhatsApp).

### Redes sociais (orgânico)
- **Post 1 (anúncio):** "Chegou o lembrete automático no WhatsApp. Seu cliente marca, nós avisamos 2 horas antes. Menos falta, mais agenda cheia." + imagem da tela de lembrete.
- **Post 2 (como funciona):** carrossel de 4 slides: 1) cliente agenda, 2) recebe confirmação, 3) recebe lembrete 2h antes, 4) confirma com um toque.
- **Post 3 (depoimento/caso):** exemplo de redução de no-show (usar número ilustrativo, label como exemplo).
- Stories com enquete: "Você já esqueceu um horário marcado?" → link para testar grátis.

### E-mail para lista de contatos
- Assunto destaque: "Lembretes automáticos: seus clientes não esquecem mais o horário".
- Corpo curto com CTA para testar 15 dias grátis.

### WhatsApp (texto, lista de transmissão)
- Mensagem única para contatos: apresentar o recurso, link da landing, CTA de teste grátis.

---

## Fase 4 — Sustentação (a partir da semana 7)

**Meta:** manter o recurso visível e gerar indicações.

- Incluir menção ao lembrete automático no rodalho de assinatura de e-mails da equipe.
- Adicionar badge "Lembretes automáticos inclusos" na tabela de preços da landing.
- Criar indicação: cliente que indica um novo negócio ganha desconto no próximo mês.
- Monitorar métricas: taxa de entrega de WhatsApp, taxa de confirmação, redução de no-show.

---

## Cronograma resumido

| Semana | Ação | Canal | Responsável |
|---|---|---|---|
| 1 | Treinamento suporte + validação telefones + worker Baileys | Interno | Time técnico + suporte |
| 2 | Anúncio para clientes existentes | E-mail + WhatsApp texto | Marketing |
| 3 | Atualizar landing page + SEO | Site | Marketing + dev |
| 4 | Posts orgânicos redes sociais | Instagram / Facebook | Marketing |
| 5 | E-mail para lista + WhatsApp transmissão | E-mail + WhatsApp | Marketing |
| 6 | Case de resultado + novos posts | Redes sociais | Marketing |
| 7+ | Sustentação e indicações | Todos | Marketing |

---

## Métricas de sucesso

- % de agendamentos com lembrete entregue (status `sent` na `message_queue`).
- Taxa de confirmação após o lembrete (cliente respondeu "1").
- Redução de no-shows (comparar antes e depois da ativação).
- Número de novos testes grátis originados pela divulgação do recurso.

---

## Regras importantes (sem VM)

- Apenas texto no WhatsApp. Nenhum áudio de voz.
- Limite de caracteres: manter mensagens curtas (máximo ~400 caracteres) para evitar que o WhatsApp divida a mensagem.
- Respeitar opt-out: se o cliente pedir para não receber, não reenviar.
- Horário de envio: apenas em horário comercial (o agendamento já é 2h antes, o que costuma cair dentro do comercial).
