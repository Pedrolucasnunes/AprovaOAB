# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev      # local dev server (localhost:3000)
npm run build    # production build
npm run lint     # ESLint
```

No test suite exists in this project.

## Architecture

**AprovaOAB** — SaaS de preparação para a OAB. Next.js 16 App Router + React 19 + TypeScript, Supabase (Auth + Postgres), Stripe (assinaturas), Tailwind CSS v4, shadcn/ui (Radix UI).

Deployed on Vercel at `https://www.aprovaoab.app.br`.

### Região das funções — `gru1`, e por quê

`vercel.json` fixa `"regions": ["gru1"]` (São Paulo). **Não mudar sem medir.** O default da Vercel para projetos novos é `iad1` (Washington), e o Supabase deste projeto está em `sa-east-1` (São Paulo): com a função em `iad1`, cada ida ao banco custava **~135 ms** contra ~20 ms de `gru1`. Como as rotas fazem várias consultas na mesma requisição, era esse número — e não o volume de dados — que dominava o tempo de resposta.

Como conferir a região em produção (o `x-vercel-id` é `<edge>::<função>::<id>`):

```bash
curl -sD - https://www.aprovaoab.app.br/api/dashboard | grep -i x-vercel-id
# gru1::gru1::...  correto     |  gru1::iad1::...  voltou pro default
```

Contrapartida aceita: Stripe, Resend e Google Calendar são hospedados nos EUA e ficam ~100 ms mais lentos. São caminhos de webhook e background, não de tela.

**Corolário para quem escreve rota nova: o custo está no NÚMERO de consultas em sequência, não no tamanho delas.** Duas consultas independentes têm que ir num `Promise.all`; consulta repetida na mesma requisição é ida e volta jogada fora.

### Supabase — dois clientes distintos

| Cliente | Arquivo | Quando usar |
|---|---|---|
| Browser (anon key) | `lib/supabase.ts` → singleton `supabase` | Componentes client-side |
| Admin (service role) | `lib/supabase-admin.ts` → `supabaseAdmin` | Rotas API server-side que precisam ignorar RLS |

O cliente browser respeita RLS. O `supabaseAdmin` ignora RLS completamente — usar **apenas em código server-only** (rotas `/api/` **e** Server Components), nunca em client components. A service role key nunca deve chegar ao navegador; em Server Components, projetar explicitamente só os campos que vão ao HTML (ex.: páginas públicas de SEO em `app/questoes/` leem via `supabaseAdmin` mas nunca expõem o campo `explicacao`).

**Importante:** sempre importar o singleton (`import { supabase } from "@/lib/supabase"`), nunca criar `createBrowserClient(...)` inline. Cada instância tem seu próprio storage adapter e disputam o `navigator.locks` do token de auth, causando erro "Lock was released because another request stole it" quando dois componentes rodam `getUser()` em paralelo.

### Autenticação nas rotas API

Todas as rotas protegidas usam os guards de `lib/auth-server.ts`:

```ts
// Usuário comum — `plano` vem junto, NÃO reconsultar
const { user, supabase, plano, error } = await requireUser()
if (error) return error

// Admin
const { user, error } = await requireAdmin()
if (error) return error
```

`requireUser()` também bloqueia contas com `role = "blocked"`. `requireAdmin()` exige `role = "admin"` na tabela `users`.

**`requireUser()` devolve `plano`** porque ele sai da mesma linha de `users` que o `role`. As rotas que precisavam dele (`/api/treino`, `/api/simulados/gerar`, `/api/simulados/resposta`) faziam um segundo `SELECT` na linha que o guard acabara de ler — uma ida e volta inteira ao banco por requisição, na rota que roda a cada questão respondida.

**O `plano` do guard é o plano de ACESSO, não o do banco:** quem tem o Passe 48º no prazo chega como `"pro"` (`planoDeAcesso`, `lib/planos.ts`). É o que os gates precisam, e por isso nenhuma rota com gate precisou mudar para o Passe. Para cobrança e para mostrar o plano, leia `users.plano` direto.

### Tabela `users` (Supabase)

Campos relevantes além do Auth padrão:
- `role`: `"user"` | `"blocked"` | `"admin"` — verificado no banco (jul/2026): o role padrão é `"user"`, **não** `"free"` (free/pago é o campo `plano`, não o `role`)
- `plano`: `"free"` | `"pro"` | `"aprovacao"`
- `stripe_customer_id`: string | null
- `stripe_subscription_id`: string | null
- `acesso_ate`: timestamptz | null, o fim do acesso de quem comprou o Passe 48º (ver "Passe 48º"). Também só o webhook escreve

O campo `plano` é atualizado **exclusivamente pelo webhook do Stripe** (`/api/stripe/webhook`), nunca diretamente pelo cliente.

**Escrita em `public.users` é server-only: só pela service role (webhook do Stripe, rotas admin e demais rotas de servidor), igual a `turmas` e `user_events`.** Não há policy de `INSERT`/`UPDATE`/`DELETE` para `authenticated` nem `anon`, e o grant de escrita a esses papéis foi revogado (`supabase/migrations/20261001_users_write_server_only.sql`). O cliente só faz `SELECT` da própria linha (perfil, trial, simulados) — isso continua liberado; a edição de nome/senha do perfil vai por `supabase.auth.updateUser`, que escreve em `auth.users`, não nesta tabela.

**Apagar uma conta no Auth não apaga a linha dela em `public.users`.** Não existe FK entre `public.users.id` e `auth.users.id`, nem trigger de `DELETE`: os dois gatilhos de `auth.users` são de `INSERT` e de `UPDATE`. A linha fica órfã para sempre, sem erro. Órfã entra no denominador das métricas e na contagem do `/api/admin/stats`. O placar dos dois lados é `supabase/diagnostics/orfaos_public_users.sql` (só leitura, uma consulta só, porque o SQL Editor mostra apenas o resultado da última instrução). Quem apaga conta de teste apaga também a linha em `public.users`.

**`questions.explicacao` é server-only: `anon` e `authenticated` não têm `SELECT` nessa coluna** (grant por coluna, `supabase/migrations/20261104_questions_explicacao_server_only.sql`). Toda leitura da resolução vai pelo `supabaseAdmin`, numa rota que decide quando a pessoa pode vê-la (em `/api/simulados/resposta`, só depois da resposta, só no treino e dentro do teto do free). Duas consequências: `select('*')` em `questions` por um cliente que não seja o admin falha com 42501, então liste as colunas; e coluna nova em `questions` nasce invisível para o cliente até entrar no `GRANT` da migration.

### Datas do banco — CUIDADO com timezone

As colunas `timestamp` do schema público (`question_attempts`, `simulados`, `users`…) são **sem time zone**, gravando hora UTC — o PostgREST devolve strings **sem offset** (ex.: `"2026-06-18T22:22:34.677157"`). Um `new Date()` cru interpreta isso como hora *local* (no navegador em Brasília: mostra a hora UTC como se fosse local, 3h adiantada; no Vercel o servidor é UTC). **Sempre parsear com `parseDbDate` e formatar/bucketar com os helpers de `lib/datas.ts`** (`formatarDataHoraBrasil`, `ymdBrasil`, `horaBrasil`, `inicioDoDiaBrasil`, `tempoRelativo`). As datas da Auth API (`last_sign_in_at` etc.) já vêm com `Z` e passam intactas pelo `parseDbDate`.

### Stripe

- Webhook em `/api/stripe/webhook` — valida assinatura com `stripe.webhooks.constructEvent` antes de processar qualquer evento
- Eventos tratados (os oito têm que estar habilitados no endpoint, no painel): `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.trial_will_end`, `invoice.payment_failed`, `mandate.updated`
- `lib/stripe.ts` exporta instância singleton do cliente Stripe

Produtos live:
- Pro: `STRIPE_PRICE_PRO` (R$ 19/mês), a única assinatura vendável, mas fora da vitrine enquanto o Passe 48º está à venda (ver "Passe 48º")
- Passe 48º: `STRIPE_PRICE_PASSE`, pagamento único, vendido só até `PASSE_VENDA_ATE` (ver "Passe 48º")

**O preço exibido sai de `lib/planos.ts`, não de string solta.** Estava escrito à mão em quatro arquivos (vitrine, FAQ, tela do trial, perfil). `PRECO_PRO_ANTERIOR` e `PROMOCAO_ATE` são `null`: o R$ 29 riscado **nunca foi cobrado de ninguém**, então exibi-lo como preço anterior era âncora inventada, e "promocional de lançamento" sem data era promessa que não dava pra cobrar. Se houver aumento real, os dois voltam juntos — o valor antigo e o prazo.

O plano **Aprovação** foi removido da vitrine: não aparece mais na landing e o checkout rejeita `plano !== "pro"` (`app/api/stripe/checkout/route.ts`). O valor `"aprovacao"` permanece nos tipos, no webhook (`planoFromPriceId`) e nos badges admin apenas como plumbing defensivo, para reintroduzir um tier premium real no futuro (ex.: 2ª fase). `STRIPE_PRICE_APROVACAO` segue no env mas o price está arquivado na Stripe.

### Pix na assinatura (Pix Automático)

Tudo nesta seção foi **medido** na área restrita de teste da Stripe (dez/2026, API `2026-04-22.dahlia`), e boa parte contradiz o que a documentação levava a supor. Mudar qualquer ponto pede teste de novo, não releitura da documentação.

**O Pix entra por dois caminhos, e o portal não é um deles:**

| Momento | Caminho | Mandato (teto R$ 29, mensal) |
|---|---|---|
| Assinar direto | Checkout `mode: "subscription"` (`/api/stripe/checkout`) | `PIX_MANDATO_CHECKOUT` |
| Escolher no trial ou trocar a forma | Checkout `mode: "setup"` (`/api/stripe/forma-de-pagamento`) | `PIX_MANDATO_SETUP`, com o nome "AprovaOAB Pro" |
| Portal ("Gerenciar") | só cartão | nenhum |

- **O portal cria o mandato com o teto padrão de R$ 400** e ignora o gravado na assinatura. Por isso ele usa uma configuração de formas de pagamento só com cartão (painel: Portal do cliente → Formas de pagamento → Configuração). Sem ela, o aluno autoriza R$ 400 no app do banco, contra os R$ 29 que a tela de assinatura promete.
- **Em `mode: "subscription"` o Checkout só aceita `amount`, `payment_schedule`, `end_date` e `amount_includes_iof` no mandato.** `amount_type`, `currency`, `reference` e `start_date` derrubam o checkout inteiro (500). Sem `reference`, o banco mostra o nome da conta, "AprovaOAB". Em `mode: "setup"` todos são aceitos.
- **A forma de pagamento mora no CLIENTE.** `salvarFormaDePagamento` (webhook da sessão em modo setup) grava a forma nova como padrão do cliente e limpa a da assinatura, que é o que o portal faz ao trocar o cartão. Assim a troca vale por qualquer das duas portas, inclusive para quem assinou pelo Checkout, que grava a forma na assinatura. A forma antiga não é desligada: desligar um Pix revoga o mandato, e no meio de um débito em processamento isso o derrubaria.
- **O banco não guarda a forma de pagamento.** O perfil pergunta à Stripe (`GET /api/stripe/forma-de-pagamento`): a da assinatura ou, sem ela, a padrão do cliente, a mesma ordem que a Stripe segue.
- **O mandato começa 3 dias depois de criado** (`start_date`, em tempo real). No teste, um trial que acabou antes disso foi cobrado normalmente; não há garantia de que um banco real aceite o débito antes do início.
- **Cancelar a assinatura NÃO revoga o mandato.** A autorização continua `active` no banco do aluno, com a forma ainda ligada ao cliente; o que a revoga é desligar a forma (`paymentMethods.detach`), e o `mandate.updated` com `inactive` chega na hora. Por isso `desligarPixAutomatico` (`lib/services/assinatura.ts`) desliga as formas Pix do cliente quando a assinatura termina de fato: no `customer.subscription.deleted` (cancelamento que chegou ao fim do período, cobrança esgotada) e no teste que a compra do Passe encerra.
  - **Não no pedido de cancelamento.** `cancel_at_period_end` chega como `updated`, e quem cancela segue com o Pix até o fim do período pago.
  - **Nada é desligado se o cliente tiver outra assinatura que ainda cobra.** Um evento atrasado da assinatura velha, chegando depois de o aluno assinar de novo com Pix, revogaria a autorização nova.
  - **Nunca lança.** Sem assinatura, a autorização que sobrar não cobra nada; se falhar, o Sentry avisa e a forma se desliga à mão no painel.
  - O `mandate.updated` que vem em seguida não avisa o aluno: a forma já não está no cliente.

**O que os eventos fazem, e o que não acontece:**
- **O Checkout com Pix só completa a sessão depois do pagamento**, já com `payment_status = "paid"` (no modo setup, depois da autorização no banco). Pix que vence não gera evento de sessão nem cria assinatura; o aluno vê o vencimento na tela do Checkout. `async_payment_succeeded` e `async_payment_failed` nunca vieram nos testes: os handlers e a guarda do `unpaid` ficam para o caso que a Stripe documenta.
- Assinatura e fatura só nascem depois do pagamento: cartão recusado no Checkout não gera `invoice.payment_failed`.
- `mandate.updated` chega até antes de a forma ser ligada ao cliente. Só importa o de status `inactive` (revogação no banco), e ele só avisa o aluno se o Pix revogado for a forma em uso.
- **Renovação:** o débito fica em `processing` (minutos no teste, dias na vida real) com a assinatura `active`, e o aluno segue Pro. Um débito recusado **cancela a assinatura na hora** (`payment_failed`), sem retentativa nem `past_due`: medido na área restrita, e na produção é igual, porque a Stripe não oferece nova tentativa para Pix (entre as formas locais, só para ACH; conferido no painel em dez/2026). O único aviso é o de fim do acesso (ver "Cobrança recusada").
- O payload do webhook vem na versão da API **do endpoint**, não na do SDK. Por isso `assinaturaDaFatura` lê `parent.subscription_details` e também o antigo `invoice.subscription`.

**Trial:** começa sem forma de pagamento (`payment_method_collection: "if_required"`). Sem forma no fim, a Stripe cancela (`missing_payment_method: "cancel"`, motivo `cancellation_requested`, então sem o e-mail de fim de acesso). O lembrete sai no `trial_will_end`, 3 dias antes do fim.

**Teste de cobrança é só com chave `sk_test_`.** O `.env.development.local` é permanente: mantém o `npm run dev` longe da Stripe de produção, e o `npm run build` não o lê. `NEXT_PUBLIC_APP_URL` não pode ficar vazia nele, porque `app/layout.tsx` faz `new URL()` com ela.

### Passe 48º (pagamento único)

Tudo o que o Pro dá, até uma data fixa, com um pagamento só: Checkout `mode: "payment"`, com Pix ou cartão. Não é assinatura: não renova, não guarda forma de pagamento, e o `plano` do aluno continua `"free"`.

**Quem dá o acesso é `users.acesso_ate`**, gravado pelo webhook quando o pagamento confirma. Quando a data passa, o acesso acaba sozinho, sem cron nem evento. Três lugares leem a coluna, e os três têm que concordar:
- `requireUser()`, que devolve o plano de acesso (ver "Autenticação nas rotas API"). Dele saem os gates das rotas e o `plano` do `/api/dashboard`, que as telas de questões, treino e o painel usam.
- O gatilho `enforce_free_daily_limit`, que também libera `acesso_ate > now()` (`supabase/migrations/20261203_passe_acesso_ate.sql`). Sem isso a rota liberaria e o banco recusaria a 11ª resposta do dia.
- As telas que leem `users` direto (simulados, perfil, assinar, trial), que selecionam `acesso_ate` e passam por `planoDeAcesso` ou `passeAtivo`.

**A migration vai ANTES do deploy.** `requireUser()` seleciona `acesso_ate`: sem a coluna o `select` falha, a linha volta nula, e o guard deixa passar conta bloqueada e trata todo Pro como free. Aplicar antes é seguro, porque ninguém tem `acesso_ate` ainda. O teste do gatilho (uma transação que se desfaz sozinha) e o SQL para desfazer estão em `supabase/diagnostics/passe_acesso_ate_*.sql`.

**Duas datas em `lib/planos.ts`, com papéis diferentes:**
- `PASSE_VENDA_ATE`, o fim da VENDA. É o único lugar a mudar para estender ou encurtar a venda (com deploy): a landing, as paredes, a tela de assinatura e a rota de compra leem dali. Até ela, o Passe é a única oferta paga (ver abaixo); depois, ele some e o Pro mensal volta a ser a oferta. A landing se refaz de hora em hora (ISR), então pode mostrar o Passe por até uma hora a mais; quem vale é a rota, que recusa na hora. A tela de simulados é pré-renderizada no build: depois do fim, até o próximo deploy, ela pode pintar o Passe e se corrigir na hidratação.
- `PASSE_ACESSO_ATE`, o fim do ACESSO, gravado em cada aluno no pagamento. Mudá-la não mexe em quem já comprou.

**Enquanto o Passe está à venda, ele é a única oferta paga** (decisão de dez/2026). `proAVenda()` (`lib/planos.ts`) é o avesso de `passeAVenda()`, e tudo o que oferece o Pro mensal ou o teste grátis dele passa por ela:
- a landing mostra o Passe e o Grátis, nessa ordem, e o FAQ fala do Passe. A página decide no servidor e passa `passeAVenda` aos dois;
- `/dashboard/assinar` mostra só o Passe, sem o Pro nem o teste;
- as paredes, o card do plano grátis no perfil, o botão dos simulados e o card do treino apontam para o Passe;
- `isTrialEnabled` e `isTrialEnabledClient` dão `false` mesmo com o flag ligado, então ninguém novo fica elegível ao teste, e a página do teste mostra o Passe;
- `/api/stripe/checkout` recusa assinatura nova e teste. As telas já não oferecem o Pro; a recusa vale para aba antiga e chamada direta;
- os e-mails de boas-vindas do grátis, de fim de acesso e do Pix expirado oferecem o Passe, com a data da venda no texto, porque o e-mail continua na caixa de entrada depois dela.

O JSON-LD do site (`app/layout.tsx`) não passa por ela: lista só o plano grátis, em qualquer data. Ele sai igual em todas as páginas, e um preço pago ali pode aparecer na busca sem estar na vitrine.

**Quem já assina, ou já está no teste, segue igual.** O perfil, o portal e `/api/stripe/forma-de-pagamento` não passam por `proAVenda`, e `getTrialState` olha `in_trial` antes do flag. Depois de `PASSE_VENDA_ATE` tudo volta sozinho para o Pro, sem mudar código.

**Quem pode comprar** sai de `situacaoDoPasse`, a mesma regra na rota (que decide) e na tela (que só mostra):

| Situação | Quem | Compra? |
|---|---|---|
| `tem_passe` | Passe no prazo | não |
| `livre` | grátis | sim |
| `em_teste` | no teste do Pro | sim, e o teste é encerrado quando o pagamento confirma |
| `assinatura_acabando` | Pro cancelado, no fim do período pago | sim; a assinatura acaba sozinha |
| `assina` | Pro que renova, em atraso ou dado à mão | não ("você já tem acesso") |

No sentido contrário, quem tem o Passe não abre teste nem assinatura do Pro (`/api/stripe/checkout` recusa).

**A compra (`/api/stripe/passe`):**
- `metadata.produto = "passe"` na sessão e no pagamento. É por ele que o webhook separa o Passe de qualquer outro pagamento avulso.
- `expires_at` vence no fim da venda, dentro dos limites da Stripe (de 30 min a 24 h): ninguém paga um Pix dias depois de a venda acabar, e quem abre a compra em cima da hora ainda tem meia hora.
- Antes de abrir uma sessão, expira as do Passe que o aluno deixou abertas. Sem isso, quem gera um Pix, fecha a aba e volta teria dois códigos pagáveis no app do banco.
- Sem `payment_method_types`, como no Pro: aparecem as formas ligadas no painel.
- **O preço cobrado tem que ser o exibido.** Antes de abrir a sessão, a rota confere o preço de `STRIPE_PRICE_PASSE` na Stripe contra `PRECO_PASSE_CENTAVOS` (valor, real, pagamento único, ativo) e, se não bater, recusa com 500 e avisa o Sentry. A conferência que passou fica guardada por instância da função; a que falhou, não.
- **Mudar o preço do Passe**, já que preço na Stripe não muda de valor: criar o preço novo no produto, trocar `STRIPE_PRICE_PASSE` no Vercel (e o de teste no `.env.development.local`), mudar `PRECO_PASSE_CENTAVOS` e fazer o deploy. A variável do Vercel só vale a partir do deploy seguinte, então as duas mudam juntas. Arquive o preço antigo, para ele não ser usado por engano; sessão já aberta com ele continua cobrando o valor velho até vencer (no máximo 24 h).

**O webhook só libera com o pagamento confirmado** (`checkout.session.completed` fora do `unpaid`, ou `async_payment_succeeded`). Em `liberarPasse` (`lib/services/passe.ts`), a ordem é o que torna a repetição segura:
1. grava `acesso_ate` como o maior entre o atual e `PASSE_ACESSO_ATE`, o que é idempotente;
2. se havia teste do Pro, cancela a assinatura na hora e sincroniza a linha. O motivo fica `cancellation_requested`, então não sai o e-mail de fim de acesso. Depois desliga as formas Pix do cliente (`desligarPixAutomatico`, ver "Pix na assinatura"), porque o cancelamento sozinho deixa a autorização do Pix Automático ativa no banco. O `customer.subscription.deleted` desse cancelamento passa pela mesma função e não acha mais nada; chamá-la aqui é o que deixa o e-mail dizer que a autorização caiu;
3. manda a confirmação (`sendPasseLiberadoEmail`), que nunca lança. Ela diz que o teste acabou e, se havia Pix, que a autorização foi cancelada.

Quem paga o Passe tendo um Pro que renova (duas abas abertas, por exemplo) só gera um aviso (`logWarning`) para conferir o estorno. Nada é estornado sozinho.

**Estorno é manual:** reembolsar na Stripe e limpar o `acesso_ate` do aluno. O arrependimento em 7 dias (CDC, art. 49) cai aqui.

**Durante a venda, a oferta das paredes é o Passe**, não o teste: o CTA do estado `recorrente` vira "Ver o Passe 48º", com `destino: "passe"` no `parede_cta_clicado`. A parede continua sem preço.

**Quem clica em "Comprar o Passe" ou em "Assinar o Pro" sem estar logado cai, depois de entrar, direto na tela de assinatura** (`/dashboard/assinar`), sem o onboarding no meio. Vale para conta nova e para quem já tinha conta e entra pelo login ou pelo Google.
- O `?plano=passe` ou `?plano=pro` do botão vira o cookie `aoab_intencao`, de 1 hora, gravado pelo formulário do cadastro (e pelo `proxy.ts`, ver "Campanha de e-mail do Passe 48º"). Outro valor de `?plano=` o apaga (o último botão vale), e o cadastro sem `?plano=` não mexe nele, para não perder a intenção de quem vai do cadastro ao login e volta. A primeira entrada na conta o gasta.
- Cookie, e não a query, porque o retorno do Google vem do Supabase: a query do `redirectTo` só chega ao `/auth/callback` se a lista de endereços do painel (Authentication → URL Configuration) deixar, e o painel muda sem deploy. O cadastro por e-mail também troca de tela duas vezes (código, depois login).
- A tela de sucesso lista `RECURSOS_PRO`, a mesma lista da compra, e o botão dos simulados só diz "Fazer meu primeiro simulado" quando o `session-status` devolve `jaFezSimulado: false` (nenhum simulado, nem começado, e sem a marca do grátis; erro de leitura conta como já fez); senão, "Fazer um simulado".
- As peças visuais das duas telas ficam em `components/passe/`: `CartaoPreco` (compra), `LinhaDoTempo` (só com o Passe à venda; datas do edital e de `PASSE_ACESSO_ATE`) e `TelaDeSituacao` (todos os estados do sucesso). As etapas do Pix mostram só o que o polling distingue: `pix_pendente` e `aguardando_webhook`.
- **O pago libera só duas coisas:** simulados além do grátis e questões sem o limite diário. Plano de estudos e correção dos erros o Grátis também tem, então copy de venda não os apresenta como pagos.
- O onboarding vem depois da compra: o `/api/stripe/session-status` devolve `onboardingPendente` com o Passe ou o Pro confirmado, e o "Ir pro meu painel" do `/assinar/sucesso` abre o painel com `?onboarding=true`. O modal do onboarding só abre com esse parâmetro.
- Depois de `PASSE_VENDA_ATE` o `passe` não leva a lugar nenhum e a entrada segue o caminho normal. O `pro` sempre leva à tela de assinatura, que durante a venda mostra só o Passe.

### Cobrança recusada — a régua de avisos

**A lista de `enabled_events` mora no painel do Stripe, não no repositório.** Handler sem evento habilitado falha em silêncio: nenhum erro, nenhum log, nenhum teste vermelho. Foi o que aconteceu de abr a ago/2026 — o webhook tratava `invoice.payment_failed` desde sempre, o evento nunca esteve habilitado no endpoint, e **nenhum aluno com cartão recusado foi avisado**. O `past_due` chegava certo pelo `customer.subscription.updated`, então só o e-mail sumia. **Ao adicionar um `case` novo no switch, habilitar o evento no painel é parte da tarefa** — conferir com `stripe.webhookEndpoints.list()`.

Quatro momentos, dois e-mails (`lib/email.ts`), e o silêncio no meio é deliberado:

| Momento | O que dispara | Tom |
|---|---|---|
| 1ª falha | `sendPaymentFailedEmail` | o acesso continua, vamos tentar de novo |
| retentativas do meio | **nada** | escrever em todas seria spam |
| falha que encerra as tentativas | **nada** no `invoice.payment_failed` | a assinatura acaba nessa mesma falha |
| assinatura encerrada | `sendSubscriptionEndedEmail` | conta segue no grátis, progresso salvo |

**Não existe aviso de "última chance", e ele não pode voltar enquanto o fim das tentativas no painel for "cancelar a assinatura".** Medido na área de teste em dez/2026, com relógio de teste e as mesmas novas tentativas da produção (Smart Retries, 8 em 2 semanas; no fim, cancela a assinatura e deixa a fatura vencida):
- a assinatura é cancelada **na mesma falha** em que `next_payment_attempt` vira `null` (a 9ª tentativa, 14 dias depois da renovação). O `invoice.payment_failed` e o `customer.subscription.deleted` saem no mesmo segundo, sem ordem garantida;
- a fatura continua **aberta e pagável** depois do cancelamento, e pagá-la **cobra sem devolver a assinatura**: cancelada não volta, e não sai nenhum evento de assinatura.

O antigo `sendLastPaymentAttemptEmail` dizia que o acesso seria encerrado "nos próximos dias" e levava o botão "Pagar e manter meu Pro" ao `hosted_invoice_url`: quem pagava continuava no grátis. Agora o único aviso dessa falha é o de fim do acesso, que leva à tela de assinatura. Se o fim das tentativas no painel virar "deixar vencida", a fatura volta a salvar a assinatura, e aí um aviso de última chance volta a fazer sentido.

**Por isso o `customer.subscription.deleted` anula essa fatura** (`anularFaturaDoCancelamento`, em `lib/services/assinatura.ts`): só quando a Stripe cancelou por falta de pagamento (`payment_failed`), e só a fatura aberta ou incobrável. O link da fatura não acaba com a assinatura: em atraso, o "Atualizar pagamento" do perfil abre o portal, que mostra a fatura em aberto com "Pagar fatura". Medido na área de teste, com o mesmo relógio: anulada, a página da fatura mostra "Anulada" sem forma de pagamento, a Stripe recusa o pagamento e o portal deixa de mostrá-la, tanto nas pendentes quanto no histórico. O período em `past_due` fica sem cobrança, coerente com ele ser carência.
- **Nunca lança**, como `desligarPixAutomatico`: se a anulação falhar, o Sentry avisa e a fatura se anula à mão no painel.
- **Não alcança o passado.** Fatura que ficou aberta antes deste código continua aberta; essas se anulam à mão.
- Vale também para o Pix, que cancela na 1ª falha com o mesmo motivo; a medição foi com cartão. A documentação da Stripe não lista e-mail ao cliente quando a fatura é anulada (o modo de teste não envia e-mail, então isso não foi medido).

**A falha que encerra é detectada por `next_payment_attempt === null`, NUNCA comparando `attempt_count` com um literal.** A Stripe zera esse campo quando não há mais retentativa agendada. O número de tentativas **não é fixo**: quem decide é o Smart Retries, por cartão e por cliente, e o contador ainda pode ser inflado por retentativa manual no painel — que também incrementa `attempt_count`. Medido nesta conta (ago/2026): uma fatura registrou `attempt_count = 9` antes do cancelamento, outra estava em 2 com a 3ª agendada. Qualquer número escrito à mão aqui erraria, e erraria em silêncio. Verificado no único ciclo que chegou ao fim: `next_payment_attempt` **foi a null** na última. Recusa definitiva do cartão (roubado, número errado) não antecipa o `null`: segundo a documentação da Stripe, as tentativas continuam agendadas e só rodam se o aluno puser outra forma.

**A régua depende de o `invoice.payment_failed` trazer o `next_payment_attempt`.** Com as Automações do Billing ligadas, a Stripe deixa de mandar esse campo no `invoice.payment_failed` (só no `invoice.updated`), toda falha pareceria a que encerra, e não sairia aviso nenhum. Não criar automação de cobrança no painel sem rever isto.

A ordem dos `if` importa: sem retentativa, a 1ª falha **já é** a que encerra, e o aviso certo é o de fim do acesso. É o caso do Pix Automático, que não tem nova tentativa.

**O e-mail de fim de acesso só vai pra quem perdeu por pagamento.** `customer.subscription.deleted` cobre também quem clicou em cancelar; `cancellation_details.reason === "payment_failed"` é o que separa os dois (a Stripe carimba esse motivo quando é ela que cancela ao esgotar as tentativas — verificado em produção). Mandar "seu acesso terminou" pra quem acabou de cancelar é notícia velha com cara de cobrança. O ramo `unpaid` não precisa da checagem: é, por definição, retentativa esgotada.

**Em `past_due` o plano continua `"pro"` de propósito** — é carência, não se pune soluço de cartão. Por isso `plano` sozinho não descreve o estado da assinatura: `app/dashboard/perfil/page.tsx` deriva três estados do `subscription_status` + `cancel_at_period_end` (Ativo · Pagamento pendente · Cancelado), porque o card dizia "Ativo" com selo verde pra quem tinha acabado de receber "sua cobrança falhou". Nenhum dos avisos traz data: `users` não guarda o fim do período nem a próxima tentativa.

**O domínio não tem MX: `oi@aprovaoab.app.br` só envia.** Toda resposta a qualquer e-mail do produto cai no vazio. Enquanto isso não mudar, e-mail nenhum pode prometer "é só responder".

### Descadastro de e-mail

**O opt-out separa marketing de conta, e a separação é a regra.** `users.email_optout_at` bloqueia newsletter e e-mails de estudo; **não** bloqueia OTP, boas-vindas, falha de pagamento, fim de acesso nem lembrete que a própria pessoa pediu. Cortar aviso de cobrança por opt-out de newsletter esconde do usuário que ele está prestes a perder o acesso.

O link é uma URL assinada por HMAC-SHA256 (`lib/email-optout.ts`, `EMAIL_UNSUBSCRIBE_SECRET`) — não expira e não consulta o banco pra validar. Era `mailto:oi@aprovaoab.app.br`, que **não funcionava**: sem MX, quem pedia pra sair mandava e-mail pro vazio e continuava recebendo. Sem saída funcional a pessoa usa o botão de spam, e a reputação queimada leva junto o transacional, que não tem substituto.

**`GET /api/email/descadastrar` NÃO descadastra — só o `POST`.** Filtro de segurança corporativo (Defender, Proofpoint) faz GET em todo link da mensagem antes de a pessoa abrir; se o GET aplicasse o opt-out, o antivírus do destinatário o removeria sozinho, e o sintoma ("meus e-mails não chegam em empresa grande") não aponta pra esta rota. O POST é também o que a RFC 8058 exige, e é por isso que o envio manda **os dois** headers — `List-Unsubscribe` e `List-Unsubscribe-Post` —, que juntos ligam o botão nativo do Gmail.

**Quem não tem conta no Auth não recebe e-mail de marketing:** sem `user_id` não há token assinado, e o envio prefere pular a mandar mensagem sem saída (`app/api/admin/newsletter/enviar/route.ts`).

**Nem quem nunca confirmou o e-mail.** `syncContactsToAudience` (`lib/services/newsletter.ts`) pula conta sem `email_confirmed_at`: endereço não confirmado pode ser de outra pessoa, e reclamação de spam queima a reputação que também entrega o código do cadastro e os avisos de cobrança. O sync só acrescenta contatos, então quem entrou na audiência antes dessa regra continua lá.

### Campanha de e-mail do Passe 48º

Três e-mails para a base (`lancamento`, `lembrete1`, `ultimos-dias`), enviados à mão por `scripts/campanha-passe48.mjs` (`--simular`, `--teste`, `--enviar`; o uso está no topo do arquivo). Textos, links com UTM e quem fica de fora estão em `lib/campanhas/passe48.ts`, que é puro.

- **O `lembrete1` tem duas versões, escolhidas por conta na hora do envio** (`varianteDaPeca`): quem ainda tem o simulado grátis (`users.simulado_gratis_id` vazio) recebe o convite ao simulado, com o botão para `/dashboard/simulados` (`utm_content=lembrete1-simulado`) e o link discreto "ou conheça o Passe 48º"; quem já usou recebe o texto que leva direto ao Passe (`utm_content=lembrete1`). A simulação mostra quantos de cada, e o `--teste` aceita `--variante padrao|simulado`. As duas levas de uma peça seguem a regra por conta, não por dia.
- **Não recebem:** e-mail não confirmado, conta sem linha em `users`, admin, bloqueada, quem tem `email_optout_at`, quem está `unsubscribed` na audiência do Resend, Passe ativo, Pro e o que estiver em `.campanha-excluir.txt` (fora do git; o envio exige o arquivo).
- **Nunca duas vezes:** `email_campanha_envios` (migration `20261207`) tem chave `(campanha, peca, user_id)`, reservada antes do envio, e o envio leva chave de idempotência, que o Resend guarda por 24 h.
- **O plano grátis do Resend dá 100 e-mails por dia**, contando código de cadastro e cobrança (o dia vira à 0h UTC). O script manda no máximo 70 por execução (`--max`).
- **Todos os modos leem a produção**, inclusive a simulação, que imprime só contagens e ids: quem roda é o Pedro, ou com o OK dele. Envio de verdade só com o OK dado na hora.
- O texto tem dias da semana por extenso: `conferirDatas` não deixa montar o e-mail se as datas mudarem.
- **Não apagar `email_campanha_envios` no meio da campanha** (`supabase/diagnostics/email_campanha_envios_desfazer.sql`).

**O descadastro vale nos dois lugares.** O `POST /api/email/descadastrar` grava `email_optout_at` e marca o contato como `unsubscribed` na audiência (`descadastrarDaAudiencia`), e o sync semanal repete a marcação. Se o sync não conseguir listar a audiência ou ler os opt-outs, ele lança, e a semana fica sem rascunho. Sem isso, quem saía pelo link assinado continuava recebendo o Broadcast. O contrário não é copiado para o banco: quem envia fora do Broadcast lê as duas marcas.

**`resend.contacts.list` devolve 20 por padrão.** Para a audiência inteira, usar `listarContatos` (`lib/resend-contatos.ts`).

**Quem chega deslogado num link do painel leva as `utm_*` para o `/login`** (`proxy.ts`). Indo para `/dashboard/assinar` (valor `pro`) ou `/dashboard/simulados` (valor `simulados`, o destino do e-mail do simulado grátis), o proxy também grava o cookie de intenção, porque o login com Google não leva o `?redirect=`.

### Regras de negócio por plano

| Funcionalidade | Free | Pro e Passe 48º |
|---|---|---|
| Questões (treino avulso) | 10/dia | Ilimitado |
| Treino inteligente | ✅ | ✅ |
| Simulados completos (80 questões) | 1 por conta | ✅ |

(Internamente o gate é sempre `plano === "free"` vs. pago, sobre o plano de ACESSO do `requireUser()`: o Passe no prazo conta como Pro, e um eventual `"aprovacao"` legado também.)

**Onde o gate está no código:**
- Limite diário free: verificado em `app/api/simulados/resposta/route.ts` (não em `/api/questions`) e em `/api/treino`. Conta registros em `question_attempts` de hoje. Retorna `{ error, limiteDiario: true }` com status 403 ao atingir o teto. Essa rota também grava `time_spent_ms` nas respostas de treino (as telas de Treino e de Questões medem com `performance.now()`); o ramo de simulado ignora o campo, porque `simulado_respostas` não tem a coluna.
- **O valor do teto sai de `app_config.limites.freeDailyLimit` (`getLimitesConfig`), nunca de constante.** É a mesma fonte que o trigger `enforce_free_daily_limit` lê no banco. `lib/check-daily-limit.ts` separa I/O de decisão pelo mesmo motivo do placar: `contarQuestoesHoje` (consulta, retorna `null` pra quem não é free) e `avaliarLimite` (pura). Elas existem separadas porque a config e a contagem têm que ir no **mesmo `Promise.all`** — buscar as duas em sequência em `/api/simulados/resposta` seria uma ida ao banco a mais em toda questão respondida.
- `carregarDiasNoTeto` **só pode ser chamada dentro do ramo do 403**. É consulta extra; no caminho de sucesso vira custo por resposta. Quem já tem `question_attempts` em memória (o `/api/dashboard`) usa `contarDiasNoTeto` direto, sem I/O.
- **Gravação em `simulados`, `simulado_attempts` e `simulado_respostas` é só pelo servidor, com `supabaseAdmin`**, nas rotas de `app/api/simulados`. A service role ignora a RLS, então cada operação confere o dono (`user_id` do usuário autenticado, ou ids tirados de uma consulta filtrada por ele). Rota nova que grave ali segue a mesma regra. A leitura continua com o cliente do usuário. No banco, `anon` e `authenticated` não têm policy nem grant de escrita nessas tabelas (`supabase/migrations/20261208_simulados_write_server_only.sql`; para desfazer, `supabase/diagnostics/20261208_simulados_write_server_only_rollback.sql`, **antes** de reverter o código).
- Quem lê "o último simulado" filtra os finalizados (`percentual` não nulo): o em andamento tem nota nula.
- Simulados: gate em `app/api/simulados/gerar/route.ts`. **O plano Grátis tem um simulado por conta**: a marca é `users.simulado_gratis_id` (texto, sem chave estrangeira, só o servidor escreve; migration `20261209_simulado_gratis.sql`), lida no servidor por `lib/services/simulado-gratis.ts` (nos gates do free: `gerar`, a exclusão e o resultado; e no `jaFezSimulado` da tela de sucesso), nunca no `requireUser()`; a tela de simulados lê a própria linha pelo cliente do aluno, que não consegue escrevê-la. A reserva usa `.is("simulado_gratis_id", null)` para ser atômica; quem perde a corrida desfaz o simulado criado. Já usado: 403 `{ upgrade: true, gratisUsado: true }`. A única devolução é a exclusão de uma prova **sem nenhuma resposta** (aberta e abandonada). O resultado traz `simuladoGratis` (a marca é DESTE simulado, não o plano de quem olha: um ex-Pro ou um Passe vencido abre simulados antigos que nunca foram o grátis) e a tela mostra `OfertaResultado` (Passe durante a venda, Pro depois), medida como `parede_cta_clicado` com `origem: "simulado_resultado"`; os eventos `simulado_gratis_iniciado` e `simulado_gratis_finalizado` saem do servidor. A copy não promete comentário em toda questão: cerca de 4 em cada 10 não têm. Brecha aceita: abrir o grátis, ler os enunciados e excluir sem responder devolve o grátis, sem limite; não vaza gabarito.

### A parede do limite diário

`components/dashboard/limite-diario.tsx` é a **única** superfície da parede — antes eram seis blocos com copy própria que já discordavam entre si (dois no treino, dois nas questões, o card de "poucas restantes" e o recuo silencioso do seletor). Toda a decisão de texto mora em `conteudoDaParede`, que é pura.

Dois estados, definidos em `lib/limite-diario.ts` (também puro): `habito` (< `DIAS_PARA_OFERTA` = 3 dias com o teto batido) mostra o que a sessão produziu e empurra a volta amanhã, sem vender; `recorrente` vira oferta, sempre com o caminho gratuito visível.

- A frequência vem de `diasNoTeto` (`question_attempts`, retroativo), **não** do evento `limite_diario_atingido` — o evento só existe desde 28/jul e classificaria como "primeira vez" quem já batia no teto antes disso. O evento mede o que a tabela não consegue: intenção **recusada**.
- `frasePeriodo` só diz "essa semana" quando `ultimos7` sustenta.
- **A parede não cita preço** de propósito: o valor muda, e assim ela não envelhece errado.
- Enquanto `passeAVenda()`, a oferta do `recorrente` é o Passe 48º (`destino: "passe"`), não o teste. Depois do fim da venda volta ao teste ou aos planos, sem mudar código (ver "Passe 48º").
- `sessao` (o "10 questões de X — 3 certas") só é passado pelo **treino**, que é sessão fechada. O banco de questões pagina, e resumir a página atual diria "3 questões" pra quem respondeu 10 hoje.
- O resumo conta respostas **salvas**, não tentadas: o 403 chega na resposta seguinte ao teto, então contar tentativas faria a parede dizer 11 de 10.

### Depoimentos da landing

`lib/depoimentos.ts` é a lista curada à mão (não vem do banco) e `components/site/depoimentos.tsx` é a seção, montada entre `Benefits` e `FreeQuestions`.

- **Abaixo de `MIN_DEPOIMENTOS` = 3 a seção não renderiza.** Mesma regra do `MIN_ATTEMPTS` de `lib/seo/stats.ts`: prova social ou tem amostra real, ou não é exibida. Em dev, 1 ou 2 depoimentos disparam um `console.warn` explicando o sumiço.
- **`autorizadoEm` é obrigatório no tipo; `contexto` e `fonte` não.** Os dois nasceram obrigatórios e foram afrouxados quando os primeiros dez chegaram sem essa informação: campo obrigatório que ninguém preenche com verdade vira convite a preencher com invenção, e "candidata ao XLIII Exame" ao lado de um nome real é afirmação sobre uma pessoa. `autorizadoEm` continua obrigatório porque o rodapé da seção afirma "publicados com autorização de cada pessoa" — é o único campo que vira promessa pública.
- **Sem `Review`/`AggregateRating` no JSON-LD**, apesar de o `SoftwareApplication` de `app/layout.tsx` ser o nó natural. Não existe nota no produto (não há NPS nem escala), então `aggregateRating` seria número inventado; e review que o próprio site coleta sobre si é *self-serving*, que o Google não aceita pra rich result. Risco de ação manual, ganho zero.
- O carrossel é scroll-snap nativo + `rAF` sobre `scrollLeft`, **não** o `Carousel` do shadcn (nenhuma seção de `components/site/` importa de `@/components/ui/`) e **não** o `.marquee-track` de `globals.css` — aquele anima `transform` dentro de `overflow: hidden`, e track transformado não é rolável: no touch, onde não existe hover, o usuário ficaria sem nenhum controle sobre texto em movimento.
- A lista é renderizada **duas vezes** (a 2ª metade `aria-hidden`) pro loop não ter emenda. O recuo do loop usa o **período medido** (`offsetLeft` do primeiro clone), nunca `scrollWidth / 2`: entre as duas voltas existe um gap a mais do que dentro de cada volta, e a diferença (8px com 10 depoimentos) derivaria a cada volta.
- A rolagem pausa em hover, foco de teclado, toque e clique de seta, e não existe sob `prefers-reduced-motion`. Ressalva conhecida: WCAG 2.2.2 pede mecanismo **persistente** de pausa — os quatro gatilhos são transitórios, então falta um botão pausar/continuar pra conformidade estrita.

### Treino inteligente — algoritmo

Não óbvio sem ler o código (`app/api/treino/route.ts`):
- **70%** das questões vêm das top 3 matérias com menor taxa de acerto. Priorização em cascata (filosofia: o simulado é a medição limpa): **1º** view `materias_risco` (só respostas de simulado); **2º fallback** sem dados de simulado (free/recém-chegado) → `placarPorMateria` de `lib/services/desempenho.ts` e prioriza as com taxa < 40 (passo 2.5 da rota); **3º** questões gerais
- **30%** são questões gerais, **preferindo matéria não medida** (sem entrada no placar ou com `total = 0`). É assim que o treino vai completando o mapa sem depender do Módulo 2 — antes, matéria sem dado nunca entrava no risco e nunca era priorizada, então podia ficar invisível pra sempre
- Exclui questões já acertadas anteriormente (simulados + treino avulso)
- Quantidades aceitas: 5, 10, 20 ou 30 (padrão: 10). **5 = "sessão focada"**: 100% matérias em risco (sem parcela geral), com fallback pra questões gerais se o usuário ainda não tem matérias em risco

### Diagnóstico modular — módulos, mapa e lembrete

O diagnóstico é dividido em módulos definidos em `app_config.diagnostico` (sem hardcode): **Módulo 1** = 8 matérias × 2 questões (dificuldade média/difícil), **Módulo 2** = 12 matérias × 1 questão (média). A profundidade diferente é **declarada na UI** — a tela de questões e o CTA dizem "1 questão por matéria, metade da profundidade do Módulo 1", porque sem isso o usuário vê o mesmo placar e assume a mesma confiança.

`diagnostic_subject_results` é a invariante: **linha existe = matéria medida** (`CHECK (total > 0)`). Ela é derivada de `question_attempts`, e três coisas dependem disso:

- **`mapaConsolidado(userId)`** (`lib/services/diagnostico.ts`) — materializa na leitura quando não há linha. Os ~23 usuários do diagnóstico legado (`m0`, 5 questões) nunca passaram por uma conclusão de módulo, que é onde o `responder` grava. **Toda leitura do mapa tem que passar por aqui**: quando só a tela de resultado consolidava, o dashboard dizia "faltam 8 matérias" e a tela mostrava 3 medidas, pro mesmo usuário (17 casos em produção).
- **`proximoModuloPendente(userId)`** — o próximo módulo é o que tem matéria **pendente**, não o que não foi concluído. Um Módulo 1 respondido inteiro mas com 5 matérias sem medir (respostas < 3s) ainda é o próximo; oferecer o Módulo 2 ali não cobriria nenhuma delas. Usado pelo `/api/dashboard` **e** pelo `/api/diagnostico/resultado`.
- **`diagnosticoCompleto` ≠ mapa completo.** Ele fica `true` assim que UMA sessão conclui. Os entry points do diagnóstico eram todos gateados em `!diagnosticoCompleto`, então quem terminava o Módulo 1 perdia qualquer caminho pro Módulo 2 fora da tela de resultado — daí o card persistente do dashboard alimentado por `diagnosticoProximoModulo`.

**Lembrete do Módulo 2:** o botão "Me lembra amanhã" grava `users.diagnostic_reminder_at` (`POST /api/diagnostico/lembrete`) com a **meia-noite de amanhã no fuso de Brasília** — não `now + 24h`, porque o cron roda em hora fixa e um alvo de 24h à frente seria pulado pela execução da manhã. `/api/cron/diagnostico-lembrete` (diário, 13h UTC, em `vercel.json`, protegido por `CRON_SECRET`) envia e **zera a coluna**: é lembrete único, não sequência. Se o mapa foi completado no meio, não manda nada.

### Métricas exibidas — fonte única

`lib/metrics.ts` centraliza META_APROVACAO (50%), as bandas por matéria (crítica < 40, média 40–70, boa > 70), os pisos de amostra MIN_TENTATIVAS_BANDA (3 respostas pra uma matéria entrar nas contagens dos cards) e MIN_RESPOSTAS_TAXA_GERAL (10 respostas de treino pra exibir a taxa geral), MIN_RESPOSTAS_RITMO (10 respostas com tempo pra o card "Próxima ação" mostrar o tempo do treino no ritmo do próprio usuário, via `minutosPorQuestao` em `lib/services/desempenho.ts`; abaixo disso o card não mostra tempo, nunca um número fixo) e os helpers de cor/label. Toda tela que classifica ou colore uma taxa de acerto importa daqui — não redeclarar thresholds.

**A fusão por matéria mora em `lib/services/desempenho.ts` (`placarPorMateria`)** — não repetir a agregação em rota nenhuma. Ela funde `question_attempts` (diagnóstico + treino) + `simulado_respostas`, aplica o filtro de baixa confiança e devolve **duas contagens de propósito**:

- `total`/`acertos` — acumulado, base da **ORDENAÇÃO** (quem entra no bloco de risco do treino, em que ordem a lista aparece). Sem piso de amostra: recomendar a partir de pouca amostra é aceitável.
- `totalTreino`/`acertosTreino` — **sem o diagnóstico**, base da **CLASSIFICAÇÃO**. Só com `>= MIN_TENTATIVAS_BANDA` o `/api/dashboard` marca `rotulavel: true`, e só aí a UI mostra o badge de banda ("crítico"/"atenção"/"adequado"); sem isso mostra "medindo". O diagnóstico mede 2 questões por matéria: aponta direção, não sustenta carimbar alguém de crítico numa disciplina.

O **filtro de baixa confiança** (`app_config.diagnostico.minTempoRespostaMs`, hoje 3000) vale pra **todas** as fontes com tempo gravado, não só o diagnóstico. `time_spent_ms` nulo conta como válida — é o caso das respostas anteriores à instrumentação e de todo o simulado (`simulado_respostas` não tem a coluna, é a fonte não filtrada conhecida do placar). O filtro é prospectivo por isso.

Matéria com `total = 0` (todas as respostas descartadas) **não é matéria com 0%** — é matéria não medida. Filtrar `total > 0` antes de calcular taxa é obrigatório: sem isso ela vira 0% e sobe pro topo da lista de risco.

`placarPorMateria(..., "diagnostico")` restringe ao diagnóstico e alimenta `recomputarResultados` + `/api/diagnostico/resultado`: aquela tela é o retrato do que **o diagnóstico** mediu e não pode mudar quando o usuário treina depois.

**Busca e fusão são separadas de propósito.** `placarPorMateria` é só o atalho `fundirPlacar(await carregarFontesPlacar(...))`:

| Função | O que é | Quando usar |
|---|---|---|
| `carregarFontesPlacar(supabase, userId, escopo)` | só I/O — devolve `{ attempts, simulado, subjectDaQuestao }` | quando a rota também precisa dos dados crus |
| `fundirPlacar(fontes, minTempoRespostaMs)` | **pura, zero I/O** — aplica o filtro de <3s e as duas contagens | sempre que já tiver as fontes |
| `placarPorMateria(supabase, userId, escopo)` | as duas juntas | quando só o placar interessa (`/api/treino`, `recomputarResultados`) |

A separação existe porque o `/api/dashboard` precisa das MESMAS quatro consultas (`question_attempts`, `simulado_attempts`, `simulado_respostas`, `questions`) para outros campos: sem ela, cada uma era feita duas ou três vezes na mesma requisição. `attempts` traz `created_at` justamente para que contagem por dia e "última prática por matéria" saiam de memória. **Rota que já tem `fontes` não pode chamar `placarPorMateria`** — chama `fundirPlacar`.

O `/api/dashboard` é a rota mais chamada do app (dashboard, treino, questões, perfil e calendário). Ela carrega as fontes **uma vez**, num `Promise.all` único junto de tudo que não depende de mais nada, e deriva o resto em memória — contagem de questões de hoje, tentativas de diagnóstico, total de simulados finalizados, desempenho por matéria e a última prática de cada matéria. Nenhuma delas deve voltar a ser query. Ela chama o placar no passo 5.5 e devolve: `resumo.totalRespondidas`/`taxaGeralAcerto` (treino avulso + respostas de simulado; brancos de simulado ficam de fora, e **o diagnóstico também** — ele é régua, não treino: sai nas 8 matérias mais pesadas em dificuldade média/difícil e o candidato faz frio no dia 1, então puxa a taxa pra baixo (36% contra 49% do treino) e com 16 questões dominaria o número de todo usuário novo. A agregação **por matéria** do passo 5.5 continua incluindo o diagnóstico — é ele que mede as matérias. `taxaGeralAcerto` vem **`null`** abaixo de `MIN_RESPOSTAS_TAXA_GERAL`; a tela mostra convite, nunca `0%`), `resumo.taxaSimulados` (nota de prova: acertos ÷ 80 por simulado, brancos contam contra — é a métrica do hero), `materiasPorBanda` (contagens **por banda**, só matérias `rotulavel` — alimenta a Agenda), `materiasRiscoCount` (**tamanho da lista de risco**, não a contagem por banda: com o rótulo exigindo amostra de treino, a contagem por banda é 0 pra quem só fez o diagnóstico e o card mostraria "0 disciplinas em risco" acima de uma lista com 4) e `materiasRisco` (top-5 da banda crítica, sem piso, cada uma com `rotulavel` — alimenta listas e recomendações, que precisam funcionar já no pós-diagnóstico).

Decisão de produto: o **hero do dashboard usa `taxaSimulados`**, não a geral — treino avulso não prevê a prova (o treino puxa de propósito pras piores matérias). A taxa geral fica no stat card "Taxa de acerto geral". Quem nunca finalizou um simulado vê um convite ("faça seu primeiro simulado") no lugar da métrica, nunca um 0%.

### Agenda inteligente — comportamento

`POST /api/calendario/gerar` apaga todos eventos `is_auto = true` da semana atual e recria do zero. A alocação respeita a disponibilidade do usuário (`user_availability`) — lógica em `lib/services/agenda.ts` (`gerarEventos`):
- **Simulado completo** (240 min): no dia disponível com o maior bloco contíguo livre. Sem disponibilidade configurada → quarta-feira.
- **Revisão geral** + treino de disciplina crítica: no último dia disponível da semana. Sem disponibilidade → domingo.
- **Demais dias**: 2 sessões/dia com alternância ponderada por desempenho (60% matérias críticas, 30% médias, 10% boas)

Sincroniza com Google Calendar se o usuário tiver conectado — operação best-effort (falha silenciosa, não bloqueia a geração).

### Fluxo de autenticação e onboarding

```
Cadastro: email/senha → código no email → verifyOtp → onboarding modal
Google:   signInWithOAuth → /auth/callback → verifica onboarding_completed → dashboard
Senha:    /recuperar-senha → e-mail → /auth/confirm (token_hash) → /recuperar-senha/nova-senha
```

**Para onde vai quem acabou de entrar sai de um lugar só: `lib/destino-apos-entrar.ts`.** `destinoAposEntrar` serve às três saídas do navegador (login com senha, código de conta pendente no login e o modal de reenvio), e `/auth/callback` aplica a mesma regra no Google. A ordem é a página que o proxy guardou em `?redirect=`, depois a compra pendente do Passe ou do Pro (ver "Passe 48º"), depois o painel, com o onboarding para quem ainda não fez.
- **O `?redirect=` só vale como caminho do próprio site** (`caminhoInterno`). O proxy o preenche com a página que a pessoa tentou abrir antes de entrar; ele ia cru para `window.location.href`, o que aceitava qualquer endereço, inclusive de outro site. A checagem compara a origem do endereço já resolvido, não o texto, e recusa o caminho que, resolvido, começa com `//`.

**O tamanho do código é configuração do painel ("Email OTP Length"), não do site.** `components/auth/campo-codigo.tsx` é o único campo de código (cadastro, login de conta pendente e o modal de reenvio) e tem 8 casas com mínimo de 6: aceita os dois tamanhos, porque código já enviado continua valendo depois de o painel mudar. Mexer no tamanho é sempre na ordem deploy → painel.

**Os modelos de e-mail do Auth também moram no painel**, com cópia em `supabase/templates/` (o `LEIAME.md` de lá diz qual é qual). O de troca de senha leva ao `/auth/confirm` no nosso domínio, em vez do `supabase.co`: link para domínio diferente do remetente é sinal clássico de golpe. Nenhum modelo usa `{{ .Data.* }}`, porque o nome do cadastro é texto livre e o e-mail vai para qualquer endereço digitado.

**Recusa de senha do Supabase passa por `mensagemDeSenha` (`lib/auth-erros.ts`)** no cadastro, na nova senha e no perfil. O GoTrue responde em inglês, e a nova senha dizia "o link pode ter expirado" para qualquer recusa. Com "senhas vazadas" ligado, a recusa por vazamento é o caso comum.

**Verificação humana (Turnstile) em todo pedido que cria conta, entra com senha ou manda e-mail.** A chave pública do Supabase está no site, então sem isso qualquer script chama o Auth direto, por fora dos limites das rotas `/api/auth/*`. Hoje são cinco pontos e pedido novo desse tipo entra na lista: `signUp` (`/api/auth/signup`), `signInWithPassword` (`/api/auth/login`), os dois `resend` (login e cadastro), o `fetch` do `/api/auth/reativar` e o `resetPasswordForEmail`. Cada um pega o comprovante em `components/auth/verificacao-humana.tsx` (`obterToken()`) e chama `renovar()` depois, porque cada comprovante vale uma vez só. `verifyOtp`, refresh e o login do Google não pedem verificação.
- Quem confere é o Supabase (Authentication → Attack Protection, com a chave secreta). Com a proteção ligada, pedido sem comprovante volta `captcha_failed`, que as telas traduzem com `MENSAGEM_VERIFICACAO` (`lib/auth-erros.ts`). Sem isso, o login diria "E-mail ou senha incorretos" para quem digitou certo. A ordem é sempre deploy → painel: ligada antes, o login para de funcionar.
- A chave do site é pública e fica em `lib/turnstile.ts`, não no env. Fora de produção vai a chave de teste da Cloudflare. Com a proteção ligada, não dá para entrar pelo `npm run dev` nem pelos previews da Vercel. Teste local de tela de conta precisa interceptar os pedidos ao Supabase (`page.route` no Playwright).
- Login e cadastro nunca vão pela service role: ela não passa pela verificação.
- A CSP (`next.config.mjs`) libera `https://challenges.cloudflare.com` em `script-src` e `frame-src`. Sem isso o widget não carrega e os pedidos saem sem comprovante.

Onboarding (3 passos: welcome → data da prova → CTA do diagnóstico):
- **Os passos de nível, dificuldades e tempo diário foram removidos (jul/2026).** Coletavam dados sem nenhum leitor: `nivel` e `tempo_diario` nunca tiveram um consumidor, e `dificuldades` só servia ao diagnóstico antigo (escolhia 3 das 5 questões) — o Módulo 1 é blueprint fixo de 8 matérias vindo do `app_config`. Este wizard era o maior buraco de ativação medido: 33 de 57 usuários pararam nele
- `users.onboarding_data` **não é mais escrito**; a coluna fica com o histórico de quem já preencheu. Nada no app lê o conteúdo dela
- `POST /api/user/onboarding` aceita só `exam_date` e `completo`. `exam_date` (em `user_metadata`) só é tocado quando a chave vem no corpo — o save do passo da data não pode ser zerado por outro save
- `user_metadata.onboarding_completed = true` só com `completo: true`, mandado apenas no último passo — é o que impede o modal de reabrir
- `GET /api/user/onboarding` devolve `exam_date` + `completo`; o modal usa pra pré-preencher
- O modal só abre com `/dashboard?onboarding=true` (`components/dashboard/onboarding-modal.tsx`), que as saídas do login põem enquanto `onboarding_completed` for falsy. Quem chega ao painel sem o parâmetro e ainda não respondeu nenhuma questão vê um card que leva ao mesmo endereço
- `temPerfilOnboarding` (no `/api/dashboard`) = `onboarding_completed`. Antes olhava `onboarding_data.dificuldades`, que o wizard não coleta mais — todo usuário novo daria falso e cairia no card de "usuário antigo sem perfil"
- O diagnóstico **não exige** onboarding nenhum

### Reenvio do código de ativação

`POST /api/auth/reativar` + `components/auth/reenviar-ativacao-modal.tsx` são o caminho de quem criou a conta, não confirmou o e-mail e voltou dias depois. Os dois botões de "Reenviar" que já existiam não servem para ele: o do cadastro só existe na mesma aba do cadastro, e o do login só aparece depois de o `signInWithPassword` falhar com "not confirmed" — ou seja, exige acertar a senha de uma conta que a pessoa nunca chegou a usar. Errando a senha, o login responde "E-mail ou senha incorretos" e não há mais caminho. (Medido em ago/2026: 4 contas paradas assim, de 6 a 94 dias.)

**A rota responde SEMPRE igual, exista a conta ou não**, e o modal repete a mesma frase. Não é copy preguiçosa — mensagem que varie conforme o e-mail existir transforma a tela numa sonda de enumeração, o mesmo motivo do "E-mail ou senha incorretos" genérico do `/api/auth/login` e do "se o endereço estiver cadastrado" do recuperar senha.

**Pelo mesmo motivo, o erro de `max_frequency` do GoTrue (60s entre e-mails) nunca é repassado ali.** Ele só ocorre para e-mail que existe **e** está pendente, então mostrá-lo seria exatamente o oráculo que a mensagem genérica evita — e é uma armadilha traiçoeira, porque quem "melhorar" o texto não percebe o que abriu. A espera vira contagem regressiva no botão, igual para qualquer endereço digitado. **Dentro do login é diferente e pode aparecer o "aguarde Ns"**: ali o app já disse que a conta existe e está pendente, não há o que vazar.

Não é preciso consultar o banco antes de reenviar: o `/auth/v1/resend` do GoTrue já não faz nada para e-mail inexistente (verificado: HTTP 200 e corpo vazio) e não manda confirmação para conta já confirmada.

O modal tem **dois passos, e-mail → código**, porque reenviar sem ter onde digitar não resolveria nada — as duas telas de OTP existentes são justamente as inalcançáveis. Confirmar pelo código já cria sessão: é o mesmo `verifyOtp` da tela de login, e quem tem a caixa de entrada já entraria pelo "Esqueci a senha".

`app/auth/callback/route.ts` trata o link vencido (`error_code=otp_expired`) na query e a tela de login traduz o mesmo erro quando ele vem no **fragmento** — que não chega ao servidor. Sem isso, link expirado caía no redirect para `/dashboard`, o proxy desviava para o login, e a pessoa via uma tela limpa sem explicação nenhuma.

### Avatar — `lib/avatar.ts`

Fonte única das duas metades do avatar, e as duas já se fragmentaram uma vez.

`fotoDoPerfil(metadata, px)` lê a foto do login social (30 das 74 contas em ago/2026; **nenhuma** das 44 contas de e-mail e senha tem — para elas as iniciais são o caminho normal, não fallback de erro) e reescreve o sufixo `=sN-c` do endereço do Google, porque o padrão é 96px e um avatar de 80 CSS px precisa de 160 em tela retina. Só reescreve quando o padrão bate exato; endereço quebrado não sangra na tela, o `AvatarImage` do Radix cai sozinho nas iniciais.

`iniciaisDoNome(nome, alternativa?)` existia em **quatro** cópias. Três usavam primeira + última palavra e o perfil usava as duas primeiras, então o card dizia "CD" e a barra logo abaixo dizia "CT" para a mesma pessoa. Duas delas partiam em `" "` cru e perdiam uma inicial em nome com espaço duplicado — falha silenciosa, com cara de escolha de design. **Não reimplementar em tela nova.**

### Tabelas e views do banco (não óbvias pelo código)

| Nome | Tipo | Campos-chave | Propósito |
|---|---|---|---|
| `users` | tabela | `plano`, `role`, `stripe_customer_id`, `stripe_subscription_id`, `turma_id` | Perfil e assinatura |
| `turmas` | tabela | `slug`, `instituicao`, `rotulo`, `aberta_ate` | Parcerias institucionais. RLS ligado **sem policies** (server-only), como `user_events`. `users.turma_id` aponta pra cá e é gravado **uma única vez**, no cadastro |
| `user_metadata` (Auth) | tabela | `full_name`, `onboarding_completed`, `exam_date` | Metadata no Supabase Auth |
| `desempenho_materia` | **view — CUIDADO: NÃO agrega** | `user_id`, `subject_id`, `acertos`, `total` | Verificado no banco (jul/2026): retorna **1 linha por `simulado_resposta`** (`total` é sempre 1) e **NÃO inclui `question_attempts`** (avulsas ficam de fora). Quem consome precisa agregar por matéria em código (`/api/calendario/gerar` faz isso). O `/api/dashboard` **não a lê mais** — busca as tabelas direto. Não aceita INSERT/UPDATE/DELETE |
| `materias_risco` | **view** | `user_id`, `subject_id`, `taxa` | Agregada por matéria, mas **só de respostas de simulado** e **sem filtro de risco** apesar do nome (traz até matéria com 100%). Usada só pelo treino (`/api/treino`, top 3). O dashboard não a usa mais |
| `question_attempts` | tabela | `user_id`, `created_at` | Base do limite diário de 10 questões (free) |
| `simulado_respostas` | tabela | vinculada a `simulado_attempts` via `attempt_id` | Respostas de simulados completos |
| `calendar_events` | tabela | `is_auto`, `google_event_id` | `is_auto=true` = gerado pela agenda inteligente |
| `google_calendar_tokens` | tabela | `access_token`, `refresh_token`, `expires_at` | Tokens criptografados AES-256-GCM |

### Instrumentação de produto (`user_events`)

`lib/events.ts` exporta `EVENTOS` e `track(userId, event, props)` — fire-and-forget via `supabaseAdmin`, nunca lança e nunca bloqueia a resposta. `user_events` tem RLS ligado **sem policies**: leitura e escrita só server-side.

**Regra do mapa `EVENTOS`: só entram chaves que têm ponto de emissão.** Chave definida que nunca grava é pior que chave ausente — quem lê o mapa monta métrica em cima do vazio. (Foi por isso que `diagnostico_modulo2_aberto` e `diagnostico_cta_clicado` saíram: o primeiro é redundante com `modulo_iniciado {modulo}`, o segundo virou o prop `origem` do `treino_iniciado`.)

Onde cada um emite:

| Evento | Onde | Props que importam |
|---|---|---|
| `diagnostico_modulo_iniciado` | `/api/diagnostico/sessao` | `modulo`, `total`, `repescagem` |
| `diagnostico_questao_respondida` | `/api/diagnostico/responder` | `modulo`, `posicao`, `time_spent_ms` |
| `diagnostico_modulo_concluido` | `/api/diagnostico/responder` | `modulo` |
| `diagnostico_lembrete_pedido` / `_enviado` | `/api/diagnostico/lembrete` e o cron | `modulo` |
| `treino_iniciado` | `/api/treino` (2 saídas de sucesso) | `quantidade` vs `servidas`, `risco`, `geral`, **`origem`** |
| `limite_diario_atingido` | `/api/treino` (2×) e `/api/simulados/resposta` | **`motivo`**: `teto` ou `treino_maior_que_restante`; `estado`, `dias_no_teto` |
| `parede_cta_clicado` | as telas, via `POST /api/eventos` | `estado`, `origem`, `destino` (`passe` durante a venda do Passe), `dias_no_teto` |
| `admin_acesso_negado` | `proxy.ts`, gravado direto sem `track()` | `path` |
| `checkout_iniciado` | `/api/stripe/passe`, com a sessão de checkout aberta | `session_id`, `situacao` (de `situacaoDoPasse`), `ga4_identificado` |
| `compra_confirmada` | webhook, depois de `liberarPasse` (ver "Medição do funil do Passe") | `session_id`, `valor_centavos`, `forma_de_pagamento` (`pix`, `card`), `ga4` |

`parede_cta_clicado` é o **único** evento que nasce no cliente — o clique acontece antes de qualquer requisição. Por isso existe `lib/events-client.ts` (client-safe, sem `supabaseAdmin`) e a rota `/api/eventos`, que aceita **só** os nomes de `EVENTOS_DO_CLIENTE`: endpoint de escrita com nome livre deixaria qualquer usuário logado inventar métrica no painel. `lib/analytics.ts` (dataLayer do GTM) não serve pra isso — manda pro GA4, e a análise do produto sai do `/admin/metricas`, que lê `user_events`.

`origem` no `treino_iniciado` é como se mede o handoff diagnóstico → treino: o CTA da tela de resultado manda `?origem=diagnostico`. `servidas` separado de `quantidade` torna visível o treino que sai menor por falta de questão inédita.

### Medição do funil do Passe — GA4 e `user_events`

O funil de venda do Passe 48º é medido em dois lugares, com papéis diferentes:
- **`user_events`** (`checkout_iniciado` e `compra_confirmada`) vale para **todo** aluno, com ou sem consentimento de cookies. É o funil do produto, e o cadastro sai de `users.created_at`.
- **GA4** recebe só o que o consentimento de análise permite, e serve aos anúncios: `begin_checkout` no navegador e `purchase` pelo servidor.

**"Consentimento de análise" inclui o padrão.** A análise é opt-out: quem ainda não escolheu no banner conta como consentido. Só a recusa salva tira a pessoa do GA4.

**Para contar o funil em `user_events`:** `checkout_iniciado` repete a cada clique (cada pedido abre uma sessão nova), então conte por aluno. Em `compra_confirmada`, conte `session_id` distinto.

**`begin_checkout`** (`lib/medicao.ts`) sai pelo dataLayer depois que `/api/stripe/passe` devolve a URL (pedido recusado não é início de checkout), só se a análise não foi recusada, e antes de ir para a Stripe. A navegação espera o `eventCallback` do GTM, com limite de 1 s, e não espera nada se o GTM não estiver na página. Para chegar ao GA4, o evento precisa de um gatilho e de uma tag no GTM, que se configuram no painel.

**`purchase` vai pelo servidor, pelo Measurement Protocol** (`lib/services/ga4.ts`), porque só o webhook sabe que o pagamento confirmou, e o Pix confirma depois de a pessoa já ter saído da página. Como o GA4 liga a compra à pessoa:
- a tela manda ao `/api/stripe/passe` a escolha do banner (`consentimento`). O servidor não lê o `localStorage`, e o cookie `_ga` fica no navegador depois de a pessoa recusar, então **ter o cookie não prova consentimento**. Corpo ausente ou em outro formato conta como recusa;
- com análise consentida, a rota lê o `client_id` do `_ga` e o `session_id` do `_ga_<ID>` (o cookie de sessão tem dois formatos, `GS1` e `GS2`, e os dois são lidos) e os grava na **metadata da sessão de checkout**, nunca na do pagamento. O webhook os lê de volta;
- **sem `client_id`, nada vai para o GA4**: a compra viraria um usuário novo, sem origem. O `compra_confirmada` registra o motivo em `ga4` (`enviado`, `sem_identificador`, `sem_configuracao`, `falhou`; existe ainda `validado`, só em evento de teste, que não é gravado), que é a cobertura do GA4 no funil;
- `transaction_id` é o id da sessão de checkout, o valor é o `amount_total` cobrado, e o `consent` do Measurement Protocol leva os sinais de anúncio da escolha de marketing. Sem `user_id`: a política de privacidade diz que a compra vai ao GA4 sem nome nem e-mail.

Dois limites do Measurement Protocol:
- **a compra só se liga à visita (e à origem dela) se chegar até 24 h depois do início da sessão do GA.** A sessão de checkout do Passe vence em até 24 h, então um Pix pago no fim do prazo pode entrar sem origem;
- **o servidor de validação não confere o `api_secret`**, e o de produção responde 2xx mesmo para corpo ou chave errados. Chave errada não gera erro em lugar nenhum: a prova é a primeira compra real aparecer no GA4.

**Uma compra, uma medição.** O webhook chama `medirCompraDoPasse` **depois** de `liberarPasse` e por `after()`, depois de responder à Stripe. Ela nunca lança. Se a liberação lançar, a Stripe reenvia o evento e a medição só sai na passada que deu certo. O controle de `stripe_events_processed` barra o reenvio de um evento que deu certo, e a Stripe não manda o `completed` pago e o `async_payment_succeeded` para a mesma sessão. A medição vale para todo pagamento confirmado, mesmo quando `liberarPasse` não acha o aluno (o dinheiro entrou; o Sentry já avisa).

**Evento de teste da Stripe (`livemode: false`) nunca chega aos painéis:** o `purchase` vai para o servidor de validação do GA4 (`/debug/mp/collect`, que não grava e responde o que está errado), e `checkout_iniciado` e `compra_confirmada` não são gravados. O `npm run dev` usa o banco de produção, e uma compra de teste entraria no funil como venda.

**Nenhum dado pessoal na URL de uma página:** o GA4 e o Clarity leem o endereço inteiro. O proxy troca o `/cadastro?email=` da newsletter da landing por um cookie curto (`aoab_email`). Parâmetro pessoal novo segue a mesma regra.

**O banner de cookies** tem "Aceitar todos", "Só os necessários" (recusa análise e marketing) e "Personalizar". Aceitar e recusar têm o mesmo destaque. Recusar a análise vale para o GA4 (Consent Mode) e para o Clarity; no Clarity já carregado, os cookies são apagados e a coleta sem cookies segue até a próxima carga. Nenhuma ferramenta própria de anúncios está instalada; a escolha de marketing comanda só os sinais de anúncio do Consent Mode. O `ad_Storage` do Clarity (Consent API v2) vai **sempre negado**: concedido, ele compartilha dados com a Microsoft Ads, onde não anunciamos, e a política não declara isso. Todo carregamento do Clarity manda os dois sinais. O texto do banner e o da política de privacidade andam juntos: mudança neles passa pelo Pedro.

**O Consent Mode parte da escolha salva.** O `consent default` do layout (`scriptConsentDefault`, `lib/consent.ts`) lê o `localStorage` antes do GTM, e o banner só manda o `update` quando a pessoa salva. Um default fixo passaria por cima da escolha em toda carga. A tradução categoria → sinal do Consent Mode está numa tabela só (`SINAL_POR_CATEGORIA`), usada pelo script e pelo `pushConsentUpdate`.

### Métricas de ativação — `lib/services/metricas.ts` + `/admin/metricas`

`calcularMetricas(janelaDias)` é a fonte única dos funis; a rota `/api/admin/metricas` só valida a janela (7/14/30) e serve. Dois princípios que a página aplica:

- **Coorte-janela, nunca antes/depois.** "% que fez X dentro de N dias do cadastro", contando só usuários que já viveram a janela inteira. Comparar "total que já iniciou" entre grupos mede tempo de exposição, não comportamento.
- **Toda métrica declara a natureza.** `retroativa` = `question_attempts`/`diagnostic_sessions`/`users`, vale desde sempre. `prospectiva` = `user_events`, vale desde o deploy da Fase D. A UI mostra o selo ("histórico completo" / "desde \<data\>") porque sem ele um `0` lê como fracasso do produto quando significa "a instrumentação começou ontem".

Todas as contagens descartam respostas com `time_spent_ms < minTempoRespostaMs`, e o descarte aparece como número próprio. O bucket por dia usa `ymdBrasil` — em UTC as respostas migram de dia e a métrica do limite diário falseia.

**Limite diário separa free de Pro obrigatoriamente:** Pro não tem teto, então para ele "10" é uso e não limite. A distribuição do Pro **acima** do teto é a estimativa de demanda reprimida (verificado jul/2026: média de 19 questões/dia contra o teto de 10). Ressalva registrada na própria página: `users.plano` é estado atual, então quem hoje é Pro mas bateu o teto quando era free entra classificado como Pro.

`scripts/ativacao.mjs` **não** foi substituído: ele congela a baseline da Fase 0 e a coorte dos 33 usuários destravados. A página é o painel vivo; o script é o retrato de comparação.

### Turmas institucionais (`turmas`, `users.turma_id`)

Marca de qual parceria o aluno chegou, pra conseguir gerar um relatório **agregado** por turma. Nasceu do piloto com a coordenação de Direito da UNP (ago/2026).

**Não muda nada para o aluno** — sem tela, sem badge, sem conteúdo diferente, mesmo diagnóstico. E **a instituição não tem acesso a nada**: não há painel de professor, e o único consumidor é `scripts/turma-relatorio.mjs`, que não seleciona `nome` nem `email` de lugar nenhum. A promessa de não expor aluno é sustentada por construção, não por disciplina de quem imprime.

**Cookie, não localStorage, e o motivo é estrutural:** os dois pontos onde o cadastro se completa rodam no servidor — `/api/auth/signup` (e-mail) e `/auth/callback` (Google). localStorage é invisível pro segundo, que responde por 30 das 72 contas da base. O cookie (`aoab_turma`, httpOnly, 90 dias) chega nos dois de graça. É posto por `/turma/[slug]` **ou** por `?turma=<slug>` em qualquer URL, capturado no `proxy.ts` — e **todo `return` do middleware passa por `comTurma`**, porque o aluno pode clicar num link de dashboard e ser desviado pro login antes de criar a conta.

**Não é `/unp` na raiz:** um `app/[slug]/route.ts` no nível de cima capturaria todo caminho inexistente do site e viraria armadilha na primeira rota nova. `/turma/[slug]` está fora do matcher do `proxy.ts` — só grava cookie e redireciona, não lê sessão.

- **Write-once, garantido no `WHERE`** (`.is("turma_id", null)`), como o `email_optout_at`: sem isso, um link de outra instituição clicado depois moveria o aluno de turma e o sumiria do primeiro relatório.
- **No caminho do Google a marcação exige conta recém-criada** (`contaRecemCriada`, 5 min): `/auth/callback` roda em **todo** login, e sem essa checagem um aluno antigo que clicou num link compartilhado entraria na turma.
- **O cookie NÃO é apagado depois de usado**: em laboratório da faculdade vários alunos usam o mesmo navegador, e limpar marcaria só o primeiro.
- **`turmas.aberta_ate`** faz o link parar de marcar. O risco real não é contaminação — é o link seguir recrutando gente meses depois, esquecido num grupo de WhatsApp. Comparado com `ymdBrasil`, nunca com `now()` cru.
- `marcarTurma` **nunca lança** (mesma postura do `track()`): erro aqui custa uma linha num relatório interno, exceção custaria a conta do aluno. Sem cookie, **zero** ida ao banco.

**O relatório lê `question_attempts`, não `diagnostic_subject_results` — e isso é deliberado.** A tabela derivada é materializada **preguiçosamente**: `recomputarResultados` roda na conclusão do módulo e `mapaConsolidado` na leitura do dashboard. Quem responde 5 das 16 questões, fecha a aba e não volta não passa por nenhum dos dois. Medido em 15/ago/2026: **32 usuários têm resposta de diagnóstico e só 22 têm linha na tabela** — 8 ausências legítimas (todas as respostas <3s, então não há matéria medida) e **2 perdas reais** de Módulo 1. É exatamente o aluno que abandona no meio, que é quem o piloto precisa contar.

A régua não é reescrita: `minTempoRespostaMs` sai do `app_config`, e o script **confere o próprio cálculo contra `diagnostic_subject_results`** para todo aluno que tenha linha lá. Divergência vira erro visível — é o que protege contra a regra derivar em silêncio.

**Matéria com poucos alunos medidos não é ordenada.** O relatório imprime N ao lado de toda taxa e joga as matérias abaixo do piso num bloco separado, fora do ranking: no ensaio contra a base inteira, Processo do Trabalho aparecia "melhor" que Constitucional com 3 alunos contra 19. Os pisos são julgamento declarado (ajustáveis por CLI), não constante derivada.

**Alternativas descartadas com dado:** domínio de e-mail não serve (**3 de 75** contas usam domínio de faculdade; 61 usam Gmail), e janela de data não serve porque os deploys de SEO existem justamente pra aumentar cadastro orgânico, que cairia dentro da mesma janela.

`scripts/turma-atribuir.mjs` é a rede de segurança: marca por e-mail na mão, pra quem clicou no celular e cadastrou no notebook, quem usa aba anônima, quem já tinha conta, e o caso de a coordenação divulgar a URL sem o link. Ambos os scripts falham **alto** em slug inexistente — o erro mais provável é um typo que só apareceria como relatório vazio uma semana depois.

### Sistema admin

- `role = "admin"` → acesso ao painel `/admin` (questões, usuários, feedback)
- `role = "blocked"` → `requireUser()` retorna 403 antes de qualquer lógica de negócio
- Role é alterado via `PUT /api/admin/usuarios/[id]`
- **Importar questões só faz `INSERT`.** `POST /api/admin/questoes/importar` nunca atualiza: reimportar um CSV, por exemplo com as explicações preenchidas, duplica as questões e responde `201` como se tivesse dado certo. Para mudar questão que já existe, exporte pelo admin (o export traz o `id` na primeira coluna), edite chaveado pelo `id` e aplique por `PUT /api/admin/questoes/[id]`. É o caso das 80 questões do 47º Exame (XLVII), que continuam sem explicação.
- **Logado sem `role = "admin"` em `/admin` recebe 403**, servido pelo próprio `proxy.ts` como HTML pronto (`lib/acesso-negado.ts`), e cada tentativa vira um `admin_acesso_negado` em `user_events`. HTML pronto porque o status de um rewrite do proxy não é garantido fora do `next dev`. Sem sessão continua indo pro login. **O portão das páginas é o proxy, não o layout:** o `requireAdminPage` do `app/admin/layout.tsx` é segunda camada, e layout não roda de novo em navegação pelo cliente

### Estrutura de páginas

- `app/page.tsx` — landing page, monta componentes de `components/landing/`
- `app/dashboard/` — área logada: questões, simulados, treino, calendário, desempenho, perfil
- `app/admin/` — painel admin: questões, usuários, feedback (protegido por `requireAdmin`)
- `app/api/` — todas as rotas de API

### Google Calendar

Integração OAuth em `lib/services/googleCalendar.ts`. Tokens de acesso são criptografados com AES-256-GCM via `lib/crypto.ts` antes de salvar no banco (`TOKEN_ENCRYPTION_KEY` no env). Refresh automático quando token expira em menos de 5 minutos.

### Variáveis de ambiente obrigatórias

```
NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY
GOOGLE_CLIENT_ID
GOOGLE_CLIENT_SECRET
TOKEN_ENCRYPTION_KEY
NEXT_PUBLIC_APP_URL
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
STRIPE_SECRET_KEY
STRIPE_WEBHOOK_SECRET
STRIPE_PRICE_PRO
STRIPE_PRICE_APROVACAO
STRIPE_PRICE_PASSE
EMAIL_UNSUBSCRIBE_SECRET
```

Sem `STRIPE_PRICE_PASSE`, ou com um preço que não seja o de `PRECO_PASSE_CENTAVOS`, a compra do Passe responde 500 e avisa o Sentry; o resto do app segue normal.

Opcionais, da medição do funil (ver "Medição do funil do Passe"): `GA4_MEASUREMENT_ID` (o `G-…` do fluxo da Web) e `GA4_API_SECRET` (GA4 → Administrador → Fluxos de dados → o fluxo da Web → chaves secretas da API do Measurement Protocol). Sem as duas, a compra não vai para o GA4 e o resto segue igual, inclusive `user_events`.

Valores ficam em `.env.local` (ignorado pelo git via `.gitignore`). Em produção, estão no painel do Vercel.

`EMAIL_UNSUBSCRIBE_SECRET` (mínimo 32 chars) assina os links de descadastro. **Trocar o valor invalida todos os links já enviados** — os e-mails que estão na caixa de entrada das pessoas passam a mostrar "esse link não vale mais". Só rotacionar com motivo.

## SEO

Auditoria completa em `docs/seo-audit-2026-09/` — `FULL-AUDIT-REPORT.md` (37 achados com evidência), `ACTION-PLAN.md` (priorizado por impacto ÷ esforço), `findings/*.md` por categoria e `audit-data.json` (estruturado). Health score na data: **68/100**. Leia o ACTION-PLAN antes de mexer em qualquer coisa de busca — metade do que parece quebrado é decisão tomada.

O que está abaixo é só o que um agente precisa saber pra **não estragar** o que já funciona. O resto está na auditoria.

### Antes de propor mudança, leia o estado atual onde ele é observável

**HTML servido pra marcação, banco pra dado — nunca a intenção do código nem relatório de três semanas atrás.** Quatro propostas desta auditoria morreram nisso, e nenhuma por falta de dado: a evidência estava no próprio crawl dela.

- Um **bloco de relacionadas que já existia** na página de questão, com `h2` e tudo, proposto como se fosse construir do zero.
- Uma **description que já tinha mudado** num deploy anterior: o diagnóstico dizia "é o enunciado truncado" e ela era híbrida havia semanas.
- Um **critério de ordenação cujo campo é nulo em 100% das linhas** (`incidencia_prova`), tratado como curadoria por peso na prova.
- **"Os eixos `/provas` e `/questoes` são silos"** — o Header linka os dois em toda página, e a página de prova já linka as 20 matérias. A medição que "provou" o silo usava um padrão de busca que exigia barra depois de `/provas`.

O erro não é inferir sem medir; é desenhar a partir de um retrato antigo tratando o retrato como presente.

### O que já está certo — não "conserte"

- **HTML pré-renderizado em tudo.** `x-nextjs-prerender: 1` em todas as rotas públicas. É o ativo de SEO mais valioso do projeto: crawler e motor de IA leem sem executar JS. Qualquer mudança que empurre uma rota pública pra `force-dynamic` ou pra render só no cliente é regressão grave — a landing e `/questoes` são a porta do orgânico.
- **Hero já renderiza visível.** `components/site/hero.tsx` usa `initial={false}` na coluna editorial de propósito, pro título e CTA não ficarem escondidos até a hidratação. O elemento do LCP é o parágrafo dessa coluna, e ele chega em `opacity:1;transform:none` na resposta HTTP — **não é a causa do LCP alto**. Os `opacity:0` que restam no HTML são de outros usos de `motion` no herói; os `<Reveal>` deixaram de emitir estilo inline em `24a0a70` (ver a regra do `Reveal` abaixo).
- **CLS = 0 em todas as páginas.** Toda `<img>` tem `width`/`height`. Manter.
- **Sem `Review`/`AggregateRating`** nos depoimentos — decisão documentada em "Depoimentos da landing", e ela está certa. Não reabrir.
- **Headers de segurança** (HSTS preload, CSP, `X-Frame-Options`, `Permissions-Policy`) estão acima da média do mercado.

### `loading.tsx` numa rota de SEO duplica o cabeçalho e o rodapé no HTML

**Medido em 15/set/2026, no HTML servido em produção:**

| rota | `<header>` | `<footer>` | `animate-pulse` |
|---|:---:|:---:|:---:|
| `/questoes`, `/questoes/[materia]`, página de questão | 1 | 1 | 0 |
| `/provas`, `/provas/[exame]` (28 páginas) | **2** | **2** | 1 |
| `/editais`, `/editais/[slug]` | **2** | **2** | 1 |

A causa são `app/provas/loading.tsx` e `app/editais/loading.tsx`: os dois renderizam
`<SeoShell>`, que é justamente quem monta o `Header` e o `Footer`. Um `loading.tsx`
cria fronteira de Suspense, e o markup do esqueleto viaja no HTML prerenderizado
**junto** com o conteúdo real. Resultado: **todo link do menu e do rodapé aparece em
dobro** nessas ~30 páginas, pro robô e pro leitor de tela.

`/questoes` está limpo porque o `loading.tsx` dele foi removido no Deploy A, quando
se descobriu que a fronteira de Suspense fazia a resposta sair com 200 antes de a
página renderizar (o soft 404). **É o mesmo arquivo, com um segundo sintoma que
ninguém tinha procurado.** Os dois que sobraram são de `ff3d764` e `36c9c92`,
ago/2026, então isso está no ar desde o eixo de provas.

Foi achado ao contar `wa.me` depois de pôr o suporte no rodapé (`de1c4d2`): a
mudança não causou nada, só deu uma string nova pra contar. **Contagem de elemento
estrutural em página de SEO é medição barata que ninguém fazia** — `<header>`,
`<footer>`, `<h1>` e `<main>` deveriam ser 1 em toda rota pública.

**Resolvido em nov/2026: os dois `loading.tsx` foram apagados**, como já tinha sido
feito em `/questoes` e pelo mesmo motivo. As páginas são prerenderizadas, o esqueleto
quase nunca chegava a aparecer, e o preço dele era a casca inteira duplicada. A troca
esperou de propósito a leitura de "Páginas" do Search Console (3–10/out/2026), porque
mudava a contagem de links internos de ~30 páginas no meio da janela de medição
(decisão do Pedro em 15/set/2026).

**Rota pública de SEO não tem `loading.tsx`.** Quem quiser feedback de navegação ali
precisa de um esqueleto que não monte o `SeoShell`, e conferir no HTML servido que
`<header>` e `<footer>` continuam 1.

### `Reveal` — CSS puro, e por que ele não pode voltar pro JS

`components/site/reveal.tsx` é Server Component de 20 linhas: põe a classe `.reveal` e duas custom properties. A animação inteira mora em `app/globals.css`. Sem `motion/react`, sem `"use client"`, sem JS.

**Ele já foi JS e o resultado foi a landing invisível em produção.** A versão com `motion` condicionava `initial`/`whileInView` ao `useReducedMotion()` — media query que o SERVIDOR NÃO LÊ. O HTML saía com `opacity:0;transform:translateY(26px)` pra todo mundo e dependia do cliente pra desfazer; com movimento reduzido ligado não havia alvo de animação, e **0 de 24 blocos apareciam** (contra 18 de 24 no modo normal). Medido em produção, set/2026; corrigido em `c00c3a7`, reescrito em CSS em `24a0a70`.

**Qualquer implementação que volte a esconder conteúdo no HTML e depender de JS pra revelar reintroduz a classe de erro inteira** — não só aquele bug.

Três decisões do CSS, todas medidas:

- **A regra base anima na timeline do DOCUMENTO, com `both`.** É também o fallback: onde `animation-timeline: view()` não existir, tudo aparece animado de uma vez no load. O modo de falha é "menos bonito", nunca "invisível".
- **A faixa é `entry 0% entry 40%`, não o `cover 30%` que a auditoria sugeria.** Faixa por cobertura depende da altura do bloco contra a da tela, e em 390px os blocos ficam altos — o `cover 30%` deixava bloco em 0,80 de opacidade com o centro já na tela. Cinco faixas comparadas em duas larguras; `entry 40%` é a única que dá **1,00 nas duas** com o centro visível.
- **`entry 15%` foi REJEITADO por escolha, não por esquecimento.** Como a timeline de rolagem não tem equivalente ao `once: true` do motion, o bloco esmaece ao sair pela borda de baixo quando se rola pra cima. Medido: com `entry 40%` a opacidade mínima é 0,54 (desktop) e 0,43 (mobile) — e acontece com o bloco **2–5% visível**, saindo da tela. Com o centro na tela é 1,00 nas duas direções, e bloco que já passou pelo topo não esmaece ao reentrar. `entry 15%` levaria o pior caso a 0,91/0,83, mas ao custo de terminar a revelação antes de o bloco subir na tela — conserta o imperceptível pagando com o perceptível.

**Guarda de regressão: `scripts/reveal-reduced-motion.mjs`.** Ela testa COMPORTAMENTO — paridade entre os modos de movimento —, não implementação, e por isso sobreviveu à troca de `motion` pra CSS.

```bash
export CHROME_BIN="$LOCALAPPDATA/ms-playwright/chromium-1234/chrome-win64/chrome.exe"
npm i --no-save playwright-core          # nao e dependencia do projeto
node scripts/reveal-reduced-motion.mjs   # ou ... http://localhost:3000
```

Ela percorre a página e mede o pior momento: blocos transparentes com o **centro já dentro da tela**. Esse critério funciona pra animação por tempo e pra timeline de rolagem, onde "está revelado" depende de onde a página parou.

**Duas descobertas sobre a própria guarda, que valem mais que o resultado dela:**

1. **Ela teria aprovado a versão quebrada.** O seletor procurava `opacity` inline, que a versão CSS não produz — media só os elementos do herói e dava "11 de 11 revelados" com os `<Reveal>` fora da conta. Terceira vez nesta auditoria que um instrumento não discriminou. **Antes de confiar em qualquer medição, rode-a onde a resposta é SABIDAMENTE diferente e confirme que ela muda.** (Ela também reportava "0 de 0" quando nada ficava preso: o acumulador do pior momento nunca saía do valor inicial — medição vazia com cara de aprovação.)
2. **O primeiro teste negativo não "passou" — ele mostrou que o modo de falha deixou de existir.** Removi a regra de `prefers-reduced-motion` esperando ver a guarda falhar, e o conteúdo continuou visível. Em CSS a media query é avaliada onde ela existe e não há estado inline a desfazer. Isso é evidência mais forte que um teste verde: não é "está consertado", é "não é mais alcançável". Pra validar a guarda de fato foi preciso reproduzir a FORMA do bug (`reduced-motion → opacity: 0`), e aí ela acusou `exit 1, esconde 6 blocos a mais`.

Ressalva encerrada: o conteúdo não depende mais de JS. Medido com JS desabilitado — 11 seções, 24 blocos e 2.016 palavras renderizadas.

### LCP — encerrado em set/2026, e o que a medição desmentiu

**Estado atual: performance 85, LCP 3,4 s** (Lighthouse mobile, 4x CPU, 4G simulado, mediana de 3 execuções). A auditoria de set/2026 registrou 35/100 e LCP de 9,5 a 12,3 s. **Não continue caçando milissegundos aqui** — a faixa "ruim" do Google acaba em 4 s e o retorno passou pra Fase 2 e pro Search Console.

**A causa era peso de arquivo, não thread principal.** O diagnóstico original atribuía o LCP à saturação de main thread — 15 componentes client, `motion/react` na hidratação, 301 KB de terceiros. Medido, nenhuma dessas hipóteses entregou. O que entregou foi **byte na janela entre o FCP e o LCP**:

| item | esforço | resultado medido |
|---|---|---|
| Ícones de 726 KB × 2 (`7e99e9d`) | 30 min | **+9 pontos, LCP 12,3 s → 3,4 s** |
| Terceiros: Clarity em `lazyOnload` (`b653e14`) | 2 h | sem ganho — **revertido** (`9e93517`) |
| `Reveal` de `motion` pra CSS (`24a0a70`) | 1 h | zero performance; vale por robustez |
| Preload de fontes (`f59f7be`) | 1 h | sem separação; **regressão de FCP, revertido em parte** (`3275ae0`) |

Três armadilhas que produziram atribuições erradas, e que vão produzir de novo em quem repetir a medição sem elas:

- **`bootup-time` mede CPU TOTAL, não quando ela é gasta.** O `clarity.js` custa ~940 ms e lidera qualquer relatório ordenado por CPU — mas no relógio OBSERVADO ele só começa em 5,9 s, e o LCP acontece em 0,8 s. Nunca esteve no caminho crítico.
- **O Lighthouse reporta LCP/FCP SIMULADOS e tarefas longas em tempo OBSERVADO.** São dois relógios; compará-los sem converter inventa causalidade.
- **Uma execução não sustenta conclusão.** A dispersão medida neste projeto foi de **80 a 85 em performance e 3,43 a 3,73 s em LCP** — maior que vários "ganhos" que seriam reportados com amostra única. Mínimo de 3, comparar medianas.

**Preload de fonte não é grátis, e não é só somar KB.** Tirar o preload do DM Mono (17,4 KB, usado só em rótulo de 12 px) **piorou o FCP em 191 ms no relógio observado e 301 ms no simulado**, em 3 rodadas contra 3. Foi revertido. O que ficou sem preload é o **Geist Mono**, e por motivo diferente: ele **não renderiza em lugar nenhum** — o `.font-mono` do `globals.css` põe `--font-dm-mono` na frente, e medido nas seis rotas públicas dá zero elementos. Eram 23 KB no caminho crítico pra nunca desenhar um caractere.

O que segue **não** resolvido e foi descartado por custo/benefício, não por impossibilidade: os 15 componentes `"use client"` de `components/site/` (o antigo item 1.1c). A medição mostrou que tarefa longa responde por menos de 20% do render delay, então o teto do ganho é da ordem de um décimo de segundo simulado.

### Metadata — regras por rota

- **Toda rota pública precisa de `alternates.canonical`.** As quatro que faltavam (`/login`, `/cadastro`, `/termos-de-uso`, `/politica-de-privacidade`) ganharam em `fe3ee97`. Rota nova nasce com o dela.
- **Rota de autenticação é `noindex`, com `follow: true`.** `/login` e `/cadastro` entravam no índice com o título E a description de fallback do site — idênticos entre si, duplicata interna em duas páginas que não têm o que oferecer a quem vem da busca. Corrigido em `fe3ee97`.
- **Título de página de questão não leva sufixo de marca.** 13 de 14 amostrados passam de 60 caracteres e truncam na SERP — `| AprovaOAB` come ~12 deles.
- **NUNCA escrever a marca no `title` de uma página.** O layout raiz tem `title.template = '%s | AprovaOAB'`, que a acrescenta sozinho. Declarar `title: 'Entrar | AprovaOAB'` serve `Entrar | AprovaOAB | AprovaOAB`. As duas páginas legais viveram assim até `fe3ee97` (`Termos de Uso — AprovaOAB | AprovaOAB`), e o próprio plano de ação sugeria repetir o erro. Quem precisa de controle total usa `title: { absolute: '…' }`.
- **Barra final da home: não mexer, já está alinhado.** Canonical, `og:url` e sitemap declaram `https://www.aprovaoab.app.br`, sem barra. A auditoria recomendava padronizar *com* barra; a recomendação estava errada duas vezes. Pela RFC 3986 caminho vazio equivale a `/`, então para a raiz as duas formas são a mesma URL — não havia divergência. E o Next normaliza toda URL de metadata contra `trailingSlash` (`false`, o padrão): o canonical sai sem barra mesmo declarando `${APP_URL}/` absoluto, e só `trailingSlash: true` mudaria isso, redirecionando as 253 URLs do site.
- **`opengraph-image.tsx` em toda rota indexável.** `/editais` e `/editais/[slug]` eram as únicas sem, justamente as páginas de data de prova, que são as mais mandadas em grupo de WhatsApp — resolvido em `fe3ee97`, reusando `ogImage()` de `lib/seo/og-card.tsx`. O card do detalhe troca de frase quando não há edital, em vez de imprimir campo nulo.

### Acervo de questões — a maior alavanca

O site tem ~2.240 questões (28 provas × 80) e publica **200** com URL própria: 10 por matéria, sem paginação, e cada página de prova linka 10 das 80 que exibe. Cerca de 2.040 questões existem e nunca ganham URL indexável — justamente na busca em que o candidato cola o enunciado no Google. Concorrentes indexam milhares.

**O conjunto publicado é APPEND-ONLY, e isso é invariante, não preferência.** `lib/seo/questoes-publicadas.ts` é o livro-caixa das 200 URLs que já estão no ar; `selecionarPublicas` serve primeiro o que está nele e só depois entrega as vagas que sobram à curadoria de `selectBest`. Antes disso, a escolha era recalculada a cada leitura — e o primeiro critério dela é "uma questão por tópico distinto", então **toda importação com tópicos novos despublicava páginas em silêncio**. Medido em 11/set/2026, com o 47º Exame recém-importado (80 questões, 18 tópicos novos): **25 das 200 URLs sairiam do conjunto**, e cada uma viraria **404** — `getPublicQuestionById` confere se a questão pertence ao subconjunto e a página chama `notFound()`. Não é 301, é página perdida. O 48º rearmaria a mesma bomba.

Para publicar mais: suba `PUBLIC_QUESTIONS_PER_SUBJECT`, faça o deploy, e **depois** acrescente ao livro-caixa os UUIDs que o sitemap novo passou a expor. Nessa ordem — primeiro a URL existe, depois ela entra no livro. **Nunca remova uma linha de lá.** Baixar a constante também não despublica mais nada.

**Guarda de regressão: `scripts/conjunto-publico.mjs`.** Rode depois de toda importação e antes de qualquer mudança no critério de seleção — preencher `incidencia_prova`, por exemplo, reordena tudo e é o momento de maior risco.

```bash
node scripts/conjunto-publico.mjs   # limpa o .next, builda, compara com o livro-caixa
```

Ele **não reproduz o `selectBest`** de propósito: cópia do algoritmo ficaria verde justamente no dia em que alguém mudasse o critério: o guarda roda o build de verdade e lê o que o código produziu. Também não pede as 200 páginas por HTTP — estar no sitemap e responder 200 são a mesma afirmação (as duas saem de `getPublicQuestionsForSubject`), e 200 requisições dispararia o Attack Challenge da Vercel, cujo 403 é indistinguível de "a página sumiu". Validado nos dois sentidos: exit 0 no estado atual, exit 1 com a seleção voltando a ser recalculada, acusando as mesmas 25 da medição no banco.

**As 200 publicadas não são "as mais cobradas" — são uma amostra arbitrária estável.** `incidencia_prova`, que o `selectBest` usa como critério nº 1, está **nula nas 2.232 questões** (medido em 11/set/2026: um único valor distinto no banco, e é `null`). Sem ela o desempate cai em ordem de UUID, que é aleatória. Nenhuma tela pode afirmar que são as de maior incidência. O campo é duplamente morto: o importador do admin grava `Number(valor)` e o leitor espera texto, então "alta" entraria como `NaN`.

Ao abrir isso:

- **Paginação em `<a href>` real**, nunca só via JS, ou as páginas seguem invisíveis.
- **Só publique questão com resolução comentada.** Questão sem comentário é thin content e arrasta o domínio inteiro. Se o gargalo for produção, priorize pelo peso na prova. **Medido nas 28 provas do acervo em 12/set/2026** (média de questões por prova), não de cabeça: Ética **8,3** · Constitucional **7,4** · Civil **6,8** · Processo Civil **6,6** · Penal **6,1** · Processo Penal **5,7** · Trabalho 5,3 · Administrativo 5,3 · Processo do Trabalho 5,2 · Tributário 4,8 · Empresarial 4,5 — e a cauda: Eleitoral 0,8, Previdenciário 0,7, Financeiro 0,6. A lista anterior aqui era escrita à mão e punha Constitucional em 4º com 6; ela é a 2ª mais pesada da prova. O hub `/questoes` renderiza esses números derivados do banco, então eles não podem divergir: se mudar, muda nos dois lugares porque o hub calcula. **Dívida já contraída, medida em 11/set/2026: 85 das 200 páginas publicadas são de questões sem `explicacao` nenhuma** (o banco tem 1.291 de 2.232, 57,8%). Não é thin content visível — a explicação é gated e nunca vai pro HTML —, mas a página promete um comentário gated que, para essas 85, não existe atrás do cadastro.
- **Troque o UUID da URL por ID curto _antes_ de publicar o resto** — depois seriam 2.240 redirects 301.
- Nas páginas de prova, exibir enunciado resumido com link pra questão completa, pra não duplicar o texto (a prova 45 já tem 15.266 palavras e 665 KB de HTML).

### O "% erraram" da página de questão não aparece em nenhuma delas (medido em 11/dez/2026)

`getQuestionErrorRate` (`lib/seo/stats.ts`) só mostra o bloco com **30 respostas** ou mais. Medido nas 200 publicadas: **0 chegam a 30**, 2 têm 20 ou mais, 4 têm 10 ou mais, **98 não têm nenhuma resposta**, o máximo é 25 e a média, 1,3. O diagnóstico sorteia as questões entre todo o acervo, então as respostas se espalham, e a página pública não grava resposta nenhuma. **Não baixar o piso para fazer o bloco aparecer**: é o piso que impede número com amostra pequena. O código segue pronto e só aparece sozinho quando houver amostra; nenhum texto, anúncio ou página pode prometer "X% erram" sem checar que o bloco existe. O número também não aplica o filtro de 3 s do resto do app, inclui o diagnóstico feito a frio e não exclui conta admin ou de teste.

**O e-mail da página de questão** (`components/seo/captura-email.tsx`) é o mesmo mecanismo da newsletter da landing: um `<form method="get">` para `/cadastro?email=`. **Não é inscrição**: nada é guardado até a conta existir, e o texto diz isso. Entra na campanha quem criar a conta e confirmar o e-mail antes do envio. O clique vai ao GTM como `seo_cta_click` com `location: questao_email`.

### `/editais/[slug]` é o template de referência

794 palavras, cronograma, taxa, passo a passo, FAQ, `FAQPage` + `EducationEvent`, datas com atribuição à fonte oficial. É a melhor página do site em qualidade de SEO e a mais citável por motor de IA. Use como modelo — em especial os hubs `/questoes` (164 palavras) e `/editais` (194), que são rasos demais pro que precisam rankear.

### Pendências que não são de código

- **Sem `GOOGLE_API_KEY` nem OAuth do Search Console configurados**, então a auditoria rodou sem dado de campo (CrUX), sem indexação real e sem tráfego orgânico — os números de performance são de laboratório. Configurar isso é pré-requisito pra medir qualquer melhoria.
- **Zero sinais de E-E-A-T** num tema YMYL: sem `/sobre`, sem responsável técnico com OAB/UF, sem CNPJ. Conteúdo jurídico tem régua de confiança mais dura.
- **Clarity e Bing sincronizam identificadores** (`c.bing.com/c.gif?...CtsSyncId=...`) sem banner de consentimento. Exposição sob a LGPD, não só um item de performance.
