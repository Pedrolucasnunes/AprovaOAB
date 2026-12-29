import { APP_URL } from "@/lib/app-url"

// ── Newsletter "Café com OAB" ────────────────────────────────────────────────
// Template HTML reutilizável + conteúdo das edições. O envio em massa é feito via
// Resend Broadcasts (ver app/api/admin/newsletter/*), que injeta automaticamente
// o link de descadastro em {{{RESEND_UNSUBSCRIBE_URL}}} e personaliza {{{FIRST_NAME}}}.

export type Alternativa = { letra: "A" | "B" | "C" | "D"; texto: string }

export type NewsletterEdicao = {
  numero: number
  /** Assunto do email. */
  subject: string
  /** Texto de preview (aparece na caixa de entrada antes de abrir). */
  preheader: string
  /** Parágrafos da introdução (depois do "Bom dia, Nome!"). */
  intro: string[]
  /** Linha de dado real da plataforma (ex.: matéria que mais reprova). Opcional. */
  termometro?: string
  questao: {
    /**
     * Cabeçalho da seção. O padrão ("A questão que derrubou geral") afirma que
     * ESTA questão derruba muita gente — o que só é verdade quando a `fonte`
     * traz a taxa da plataforma. Sem essa taxa (matéria de cauda, em que cada
     * questão tem 1 ou 2 respostas), sobrescrever aqui: o termômetro fala da
     * matéria, o título não pode falar da questão.
     */
    titulo?: string
    /** Procedência + estatística, ex.: "FGV · Exame XXXIX/2023 · 25% de acerto". */
    fonte: string
    enunciado: string
    alternativas: Alternativa[]
    gabarito: "A" | "B" | "C" | "D"
    comentario: string
  }
  pegadinha: string
  /** Notícia atual e verificada (HTML permitido). `titulo` vira o cabeçalho da seção. */
  noticia?: { titulo: string; texto: string }
  /** Curiosidade jurídica (HTML permitido). `titulo` vira o cabeçalho da seção. */
  curiosidade?: { titulo: string; texto: string }
  dica: string
  /** Dias restantes até a prova. null = não exibe a contagem. */
  examDays?: number | null
  /**
   * Qual prova a contagem conta. Padrão: "pra prova".
   *
   * Virou necessário na #14, a primeira edição depois de uma 1ª fase: com o 47º
   * aplicado no domingo e o 48º marcado pra 10/01/2027, "faltam N dias pra
   * prova" tem dois leitores e duas provas. O rótulo genérico só é seguro
   * enquanto existe UMA prova no horizonte de todo mundo.
   */
  examLabel?: string
}

// ── Paleta ───────────────────────────────────────────────────────────────────
const NAVY = "#0f172a"
const NAVY_SOFT = "#1e293b"
const GOLD = "#c8a04a"
const GREEN = "#10b981"
const INK = "#1f2937"
const MUTED = "#6b7280"
const LINE = "#e5e7eb"

/** URL pública do banner. Salve o PNG em `public/cafe-com-oab-banner.png`. */
export const BANNER_URL = `${APP_URL}/cafe-com-oab-banner.png`

/** Saudação conforme a hora de Brasília (America/Sao_Paulo). */
export function saudacaoBRT(date = new Date()): string {
  const hora = Number(
    new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Sao_Paulo",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(date),
  )
  if (hora < 12) return "Bom dia"
  if (hora < 18) return "Boa tarde"
  return "Boa noite"
}

function alternativaHtml(alt: Alternativa, gabarito: string): string {
  const acertou = alt.letra === gabarito
  const bg = acertou ? "#ecfdf5" : "#ffffff"
  const border = acertou ? GREEN : LINE
  const badgeBg = acertou ? GREEN : "#f3f4f6"
  const badgeColor = acertou ? "#ffffff" : INK
  return `
    <tr><td style="padding:0 0 8px 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid ${border};border-radius:8px;background:${bg};">
        <tr>
          <td width="34" valign="top" style="padding:12px 0 12px 12px;">
            <div style="width:24px;height:24px;border-radius:6px;background:${badgeBg};color:${badgeColor};font-weight:700;font-size:13px;text-align:center;line-height:24px;">${alt.letra}</div>
          </td>
          <td style="padding:12px 14px 12px 8px;color:${INK};font-size:14px;line-height:1.5;">${alt.texto}</td>
        </tr>
      </table>
    </td></tr>`
}

function sectionTitle(label: string): string {
  return `
    <tr><td style="padding:28px 0 12px 0;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
        <tr><td style="background:${NAVY};border-radius:6px;padding:10px 16px;color:#ffffff;font-size:13px;font-weight:700;letter-spacing:1px;text-transform:uppercase;">${label}</td></tr>
      </table>
    </td></tr>`
}

export function buildNewsletterHtml(
  ed: NewsletterEdicao,
  opts?: { bannerUrl?: string; greeting?: string },
): string {
  const bannerUrl = opts?.bannerUrl || BANNER_URL
  const saudacao = opts?.greeting || saudacaoBRT()
  const intro = ed.intro
    .map((p) => `<p style="margin:0 0 14px 0;color:${INK};font-size:15px;line-height:1.6;">${p}</p>`)
    .join("")

  const alternativas = ed.questao.alternativas.map((a) => alternativaHtml(a, ed.questao.gabarito)).join("")

  const termometro = ed.termometro
    ? `${sectionTitle("📊 O termômetro da semana")}
       <tr><td>
         <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-left:4px solid #ef4444;background:#fef2f2;border-radius:0 8px 8px 0;">
           <tr><td style="padding:14px 16px;color:${INK};font-size:14px;line-height:1.6;">${ed.termometro}</td></tr>
         </table>
       </td></tr>`
    : ""

  const noticia = ed.noticia
    ? `${sectionTitle(ed.noticia.titulo)}
       <tr><td>
         <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-left:4px solid ${NAVY};background:#eff6ff;border-radius:0 8px 8px 0;">
           <tr><td style="padding:16px;color:${INK};font-size:14px;line-height:1.6;">${ed.noticia.texto}</td></tr>
         </table>
       </td></tr>`
    : ""

  const curiosidade = ed.curiosidade
    ? `${sectionTitle(ed.curiosidade.titulo)}
       <tr><td>
         <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f8fafc;border:1px solid ${LINE};border-radius:8px;">
           <tr><td style="padding:16px;color:${INK};font-size:14px;line-height:1.6;">${ed.curiosidade.texto}</td></tr>
         </table>
       </td></tr>`
    : ""

  const contagem =
    ed.examDays != null
      ? `<p style="margin:0 0 6px 0;color:${GOLD};font-size:13px;font-weight:700;letter-spacing:1px;text-transform:uppercase;">⏳ Faltam ${ed.examDays} dias ${ed.examLabel ?? "pra prova"}</p>`
      : ""

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="color-scheme" content="light only">
  <title>${ed.subject}</title>
</head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${ed.preheader}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:14px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.08);">

        <!-- Banner -->
        <tr><td style="background:${NAVY};">
          <img src="${bannerUrl}" alt="Café com OAB" width="600" style="display:block;width:100%;height:auto;border:0;">
        </td></tr>

        <!-- Corpo -->
        <tr><td style="padding:32px 28px 8px 28px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            <tr><td>
              <p style="margin:0 0 16px 0;color:${NAVY};font-size:20px;font-weight:700;">${saudacao}, {{{FIRST_NAME|futuro(a) advogado(a)}}}! ☕</p>
              ${intro}
              <p style="margin:18px 0 0 0;color:${MUTED};font-size:14px;">É só rolar ⬇️</p>
            </td></tr>

            ${noticia}

            ${termometro}

            ${sectionTitle(ed.questao.titulo || "🎯 A questão que derrubou geral")}
            <tr><td>
              <p style="margin:0 0 12px 0;color:${MUTED};font-size:12px;font-style:italic;">Questão real · ${ed.questao.fonte}</p>
              <p style="margin:0 0 16px 0;color:${INK};font-size:15px;line-height:1.6;">${ed.questao.enunciado}</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${alternativas}</table>
            </td></tr>

            <tr><td style="padding:16px 0 0 0;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#ecfdf5;border-radius:8px;">
                <tr><td style="padding:16px;color:${INK};font-size:14px;line-height:1.6;">
                  <strong style="color:${GREEN};">👉 Gabarito: alternativa ${ed.questao.gabarito}.</strong><br>${ed.questao.comentario}
                </td></tr>
              </table>
            </td></tr>

            ${sectionTitle("⚠️ A pegadinha da FGV")}
            <tr><td>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-left:4px solid ${GOLD};background:#fffbeb;border-radius:0 8px 8px 0;">
                <tr><td style="padding:16px;color:${INK};font-size:14px;line-height:1.6;">${ed.pegadinha}</td></tr>
              </table>
            </td></tr>

            ${curiosidade}

            ${sectionTitle("⏳ Sua dose da semana")}
            <tr><td style="padding-bottom:8px;">
              ${contagem}
              <p style="margin:0 0 20px 0;color:${INK};font-size:15px;line-height:1.6;"><strong>Dica:</strong> ${ed.dica}</p>
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr><td style="background:${GREEN};border-radius:8px;">
                  <a href="${APP_URL}" style="display:inline-block;padding:14px 28px;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;">🔥 Treinar com questões reais da FGV</a>
                </td></tr>
              </table>
              <p style="margin:14px 0 0 0;color:${MUTED};font-size:13px;">10 questões grátis por dia · ${APP_URL.replace(/^https?:\/\//, "")}</p>
            </td></tr>

          </table>
        </td></tr>

        <!-- Rodapé -->
        <tr><td style="padding:24px 28px;background:${NAVY_SOFT};">
          <p style="margin:0 0 8px 0;color:#cbd5e1;font-size:13px;">Bons estudos. Semana que vem tem mais. ☕<br><strong style="color:#ffffff;">Time AprovaOAB</strong></p>
          <p style="margin:12px 0 0 0;color:#94a3b8;font-size:12px;line-height:1.5;">
            Você recebe este email porque tem conta no AprovaOAB.<br>
            <a href="{{{RESEND_UNSUBSCRIBE_URL}}}" style="color:#94a3b8;text-decoration:underline;">Descadastrar desta newsletter</a>
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`
}

// ── Edição #1 (dados reais do banco: Constitucional, 25% de acerto) ───────────
export const EDICAO_1: NewsletterEdicao = {
  numero: 1,
  subject: "☕ Café com OAB #1 — a pegadinha de Constitucional que derrubou 75%",
  preheader: "Só 1 em cada 4 acertou esta questão de Direito Constitucional. Você acertaria?",
  intro: [
    "A reta rumo à aprovação tem uma vilã silenciosa: <strong>Direito Constitucional</strong>. Entre quem treinou na plataforma essa semana, foi a matéria que mais derrubou — só 1 em cada 4 acertou.",
    "Constitucional cai muito e cai com pegadinha. Por isso a edição de hoje é toda sobre não cair na armadilha mais clássica da FGV: a do <em>“é só pedir licença do cargo”</em>.",
  ],
  termometro:
    "🔴 <strong>Direito Constitucional — 25% de acerto.</strong> A matéria que mais reprovou entre os treinos da plataforma. Se você anda enrolado nela, não está sozinho.",
  questao: {
    fonte: "FGV · Exame de Ordem XXXIX/2023 · só 25% acertaram",
    enunciado:
      "Bento de Souza, governador do Estado Alfa, reconhecido como grande gestor público, foi indicado para assumir a presidência da Petrobras pelo Presidente da República. Honrado com o convite e inclinado a aceitá-lo, busca orientação com seu advogado(a) a respeito da possibilidade de cumular os dois cargos. Com base no ordenamento jurídico-constitucional brasileiro, assinale a opção que indica a orientação dada pelo(a) advogado(a).",
    alternativas: [
      { letra: "A", texto: "Caso aceite o convite para a Petrobras, perderá o mandato de governador." },
      { letra: "B", texto: "Pode assumir o cargo na Petrobras se pedir licença do mandato, a ele podendo retornar caso se exonere da estatal." },
      { letra: "C", texto: "Pode acumular os dois cargos, optando por uma das remunerações." },
      { letra: "D", texto: "Após a diplomação, mesmo renunciando ao governo, está proibido de assumir o cargo na Petrobras no período do mandato." },
    ],
    gabarito: "A",
    comentario:
      "O governador que aceita cargo ou função na administração pública perde o mandato. É uma vedação constitucional para preservar a dedicação integral ao cargo eletivo — quem o povo elegeu para governar não pode trocar a cadeira por um cargo de indicação sem abrir mão do mandato.",
  },
  pegadinha:
    "A alternativa <strong>B</strong> é uma cilada de mestre: o <em>“pede licença e depois volta”</em> soa familiar porque é assim que funciona com os <strong>parlamentares</strong> — um deputado ou senador pode se licenciar para assumir, por exemplo, um ministério sem perder o mandato (CF, art. 56). A FGV aposta que você vai estender essa lógica do Legislativo ao chefe do Executivo. 🧠 <strong>Fixa assim:</strong> governador <strong>não</strong> tem essa “licença com volta” para ocupar cargo na administração — aceitou o cargo, perdeu o mandato. Sem meio-termo.",
  noticia: {
    titulo: "📰 Tá rolando: saiu o calendário do 47º Exame",
    texto:
      "A FGV publicou o edital do <strong>47º Exame de Ordem</strong>. A <strong>1ª fase</strong> (prova objetiva) será em <strong>6 de setembro de 2026</strong> e a <strong>2ª fase</strong> em <strong>18 de outubro</strong>. O relógio começou a correr — e quem organiza os estudos desde já larga na frente. ⏰",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "A Constituição de 1988 ganhou o apelido de <strong>“Constituição Cidadã”</strong> na voz de Ulysses Guimarães, presidente da Assembleia Nacional Constituinte, no discurso de promulgação em 5 de outubro de 1988. O apelido pegou pelo enorme rol de direitos e garantias fundamentais que ela inaugurou — justamente o terreno onde a FGV mais arma pegadinhas. 😉",
  },
  dica: "Constitucional é a matéria que mais paga em pontos por hora estudada — cai muito e a base é decorável. Reserve 20 minutos hoje só pra vedações e perda de mandato. É tema recorrente.",
  examDays: 90,
}

// ── Edição #2 (dados reais do banco: Direito Penal, 13% de acerto) ────────────
export const EDICAO_2: NewsletterEdicao = {
  numero: 2,
  subject: "☕ Café com OAB #2 — a pegadinha de Penal que só 13% acertaram",
  preheader: "Lei nova reduz a pena, depois é revogada. O réu ainda tem direito? 87% erraram.",
  intro: [
    "As inscrições do <strong>47º Exame</strong> fecharam no dia 8 — acabou o “depois eu resolvo”. De hoje até a 1ª fase são <strong>82 dias</strong>. É a reta em que organização vence esforço solto.",
    "E pra começar a semana acordado, trouxe a armadilha de <strong>Direito Penal</strong> que derrubou quase todo mundo que treinou na plataforma: a da <em>“lei nova que reduz a pena… e depois é revogada”</em>. Parece pegadinha de prova porque é. 🧠",
  ],
  termometro:
    "🔴 <strong>Direito Penal — 13% de acerto.</strong> A questão de retroatividade da lei penal mais benéfica derrubou quase todo mundo que a respondeu essa semana. Só 1 em cada 8 acertou.",
  questao: {
    fonte: "FGV · Exame de Ordem XLII/2024 · só 13% acertaram",
    enunciado:
      "Joelerson, foragido, com longa lista de antecedentes criminais, foi condenado ao cumprimento de uma pena privativa de liberdade de 24 anos de reclusão, mínima prevista para o delito que cometeu (extorsão mediante sequestro seguida de morte, Art. 159, § 3º, do Código Penal). No dia seguinte ao trânsito em julgado da condenação, entrou em vigor a Lei A, que reduziu a pena mínima para o delito referido, fixando-a em 20 (vinte) anos de reclusão. Após intensa reação midiática, a Lei B revogou a Lei A, restabelecendo o patamar sancionatório mínimo anteriormente previsto. No dia seguinte à entrada em vigor da Lei B, Joelerson foi capturado e iniciou o cumprimento da pena. Diante dessa situação hipotética, assinale a afirmativa correta.",
    alternativas: [
      { letra: "A", texto: "Joelerson somente faria jus à redução da pena se a execução da condenação fosse iniciada antes da entrada em vigor da Lei A." },
      { letra: "B", texto: "Joelerson somente faria jus à redução da pena se a execução da condenação fosse iniciada antes da entrada em vigor da Lei B." },
      { letra: "C", texto: "Joelerson faz jus à redução da pena, independentemente do trânsito em julgado da sentença condenatória e da entrada em vigor da Lei B." },
      { letra: "D", texto: "Joelerson não faz jus à redução da pena, pois ambas as leis citadas entraram em vigor após o trânsito em julgado da sentença condenatória." },
    ],
    gabarito: "C",
    comentario:
      "A lei penal mais benéfica retroage para alcançar fatos anteriores — inclusive depois do trânsito em julgado (CF, art. 5º, XL; CP, art. 2º, parágrafo único). A Lei A reduziu a pena mínima e, mesmo tendo sido revogada pela Lei B, é a chamada lei intermediária mais benéfica: aplica-se a lei mais favorável que existiu no caminho, ainda que já não esteja em vigor. Por isso Joelerson faz jus à redução, independentemente do trânsito em julgado e da entrada em vigor da Lei B.",
  },
  pegadinha:
    "A maioria marcou <strong>D</strong>, convencida de que, com a sentença já transitada em julgado, “lei nova não mexe mais”. Erro clássico: a lei penal mais benéfica retroage <strong>sempre</strong> — até depois da coisa julgada (CF, art. 5º, XL; CP, art. 2º, parágrafo único). E tem uma segunda camada que a FGV adora: a Lei A vigorou por pouco tempo e foi revogada, mas é uma <strong>lei intermediária mais benéfica</strong> — e se aplica a lei mais favorável que existiu no caminho, ainda que já “morta”. 🧠 <strong>Fixa assim:</strong> entre leis penais no tempo, vence sempre a mais benéfica — mesmo que ela tenha durado um dia.",
  noticia: {
    titulo: "📰 Tá rolando: inscrições do 47 encerradas, agora é reta de preparação",
    texto:
      "Acabou o prazo de inscrição do <strong>47º Exame de Ordem</strong> (1º a 8 de junho). Agora é só estudo: os <strong>locais de prova</strong> da 1ª fase saem em <strong>31 de agosto</strong> e a prova objetiva é em <strong>6 de setembro de 2026</strong>. Quem transformar esses ~80 dias em rotina, e não em maratona de véspera, chega na frente. ⏰",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "O <strong>Código Penal</strong> que você estuda hoje é o <strong>Decreto-Lei nº 2.848, de 1940</strong> — está em vigor há mais de <strong>80 anos</strong>, bem antes da Constituição de 1988. Ele já foi remendado dezenas de vezes (a Parte Geral inteira foi reescrita em 1984), mas a espinha dorsal é a mesma desde a era Vargas. Por isso princípios como o da retroatividade da lei mais benéfica são tão cobrados: eles costuram um código antigo às mudanças que não param de chegar. 😉",
  },
  dica: "Lei penal no tempo cai em quase todo exame e a regra é decorável: lei mais benéfica sempre retroage, lei mais severa nunca. Reserve 15 minutos hoje pro art. 2º do Código Penal e o art. 5º, XL, da Constituição — é ponto fácil que muita gente entrega de bobeira.",
  examDays: 82,
}

// ── Edição #3 (dados reais do banco: Ética Profissional, 39% de acerto) ───────
export const EDICAO_3: NewsletterEdicao = {
  numero: 3,
  subject: "☕ Café com OAB #3 — a pegadinha de Ética que 6 em cada 10 erram",
  preheader: "O advogado responde sempre junto com o cliente na lide temerária? Cuidado com o “sempre”.",
  intro: [
    "Inscrição encerrada, choro nenhum: agora é estudo puro. Da sua mesa até a 1ª fase são <strong>75 dias</strong> — a prova objetiva é <strong>6 de setembro</strong>. É a reta em que constância vence intensidade: quem faz 1h todo dia chega na frente de quem vira a noite na véspera.",
    "E pra começar a semana acordado, a matéria que parece a mais tranquila e é onde a galera mais se entrega: <strong>Ética e Estatuto da OAB</strong>. Na plataforma, só 39% acertam — <strong>6 em cada 10 erram</strong>. A pegadinha de hoje é a clássica da <em>lide temerária</em>: o advogado responde junto com o cliente? Depende. ⚖️",
  ],
  termometro:
    "🔴 <strong>Ética Profissional — 39% de acerto na plataforma.</strong> 6 em cada 10 candidatos erram. É uma das matérias de maior peso na 1ª fase e, ainda assim, a que mais escorrega — porque quase todo mundo acha que “já sabe”.",
  questao: {
    fonte: "FGV · Exame de Ordem XLII/2024 · Ética e Estatuto da OAB",
    enunciado:
      "O advogado Antônio Carlos ajuizou, em favor de sua cliente Celina, lide manifestamente temerária em face de João. A esse respeito, à luz do Estatuto da Advocacia e da OAB, assinale a afirmativa correta.",
    alternativas: [
      { letra: "A", texto: "A responsabilidade de Antônio Carlos e Celina será solidária, independentemente do intuito de lesar João, parte contrária." },
      { letra: "B", texto: "Não há responsabilidade solidária entre Celina e Antônio Carlos se comprovado que não estavam coligados nos seus intuitos." },
      { letra: "C", texto: "Celina poderá ser responsabilizada se comprovada a violação do dever de cuidado, ao constar como parte autora no processo, ainda que não esteja coligada com seu advogado." },
      { letra: "D", texto: "Caso comprovado que Celina não sabia do conteúdo temerário da lide, Antônio Carlos não poderá ser civilmente responsável de forma isolada, porque a responsabilização do advogado exige participação dolosa de Celina." },
    ],
    gabarito: "B",
    comentario:
      "Em regra, o advogado responde pelos atos que praticar com dolo ou culpa no exercício profissional (Estatuto, art. 32). Mas, na lide temerária, a responsabilidade solidária com o cliente só nasce se ficar provado que os dois estavam coligados para lesar a parte contrária (art. 32, parágrafo único). Sem esse conluio, não há solidariedade — por isso a alternativa B está correta.",
  },
  pegadinha:
    "A maioria marca <strong>A</strong>, achando que o advogado que entra com uma lide temerária responde <em>automaticamente</em> junto com o cliente. Erro: a lei exige que os dois estejam <strong>coligados para lesar</strong> a parte contrária — é o intuito comum que gera a solidariedade, não o simples fato de a ação ser temerária (Estatuto, art. 32, parágrafo único). 🧠 <strong>Fixa assim:</strong> lide temerária só gruda no advogado se houver <strong>conluio</strong> com o cliente. Sem combinação pra prejudicar o outro lado, cada um responde por si.",
  noticia: {
    titulo: "📰 Tá rolando: a reta final do 47 começou",
    texto:
      "Com as inscrições encerradas, o <strong>47º Exame de Ordem</strong> entra na fase de estudo puro. Faltam <strong>75 dias</strong> pra 1ª fase (<strong>6 de setembro</strong>). Próximos marcos do calendário: o <strong>resultado preliminar da isenção</strong> da taxa sai em <strong>6 de julho</strong> e o <strong>pagamento da inscrição</strong> vai até <strong>31 de julho</strong>. Anota aí pra não perder prazo. ⏰",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "O <strong>Exame de Ordem</strong> que você vai encarar tem aval do Supremo: em 2011, o STF declarou a <strong>constitucionalidade</strong> da exigência do exame para o exercício da advocacia (RE 603.583, em repercussão geral). Ou seja, não é capricho da OAB — é requisito legal validado pela mais alta corte do país. Bola pra frente. 💪",
  },
  dica: "Ética e Estatuto da OAB é peso alto na 1ª fase e das matérias mais decoráveis — o melhor custo-benefício por hora estudada. Reserve 15 minutos hoje pra responsabilidade do advogado (art. 32 do Estatuto) e honorários: é tema que cai praticamente todo exame.",
  examDays: 75,
}

// ── Edição #4 (dados reais do banco: Processo Penal, 29% de acerto) ───────────
export const EDICAO_4: NewsletterEdicao = {
  numero: 4,
  subject: "☕ Café com OAB #4 — a pegadinha de Processo Penal que 7 em cada 10 erram",
  preheader: "O Tribunal concedeu o habeas corpus por um motivo que o advogado nem tinha pedido. Pode fazer isso?",
  intro: [
    "Julho chegou e já traz o primeiro marco da reta: <strong>no dia 6 sai o resultado preliminar da isenção</strong> da taxa do 47º Exame, e quem vai pagar tem até <strong>31 de julho</strong> pra quitar o boleto e garantir a vaga. Prazo perdido não volta — anota aí. ⏰",
    "E a matéria de hoje é a que mais tem derrubado quem treina na plataforma: <strong>Processo Penal</strong>. Só 29% acertam — <strong>7 em cada 10 erram</strong>. A pegadinha da vez é de <em>habeas corpus</em>: o Tribunal pode conceder a ordem por um fundamento que o advogado nem chegou a pedir? A resposta engana muita gente boa. ⚖️",
  ],
  termometro:
    "🔴 <strong>Processo Penal — 29% de acerto na plataforma.</strong> A matéria que mais derruba entre os treinos: 7 em cada 10 erram. É onde a FGV mais cobra detalhe fino — prazo, competência, nulidade — e onde se separa quem decorou de quem entendeu.",
  questao: {
    fonte: "FGV · Exame de Ordem XLII/2024 · das questões de Processo Penal que mais derrubam na plataforma",
    enunciado:
      "Amanda impetra habeas corpus em favor de Telma, que foi presa preventivamente por decisão do Juiz de Primeiro Grau, sendo acusada da prática de crime hediondo. O habeas corpus foi impetrado com o argumento de excesso de prazo. O Tribunal concedeu a ordem de habeas corpus de ofício, fundamentado na incompetência do juiz que decretou a prisão. Sobre a hipótese narrada, assinale a afirmativa correta.",
    alternativas: [
      { letra: "A", texto: "O Tribunal equivocou-se, uma vez que a incompetência do julgador não é fundamento para a concessão de habeas corpus." },
      { letra: "B", texto: "O Tribunal agiu de modo correto, uma vez que é possível a concessão de habeas corpus de ofício sempre que houver constrangimento ilegal." },
      { letra: "C", texto: "O Tribunal agiu de modo correto, pois a incompetência do Juízo é o único fundamento que admite a concessão da ordem de habeas corpus de ofício." },
      { letra: "D", texto: "O Tribunal equivocou-se, pois fica vinculado aos argumentos apontados pelo impetrante do habeas corpus, sendo inadmissível a concessão de habeas corpus de ofício." },
    ],
    gabarito: "B",
    comentario:
      "O habeas corpus é a garantia contra qualquer coação ilegal à liberdade — e o juiz ou tribunal pode concedê-lo <strong>de ofício</strong> sempre que enxergar constrangimento ilegal, ainda que por fundamento diferente do que se pediu (CPP, art. 654, § 2º). Aqui o impetrante alegou excesso de prazo, mas o Tribunal identificou algo mais grave — a incompetência de quem decretou a prisão (CPP, art. 648, III) — e concedeu a ordem. Podia: no HC não vale a “adstrição” dos recursos comuns; o que importa é fazer cessar a ilegalidade.",
  },
  pegadinha:
    "A cilada mora na letra <strong>D</strong>: parece lógico que o Tribunal só possa decidir <em>dentro</em> do que o advogado pediu. É assim nos recursos comuns — vale o <em>tantum devolutum quantum appellatum</em> (o tribunal só julga o que lhe foi devolvido). Mas <strong>habeas corpus não é recurso, é garantia</strong>: o juiz concede de ofício e não fica preso aos fundamentos do impetrante (CPP, art. 654, § 2º). E cuidado com a letra C, que enfia um <em>“único fundamento”</em> — a incompetência é <strong>uma</strong> das hipóteses de coação ilegal (art. 648), longe de ser a única. 🧠 <strong>Fixa assim:</strong> no HC, havendo ilegalidade, o tribunal corrige — pedida ou não.",
  noticia: {
    titulo: "📰 Tá rolando: julho é mês de prazo no 47º Exame",
    texto:
      "Começou a maratona de datas do <strong>47º Exame de Ordem</strong>. No dia <strong>6 de julho</strong> sai o <strong>resultado preliminar da isenção</strong> da taxa; o <strong>definitivo</strong> vem em <strong>29 de julho</strong>. Quem vai pagar tem até <strong>31 de julho</strong> pra quitar o boleto da inscrição. Depois é estudo puro até os <strong>locais de prova</strong> saírem, em <strong>31 de agosto</strong> — a 1ª fase é em <strong>6 de setembro</strong>. ⏰",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "O <strong>habeas corpus</strong> é o único instrumento do processo penal que <strong>qualquer pessoa</strong> pode impetrar — sem ser advogado e sem procuração (CPP, art. 654). Foi o que a Amanda da questão fez: pediu a ordem em favor de outra pessoa. Um parente, um amigo, o próprio preso ou o Ministério Público podem impetrar; e o juiz, como você viu, pode concedê-lo de ofício. É o remédio mais democrático do processo penal. 💪",
  },
  dica: "Processo Penal cai muito e vive de detalhe: prazo, competência, nulidade e — campeão de recorrência — o habeas corpus. Reserve 15 minutos hoje pras hipóteses de coação ilegal (CPP, art. 648) e pra quem pode impetrar e conceder o HC (art. 654). É base enxuta que rende ponto fácil.",
  examDays: 67,
}

// ── Edição #5 (dados reais do banco: Direito Administrativo, 36% de acerto) ───
export const EDICAO_5: NewsletterEdicao = {
  numero: 5,
  subject: "☕ Café com OAB #5 — improbidade culposa: a pegadinha da lei que mudou",
  preheader:
    "A FGV cobra a Lei de Improbidade nova de quem estudou pela antiga. E atenção: o recurso da isenção do 47º é hoje.",
  intro: [
    "Semana de prazo curto: saiu ontem (6/7) o <strong>resultado preliminar da isenção</strong> da taxa do 47º Exame, no portal da FGV. Teve o pedido negado? O <strong>recurso é HOJE</strong>, terça (7/7), até 23h59 de Brasília. Depois disso, é boleto até 31 de julho. ⏰",
    "E a matéria de hoje é das que mais derrubam quem treina na plataforma: <strong>Direito Administrativo</strong> — só 36% acertam, <strong>quase 2 em cada 3 erram</strong>. A pegadinha da vez é cruel de propósito: a FGV cobra a <em>Lei de Improbidade reformada</em> apostando que você estudou pela redação antiga. Quem decorou o resumo de 2020 marca a errada com toda a confiança do mundo. ⚖️",
  ],
  termometro:
    "🔴 <strong>Direito Administrativo — 36% de acerto na plataforma.</strong> Quase 2 em cada 3 erram. É a matéria em que a lei seca mais mudou nos últimos anos — improbidade reformada (Lei 14.230/2021), licitações novas (Lei 14.133/2021) — e onde material desatualizado custa mais caro.",
  questao: {
    fonte: "FGV · Exame de Ordem XLIII/2024 · das questões de Administrativo que mais derrubam na plataforma",
    enunciado:
      "Januário, ex-prefeito do Município Imaginário, teve conhecimento de um inquérito civil que tem por objeto avaliar condutas praticadas no exercício de seu mandato que se enquadram como atos de improbidade e que causaram prejuízo ao erário. Em razão disso, ele procurou você, na qualidade de advogada(o), para definir uma estratégia de defesa, destacando que tem provas de que atuou de forma culposa. Considerando o fato de a conduta ter sido culposa, à luz do disposto na Lei nº 8.429/1992, com a redação conferida pela Lei nº 14.230/2021, assinale a opção que apresenta, corretamente, a orientação jurídica prestada.",
    alternativas: [
      { letra: "A", texto: "O fato é determinante para a estratégia de defesa, na medida em que os atos de improbidade não mais podem ser caracterizados na modalidade culposa." },
      { letra: "B", texto: "O fato é importante para a estratégia de defesa, para fins de redução da pena, pois os atos de improbidade que ocasionam prejuízo ao erário admitem a modalidade culposa." },
      { letra: "C", texto: "O fato é desinfluente para a respectiva estratégia de defesa, em um primeiro momento, pois os atos de improbidade admitem tanto a modalidade culposa quanto a dolosa." },
      { letra: "D", texto: "O fato não tem muita relevância para a estratégia de defesa, na medida em que a responsabilização por improbidade administrativa é objetiva." },
    ],
    gabarito: "A",
    comentario:
      "A Lei 14.230/2021 reescreveu a Lei de Improbidade (Lei 8.429/92): agora <strong>todo ato de improbidade exige dolo</strong> — a vontade livre e consciente de alcançar o resultado ilícito (art. 1º, §§ 1º a 3º). A modalidade culposa, que existia para os atos que causam prejuízo ao erário, foi extinta. Se Januário tem provas de que agiu apenas com culpa, a conduta não configura mais improbidade — e o STF confirmou que a extinção vale inclusive para fatos anteriores ainda sem condenação definitiva (Tema 1.199). Determinante para a defesa.",
  },
  pegadinha:
    "A cilada da letra <strong>B</strong> é que ela já foi verdade: até 2021, o art. 10 da Lei 8.429/92 admitia improbidade <strong>culposa</strong> nos atos que causam prejuízo ao erário — quem decorou isso marca B sem piscar. A Lei 14.230/2021 mudou o jogo: improbidade agora é <strong>só dolosa</strong>, em todas as modalidades (enriquecimento ilícito, prejuízo ao erário, violação de princípios). E a letra D erra por outro clássico: responsabilidade por improbidade nunca foi objetiva. 🧠 <strong>Fixa assim:</strong> improbidade sem dolo não é improbidade — o dano culposo pode ser cobrado por outras vias, mas não pelas sanções da Lei de Improbidade.",
  noticia: {
    titulo: "📰 Tá rolando: recurso da isenção é hoje; Edital Complementar vem dia 24",
    texto:
      "O <strong>resultado preliminar da isenção</strong> da taxa do 47º Exame saiu em <strong>6 de julho</strong>, no portal da FGV. Quem foi indeferido pode <strong>recorrer só hoje, 7 de julho</strong> (até 23h59, horário de Brasília). O resultado <strong>definitivo</strong> sai em <strong>29 de julho</strong> e, sem isenção, o boleto (R$ 350) vence em <strong>31 de julho</strong>. Nos próximos marcos: <strong>Edital Complementar em 24 de julho</strong>, locais de prova em <strong>31 de agosto</strong> e 1ª fase em <strong>6 de setembro</strong>. ⏰",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "<strong>Improbidade administrativa não é crime.</strong> A ação de improbidade é <strong>cível</strong>: as sanções são perda da função pública, suspensão dos direitos políticos, multa e proibição de contratar com o poder público — “sem prejuízo da ação penal cabível”, como diz a própria Constituição (art. 37, § 4º). Ou seja: o mesmo fato pode gerar ação de improbidade E processo criminal, em trilhos separados. É por isso que ninguém “vai preso por improbidade” — mas pode perder o cargo e os direitos políticos. 😉",
  },
  dica: "Administrativo é a matéria em que resumo velho mais derruba: improbidade (Lei 14.230/2021) e licitações (Lei 14.133/2021) mudaram de corpo inteiro. Reserve 15 minutos hoje pro art. 1º, §§ 1º a 3º, da Lei 8.429/92 na redação nova — e desconfie de qualquer material anterior a 2021.",
  examDays: 61,
}

// ── Edição #6 (dados reais do banco: Direito Ambiental, 38% de acerto) ────────
export const EDICAO_6: NewsletterEdicao = {
  numero: 6,
  subject: "☕ Café com OAB #6 — EIA × EIV: a pegadinha de Ambiental que ninguém acertou",
  preheader:
    "O estudo municipal dispensa o EIA? Ninguém acertou essa na plataforma. E o Edital Complementar do 47º sai dia 24.",
  intro: [
    "Semana de calendário cheio: o <strong>Edital Complementar do 47º Exame</strong> — que regula o reaproveitamento da 1ª fase pra quem passou na objetiva do 46 — sai dia <strong>24 de julho</strong>. Quem fez a 2ª fase do 46 também tem data: o <strong>padrão de respostas definitivo sai hoje</strong>, terça (14/7), com recursos de <strong>15 a 17</strong>. E o boleto do 47 vence <strong>31 de julho</strong> — prazo perdido não volta. ⏰",
    "A matéria de hoje é a que mais derruba entre as que ainda não passaram por aqui: <strong>Direito Ambiental</strong> — só 38% acertam, <strong>6 em cada 10 erram</strong>. A pegadinha da vez é a sopa de letrinhas favorita da FGV: o empreendimento precisa de <em>EIA</em>, mas a lei municipal exige <em>EIV</em>… um estudo dispensa o outro? Na plataforma, <strong>ninguém acertou</strong> essa. ⚖️",
  ],
  termometro:
    "🔴 <strong>Direito Ambiental — 38% de acerto na plataforma.</strong> 6 em cada 10 erram. É a matéria das siglas — EIA, EIV, RIMA, APP, LC 140 — e a FGV cobra exatamente a fronteira entre elas: quem licencia o quê, qual estudo serve pra quê e quando um NÃO substitui o outro.",
  questao: {
    fonte: "FGV · Exame de Ordem XLIV/2024 · a questão de Ambiental que ninguém acertou na plataforma",
    enunciado:
      "A sociedade empresária Empreendedorix deseja construir um grande shopping center em terreno situado na área urbana do Município Delta, que contribuirá para incrementar o comércio na localidade, mas surtirá efeitos na qualidade de vida da população e no meio ambiente do entorno, razão pela qual a atividade se enquadra entre aquelas para as quais é necessária a elaboração de Estudo de Impacto Ambiental (EIA). Ocorre que o Município Delta tem legislação local que define que tal empreendimento privado depende de elaboração de Estudo Prévio de Impacto de Vizinhança (EIV), para obter as licenças ou autorizações de construção, ampliação ou funcionamento a cargo do Poder Público local. Em razão disso, os representantes da sociedade empresária Empreendedorix procuram você, como advogado(a), para esclarecer as peculiaridades do instrumento previsto na referida legislação municipal. Considerando os fatos narrados, assinale a afirmativa correta.",
    alternativas: [
      { letra: "A", texto: "O EIV, diferentemente do EIA, não pode ser enquadrado como instrumento da Política Nacional do Meio Ambiente." },
      { letra: "B", texto: "A realização do EIV não substitui a elaboração e a aprovação do EIA, requeridas nos termos da legislação ambiental." },
      { letra: "C", texto: "O EIV será executado de forma a contemplar seus efeitos positivos, mas não precisa apontar os efeitos negativos do empreendimento, diante de seus objetivos legítimos." },
      { letra: "D", texto: "Independentemente de previsão na lei municipal, o EIV seria necessário, considerando o grande empreendimento a ser realizado pela sociedade Empreendedorix." },
    ],
    gabarito: "B",
    comentario:
      "O Estatuto da Cidade é expresso: <strong>a elaboração do EIV não substitui o EIA</strong> (Lei 10.257/2001, art. 38). São estudos de trilhos diferentes — o <strong>EIV</strong> olha a vizinhança (adensamento populacional, tráfego, valorização imobiliária, paisagem urbana; art. 37), enquanto o <strong>EIA</strong> olha a degradação ambiental significativa e tem assento na própria Constituição (art. 225, § 1º, IV). Um shopping desse porte pode precisar dos <strong>dois, cumulativamente</strong>: o EIV pra licença urbanística municipal e o EIA pro licenciamento ambiental.",
  },
  pegadinha:
    "A letra <strong>D</strong> seduz pelo instinto protetor: “empreendimento grande → EIV obrigatório, com ou sem lei”. Errado — o EIV é criatura da lei municipal: é a <strong>lei do Município</strong> que define quais empreendimentos dependem dele (Estatuto da Cidade, art. 36). Sem previsão local, não há EIV exigível. E a letra <strong>A</strong> derruba até os finalistas: o EIV nasce no Estatuto da Cidade, mas cabe no gênero <em>“avaliação de impactos ambientais”</em>, que é instrumento da Política Nacional do Meio Ambiente (Lei 6.938/81, art. 9º, III) — dizer que ele “não pode ser enquadrado” é falso. 🧠 <strong>Fixa assim:</strong> EIV e EIA <strong>não se substituem</strong> (art. 38) — cada um no seu trilho, e o empreendimento pode ter que apresentar os dois.",
  noticia: {
    titulo: "📰 Tá rolando: Edital Complementar dia 24 e semana decisiva pro 46",
    texto:
      "O cronograma oficial da OAB confirma: o <strong>Edital Complementar</strong> do 47º Exame — reaproveitamento da 1ª fase pra quem passou na objetiva do 46 — sai em <strong>24 de julho</strong>, com inscrições de <strong>31/7 a 7/8</strong>. Pra quem fez a 2ª fase do 46: o <strong>padrão de respostas definitivo</strong> sai <strong>hoje (14/7)</strong>, recursos de <strong>15 a 17/7</strong> e <strong>resultado final em 29/7</strong> — mesmo dia do resultado definitivo da isenção do 47. E atenção: o <strong>boleto de inscrição (R$ 350) vence 31 de julho</strong>. Depois disso, locais de prova em <strong>31/8</strong> e 1ª fase em <strong>6/9</strong>. ⏰",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "A Constituição de 1988 foi a <strong>primeira da história do Brasil</strong> a dedicar um capítulo inteiro ao meio ambiente — daí o apelido de <strong>“Constituição Verde”</strong>. O art. 225 declarou o meio ambiente equilibrado <em>“bem de uso comum do povo”</em> e, no § 1º, IV, constitucionalizou o <strong>EIA</strong>: estudo prévio de impacto ambiental, exigível para obra ou atividade potencialmente causadora de <strong>significativa</strong> degradação. Ou seja: o EIA da questão de hoje não é detalhe de lei ordinária — é mandamento constitucional. 😉",
  },
  dica: "Ambiental vive de fronteira entre siglas: EIA × EIV × RIMA e a LC 140/2011 (quem licencia o quê). Reserve 15 minutos hoje pros arts. 36 a 38 do Estatuto da Cidade e pro art. 225, § 1º, IV, da Constituição — essa dupla resolve boa parte das questões de estudo de impacto.",
  examDays: 54,
}

// ── Edição #7 (dados reais do banco: Processo Civil, 37% de acerto) ───────────
export const EDICAO_7: NewsletterEdicao = {
  numero: 7,
  subject: "☕ Café com OAB #7 — O \"recurso\" que a Fazenda ganha sem pedir",
  preheader:
    "Só 1 em cada 4 acertou essa de remessa necessária na plataforma. E os recursos da 2ª fase do 46 já fecharam — resultado final sai dia 29.",
  intro: [
    "Semana de transição no calendário: os recursos contra o padrão de respostas da <strong>2ª fase do 46º Exame</strong> fecharam <strong>sexta (17/7)</strong> — agora é aguardar o <strong>resultado final, em 29 de julho</strong>. Enquanto isso, o <strong>Edital Complementar do 47º</strong> (reaproveitamento da 1ª fase pra quem passou na objetiva do 46) sai <strong>quinta (24/7)</strong>, com inscrições de 31/7 a 7/8. E o boleto do 47 (R$ 350) vence <strong>31 de julho</strong> — sem prorrogação. ⏰",
    "A matéria de hoje é <strong>Processo Civil</strong> — 37% de acerto na plataforma, quase <strong>2 em cada 3 erram</strong>. E tem uma questão específica que só <strong>1 em cada 4</strong> acertou: a diferença entre um recurso de verdade e a <em>remessa necessária</em> — aquele reexame que o Tribunal faz de ofício quando a Fazenda Pública perde, mesmo que ela não recorra de nada. ⚖️",
  ],
  termometro:
    "🔴 <strong>Processo Civil — 37% de acerto na plataforma.</strong> Quase 2 em cada 3 erram. A matéria concentra os institutos que mais confundem quem estuda por resumo: prazos, natureza da decisão (interlocutória × sentença) e as exceções que a lei processual empilha em cima da regra geral.",
  questao: {
    fonte: "FGV · Exame de Ordem XLIII/2024 · a questão de Processo Civil que só 1 em cada 4 acertou na plataforma",
    enunciado:
      "Maria ajuizou ação em face da União, com pedido de condenação desta à entrega de remédios, por ser portadora de grave doença cardíaca. Após o regular processamento, o Juízo da Vara Federal competente proferiu sentença de procedência condenando a União a entregar o medicamento solicitado. A Fazenda Pública foi vencida e, na hipótese, foi aplicado pelo Juiz o instituto da remessa necessária, com o envio do processo ao Tribunal Regional Federal, embora a União não tenha apelado da sentença. Acerca da remessa necessária, segundo o ordenamento jurídico brasileiro, assinale a afirmativa correta.",
    alternativas: [
      { letra: "A", texto: "Aplica-se a remessa necessária quando a sentença estiver fundada em entendimento firmado em incidente de assunção de competência." },
      { letra: "B", texto: "Aplica-se a remessa necessária quando a condenação ou o proveito econômico obtido na causa for de valor certo e líquido inferior a mil salários mínimos para a União." },
      { letra: "C", texto: "Não se aplica a remessa necessária aos casos de competência de Juizados Especiais da Fazenda Pública, mas pode ser aplicada às sentenças de ações ajuizadas em Varas Federais." },
      { letra: "D", texto: "Como a União não interpôs o recurso de apelação no prazo legal, o Juiz não poderá ordenar a remessa do processo para o reexame necessário no Tribunal, independentemente do valor dos remédios." },
    ],
    gabarito: "C",
    comentario:
      "A remessa necessária (art. 496 do CPC) é <strong>condição de eficácia da sentença</strong>, não um recurso — o juiz manda o processo pro Tribunal de ofício sempre que a Fazenda Pública perde, <strong>haja ou não apelação da parte</strong>. A Lei 12.153/2009, no art. 11, exclui expressamente esse reexame nos Juizados Especiais da Fazenda Pública — mas ele continua valendo em pleno vigor nas Varas Federais comuns, como no caso de Maria. É exatamente isso que a letra C descreve.",
  },
  pegadinha:
    "A letra <strong>D</strong> é a armadilha mais comum: parece lógico achar que \"se a União não recorreu, o juiz não pode mandar o processo pro Tribunal sozinho\". Errado — a remessa necessária é <strong>automática e independe de apelação</strong>; ela existe justamente pros casos em que a Fazenda não recorre. A letra <strong>B</strong> inverte o critério do art. 496, § 3º: a remessa necessária <strong>não se aplica</strong> quando o valor é inferior a mil salários mínimos pra União (é dispensa, não obrigação) — o texto trocou \"dispensa\" por \"aplica-se\". E a letra <strong>A</strong> inverte o § 4º: quando a sentença segue entendimento de incidente de assunção de competência (ou súmula de tribunal superior), a remessa necessária <strong>é dispensada</strong>, não obrigatória. 🧠 <strong>Fixa assim:</strong> remessa necessária roda por conta própria — o recurso da parte é personagem secundário nessa história.",
  noticia: {
    titulo: "📰 Tá rolando: recursos da 2ª fase do 46 fecharam, resultado final sai dia 29",
    texto:
      "O cronograma oficial da OAB confirma: o <strong>padrão de respostas definitivo</strong> da 2ª fase do 46º Exame saiu dia 14/7 e o prazo de <strong>recursos (15 a 17/7) já se encerrou</strong> — agora é aguardar o <strong>resultado final em 29 de julho</strong>, mesmo dia do resultado definitivo da isenção do 47. Pra quem mira o 47º: o <strong>Edital Complementar</strong> (reaproveitamento da 1ª fase pra quem passou na objetiva do 46) sai <strong>quinta (24/7)</strong>, com inscrições de <strong>31/7 a 7/8</strong>. E o <strong>boleto de inscrição do 47 (R$ 350) vence 31 de julho</strong> — depois disso, sai do ar. ⏰",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "A remessa necessária é <strong>bem mais velha</strong> do que o CPC de 2015 — suas raízes estão nas <strong>Ordenações Filipinas de 1603</strong>, quando o instituto nasceu no processo penal português como proteção ao réu diante dos amplos poderes do juiz inquisidor. Só em <strong>1831</strong>, já no Brasil independente, uma lei (art. 90) estendeu a ideia ao processo civil — mas trocou o protegido: agora quem ganhava o reexame automático era a <strong>Fazenda Nacional</strong> sempre que perdia uma causa. Quase <strong>200 anos depois</strong>, a lógica de proteger o interesse público contra sentenças desfavoráveis à Fazenda continua de pé no art. 496 do CPC. 😉",
  },
  dica: "Processo Civil pune quem decora regra geral e esquece exceção. Reserve 15 minutos hoje pro art. 496, §§ 3º e 4º, do CPC (quando a remessa necessária é dispensada) e pro art. 11 da Lei 12.153/2009 (Juizados Especiais da Fazenda Pública) — essa dupla resolve a maioria das pegadinhas de remessa necessária.",
  examDays: 47,
}

// ── Edição #8 (dados reais do banco: Direito Internacional, 45% de acerto) ────
export const EDICAO_8: NewsletterEdicao = {
  numero: 8,
  subject: "☕ Café com OAB #8 — o refúgio \"não é só seu\": só 44% acertaram essa de Internacional",
  preheader:
    "O cliente foge por perseguição religiosa e quer trazer a esposa. Precisa de juiz pra isso? E a repescagem do 46 já saiu — custa R$ 175.",
  intro: [
    "O <strong>Edital Complementar do 47º Exame</strong> saiu na quinta (24/7): quem passou na objetiva do 46 mas não foi bem na 2ª fase (ou faltou, ou foi eliminado) pode pedir <strong>repescagem</strong> pagando uma taxa de <strong>R$ 175</strong> — inscrições de <strong>31/7 a 7/8</strong>. Enquanto isso, o <strong>resultado final da 2ª fase do 46</strong> sai depois de amanhã, quarta (29/7). E o alerta que não pode passar batido: o <strong>boleto do 47 (R$ 350) vence sexta, dia 31/7</strong> — restam só 3 dias. ⏰",
    "A matéria de hoje é <strong>Direito Internacional</strong> — 45% de acerto na plataforma, <strong>mais da metade erra</strong>. A pegadinha da vez mexe com um medo real de quem foge do próprio país: o refúgio protege só quem pediu, ou a família que veio junto também? Na plataforma, só <strong>44% acertaram</strong>. ⚖️",
  ],
  termometro:
    "🔴 <strong>Direito Internacional — 45% de acerto na plataforma.</strong> Mais da metade erra. É a matéria que mistura tratado internacional com lei interna — Convenção de 1951, Lei 9.474/97, nacionalidade, extradição — e a FGV adora testar se você sabe onde uma completa a outra.",
  questao: {
    fonte: "FGV · Exame de Ordem XXXIX/2023 · só 44% acertaram na plataforma",
    enunciado:
      "Você atua, como advogado(a), em um caso em que seu cliente é um estrangeiro indocumentado que vive no Brasil. Isso ocorreu porque ele teve de fugir às pressas do país de origem, porque estava sendo perseguido por motivos religiosos. Ele gostaria de permanecer no Brasil e trazer a esposa. Assim, com base no que dispõe a Lei nº 9.474/97 que trata da implementação do Estatuto dos Refugiados no Brasil, assinale a afirmativa correta.",
    alternativas: [
      { letra: "A", texto: "A perseguição por motivos religiosos não faz parte dos tipos de perseguição abrangidos no conceito de refugiado e, assim, ele deve regularizar sua documentação de estrangeiro ou deixar o país." },
      { letra: "B", texto: "A perseguição por motivos religiosos se enquadra no conceito de refugiado e ele pode pedir refúgio no Brasil, mas o refúgio é ato personalíssimo e não se estende à sua esposa." },
      { letra: "C", texto: "A situação condiz com a possibilidade de reconhecimento da condição de refugiado e os efeitos dessa condição são extensivos à esposa." },
      { letra: "D", texto: "A perseguição religiosa é motivo para que o governo brasileiro o declare refugiado e a extensão dessa condição à esposa depende de decisão judicial e não administrativa." },
    ],
    gabarito: "C",
    comentario:
      "A Lei 9.474/97 é expressa: os efeitos da condição de refugiado <strong>se estendem ao cônjuge</strong>, aos ascendentes e descendentes, e aos demais membros do grupo familiar que dele dependam economicamente, desde que estejam em território nacional (art. 2º). A perseguição por motivo religioso está entre as hipóteses clássicas de refúgio (art. 1º, I, herdado da Convenção de 1951) — e o reconhecimento, uma vez concedido, não fica preso a quem fez o pedido: puxa a família junto, por força de lei, sem processo à parte pra cada dependente.",
  },
  pegadinha:
    "A letra <strong>B</strong> é a armadilha mais sedutora: soa lógico achar que o refúgio, ligado à história pessoal de quem fugiu, não passa pra mais ninguém — como se fosse parecido com o asilo político, mais individual. Errado: o <strong>art. 2º da Lei 9.474/97</strong> estende os efeitos ao cônjuge e a quem dependa economicamente do refugiado, automaticamente. A letra <strong>D</strong> inventa uma etapa que a lei não pede — não existe decisão judicial nesse trâmite, é ato do <strong>CONARE</strong>, órgão administrativo. E a letra <strong>A</strong> tropeça na base: perseguição religiosa está no rol clássico de motivos de refúgio desde a Convenção de 1951, incorporada pelo art. 1º, I. 🧠 <strong>Fixa assim:</strong> reconhecido o refúgio, a proteção sai andando com a família — cônjuge, ascendente, descendente e dependente econômico, no mesmo ato.",
  noticia: {
    titulo: "📰 Tá rolando: repescagem sai por R$ 175, resultado final da 2ª fase do 46 é quarta",
    texto:
      "O <strong>Edital Complementar</strong> do 47º Exame foi publicado <strong>quinta (24/7)</strong>: quem foi aprovado na 1ª fase do 46 mas não passou (ou faltou, ou foi eliminado) na 2ª pode pedir <strong>repescagem</strong> pagando uma taxa de <strong>R$ 175</strong>, com inscrições entre <strong>31/7 e 7/8</strong>. Enquanto isso, quem fez a 2ª fase do 46 aguarda o <strong>resultado final</strong>, previsto pra depois de amanhã, <strong>quarta (29/7)</strong>. E fica o alerta: o <strong>boleto de inscrição do 47º (R$ 350) vence sexta, 31 de julho</strong> — só resta essa semana pra quitar. ⏰",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "O Brasil foi o <strong>primeiro país do Cone Sul</strong> a ratificar a Convenção de 1951 sobre o Estatuto dos Refugiados, e a Lei 9.474/97 criou o <strong>CONARE</strong> — o comitê que decide os pedidos de refúgio no país. O mais curioso: por lei, o próprio <strong>ACNUR</strong> (a agência da ONU pra refugiados) tem assento fixo nas reuniões do CONARE, com <strong>direito a voz — mas sem voto</strong> (art. 14). A ONU senta à mesa de um órgão do governo brasileiro pra opinar sobre decisões que ela mesma ajudou a inspirar, mas quem decide, no fim, é o Brasil. 😉",
  },
  dica: "Internacional cai pouco mas rende ponto fácil pra quem sabe a estrutura: motivos de refúgio (art. 1º), efeitos que se estendem à família (art. 2º) e o papel do CONARE (art. 14) resolvem boa parte das questões da Lei 9.474/97. Reserve 15 minutos hoje nesses três artigos.",
  examDays: 40,
}

export const EDICAO_9: NewsletterEdicao = {
  numero: 9,
  subject: "☕ Café com OAB #9 — a alternativa que estava certa até 2021",
  preheader:
    "A FGV pôs no meio das opções um texto que a lei já tinha revogado. Quem estudou por material velho marcou. E a repescagem do 47 fecha sexta, 17h.",
  intro: [
    "Semana de prazo curto: as inscrições da <strong>repescagem do 47º Exame</strong> fecham <strong>sexta-feira (7/8), às 17h</strong> — taxa de R$ 175, só pelo portal da FGV. É pra quem passou na objetiva do 46 e não fechou a 2ª fase (ou faltou, ou foi eliminado). Depois das 17h de sexta não tem segunda chamada. ⏰",
    "E hoje faltam <strong>33 dias</strong> pra 1ª fase. A matéria da vez é <strong>Direito Empresarial</strong> — metade das pessoas erra na plataforma. A questão que escolhi tem uma armadilha que eu acho a mais cruel que a FGV usa: uma das alternativas reproduz, palavra por palavra, um trecho do Código Civil que <strong>foi revogado em 2021</strong>. Quem decorou por material desatualizado marca com confiança. ⚖️",
  ],
  termometro:
    "🟡 <strong>Direito Empresarial — 50% de acerto na plataforma.</strong> Metade erra. É a matéria em que a lei mais mudou nos últimos anos (Liberdade Econômica em 2019, Lei do Ambiente de Negócios em 2021), e é exatamente aí que mora o problema: muito material de estudo ainda ensina a redação antiga.",
  questao: {
    // Sem estatística da plataforma aqui de propósito: as respostas desta questão
    // foram corrigidas contra gabarito errado, então qualquer taxa seria falsa.
    fonte: "FGV · Exame de Ordem XLII/2024 · dificuldade média",
    enunciado:
      "F. Beltrão, G. Carneiro e S. Moreira decidiram constituir uma sociedade do tipo simples de prazo indeterminado, que entrou em atividade na data da assinatura do contrato, levado a registro na semana seguinte, no Registro Civil de Pessoas Jurídicas. Assinale a opção que indica a hipótese de dissolução de pleno direito dessa sociedade.",
    alternativas: [
      { letra: "A", texto: "A deliberação dos sócios, por maioria absoluta do capital." },
      { letra: "B", texto: "O esgotamento da exploração do objeto social ou verificada a sua inexequibilidade." },
      { letra: "C", texto: "O falecimento de qualquer dos sócios, independentemente de optarem pela dissolução." },
      { letra: "D", texto: "A existência de apenas um sócio, não reconstituída a pluralidade em até 180 (cento e oitenta) dias." },
    ],
    gabarito: "A",
    comentario:
      "A chave está em duas palavras do enunciado: <strong>“de pleno direito”</strong>. O Código Civil separa as coisas em dois artigos vizinhos — o <strong>art. 1.033</strong> lista o que dissolve a sociedade <em>automaticamente</em>, e o <strong>art. 1.034</strong> lista o que só dissolve <em>por decisão judicial</em>. A letra A é o art. 1.033, III: sociedade de prazo indeterminado se dissolve por deliberação dos sócios em maioria absoluta — e o enunciado faz questão de dizer que o prazo é indeterminado.",
  },
  pegadinha:
    "A letra <strong>D</strong> é a armadilha, e ela é diferente das outras: não é um raciocínio errado, é <strong>lei que não existe mais</strong>. Aquele texto era o art. 1.033, IV — a sociedade que ficasse com um sócio só tinha 180 dias pra recompor a pluralidade, senão dissolvia. A <strong>Lei nº 14.195/2021</strong> revogou esse inciso (e o parágrafo único junto). Desde então a limitada pode ser unipessoal <strong>pra sempre</strong>, sem prazo nenhum. Repare que a prova é de <strong>dezembro de 2024</strong>: a FGV colocou o texto revogado três anos depois da revogação, sabendo que muito resumo ainda traz a redação velha. A letra <strong>B</strong> é a segunda mais votada e o erro é sutil — “exaurimento do fim social ou sua inexequibilidade” existe mesmo, mas está no <strong>art. 1.034, II</strong>, que é dissolução <strong>judicial</strong>; alguém tem que ir a juízo pedir. E a letra <strong>C</strong> troca dissolução por outra coisa: morte de sócio gera <strong>resolução em relação àquele sócio</strong> (art. 1.028), a sociedade continua viva com os demais. 🧠 <strong>Fixa assim:</strong> 1.033 = morre sozinha · 1.034 = precisa de juiz · 1.028 = não morre, encolhe.",
  noticia: {
    titulo: "📰 Tá rolando: repescagem fecha sexta às 17h",
    texto:
      "As inscrições da <strong>repescagem do 47º Exame</strong> encerram <strong>nesta sexta-feira (7/8), às 17h</strong> (horário de Brasília), exclusivamente pelo portal da FGV, com taxa de <strong>R$ 175</strong>. Podem pedir o reaproveitamento da 1ª fase os aprovados na prova objetiva do 46º Exame que não foram aprovados na prático-profissional — inclusive quem faltou ou foi eliminado. Quem entrar pela repescagem faz direto a <strong>2ª fase, em 18 de outubro de 2026</strong>, das 13h às 18h. Para todo mundo mais, a <strong>1ª fase é em 6 de setembro</strong> — daqui a 33 dias. ⏰",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "A mesma Lei nº 14.195/2021 que revogou o prazo dos 180 dias também <strong>extinguiu a EIRELI</strong> — aquela empresa individual que exigia capital mínimo de 100 salários mínimos integralizados. E fez isso de um jeito raro no direito brasileiro: as EIRELIs que existiam foram <strong>transformadas automaticamente</strong> em sociedades limitadas unipessoais, <strong>sem ninguém precisar assinar nada</strong> nem alterar o ato constitutivo. Milhares de empresas trocaram de tipo societário dormindo. Se você ainda encontra “EIRELI” em questão de simulado, é sinal de que o material é de antes de agosto de 2021. 😉",
  },
  dica:
    "Empresarial rende ponto fácil pra quem sabe onde a lei mudou. Reserve 15 minutos hoje pra ler lado a lado os arts. 1.028, 1.033 e 1.034 do Código Civil — resolução, dissolução de pleno direito e dissolução judicial. Três artigos seguidos que a FGV adora embaralhar, e você já sai na frente de quem estudou por resumo velho.",
  examDays: 33,
}

// ── Edição #10 (dados reais do banco: Processo do Trabalho, 43% de acerto) ────
export const EDICAO_10: NewsletterEdicao = {
  numero: 10,
  subject: "☕ Café com OAB #10 — o reflexo do CPC que entrega a causa no fórum errado",
  preheader:
    "No processo civil, incompetência vai na contestação. Na CLT, quem faz isso já perdeu o prazo. E o calendário do 47 entrou em silêncio.",
  intro: [
    "O calendário do <strong>47º Exame</strong> entrou na parte silenciosa: as inscrições da repescagem fecharam <strong>sexta passada (7/8), às 17h</strong>, e a próxima data oficial só vem em <strong>31 de agosto</strong>, quando saem os locais de prova. São <strong>três semanas sem nenhum prazo</strong> — e é exatamente nesse vazio que a rotina de estudo costuma escorregar, porque não tem mais nada empurrando de fora. ⏰",
    "Faltam <strong>26 dias</strong>. A matéria de hoje ainda não tinha aparecido por aqui: <strong>Processo do Trabalho</strong>, com <strong>43% de acerto</strong> na plataforma — quase 6 em cada 10 erram. E a questão que escolhi é do <strong>XLV, o exame mais recente</strong>, com a armadilha que eu considero a mais cara dessa matéria: o reflexo de resolver na CLT o que você aprendeu no CPC. ⚖️",
  ],
  termometro:
    "🔴 <strong>Processo do Trabalho — 43% de acerto na plataforma.</strong> Quase 6 em cada 10 erram. É a matéria em que a CLT tem <strong>regra própria</strong> pra quase tudo que o CPC também trata — prazo, forma, momento — e a FGV cobra justamente onde as duas divergem.",
  questao: {
    // Sem estatística da plataforma nesta edição: Processo do Trabalho tem 23
    // respostas espalhadas por 21 questões (maior n = 2), então nenhuma taxa por
    // questão sustentaria a frase "a que mais derruba". Mesma decisão da #9.
    fonte: "FGV · Exame de Ordem XLV/2025 · dificuldade média",
    enunciado:
      "João Paulo trabalhou como vendedor em uma loja de calçados de 20/02/2022 a 30/01/2023, situada próxima de sua residência, no município de Duque de Caxias, RJ. Pela proximidade, menos de 50 m de distância, João Paulo ia a pé para o serviço e não optou por receber vale-transporte. Ocorre que, ao ser dispensado, ajuizou ação trabalhista reclamando a concessão do benefício, ação que seu advogado distribuiu para a 100ª Vara do Trabalho (VT) do Rio de Janeiro, que lhe designou uma audiência presencial. A loja está localizada em Duque de Caxias e você, advogado(a) da loja, tem seu escritório na mesma cidade. Sobre a competência territorial e a medida processual a ser adotada, assinale a afirmativa correta.",
    alternativas: [
      { letra: "A", texto: "A ação poderá transcorrer no Rio de Janeiro, tendo sido essa a opção do empregado, pelo que se prorrogou a competência." },
      { letra: "B", texto: "Deverá ser apresentada exceção de incompetência territorial em preliminar de contestação, podendo também ser suscitada oralmente no momento da audiência, antes da defesa." },
      { letra: "C", texto: "Deverá ser apresentada petição de exceção de incompetência territorial até cinco dias após o recebimento da notificação citatória, em peça autônoma e antes da audiência." },
      { letra: "D", texto: "Deverá ser apresentada exceção de incompetência territorial no ato da audiência em peça autônoma, mas junto com a apresentação da defesa, de modo a evitar eventual preclusão." },
    ],
    gabarito: "C",
    comentario:
      "A CLT tem regra própria e ela é bem específica (<strong>art. 800</strong>): a exceção de incompetência territorial vai em <strong>peça autônoma</strong>, no prazo de <strong>cinco dias contados da notificação</strong>, e <strong>antes da audiência</strong>. Protocolada, o processo é suspenso e a audiência não acontece até a exceção ser decidida. No caso, a competência era mesmo de Duque de Caxias — na Justiça do Trabalho a regra é o <strong>local da prestação de serviços</strong> (art. 651), não a escolha do reclamante.",
  },
  pegadinha:
    "A letra <strong>B</strong> é a mais marcada, e o motivo é bonito de ver: ela está <strong>certa — no processo civil</strong>. No CPC, a incompetência é alegada como <strong>preliminar de contestação</strong> (art. 64). Quem estudou Processo Civil primeiro — quase todo mundo — carrega esse reflexo pra prova de Trabalho e marca B sem desconfiar. Só que a CLT não faz assim: peça separada, cinco dias, antes da audiência. E tem uma <strong>segunda camada</strong>: aquele “podendo também ser suscitada oralmente na audiência”, no finalzinho da B, é como a exceção funcionava <strong>até 2017</strong> — a <strong>Reforma Trabalhista (Lei 13.467/2017)</strong> reescreveu o art. 800 justamente pra que o advogado não precisasse viajar até a comarca errada só pra dizer que ela é errada. Material anterior à Reforma ainda ensina a versão oral. A letra <strong>D</strong> acerta a peça autônoma e erra o momento (junto com a defesa, em audiência — tarde demais), e a <strong>A</strong> inverte a lógica: a competência até se prorroga, mas <strong>só se ninguém alegar no prazo</strong> — não porque o reclamante escolheu o fórum. 🧠 <strong>Fixa assim:</strong> CPC = dentro da contestação · CLT = peça separada, 5 dias, <strong>antes</strong> da audiência.",
  noticia: {
    titulo: "📰 Tá rolando: o calendário ficou em silêncio até 31 de agosto",
    texto:
      "As inscrições da <strong>repescagem do 47º Exame</strong> encerraram <strong>sexta (7/8), às 17h</strong>, e não reabrem. Atenção a um detalhe que confunde: quem se inscreveu tem até <strong>24 de setembro</strong> pra pagar o boleto de R$ 175 (e pode reimprimi-lo até lá), mas esse prazo maior <strong>não reabre a inscrição</strong> — quem não pediu o reaproveitamento até sexta ficou de fora, independentemente de boleto. A próxima data oficial é <strong>31 de agosto</strong>, quando os <strong>locais de prova</strong> saem em oab.fgv.br. Depois é a <strong>1ª fase, em 6 de setembro</strong>: 80 questões, das <strong>13h às 18h</strong>. Ou seja: três semanas sem nenhuma cobrança externa. Quem mantém o ritmo agora chega inteiro. ⏰",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "Na Justiça do Trabalho o trabalhador pode reclamar seus direitos <strong>pessoalmente, sem advogado e sem teto de valor</strong>: é o <em>jus postulandi</em> do <strong>art. 791 da CLT</strong>, herança da época em que ela nem fazia parte do Poder Judiciário — só entrou com a Constituição de 1946. (Nos Juizados Especiais Cíveis também dá, mas <strong>só até 20 salários mínimos</strong>.) O TST, porém, pôs limite: a <strong>Súmula 425</strong> restringe o <em>jus postulandi</em> às <strong>Varas do Trabalho e aos TRTs</strong> — não alcança ação rescisória, ação cautelar, mandado de segurança nem recurso de competência do próprio TST. Traduzindo: dá pra entrar sozinho, mas não dá pra subir sozinho. E veja a ironia da questão de hoje: a Justiça que dispensa o advogado na porta de entrada é a mesma que fulmina a competência de quem erra a forma da peça por cinco dias. 😉",
  },
  dica:
    "Processo do Trabalho rende ponto pra quem sabe onde a CLT diverge do CPC — e é uma lista curta. Reserve 15 minutos hoje pros arts. <strong>651</strong> (competência é o local da prestação de serviços) e <strong>800</strong> (exceção: 5 dias, peça autônoma, antes da audiência) da CLT. E confira a data do seu material: se ele mandar arguir a incompetência oralmente na audiência, é anterior à Reforma de 2017.",
  examDays: 26,
}

// ── Edição #11 (dados reais do banco: Direito do Trabalho, 48% de acerto) ─────
export const EDICAO_11: NewsletterEdicao = {
  numero: 11,
  subject: "☕ Café com OAB #11 — por que 7h às 13h15 não é jornada de 6h15",
  preheader:
    "A FGV desenhou os horários pra você somar errado. Faltam 19 dias — e os locais de prova saem no dia 31.",
  intro: [
    "Faltam <strong>19 dias</strong>, e o calendário volta a se mexer: em <strong>31 de agosto</strong> — daqui a 13 dias — saem os <strong>locais de prova</strong> da 1ª fase. A prova é <strong>domingo, 6 de setembro, das 13h às 18h</strong>, e tem um detalhe que quase ninguém lembra: o <strong>gabarito preliminar sai na mesma noite</strong>, até as 22h. ⏰",
    "A matéria de hoje é <strong>Direito do Trabalho</strong> — <strong>48% de acerto</strong> na plataforma, pouco mais da metade erra. Semana passada foi o <em>processo</em>; hoje é o <em>direito material</em>, e as duas juntas não são pouca coisa: nas duas provas mais recentes, <strong>Trabalho + Processo do Trabalho somaram 10 das 80 questões</strong> — o mesmo peso de Ética e Filosofia juntas. A questão que escolhi é do <strong>XLV, o exame mais recente</strong>, e é aritmética disfarçada de direito: quem soma errado marca a alternativa errada com toda a confiança do mundo. ⚖️",
  ],
  termometro:
    "🟡 <strong>Direito do Trabalho — 48% de acerto na plataforma.</strong> Pouco mais da metade erra. É a matéria que a <strong>Reforma de 2017</strong> reescreveu em bloco — e a FGV cobra exatamente nos pontos em que a regra nova contraria a súmula antiga, que segue circulando em resumo desatualizado.",
  questao: {
    // Sem estatística por questão nesta edição, pelo mesmo motivo das #9 e #10:
    // Direito do Trabalho tem 29 respostas espalhadas por 29 questões distintas
    // (maior n = 1), então nenhuma taxa por questão sustentaria "a que mais derruba"
    // — e é por isso que o título da seção também muda.
    titulo: "🎯 A questão da semana",
    fonte: "FGV · Exame de Ordem XLV/2025 · dificuldade média",
    enunciado:
      "Luana Moreira trabalha em uma sociedade empresária do setor de cosméticos das 7h às 13h15min e desfruta de 15 minutos de intervalo que ocorre das 10h às 10h15min, mas está pressionando sua chefia, aduzindo que teria direito a 1 hora de intervalo, no mínimo, razão pela qual pretende receber 1 hora como extraordinária, com repercussão nas demais parcelas salariais do contrato. A sociedade empresária consultou você, como advogado(a), para saber como agir. Sobre a hipótese apresentada, de acordo com a legislação trabalhista em vigor, assinale a afirmativa que, corretamente, apresenta a sua resposta.",
    alternativas: [
      { letra: "A", texto: "Luana deverá receber o restante do período do intervalo para inteirar 1 hora de forma indenizatória." },
      { letra: "B", texto: "Luana não tem direito ao pagamento do intervalo, considerando que a jornada não excede 6 horas e os 15 minutos são de intervalo." },
      { letra: "C", texto: "Luana deverá receber o valor correspondente a uma hora integral, com os devidos reflexos nas parcelas salariais do contrato de trabalho." },
      { letra: "D", texto: "Luana deverá receber a diferença de 45 minutos de forma indenizatória, com repercussão nas parcelas salariais do contrato de trabalho." },
    ],
    gabarito: "B",
    comentario:
      "Antes de qualquer artigo, a conta. Luana fica na empresa das <strong>7h às 13h15</strong> — <strong>6h15 de presença</strong>. Só que presença não é jornada: o <strong>art. 71, §2º, da CLT</strong> diz que <strong>os intervalos de descanso não são computados na duração do trabalho</strong>. Tirando os 15 minutos, a jornada é de <strong>6 horas exatas</strong>. E o <strong>§1º</strong> exige exatamente 15 minutos de intervalo quando o trabalho passa de 4h e <strong>não excede</strong> 6h — a 1 hora do <em>caput</em> só entra quando a jornada <strong>ultrapassa</strong> 6 horas. A empresa concedeu o que a lei manda: não há nada a pagar.",
  },
  pegadinha:
    "O desenho dos horários não é acaso: <strong>7h às 13h15</strong> foi escolhido pra dar <strong>6h15 na subtração ingênua</strong> e te empurrar pro <em>caput</em> (“passou de 6h, logo 1 hora de intervalo”). Quem cai nisso ainda precisa escolher entre três armadilhas, e a mais bonita é a <strong>C</strong>: ela está <strong>certa — na lei velha</strong>. Até 2017, a <strong>Súmula 437, I, do TST</strong> mandava pagar a <strong>hora inteira</strong>, com <strong>natureza salarial</strong> e reflexos, ainda que a supressão fosse de poucos minutos. A <strong>Reforma (Lei 13.467/2017)</strong> reescreveu o <strong>art. 71, §4º</strong>: paga-se <strong>apenas o período suprimido</strong>, com acréscimo de 50% e <strong>natureza indenizatória</strong> — sem reflexos. A súmula nunca foi formalmente revogada, e é por isso que ela continua aparecendo em material antigo; para os contratos posteriores a <strong>11/11/2017</strong>, quem vale é o §4º. A <strong>D</strong> é essa mesma armadilha meio consertada: acerta o “só o período suprimido” (45 minutos) e erra o resto — indenizatório <strong>não repercute</strong> nas parcelas salariais. E a <strong>A</strong> parte do mesmo erro de conta das outras duas. 🧠 <strong>Fixa assim:</strong> presença − intervalo = jornada · até 6h → 15 min · mais de 6h → 1h · e, quando falta intervalo, hoje se paga <strong>só o pedaço suprimido</strong>, indenizatório.",
  noticia: {
    titulo: "📰 Tá rolando: o calendário do fim, data por data",
    texto:
      "<strong>31 de agosto</strong>: saem os <strong>locais de prova</strong> da 1ª fase, na página do candidato em oab.fgv.br. <strong>6 de setembro</strong> (domingo): <strong>prova objetiva das 13h às 18h</strong>, 80 questões — e o <strong>gabarito preliminar até as 22h do mesmo dia</strong>. <strong>8 a 10 de setembro</strong>: prazo de <strong>recurso contra o gabarito</strong>. <strong>23 de setembro</strong> (data provável): <strong>gabarito definitivo</strong> e resultado preliminar. <strong>5 de outubro</strong>: resultado final da 1ª fase. E a <strong>2ª fase é em 18 de outubro</strong>. Vale pôr duas dessas no celular agora: a de <strong>31/8</strong>, pra conferir endereço e trajeto com calma, e a de <strong>8 a 10/9</strong> — recurso de gabarito tem prazo curto e não espera ninguém. ⏰",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "A CLT é milimétrica com o relógio, e tem uma regra que quase ninguém acredita ao ouvir pela primeira vez. O <strong>art. 58, §1º</strong> diz que variações de até <strong>5 minutos por marcação</strong> de ponto, no limite de <strong>10 minutos por dia</strong>, não contam como hora extra — é a tolerância que todo mundo conhece. A parte surpreendente está na <strong>Súmula 366 do TST</strong>: se esse limite for <strong>ultrapassado</strong>, não se paga só o excedente — conta como extra <strong>a totalidade do tempo</strong> que passar da jornada normal, e <strong>não importa o que a pessoa estava fazendo</strong> naquele tempo residual (trocar de uniforme, lanchar, higiene pessoal). Ou seja: <strong>10 minutos = zero; 11 minutos = 11 minutos</strong>. É o mesmo espírito da questão de hoje — em jornada, minuto é matéria de lei, não de bom senso. 😉",
  },
  dica:
    "Trabalho é matéria de artigo curto e regra exata: dá pra ganhar ponto ainda hoje. Reserve 15 minutos pro <strong>art. 71 da CLT</strong> inteiro — <em>caput</em> (mais de 6h → 1 hora), <strong>§1º</strong> (de 4h a 6h → 15 min), <strong>§2º</strong> (intervalo não entra na jornada) e <strong>§4º</strong> (o que se paga quando falta). Emende com o <strong>art. 58, §1º</strong> e a <strong>Súmula 366 do TST</strong>. E confira a data do seu material: se ele mandar pagar a hora inteira com reflexos por intervalo parcial, é anterior a novembro de 2017.",
  examDays: 19,
}

// Edição "atual" — a que o cron semanal e o /send usam por padrão. Ao montar uma
// edição nova, atualize este ponteiro (ou edite o conteúdo acima).
//
export const EDICAO_12: NewsletterEdicao = {
  numero: 12,
  subject: "☕ Café com OAB #12 — o mesmo decreto: pode atualizar o IPTU, não pode isentar",
  preheader:
    "Metade da plataforma errou esta. Faltam 12 dias — e os locais de prova saem na segunda, 31/8.",
  intro: [
    "Faltam <strong>12 dias</strong>, e a próxima data é <strong>segunda-feira, 31 de agosto</strong>: saem os <strong>locais de prova</strong> em oab.fgv.br. Confira o endereço no mesmo dia e teste o trajeto — a prova é <strong>domingo, 6 de setembro, das 13h às 18h</strong> (5 horas, horário de Brasília), e domingo não tem transporte, nem estacionamento, nem paciência sobrando. 🗺️",
    "A matéria de hoje é <strong>Direito Tributário</strong> — <strong>50% de acerto</strong> na plataforma, exatamente metade erra. A questão que escolhi é do <strong>XXXVIII</strong> e é um dois-em-um: <strong>um único decreto</strong> faz <strong>duas coisas diferentes</strong>, e a FGV quer saber se você avalia cada uma no seu próprio fundamento. Quem julga o decreto “inteiro”, de uma vez só, erra — não importa pra que lado. ⚖️",
  ],
  termometro:
    "🟡 <strong>Direito Tributário — 50% de acerto na plataforma.</strong> Metade erra. É a matéria em que a FGV cobra <strong>hierarquia de fontes</strong>, e o próprio edital do 47º entrega o mapa: o Anexo II lista “<strong>1.5 Decretos</strong>” como fonte do Direito Tributário e, três linhas depois, “<strong>2.1 Princípio da legalidade tributária</strong>”. A prova mora exatamente nesse fio — o que o Executivo pode fazer sozinho e o que só a lei faz.",
  questao: {
    // n = 6 (3 acertos). É a questão de Tributário com MAIOR amostra na base — nenhuma
    // do bloco chega a n>=8, então vale a regra: preferir o maior n em vez do 0%/n=1
    // mais dramático. Com 50% em 6 respostas, "derrubou geral" seria exagero; daí o
    // título falar em dividir ao meio, que é o que o número sustenta.
    titulo: "🎯 A questão que dividiu a plataforma ao meio",
    fonte: "FGV · Exame de Ordem XXXVIII/2023 · dificuldade média · só 3 em cada 6 acertaram na plataforma",
    enunciado:
      "Em dezembro de 2022, um decreto do prefeito do Município Alfa atualizou o valor do Imposto Predial e Territorial Urbano (IPTU), a contar de 1º de janeiro de 2023, atendo-se à aplicação de índice oficial de atualização monetária. Além disso, neste mesmo decreto, acompanhado da estimativa de impacto orçamentário e financeiro, estabeleceu-se, também a contar de 1º de janeiro de 2023, a isenção do IPTU para os imóveis localizados no Centro da cidade que fossem destinados exclusivamente para moradia, visando a diversificar a ocupação naquele local e dar efetividade ao princípio da função social da propriedade. Diante deste cenário, assinale a afirmativa correta.",
    alternativas: [
      { letra: "A", texto: "Tal decreto poderia ser usado apenas para atualizar o valor do IPTU." },
      { letra: "B", texto: "A concessão de tal isenção, por ter base na função social da propriedade, poderia ser feita por meio de decreto." },
      { letra: "C", texto: "Embora possa ser usado tanto para a atualização deste valor do IPTU como para a concessão deste tipo de isenção, tal decreto violou o princípio da anterioridade tributária nonagesimal." },
      { letra: "D", texto: "Este decreto não é instrumento normativo hábil seja para a atualização deste valor do IPTU, seja para a concessão deste tipo de isenção." },
    ],
    gabarito: "A",
    comentario:
      "Separe o decreto em <strong>duas partes</strong> e julgue cada uma. <strong>Parte 1 — atualizar o IPTU por índice oficial: PODE.</strong> O <strong>art. 97, §2º, do CTN</strong> é literal: “<em>não constitui majoração de tributo a atualização do valor monetário da respectiva base de cálculo</em>”. Se não é majoração, não é matéria reservada à lei — e a <strong>Súmula 160 do STJ</strong> confirma o limite pelo avesso: é vedado ao Município atualizar o IPTU por decreto <strong>em percentual superior</strong> ao índice oficial de correção monetária. Ou seja: <strong>até</strong> o índice oficial, decreto resolve. O enunciado faz questão de dizer que o prefeito se ateve ao índice oficial — isso não é enfeite, é o dado que valida a parte 1. <strong>Parte 2 — conceder isenção: NÃO PODE.</strong> O <strong>art. 150, §6º, da CF</strong> exige <strong>lei específica</strong> para qualquer isenção, e o <strong>art. 97, VI, do CTN</strong> põe as hipóteses de exclusão do crédito no rol do que só a lei estabelece. Uma metade válida e outra inválida: a resposta é a <strong>A</strong>.",
  },
  pegadinha:
    "A armadilha é <strong>tratar o decreto como um bloco só</strong>. Quem decide “decreto não mexe em tributo” marca <strong>D</strong>; quem decide “decreto pode, é só ato do prefeito” vai pra <strong>B</strong> ou <strong>C</strong>. As duas leituras são o mesmo erro de método em direções opostas, e a questão foi montada justamente com <strong>uma metade certa e uma metade errada</strong>. 🎭 Repare na isca mais fina do enunciado: a menção à <strong>estimativa de impacto orçamentário e financeiro</strong>. Ela existe pra fazer a isenção <em>parecer</em> bem-feita — e de fato é o que o <strong>art. 14 da LRF</strong> exige para renúncia de receita. Só que cumprir a LRF <strong>não substitui a lei</strong> que a Constituição pede: requisito financeiro não cura vício de forma. A <strong>B</strong> erra na mesma linha, achando que um bom motivo (a função social da propriedade) dispensa o instrumento certo — o art. 150, §6º, não abre exceção por mérito. E a <strong>C</strong> é a mais bonita das três: inventa um problema de <strong>anterioridade</strong> que não existe. Anterioridade protege o contribuinte contra <strong>instituição ou aumento</strong> de tributo, e ali não há nem um nem outro — atualização monetária não é majoração (art. 97, §2º) e isenção é <strong>benefício</strong>, não é surpresa ruim. 🧠 <strong>Fixa assim:</strong> decreto <strong>corrige</strong> a moeda, nunca <strong>cria</strong> vantagem — atualizar até o índice oficial é decreto; isentar é lei específica; e anterioridade só entra quando alguém vai <strong>pagar mais</strong>.",
  noticia: {
    titulo: "📰 Tá rolando: a reforma tributária não está no edital do 47º",
    texto:
      "Vale um respiro pra quem está com medo de IBS e CBS na reta final: o <strong>conteúdo programático de Direito Tributário do 47º Exame</strong> (Anexo II do edital) tem <strong>17 itens</strong>, e <strong>nenhum deles cita a reforma tributária</strong> — não aparece “IBS”, não aparece “CBS”, não aparece “EC 132”. O que está lá é o clássico: <strong>fontes</strong> (decretos inclusive), <strong>princípios</strong> (legalidade, anterioridade anual e nonagesimal, non olet, capacidade contributiva…), <strong>limitações ao poder de tributar</strong>, <strong>imunidades e isenção</strong>, <strong>responsabilidade tributária</strong>, <strong>crédito tributário</strong> e <strong>processo tributário</strong>. Honestidade sobre o alcance disso: o programa também lista “<em>1.1 Constituição da República</em>” e “<em>14 legislação extravagante</em>”, e o de Constitucional traz “<em>Sistema Tributário Nacional</em>” — ninguém pode <strong>garantir</strong> que a reforma não apareça de raspão. Mas <strong>a 12 dias da prova, a escolha racional é onde o edital aponta o dedo</strong>: CTN e princípios. 🎯 A ironia é boa demais pra não contar: a <strong>EC 132/2023</strong> encostou justamente no ponto da questão de hoje — ela incluiu o <strong>art. 156, §1º, III, da CF</strong>, permitindo que o IPTU tenha “<em>sua base de cálculo atualizada pelo Poder Executivo, conforme critérios estabelecidos em lei municipal</em>”. Repare que isso <strong>amplia</strong> o que o Executivo pode fazer — então não muda em nada o gabarito de hoje.",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "O item <strong>2.3</strong> do programa de Tributário tem o nome mais estranho do edital inteiro: “<strong>princípio do non olet</strong>”. A expressão vem de uma cena da Roma Antiga que a doutrina conta até hoje: o imperador <strong>Vespasiano</strong> criou um tributo ligado aos <strong>banheiros públicos</strong> e seu filho <strong>Tito</strong> reclamou do que considerava uma fonte indigna de receita. Vespasiano teria erguido uma moeda até o nariz do filho e perguntado se ela cheirava mal — daí “<em>pecunia non olet</em>”, <strong>o dinheiro não tem cheiro</strong>. 🪙 No Brasil isso virou o <strong>art. 118 do CTN</strong>: a definição legal do fato gerador é interpretada <strong>abstraindo-se da validade jurídica dos atos praticados</strong>. Consequência prática, e o <strong>STF</strong> já decidiu assim no <strong>HC 77.530/RS</strong>: renda de atividade <strong>criminosa</strong> é tributada normalmente. O argumento é elegante — deixar o criminoso sem imposto seria dar a ele uma <strong>vantagem que o trabalhador honesto não tem</strong>. Não se tributa o crime: tributa-se o <strong>fato econômico</strong> que aconteceu no mundo, e o crime segue sendo punido pelo Direito Penal, em outro processo. 😉",
  },
  dica:
    "Tributário é a matéria com melhor retorno por minuto nesta reta final, porque quase tudo está em <strong>artigo curto e literal</strong>. Reserve <strong>20 minutos hoje</strong> para o <strong>art. 97 do CTN</strong> inteiro — ele é a lista do que <em>só a lei</em> pode fazer — emendando com o <strong>§2º</strong> (atualização monetária não é majoração), o <strong>art. 150, §6º, da CF</strong> (isenção só por lei específica) e a <strong>Súmula 160 do STJ</strong>. São quatro dispositivos, e sozinhos eles resolvem uma família inteira de questões. E ponha um alarme para <strong>segunda, 31/8</strong>: local de prova divulgado é coisa pra conferir no dia, com calma, não na véspera. 📌",
  examDays: 12,
}

export const EDICAO_13: NewsletterEdicao = {
  numero: 13,
  subject: "☕ Café com OAB #13 — a última antes da prova: os portões fecham às 12h30",
  preheader:
    "Os locais de prova já estão no ar. Faltam 5 dias — e seis matérias somam 41 das 80 questões.",
  intro: [
    "Esta é a <strong>última edição antes da prova</strong>: a próxima terça já cai depois do domingo. Por isso o Café de hoje vem em outra ordem — primeiro o que você precisa <strong>resolver</strong> esta semana, depois o que ainda vale a pena estudar nos dias que sobraram. 📌",
    "Os <strong>locais de prova saíram</strong>, em oab.fgv.br. Confira <strong>hoje</strong>, não na véspera: se o endereço for longe ou estiver num bairro que você não conhece, você ainda tem cinco dias pra resolver o trajeto. A prova é <strong>domingo, 6 de setembro, das 13h às 18h</strong>, e os <strong>portões fecham às 12h30</strong>. O que mais o edital reserva pra esse dia está logo abaixo. ⏰",
    "E sobre estudar: a cinco dias, a pergunta deixa de ser “o que eu não sei” e vira <strong>“onde o ponto é mais barato”</strong>. Fui atrás disso nas <strong>27 provas completas</strong> do nosso banco — o resultado está no termômetro. ⚖️",
  ],
  termometro:
    "🟡 <strong>Onde os pontos moram.</strong> Contei matéria por matéria nas <strong>27 provas completas</strong> do banco (78 a 80 questões cada). Seis matérias — <strong>Ética, Constitucional, Civil, Processo Civil, Penal e Processo Penal</strong> — somam, em média, <strong>exatamente 41 das 80 questões</strong>. A nota de corte é <strong>40</strong>, e em <strong>20 dos 27 exames</strong> essas seis sozinhas já passavam disso. Isso <strong>não</strong> significa “ignore o resto”: pra aprovar só com elas você precisaria de quase 100% de acerto. Significa que, nesta semana, uma hora gasta em <strong>Ética</strong> rende mais que uma hora gasta em Direito Financeiro — que aparece <strong>0,6 vez por prova</strong> e esteve <strong>ausente em 19 dos 27 exames</strong>. E Ética lidera com folga: <strong>8,3 questões por prova, nunca menos de 7</strong> em 27 exames seguidos.",
  questao: {
    // n = 7 (4 acertos). E a 2a maior amostra de Etica na base; a maior (n=15) foi
    // descartada de proposito: o gabarito dela depende de jurisprudencia do STF que
    // hoje esta em outra direcao (ver a mensagem do commit). Com n=7 a 57%, "derrubou
    // geral" seria exagero, entao o titulo padrao foi sobrescrito.
    titulo: "🎯 A questão que o Estatuto responde com quatro palavras",
    fonte: "FGV · Exame de Ordem XXXIV/2022 · dificuldade difícil · 3 em cada 7 erraram na plataforma",
    enunciado:
      "Anderson, titular de sociedade individual de advocacia, é contratado pela sociedade empresária Polvilho Confeitaria Ltda. para atuar em sua defesa em ação judicial ajuizada por Pedro, consumidor insatisfeito. No curso da demanda, a impugnação ao cumprimento de sentença não foi conhecida por ter sido injustificadamente protocolizada por Anderson após o prazo previsto em lei, o que faz com que Pedro receba valor maior do que teria direito e, consequentemente, a sociedade empresária Polvilho Confeitaria Ltda. sofra danos materiais. Diante dessa situação, Anderson, sem prejuízo da responsabilidade disciplinar em que possa incorrer, poderá responder com seu patrimônio pessoal pelos danos materiais causados à sociedade empresária Polvilho Confeitaria Ltda.",
    alternativas: [
      { letra: "A", texto: "Solidariamente, com a sociedade individual de advocacia e de forma ilimitada." },
      { letra: "B", texto: "Subsidiariamente, em relação à sociedade individual de advocacia e de forma ilimitada." },
      { letra: "C", texto: "Solidariamente, com a sociedade individual de advocacia e de forma limitada." },
      { letra: "D", texto: "Subsidiariamente, em relação à sociedade individual de advocacia e de forma limitada." },
    ],
    gabarito: "B",
    comentario:
      "O <strong>art. 17 do Estatuto da Advocacia</strong> (Lei 8.906/94, com a redação da Lei 13.247/2016) responde a questão inteira, quase palavra por palavra: “<em>Além da sociedade, o sócio <strong>e o titular da sociedade individual de advocacia</strong> respondem <strong>subsidiária e ilimitadamente</strong> pelos danos causados aos clientes por ação ou omissão no exercício da advocacia, sem prejuízo da responsabilidade disciplinar em que possam incorrer.</em>” 🔍 Repare no que a FGV fez: aquele trecho no fecho do enunciado — “<em>sem prejuízo da responsabilidade disciplinar em que possa incorrer</em>” — é <strong>o final do próprio artigo</strong>, copiado. Quem leu o art. 17 reconhece a frase e resolve em dez segundos. E os três pressupostos do artigo estão todos plantados no enunciado: Anderson é <strong>titular de sociedade individual de advocacia</strong> (o art. 17 usa exatamente esse nome), perdeu o prazo <strong>injustificadamente</strong> — omissão no exercício da advocacia —, e quem sofreu o dano foi a <strong>cliente</strong>. Resposta: <strong>subsidiária e ilimitadamente</strong>, letra <strong>B</strong>.",
  },
  pegadinha:
    "As quatro alternativas são a mesma pergunta feita duas vezes: <strong>solidária ou subsidiária?</strong> e <strong>limitada ou ilimitada?</strong> A FGV montou as quatro combinações possíveis, e a certa é justamente a que a intuição rejeita. 🎭 O primeiro erro é achar que <strong>ilimitada</strong> anda junto com <strong>solidária</strong> — é o par que a gente vê no Civil e no Consumidor. Aqui não: <strong>subsidiária</strong> quer dizer que existe uma <strong>ordem</strong>. Primeiro responde o patrimônio da sociedade; só no que faltar entra o do advogado, que não pode ser cobrado direto, de saída. O segundo erro é o oposto, e é o mais caro: achar que, por existir uma <strong>sociedade</strong>, o patrimônio pessoal ganha um teto, como numa Ltda. <strong>Não ganha.</strong> Chegada a vez dele, o titular responde <strong>ilimitadamente</strong>, com tudo o que tem. 🧠 <strong>Fixa assim:</strong> a sociedade de advogados <strong>atrasa</strong> a cobrança, mas não <strong>limita</strong> o valor — subsidiária no <em>quando</em>, ilimitada no <em>quanto</em>.",
  noticia: {
    titulo: "📰 Tá rolando: os locais saíram — e o que o edital reserva pra domingo",
    texto:
      "Os <strong>locais da 1ª fase foram divulgados nesta segunda, 31/8</strong>, em <strong>oab.fgv.br</strong>. Confira <strong>cidade, instituição e endereço completo</strong> — não só o bairro. Depois, estes itens do edital do 47º Exame, todos conferidos no texto oficial: ⏰ <strong>Portões às 12h30; prova das 13h às 18h</strong> (itens 3.6.2 e 3.1.1). O edital manda chegar com <strong>uma hora de antecedência do fechamento</strong>, ou seja, <strong>11h30</strong> (3.6.2.2) — e quando fecha, fechou: o texto fala em ata assinada por duas testemunhas e em “<em>não sendo admitidos quaisquer examinandos retardatários</em>”. 🌎 <strong>Esse horário é o de Brasília</strong>, está escrito assim no edital. Quem faz prova no <strong>Acre</strong> (2h a menos) ou em <strong>Manaus, Boa Vista, Porto Velho, Cuiabá e Campo Grande</strong> (1h a menos) precisa <strong>converter</strong>: no Acre, os portões fecham <strong>10h30</strong> no relógio da parede. Confirme no seu cartão de confirmação. 🪪 <strong>Só entra com documento de identidade original e com foto</strong> (3.6.3). <strong>CNH vale, desde que o modelo tenha foto</strong>; passaporte, carteira de trabalho e carteira profissional também. <strong>Não valem</strong>: CPF, título de eleitor, certidão de nascimento, carteira de estudante — <strong>nem cópia, ainda que autenticada</strong> (3.6.9). Dois detalhes que derrubam gente todo exame: o documento só é válido se a <strong>assinatura estiver visível</strong> (3.6.6.2), e <strong>documento digital só é aceito na entrada</strong> — durante a prova você precisa de um físico na mão (3.6.6.1). Documento <strong>vencido</strong> não impede: você faz a prova e passa por identificação especial (3.6.9.2). 🖊️ <strong>Caneta esferográfica azul ou preta, de corpo transparente</strong> — e só ela. 🚫 <strong>Elimina</strong> quem for flagrado portando <strong>relógio de qualquer espécie</strong> (sim, o analógico também), celular e eletrônicos, óculos escuros, boné ou gorro, e ainda <strong>lápis, lapiseira, borracha e corretivo</strong> (3.6.15). Tudo isso vai num <strong>envelope lacrado</strong> embaixo da carteira, que só pode ser aberto <strong>fora</strong> do local (3.6.15.3). Cabelo comprido: <strong>preso, orelhas à mostra</strong> (3.6.15.5). ⏱️ Você só pode sair <strong>depois de 2 horas</strong> (15h) e só leva o <strong>caderno de questões a partir das 17h</strong> (3.6.19). E não leve material de estudo ao banheiro: o edital pune isso com <strong>eliminação</strong> (3.6.15.3.2).",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "A regra da questão de hoje não é um capricho — ela fecha um desenho que começa dois artigos antes. O <strong>art. 16 do Estatuto</strong> proíbe registrar sociedade de advogados que tenha “<em>forma ou características de sociedade empresária</em>” ou que adote <strong>denominação de fantasia</strong>; e o <strong>§ 4º</strong> exige que a sociedade individual de advocacia se chame <strong>pelo nome do próprio titular</strong>. Você pode abrir uma padaria chamada “Pão Dourado”, mas não pode abrir uma banca chamada “Justiça &amp; Cia”: tem que estar o <strong>seu nome</strong> na porta. 🪧 E o <strong>§ 3º</strong> vai além — <strong>proíbe o registro de sociedade de advocacia nas juntas comerciais</strong>. Advocacia não é comércio, e o registro é na própria OAB, que é onde a sociedade ganha personalidade jurídica. Juntando as peças, o art. 17 deixa de ser decoreba e vira consequência: se a lei não deixa você <strong>esconder o nome</strong> nem <strong>virar empresa</strong>, ela também não vai deixar você <strong>limitar o prejuízo</strong> que causou ao cliente. A responsabilidade ilimitada é o preço da assinatura pessoal. 😉",
  },
  dica:
    "Cinco dias. A regra de ouro é <strong>não abrir matéria nova</strong>: o que não entrou até aqui não entra agora, e tentar custa o tempo daquilo que já está quase pronto. 📌 Se for pra concentrar em algum lugar, concentre em <strong>Ética</strong> — é a maior matéria da prova e a mais <strong>literal</strong>: a resposta costuma estar no texto do Estatuto, do Código de Ética ou do Regulamento Geral, exatamente como na questão de hoje. Medi também <strong>onde</strong>, dentro de Ética, a FGV mais bate nos 27 exames: <strong>Deveres do advogado</strong> (1,9 questão por prova), <strong>Direitos do advogado</strong> (1,6), <strong>Processo disciplinar</strong> (1,1), <strong>Honorários</strong> (1,1) e <strong>Sociedade de advogados</strong> (0,9) — essas cinco sozinhas somam <strong>6,6 das 8,3</strong>. 🎯 Um plano que cabe na semana: <strong>hoje e amanhã</strong> em Ética; <strong>quinta</strong>, um simulado cronometrado <strong>das 13h às 18h</strong>, pro corpo aprender o horário; <strong>sexta</strong>, só revisar os erros desse simulado; <strong>sábado</strong>, revisão leve, mochila pronta e dormir cedo. Sexta e sábado não são pra aprender — são pra <strong>chegar inteiro</strong>. Boa prova. 🍀",
  examDays: 5,
}

// Primeira edição DEPOIS de uma 1ª fase, e a única que cai dentro da janela de
// recurso (0h de 8/9 a 23h59 de 10/9) — sai na terça de manhã, dia 1 dos 3. Por
// isso o perecível abre a edição e o ciclo do 48º vem depois: o 48º ainda é
// verdade na semana que vem; o recurso, não.
//
// Datas conferidas em oab.org.br (comunicado do gabarito preliminar, nº 64579, e
// o cronograma atualizado do 47º/48º, nº 64207) — as mesmas fontes de
// lib/editais.ts, onde o 48º entrou junto com esta edição.
export const EDICAO_14: NewsletterEdicao = {
  numero: 14,
  subject: "☕ Café com OAB #14 — o recurso fecha quinta; o 48º já tem data",
  preheader:
    "0h de terça a 23h59 de quinta, 1 recurso por questão. Depois disso, 124 dias até 10 de janeiro.",
  intro: [
    "Acabou. 🫡 A prova de domingo foi das 13h às 18h e o <strong>gabarito preliminar saiu no mesmo dia, às 19h20</strong> — em quatro tipos de caderno, no oab.fgv.br. Se você ainda não conferiu, confira antes de ler o resto desta edição: o que vem agora depende de você saber onde está.",
    "Porque hoje abre a <strong>única janela em que ainda dá pra mexer nesse resultado</strong>. O prazo de recurso contra o gabarito começou <strong>à 0h de hoje (8/9)</strong> e termina <strong>quinta (10/9), às 23h59</strong> de Brasília. Três dias, e nenhum minuto a mais. Os detalhes de como se faz estão logo abaixo. ⏰",
    "E se a sua prova não foi essa — ou se ela foi e você já está de olho na próxima — o calendário do <strong>48º Exame</strong> já está de pé: <strong>1ª fase em 10 de janeiro de 2027</strong>. São <strong>124 dias</strong>, que é tempo suficiente pra fazer isso com método em vez de com pânico. A pergunta é por onde começar, e fui atrás dela nas <strong>27 provas completas</strong> do nosso banco. O resultado está no termômetro. ⚖️",
  ],
  termometro:
    "🟡 <strong>A matéria que ninguém teme.</strong> Contei disciplina por disciplina nas <strong>27 provas completas</strong> do banco: <strong>Direito Civil vale 6,8 questões por prova</strong>, esteve presente em <strong>27 de 27 exames</strong> e <strong>nunca caiu menos de 6</strong> (máximo 8). É a <strong>3ª maior da prova</strong>, atrás só de Ética (8,3) e Constitucional (7,5). Agora o outro lado: na plataforma, Civil é uma das matérias em que as pessoas <strong>mais acertam</strong> — <strong>58% em 130 respostas</strong>. Parece boa notícia, e é aí que mora o problema. 58% de 6,8 questões significa <strong>deixar quase 3 pontos por prova</strong> numa matéria que ninguém marca como prioridade, porque ela “não é das difíceis”. Com corte em <strong>40 de 80</strong>, 3 pontos não são detalhe: é o vazamento mais silencioso da prova — grande o bastante pra doer, confortável o bastante pra não ser estudado.",
  questao: {
    // n = 8 (2 acertos, 25%) -- bate exatamente o piso de n>=8, entao o titulo
    // padrao se sustenta: a `fonte` carrega a taxa real da plataforma.
    fonte:
      "FGV · Exame de Ordem XLI/2024 · dificuldade média · 6 em cada 8 erraram na plataforma",
    enunciado:
      "Adriana é fisioterapeuta e prestou serviços a Vitória (sessões de fisioterapia). Como contraprestação ao serviço prestado, Vitória se comprometeu a pagar a quantia de R$ 1.000,00 a Adriana. A obrigação foi registrada em instrumento contratual escrito. Posteriormente, Adriana cedeu seu crédito contra Vitória para Paulo. Sobre a cessão do crédito de Adriana para Paulo, assinale a afirmativa correta.",
    alternativas: [
      {
        letra: "A",
        texto:
          "É inválida, pois a natureza do crédito resultante de contrato de prestação de serviços não é compatível com a cessão.",
      },
      {
        letra: "B",
        texto:
          "É ineficaz perante Vitória, salvo se ela tiver sido devidamente notificada do referido negócio ou se ela tiver se declarado ciente da cessão feita.",
      },
      {
        letra: "C",
        texto:
          "Antes de ter tido conhecimento dela, Vitória não poderá opor a Paulo o eventual pagamento da dívida que já tenha efetuado a Adriana.",
      },
      {
        letra: "D",
        texto:
          "Não havendo estipulação em contrário, caso Vitória se torne insolvente, Adriana responderá a Paulo pela dívida cedida.",
      },
    ],
    gabarito: "B",
    comentario:
      "O <strong>art. 290 do Código Civil</strong> resolve a questão, e a letra B é ele quase palavra por palavra: “<em>A cessão do crédito não tem eficácia em relação ao devedor, senão quando a este notificada; mas por notificado se tem o devedor que, em escrito público ou particular, <strong>se declarou ciente da cessão feita</strong></em>”. 🔍 Repare no fecho da alternativa — “<em>ou se ela tiver se declarado ciente da cessão feita</em>” — é a <strong>segunda metade do artigo, copiada</strong>. É o mesmo movimento da FGV que vimos na edição passada com o art. 17 do Estatuto: quem leu o dispositivo reconhece a frase e resolve em dez segundos. E note o que o artigo <strong>não</strong> diz: a cessão não é inválida sem notificação, nem depende da autorização de Vitória. Ela é <strong>válida entre Adriana e Paulo desde já</strong> — só não produz efeito <em>contra a devedora</em> antes de ela saber. Validade e eficácia são coisas diferentes, e a questão inteira mora nessa distinção. Resposta: <strong>B</strong>.",
  },
  pegadinha:
    "Aqui está o achado que vale a edição: <strong>três das quatro alternativas são artigos reais do mesmo capítulo do Código Civil — dois deles enunciados ao contrário.</strong> 🎭 A FGV não inventou distrator: ela pegou a regra certa e virou o sinal. <strong>A letra C é o art. 292 de cabeça pra baixo.</strong> O artigo diz que “<em>fica desobrigado o devedor que, antes de ter conhecimento da cessão, paga ao credor primitivo</em>”; a alternativa afirma justamente que Vitória <em>não</em> poderia opor esse pagamento a Paulo. É o oposto — e é o oposto injusto, porque puniria alguém por não saber de um negócio que ninguém lhe contou. <strong>A letra D é o art. 296 de cabeça pra baixo.</strong> O artigo diz que “<em>salvo estipulação em contrário, o cedente <strong>não</strong> responde pela solvência do devedor</em>”; a alternativa faz Adriana responder exatamente no silêncio das partes. Quem cede um crédito garante que ele <strong>existe</strong> (art. 295), não que ele vai ser <strong>pago</strong>. 🧠 Só a letra A é invenção pura — e cai pelo <strong>art. 286</strong>: crédito em dinheiro por serviço prestado é cedível como qualquer outro. <strong>Fixa assim:</strong> nesse capítulo, quando a alternativa fizer o devedor pagar duas vezes ou o cedente virar fiador, ela está invertida.",
  noticia: {
    titulo: "📰 Tá rolando: o recurso abre hoje — e o 48º já tem calendário",
    texto:
      "⏰ <strong>O prazo de recurso contra o gabarito preliminar vai de 0h de hoje (8/9) até 23h59 de quinta (10/9)</strong>, horário oficial de Brasília. É <strong>exclusivamente eletrônico</strong>, no <strong>Sistema Eletrônico de Interposição de Recursos</strong>, dentro do portal da FGV — não vale e-mail, não vale protocolo em seccional. Duas regras que decidem quem consegue: <strong>1 recurso por questão</strong> (não dá pra completar depois de enviar, então escreva antes e revise) e <strong>limite de 5.000 caracteres</strong> por recurso. 📝 Recurso não é desabafo: o que move a banca é <strong>dispositivo, súmula ou jurisprudência</strong> apontando que o gabarito contraria a lei ou que outra alternativa também está correta. E vale saber: quando a banca acolhe, a mudança de gabarito ou a anulação <strong>vale pra todo mundo</strong>, não só pra quem recorreu — mas só existe se alguém escrever. 📅 <strong>Depois disso, as datas do 47º:</strong> gabarito definitivo e <strong>resultado preliminar da 1ª fase em 23/09</strong>, <strong>resultado final em 05/10</strong>, e <strong>2ª fase em 18/10</strong>. Faça essa conta com atenção: entre saber que passou e a prova prático-profissional existem <strong>25 dias</strong>. Quem tem chance real de aprovação começa a 2ª fase agora, não no dia 23. 🗓️ <strong>E o 48º Exame já está no calendário oficial da OAB:</strong> edital de abertura previsto pra <strong>21/09</strong>, <strong>inscrições de 28/09 a 05/10</strong> — <strong>oito dias, e é o único prazo desta lista que não tem recurso</strong> —, <strong>1ª fase em 10/01/2027</strong> e 2ª fase em 28/02/2027. Quem foi aprovado na 1ª fase do 47º e não concluir a 2ª tem <strong>reaproveitamento</strong>: edital complementar em 13/11 e inscrições de 23 a 30/11. Todas essas datas estão reunidas em <a href=\"" +
      APP_URL +
      "/editais\" style=\"color:#c8a04a;font-weight:600;\">aprovaoab.app.br/editais</a>.",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "A notificação do art. 290 parece burocracia, mas ela existe pra proteger quem <strong>não escolheu nada</strong>. 🤝 Numa cessão de crédito, credor e cessionário combinam tudo entre si — a devedora, Vitória, é a única que sofre o efeito sem ter opinado. Por isso o Código a protege por dois lados. O primeiro é a <strong>eficácia</strong>: enquanto ela não souber, a cessão simplesmente não a alcança, e pagar a Adriana continua sendo pagar direito. O segundo é mais bonito e cai pouco: o <strong>art. 294</strong> garante que ela pode opor ao cessionário “<em>as exceções que lhe competirem, bem como as que, no momento em que veio a ter conhecimento da cessão, tinha contra o cedente</em>”. Ou seja — se Vitória tinha uma defesa contra Adriana (o serviço nunca foi prestado, a dívida já estava compensada), ela <strong>leva essa defesa junto</strong> contra Paulo. 🛡️ A ideia é simples e vale como bússola pra todo o capítulo: <strong>a cessão troca o credor, mas não pode piorar a posição de quem deve</strong>. Você pode vender o seu crédito pra quem quiser; o que você não pode é, com isso, transformar a dívida da outra pessoa numa dívida pior do que ela contraiu. 😉",
  },
  dica:
    "Se você fez domingo: até <strong>quinta</strong>, o recurso; depois dele, <strong>não existe mais nada sob seu controle até 23/09</strong>. Descanse de verdade — e, se a conta do gabarito ficou perto ou acima de 40, comece a 2ª fase esta semana, porque 25 dias entre o resultado e a prova não dão pra começar do zero. 🧭 <strong>E se a sua é 10 de janeiro:</strong> 124 dias é bastante — o suficiente pra não repetir o erro clássico, que é estudar por gosto (a matéria de que você gosta) em vez de por peso. Nas 27 provas do banco a ordem de peso é esta: <strong>Ética 8,3 · Constitucional 7,5 · Civil 6,8 · Processo Civil 6,6 · Penal 6,1 · Processo Penal 5,7</strong>. Essas seis sozinhas são mais da metade da prova. 📌 Um jeito de organizar os 124 dias: <strong>esta semana não é de estudar, é de medir</strong> — descubra onde você está de verdade antes de montar plano nenhum, senão você monta o plano da pessoa que você imagina ser. Depois, <strong>até 21/09</strong> (edital), feche o essencial de Ética, que é a maior e a mais literal. <strong>Entre 28/09 e 05/10</strong>, faça a inscrição no primeiro dia e tire isso da cabeça: é o único prazo desta edição que, perdido, não volta. E do dia 6 de outubro até o Natal, o ciclo comum — matéria pesada de manhã, questões à tarde, simulado a cada 15 dias no horário da prova. 🎯 Se quiser começar pela medição, o <a href=\"" +
    APP_URL +
    "/dashboard\" style=\"color:#c8a04a;font-weight:600;\">diagnóstico</a> leva 10 minutos e devolve o mapa por matéria — é de graça e é exatamente o passo desta semana. Bom recurso pra quem vai recorrer, e bom começo pra quem está começando. 🍀",
  examDays: 124,
  examLabel: "até a 1ª fase do 48º",
}

// Semana sem evento: o recurso fechou quinta (10/9) e o próximo marco é 21/9
// (edital do 48º) / 23/9 (resultado do 47º). Sem perecível pra abrir, a edição
// abre pelo achado do termômetro, que é o material mais forte desta semana.
//
// SEM TRAVESSÃO: pedido do Pedro em 14/set/2026 pra esta edição. O texto usa
// vírgula, dois-pontos, ponto e vírgula e parênteses no lugar do sinal.
//
// Números do termômetro medidos em 14/set/2026 contra o banco inteiro (28 provas
// completas, 2.232 questões; 609 respostas de treino + 693 de simulado). O 47º
// entrou no acervo depois da prova de 6/9. Faltam o 28º e o 46º, que nunca foram
// importados, e a contagem diz isso em vez de arredondar pra "todas".
//
// Datas conferidas: cronograma do 47º/48º em oab.org.br/noticia/64207 e as datas
// de resultado (23/09 preliminar, 05/10 final) no comunicado do gabarito
// preliminar (nº 64579). Caso Ximenes Lopes conferido na sentença da Corte IDH
// (Série C nº 149) e na cobertura da Justiça Global, que peticionou junto com a
// irmã da vítima.
export const EDICAO_15: NewsletterEdicao = {
  numero: 15,
  subject: "☕ Café com OAB #15: as 8 questões que vieram das matérias que ninguém estuda",
  preheader:
    "No 47º, a cauda valeu 8 e o Constitucional valeu 5. Não foi acaso: mudou no 38º Exame.",
  intro: [
    "Semana quieta, e é de propósito. 🤫 O prazo de recurso fechou na quinta passada, e a partir dali <strong>não existe mais nada sob o seu controle</strong> até o dia 23. Se você fez a prova, esta é a semana de deixar quieto: conferir o gabarito pela décima vez não muda nenhuma resposta.",
    "Os dois marcos chegam juntos na semana que vem: <strong>segunda (21/9) sai o edital do 48º Exame</strong> e <strong>quarta (23/9) sai o resultado preliminar da 1ª fase do 47º</strong>. Os detalhes dos dois estão logo abaixo. 📅",
    "E como esta é a semana sem notícia, ela virou a semana de medir. Fui contar, prova por prova, o que a FGV vem cobrando nas <strong>28 provas completas</strong> do nosso banco, e encontrei uma mudança que começou no <strong>38º Exame</strong> e que quase nenhum plano de estudo leva em conta. Está no termômetro, e é o motivo desta edição. ⚖️",
  ],
  termometro:
    "🟡 <strong>A cauda cresceu, e ninguém avisou.</strong> Pegue as quatro matérias mais raras da prova: <strong>Direito Eleitoral, Previdenciário, Financeiro e Direitos Humanos</strong>. São as que todo cronograma manda deixar por último, e com razão histórica: nas <strong>19 provas do 18º ao 37º</strong> que temos no acervo, as quatro <strong>juntas</strong> nunca passaram de <strong>3 questões</strong>, e em duas provas não apareceu nenhuma. Agora o que mudou: nas <strong>9 provas do 38º pra cá</strong>, elas nunca somaram <strong>menos de 6</strong>, e em <strong>seis dessas nove</strong> somaram exatamente <strong>8</strong>. No <strong>47º Exame</strong>, o de domingo passado, foram <strong>2 de cada uma, 8 no total</strong>. No mesmo caderno, <strong>Direito Constitucional caiu pra 5 questões</strong>, o menor número dele nas 28 provas do acervo (a média é 7,4). Ou seja: a prova de domingo pagou <strong>mais pontos</strong> nas quatro matérias que os cursos mandam pular do que na segunda maior matéria do exame. 📉 E tem o outro lado, o nosso: <strong>Direitos Humanos é a matéria em que menos se acerta na plataforma inteira, 30% em 33 respostas</strong>, a pior taxa entre as 20. Conteúdo pequeno, cobrado com mais frequência do que antes, e respondido pior do que qualquer outro. É o ponto mais barato da prova parado no chão.",
  questao: {
    // Direitos Humanos tem n=33 na materia (suficiente pro termometro), mas
    // NENHUMA questao dela chega ao piso de n>=8: a maior amostra e n=2. Por isso
    // o titulo padrao ("derrubou geral") foi sobrescrito e a `fonte` nao cita
    // taxa da plataforma: com n=2, qualquer % sugeriria amostra que nao existe.
    titulo: "🎯 A questão da semana, em Direitos Humanos",
    fonte: "FGV · Exame de Ordem XXXVI/2022 · dificuldade média",
    enunciado:
      "Você, como advogado(a), foi contratado(a) para esclarecer algumas alternativas na defesa e proteção do direito de circulação e de residência de um determinado grupo de pessoas, que vem sendo violado, em razão de preconceito. Nessa reunião, as vítimas disseram que já tentaram todas as medidas administrativas junto aos órgãos governamentais competentes e nada foi resolvido. Uma das vítimas propôs que fosse encaminhada petição para a Corte Interamericana de Direitos Humanos, a fim de instaurar um processo para a decisão daquela Corte que pudesse resultar em condenação do Estado brasileiro, indenização das vítimas e garantia dos direitos violados. Assim, com base no que dispõe a Convenção Americana sobre Direitos Humanos, cabe a você esclarecer que as vítimas",
    alternativas: [
      {
        letra: "A",
        texto:
          "não têm o direito de submeter diretamente um caso à decisão da Corte Interamericana de Direitos Humanos.",
      },
      {
        letra: "B",
        texto:
          "devem comprovar o esgotamento de todos os recursos da jurisdição interna para encaminhar a petição para a Corte.",
      },
      {
        letra: "C",
        texto:
          "podem submeter o caso à decisão da Corte, mas devem requerer que sejam tomadas medidas provisórias em caráter de urgência, dada a gravidade da situação.",
      },
      {
        letra: "D",
        texto:
          "não podem enviar a petição, uma vez que o Brasil não reconhece a competência da Corte em casos relativos à aplicação da Convenção Americana sobre Direitos Humanos.",
      },
    ],
    gabarito: "A",
    comentario:
      "A questão inteira mora em <strong>dois artigos que quase ninguém lê juntos</strong>. O <strong>art. 44 da Convenção Americana</strong> diz quem pode reclamar: “<em>Qualquer pessoa ou grupo de pessoas, ou entidade não governamental legalmente reconhecida em um ou mais Estados membros da Organização, pode apresentar <strong>à Comissão</strong> petições que contenham denúncias ou queixas de violação desta Convenção</em>”. Já o <strong>art. 61.1</strong> diz quem pode processar: “<em><strong>Somente os Estados Partes e a Comissão</strong> têm direito de submeter caso à decisão da Corte</em>”. 🔍 Repare que são duas portas diferentes, e a vítima só tem a chave da primeira. Ela peticiona à <strong>Comissão</strong>; a Comissão analisa, tenta solução amistosa e é <strong>ela</strong> que decide levar (ou não) o caso à <strong>Corte</strong>. O indivíduo nunca é autor perante a Corte, nem com o caso mais grave do mundo. Resposta: <strong>A</strong>. 🧭 <strong>Fixa assim:</strong> a Comissão é a porta, a Corte é a sala; quem entra pela porta não escolhe entrar na sala.",
  },
  pegadinha:
    "O achado desta edição não é a resposta certa, é a <strong>letra B</strong>. 🎭 Leia de novo: “<em>devem comprovar o esgotamento de todos os recursos da jurisdição interna</em>”. Isso é <strong>verdade</strong>. Está no <strong>art. 46.1, “a”</strong> da Convenção, é requisito de admissibilidade e cai em prova o tempo todo. A FGV pegou uma <strong>afirmação correta sobre o sistema</strong> e colou nela <strong>o destinatário errado</strong>: o esgotamento é condição pra petição ser admitida <strong>na Comissão</strong>, não pra “encaminhar a petição para a Corte”, que é coisa que a vítima não faz em hipótese nenhuma. Quem estudou o assunto reconhece a frase, sente que está certa e marca. É a pegadinha mais cara que existe, porque ela pune justamente quem estudou. 🧠 E o enunciado ainda plantou uma segunda camada: as vítimas “<em>tentaram todas as medidas <strong>administrativas</strong></em>”. Medida administrativa não é recurso da jurisdição interna; nem o requisito da letra B estaria cumprido no caso. A <strong>letra C</strong> cai pelo mesmo art. 61.1 (medida provisória existe, art. 63.2, mas é a Comissão que pede enquanto o caso não está na Corte). E a <strong>letra D</strong> é falsa de fato: o Brasil reconheceu a competência da Corte em <strong>dezembro de 1998</strong>, e esse reconhecimento foi promulgado pelo <strong>Decreto 4.463/2002</strong>. <strong>Regra de bolso:</strong> quando a alternativa disser uma verdade que você reconhece, confira se ela responde <strong>a pergunta que foi feita</strong>.",
  noticia: {
    titulo: "📰 Tá rolando: duas datas na semana que vem, e nada nesta",
    texto:
      "🗓️ <strong>Segunda, 21/9: edital de abertura do 48º Exame.</strong> É ele que fecha tudo o que hoje é previsão: taxa, pedido de isenção, conteúdo programático, regras de inscrição. O que já está confirmado no cronograma oficial da OAB: <strong>inscrições de 28/9 a 5/10</strong> (oito dias, no oab.fgv.br), <strong>1ª fase em 10/01/2027</strong> e 2ª fase em 28/02/2027. Como referência, a taxa do 47º foi de <strong>R$ 350,00</strong> e o pedido de isenção correu na mesma janela da inscrição; o valor e o prazo do 48º só valem quando saírem no edital. 📌 <strong>Quarta, 23/9: resultado preliminar da 1ª fase do 47º.</strong> Ele já sai com o <strong>gabarito definitivo</strong> aplicado, ou seja, com as anulações e as trocas decididas nos recursos. O <strong>resultado final vem em 5/10</strong> e corrige basicamente erro material (cálculo, nome, lançamento), então <strong>o número que importa é o do dia 23</strong>. A nota de corte segue a de sempre: <strong>40 das 80</strong>. 🧩 Quem passar na 1ª fase faz a <strong>2ª fase em 18/10</strong>, e vale fazer essa conta agora: são <strong>25 dias</strong> entre o resultado e a prova prático-profissional. Quem está na faixa dos 40 começa a 2ª fase <strong>esta semana</strong>, não no dia 23. 🔁 E quem passar na 1ª fase do 47º mas não concluir a 2ª tem <strong>reaproveitamento</strong> no 48º: edital complementar em <strong>13/11</strong>, inscrições de <strong>23 a 30/11</strong>. Todas essas datas ficam reunidas e atualizadas em <a href=\"" +
      APP_URL +
      "/editais\" style=\"color:#c8a04a;font-weight:600;\">aprovaoab.app.br/editais</a>.",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "A regra da questão de hoje tem nome e sobrenome no Brasil: <strong>Damião Ximenes Lopes</strong>. 🕯️ Ele era uma pessoa com transtorno mental e morreu em 1999, depois de maus-tratos numa clínica psiquiátrica conveniada ao SUS, em Sobral (CE). A irmã dele, <strong>Irene Ximenes</strong>, fez exatamente o que o art. 44 permite a qualquer pessoa: <strong>peticionou à Comissão Interamericana em 22 de novembro de 1999</strong>, junto com a organização Justiça Global. O que ela <strong>não</strong> podia fazer era processar o Brasil na Corte, e é aí que a letra A da questão deixa de ser decoreba: quem levou o caso à Corte foi a <strong>Comissão</strong>, e só em <strong>outubro de 2004</strong>, quase cinco anos depois da petição. ⚖️ Em <strong>julho de 2006</strong> veio a sentença: a <strong>primeira condenação do Brasil</strong> na Corte Interamericana, e também a primeira vez que aquela Corte julgou violação de direitos humanos de uma pessoa com transtorno mental. Duas lições que a prova cobra sem contar essa história: o filtro da Comissão é <strong>lento</strong>, e é ele que explica por que o sistema interamericano julga tão poucos casos; e a vítima, que não pode ser autora, continua sendo <strong>a razão de tudo</strong>. 😉",
  },
  dica:
    "São <strong>117 dias</strong> até 10 de janeiro, e eles cabem bem se você resistir a duas tentações opostas. 🧭 A primeira é começar pela cauda por causa do termômetro de hoje: <strong>não faça isso</strong>. Ética, Constitucional, Civil, Processo Civil, Penal e Processo Penal continuam somando cerca de <strong>41 das 80 questões</strong>, e nenhuma quantidade de Direito Financeiro compensa chegar fraco nelas. A segunda tentação é a de sempre, e é a que o termômetro desmonta: <strong>deixar as quatro pequenas fora do plano</strong>, como se elas ainda valessem os 3 pontos de dez anos atrás, quando nas últimas nove provas elas valeram de 6 a 8. 📌 O encaixe que funciona: as pesadas ocupam o <strong>grosso</strong> dos 117 dias; as quatro pequenas entram como <strong>blocos curtos e tardios</strong>, de novembro em diante, porque o conteúdo delas é fechado, muito literal e esquece rápido. Uma semana boa em Direitos Humanos (Convenção Americana, Comissão e Corte, tratados de que o Brasil é parte) já muda a sua taxa numa matéria em que a média da plataforma é 30%. 🎯 E antes de montar qualquer cronograma, <strong>meça</strong>: esta semana é ideal pra isso, justamente porque não tem nada mais acontecendo. O <a href=\"" +
    APP_URL +
    "/dashboard\" style=\"color:#c8a04a;font-weight:600;\">diagnóstico</a> leva 10 minutos, é de graça e devolve o mapa por matéria; sem ele você monta o plano da pessoa que imagina ser, e não o da que respondeu as questões. Semana que vem tem edital e tem resultado. Esta aqui é sua. 🍀",
  examDays: 117,
  examLabel: "até a 1ª fase do 48º",
}

// Semana do edital do 48º (publicado em 21/9). O edital abre a edição porque tem
// prazo (inscrição de 28/9 a 5/10, abrindo e fechando às 17h); o termômetro vem
// com uma CORREÇÃO da #15, que disse que a cauda cresceu no 38º "e ninguém
// avisou". Avisaram: a OAB anunciou a mudança em 21/03/2023
// (oab.org.br/noticia/60826). O dado da #15 estava certo; a frase, não.
//
// SEM TRAVESSÃO no conteúdo, como na #15.
//
// Edital conferido no PDF oficial (s.oab.org.br/arquivos/2026/09/fb43fb37-...pdf,
// 43 páginas): inscrição e isenção 2.1.2 e 2.6; taxa 2.1.2; boleto até 4/12
// 2.1.2.1; reaproveitamento em 12/11 (2.8.1.1; o comunicado anterior da OAB
// dizia 13/11); 80 questões e 13h às 18h 3.1.1 e 3.4.1; mínimo de 15% 3.4.1.1;
// corte da legislação 3.6.14.4; 40 pontos 4.1.3; cronograma no Anexo.
//
// Grade medida em 22/set/2026 contra o banco inteiro (28 provas, 2.232
// questões), contando questões por matéria em cada prova: 38º ao 47º (9 provas)
// contra 23º ao 37º (15 provas). Os pisos finos de Direitos Humanos e
// Internacional NÃO entram no texto: a soma Ética + DH + Filosofia fica abaixo
// dos 12 do item 3.4.1.1 em várias provas do acervo, o que aponta questão de DH
// classificada em outra matéria. As sete matérias citadas como fixas não têm
// esse problema.
//
// Questão: n = 10 (4 acertos), acima do piso de n>=8, então o título padrão se
// sustenta. Conferida no texto do Planalto: Lei 8.213/91 arts. 26, I (redação da
// Lei 13.846/2019), 65 (redação da LC 150/2015; a original dizia "exceto ao
// doméstico"), 66 e 69; Decreto 3.048/99 art. 82, I e § 3º (redação do Decreto
// 10.410/2020); EC 72/2013; LC 150 de 1º/06/2015.
export const EDICAO_16: NewsletterEdicao = {
  numero: 16,
  subject: "☕ Café com OAB #16: saiu o edital do 48º, e a inscrição abre e fecha às 17h",
  preheader:
    "R$ 350, de 28/9 a 5/10. E a grade de questões por matéria que o edital não publica, medida em 9 provas.",
  intro: [
    "Saiu. 📜 O <strong>edital de abertura do 48º Exame</strong> foi publicado nesta segunda, 21/9, e eu li as 43 páginas pra você não precisar. O essencial cabe numa linha: <strong>inscrição de 28/9 a 5/10, taxa de R$ 350, 1ª fase em 10 de janeiro</strong>. O resto, incluindo um horário que vai pegar gente desprevenida, está na notícia. ⏰",
    "Quarta (23/9) tem o outro marco da semana: o <strong>resultado preliminar da 1ª fase do 47º</strong>. Se você fez a prova de 6/9, é esse o número que importa.",
    "E eu devo uma correção à edição passada. Ela está no termômetro, e acabou virando o achado mais útil desta semana: <strong>a grade de questões por matéria que o edital não publica</strong>. ⚖️",
  ],
  termometro:
    "🟡 <strong>A grade que o edital não imprime.</strong> Começo pela correção: na edição passada eu escrevi que as matérias pequenas cresceram a partir do 38º Exame “e ninguém avisou”. <strong>Avisaram, sim.</strong> Em <strong>março de 2023</strong>, o Conselho Federal da OAB anunciou que o 38º passaria a cobrar <strong>2 questões de Direito Eleitoral, 2 de Financeiro e 2 de Previdenciário</strong>, e que, pra caber tudo nas mesmas 80, <strong>Administrativo, Civil, Processo Civil, Trabalho, Constitucional e Empresarial perderiam uma questão cada</strong>. Os números que eu mostrei estavam certos; a frase, não. 📏 E a correção virou o achado desta semana, porque o nosso acervo reproduz esse anúncio sem que ninguém tenha contado pra ele. Nas <strong>9 provas do 38º ao 47º</strong>, Eleitoral, Financeiro e Previdenciário vieram com <strong>exatamente 2 questões cada, nas nove</strong>. E as seis que perderam uma questão perderam mesmo. Contando o número mais frequente por prova, antes e depois: Civil e Processo Civil passaram de 7 pra 6, Trabalho de 6 pra 5, Empresarial de 5 pra 4; Administrativo firmou em 5 (oito das nove provas); e Constitucional, que sempre oscilou, caiu de <strong>7,9 pra 6,3</strong> de média. 🧩 O edital de segunda lista as 20 matérias e manda 80 questões, mas <strong>não diz quantas de cada</strong>. A prova diz. Desde o 38º, <strong>sete matérias vieram com o mesmo número nas nove provas</strong>: Tributário com 5; Eleitoral, Financeiro, Previdenciário, Ambiental, Consumidor e Filosofia do Direito com 2 cada. Some Ética, que deu 8 em oito das nove, e são <strong>25 das 80 questões com tamanho praticamente conhecido</strong> antes de você abrir o caderno. Filosofia é o caso extremo: <strong>exatamente 2 questões em todas as 28 provas do acervo</strong>, do 18º ao 47º.",
  questao: {
    fonte:
      "FGV · Exame de Ordem XXXIX/2023 · dificuldade média · 6 em cada 10 erraram na plataforma",
    enunciado:
      "Marina, empregada doméstica, é casada com Pedro, trabalhador avulso. Ambos são pessoas de baixa renda. O casal possui 2 (dois) filhos, um com 7 (sete) anos e outro com 15 (quinze) anos, sendo este inválido. Marina contribui para a Previdência Social há 2 (dois) anos e Pedro iniciou a contribuição há 4 (quatro) meses. Diante do caso narrado, assinale a afirmativa correta.",
    alternativas: [
      {
        letra: "A",
        texto: "Pedro não possui a carência mínima para receber o benefício do salário-família.",
      },
      {
        letra: "B",
        texto:
          "Marina e Pedro não fazem jus ao salário-família por possuírem um filho maior de 14 (quatorze) anos.",
      },
      {
        letra: "C",
        texto:
          "Marina e Pedro têm direito ao benefício do salário-família, na proporção do respectivo número de filhos.",
      },
      {
        letra: "D",
        texto:
          "Pedro, na qualidade de trabalhador avulso, não possui direito ao benefício do salário-família.",
      },
    ],
    gabarito: "C",
    comentario:
      "Três artigos da <strong>Lei 8.213/91</strong> resolvem a questão, e cada um derruba uma alternativa errada. O <strong>art. 65</strong> diz quem recebe: “<em>O salário-família será devido, mensalmente, ao segurado empregado, <strong>inclusive o doméstico</strong>, e ao segurado <strong>trabalhador avulso</strong>, na proporção do respectivo número de filhos ou equiparados</em>”. Marina é doméstica e Pedro é avulso: os dois estão no artigo, com nome e sobrenome. Letra D fora. O <strong>art. 66</strong> diz por qual filho: “<em>até 14 (quatorze) anos de idade <strong>ou inválido de qualquer idade</strong></em>”. O de 7 anos conta pela idade; o de 15 conta pela invalidez. Letra B fora. E o <strong>art. 26, I</strong> diz que <strong>independe de carência</strong> a concessão de “<em>pensão por morte, salário-família e auxílio-acidente</em>”, então os 4 meses de contribuição de Pedro não importam. Letra A fora. 🔍 Sobra a C, que é o próprio art. 65 (“<em>na proporção do respectivo número de filhos</em>”). E o detalhe que fecha a conta: quando pai e mãe são segurados empregados, domésticos ou avulsos, <strong>os dois recebem</strong> (Decreto 3.048/99, art. 82, § 3º). Aqui, cada um recebe duas cotas, uma por filho. Resposta: <strong>C</strong>.",
  },
  pegadinha:
    "Repare no desenho: <strong>cada alternativa errada é uma isca plantada no enunciado</strong>. 🎭 Os <strong>4 meses</strong> de contribuição de Pedro estão lá pra você pensar em carência (letra A). Os <strong>15 anos</strong> do filho estão lá pra você lembrar do limite de 14 e passar reto pela palavra “inválido”, que vem logo depois (letra B). E a profissão de Pedro, <strong>trabalhador avulso</strong>, está lá porque avulso não tem patrão fixo, e parece estranho um benefício pago junto com o salário chegar a quem não tem empregador (letra D). Chega, sim: o do avulso pode ser recebido pelo sindicato (art. 69 da Lei 8.213) e é pago pelo sindicato ou pelo órgão gestor de mão de obra, por convênio (art. 82, I, do Decreto 3.048). 🧠 <strong>Fixa assim:</strong> salário-família é benefício de quem tem <strong>alguém pagando junto com a remuneração</strong>: empregado, doméstico e avulso. Na ativa, quem fica de fora é quem contribui por conta própria: contribuinte individual, facultativo e segurado especial. E ele <strong>não pede carência nenhuma</strong>: o que conta é a renda baixa e o filho de até 14 anos, ou inválido de qualquer idade.",
  noticia: {
    titulo: "📰 Tá rolando: o edital do 48º, no que ele muda a sua semana",
    texto:
      "📜 <strong>O edital de abertura do 48º Exame saiu nesta segunda, 21/9.</strong> O que importa agora, com o item do edital entre parênteses pra você conferir: ⏰ <strong>Inscrição das 17h de 28/9 às 17h de 5/10</strong>, horário de Brasília, só pela internet, em oab.fgv.br (2.1.2). Repare no horário: <strong>abre e fecha às 17h</strong>, não à meia-noite. Quem deixar pra noite do dia 5 ficou de fora. 💰 <strong>Taxa de R$ 350,00</strong>, a mesma do 47º. O boleto pode ser pago até <strong>4/12</strong>, com reimpressão até as 17h desse dia, e a FGV não manda boleto por e-mail (2.1.2.1). 🆓 <strong>Isenção</strong> pra quem está inscrito no <strong>CadÚnico</strong>, informando o NIS e enviando a documentação <strong>na mesma janela da inscrição</strong>, 28/9 a 5/10 (2.6). Resultado preliminar em 4/11 e definitivo em 2/12. Quem teve isenção no 47º e faltou à prova precisa justificar a ausência nesse mesmo prazo (2.6.3). 📚 <strong>A lei da sua prova é a de 21/9/2026.</strong> Legislação que entrar em vigor depois da publicação do edital, e alteração posterior a ele, <strong>não é cobrada</strong> (3.6.14.4). 🧮 A prova segue com <strong>80 questões, das 13h às 18h de Brasília</strong>, e aprova quem fizer <strong>40 pontos</strong> (3.1.1 e 4.1.3). O edital garante no mínimo <strong>15% da prova, 12 questões,</strong> de Estatuto da Advocacia, Regulamento Geral e Código de Ética, Direitos Humanos e Filosofia do Direito (3.4.1.1). O que ele não diz é quantas questões vêm de cada matéria; isso está no termômetro. 🗓️ <strong>Depois da prova:</strong> locais em 4/1, gabarito preliminar no mesmo dia 10/1, recurso de 12 a 14/1, resultado preliminar em 27/1, final em 10/2 e <strong>2ª fase em 28/2/2027</strong>. 🔁 Quem passar na 1ª fase do 47º e não fechar a 2ª tem <strong>reaproveitamento</strong> no 48º, com edital complementar previsto pra <strong>12/11</strong> (2.8.1.1). Uma correção pequena aqui também: o calendário anterior da OAB, que citei nas duas últimas edições, dizia 13/11; o edital fixou 12/11. Todas as datas, já atualizadas pelo edital, estão em <a href=\"" +
      APP_URL +
      "/editais/48-exame-oab\" style=\"color:#c8a04a;font-weight:600;\">aprovaoab.app.br/editais/48-exame-oab</a>.",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "A Marina da questão de hoje não teria direito a esse benefício até 2015, e não por interpretação: por <strong>texto expresso</strong>. 📜 A redação original do art. 65 da Lei 8.213/91 dizia que o salário-família era devido ao segurado empregado, “<em><strong>exceto ao doméstico</strong></em>”. A virada veio em duas etapas. Primeiro, a <strong>Emenda Constitucional 72, de 2 de abril de 2013</strong>, a “PEC das Domésticas”, reescreveu o parágrafo único do art. 7º da Constituição e estendeu às trabalhadoras domésticas uma lista de direitos; o salário-família (inciso XII) ficou no grupo dos que dependiam de “<em>condições estabelecidas em lei</em>”. A lei veio dois anos depois: a <strong>Lei Complementar 150, de 1º de junho de 2015</strong>, trocou duas palavras no art. 65. Onde estava “exceto ao doméstico”, passou a estar “<strong>inclusive o doméstico</strong>”. 🔁 Por isso, desconfie de resumo antigo nessa matéria: quem estudou por material anterior a 2015 aprendeu a regra ao contrário, e marcaria a questão de hoje errado com toda a convicção. E vale como lembrete pra semana do edital: o que entrar em vigor depois de 21/9 não cai no 48º, mas o que mudou antes cai, por mais recente que seja. 😉",
  },
  dica:
    "São <strong>110 dias</strong> até 10 de janeiro, e a grade do termômetro serve pra uma coisa: <strong>parar de planejar com média velha</strong>. 🧭 Se o seu cronograma ainda trata Constitucional como matéria de 8 questões e deixa Eleitoral, Financeiro e Previdenciário pro fim como se valessem zero, ele foi montado pra uma prova que mudou em 2023. O número mais frequente de cada matéria desde o 38º: <strong>Ética 8; Constitucional entre 5 e 7; Civil, Processo Civil, Penal e Processo Penal 6; Tributário, Trabalho, Processo do Trabalho e Administrativo 5; Empresarial 4</strong>; e as outras nove com 2 ou 3 cada. 📌 As três que entraram em 2023 somam <strong>6 questões</strong>, o tamanho de Processo Civil inteiro, em conteúdo muito mais curto. Não é motivo pra começar por elas (as pesadas continuam sendo o grosso do plano), mas é motivo pra elas terem <strong>data marcada</strong> no cronograma, e não o tempo que sobrar. 🗓️ E a tarefa da semana que vem é burocrática e inegociável: <strong>segunda, 28/9, depois das 17h, faça a inscrição</strong>, e o pedido de isenção junto, se for o seu caso. Oito dias parecem muito até o dia 5 às 16h50. 🎯 Se você ainda não sabe onde está em cada matéria, o <a href=\"" +
    APP_URL +
    "/dashboard\" style=\"color:#c8a04a;font-weight:600;\">diagnóstico</a> leva 10 minutos, é de graça e devolve o mapa. Boa semana, e boa sorte na quarta pra quem espera o resultado do 47º. 🍀",
  examDays: 110,
  examLabel: "até a 1ª fase do 48º",
}

// Semana da inscrição do 48º (28/9 às 17h até 5/10 às 17h). O perecível abre a
// edição, e o detalhe que a sustenta é de calendário: o resultado FINAL do 47º
// sai em 5/10, o mesmo dia em que a inscrição fecha, e ele só corrige erro
// material (o recurso de 24 e 25/9 era só pra isso).
//
// SEM TRAVESSÃO no conteúdo, como na #15 e na #16 (e agora em todo o texto
// público, decisão do Pedro de 23/set/2026).
//
// Anulação conferida no comunicado da OAB de 23/9 (s.oab.org.br/arquivos/2026/09/
// 37e0b52e-...pdf): questão 47 do caderno tipo 1, Empresarial. Casada pelo texto
// com o caderno oficial (7d502f11-...pdf): é a da duplicata sem data de emissão e
// sem lugar de pagamento. Regra do ponto pra todos: item 5.9 do edital.
//
// Termômetro medido em 28/set/2026: 612 respostas com tempo gravado em
// question_attempts; 443 válidas (3 s a 15 min), de 39 pessoas; 159 abaixo de
// 3 s (26%). Mediana 78 s; 11% acima de 225 s. Terços por tamanho (enunciado +
// alternativas): até 946, 949 a 1.185, 1.195 a 2.146 caracteres; medianas 65,
// 68 e 103 s; acerto 47%, 50% e 49%. São respostas de treino e diagnóstico
// (sessões de no máximo 30 questões), não de simulado, e o texto diz isso.
//
// Questão: 46 do caderno tipo 1 do 47º, gabarito D, conferido no gabarito
// preliminar oficial (s.oab.org.br/arquivos/2026/09/9dceea61-...pdf). Não foi
// anulada. Ninguém respondeu ainda na plataforma, então o título não fala de
// taxa. CDC arts. 1º, 18 § 1º, 19 e 118; ADCT art. 48; CF arts. 5º XXXII e
// 170 V, todos no texto do Planalto.
export const EDICAO_17: NewsletterEdicao = {
  numero: 17,
  subject: "☕ Café com OAB #17: a inscrição do 48º fecha segunda, às 17h",
  preheader:
    "E o resultado final do 47º sai no mesmo dia. Se a sua nota preliminar ficou abaixo de 40, não espere por ele.",
  intro: [
    "A inscrição do <strong>48º Exame</strong> abriu nesta segunda (28/9), às 17h, e fecha na segunda que vem, <strong>5/10, também às 17h</strong>. ⏰ Se a sua prova é a de 10 de janeiro, essa é a tarefa da semana. E não deixe pro último dia, porque o último dia termina às cinco da tarde.",
    "Tem um detalhe de calendário que vai pegar gente: o <strong>resultado final do 47º sai no mesmo dia 5/10</strong>. Quem fez a prova de setembro e ficou abaixo de 40 no resultado preliminar não deve esperar por ele pra se inscrever. O porquê está na notícia, junto com a questão que a OAB anulou. 📌",
    "No termômetro, fui medir uma coisa que quase ninguém olha: <strong>o tempo</strong>. São 443 respostas cronometradas na plataforma, e o resultado muda o que eu diria sobre o relógio da prova. ⚖️",
  ],
  termometro:
    "🟡 <strong>O relógio da prova sobra.</strong> A 1ª fase dá <strong>5 horas pra 80 questões</strong>, já contando o tempo de passar as respostas pra folha: são <strong>3 minutos e 45 segundos por questão</strong>. Medi quanto tempo as pessoas gastam na plataforma em <strong>443 respostas cronometradas</strong>, de 39 pessoas, descartando as dadas em menos de 3 segundos e as que ficaram mais de 15 minutos abertas. A mediana é <strong>1 minuto e 18 segundos</strong>, e só <strong>11%</strong> das respostas passaram de 3min45. Nesse ritmo, as 80 questões levariam menos de duas horas, e a prova dá cinco. ⏱️ Dois achados vêm junto. O primeiro: <strong>enunciado longo não derruba mais que o curto</strong>. Separei as questões em três tamanhos, e as mais longas (1.200 caracteres ou mais, contando as alternativas) levam mais tempo, 1min43 contra pouco mais de 1 minuto das curtas. Mas a taxa de acerto é praticamente a mesma nas três faixas: <strong>47%, 50% e 49%</strong>. O tamanho assusta; não pesa. O segundo achado é menos confortável: <strong>1 em cada 4 respostas foi dada em menos de 3 segundos</strong>, tempo em que não dá pra ler nem a primeira linha. Essas a gente tira do placar, porque não medem nada. Na prova, elas viram ponto perdido.",
  questao: {
    titulo: "🎯 A questão da semana, do 47º Exame",
    fonte: "FGV · Exame de Ordem XLVII/2026 · a prova de 6 de setembro · dificuldade média",
    enunciado:
      "Ana encomendou 2 litros de sorvete de cupuaçu para o seu almoço de aniversário diretamente da fábrica de sorvete Gelado Ltda. Ao receber a encomenda, percebeu que o pote estava leve e, ao questionar o entregador, esse lhe disse que o sabor estava sendo muito pedido e, àquela hora, só restava pouco mais de 1 (um) litro no estoque, razão pela qual estava autorizado a abater o preço. Ana informou que o problema não era o preço, mas sim a quantidade de sobremesa para os convidados. Assistindo ao diálogo, Rita, advogada, ofereceu auxílio jurídico para Ana, que insistia nos 2 litros de sorvete. Diante disso, quanto à orientação a ser prestada por Rita, assinale a afirmativa correta.",
    alternativas: [
      {
        letra: "A",
        texto: "Ana deve permitir que o fabricante apresente outra forma de solução para o problema.",
      },
      {
        letra: "B",
        texto: "Ana deve aceitar o abatimento do preço, ante a opção exercida pelo preposto do fabricante.",
      },
      {
        letra: "C",
        texto: "Ana deve ficar com o pote entregue e nada pagar, ante a alegação de que não há mais o produto.",
      },
      {
        letra: "D",
        texto:
          "Ana deve optar entre abater o preço, pedir a complementação ou a substituição do produto ou, ainda, o desfazimento da compra.",
      },
    ],
    gabarito: "D",
    comentario:
      "O <strong>art. 19 do Código de Defesa do Consumidor</strong> resolve a questão sozinho. Ele trata do <strong>vício de quantidade</strong>, quando o conteúdo é “<em>inferior às indicações constantes do recipiente, da embalagem, rotulagem ou de mensagem publicitária</em>”, e diz que o consumidor pode exigir, “<em><strong>alternativamente e à sua escolha</strong></em>”: <strong>I</strong>, o abatimento proporcional do preço; <strong>II</strong>, a complementação do peso ou medida; <strong>III</strong>, a substituição do produto por outro da mesma espécie; <strong>IV</strong>, a restituição imediata da quantia paga, com correção e sem prejuízo de perdas e danos. 🔍 A letra D é exatamente essa lista, na ordem do artigo: abater, complementar, substituir ou desfazer a compra. E a expressão que decide a questão é “<em>à sua escolha</em>”. A escolha é da Ana, não do entregador. Resposta: <strong>D</strong>.",
  },
  pegadinha:
    "As três erradas têm o mesmo defeito: <strong>tiram a escolha da mão da consumidora</strong>. 🎭 A <strong>letra B</strong> é a mais traiçoeira, porque o abatimento do preço <strong>está</strong> no art. 19 (é o inciso I). O erro é o “<em>ante a opção exercida pelo preposto</em>”: quem escolhe entre as quatro saídas é o consumidor, e ali o entregador escolheu por ela. É a técnica que apareceu na edição #15: uma afirmação verdadeira presa ao sujeito errado. A <strong>letra A</strong> puxa uma regra que existe, mas mora em outro lugar. É o art. 18, § 1º, que dá ao fornecedor até <strong>30 dias pra sanar o vício</strong> antes de o consumidor poder escolher. O art. 19 não dá prazo nenhum ao fornecedor: a escolha é da consumidora, desde já. E a <strong>letra C</strong> não está em artigo nenhum, porque ficar com o produto sem pagar nada não é uma das quatro saídas. 🧠 <strong>Fixa assim:</strong> faltou quantidade, o consumidor escolhe entre quatro saídas (abater, completar, trocar ou devolver), e ninguém escolhe por ele.",
  noticia: {
    titulo: "📰 Tá rolando: a inscrição, a questão anulada e o dia 5/10",
    texto:
      "⏰ <strong>Inscrição do 48º: aberta desde segunda (28/9), às 17h, até segunda que vem, 5/10, às 17h</strong>, horário de Brasília, em oab.fgv.br (edital, item 2.1.2). Taxa de <strong>R$ 350,00</strong>, com boleto pago até 4/12. Quem está no <strong>CadÚnico</strong> pede isenção na mesma janela, com o NIS e a documentação (item 2.6). 📌 <strong>O 47º teve uma questão anulada.</strong> Junto com o resultado preliminar, que saiu na quarta, 23/9, a OAB anulou a <strong>questão 47 do caderno tipo 1</strong> (Direito Empresarial, a da duplicata sem data de emissão e sem lugar de pagamento) e as correspondentes dos outros cadernos. O ponto foi dado a todo mundo. A regra é o item 5.9 do edital, que no 48º diz que a pontuação vai “<em>a todos os examinandos indistintamente, inclusive aos que não tenham interposto recurso</em>”. 🗓️ <strong>E aqui está o detalhe que vai pegar gente:</strong> o <strong>resultado final</strong> da 1ª fase do 47º sai em <strong>5/10</strong>, o mesmo dia em que fecha a inscrição do 48º. Só que o resultado final não reavalia questão: o prazo de recurso contra o preliminar, em 24 e 25/9, era só pra <strong>erro material</strong>, como um nome trocado ou uma soma errada. Então, se a sua nota no preliminar ficou <strong>abaixo de 40</strong>, não espere o dia 5 pra decidir: faça a inscrição no 48º esta semana. Se ficou em <strong>40 ou mais</strong>, a 2ª fase é em <strong>18/10</strong>, com os locais saindo em <strong>9/10</strong>, e cada dia desta semana conta. 🔁 Passou na 1ª fase do 47º e não fechar a 2ª? O reaproveitamento no 48º tem edital complementar previsto pra <strong>12/11</strong>. Todas as datas estão em <a href=\"" +
      APP_URL +
      "/editais/48-exame-oab\" style=\"color:#c8a04a;font-weight:600;\">aprovaoab.app.br/editais/48-exame-oab</a>.",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "O Código de Defesa do Consumidor foi <strong>encomendado pela própria Constituição, com prazo</strong>. 📜 O art. 48 do Ato das Disposições Constitucionais Transitórias diz: “<em>O Congresso Nacional, dentro de <strong>cento e vinte dias</strong> da promulgação da Constituição, elaborará código de defesa do consumidor</em>”. A Constituição foi promulgada em 5 de outubro de 1988, então os 120 dias venceriam no começo de fevereiro de 1989. O código saiu em <strong>11 de setembro de 1990</strong> (Lei 8.078), quase dois anos depois, e ainda ganhou <strong>180 dias</strong> pra entrar em vigor (art. 118). ⏳ A defesa do consumidor aparece em mais dois lugares da Constituição: é <strong>direito fundamental</strong> (art. 5º, XXXII: “<em>o Estado promoverá, na forma da lei, a defesa do consumidor</em>”) e <strong>princípio da ordem econômica</strong> (art. 170, V). E o próprio CDC faz questão de dizer de onde veio: o <strong>art. 1º</strong> declara que as normas dele são “<em>de ordem pública e interesse social</em>”, nos termos exatamente desses três dispositivos. Não é um favor do legislador ao consumidor; é uma ordem da Constituição, cumprida com atraso. E um detalhe de calendário pra fechar: segunda, 5/10, o dia em que a inscrição do 48º fecha, a Constituição faz <strong>38 anos</strong>. 😉",
  },
  dica:
    "São <strong>103 dias</strong> até 10 de janeiro. 🧭 A primeira coisa desta semana não é estudar, é <strong>fazer a inscrição</strong>, até segunda às 17h. A segunda é usar o termômetro a seu favor. Se o seu ritmo for parecido com o da plataforma, vai sobrar tempo na prova, e tempo que sobra só vale alguma coisa se virar <strong>releitura</strong>. Um jeito simples de treinar isso desde já: responda, marque as questões em que ficou em dúvida, e só no fim volte a elas, relendo o comando antes das alternativas (a questão pede a afirmativa correta ou a incorreta?). 📌 E uma ressalva honesta sobre o número de hoje: ele vem do treino e do diagnóstico, que são sessões de no máximo 30 questões. Na prova são cinco horas seguidas, e a 60ª questão não é lida com a mesma cabeça da 6ª. Por isso o simulado completo, <strong>no horário da prova, das 13h às 18h</strong>, continua sendo o treino que mais se parece com o dia. E se você é do time das respostas em 3 segundos: na plataforma elas só somem do placar; na prova, custam ponto. 🎯 Pra saber por onde começar os 103 dias, o <a href=\"" +
    APP_URL +
    "/dashboard\" style=\"color:#c8a04a;font-weight:600;\">diagnóstico</a> leva 10 minutos e devolve o mapa por matéria, de graça. Boa semana, e boa inscrição. 🍀",
  examDays: 103,
  examLabel: "até a 1ª fase do 48º",
}

// Semana depois do prazo. A inscrição do 48º fechou às 17h de 5/10 e o resultado
// definitivo da 1ª fase do 47º saiu às 16h05 do mesmo dia (oab.org.br/noticia/
// 64652). Nenhuma prorrogação na lista de notícias do portal do Exame, conferida
// na noite de 5/10.
//
// SEM TRAVESSÃO no conteúdo (decisão do Pedro de 23/set/2026).
//
// Termômetro medido em 5/out/2026 (scratchpad/comando18.cjs). Frase de comando de
// cada uma das 2.232 questões: o trecho a partir do último verbo de comando
// (assinale, marque, indique...), ou a última frase quando não há verbo (572
// questões terminam em frase aberta). Controles sintéticos: o classificador de
// negação pega "incorreta", "NÃO" e "exceto" e deixa passar "correta". Das 17
// suspeitas, 15 eram "não" de narrativa (inspeção manual, uma por uma); sobram 2
// comandos invertidos, no 21º (Trabalho, "indique aquele que não é devido") e no
// 43º (Financeiro, "o Poder Executivo estadual não poderá"). Zero comandos com
// "incorreta", "exceto", "errada" ou "falsa". 1.178 terminam em "assinale a
// afirmativa correta"; 1.500 têm "correta", "correto" ou "corretamente" (1.420
// sem contar "correto", que aparece em 80, como "seria correto afirmar").
//
// Questão: 23 do caderno tipo 3 do 43º (prova de 27/4/2025), casada pelo texto
// com o caderno oficial (s.oab.org.br/arquivos/2025/04/f357a8e2-...pdf). Gabarito
// definitivo D (s.oab.org.br/arquivos/2025/05/2d003602-...pdf); não foi anulada
// (as anuladas do tipo 3 são a 6 e a 71). O banco grava ano 2024 pra essa
// edição; a prova foi em 2025, e é isso que a fonte diz. Ninguém respondeu essa
// questão na plataforma, então o título não fala de taxa. LRF arts. 19, 20, 21,
// 23, 25 e 42 conferidos no texto do Planalto, descartada a redação riscada.
//
// Edital do 48º: homologação só depois do pagamento (2.1.2); reimpressão do
// boleto até 17h de 4/12, e a FGV e a OAB "não enviarão boleto bancário por
// e-mail" (2.1.2.1). Link falso: oab.org.br/noticia/64648 (1/10). 1º turno das
// eleições em 4/10: TSE.
export const EDICAO_18: NewsletterEdicao = {
  numero: 18,
  subject: "☕ Café com OAB #18: em 28 provas, a FGV nunca pediu a incorreta",
  preheader:
    "Contei os comandos das 2.232 questões do acervo. E a questão de hoje é uma das duas que viram a pergunta do avesso.",
  intro: [
    "Segunda foi dia de prazo e de resultado. A inscrição do <strong>48º Exame</strong> fechou às 17h, e o <strong>resultado definitivo da 1ª fase do 47º</strong> saiu uma hora antes, às 16h05. Se você se inscreveu, ainda falta um passo pra inscrição valer; se passou no 47º, faltam <strong>12 dias</strong> pra 2ª fase. Os dois estão na notícia. 📌",
    "No termômetro, fui checar uma dica que eu mesmo dei na edição passada: reler o comando pra ver se a questão pede a afirmativa correta ou a incorreta. Contei os comandos das <strong>2.232 questões</strong> do acervo, e a resposta está no assunto deste e-mail. 🔎",
    "E a questão da semana é uma raridade: uma das <strong>duas</strong>, em 28 provas, em que a FGV virou a pergunta do avesso. É de <strong>Direito Financeiro</strong>, sobre a Lei de Responsabilidade Fiscal, e a curiosidade conta o que essa lei tem a ver com a eleição de domingo. ⚖️",
  ],
  termometro:
    "🟡 <strong>A pergunta é sempre a mesma.</strong> Na edição passada, a dica mandava reler o comando antes das alternativas pra conferir se a questão pede a afirmativa correta ou a incorreta. Fui ver se essa dúvida existe na OAB. Separei a frase de comando de cada uma das <strong>2.232 questões das 28 provas do acervo</strong>, entre o 18º e o 47º Exame, e li uma por uma as que traziam qualquer palavra de negação. 🔎 O resultado: a FGV <strong>não pediu a alternativa incorreta nenhuma vez</strong>. Nenhum comando com “incorreta”, “exceto”, “errada” ou “falsa”. <strong>1.178 questões, 53% do acervo, terminam com as mesmas quatro palavras: “assinale a afirmativa correta”</strong>. Somando as variações, como “assinale a opção que apresenta, corretamente, a orientação”, <strong>2 em cada 3 comandos</strong> trazem “correta”, “correto” ou “corretamente”. O resto pede a opção que responde ao caso, ou termina numa frase aberta que a alternativa completa, do tipo “você, como advogado(a), responde que”. 🔁 E a negação? Apareceu <strong>duas vezes em 28 provas</strong>, sempre com um “não” dentro do comando: no 21º Exame (“indique aquele que <strong>não</strong> é devido pela empresa”) e no 43º (“o Poder Executivo estadual <strong>não</strong> poderá”). Mesmo nessas duas, a resposta certa é uma afirmação verdadeira: a FGV perguntou pelo que não pode e pelo que não é devido, e não pela alternativa errada. A do 43º é a questão desta semana. 🎯 Na OAB, procurar “incorreta” no comando é gastar atenção onde a FGV não esconde nada. A pegadinha mora no caso e nas palavras pequenas das alternativas.",
  questao: {
    titulo: "🎯 A questão da semana: uma das duas",
    fonte: "FGV · Exame de Ordem XLIII/2025 · a prova de 27 de abril · dificuldade alta",
    enunciado:
      "O Estado Beta, no último ano, ultrapassou o limite de despesa total de pessoal, que, segundo a Lei de Responsabilidade Fiscal (LRF), é de, no máximo, 60% da Receita Corrente Líquida (RCL). Por falta de gestão responsável, apesar de os demais Poderes e órgãos autônomos terem se enquadrado dentro dos respectivos percentuais fixados como limites individuais, o Poder Executivo Estadual ainda não conseguiu alcançar a redução determinada pela própria LRF, dentro do prazo por ela estipulado, para atender ao percentual máximo de 49% da RCL, fixado como limite individual de despesas com pessoal para o Poder Executivo Estadual. Diante desse cenário, à luz da Lei de Responsabilidade Fiscal, o Poder Executivo estadual não poderá",
    alternativas: [
      {
        letra: "A",
        texto: "realizar qualquer operação de crédito, apenas.",
      },
      {
        letra: "B",
        texto:
          "receber transferências voluntárias (exceto nas áreas de educação, saúde e assistência social), mas poderá obter garantia de outro ente, bem como poderá contratar operações de crédito.",
      },
      {
        letra: "C",
        texto:
          "obter garantia de outro ente, nem contratar operações de crédito, ressalvadas as que visem à redução das despesas com pessoal, mas poderá receber transferências voluntárias em quaisquer áreas.",
      },
      {
        letra: "D",
        texto:
          "receber transferências voluntárias (exceto nas áreas de educação, saúde e assistência social), nem obter garantia de outro ente, nem contratar operações de crédito, ressalvadas as destinadas ao pagamento da dívida mobiliária e as que visem à redução das despesas com pessoal.",
      },
    ],
    gabarito: "D",
    comentario:
      "A regra está no <strong>art. 23 da Lei de Responsabilidade Fiscal</strong> (LC 101/2000), e os números do caso também estão na lei: os 60% do Estado vêm do art. 19, II, e os 49% do Executivo estadual, do art. 20, II, “c”. Quem passa do limite tem <strong>dois quadrimestres</strong> pra eliminar o excesso, pelo menos um terço no primeiro (art. 23, caput). Se não conseguir, o <strong>§ 3º</strong> diz que, “<em>enquanto perdurar o excesso</em>”, o Poder ou órgão “<em>não poderá</em>”: <strong>I</strong>, “<em>receber transferências voluntárias</em>”; <strong>II</strong>, “<em>obter garantia, direta ou indireta, de outro ente</em>”; <strong>III</strong>, “<em>contratar operações de crédito, ressalvadas as destinadas ao pagamento da dívida mobiliária e as que visem à redução das despesas com pessoal</em>”. Falta a ressalva do parêntese, e ela mora em outro artigo: o <strong>art. 25, § 3º</strong> tira da suspensão as transferências voluntárias “<em>relativas a ações de educação, saúde e assistência social</em>”. 🔍 A letra D é a soma exata dos dois artigos: as três proibições, as duas ressalvas da operação de crédito e a exceção das transferências. Resposta: <strong>D</strong>.",
  },
  pegadinha:
    "Num comando negativo, cada alternativa é uma <strong>lista de proibições</strong>, e as três erradas estragam a lista de jeitos diferentes. 🎭 A <strong>letra A</strong> erra duas vezes em seis palavras: o “<em>qualquer</em>” apaga as duas ressalvas da operação de crédito, e o “<em>apenas</em>” apaga as outras duas proibições. As <strong>letras B e C</strong> começam com uma proibição verdadeira e depois contrabandeiam uma permissão com “<em>mas poderá</em>”. A B libera a garantia e a operação de crédito, que são os incisos II e III. A C libera as transferências “<em>em quaisquer áreas</em>”, que é o inciso I, e ainda esquece uma das duas ressalvas da operação de crédito, a da dívida mobiliária. É o tipo de questão em que o “não” do comando cobra caro: no meio da terceira alternativa, quem lê depressa já perdeu a conta do que pode e do que não pode. 🧠 <strong>Fixa assim:</strong> estourou o limite de pessoal e não reduziu no prazo, o Poder fica sem três coisas: <strong>transferência voluntária</strong> (menos educação, saúde e assistência social), <strong>garantia de outro ente</strong> e <strong>operação de crédito</strong> (menos a que paga a dívida mobiliária e a que reduz a despesa com pessoal).",
  noticia: {
    titulo: "📰 Tá rolando: inscrição fechada, resultado final e 12 dias pra 2ª fase",
    texto:
      "✅ <strong>Resultado definitivo da 1ª fase do 47º: saiu segunda (5/10), às 16h05</strong>, no site da OAB, com consulta individual pela FGV. Quem passou faz a <strong>2ª fase no domingo, 18/10</strong>; os locais de prova saem na <strong>sexta, 9/10</strong>, e o resultado preliminar da 2ª fase está previsto pra 12/11. 🔒 <strong>Inscrição do 48º: encerrada segunda, às 17h.</strong> Até a noite de segunda, o portal do Exame de Ordem não tinha anunciado prorrogação. 💰 <strong>Se você se inscreveu, ainda falta pagar.</strong> O edital é direto: “<em>a homologação da inscrição somente se dará após o pagamento da taxa de inscrição</em>”, de R$ 350,00 (item 2.1.2). O boleto pode ser reimpresso até as <strong>17h de 4/12</strong>, pra pagamento no mesmo dia, “<em>impreterivelmente</em>” (2.1.2.1); se houver feriado ou banco fechado na sua cidade, a regra é antecipar (2.1.2.1.1). ⚠️ <strong>Cuidado com boleto que chega por fora.</strong> Na quinta (1/10), a OAB alertou para um <strong>link falso</strong> circulando com a inscrição do 48º e pediu que os candidatos acessem “<em>exclusivamente o site oficial</em>” da FGV, oab.fgv.br, conferindo o endereço antes de digitar dados pessoais. E o mesmo item 2.1.2.1 avisa que a FGV e a OAB “<em>não enviarão boleto bancário por e-mail</em>”. Boleto que chegou por e-mail não veio delas. 🔁 Passou na 1ª fase do 47º e não fechar a 2ª? O edital complementar do reaproveitamento no 48º sai em <strong>12/11</strong>. Todas as datas estão em <a href=\"" +
      APP_URL +
      "/editais/48-exame-oab\" style=\"color:#c8a04a;font-weight:600;\">aprovaoab.app.br/editais/48-exame-oab</a>.",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "A lei da questão de hoje <strong>muda de regra no fim do mandato</strong>, e domingo, 4/10, foi o 1º turno da eleição pra presidente, governador, senador e deputado. 🗳️ Três dispositivos da LRF cuidam desse momento. O primeiro é parente direto da questão: pelo <strong>art. 23, § 4º</strong>, as três proibições do § 3º “<em>aplicam-se imediatamente se a despesa total com pessoal exceder o limite no primeiro quadrimestre do último ano do mandato</em>”. Ou seja: no último ano, não existem os dois quadrimestres pra se ajustar. O segundo é o <strong>art. 21, II</strong>, na redação da Lei Complementar 173/2020: é “<em>nulo de pleno direito</em>” o ato “<em>de que resulte aumento da despesa com pessoal nos 180 (cento e oitenta) dias anteriores ao final do mandato</em>”, e o § 1º manda aplicar a regra “<em>inclusive durante o período de recondução ou reeleição</em>”. O terceiro é o <strong>art. 42</strong>: nos “<em>últimos dois quadrimestres do seu mandato</em>”, o titular do Poder não pode “<em>contrair obrigação de despesa que não possa ser cumprida integralmente dentro dele</em>”, nem deixar parcelas pro ano seguinte sem dinheiro em caixa pra pagar. 🧾 As três miram o mesmo alvo: a conta que sobra pro sucessor. E pra prova ficam três números: <strong>180 dias</strong> (art. 21), <strong>dois quadrimestres</strong> (art. 42) e o <strong>primeiro quadrimestre do último ano</strong> (art. 23, § 4º). 😉",
  },
  dica:
    "São <strong>96 dias</strong> até 10 de janeiro. 🧭 A lição do termômetro cabe numa troca de hábito: <strong>pare de caçar “incorreta” no comando</strong>, porque em 28 provas ela não apareceu. Gaste essa atenção em três lugares: no <strong>caso</strong>; nas <strong>palavras que mudam o tamanho de uma alternativa</strong>, como “apenas”, “qualquer”, “em quaisquer” e “mas poderá”, que derrubaram três alternativas da questão de hoje; e, nas raras vezes em que ele aparece, no <strong>“não” do comando</strong>, que vira a pergunta inteira. 📌 A tarefa da semana é burocrática: se você se inscreveu no 48º, <strong>pague o boleto</strong>. O prazo vai até 4/12, mas inscrição sem pagamento não é homologada, e não há o que ganhar esperando. Boleto, só pelo oab.fgv.br. 🎯 Se você passou na 1ª fase do 47º, boa 2ª fase no domingo, 18/10. E se está começando os 96 dias, o <a href=\"" +
    APP_URL +
    "/dashboard\" style=\"color:#c8a04a;font-weight:600;\">diagnóstico</a> leva 10 minutos e devolve o mapa por matéria, de graça. Boa semana. 🍀",
  examDays: 96,
  examLabel: "até a 1ª fase do 48º",
}

// Semana entre os dois turnos (1º em 4/10, 2º em 25/10, TSE) e da 2ª fase do 47º
// (18/10, 13h; locais em 9/10: examedeordem.oab.org.br/Noticias/Noticia/64675).
// A edição é de Direito Eleitoral.
//
// SEM TRAVESSÃO no conteúdo (decisão do Pedro de 23/set/2026).
//
// O termômetro NÃO usa taxa de acerto, de propósito. Medido em 12/out/2026:
// Eleitoral tem 25 respostas válidas na plataforma; as 18 de treino (16 certas,
// 89%) são de 2 pessoas, e o diagnóstico, com 6 pessoas, dá 33%. O "84%" do
// ranking por matéria é de duas pessoas, não da base (Filosofia, n=30, é de UMA).
// O termômetro é a própria prova: as 18 questões de Eleitoral do 38º ao 47º (2 por
// exame), lidas uma por uma e separadas pelo que cobram: 6 ações e prazos (41º
// RCED; 43º captação e AIJE; 44º AIME; 47º impugnação de registro e captação), 4
// dinheiro (38º honorários como gasto; 40º prestação de contas; 41º FEFC; 45º
// Fundo Partidário), 3 partidos e alianças (38º federação; 39º autonomia e
// coligação), 3 propaganda (40º prévias na TV; 42º e 44º imprensa escrita), 1
// conduta vedada (45º) e 1 alistamento (42º). A classificação é leitura nossa,
// não o campo topic_id do banco.
//
// Questão: 20 do caderno tipo 1 do 47º (prova de 6/9/2026), casada pelo texto com
// o caderno oficial (s.oab.org.br/arquivos/2026/09/7d502f11-...pdf). Gabarito
// definitivo B (s.oab.org.br/arquivos/2026/09/572dc8e2-...pdf); não foi anulada
// (no tipo 1, só a 47). Uma resposta na plataforma: o título não fala de taxa.
// Captação ilícita (art. 41-A) NÃO é crime: é ilícito eleitoral com multa e
// cassação; o crime é a corrupção eleitoral do art. 299 do Código Eleitoral.
// Lei 9.504/97 arts. 2º, 41-A e 43; LC 64/90 art. 22, XVI; Código Eleitoral arts.
// 222 e 224; CF arts. 14 § 10 e 77 § 2º: texto vigente do Planalto, sem a redação
// riscada. No § 3º do art. 224 o Planalto risca "após o trânsito em julgado" (ADI
// 5.525): não citar.
export const EDICAO_19: NewsletterEdicao = {
  numero: 19,
  subject: "☕ Café com OAB #19: em Eleitoral, a FGV repete a pergunta",
  preheader:
    "Li as 18 questões de Eleitoral desde o 38º. Um terço é sobre qual ação cabe e até quando. E a 2ª fase do 47º é domingo.",
  intro: [
    "Domingo passado foi o 1º turno, e o 2º, onde houver, é no dia 25. 🗳️ Então esta edição é de <strong>Direito Eleitoral</strong>, que desde o 38º Exame vale <strong>2 questões fixas</strong> em toda prova. Li as 18 que a FGV fez desde então pra ver o que ela cobra, e a resposta cabe numa frase: <strong>qual ação cabe e até quando</strong>.",
    "E tem um detalhe que eu não esperava: <strong>a FGV repete</strong>. A questão da semana é a mais recente de um par, a mesma regra cobrada no 43º e no 47º, com a mesma resposta. 🔁",
    "Pra quem passou na 1ª fase do 47º: a 2ª fase é <strong>domingo, 18/10, às 13h</strong>. Os locais saíram na sexta, e o que a OAB orienta está na notícia. 📌",
  ],
  termometro:
    "🟡 <strong>O que a FGV cobra em Eleitoral.</strong> Desta vez o termômetro não é a taxa de acerto da plataforma: Eleitoral tem poucas respostas aqui, a maioria delas de duas pessoas, e isso mede essas duas pessoas, não a matéria. O dado firme é a própria prova. Desde o 38º, Eleitoral vale exatamente 2 questões por exame, e eu li as <strong>18 questões do 38º ao 47º</strong>, uma por uma, separando pelo que cada uma cobra. 📋 <strong>6 de 18, uma em cada três, perguntam qual ação eleitoral cabe e até quando</strong>: impugnação de registro, investigação judicial eleitoral (AIJE), representação por captação ilícita de sufrágio, recurso contra a expedição de diploma (RCED) e ação de impugnação de mandato eletivo (AIME). Depois vêm <strong>dinheiro</strong> (4: fundo partidário, fundo de campanha, gastos e prestação de contas), <strong>partidos e alianças</strong> (3: federação, coligação e escolha de candidatos) e <strong>propaganda</strong> (3), e fecham uma de conduta vedada e uma de alistamento. 🔁 E duas regras caíram duas vezes, com a mesma resposta. A <strong>captação ilícita de sufrágio</strong> caiu no 43º e de novo no 47º, as duas resolvidas pela representação que vai até a diplomação. A <strong>propaganda paga em jornal</strong> caiu no 42º e no 44º, as duas com a mesma resposta: permitida até a antevéspera da eleição. Em nove provas, 4 das 18 questões foram repeteco.",
  questao: {
    titulo: "🎯 A questão da semana: a regra que caiu duas vezes",
    fonte: "FGV · Exame de Ordem XLVII/2026 · a prova de 6 de setembro · dificuldade média",
    enunciado:
      "Uma emissora de televisão divulgou ampla reportagem a respeito da conduta de João na eleição do ano Y, candidato com registro deferido para concorrer ao cargo de Deputado Estadual pelo partido político Sigma, que fora filmado enquanto conversava com Pedro, eleitor com domicílio eleitoral no mesmo Estado de João. Nessa conversa, João afirmou que, caso Pedro lhe confiasse o voto na eleição a ser realizada em outubro do referido ano, teria os recursos necessários para pintar a casa dele. Ao tomar conhecimento do teor da reportagem, o presidente do diretório estadual do partido político Beta o consultou como advogado(a) em relação à caracterização, ou não, da captação ilícita de sufrágio vedada pela Lei nº 9.504/1997, de modo a ensejar a cassação do registro de João. Quanto à orientação jurídica a ser dada, assinale a afirmativa correta.",
    alternativas: [
      {
        letra: "A",
        texto: "Não houve pedido explícito de voto, logo o dolo de João não está caracterizado.",
      },
      {
        letra: "B",
        texto:
          "É cabível o ajuizamento de representação por captação ilícita de sufrágio, desde que isso seja feito até a data da diplomação.",
      },
      {
        letra: "C",
        texto:
          "Desde que seja demonstrado que Pedro aceitou a oferta de João, está caracterizada a captação ilícita de sufrágio, que observará a mesma sistemática afeta à investigação judicial eleitoral.",
      },
      {
        letra: "D",
        texto:
          "Como a solicitação de João foi direcionada a um único eleitor, a conduta não apresenta potencialidade para comprometer a normalidade da eleição, logo não está configurada a captação ilícita de sufrágio.",
      },
    ],
    gabarito: "B",
    comentario:
      "A resposta inteira está no <strong>art. 41-A da Lei 9.504/97</strong>, a Lei das Eleições. O caput descreve a conduta: o candidato “<em>doar, oferecer, prometer, ou entregar, ao eleitor, com o fim de obter-lhe o voto, bem ou vantagem pessoal de qualquer natureza</em>”, “<em>desde o registro da candidatura até o dia da eleição</em>”, sob pena de multa e “<em>cassação do registro ou do diploma</em>”. João tinha registro deferido e prometeu pintar a casa de Pedro em troca do voto: está tudo ali. E o <strong>§ 3º</strong> dá o prazo que a letra B repete: a representação “<em>poderá ser ajuizada até a data da diplomação</em>”. 🔍 É a mesma resposta da questão do 43º, a dos três sacos de cimento: a FGV trocou o presente, de cimento pra pintura, e manteve a regra. Resposta: <strong>B</strong>.",
  },
  pegadinha:
    "As três erradas fazem a mesma coisa: <strong>inventam um requisito que a lei não pede</strong>. 🎭 A <strong>letra A</strong> exige pedido explícito de voto, e o <strong>§ 1º</strong> diz o contrário com todas as letras: “<em>é desnecessário o pedido explícito de votos, bastando a evidência do dolo, consistente no especial fim de agir</em>”. A <strong>letra C</strong> exige que Pedro aceite a oferta, mas o caput pune quem <strong>promete</strong>: a conduta de quem oferece não depende do sim de quem recebe. E repare no truque da C: a segunda metade é verdadeira, porque a captação ilícita segue mesmo o procedimento do art. 22 da Lei Complementar 64/90, o da investigação judicial eleitoral. A meia-verdade está lá pra você engolir a condição falsa junto. A <strong>letra D</strong> exige “potencialidade” de afetar a eleição, mas o caput fala em “<em>ao eleitor</em>”, no singular: o que a lei protege é o voto de cada um, e não o placar. Nem pro abuso de poder a lei pede isso desde 2010: o art. 22, XVI, da mesma lei complementar manda considerar “<em>apenas a gravidade das circunstâncias</em>”, e não “<em>a potencialidade de o fato alterar o resultado da eleição</em>”. 🧠 <strong>Fixa assim:</strong> prometeu, ofereceu, doou ou entregou vantagem a um eleitor em troca do voto, entre o registro e a eleição, é captação ilícita. Não precisa pedir o voto com todas as letras, não precisa o eleitor aceitar e não precisa mudar o resultado. E a representação vai <strong>até a diplomação</strong>.",
  noticia: {
    titulo: "📰 Tá rolando: 2ª fase do 47º no domingo, às 13h",
    texto:
      "🗓️ <strong>2ª fase do 47º: domingo, 18/10, às 13h</strong>, horário de Brasília. Os locais de prova saíram na <strong>sexta (9/10)</strong>, e a consulta é individual, pelo link na página de acompanhamento do Exame de Ordem. A OAB pede que cada examinando chegue ao local “<em>com antecedência mínima de uma hora e meia</em>” do início, e o <strong>gabarito preliminar sai no mesmo dia</strong>. O resultado preliminar da 2ª fase está previsto pra <strong>12/11</strong>. 📌 <strong>48º:</strong> a inscrição está encerrada, e ela só é homologada com o pagamento da taxa (edital, item 2.1.2). O boleto vence em <strong>4/12</strong>, e o próximo marco do calendário é o edital complementar do reaproveitamento, em <strong>12/11</strong>. 🗳️ E fora da OAB: o <strong>2º turno</strong>, onde houver, é em <strong>25/10</strong>. Todas as datas do 48º estão em <a href=\"" +
      APP_URL +
      "/editais/48-exame-oab\" style=\"color:#c8a04a;font-weight:600;\">aprovaoab.app.br/editais/48-exame-oab</a>.",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "Todo 2º turno traz de volta a corrente de que, <strong>se mais da metade dos eleitores votar nulo, a eleição é anulada</strong>. Não é, e a lei explica por quê. 🗳️ O voto nulo nem entra na conta. No 1º turno, vence quem tem a maioria absoluta dos votos, “<em>não computados os em branco e os nulos</em>” (Constituição, <strong>art. 77, § 2º</strong>, e Lei das Eleições, <strong>art. 2º</strong>); no 2º, quem tem “<em>a maioria dos votos válidos</em>” (art. 2º, § 1º). A confusão vem do <strong>art. 224 do Código Eleitoral</strong>, que manda marcar nova eleição “<em>se a nulidade atingir a mais de metade dos votos</em>”. Só que essa nulidade é outra coisa: é o voto que a <strong>Justiça Eleitoral anula</strong>. E o <strong>art. 222</strong> do mesmo código diz quando: a votação é anulável quando “<em>viciada de falsidade, fraude, coação</em>” ou por “<em>captação de sufrágios vedado por lei</em>”. 🔗 Ou seja: o voto nulo que o eleitor digita não anula nada, mas o voto comprado, como o da questão de hoje, pode. E desde 2015 há uma regra a mais (§ 3º do art. 224): quando a Justiça Eleitoral indefere o registro, cassa o diploma ou tira o mandato de quem venceu uma eleição majoritária, há nova eleição, “<em>independentemente do número de votos anulados</em>”. Em 2022, o TSE resumiu assim: votos em branco ou nulos “<em>não são transferidos para o vencedor nem cancelam uma eleição</em>”. 😉",
  },
  dica:
    "São <strong>89 dias</strong> até 10 de janeiro. 🧭 Em Eleitoral, o termômetro vira método: monte uma <strong>tabela das ações eleitorais</strong> com três colunas, <strong>o que ataca, quem pode propor e até quando</strong>, e preencha com a lei aberta. Duas linhas a lei já entrega prontas: a representação por captação ilícita vai <strong>até a diplomação</strong> (art. 41-A, § 3º, da Lei 9.504/97), e a ação de impugnação de mandato eletivo, <strong>até 15 dias depois dela</strong> (art. 14, § 10, da Constituição). Um terço das questões de Eleitoral desde o 38º sai dessa tabela, e são duas questões que não mudam de tamanho de uma prova pra outra. 📌 No 48º, o boleto vence em 4/12, e sem pagamento a inscrição não vale. Se você passou na 1ª fase do 47º: boa prova no domingo, e chegue com uma hora e meia de folga. 🎯 Pra saber onde você está em cada matéria, o <a href=\"" +
    APP_URL +
    "/dashboard\" style=\"color:#c8a04a;font-weight:600;\">diagnóstico</a> leva 10 minutos e é de graça. Boa semana. 🍀",
  examDays: 89,
  examLabel: "até a 1ª fase do 48º",
}

// Semana depois da 2ª fase do 47º (18/10) e antes do 2º turno (25/10). A edição é
// de Filosofia do Direito.
//
// SEM TRAVESSÃO no conteúdo (decisão do Pedro de 23/set/2026).
//
// Termômetro medido em 19/out/2026 (scratchpad/filosofia20b.cjs), sem taxa de
// acerto: Filosofia tem n=30 na plataforma, de UMA pessoa. Filosofia tem exatamente
// 2 questões em cada uma das 28 provas do acervo (56). Contado o autor que é o
// ASSUNTO da questão (nome no enunciado; nome que só aparece em alternativa não
// conta). Bobbio 9 (18, 20, 22, 25, 29, 32, 33, 35, 36; cinco citam a "Teoria do
// Ordenamento Jurídico" pelo nome; a do 18º cobra os critérios hierárquico,
// cronológico e da especialidade), Kant 5, Reale 4, Aristóteles 4, Rousseau 4,
// Dworkin 3, Locke 3. As questões sem autor detectado foram lidas à mão: Larenz no
// 18º, O Federalista no 33º, interpretação no 44º e no 45º, jusnaturalismo x
// positivismo no 47º. O 46º, que falta no acervo, foi conferido no caderno oficial
// (tipo 3, s.oab.org.br/arquivos/2026/05/c58cbc52-...pdf): a questão 9 pergunta a
// técnica que o STF usou pra suprir a falta de lei (greve dos servidores), sem
// autor; a 10 é de Tercio Sampaio Ferraz Junior. Sem Bobbio. Controle positivo do
// detector: no caderno do 47º ele acha Rousseau. Conclusão: nenhum Bobbio do 37º ao
// 47º (11 provas), e do 44º ao 47º uma das duas questões de cada prova sem autor.
//
// Questão: 10 do caderno tipo 1 do 47º (prova de 6/9/2026), casada pelo texto com
// o caderno oficial; gabarito definitivo C (s.oab.org.br/arquivos/2026/09/
// 572dc8e2-...pdf); não foi anulada. Rousseau citado do original de 1762 no
// Wikisource (Livro II, cap. III, IV e VI; Livro IV, cap. II), em tradução livre
// nossa, e o texto avisa isso. Notícia: examedeordem.oab.org.br/Noticias/Noticia/
// 64694 (18/10).
export const EDICAO_20: NewsletterEdicao = {
  numero: 20,
  subject: "☕ Café com OAB #20: Bobbio sumiu da prova de Filosofia",
  preheader:
    "Contei os autores das 56 questões de Filosofia do acervo. O mais cobrado não cai há 11 provas. E a questão de hoje é sobre vontade geral e maioria.",
  intro: [
    "Domingo foi a 2ª fase do 47º, e o padrão de respostas preliminar saiu no mesmo dia. Pra quem fez a prova, o calendário até o resultado está na notícia. 📌",
    "No termômetro, a matéria mais estável da prova: <strong>Filosofia do Direito</strong>, que vale 2 questões fixas em todas as provas. Contei <strong>quais autores a FGV cobra</strong> nas 56 questões do acervo, e o mais cobrado de todos tem uma particularidade: <strong>parou de cair</strong>. 📚",
    "E a questão da semana é de Rousseau, sobre a diferença entre <strong>vontade geral e vontade da maioria</strong>. A 5 dias do 2º turno, o assunto não podia ser mais oportuno. 🗳️",
  ],
  termometro:
    "🟡 <strong>Quem a FGV cobra em Filosofia.</strong> Filosofia do Direito é a matéria mais estável da prova: <strong>exatamente 2 questões em cada uma das 28 provas do acervo</strong>, 56 no total. Li cada uma e anotei o autor que é o assunto da questão, sem contar nome que só aparece em alternativa errada. 📚 O campeão é <strong>Norberto Bobbio</strong>, assunto de <strong>9 das 56</strong>, cinco delas citando pelo nome o mesmo livro, a “Teoria do Ordenamento Jurídico” (antinomias, lacunas, a unidade do ordenamento). Depois vêm <strong>Kant</strong> (5), <strong>Reale, Aristóteles e Rousseau</strong> (4 cada), <strong>Dworkin e Locke</strong> (3 cada). 📉 Só que as nove de Bobbio estão todas entre o 18º e o 36º Exame, uma a cada duas provas, e <strong>do 37º ao 47º ele não aparece em nenhuma</strong>: são 11 provas seguidas. O 46º, que falta no nosso acervo, eu conferi direto no caderno oficial. Quem aparece agora: Kant (37º, 40º e 43º), Kelsen (40º e 41º), Reale (39º e 43º), Aristóteles (39º e 42º), Rousseau (45º e 47º) e Tercio Sampaio Ferraz Junior (46º). 🆕 E o que mais mudou não tem nome: <strong>nas quatro provas mais recentes, do 44º ao 47º, uma das duas questões de Filosofia não citava autor nenhum</strong>. Duas pediram o tipo de interpretação da lei (44º e 45º), uma perguntou que técnica o STF usou pra suprir a falta de lei na greve dos servidores (46º), e a última opôs jusnaturalismo e positivismo (47º).",
  questao: {
    titulo: "🎯 A questão da semana: vontade geral não é maioria",
    fonte: "FGV · Exame de Ordem XLVII/2026 · a prova de 6 de setembro · dificuldade média",
    enunciado:
      "Leia o trecho a seguir. “A vontade geral é mais que simplesmente a vontade de todos (somatória dos interesses particulares), pois aquela visa à realização do interesse comum e público, e esta visa aos interesses particulares. Mais que isso, deve-se esclarecer que a vontade geral não está lastreada na ideia de unanimidade; ela não é geral por ser unânime, por não haver discordância, mas porque nela estarão contadas todas as ideias, todas as contribuições.” (ROUSSEAU, Jean-Jacques. O Contrato Social. Rio de Janeiro: Nova Fronteira, 2011) Com base na Filosofia do Direito de Jean-Jacques Rousseau, assinale a afirmativa correta.",
    alternativas: [
      {
        letra: "A",
        texto:
          "A vontade geral, embora distinta da soma das vontades individuais, pode legitimar leis de conteúdo particularizado, desde que estas promovam utilidade social imediata.",
      },
      {
        letra: "B",
        texto:
          "A vontade geral, enquanto expressão do consenso majoritário, legitima a prevalência de interesses predominantes na sociedade, ainda que estes não correspondam ao bem comum.",
      },
      {
        letra: "C",
        texto:
          "A vontade geral, por visar ao interesse comum, impõe a generalidade e a abstração das leis, sendo incompatível com a produção normativa voltada aos destinatários determinados ou interesses setoriais.",
      },
      {
        letra: "D",
        texto:
          "A vontade geral coincide com a vontade da maioria, desde que formalmente expressa por meio do procedimento legislativo, sendo irrelevante a distinção entre interesse comum e interesses particulares.",
      },
    ],
    gabarito: "C",
    comentario:
      "A resposta está no <strong>Livro II do Contrato Social</strong>, de 1762. No capítulo III, Rousseau escreve que “<em>há muitas vezes grande diferença entre a vontade de todos e a vontade geral; esta só olha o interesse comum, a outra olha o interesse privado e não passa de uma soma de vontades particulares</em>”. No capítulo IV, tira a consequência: a vontade geral, pra ser de fato geral, “<em>deve partir de todos para se aplicar a todos</em>”, e perde a sua retidão quando se volta a um objeto individual e determinado. E no capítulo VI, que é sobre a lei: “<em>o objeto das leis é sempre geral</em>”, porque “<em>a lei considera os súditos em conjunto e as ações como abstratas, nunca um homem como indivíduo nem uma ação particular</em>”. 🔍 É a letra C, quase palavra por palavra: por visar ao interesse comum, a vontade geral impõe a generalidade e a abstração da lei, e não combina com norma feita sob medida pra destinatário determinado. Resposta: <strong>C</strong>. (As citações de Rousseau aqui são tradução livre do original francês de 1762.)",
  },
  pegadinha:
    "As três erradas puxam a vontade geral pra perto do que ela não é. 🎭 A <strong>letra A</strong> aceita lei de “<em>conteúdo particularizado</em>”, desde que útil, e o capítulo VI diz o contrário: a lei pode estabelecer que haverá privilégios, “<em>mas não pode dá-los nominalmente a ninguém</em>”. As <strong>letras B e D</strong> fazem a confusão mais comum: trocar vontade geral por <strong>maioria</strong>. A B fala em “<em>consenso majoritário</em>” que pode até não corresponder ao bem comum; a D diz que a vontade geral “<em>coincide com a vontade da maioria</em>” e que a diferença entre interesse comum e particular é irrelevante. Pra Rousseau, essa diferença é justamente o que define a vontade geral (capítulo III). 🧠 <strong>Fixa assim:</strong> vontade de todos é soma de interesses particulares; vontade geral é o interesse comum; e a lei que nasce dela é geral e abstrata, nunca feita pra alguém com nome.",
  noticia: {
    titulo: "📰 Tá rolando: a 2ª fase do 47º e o calendário até o resultado",
    texto:
      "📝 <strong>A 2ª fase do 47º foi no domingo (18/10)</strong>, e no mesmo dia o Conselho Federal da OAB publicou os <strong>cadernos de prova e os padrões de respostas preliminares</strong> das sete áreas: Administrativo, Civil, Constitucional, Trabalho, Empresarial, Penal e Tributário. 🗓️ O calendário daqui pra frente, segundo a OAB: <strong>padrão de respostas definitivo em 12/11</strong>; <strong>recurso de 13 a 15/11</strong>, “<em>conforme previsto no edital de abertura</em>”; e <strong>resultado final em 3/12</strong>. 🔁 Se não der na 2ª fase, a aprovação na 1ª fase do 47º pode ser reaproveitada no 48º, e o edital complementar com as regras sai em <strong>12/11</strong>, o mesmo dia do padrão definitivo. 💰 No 48º, o boleto vence em <strong>4/12</strong>, e sem pagamento a inscrição não vale. 🗳️ E domingo, <strong>25/10</strong>, tem 2º turno onde houver. Todas as datas do 48º estão em <a href=\"" +
      APP_URL +
      "/editais/48-exame-oab\" style=\"color:#c8a04a;font-weight:600;\">aprovaoab.app.br/editais/48-exame-oab</a>.",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "Rousseau tem uma resposta provocadora pra quem perde uma votação. 🗳️ No <strong>Livro IV, capítulo II</strong> do Contrato Social, ele diz que, fora do pacto que funda a sociedade, “<em>a voz do maior número obriga sempre todos os outros</em>”. E explica por quê: numa votação de lei, o que se pergunta a cada um não é se aprova ou rejeita a proposta, mas se ela está de acordo com a vontade geral. Por isso, “<em>quando a opinião contrária à minha prevalece, isso não prova outra coisa senão que eu me enganara</em>” sobre o que era a vontade geral. ⚖️ Mas ele mesmo põe uma condição logo em seguida, e é ela que separa Rousseau de um elogio cego à maioria: isso supõe que “<em>todas as características da vontade geral</em>” ainda estejam na maioria, e “<em>quando deixam de estar, qualquer partido que se tome, não há mais liberdade</em>”. É a mesma linha da questão de hoje: a maioria é o jeito de descobrir a vontade geral, não a definição dela. 😉 (Tradução livre do original de 1762.)",
  },
  dica:
    "São <strong>82 dias</strong> até 10 de janeiro. 🧭 Filosofia são 2 questões fixas, e o termômetro sugere estudar pelo que está caindo agora, e não pela lista histórica. <strong>Kant, Kelsen, Reale, Aristóteles e Rousseau</strong> são o assunto de 11 das 22 questões desde o 37º; junte <strong>interpretação e integração da lei</strong> (os tipos de interpretação, a analogia, as lacunas) e <strong>jusnaturalismo contra positivismo</strong>, e você cobre a maior parte do que a FGV fez nas últimas provas. Bobbio não precisa sair do caderno: o nome sumiu, mas o tema dele não, e os três critérios que ele ensina pra resolver conflito entre normas, o <strong>hierárquico, o cronológico e o da especialidade</strong>, a FGV já cobrou com todas as letras (no 18º Exame) e servem pra ler lei em qualquer matéria. 📌 No 48º, o boleto vence em 4/12. 🎯 Pra saber onde você está nas outras matérias, o <a href=\"" +
    APP_URL +
    "/dashboard\" style=\"color:#c8a04a;font-weight:600;\">diagnóstico</a> leva 10 minutos e é de graça. Boa semana. 🍀",
  examDays: 82,
  examLabel: "até a 1ª fase do 48º",
}

// Semana depois do 2º turno (25/10/2026). A edição é sobre o que a lei diz que vem
// agora e sobre a eleição em Direito Constitucional.
//
// SEM TRAVESSÃO no conteúdo (decisão do Pedro de 23/set/2026).
//
// TSE: as páginas do TSE respondem com desafio anti-robô e NÃO foram abertas (a
// tentativa de passar pelo desafio foi barrada, e com razão). O que entrou veio da
// busca: a reeleição pelo TÍTULO da notícia do TSE ("Presidente do TSE anuncia
// reeleição de Lula e faz balanço do 2º turno das Eleições 2026"); 51,79% dos
// válidos, abstenção de cerca de 19% (21,08% no 1º turno) e 2.265 processos no
// TSE batem em duas buscas independentes. Uma "liminar do STF estendendo a votação
// até as 19h", que apareceu numa busca só, ficou de fora. Diplomação até 18/12:
// Resolução TSE 23.760/2026, pela busca (a página do calendário mostra 18 e 19/12).
//
// Constituição: o Planalto derrubou a conexão o dia inteiro; os textos vieram da
// publicação original de cada ato na Câmara (legin): CF de 1988 (arts. 14, §§ 5º,
// 6º, 7º e 10; 57, § 4º; 60, § 4º, II; 82, redação original), EC 16/1997 (§ 5º
// atual), EC 32/2001 (art. 62, § 1º, I, "a") e EC 111/2021 (arts. 28, 82, 4º e 5º).
//
// Termômetro medido em 26/out/2026 (scratchpad/politicos21b.cjs): regra estreita
// (ineleg, elegibilidade, reeleição, direitos políticos, alistamento, art. 14 a 16,
// plebiscito, voto...) nas 208 questões de Constitucional; 13 candidatas lidas à
// mão, 5 falsos positivos (ação popular, classificação de constituições,
// nacionalidade, crime contra pessoa com deficiência). Ficam 8: 18º eleição
// indireta; 24º analfabetos inelegíveis; 25º voto facultativo por PEC (pode); 26º
// português naturalizado; 29º Mesa do Senado, recondução vedada; 31º parentes e
// reeleição (a questão); 40º voto aberto por PEC (não pode); 47º medida provisória
// e inelegibilidade (não pode). 47º conferido no gabarito definitivo (questão 14 do
// tipo 1, C); 25º, 29º e 40º pelo gabarito do banco, coerente com o texto
// constitucional citado.
//
// Questão: 16 do caderno tipo 1 do 31º (prova de 9/2/2020; caderno no site da FGV,
// oab.fgv.br/arq/634/...Tipo 1.pdf, porque os cadernos de 2020 em s.oab.org.br
// dão erro 502), gabarito definitivo C (s.oab.org.br/arquivos/2020/02/d25ed53f-
// ...pdf), sem anulação. Ninguém respondeu na plataforma: o título não fala de taxa.
export const EDICAO_21: NewsletterEdicao = {
  numero: 21,
  subject: "☕ Café com OAB #21: a posse de 2027 não é em 1º de janeiro",
  preheader:
    "O que a lei diz que acontece depois da eleição, onde ela cai na prova além de Eleitoral, e a reeleição que a Constituição de 1988 proibia.",
  intro: [
    "As eleições acabaram no domingo, com o 2º turno. 🗳️ Esta edição é sobre o que vem agora, <strong>pela lei</strong>, e sobre como a eleição cai na prova, que vai além das 2 questões de Direito Eleitoral.",
    "No termômetro, fui procurar a eleição em <strong>Direito Constitucional</strong>, e ela aparece de um jeito que se repete: a FGV pergunta <strong>quem pode mudar a regra do jogo</strong>. 📋",
    "E a questão da semana é sobre reeleição: um prefeito no primeiro mandato, uma filha vereadora e outra querendo ser deputada estadual. Quem pode concorrer? ⚖️",
  ],
  termometro:
    "🟡 <strong>A eleição também cai em Constitucional.</strong> Eleitoral vale 2 questões fixas por prova desde o 38º, e a #19 mostrou o que a FGV cobra lá. Mas a eleição aparece também em Direito Constitucional, e fui contar: nas 208 questões de Constitucional do acervo, ao longo de 28 provas, <strong>8 são sobre voto, elegibilidade e reeleição</strong>. Li as oito. 🧩 <strong>Três perguntam a mesma coisa: quem pode mudar a regra do jogo, e como.</strong> No 25º, uma emenda pra tornar o voto facultativo: pode, porque a obrigatoriedade não está entre as cláusulas pétreas. No 40º, uma emenda pra tornar o voto aberto: não pode, porque o art. 60, § 4º, protege “<em>o voto direto, secreto, universal e periódico</em>”. E no 47º, uma medida provisória criando inelegibilidade: não pode, porque a Constituição proíbe medida provisória sobre “<em>direitos políticos, partidos políticos e direito eleitoral</em>” (art. 62, § 1º, I, “a”). 🔁 <strong>Duas são sobre reeleição</strong>, e nas duas a resposta mora num detalhe. No 29º, o presidente do Senado não pode ser reconduzido ao mesmo cargo da Mesa na eleição imediatamente seguinte. No 31º, a filha do prefeito pode tentar a reeleição de vereadora no município do pai: é a questão desta semana. As outras três tratam de eleição indireta quando presidente e vice deixam o cargo nos dois últimos anos do mandato (18º), da eficácia da regra que torna os analfabetos inelegíveis (24º) e da candidatura de um português naturalizado (26º).",
  questao: {
    titulo: "🎯 A questão da semana: a família do prefeito",
    fonte: "FGV · Exame de Ordem XXXI/2020 · a prova de 9 de fevereiro · dificuldade alta",
    enunciado:
      "José Maria, no ano de 2016, foi eleito para exercer o seu primeiro mandato como Prefeito da Cidade Delta, situada no Estado Alfa. Nesse mesmo ano, a filha mais jovem de José Maria, Janaína (22 anos), elegeu-se vereadora e já se organiza para um segundo mandato como vereadora. Rosária (26 anos), a outra filha de José Maria, animada com o sucesso da irmã mais nova e com a popularidade do pai, que pretende concorrer à reeleição, faz planos para ingressar na política, disputando uma das cadeiras da Assembleia Legislativa do Estado Alfa. Diante desse quadro, a família contrata um advogado para orientá-la. Após analisar a situação, seguindo o sistema jurídico-constitucional brasileiro, o advogado afirma que",
    alternativas: [
      {
        letra: "A",
        texto:
          "as filhas não poderão concorrer aos cargos almejados, a menos que José Maria desista de concorrer à reeleição para o cargo de chefe do Poder Executivo do Município Delta.",
      },
      {
        letra: "B",
        texto:
          "Rosária pode se candidatar ao cargo de deputada estadual, mas Janaína não poderá se candidatar ao cargo de vereadora em Delta, pois seu pai ocupa o cargo de chefe do Poder Executivo do referido município.",
      },
      {
        letra: "C",
        texto:
          "as candidaturas de Janaína, para reeleição ao cargo de vereadora, e de Rosária, para o cargo de deputada estadual, não encontram obstáculo no fato de José Maria ser prefeito de Delta.",
      },
      {
        letra: "D",
        texto:
          "Janaína pode se candidatar ao cargo de vereadora, mas sua irmã Rosária não poderá se candidatar ao cargo de deputada estadual, tendo em vista o fato de seu pai exercer a chefia do Poder Executivo do município.",
      },
    ],
    gabarito: "C",
    comentario:
      "Dois parágrafos do <strong>art. 14 da Constituição</strong> resolvem a questão. O <strong>§ 7º</strong> é o da inelegibilidade dos parentes: “<em>São inelegíveis, no território de jurisdição do titular, o cônjuge e os parentes consangüíneos ou afins, até o segundo grau ou por adoção, do Presidente da República, de Governador de Estado ou Território, do Distrito Federal, de Prefeito ou de quem os haja substituído dentro dos seis meses anteriores ao pleito, salvo se já titular de mandato eletivo e candidato à reeleição</em>”. Filha é parente de primeiro grau, então o parágrafo alcança as duas, mas com dois limites. O primeiro está no começo: “<em>no território de jurisdição do titular</em>”. A jurisdição de um prefeito é o município, e a eleição de deputada estadual é do estado inteiro: Rosária está livre. O segundo está no fim: “<em>salvo se já titular de mandato eletivo e candidato à reeleição</em>”. Janaína já é vereadora e quer a reeleição: também está livre. E o pai, no primeiro mandato, pode tentar a reeleição pelo <strong>§ 5º</strong>, que permite “<em>um único período subseqüente</em>”. 🔍 Ninguém atrapalha ninguém. Resposta: <strong>C</strong>.",
  },
  pegadinha:
    "As três erradas leem o § 7º pela metade. 🎭 A <strong>letra A</strong> inventa uma saída que a Constituição não pede: que o pai desista da reeleição. O impedimento dos parentes, onde existe, vem do cargo que o titular ocupa, não da candidatura dele, e aqui nenhuma das duas filhas está impedida. A <strong>letra B</strong> barra Janaína e esquece o fim do parágrafo: a ressalva “<em>salvo se já titular de mandato eletivo e candidato à reeleição</em>” existe exatamente pra situação dela. A <strong>letra D</strong> barra Rosária e esquece o começo: a inelegibilidade vale “<em>no território de jurisdição do titular</em>”, e a Assembleia Legislativa é eleita pelo estado, não pelo município. 🧠 <strong>Fixa assim:</strong> cônjuge e parentes até o segundo grau do chefe do Executivo são inelegíveis só dentro do território dele, e nem lá se já tiverem mandato e forem candidatos à reeleição.",
  noticia: {
    titulo: "📰 Tá rolando: o fim da eleição e o que vem agora, pela lei",
    texto:
      "🗳️ <strong>O 2º turno foi no domingo (25/10)</strong>, e o TSE anunciou a reeleição de Lula para a Presidência, com 51,79% dos votos válidos. No balanço do tribunal, a abstenção ficou em cerca de 19%, abaixo da do 1º turno, e a eleição chegou a 2.265 processos submetidos ao TSE. 🗓️ <strong>O que vem agora, pela lei:</strong> a <strong>diplomação</strong> dos eleitos, que pelo calendário do TSE vai até <strong>18 de dezembro</strong>; e a <strong>posse</strong>, que deixa de ser em 1º de janeiro. A Emenda Constitucional 111, de 2021, mudou as datas a partir desta eleição: o mandato presidencial “<em>terá início em 5 de janeiro do ano seguinte ao de sua eleição</em>” (art. 82), e os governadores tomam posse em 6 de janeiro (art. 28). ⚖️ E a diplomação abre um prazo que cai na prova: o mandato pode ser impugnado “<em>no prazo de quinze dias contados da diplomação</em>” (art. 14, § 10). 📌 <strong>No Exame de Ordem:</strong> padrão de respostas definitivo da 2ª fase do 47º e edital do reaproveitamento no 48º em <strong>12/11</strong>; recurso de 13 a 15/11; resultado final em <strong>3/12</strong>. No 48º, o boleto vence em <strong>4/12</strong>. Todas as datas estão em <a href=\"" +
      APP_URL +
      "/editais/48-exame-oab\" style=\"color:#c8a04a;font-weight:600;\">aprovaoab.app.br/editais/48-exame-oab</a>.",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "<strong>A Constituição de 1988 proibia a reeleição, e em dois lugares.</strong> 📜 O § 5º original do art. 14 tornava “<em>inelegíveis para os mesmos cargos, no período subseqüente, o Presidente da República, os Governadores de Estado e do Distrito Federal, os Prefeitos</em>”. E o art. 82, o mesmo que hoje marca a posse em 5 de janeiro, dava ao presidente um mandato “<em>de cinco anos, vedada a reeleição para o período subseqüente</em>”, com início “<em>em 1º de janeiro do ano seguinte ao da sua eleição</em>”. 🔁 A virada veio com a <strong>Emenda Constitucional 16, de 4 de junho de 1997</strong>: presidente, governadores e prefeitos “<em>poderão ser reeleitos para um único período subseqüente</em>”. E um detalhe vale ponto: a emenda não mexeu no § 6º, que manda renunciar seis meses antes da eleição “<em>para concorrerem a outros cargos</em>”. Como a regra fala em outros cargos, quem disputa a reeleição concorre sem deixar o cargo. O limite continua no texto: um único período subseqüente. 😉",
  },
  dica:
    "São <strong>75 dias</strong> até 10 de janeiro. 🧭 Direitos políticos cabem numa folha, e essa folha vale ponto em Constitucional e em Eleitoral. Monte com o texto da Constituição aberto: <strong>art. 14, § 5º</strong> (uma reeleição seguida); <strong>§ 6º</strong> (renúncia seis meses antes, só pra outros cargos); <strong>§ 7º</strong> (parentes do chefe do Executivo, só no território dele, com a ressalva da reeleição); <strong>§ 10</strong> (impugnação do mandato em 15 dias da diplomação); <strong>art. 60, § 4º, II</strong> (voto direto, secreto, universal e periódico como cláusula pétrea, com a obrigatoriedade fora da lista); e <strong>art. 62, § 1º, I, “a”</strong> (nada de medida provisória sobre direitos políticos e direito eleitoral). São seis dispositivos, e eles respondem a quatro das oito questões do termômetro. 📌 No 48º, o boleto vence em 4/12. 🎯 Pra saber onde você está nas outras matérias, o <a href=\"" +
    APP_URL +
    "/dashboard\" style=\"color:#c8a04a;font-weight:600;\">diagnóstico</a> leva 10 minutos e é de graça. Boa semana. 🍀",
  examDays: 75,
  examLabel: "até a 1ª fase do 48º",
}

// Semana do resultado da isenção da taxa do 48º (preliminar até 4/11, contestação
// em 5/11, itens 2.6.7 e 2.6.7.2 do edital). Termômetro em ECA.
//
// SEM TRAVESSÃO no conteúdo (decisão do Pedro de 23/set/2026).
//
// Termômetro medido em 02/nov/2026 (scratchpad/n22/eca22.cjs e eca-fora.cjs): as 53
// questões que o banco marca como ECA, lidas à mão (uma é do Estatuto do Idoso e
// fica fora), mais as de outras matérias com termo forte de ECA. O banco tem 1, 0, 1
// e 1 questões de ECA do 38º ao 41º, sinal de questão de ECA classificada em outra
// matéria: a do 39º sobre o art. 49 (a mãe biológica que quer o filho de volta) está
// em "Direito Civil" e entra na contagem. As de Penal que usam crime do ECA cobram
// outra regra (22º, crime único no 241-B; 44º, erro de tipo no 244-B) e não entram.
// "Mesma regra" = mesmo dispositivo e mesma resposta; mesmo tema com regra diferente
// (adoção internacional no 20º e no 24º, recursos no 33º e no 44º) não conta. O 46º,
// que falta no acervo, foi lido no caderno oficial tipo 3 (s.oab.org.br/arquivos/
// 2026/05/c58cbc52-...pdf): questão 43 (picanha; não cabe internação, D) e 44
// (trabalho noturno, C), conferidas no gabarito definitivo do site da FGV
// (oab.fgv.br/arq/649/103500_oab261_gabarito_definitivo.pdf), sem anulação.
//
// Leis de 2026: as cinco que o ECA compilado do Planalto anota (nenhuma outra
// ocorrência de 2026 no texto), com data, DOU e vigência lidas no texto original de
// cada uma: 15.413 (DOU 22/5, vigência na publicação), 15.426 (DOU 8/6, idem),
// 15.450 (DOU 1º/7, vacância de 180 dias: vigora em 28/12/2026), 15.487 (DOU 7/8,
// vigência na publicação) e 15.512 (DOU 23/9, vigência na publicação). Corte do 48º:
// item 3.6.14.4, edital de 21/9/2026. A pena anterior do 241-B (1 a 4 anos) foi lida
// na Lei 11.829/2008, que criou o artigo: o compilado do Planalto não guarda o texto
// riscado desse dispositivo.
//
// Questão: 43 do caderno tipo 1 do 43º (prova de 27/4/2025; s.oab.org.br/arquivos/
// 2025/04/145104f9-...pdf), texto igual ao do banco, gabarito definitivo B
// (s.oab.org.br/arquivos/2025/05/2d003602-...pdf), sem anulação (as anuladas do tipo
// 1 são a 1 e a 74). Na plataforma: 6 respostas de 5 pessoas, 1 acerto (treino sem
// as respostas abaixo de 3 s, mais simulado; diagnóstico fora).
export const EDICAO_22: NewsletterEdicao = {
  numero: 22,
  subject: "☕ Café com OAB #22: a regra de ECA que a FGV cobrou três vezes",
  preheader:
    "Li as questões de ECA de 29 provas, e nove regras caíram mais de uma vez. Mais o crime do ECA que mudou em agosto e já vale pro 48º.",
  intro: [
    "Esta semana tem prazo pra quem pediu isenção da taxa do 48º: o resultado preliminar sai até quarta (4/11), e a contestação é na quinta (5/11). 📌 E, na notícia, as mudanças do ECA em 2026 que valem pra prova.",
    "No termômetro, <strong>ECA</strong>. Li as questões de ECA de 29 provas e encontrei uma FGV que <strong>volta à mesma regra</strong>: contei nove que caíram mais de uma vez, e uma delas, três. 🔁",
    "E a questão da semana é uma dessas: uma tia que humilha a sobrinha na porta da escola. Quem pode punir? Na plataforma, só 1 das 6 respostas acertou. ⚖️",
  ],
  termometro:
    "🟡 <strong>Em ECA, a FGV volta à mesma regra.</strong> Li as questões de ECA das 28 provas do acervo e as duas do 46º, que conferi no caderno oficial. Contei como repetição só a mesma regra com a mesma resposta, e não o mesmo tema. 🔁 <strong>Nove regras caíram mais de uma vez, e uma delas três:</strong> “<em>A morte dos adotantes não restabelece o poder familiar dos pais naturais</em>” (art. 49), no 18º, no 36º e no 39º. No 39º a FGV foi um passo além: a mãe biológica quer o filho de volta, e a saída é se candidatar à adoção, como qualquer outra pessoa. 📋 As outras oito caíram duas vezes cada: o acolhimento de urgência com aviso ao juiz em 24 horas (art. 93; 22º e 34º); as medidas do Conselho Tutelar contra quem educa com castigo ou humilhação (art. 18-B; 23º e 43º); o afastamento do agressor da moradia comum (art. 130; 25º e 27º); armazenar material de violência sexual contra criança, que é crime (art. 241-B; 26º e 33º); a corrupção de menores, que é crime formal (art. 244-B e Súmula 500 do STJ; 19º e 22º); o direito de conhecer a origem biológica (art. 48; 29º e 35º); as atividades externas na semiliberdade, sem autorização judicial (art. 120; 31º e 40º); e o trabalho noturno, proibido ao adolescente (art. 67, I; 27º e 46º). 🍖 E a FGV repete até a cena: no 46º e no 47º, um adolescente furta picanha num supermercado. No 46º, a pergunta era se cabia internação (não cabia: sem violência nem grave ameaça e sem reiteração); no 47º, o que fazer quando ele não consegue pagar a reparação do dano.",
  questao: {
    titulo: "🎯 A questão da semana: quem pune a tia?",
    fonte: "FGV · Exame de Ordem XLIII/2025 · a prova de 27 de abril · na plataforma, 1 das 6 respostas acertou",
    enunciado:
      "Herminda, de 50 anos, é tia materna de Júlia, de 16 anos. Após verificar que Júlia teve notas baixas no colégio, Herminda decidiu ir à porta da escola e, com o intuito de correção, ridicularizou e humilhou a adolescente na frente de seus colegas, dizendo que Júlia era desleixada, que nunca conseguiria acesso à universidade, sendo uma vergonha para a família. Os pais de Júlia tomaram conhecimento do fato e ficaram revoltados. Decidiram, então, procurar você, como advogado(a), para que indicasse a orientação jurídica adequada para sancionar o ato praticado por Herminda. Nesse caso, de acordo com o ECA, assinale a afirmativa que apresenta, corretamente, sua orientação.",
    alternativas: [
      {
        letra: "A",
        texto:
          "Herminda pode ser encaminhada a cursos ou programas de orientação, sendo que a aplicação dessa medida só pode ser feita pela autoridade judiciária.",
      },
      {
        letra: "B",
        texto:
          "Herminda, em virtude de tal ato, pode receber sanções, como a advertência, a ser aplicada pelo Conselho Tutelar, sem prejuízo de outras providências legais.",
      },
      {
        letra: "C",
        texto:
          "Herminda pode sofrer sanções, entre elas, a advertência. Para a aplicação da medida, é preciso representação do Ministério Público e decisão da autoridade judiciária.",
      },
      {
        letra: "D",
        texto:
          "Herminda não tinha o direito de humilhar e ridicularizar Júlia, mesmo para fins corretivos, o que caberia aos pais por serem detentores do poder familiar, mas o ECA não prevê qualquer possibilidade de sanção à tia materna.",
      },
    ],
    gabarito: "B",
    comentario:
      "Dois artigos do ECA resolvem a questão, e os dois entraram em 2014. O <strong>art. 18-A</strong> garante à criança e ao adolescente o direito de ser educados “<em>sem o uso de castigo físico ou de tratamento cruel ou degradante</em>”, e a lista de quem deve respeitar isso começa nos pais e segue “<em>pelos integrantes da família ampliada</em>”: a tia está nela. O parágrafo único chama de tratamento cruel ou degradante a conduta que “<em>humilhe</em>”, “<em>ameace gravemente</em>” ou “<em>ridicularize</em>”, e o enunciado usa os verbos da lei: Herminda ridicularizou e humilhou Júlia. O <strong>art. 18-B</strong> traz as medidas, do encaminhamento a programa de proteção à família até a <strong>advertência</strong> (inciso V), e diz quem aplica: “<em>As medidas previstas neste artigo serão aplicadas pelo Conselho Tutelar, sem prejuízo de outras providências legais</em>”. 🔍 A letra B repete o parágrafo único quase palavra por palavra. Resposta: <strong>B</strong>.",
  },
  pegadinha:
    "As três erradas erram de dois jeitos. 🎭 A <strong>letra A</strong> acerta a medida, porque o encaminhamento a cursos ou programas de orientação está no inciso III do art. 18-B, e erra quem aplica: diz que a aplicação “<em>só pode ser feita pela autoridade judiciária</em>”. A <strong>letra C</strong> acerta a advertência e inventa um processo, com “<em>representação do Ministério Público e decisão da autoridade judiciária</em>”. As duas levam ao juiz uma decisão que a lei deu ao Conselho Tutelar, que o próprio ECA define como órgão “<em>não jurisdicional</em>” (art. 131). A <strong>letra D</strong> erra a lista: diz que o ECA “<em>não prevê qualquer possibilidade de sanção à tia materna</em>”, e a família ampliada está escrita no art. 18-B, logo depois dos pais. 🧠 <strong>Fixa assim:</strong> castigo físico ou humilhação como forma de educar leva às medidas do art. 18-B; quem aplica é o Conselho Tutelar, sem juiz; e a lista vai dos pais a qualquer pessoa encarregada de cuidar, passando pela família ampliada. E quem discordar pode levar o caso ao juiz: as decisões do Conselho “<em>somente poderão ser revistas pela autoridade judiciária a pedido de quem tenha legítimo interesse</em>” (art. 137).",
  noticia: {
    titulo: "📰 Tá rolando: o ECA mudou cinco vezes em 2026, e três mudanças valem pro 48º",
    texto:
      "⚖️ <strong>Cinco leis de 2026 já mexeram no ECA</strong>, e o edital do 48º diz quais delas podem cair: “<em>Legislação com entrada em vigor após a data de publicação deste Edital, bem como alterações em dispositivos legais e normativos a ele posteriores não serão objeto de avaliação nas provas</em>” (item 3.6.14.4). O edital é de 21 de setembro. ✅ <strong>Entram:</strong> a Lei 15.413 (saúde mental no SUS, o novo art. 11-A), a Lei 15.426 (os Conselhos dos Direitos da Criança e do Adolescente) e a <strong>Lei 15.487</strong>, de 6 de agosto, que endureceu os crimes sexuais contra criança e adolescente e vale desde o dia 7. Ela mexeu num crime que a FGV já cobrou duas vezes, o do art. 241-B: a pena de quem armazena esse material passou de 1 a 4 anos para <strong>3 a 6 anos de reclusão</strong>, e o novo § 4º pune com a mesma pena quem “<em>acessar ou visualizar</em>” esse conteúdo pra satisfazer a própria lascívia ou a de outra pessoa. ❌ <strong>Ficam de fora:</strong> a Lei 15.450 (prevenção do uso inadequado de psicofármacos), que só entra em vigor 180 dias depois de publicada, no fim de dezembro, e a Lei 15.512 (o direito à natureza, que entrou no art. 4º), publicada em 23 de setembro, dois dias depois do edital. 📌 <strong>No calendário:</strong> edital do reaproveitamento da 1ª fase do 47º em 12/11, e boleto do 48º até 4/12. Todas as datas estão em <a href=\"" +
      APP_URL +
      "/editais/48-exame-oab\" style=\"color:#c8a04a;font-weight:600;\">aprovaoab.app.br/editais/48-exame-oab</a>.",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "O Conselho Tutelar, que aplica a advertência da questão de hoje, também é eleito, e o calendário dele vem logo depois da eleição que acabou de passar. 🗳️ São cinco membros em cada conselho, “<em>escolhidos pela população local para mandato de 4 (quatro) anos</em>” (art. 132), e a escolha é em data unificada no país inteiro, “<em>no primeiro domingo do mês de outubro do ano subsequente ao da eleição presidencial</em>” (art. 139, § 1º). Como a presidencial foi em 2026, a próxima é em <strong>3 de outubro de 2027</strong>, e a posse, “<em>no dia 10 de janeiro do ano subsequente ao processo de escolha</em>” (§ 2º): 10 de janeiro, o mesmo dia e mês da 1ª fase do 48º. ⚖️ Pra concorrer, o ECA pede idoneidade moral, mais de 21 anos e residência no município (art. 133). E tem regra contra compra de voto, como a eleição comum: o candidato não pode oferecer ao eleitor vantagem de nenhuma natureza, “<em>inclusive brindes de pequeno valor</em>” (§ 3º). 😉",
  },
  dica:
    "São <strong>68 dias</strong> até 10 de janeiro. 🧭 O termômetro vira lista de estudo: nove artigos do ECA que a FGV já cobrou mais de uma vez, e que respondem a 19 questões de provas passadas. <strong>Art. 49</strong> (a morte dos adotantes não devolve o poder familiar aos pais biológicos); <strong>art. 93</strong> (acolhimento de urgência, aviso ao juiz em 24 horas); <strong>art. 18-B</strong> (as medidas contra castigo e humilhação, aplicadas pelo Conselho Tutelar); <strong>art. 130</strong> (afastamento do agressor, com alimentos provisórios); <strong>art. 241-B</strong> (armazenar é crime, agora com pena de 3 a 6 anos); <strong>art. 244-B</strong> (corrupção de menores é crime formal); <strong>art. 48</strong> (origem biológica: acesso irrestrito aos 18 anos e, antes disso, com orientação jurídica e psicológica); <strong>art. 120</strong> (semiliberdade com atividade externa sem autorização judicial); e <strong>art. 67, I</strong> (nada de trabalho entre 22h e 5h antes dos 18). Repare quantas vezes a resposta certa dispensa a ordem do juiz: no 18-B, no 93 e no 120. 📌 No 48º, o boleto vence em 4/12. 🎯 Pra saber onde você está nas outras matérias, o <a href=\"" +
    APP_URL +
    "/dashboard\" style=\"color:#c8a04a;font-weight:600;\">diagnóstico</a> leva 10 minutos e é de graça. Boa semana. 🍀",
  examDays: 68,
  examLabel: "até a 1ª fase do 48º",
}

// Semana do resultado preliminar da 2ª fase do 47º e do edital do reaproveitamento
// pro 48º, os dois em 12/11. Termômetro sem matéria: as letras do gabarito.
//
// SEM TRAVESSÃO no conteúdo (decisão do Pedro de 23/set/2026).
//
// Termômetro medido em 10/nov/2026 (scratchpad/letras23.cjs): `resposta_correta` das
// 2.232 questões do acervo (28 provas, do 18º ao 47º, sem o 28º e o 46º). A 521, B 577,
// C 573, D 561; qui-quadrado 3,5 com 3 graus de liberdade (p ≈ 0,3), daí "cabe no
// acaso". Tamanho das alternativas: a certa é a mais longa sozinha em 532 (23,8%, com
// 45 empates na mais longa) e a mais curta sozinha em 538 (24,1%).
// Gabaritos oficiais do tipo 1 (a ordem das alternativas não muda entre os tipos; no
// 42º os quatro tipos dão a mesma contagem): 42º preliminar (s.oab.org.br/arquivos/
// 2024/12/73dee60d-...pdf) A20 B20 C21 D19, com a 43 anulada depois (era B); 43º
// definitivo A20 B20 C19 D19 e duas anuladas; 46º definitivo (oab.fgv.br/arq/649/
// 103500_oab261_gabarito_definitivo.pdf) A19 B22 C19 D20; 47º preliminar
// (s.oab.org.br/arquivos/2026/09/9dceea61-...pdf) A18 B20 C20 D22, igual ao banco.
// O banco não é perfeito: no 42º, 79 dos 80 gabaritos batem com o oficial, e a 25 do
// tipo 1 (execução fiscal) está C no banco e D no oficial (scratchpad/confere42.cjs;
// controle negativo contra o gabarito do tipo 2: 22 de 80). Uma questão em 80 não
// move o agregado.
//
// Questão: 60 do caderno tipo 1 do 42º (prova de 1º/12/2024; s.oab.org.br/arquivos/
// 2024/12/6588c7e0-...pdf), texto igual ao do banco, gabarito C. A única anulação da
// prova foi a 43 (comunicado da FGV de 18/12/2024, s.oab.org.br/arquivos/2024/12/
// c0236e10-...pdf). Na plataforma: 19 respostas de treino de 13 pessoas, nenhuma
// abaixo de 3 s, 2 acertos (A 5, B 3, C 2, D 9). Simulado e diagnóstico sem resposta.
//
// Código Penal: o Planalto derrubou a conexão (curl 56), e o texto veio das
// publicações originais. Arts. 18, 20, 22 e 23 na Lei 7.209/1984, que deu a redação
// atual da Parte Geral (legis.senado.leg.br/norma/549085); art. 180 na Lei 9.426/1996
// (www2.camara.leg.br/legin/fed/lei/1996/lei-9426-24-dezembro-1996-365299-
// publicacaooriginal-1-pl.html). A obediência hierárquica restrita a relação de
// direito público é doutrina, não texto de lei: ponto da revisão jurídica.
//
// Datas: edital do 47º (s.oab.org.br/arquivos/2026/05/3578986c-...pdf), padrão
// definitivo e resultado preliminar da 2ª fase em 12/11/2026, recurso de 13 a 15/11 e
// resultado final em 3/12. Edital do 48º (s.oab.org.br/arquivos/2026/09/
// fb43fb37-...pdf): reaproveitamento nos itens 2.8.1 e 2.8.1.1 (edital complementar em
// 12/11; o comunicado de 21/5 dizia 13/11), isenção definitiva em 2/12, taxa até 4/12,
// locais da prova objetiva em 4/1/2027 e 2ª fase em 28/2/2027. Regras de nota: itens
// 3.4.5.1 e 5.9.
//
// Curiosidade: binomial exata (frações) com p = 1/4. P(X ≥ 40 | n = 80) = 1,31e-6, ou
// 1 em 762.337. Média de 50 chutes: 12,5 com p = 1/4 e 16,7 com p = 1/3.
export const EDICAO_23: NewsletterEdicao = {
  numero: 23,
  subject: "☕ Café com OAB #23: a letra da sorte não existe",
  preheader:
    "Contei o gabarito das 2.232 questões do acervo: nenhuma letra sai mais que as outras, e a alternativa mais longa acerta tanto quanto um chute. O que muda a conta é eliminar.",
  intro: [
    "Quinta-feira (12/11) é dia de 2ª fase: sai o resultado preliminar da prova prático-profissional do 47º e, no mesmo dia, o edital do reaproveitamento pro 48º. 📌 Os detalhes estão na notícia.",
    "No termômetro, a pergunta que todo mundo já se fez no meio da prova: <strong>existe letra que sai mais?</strong> Contei o gabarito das 2.232 questões do acervo e conferi nos gabaritos oficiais das provas mais recentes. Não existe, e a alternativa mais longa também não ajuda. 🎲",
    "E a questão da semana é de Penal e mostra o que funciona no lugar do chute. Na plataforma, só 2 das 19 respostas acertaram, e 9 foram na alternativa mais longa. ⚖️",
  ],
  termometro:
    "🟡 <strong>A letra da sorte não existe.</strong> Contei o gabarito das 2.232 questões do acervo, 28 provas do 18º ao 47º: a resposta é A em 23% delas, B em 26%, C em 26% e D em 25%, uma diferença que cabe no acaso. Nos gabaritos oficiais das quatro provas mais recentes que conferi (42º, 43º, 46º e 47º), nenhuma letra passou de 22 respostas em 80 nem ficou abaixo de 18, e a campeã muda de uma prova pra outra: no 46º foi a B, com 22; no 47º, a D, também com 22. 📏 <strong>A mais longa também não é a certa.</strong> Medi as quatro alternativas de cada questão: a mais longa é o gabarito em 23,8% das vezes, e a mais curta em 24,1%. Chutando no escuro, a conta é 25%. Quem aposta na C ou na alternativa mais completa está chutando do mesmo jeito. 🧮 <strong>O que muda a conta é eliminar:</strong> com uma alternativa descartada, o chute sobe pra 33%; com duas, pra 50%. A questão de hoje mostra como.",
  questao: {
    titulo: "🎯 A questão da semana: a mais longa era a errada",
    fonte: "FGV · Exame de Ordem XLII/2024 · a prova de 1º de dezembro de 2024 · na plataforma, só 2 das 19 respostas acertaram",
    enunciado:
      "Alfredo, motorista da sociedade empresária Guardião Ltda., pessoa jurídica de direito privado que presta serviços de segurança, é subordinado ao gerente Marcos. No dia 10/3/2023, Marcos ordenou que Alfredo fizesse a escolta de um cliente. No trajeto de volta, Alfredo foi parado em uma blitz, ocasião em foi constatado que o veículo funcional que conduzia era proveniente de roubo. A despeito de não ter ciência do crime antecedente, até mesmo por não ser o responsável pelas compras da empregadora, Alfredo foi preso em flagrante por suposta prática do crime de receptação dolosa. Diante do exposto, assinale a opção que apresenta, corretamente, a tese de mérito que pode ser invocada em defesa de Alfredo.",
    alternativas: [
      { letra: "A", texto: "A de exclusão da ilicitude, por exercício regular do direito." },
      { letra: "B", texto: "A de exclusão da ilicitude, por estrito cumprimento do dever legal." },
      { letra: "C", texto: "A de exclusão da tipicidade, por ausência de elemento subjetivo do tipo." },
      {
        letra: "D",
        texto:
          "A de exclusão da culpabilidade por inexigibilidade de conduta diversa, consistente na obediência hierárquica.",
      },
    ],
    gabarito: "C",
    comentario:
      "A FGV montou a questão pra testar a ordem em que se analisa um crime: primeiro, se existe fato típico; depois, se ele é ilícito; por último, se o agente é culpável. A receptação dolosa exige que o agente saiba de onde a coisa veio: o art. 180 pune quem “<em>conduzir</em>”, entre outras condutas, “<em>coisa que sabe ser produto de crime</em>”. O enunciado diz que Alfredo dirigia o carro da empresa sem “<em>ciência do crime antecedente</em>”. Sem esse conhecimento não há dolo, e o parágrafo único do art. 18 fecha a conta: salvo os casos expressos em lei, “<em>ninguém pode ser punido por fato previsto como crime, senão quando o pratica dolosamente</em>”. 🔍 Sem dolo, o fato é atípico, e a análise para no primeiro degrau. Resposta: <strong>C</strong>.",
  },
  pegadinha:
    "A letra D é a mais longa e foi a mais marcada na plataforma: 9 das 19 respostas. 🎭 Ela usa o detalhe que a FGV plantou de propósito: Alfredo “<em>é subordinado ao gerente Marcos</em>”, e Marcos “<em>ordenou</em>” a escolta. Só que o art. 22 trata de quem comete o fato “<em>em estrita obediência a ordem, não manifestamente ilegal, de superior hierárquico</em>”, e a ordem de Marcos foi fazer uma escolta, não conduzir carro roubado. Além disso, a doutrina majoritária só aplica a obediência hierárquica a relações de direito público, e o enunciado avisa logo na primeira linha que a empregadora é “<em>pessoa jurídica de direito privado</em>”. As letras A e B erram por outro caminho: o estrito cumprimento de dever legal e o exercício regular de direito estão no art. 23, que começa com “<em>Não há crime quando o agente pratica o fato</em>”. As duas pressupõem um fato típico pra discutir. 🧠 <strong>Fixa assim, e é aqui que a eliminação entra:</strong> A e B falam de ilicitude, D fala de culpabilidade, e as três só fazem sentido se existir fato típico. Quando o enunciado tira o dolo, as três caem juntas e sobra a C, mesmo pra quem não lembra o nome de nenhuma excludente.",
  noticia: {
    titulo: "📰 Tá rolando: quinta tem resultado da 2ª fase e edital do reaproveitamento",
    texto:
      "📌 <strong>Quinta-feira (12/11)</strong> saem o padrão de respostas definitivo e o resultado preliminar da 2ª fase do 47º, com recurso de 13 a 15/11 e resultado final em 3/12 (cronograma do edital do 47º). No mesmo dia sai o edital complementar do reaproveitamento: quem não passar na 2ª fase do 47º pode “<em>reaproveitar o resultado da prova objetiva</em>” e fazer direto a 2ª fase do 48º, em 28/2, pagando a taxa de inscrição (item 2.8.1 do edital do 48º). 💳 Pro 48º, quem pediu isenção tem o resultado definitivo em 2/12, o prazo limite pra pagar a taxa é 4/12, e os locais da prova objetiva saem em 4/1. ⚖️ E o mesmo edital resolve a conversa do termômetro: a correção atribui “<em>nota zero</em>” à questão “<em>sem opção assinalada</em>” e também “<em>quando a alternativa assinalada for incorreta, segundo o gabarito oficial das provas</em>” (item 3.4.5.1). Errar e deixar em branco custam o mesmo, então nenhuma fica em branco. E questão anulada vale ponto pra “<em>todos os examinandos indistintamente, inclusive aos que não tenham interposto recurso</em>” (item 5.9): no 42º, foi o que aconteceu com a questão 43. Todas as datas estão em <a href=\"" +
      APP_URL +
      "/editais/48-exame-oab\" style=\"color:#c8a04a;font-weight:600;\">aprovaoab.app.br/editais/48-exame-oab</a>.",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "Chutar as 80 não aprova ninguém, nem com muita sorte. 🎲 Se cada chute fosse um sorteio entre as quatro letras, a chance de acertar 40 ou mais seria de <strong>1 em 762 mil</strong>. Mas o chute muda de figura quando vem depois do estudo. Quem tem certeza de 30 questões e deixa as outras 50 em branco termina com 30 pontos e reprova, porque branco vale zero. Chutando essas 50 no escuro, ganha em média 12,5 pontos a mais; eliminando uma alternativa em cada uma, quase 17. 🧮 É conta de probabilidade, não estratégia de estudo: ela só mostra por que, no dia, nenhuma questão fica sem marcação.",
  },
  dica:
    "São <strong>61 dias</strong> até 10 de janeiro. 🧭 Três regras pro dia da prova, tiradas do edital e da conta de hoje. <strong>Nenhuma em branco:</strong> branco e erro valem zero do mesmo jeito. <strong>Antes de chutar, elimine:</strong> cada alternativa descartada sobe a chance de 25% pra 33% e depois pra 50%. <strong>Esqueça a letra e o tamanho:</strong> nenhum dos dois diz nada. E a eliminação mais forte é a da questão de hoje: descobrir em que degrau o enunciado mexeu, se na tipicidade, na ilicitude ou na culpabilidade, derruba de uma vez as alternativas dos outros degraus. 📌 No 48º, o boleto vence em 4/12. 🎯 Pra saber em quais matérias você ainda chuta, o <a href=\"" +
    APP_URL +
    "/dashboard\" style=\"color:#c8a04a;font-weight:600;\">diagnóstico</a> leva 10 minutos e é de graça. Boa semana. 🍀",
  examDays: 61,
  examLabel: "até a 1ª fase do 48º",
}

// Semana do edital complementar do reaproveitamento (12/11) e da janela de inscrição
// dele (23 a 30/11). Termômetro sem matéria: o estagiário como personagem da prova.
//
// SEM TRAVESSÃO no conteúdo (decisão do Pedro de 23/set/2026).
//
// Termômetro medido em 16/nov/2026 (scratchpad/etica24.cjs e buscas no banco): busca
// por "estagiári", depois ampliada para "estagi"/"estágio" porque o caderno do 46º usa
// "estagiar" e a busca estreita não acharia. Lidas uma a uma, 16 questões têm o
// estagiário ou o estágio como parte do que se pergunta, em 13 das 29 provas lidas (as
// 28 do acervo, do 18º ao 47º sem o 28º e o 46º, mais o 46º no caderno oficial tipo 3,
// s.oab.org.br/arquivos/2026/05/c58cbc52-...pdf, questão 2, gabarito definitivo C).
// Ética, 12: 18º, 19º, 22º, 23º, 29º, 33º (duas), 35º (duas), 36º, 38º e 46º.
// Trabalho, 4: 33º, 40º, 41º e 45º. Figurantes, fora da conta: 23º Empresarial, 35º
// Civil, 42º Consumidor e 43º Ética (o estagiário só ajuda o chefe). Regras repetidas:
// atos isolados do estagiário (23º e 35º), bacharel pode estagiar (29º e 46º) e
// teletrabalho de estagiário (40º e 45º).
// A busca sem tirar espaços dava ZERO estagiário no 46º: o PDF quebra a palavra. Com o
// texto sem espaço nenhum foram 4 ocorrências (controle positivo: "advogad" 63 vezes).
//
// ERRATA NO BANCO, levada ao Pedro: a 71 do caderno tipo 1 do 45º (teletrabalho de
// aprendizes e estagiários, id 4a1fdbb1...) está B no banco e A no gabarito definitivo
// (s.oab.org.br/arquivos/2026/01/183549bb-...pdf; caderno .../2025/12/d092ea6d-...pdf).
// As 3 respostas da plataforma marcaram A e contaram como erro. O e-mail não cita a
// questão nem o número da plataforma dela.
//
// Questão: 5 do caderno tipo 1 do XXXV (prova de 3/7/2022; caderno s.oab.org.br/
// arquivos/2022/07/c21110a4-...pdf), gabarito preliminar C (.../9d54ed95-...pdf).
// Anuladas só a 50 e a 59 do tipo 1 (oab.org.br/noticia/59951). O caderno separa o
// aposto com meia-risca; o e-mail usa o texto do banco, com vírgulas. Na plataforma: 11
// respostas válidas de 8 pessoas (treino A 4, B 1, C 5; diagnóstico A 1), nenhuma
// de simulado.
//
// Fontes da lei: Planalto deu timeout (curl 28). Estatuto (arts. 3º, 9º, 34 e 36) na
// norma atualizada da Câmara (www2.camara.leg.br/legin/fed/lei/1994/lei-8906-4-julho-
// 1994-349751-normaatualizada-pl.html); Regulamento Geral, art. 29, no PDF da OAB
// (oab.org.br/Content/pdf/LegislacaoOab/RegulamentoGeral.pdf); CLT, art. 75-B, § 6º, na
// publicação original da Lei 14.442/2022 na Câmara.
//
// Datas: notícia da OAB de 12/11 (oab.org.br/noticia/64787): recurso de 13 a 15/11,
// resultado final com data provável de 3/12. Edital complementar do reaproveitamento
// (s.oab.org.br/arquivos/2026/11/3c15fa78-...pdf), itens 1.1.1.1, 1.1.3, 1.1.4, 1.1.5,
// 1.1.6, 1.1.8 e 1.2.1; nenhum item fala de quem recorreu. Edital do 48º: 2ª fase em
// 28/2/2027, isenção definitiva em 2/12, taxa até 4/12 e locais em 4/1.
export const EDICAO_24: NewsletterEdicao = {
  numero: 24,
  subject: "☕ Café com OAB #24: o estagiário já caiu em 13 provas",
  preheader:
    "Procurei o estagiário em 29 provas: 16 questões, em Ética e em Trabalho, e três regras que a FGV cobrou duas vezes. E o reaproveitamento da 1ª fase abre dia 23.",
  intro: [
    "Quinta passada (12/11) saiu o resultado preliminar da 2ª fase do 47º, e o final vem em 3/12. Pra quem não passou, o reaproveitamento da 1ª fase abre na segunda (23/11) e fecha antes do resultado final. 📌 Os detalhes estão na notícia.",
    "No termômetro, um personagem que a FGV não larga: <strong>o estagiário</strong>. Procurei por ele em 29 provas e achei 16 questões, em Ética e em Trabalho, e três regras que a banca cobrou duas vezes. 🎓",
    "E a questão da semana é dele, de uma das regras que voltaram: na plataforma, 6 das 11 respostas erraram. ⚖️",
  ],
  termometro:
    "🟡 <strong>O estagiário é figurinha repetida.</strong> Procurei o estagiário em 29 provas, do 18º ao 47º: as 28 do acervo e o 46º, que li no caderno oficial (o 28º ficou de fora). Ele é parte da pergunta em <strong>16 questões de 13 provas</strong>: 12 de Ética, sobre o que ele pode fazer, quem pode estagiar e onde ele se inscreve, e 4 de Trabalho, sobre a Lei do Estágio e a CLT. A mais recente é do 46º, de maio. 🔁 <strong>E a FGV repete a regra, não só o personagem.</strong> O que o estagiário pode fazer sozinho caiu no 23º e de novo no 35º, que é a questão de hoje. Que bacharel pode estagiar caiu no 29º e no 46º. Que estagiário pode trabalhar em home office caiu no 40º e no 45º. 🎭 E ele ainda faz figuração: em Empresarial, Civil e até Consumidor, aparece no enunciado sem ser o assunto.",
  questao: {
    titulo: "🎯 A questão da semana: o que o estagiário faz sozinho",
    fonte: "FGV · Exame de Ordem XXXV/2022 · a prova de 3 de julho de 2022 · na plataforma, 6 das 11 respostas erraram",
    enunciado:
      "João é estagiário de Direito. É vedado a João praticar isoladamente, isto é, sem atuar em conjunto com o advogado ou o defensor público que o supervisiona, o seguinte ato:",
    alternativas: [
      { letra: "A", texto: "assinar petições de juntada de documentos a processos judiciais." },
      { letra: "B", texto: "obter junto aos escrivães e chefes de secretarias certidões de peças de processos em curso." },
      { letra: "C", texto: "comparecer à prática de atos extrajudiciais, sem autorização ou substabelecimento do advogado." },
      { letra: "D", texto: "retirar e devolver autos em cartório, assinando a respectiva carga." },
    ],
    gabarito: "C",
    comentario:
      "O Estatuto deixa o estagiário inscrito praticar atos de advocacia “<em>em conjunto com advogado e sob responsabilidade deste</em>” (art. 3º, § 2º), na forma do Regulamento Geral. E o art. 29 do Regulamento abre três exceções, atos que ele pode praticar “<em>isoladamente</em>”, “<em>sob a responsabilidade do advogado</em>”: “<em>retirar e devolver autos em cartório, assinando a respectiva carga</em>”, obter certidões “<em>junto aos escrivães e chefes de secretarias</em>” e “<em>assinar petições de juntada de documentos a processos judiciais ou administrativos</em>”. São as letras D, B e A, nessa ordem. O ato extrajudicial tem regra própria, no § 2º: o estagiário pode comparecer sozinho “<em>quando receber autorização ou substabelecimento do advogado</em>”. A letra C tira justamente essa condição. 🔍 É o único dos quatro que ele não pode praticar sozinho. Resposta: <strong>C</strong>.",
  },
  pegadinha:
    "A letra A foi a mais marcada entre as erradas: 5 das 11 respostas. 🎭 Assinar petição soa como ato de advogado, mas a petição de juntada está na lista do estagiário, no inciso III do § 1º. A palavra que decide a questão é <strong>isoladamente</strong>: A, B e D descrevem atos que o estagiário pode praticar sem o advogado do lado, e a C descreve o ato extrajudicial sem a autorização que o § 2º exige. 🧠 <strong>Fixa assim:</strong> sozinho, três atos de cartório (carga de autos, certidão e petição de juntada); fora do processo, só com autorização ou substabelecimento; o resto, em conjunto com o advogado. E passar disso tem nome no Estatuto: é infração disciplinar “<em>praticar, o estagiário, ato excedente de sua habilitação</em>” (art. 34, XXIX), punida com censura (art. 36, I).",
  noticia: {
    titulo: "📰 Tá rolando: saiu o preliminar da 2ª fase, e o reaproveitamento abre dia 23",
    texto:
      "📌 <strong>2ª fase do 47º:</strong> a OAB publicou na quinta (12/11) o padrão de respostas definitivo e o resultado preliminar da prova prático-profissional. O prazo de recurso acabou no domingo (15/11), e o resultado final tem “<em>data provável de 3 de dezembro de 2026</em>”. 🔁 <strong>Reaproveitamento:</strong> no mesmo dia saiu o edital complementar. Podem usar os aprovados na 1ª fase do 47º que tenham sido “<em>reprovados, ausentes ou eliminados na 2ª fase</em>” (item 1.1.6), e eles fazem direto a 2ª fase do 48º, em 28/2/2027. A inscrição vai das 17h de 23/11 às 17h de 30/11, no site da FGV, com boleto de <strong>R$ 175,00</strong> (item 1.1.1.1). Nesse prazo dá pra atualizar a cidade e a área da prova (item 1.1.4), e quem está no CadÚnico pode pedir isenção (itens 1.1.8 e 1.2.1). ⚠️ <strong>Repare nas datas:</strong> a janela fecha em 30/11, antes do resultado final, então quem recorreu da nota precisa decidir antes de saber o resultado. E quem já tinha se inscrito no 48º pelo caminho normal também pode pedir o reaproveitamento, pagando a taxa dele (item 1.1.5). 💳 Pra todo mundo do 48º: resultado definitivo da isenção em 2/12, prazo limite pra pagar a taxa em 4/12 e locais da prova objetiva em 4/1. Todas as datas estão em <a href=\"" +
      APP_URL +
      "/editais/48-exame-oab\" style=\"color:#c8a04a;font-weight:600;\">aprovaoab.app.br/editais/48-exame-oab</a>.",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "Dá pra ser estagiário depois de formado. 🎓 O § 4º do art. 9º do Estatuto diz que o estágio profissional “<em>poderá ser cumprido por bacharel em Direito que queira se inscrever na Ordem</em>”, e essa é uma das regras que a FGV repetiu: no 29º, com o Júnior, e no 46º, com o Alfredo, formado e ainda sem aprovação no Exame. O caminho contrário também existe: a OAB lembra que o Exame pode ser feito pelos “<em>estudantes de Direito do último ano do curso de graduação ou dos dois últimos semestres</em>”. E o edital do reaproveitamento traz a regra pra quem for aprovado antes da formatura: o certificado sai pra quem comprovar a matrícula nos dois últimos semestres ou no último ano até 30 de junho de 2027 (item 1.1.3). 😉",
  },
  dica:
    "São <strong>54 dias</strong> até 10 de janeiro. 🧭 A ficha do estagiário cabe num post-it e já respondeu 16 questões. <strong>Em Ética:</strong> sozinho, só os três atos de cartório do art. 29 do Regulamento Geral, e o extrajudicial com autorização ou substabelecimento; o estágio dura dois anos e pode ser cumprido por bacharel (art. 9º, §§ 1º e 4º); a inscrição é feita no Conselho Seccional do curso (§ 2º); e quem exerce atividade incompatível pode frequentar o estágio da faculdade, mas não se inscreve na OAB (§ 3º). <strong>Em Trabalho:</strong> estagiário pode fazer home office, e a CLT diz isso com todas as letras: “<em>Fica permitida a adoção do regime de teletrabalho ou trabalho remoto para estagiários e aprendizes</em>” (art. 75-B, § 6º, desde 2022). 📌 No 48º, o boleto vence em 4/12. 🎯 Pra saber onde você está nas outras matérias, o <a href=\"" +
    APP_URL +
    "/dashboard\" style=\"color:#c8a04a;font-weight:600;\">diagnóstico</a> leva 10 minutos e é de graça. Boa semana. 🍀",
  examDays: 54,
  examLabel: "até a 1ª fase do 48º",
}

// Semana da janela do reaproveitamento (23 a 30/11), antes do resultado final da 2ª fase
// do 47º (3/12). Termômetro sem matéria: quanto a FGV pede jurisprudência.
//
// SEM TRAVESSÃO no conteúdo (decisão do Pedro de 23/set/2026).
//
// Termômetro medido em 23/nov/2026 (scratchpad/juris25.cjs, juris25b.cjs, juris25c.cjs e
// conta25.cjs). Marcador de tribunal (STF, STJ, TST, TSE, "tribunais superiores", súmula,
// jurisprudência, "entendimento do/consolidado", OJ, repercussão geral, repetitivo) nas
// 2.232 questões do acervo: 191 com marcador, 111 no comando (as duas últimas frases do
// enunciado). As 191 foram lidas uma a uma: 69 mandam responder pelo entendimento de um
// tribunal; nas outras, o tribunal está na história ("impetrou no STF"), numa alternativa
// de competência ou é o próprio tema de lei (a súmula vinculante como instituto, art.
// 103-A). Das 111 marcadas no comando, 42 (38%) não pediam nada ao tribunal: por isso vale
// a leitura à mão, não o regex. A busca de recall ("precedente", "posicionamento",
// "orientação", "Corte", "tribunais") achou mais uma: 1682ea96, 38º, Opiniões Consultivas
// da Corte IDH. São 70 no acervo. O 46º, fora do acervo, foi lido no caderno oficial tipo 3
// (s.oab.org.br/arquivos/2026/05/c58cbc52-...pdf): 4, as questões 17 e 18 (Direitos
// Humanos; Constitucional vai da 11 à 16) e 78 e 79 (Processo do Trabalho). Total: 74 de
// 2.312. Por prova: 3,7 (18º-27º), 2,1 (29º-37º, sem o 28º) e 1,8 (38º-47º); nenhuma no
// 33º, no 40º e no 41º. Trabalho + Processo do Trabalho: 41, todas citando o TST, 22 com
// "entendimento consolidado do TST" ao pé da letra. Última vez: Ética no 19º (só 18º e
// 19º), Constitucional no 31º, Penal no 24º, Processo Penal no 32º. Novas: Direitos
// Humanos no 38º, 45º e 46º (2); Civil no 45º e 47º (2). Na plataforma, as 70 quase não
// têm resposta (31 respostas de 11 pessoas), então não há taxa a citar.
//
// Questão: 16 do caderno tipo 1 do 39º (prova de 19/11/2023; caderno s.oab.org.br/
// arquivos/2023/11/8340b3e9-...pdf), gabarito definitivo B (.../2023/12/a664be30-...pdf,
// com as anuladas 18, 49 e 63 do tipo 1; notícias oab.org.br/noticia/61666 e 61800). Na
// plataforma: 19 respostas válidas de 17 pessoas (treino B 7, D 5, C 2, A 1; diagnóstico
// B 3, D 1), nenhuma de simulado.
//
// Fontes da lei: o Planalto derrubou a conexão (curl 56). Constituição na norma atualizada
// da Câmara (www2.camara.leg.br/legin/fed/consti/1988/constituicao-1988-5-outubro-1988-
// 322142-normaatualizada-pl.html, compilada até a EC 140/2026): arts. 22 (não fala em
// deficiência), 23, II, 24, XIV e §§ 1º a 3º, 25, § 1º, e 30, I e II. A contagem da
// curiosidade é do mesmo texto: "portador(a)(s) de deficiência" 11 vezes; "com
// deficiência" 4, vindas das ECs 94/2016 (art. 100, § 2º), 103/2019 (art. 40, § 4º-A, e
// art. 201, § 1º, I) e 114/2021 (ADCT, art. 107-A).
//
// Datas: o portal do Exame não publicou nada depois de 12/11 (examedeordem.oab.org.br).
// Notícia da OAB de 12/11 (oab.org.br/noticia/64787) e edital complementar do
// reaproveitamento (s.oab.org.br/arquivos/2026/11/3c15fa78-...pdf), itens 1.1.1.1, 1.1.5
// e 1.1.6; edital do 48º para isenção, taxa e locais. A nota da FGV sobre o uso de IA na
// correção da 2ª fase ficou de fora: só apareceu em jornal e em blog de curso, sem o texto
// oficial.
export const EDICAO_25: NewsletterEdicao = {
  numero: 25,
  subject: "☕ Café com OAB #25: a FGV pede cada vez menos jurisprudência",
  preheader:
    "Procurei em 29 provas as questões que mandam responder pelo entendimento de um tribunal: eram 3,7 por prova e agora são 1,8, e mais da metade é do TST. E o reaproveitamento fecha segunda.",
  intro: [
    "O reaproveitamento da 1ª fase abriu ontem (23/11) às 17h e fecha na segunda (30/11), às 17h. 📌 Quem passou na 1ª fase do 47º e não passou na 2ª tem até lá, e os detalhes estão na notícia.",
    "No termômetro, a dúvida de quem tem 47 dias pela frente: lei seca ou jurisprudência? Contei quantas vezes a FGV manda responder <strong>pelo entendimento de um tribunal</strong>, e a resposta é: pouco, e cada vez menos. 📊",
    "E a questão da semana é de Constitucional, matéria que não pede jurisprudência no comando desde o 31º: a resposta está escrita na Constituição, e na plataforma 9 das 19 respostas erraram. ⚖️",
  ],
  termometro:
    "🟢 <strong>A 1ª fase é de lei seca, e cada vez mais.</strong> Procurei, em 29 provas do 18º ao 47º (as 28 do acervo e o 46º, no caderno oficial; o 28º ficou de fora), as questões que mandam responder pelo entendimento de um tribunal, pela jurisprudência ou por súmula. Achei <strong>74 em 2.312</strong>, uma em cada 31. 📉 <strong>E o pedido está sumindo:</strong> eram 3,7 por prova do 18º ao 27º, 2,1 do 29º ao 37º e 1,8 do 38º ao 47º. O 33º, o 40º e o 41º não tiveram nenhuma. ⚖️ <strong>Quando pede, mais da metade é do TST:</strong> 41 das 74 são de Trabalho e Processo do Trabalho, 22 delas com a mesma fórmula no comando, o “<em>entendimento consolidado do TST</em>”. Em Ética foram só duas, no 18º e no 19º. Em Constitucional, a última foi no 31º; em Penal e Processo Penal, no 32º. 👀 <strong>Mas o pedido apareceu em dois lugares:</strong> Direitos Humanos passou a pedir a Corte Interamericana e o STF (no 38º, no 45º e duas vezes no 46º), e Civil, que não tinha nenhuma até o 44º, pediu as súmulas do STJ no 45º e a jurisprudência do STJ e do STF no 47º. Uma ressalva: a conta pega o pedido escrito no enunciado. A resposta certa pode seguir uma súmula sem o enunciado avisar.",
  questao: {
    titulo: "🎯 A questão da semana: quem legisla sobre a pessoa com deficiência",
    fonte: "FGV · Exame de Ordem XXXIX/2023 · a prova de 19 de novembro de 2023 · na plataforma, 9 das 19 respostas erraram",
    enunciado:
      "O Governador do Estado Alfa, recém-empossado, apresentou projeto de lei à Assembleia Legislativa no qual propôs políticas de proteção específicas, direcionadas às pessoas com deficiência no âmbito do seu Estado, visto ser esta uma de suas pautas durante a campanha eleitoral. Com base na situação hipotética narrada e no sistema jurídico-constitucional brasileiro, em relação ao projeto de lei, assinale a opção correta.",
    alternativas: [
      { letra: "A", texto: "A competência para legislar sobre a proteção das pessoas com deficiência é matéria de interesse local, de competência dos Municípios." },
      { letra: "B", texto: "Os Estados podem legislar concorrentemente com a União sobre a matéria." },
      { letra: "C", texto: "À União compete, privativamente, legislar sobre a proteção das pessoas com deficiência." },
      { letra: "D", texto: "O projeto de lei está de acordo com a CRFB/88, visto que trata de matéria que o texto constitucional dispõe, expressamente, ser afeta à competência residual dos Estados." },
    ],
    gabarito: "B",
    comentario:
      "A resposta está no art. 24 da Constituição: “<em>Compete à União, aos Estados e ao Distrito Federal legislar concorrentemente sobre</em>” uma lista de 16 matérias, e a do inciso XIV é a do enunciado, “<em>proteção e integração social das pessoas portadoras de deficiência</em>”. Na competência concorrente, a União fica com as normas gerais (§ 1º), o Estado suplementa (§ 2º) e, sem lei federal de normas gerais, o Estado exerce a competência plena (§ 3º). O projeto do Governador cabe nesse espaço: é a letra B. 🔍 A letra A erra o ente: o Município legisla sobre interesse local (art. 30, I) e, aqui, só suplementa a lei federal e a estadual (art. 30, II). A C erra o tipo: a matéria não está no art. 22, que lista o que a União legisla privativamente. E a D, a mais marcada entre as erradas, erra o motivo, como explico abaixo. Resposta: <strong>B</strong>.",
  },
  pegadinha:
    "A letra D levou 6 dos 9 erros, e ela acerta a metade: o Estado pode, sim, legislar sobre o tema. 🎭 O erro está no motivo. A competência residual dos Estados existe e está no art. 25, § 1º: “<em>São reservadas aos Estados as competências que não lhes sejam vedadas por esta Constituição</em>”. Ela cobre o que a Constituição não distribuiu. A proteção da pessoa com deficiência foi distribuída com todas as letras, no art. 24, XIV, e por isso é concorrente. Repare que a própria alternativa se contradiz: o que está “expressamente” no texto não é residual. 🧠 <strong>Fixa assim:</strong> o mesmo tema aparece duas vezes na Constituição. No art. 23, II, é a competência comum de “<em>cuidar da saúde e assistência pública, da proteção e garantia das pessoas portadoras de deficiência</em>”: agir, e aí entram todos os entes, inclusive o Município. No art. 24, XIV, é legislar, e o Município não está no caput. Agir é o 23; legislar é o 24.",
  noticia: {
    titulo: "📰 Tá rolando: a janela do reaproveitamento está aberta até segunda",
    texto:
      "📌 <strong>Reaproveitamento:</strong> a inscrição pra usar a 1ª fase do 47º no 48º abriu ontem (23/11) às 17h e vai até as 17h de segunda (30/11), no site da FGV, com boleto de <strong>R$ 175,00</strong> (item 1.1.1.1 do edital complementar). Podem pedir os aprovados na 1ª fase do 47º que tenham sido “<em>reprovados, ausentes ou eliminados na 2ª fase</em>” (item 1.1.6), e quem já tinha se inscrito no 48º pelo caminho normal também pode pedir (item 1.1.5). ⚠️ <strong>Repare na ordem:</strong> a janela fecha antes do resultado final da 2ª fase do 47º, que tem “<em>data provável de 3 de dezembro de 2026</em>”, então quem recorreu da nota decide sem saber o resultado. 💳 Pra todo mundo do 48º: resultado definitivo da isenção em 2/12, prazo limite pra pagar a taxa em 4/12 e locais da prova objetiva em 4/1. Todas as datas estão em <a href=\"" +
      APP_URL +
      "/editais/48-exame-oab\" style=\"color:#c8a04a;font-weight:600;\">aprovaoab.app.br/editais/48-exame-oab</a>.",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "A FGV escreveu “<em>pessoas com deficiência</em>”, mas o art. 24, XIV, diz “<em>pessoas portadoras de deficiência</em>”. 📖 A Constituição usa a expressão antiga 11 vezes; a nova, só 4, todas trazidas por emendas de 2016 pra cá (as de número 94, 103 e 114). Na prova, quem procura a palavra exata do artigo não acha; quem conhece a regra, acha. 😉",
  },
  dica:
    "São <strong>47 dias</strong> até 10 de janeiro. 🧭 Se a prova é de lei seca, o estudo também é: leia o artigo, não o resumo dele. Em Constitucional, comece pelas competências, lado a lado: o art. 21 (o que a União faz), o 22 (o que a União legisla privativamente), o 23 (o que todos os entes fazem), o 24 (o que União, Estados e DF legislam concorrentemente) e o 30 (o Município). A questão de hoje mora na fronteira entre o 23 e o 24. ⚖️ No Trabalho e no Processo do Trabalho, a exceção: ali a súmula do TST faz parte da matéria. 📌 No 48º, a isenção definitiva sai em 2/12 e o boleto vence em 4/12. 🎯 Pra saber onde você está nas outras matérias, o <a href=\"" +
    APP_URL +
    "/dashboard\" style=\"color:#c8a04a;font-weight:600;\">diagnóstico</a> leva 10 minutos e é de graça. Boa semana. 🍀",
  examDays: 47,
  examLabel: "até a 1ª fase do 48º",
}

// Semana de três datas: isenção definitiva do 48º (2/12), resultado final da 2ª fase do
// 47º (3/12) e prazo limite da taxa do 48º (4/12). Termômetro sem matéria: a dica da
// palavra absoluta ("sempre", "nunca", "apenas"...), continuação da #23.
//
// SEM TRAVESSÃO no conteúdo (decisão do Pedro de 23/set/2026).
//
// Termômetro medido em 30/nov/2026 (scratchpad/abs26.cjs). Palavras: sempre, nunca, jamais,
// somente, apenas, exclusivamente, "em hipótese alguma" e "em nenhuma hipótese", com
// fronteira de palavra que enxerga acento (o \b do JavaScript não enxerga o "ê") e sem
// contar "não somente", "não apenas" e "não só". "Qualquer", "necessariamente" e
// "independentemente" ficaram de fora: medidos à parte (angulos26.cjs), não funcionam como
// absolutos no texto da FGV (o último é a certa em 27%). Nas 8.928 alternativas das 2.232
// questões do acervo: 1.016 com a palavra, certa em 133 (13,1%); sem, 7.912, certa em 2.099
// (26,5%). Exclusivamente 5/67, sempre 5/46, apenas 71/520, somente 51/360. Por bloco: 15,2%
// (18º-27º), 13,3% (29º-37º), 10,1% (38º-47º). Por matéria (40+ alternativas): Constitucional
// 7,9% (114), Tributário 23,9% (67), Penal 21,5% (65), Empresarial 2,2% (46). Nas 500
// questões com só uma alternativa absoluta, ela é a certa em 56. O 46º (fora do acervo) não
// entrou. Plataforma: 1.166 erros, 147 na alternativa absoluta (12,6%); sorteando entre as
// erradas de cada questão seriam 144 (12,4%). Ângulos medidos e descartados antes deste:
// prazos (só 31 questões com as 4 alternativas de tempo, 12 respostas na plataforma) e leis
// citadas pelo número (só 138 questões; a FGV cita a lei pelo nome).
//
// Questão: 38 do caderno tipo 1 do 45º (prova de 21/12/2025), gabarito definitivo D, sem
// anuladas no tipo 1 (s.oab.org.br/arquivos/2026/01/183549bb-ee34-4ac4-aefb-5962d96acca0.pdf,
// notícia oab.org.br/noticia/63765). Na plataforma só 3 respostas (diagnóstico D 2, C 1): a
// fonte não cita taxa. A candidata com mais erros caindo na absoluta (43fc450b, 34º) ficou
// fora pelo mesmo motivo da #25: a resposta depende de jurisprudência sobre fracionamento de
// precatório. Exemplo do 35º na pegadinha: questão 6 do tipo 1, gabarito preliminar C
// (s.oab.org.br/arquivos/2022/07/9d54ed95-...pdf, notícia 59908); anuladas só a 50 e a 59
// (notícia 59951).
//
// Fontes da lei: Código Civil (arts. 270, 276 e 1.997) na norma atualizada da Câmara
// (www2.camara.leg.br/legin/fed/lei/2002/lei-10406-10-janeiro-2002-432893-normaatualizada-
// pl.html); Estatuto (art. 56, § 1º) em .../lei/1994/lei-8906-4-julho-1994-349751-
// normaatualizada-pl.html.
//
// Datas: edital do 48º, cronograma e item 2.6.8.1 (quem teve a isenção indeferida paga até
// 4/12); notícia da OAB de 12/11 (oab.org.br/noticia/64787) pro resultado final da 2ª fase.
// O portal do Exame não publicou nada depois de 12/11.
export const EDICAO_26: NewsletterEdicao = {
  numero: 26,
  subject: "☕ Café com OAB #26: testei a dica do “sempre” e do “apenas”",
  preheader:
    "Em 8.928 alternativas, as que têm “sempre”, “apenas” ou “exclusivamente” foram a certa 13% das vezes, contra 27% das outras. E a questão da semana mostra quando a dica derruba.",
  intro: [
    "Semana de datas: a isenção definitiva do 48º sai amanhã (2/12), o resultado final da 2ª fase do 47º tem data provável na quinta (3/12) e o boleto do 48º vence na sexta (4/12). 📌 Os detalhes estão na notícia.",
    "No termômetro, testei a dica de prova mais repetida que existe: desconfiar da alternativa com “sempre”, “nunca” ou “apenas”. Ela funciona, mas pela metade, e quem erra na plataforma não está usando. 📊",
    "E a questão da semana é o caso em que a dica derruba: a única alternativa com “apenas” era a certa, porque o “apenas” estava no artigo. ⚖️",
  ],
  termometro:
    "🟡 <strong>A palavra absoluta é pista, não regra.</strong> Na #23 vimos que a letra e o tamanho da alternativa não dizem nada sobre o gabarito. Desta vez testei a dica de cursinho mais famosa: desconfiar de “sempre”, “nunca”, “jamais”, “apenas”, “somente”, “exclusivamente” e parecidas. Nas 8.928 alternativas das 28 provas do acervo, 1.016 têm uma dessas palavras (sem contar “não apenas” e “não somente”). 📉 <strong>E elas são a certa bem menos:</strong> 13% das vezes, contra 27% das alternativas sem nenhuma delas. “Exclusivamente” foi a certa em 5 de 67; “sempre”, em 5 de 46. A pista ficou mais forte com o tempo (15% do 18º ao 27º, 10% do 38º ao 47º) e muda de matéria pra matéria: em Constitucional, a absoluta foi a certa em 8% das vezes; em Tributário, em 24%, quase o acaso. ⚠️ <strong>Mas não é regra:</strong> em 133 questões, a certa tinha a palavra absoluta. E nas 500 em que só uma alternativa tinha, ela foi a certa 56 vezes. 👀 <strong>E quem erra na plataforma não está usando a pista:</strong> os erros caem na alternativa absoluta 12,6% das vezes, praticamente o que daria sortear entre as erradas (12,4%).",
  questao: {
    titulo: "🎯 A questão da semana: o “apenas” que veio do artigo",
    fonte: "FGV · Exame de Ordem XLV/2025 · a prova de 21 de dezembro de 2025",
    enunciado:
      "Mateus e Pedro adquiriram um veículo de Joana, figurando ambos como devedores solidários. Foi pactuado que o pagamento seria feito no prazo de 30 dias, contado da data da celebração do contrato. Ocorre que, dez dias após o acordo, Mateus faleceu, deixando dois herdeiros. Sobre as obrigações de cada um dos herdeiros de Mateus, assinale a afirmativa correta.",
    alternativas: [
      { letra: "A", texto: "Estão obrigados a pagar a dívida como um todo, se a obrigação for divisível, com direito de ação regressiva contra Pedro." },
      { letra: "B", texto: "Estão desobrigados de qualquer pagamento, pois a responsabilidade pelo pagamento não é transmitida aos herdeiros." },
      { letra: "C", texto: "São obrigados, individualmente, a pagar a dívida que corresponder ao devedor solidário falecido, pois a obrigação é divisível." },
      { letra: "D", texto: "São obrigados a pagar apenas a parte que corresponder à sua cota hereditária, pois a obrigação é divisível." },
    ],
    gabarito: "D",
    comentario:
      "A resposta está no art. 276 do Código Civil: “<em>Se um dos devedores solidários falecer deixando herdeiros, nenhum destes será obrigado a pagar senão a quota que corresponder ao seu quinhão hereditário, salvo se a obrigação for indivisível</em>”. A solidariedade não passa inteira pra cada herdeiro: cada um responde só pela sua quota, e a dívida aqui é de dinheiro, que se divide. É a letra D. 🔍 A letra A inverte a exceção: cobrar a dívida inteira de cada herdeiro só caberia se a obrigação fosse indivisível. A B esquece que “<em>A herança responde pelo pagamento das dívidas do falecido</em>” (art. 1.997). E a C cobra de cada herdeiro a parte inteira de Mateus, quando o artigo limita cada um à sua quota. Resposta: <strong>D</strong>.",
  },
  pegadinha:
    "A armadilha aqui é a própria dica do termômetro: quem descarta por reflexo a alternativa com “apenas” joga fora a certa. 🎭 O “apenas” da D não é exagero da banca, é a tradução do artigo, que diz “<em>nenhum destes será obrigado a pagar senão a quota</em>”. E a lei fala assim o tempo todo. No 35º, a certa de Ética dizia que o ex-presidente de Seccional tem “<em>apenas direito de voz</em>”, porque o Estatuto diz que ele é membro honorário vitalício “<em>somente com direito a voz em suas sessões</em>” (art. 56, § 1º). 🧠 <strong>Fixa assim:</strong> palavra absoluta que você não reconhece de nenhum artigo é sinal amarelo; a que você reconhece do artigo é a resposta.",
  noticia: {
    titulo: "📰 Tá rolando: três datas do Exame nesta semana",
    texto:
      "📌 <strong>Quarta (2/12):</strong> sai o resultado definitivo da análise dos pedidos de isenção da taxa do 48º. Quem tiver o pedido negado precisa imprimir o boleto na página de acompanhamento da FGV, “<em>para pagamento até o dia 4 de dezembro de 2026</em>” (item 2.6.8.1 do edital): são só dois dias. 📌 <strong>Quinta (3/12):</strong> o resultado final da 2ª fase do 47º tem “<em>data provável de 3 de dezembro de 2026</em>”. 💳 <strong>Sexta (4/12):</strong> é o prazo limite pra pagar a taxa de inscrição do 48º, pra todo mundo que ainda não pagou. O reaproveitamento da 1ª fase do 47º fechou ontem (30/11), às 17h. Depois disso, a próxima data é 4/1, com os locais da prova objetiva, e a prova é 10/1. Todas as datas estão em <a href=\"" +
      APP_URL +
      "/editais/48-exame-oab\" style=\"color:#c8a04a;font-weight:600;\">aprovaoab.app.br/editais/48-exame-oab</a>.",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "O Código Civil tem a regra espelho pro lado de quem recebe. Se quem morre é um dos credores solidários, o art. 270 diz que cada herdeiro “<em>só terá direito a exigir e receber a quota do crédito que corresponder ao seu quinhão hereditário</em>”, com a mesma ressalva da obrigação indivisível. 🔁 Repare no “só”: mais uma palavra absoluta que é a própria regra. Na prova, a pergunta pode vir pelo lado de quem deve ou de quem recebe, e a resposta tem o mesmo desenho: cada herdeiro, a sua quota. 😉",
  },
  dica:
    "São <strong>40 dias</strong> até 10 de janeiro. 🧭 Como usar a pista sem cair nela: primeiro, resolva pela regra. Se ficar entre duas, pergunte de onde veio a palavra absoluta. Se você reconhece o “somente” de um artigo, ele é a resposta; se é a banca apertando a frase, desconfie. E nunca elimine uma alternativa só pela palavra: 133 respostas certas do acervo tinham uma. 📌 No 48º, o boleto vence na sexta (4/12). 🎯 Pra saber onde você está nas matérias, o <a href=\"" +
    APP_URL +
    "/dashboard\" style=\"color:#c8a04a;font-weight:600;\">diagnóstico</a> leva 10 minutos e é de graça. Boa semana. 🍀",
  examDays: 40,
  examLabel: "até a 1ª fase do 48º",
}

export const EDICAO_27: NewsletterEdicao = {
  numero: 27,
  subject: "☕ Café com OAB #27: a FGV está falando com você",
  preheader:
    "No 46º e no 47º, quase 4 em cada 10 enunciados se dirigiram a você. No 18º, eram 3. E uma matéria nunca fez isso.",
  intro: [
    "Hoje é 8 de dezembro, Dia da Justiça: é feriado na Justiça Federal, inclusive nos Tribunais Superiores (Lei 5.010/66, art. 62, IV). A contagem pra prova é que não tira folga. ⏳",
    "No termômetro, uma mudança que passa batida de quem resolve questão solta: a FGV está cada vez mais colocando você dentro da história. 📊",
    "E a questão da semana é um cliente que chega ao seu escritório com uma certeza. A orientação certa é dizer que, no caso dele, ela não vale. ⚖️",
  ],
  termometro:
    "🟡 <strong>Um em cada três enunciados já fala com você.</strong> Contei, nas 28 provas do acervo e no caderno do 46º, quantos enunciados se dirigem ao candidato com a palavra “você” (sem contar fala de personagem entre aspas). Do 18º ao 27º eram 7%. Do 29º ao 37º, 15%. Do 38º ao 47º, <strong>33%</strong>. No 18º foram 3 questões de 80; no 46º, 32; no 47º, 31. 📈 <strong>E o seu papel é quase sempre o de advogado:</strong> o cliente procura você, consulta você, você ajuíza, você orienta. Nas 396 questões do acervo com “você”, em nenhuma você é o juiz, o promotor ou o delegado. 🔎 <strong>A exceção que chama atenção é Ética:</strong> das 232 questões de Ética do acervo, nenhuma fala com você, e as 8 do 46º também não. Lá o advogado é sempre o outro. 📏 <strong>Um detalhe pro relógio:</strong> do 38º ao 47º, o enunciado com “você” tem cerca de 20% mais texto que os outros (667 contra 559 caracteres, na mediana do acervo).",
  questao: {
    titulo: "🎯 A questão da semana: o cliente que chega com certeza",
    fonte: "FGV · Exame de Ordem XLVII/2026 · questão 16 do caderno tipo 1",
    enunciado:
      "Antônio Silva, anos após adquirir a nacionalidade brasileira por naturalização, teve sua extradição requerida por Estado estrangeiro, em razão da suposta prática de crime comum cometido antes da conclusão do processo de naturalização. Ao ser cientificado do pedido, procurou você, como advogado(a), sustentando que, por ostentar a condição de brasileiro, não poderia ser entregue ao Estado requerente. Assinale a opção que expressa, corretamente, a orientação jurídica dada.",
    alternativas: [
      { letra: "A", texto: "O pedido poderá ser admitido, pois a Constituição da República autoriza a extradição do brasileiro naturalizado na situação concreta apresentada." },
      { letra: "B", texto: "O pedido não poderá ser acolhido, pois a aquisição da nacionalidade brasileira impede a extradição por fatos praticados em momento anterior à naturalização." },
      { letra: "C", texto: "A extradição somente poderá ser admitida se ficar demonstrado que o fato imputado corresponde ao tráfico ilícito de substâncias entorpecentes ou drogas afins." },
      { letra: "D", texto: "A extradição dependerá da demonstração da gravidade da infração penal atribuída ao naturalizado, sendo irrelevante o momento em que ocorreu a sua naturalização." },
    ],
    gabarito: "A",
    comentario:
      "A Constituição resolve num inciso (art. 5º, LI): “<em>nenhum brasileiro será extraditado, salvo o naturalizado, em caso de crime comum, praticado antes da naturalização, ou de comprovado envolvimento em tráfico ilícito de entorpecentes e drogas afins, na forma da lei</em>”. Antônio é naturalizado, o crime é comum e veio antes da naturalização: cabe na primeira exceção. É a letra A. 🔍 A B é o que o cliente quer ouvir, mas a naturalização não apaga o crime anterior. A C troca uma exceção pela outra: o tráfico é a segunda porta, e aqui nem precisa dele. A D inventa um requisito de gravidade e ainda diz que o momento da naturalização não importa, quando é ele que decide. Resposta: <strong>A</strong>.",
  },
  pegadinha:
    "A armadilha é advogar pelo desejo do cliente. Quando você é o advogado da história, a alternativa que o protege parece a resposta, mas o comando pede a orientação <strong>correta</strong>, não a mais favorável. 🎭 Antônio diz que é brasileiro, e é mesmo. O que ele não separa é nato de naturalizado. 🧠 <strong>Fixa assim:</strong> brasileiro nato nunca é extraditado; o naturalizado pode ser em dois casos, crime comum praticado antes da naturalização ou comprovado envolvimento em tráfico. E para o tráfico o inciso não exige que seja antes.",
  noticia: {
    titulo: "📰 Tá rolando: o 47º fechou, o 48º está chegando",
    texto:
      "📌 Na quinta passada (3/12), a OAB publicou o <a href=\"https://www.oab.org.br/noticia/64921/confira-o-resultado-definitivo-do-47-exame-de-ordem-unificado\" style=\"color:#c8a04a;font-weight:600;\">resultado definitivo da 2ª fase do 47º</a>, junto com as respostas aos recursos. Parabéns a quem passou! 🎉 Pra quem vai de 48º, a próxima data é <strong>4 de janeiro</strong>, com a divulgação dos locais da prova objetiva, e a prova é <strong>10 de janeiro</strong>. Todas as datas estão em <a href=\"" +
      APP_URL +
      "/editais/48-exame-oab\" style=\"color:#c8a04a;font-weight:600;\">aprovaoab.app.br/editais/48-exame-oab</a>.",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "Durante muito tempo, quem ganhasse outra nacionalidade podia perder a brasileira (salvo exceções), e a proteção contra a extradição ia junto. Foi assim que uma brasileira nata, naturalizada nos Estados Unidos, teve a perda da nacionalidade confirmada pelo STF e foi extraditada em janeiro de 2018, para responder pela morte do marido. A <strong>EC 131/2023</strong> mudou isso: hoje a perda só vem em duas hipóteses, o cancelamento judicial da naturalização (por fraude ou atentado contra a ordem constitucional e o Estado Democrático) ou o pedido expresso, desde que não deixe a pessoa apátrida. E quem renuncia ainda pode readquirir a nacionalidade originária (art. 12, §§ 4º e 5º). 🌎",
  },
  dica:
    "São <strong>33 dias</strong> até 10 de janeiro. 🧭 Quando o enunciado falar com você, faça três coisas: leia primeiro a última frase, que diz se querem a orientação, a medida cabível ou a tese; marque de que lado você está; e responda pela regra, não pelo que ajuda o seu cliente. Reserve um pouco mais de tempo, porque esses enunciados costumam ser mais longos. 🎯 Pra saber onde você está nas matérias, o <a href=\"" +
    APP_URL +
    "/dashboard\" style=\"color:#c8a04a;font-weight:600;\">diagnóstico</a> leva 10 minutos e é de graça. Boa semana. 🍀",
  examDays: 33,
  examLabel: "até a 1ª fase do 48º",
}

// Semana sem data do Exame (a próxima é 4/1) e com o começo da suspensão dos prazos
// processuais no domingo, 20/12 (CPC, art. 220; CLT, art. 775-A; CPP, art. 798-A).
// Termômetro sem matéria: prazo, o ângulo guardado desde a #26.
//
// SEM TRAVESSÃO no conteúdo (decisão do Pedro de 23/set/2026).
//
// Termômetro medido em 14/dez/2026 na cópia do acervo feita em 7/12 (scratchpad/n28/
// conta28.cjs, com controles do extrator). "Prazo" como palavra inteira, com fronteira que
// enxerga acento, no enunciado ou nas alternativas: 346 de 2.232 questões; 12,9% (18º-27º),
// 15,9% (29º-37º), 18,0% (38º-47º). Tempo ("N dias/meses/anos/horas/semanas", número em
// algarismo ou por extenso) em 3 ou 4 alternativas: 59 questões, lidas à mão; 15 saíram por
// não serem prazo (pena, jornada, férias, licença, estabilidade, tempo de serviço). Nas 44 que
// ficaram: a certa tem um prazo que nenhuma errada tem em 12; a certa tem o mesmo conjunto de
// prazos de pelo menos uma errada em 28 (em 11, toda alternativa com prazo traz o mesmo); a
// certa não tem prazo em 4. Recall: número composto por extenso, "48h" e "biênio" não
// aparecem em 3 ou mais alternativas de nenhuma questão e não mudam a conta das 44.
//
// Questão: 80 do caderno tipo 1 do 44º (prova de 17/8/2025), gabarito preliminar e definitivo
// A (caderno s.oab.org.br/arquivos/2025/08/fda2cc49-fbbd-4893-9b75-0f61c177cd5d.pdf; gabaritos
// .../2025/08/30bc168f-0f26-40fa-95f9-6e171a117784.pdf e .../2025/09/b6fb7503-e2cf-4e9b-
// 8b0a-9b822df591fe.pdf; notícias oab.org.br/noticia/63314 e 63382). O banco escreve "em
// relação a Soraya" e o caderno "em relação à Soraya": aqui vai o texto do caderno. O exemplo
// do termômetro é a 43 do mesmo caderno (ECA, apelação), gabarito definitivo A.
//
// Fontes da lei na Câmara, porque o Planalto derrubou a conexão (curl 56): CLT, art. 10-A,
// na publicação original da Lei 13.467/2017 (www2.camara.leg.br/legin/fed/lei/2017/lei-13467-
// 13-julho-2017-785204-publicacaooriginal-153369-pl.html); CLT, arts. 775 e 775-A (este da Lei
// 13.545/2017), na norma atualizada (.../declei/1940-1949/decreto-lei-5452-1-maio-1943-415500-
// normaatualizada-pe.html); CPC, arts. 219 e 220 (.../lei/2015/lei-13105-16-marco-2015-780273-
// normaatualizada-pl.html); CPP, arts. 798 e 798-A (.../declei/1940-1949/decreto-lei-3689-3-
// outubro-1941-322206-normaatualizada-pe.html) e Lei 14.365/2022 (.../lei/2022/lei-14365-2-
// junho-2022-792762-publicacaooriginal-165436-pl.html), em vigor desde a publicação (DOU de
// 3/6/2022), antes do corte de legislação do item 3.6.14.4 do edital do 48º.
//
// Datas: edital do 48º (s.oab.org.br/arquivos/2026/09/fb43fb37-838e-4d33-a863-99fa1f98b921.pdf):
// locais e atendimento especializado em 4/1 (itens 3.1.1.1 e 2.7.1.7), prova das 13h às 18h
// (3.1.1), portões às 12h30 (3.6.2), gabarito preliminar em 10/1 (cronograma), recurso das 0h
// de 12/1 às 23h59 de 14/1 (5.3), gabarito definitivo e resultado preliminar em 27/1.
export const EDICAO_28: NewsletterEdicao = {
  numero: 28,
  subject: "☕ Café com OAB #28: saber o prazo quase nunca basta",
  preheader:
    "Em 44 questões com prazo nas alternativas, saber o número resolvia 12. E domingo começa a pausa dos prazos processuais, mas a sua prova não para.",
  intro: [
    "Domingo (20/12) começa a suspensão dos prazos processuais, que vai até 20 de janeiro, inclusive, no CPC (art. 220) e na CLT (art. 775-A). A sua prova, no dia 10 de janeiro, cai dentro dessa pausa, mas não para. ⏳",
    "Por isso o termômetro desta semana é sobre prazo. E o resultado mostra que decorar o número rende menos do que parece. 📊",
    "A questão da semana tem “2 anos” em três alternativas, e só uma está certa. ⚖️",
  ],
  termometro:
    "🟡 <strong>Saber o número do prazo quase nunca basta.</strong> A palavra “prazo” aparece em 346 das 2.232 questões do acervo, e cada vez mais: está em 13% das questões do 18º ao 27º e em 18% das do 38º ao 47º. Mas só 44 trazem um prazo em três ou quatro alternativas, menos de duas por prova (contei só prazo; ficaram de fora 15 em que o tempo era de pena, jornada, férias, licença, estabilidade ou serviço). 🔢 <strong>Nessas 44, o número sozinho resolvia 12.</strong> Em 28, a certa tinha o mesmo prazo de pelo menos uma errada, e em 11 delas toda alternativa que falava em prazo trazia o mesmo número. Nas outras 4, a certa nem falava em prazo. 🧭 <strong>O que decide é o resto:</strong> de quando se conta, até quando, se é em dias úteis, o que suspende e qual é o recurso. No 44º, duas alternativas davam 10 dias para a apelação do adolescente; a certa era a que dizia que o sistema recursal do ECA é o do Código de Processo Civil, e a errada falava no de Processo Penal.",
  questao: {
    titulo: "🎯 A questão da semana: três vezes “2 anos”",
    fonte: "FGV · Exame de Ordem XLIV/2025 · questão 80 do caderno tipo 1",
    enunciado:
      "Soraya integrava o contrato social de uma sociedade empresária, mas se afastou dela em janeiro de 2019 e registrou sua saída perante a Junta Comercial em dezembro de 2021. Joana foi empregada da sociedade empresária em questão de abril de 2019 a setembro de 2022, tendo ajuizado reclamação trabalhista em outubro de 2023. Obteve vitória judicial e iniciou a execução em janeiro de 2025. Não tendo a sociedade empresária solvabilidade, requereu o direcionamento da execução contra os sócios atuais, sem êxito. Então, requereu que a execução fosse feita em relação à Soraya. Considerando esses fatos e o que prevê a CLT, assinale a afirmativa correta.",
    alternativas: [
      { letra: "A", texto: "É possível a execução de Soraya porque, entre a averbação de sua saída e o ajuizamento da ação, transcorreu prazo inferior a 2 anos." },
      { letra: "B", texto: "Uma vez que entre o afastamento de Soraya e o início da execução transcorreu prazo superior a 2 anos, ela não poderá ser executada." },
      { letra: "C", texto: "Entre o afastamento de Soraya e o ajuizamento da ação transcorreu prazo superior a 2 anos, pelo que a ex-sócia não poderá ser executada." },
      { letra: "D", texto: "Tendo sido sócia à época da prestação dos serviços de Joana, e enriquecido com o seu labor, Soraya pode ser executada a qualquer tempo." },
    ],
    gabarito: "A",
    comentario:
      "A resposta está no art. 10-A da CLT, incluído pela reforma trabalhista (Lei 13.467/2017): o sócio retirante responde de forma subsidiária pelas dívidas trabalhistas do período em que figurou como sócio, “<em>somente em ações ajuizadas até dois anos depois de averbada a modificação do contrato</em>”. O prazo começa no registro da saída e termina no ajuizamento da ação. Soraya registrou a saída na Junta em dezembro de 2021, e Joana ajuizou a reclamação em outubro de 2023: menos de dois anos. É a letra A. 🔍 A B e a C começam a contar do afastamento, em janeiro de 2019, que não é o marco da lei; a B ainda estica a conta até a execução, quando o que importa é a data da ação. E a D apaga o prazo: o ex-sócio não responde “a qualquer tempo”. Resposta: <strong>A</strong>.",
  },
  pegadinha:
    "A armadilha é usar a data da vida real. 🎭 Soraya saiu da empresa em janeiro de 2019, e por essa conta os dois anos teriam acabado em janeiro de 2021, muito antes da ação de Joana. Mas a CLT conta da averbação: para esse prazo, a saída que vale é a registrada na Junta, em dezembro de 2021, e a janela ficou aberta até dezembro de 2023. 🧠 <strong>Fixa assim:</strong> o prazo do ex-sócio começa na averbação da saída e para no ajuizamento da ação. E ele é o último da fila: primeiro a empresa devedora, depois os sócios atuais, só então os retirantes, exatamente a ordem que a história segue. Se ficar comprovada fraude na alteração do contrato, ele responde solidariamente com os demais (parágrafo único).",
  noticia: {
    titulo: "📰 Tá rolando: nenhuma data do 48º até 4 de janeiro",
    texto:
      "📌 O calendário do 48º não tem nenhuma data entre hoje e 3 de janeiro. Depois, vem tudo em sequência. 📍 <strong>4 de janeiro:</strong> os locais da prova objetiva e a lista dos pedidos de atendimento especializado deferidos e indeferidos. 📝 <strong>10 de janeiro:</strong> a prova, das 13h às 18h (horário de Brasília), com os portões fechando às 12h30, e o gabarito preliminar no mesmo dia. ⚖️ <strong>12 a 14 de janeiro:</strong> o prazo de recurso contra o gabarito preliminar. 📊 <strong>27 de janeiro:</strong> o gabarito definitivo e o resultado preliminar da 1ª fase. Todas as datas estão em <a href=\"" +
      APP_URL +
      "/editais/48-exame-oab\" style=\"color:#c8a04a;font-weight:600;\">aprovaoab.app.br/editais/48-exame-oab</a>.",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "O CPP tem duas regras que parecem brigar. O art. 798 diz que os prazos são “<em>contínuos e peremptórios, não se interrompendo por férias, domingo ou dia feriado</em>”. E o art. 798-A, incluído pela Lei 14.365/2022, suspende o curso dos prazos de 20 de dezembro a 20 de janeiro, como o CPC e a CLT. As duas valem juntas: férias, domingo e feriado não interrompem o prazo penal, mas essa janela de fim de ano suspende. E mesmo a janela tem três exceções: os casos “<em>que envolvam réus presos, nos processos vinculados a essas prisões</em>”, os procedimentos da Lei Maria da Penha e as medidas urgentes, “<em>mediante despacho fundamentado do juízo competente</em>”. Nessas três, pode haver até audiência e sessão de julgamento no período. 🔒 A regra vale desde junho de 2022, antes do corte de legislação do 48º.",
  },
  dica:
    "São <strong>26 dias</strong> até 10 de janeiro. 🧭 Pra revisar prazo do jeito que a FGV cobra, faça uma ficha de quatro linhas para cada prazo que você estuda: o número; de quando se conta e até quando; se é em dias úteis (prazo processual no CPC e na CLT) ou contínuo (no CPP); e o que suspende ou interrompe. Se você só sabe a primeira linha, ainda não sabe o prazo. 🎯 Pra saber onde você está nas matérias, o <a href=\"" +
    APP_URL +
    "/dashboard\" style=\"color:#c8a04a;font-weight:600;\">diagnóstico</a> leva 10 minutos e é de graça. Boa semana. 🍀",
  examDays: 26,
  examLabel: "até a 1ª fase do 48º",
}

// Semana de Natal, 18 dias antes da 1ª fase do 48º (envio previsto para quarta, 23/12).
// Termômetro sem matéria: o tamanho da prova, o ângulo guardado desde a #28.
//
// SEM TRAVESSÃO no conteúdo (decisão do Pedro de 23/set/2026).
//
// Termômetro medido em 22/dez/2026 no CADERNO oficial de cada prova, e não no acervo
// (scratchpad/n29/conta29.cjs e parte29.cjs): o acervo resume o texto das provas antigas
// (no 30º, 12% menos palavras que o caderno; do 41º em diante, menos de 1%, fora o 43º,
// que tem 78 questões no banco). Palavras das 80 questões, sem cabeçalho, rodapé nem a
// letra das alternativas: 38º 14.453, 39º 14.722, 40º 14.282, 41º 14.774, 42º 14.486,
// 43º 14.907, 44º 14.654, 45º 15.004, 46º 14.916 e 47º 16.590 (e, de 2019, 28º 14.715 e
// 30º 15.539). Acima de 200 palavras: de 22 a 39 questões nas outras nove, 47 no 47º;
// abaixo de 150: de 19 a 31, e 10 no 47º. Caso e alternativas: 49,5% do texto do 47º nas
// alternativas, contra 48,4% a 53,0% nas outras nove. Questões mais longas: 30 do 47º (324
// palavras, também a maior em caracteres) e 52 do 40º (377). Controles: o 47º do caderno
// bate com o acervo (80 de 80 casadas, 77 com o mesmo número de palavras; a 30 tem 324 nos
// dois) e o 30º não bate (69 casadas, 15 iguais). O caderno do 35º tem a fonte embaralhada
// e ficou de fora; as provas de 2020 a 2023 não foram medidas no caderno, por isso o texto
// não diz "a mais longa de todas".
//
// Questão: 30 do caderno tipo 1 do 47º (prova de 6/9/2026), gabarito preliminar e definitivo
// C (definitivo: s.oab.org.br/arquivos/2026/09/572dc8e2-78a0-4e37-b6de-20709e2c59ab.pdf).
// Texto do caderno, igual ao do acervo. Lei 9.784/1999, arts. 48 e 49; CF, art. 5º, XXXV.
//
// Notícia: ADI 7.768, rel. Alexandre de Moraes, proposta pelo Conselho Federal da OAB;
// sustentações orais em 9/12/2026 e julgamento a ser retomado sem data definida
// (oab.org.br/noticia/64955; conjur.com.br/2026-dez-09/stf-comeca-a-julgar-monitoramento-
// de-conversas-entre-presos-e-advogados). Leis na Câmara: Lei 8.906/1994, art. 7º, III; LEP,
// arts. 41-B e 52, V; Lei 11.671/2008, art. 3º, § 2º (os dois últimos da Lei 13.964/2019);
// Lei 15.358/2026 (Marco Legal do Combate ao Crime Organizado), que incluiu o art. 41-B, em
// vigor desde a publicação (DOU de 25/3/2026), antes do corte de legislação do 48º.
//
// Você sabia: Lei 4.090/1962 (ementa) e Lei 4.749/1965, arts. 1º e 2º, § 2º (a Câmara não
// registra alteração nem revogação); CLT, art. 611-B, V. A questão do 13º é a 70 do caderno
// tipo 1 do XXX Exame (prova de 20/10/2019); o gabarito oficial dela não foi achado, por isso
// o texto não diz qual alternativa era a certa.
export const EDICAO_29: NewsletterEdicao = {
  numero: 29,
  subject: "☕ Café com OAB #29: o 47º foi a prova mais longa das últimas dez",
  preheader:
    "Contei as palavras das dez últimas provas no caderno oficial: o 47º teve 1,7 mil a mais que o 46º, nas mesmas 5 horas. E faltam 18 dias para a sua.",
  intro: [
    "Semana de Natal, e faltam 18 dias para a 1ª fase do 48º. Se o tempo de estudo encolher nos dias de festa, esta edição ajuda a escolher o que fazer com ele. 🎄",
    "O termômetro mediu o tamanho das dez últimas provas, palavra por palavra, no caderno oficial de cada uma. O 47º, de setembro, foi a mais longa delas. 📏",
    "E a questão da semana é a mais longa do 47º: 324 palavras, e as quatro alternativas falam em separação de Poderes. ⚖️",
  ],
  termometro:
    "🟡 <strong>O 47º foi a prova mais longa das últimas dez.</strong> Contei as palavras das 80 questões no caderno oficial de cada prova, do 38º ao 47º Exame. As nove primeiras ficaram entre 14,3 mil e 15 mil palavras. O 47º, de setembro, teve 16,6 mil: 1,7 mil a mais que o 46º. É como se o 46º tivesse 9 questões a mais para ler, nas mesmas 5 horas. 📏 <strong>Não foi uma questão gigante.</strong> A mais longa do 47º tem 324 palavras, e o 40º já tinha trazido uma de 377. O que cresceu foi a questão comum: 47 das 80 passaram de 200 palavras, contra 22 a 39 nas outras nove provas, e só 10 ficaram abaixo de 150, contra 19 a 31. E cresceram juntos o caso e as alternativas, que seguem com metade das palavras. 🔮 Não dá para saber se o 48º vai manter esse tamanho. Mas treinar para a prova longa e receber uma curta é bem melhor do que o contrário.",
  questao: {
    titulo: "🎯 A questão da semana: a mais longa do 47º",
    fonte: "FGV · Exame de Ordem XLVII/2026 · questão 30 do caderno tipo 1",
    enunciado:
      "A sociedade empresária Esperança formulou dois pedidos perante a Administração Pública. Um deles corresponde ao deferimento de um ato administrativo simples vinculado, para o qual preenche os respectivos requisitos previstos em lei. O outro diz respeito a um ato administrativo simples discricionário, em relação ao qual houve a apresentação da documentação pertinente, para fins de apreciação. Ocorre que a Administração Pública está inerte em relação aos aludidos pleitos há mais de dois anos, razão pela qual você, como advogado(a), foi contratado(a) para adotar as medidas pertinentes em juízo, com o objetivo de defender os interesses da mencionada pessoa jurídica. Assinale a opção que indica a conduta que você, corretamente, deve adotar.",
    alternativas: [
      { letra: "A", texto: "As ações ajuizadas devem, em ambos os casos, pleitear apenas o reconhecimento da omissão administrativa, com a determinação para que haja o pronunciamento da autoridade competente, considerando que em nenhuma das hipóteses o Judiciário poderá reconhecer o direito subjetivo ao ato pretendido sem violar o princípio da separação de Poderes." },
      { letra: "B", texto: "Somente deve ser ajuizada ação com o objetivo de obter reconhecimento da omissão administrativa, com a determinação para que haja o pronunciamento da autoridade competente em relação ao ato vinculado, na medida em que os atos discricionários não podem ser submetidos ao controle jurisdicional, em razão do princípio da separação de Poderes." },
      { letra: "C", texto: "Deve ser ajuizada ação para obter o reconhecimento da omissão administrativa, com a determinação para que haja o pronunciamento da autoridade competente, no que concerne ao ato discricionário, e para o reconhecimento do direito subjetivo à obtenção do ato vinculado, providência, nesse último caso, que não viola o princípio da separação de Poderes." },
      { letra: "D", texto: "Nas duas situações, deve ser ajuizada ação para obter o deferimento do ato, pois o preenchimento dos requisitos previstos em lei para o ato vinculado e a apresentação da documentação pertinente para o ato discricionário ensejam o direito subjetivo à obtenção de ambas as providências pelo Judiciário, sem que haja a violação ao princípio da separação de Poderes." },
    ],
    gabarito: "C",
    comentario:
      "A questão parece pedir a teoria inteira do controle judicial, mas pede duas respostas, uma para cada pedido. 🔍 <strong>Ato vinculado:</strong> a empresa preenche os requisitos da lei, e não sobra escolha para a Administração. Por isso o juiz pode reconhecer o direito ao ato sem invadir a função de ninguém. <strong>Ato discricionário:</strong> a escolha é da Administração, e o juiz não pode fazê-la no lugar dela. Mas o silêncio também não vale: a Administração “<em>tem o dever de explicitamente emitir decisão</em>”, diz a lei do processo administrativo federal (Lei 9.784/1999, art. 48). Então o juiz reconhece a omissão e manda decidir. É a letra C. 🚫 A A nega ao juiz o que ele pode fazer no ato vinculado. A D dá a ele, no discricionário, uma escolha que não é dele. E a B pede só uma decisão sobre o vinculado e desiste do discricionário, como se ele escapasse do controle judicial, quando “<em>a lei não excluirá da apreciação do Poder Judiciário lesão ou ameaça a direito</em>” (CF, art. 5º, XXXV). Resposta: <strong>C</strong>.",
  },
  pegadinha:
    "A armadilha é a separação de Poderes, que aparece nas quatro alternativas. 🎭 A A e a B usam o princípio para tirar poder do juiz; a D, para dar poder demais a ele; e a certa, para marcar o limite: reconhecer o direito ao ato vinculado “<em>não viola o princípio da separação de Poderes</em>”. Quem escolhe pela expressão pode marcar qualquer uma. 🧠 <strong>Fixa assim:</strong> diante do silêncio da Administração, o juiz faz o que a lei já decidiu. No ato vinculado, a lei decidiu tudo, e ele reconhece o direito; no discricionário, a lei deixou a escolha para o administrador, e ele só manda decidir. E repare no que não muda nada: “simples” está nos dois pedidos (é o ato que nasce da vontade de um único órgão), e os “mais de dois anos” só mostram uma demora muito além do razoável. Na esfera federal, depois de concluída a instrução, a Administração tem “<em>o prazo de até trinta dias para decidir</em>”, prorrogável uma vez por igual período, com motivação expressa (Lei 9.784/1999, art. 49).",
  noticia: {
    titulo: "📰 Tá rolando: o STF e a conversa entre preso e advogado",
    texto:
      "⚖️ No dia 9 de dezembro, o Plenário do STF começou a julgar a ADI 7.768, em que a OAB questiona regras do Pacote Anticrime (Lei 13.964/2019) sobre o monitoramento nos presídios. Os ministros ouviram as sustentações orais, e o julgamento continua em data ainda não marcada. A OAB defendeu que o atendimento entre advogado e preso só seja monitorado em situações excepcionais, “<em>mediante decisão judicial específica, individualizada e fundamentada</em>”; a Procuradoria-Geral da República defendeu a validade das regras. 📚 <strong>Para a prova, o que já está na lei:</strong> é direito do advogado “<em>comunicar-se com seus clientes, pessoal e reservadamente, mesmo sem procuração, quando estes se acharem presos</em>”, ainda que incomunicáveis (Estatuto da Advocacia, art. 7º, III). No regime disciplinar diferenciado, as entrevistas são monitoradas, menos as com o defensor, e nos presídios federais de segurança máxima o monitoramento não alcança o atendimento advocatício; nos dois casos, “<em>salvo expressa autorização judicial em contrário</em>” (LEP, art. 52, V, e Lei 11.671/2008, art. 3º, § 2º). É o alcance dessa exceção que está em julgamento. 🔒 E, desde março, o Marco Legal do Combate ao Crime Organizado (Lei 15.358/2026) diz para onde vai a conversa entre advogado e cliente monitorada por “<em>razões fundadas de conluio criminoso reconhecidas judicialmente</em>”: só para o juízo que controla a legalidade da investigação, e não para o que julga a ação penal (LEP, art. 41-B).",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "O 13º salário nasceu com nome de Natal. A ementa da Lei 4.090, de 1962, é “<em>Institui a gratificação de Natal para os trabalhadores</em>”. Em 1965, a Lei 4.749 dividiu o pagamento em duas partes: um adiantamento de metade do salário entre fevereiro e novembro e o restante “<em>até o dia 20 de dezembro de cada ano</em>”. E quem quer o adiantamento junto com as férias tem que pedir “<em>no mês de janeiro do correspondente ano</em>”. 🎄 O nome de Natal ainda cai na prova. No XXX Exame, em 2019, a FGV usou os dois nomes na mesma questão, “<em>13º salário</em>” e “<em>gratificação natalina</em>”, e armou duas pegadinhas com o calendário e com a negociação coletiva: uma alternativa mandava pedir o adiantamento com as férias em março, e outra deixava a convenção coletiva suprimir o 13º, o que a CLT proíbe (art. 611-B, V).",
  },
  dica:
    "São <strong>18 dias</strong> até 10 de janeiro, e sobram dois domingos: 27 de dezembro e 3 de janeiro. 🧭 Use um deles para a última prova inteira, das 13h às 18h, como no dia: 80 questões seguidas, sem parar para conferir o gabarito. Se der, escolha uma prova recente que você ainda não fez; o 47º, a mais longa, é o melhor treino de fôlego. O objetivo não é a nota, é chegar à questão 80 lendo com a mesma atenção da questão 1. 🎯 Se preferir fazer no app, o <a href=\"" +
    APP_URL +
    "/dashboard/simulados\" style=\"color:#c8a04a;font-weight:600;\">simulado</a> tem 80 questões, com as matérias na ordem da prova, e um cronômetro de 5 horas que não para (no plano grátis, é um por conta). Como sorteia questões de vários Exames, ele tem, em média, menos texto que o 47º. Boa semana e feliz Natal. 🎄",
  examDays: 18,
  examLabel: "até a 1ª fase do 48º",
}

// Semana do Ano-Novo, 12 dias antes da 1ª fase do 48º (envio previsto para terça, 29/12).
// Termômetro sem matéria: quanto do 47º voltou a uma regra ou a um artigo das nove provas
// anteriores. A #19 (Eleitoral) e a #22 (ECA) mostraram repetição dentro de uma matéria;
// aqui a medida é a prova inteira, para responder se vale refazer prova antiga na reta final.
//
// SEM TRAVESSÃO no conteúdo (decisão do Pedro de 23/set/2026).
//
// Termômetro medido em 28/dez/2026 no CADERNO oficial de cada prova (scratchpad/n30):
// corpus30.cjs separa enunciado e alternativas das 800 questões do 38º ao 47º;
// similar30.cjs compara cada questão do 47º com as 720 do 38º ao 46º (TF-IDF de palavras e
// de pares de palavras, cosseno) e guarda a mais parecida de cada uma. Li os 29 pares com
// semelhança de 0,10 ou mais e classifiquei à mão (classifica30.json): 6 com a mesma regra
// decidindo as duas questões, 5 com o mesmo artigo e outra pergunta, 18 só com o mesmo
// tema. Controles: os pares já conhecidos (47º q20 com 43º q20; 45º q71 com 40º q74) saem
// em primeiro lugar; entre matérias diferentes, a semelhança chega a 0,142, então ela só
// escolhe o que ler, e a leitura decide. Abaixo de 0,10 não li, por isso o texto fala em
// piso. Gabaritos oficiais dos pares da mesma regra: 47º tipo 1 (definitivo), 46º tipo 3
// (oab.fgv.br/arq/649/103500_oab261_gabarito_definitivo.pdf), 44º tipo 1
// (s.oab.org.br/arquivos/2025/09/b6fb7503-e2cf-4e9b-8b0a-9b822df591fe.pdf), 43º tipo 1
// (s.oab.org.br/arquivos/2025/05/2d003602-840e-4ef2-9a4a-004144a35268.pdf) e 40º tipo 1
// (s.oab.org.br/arquivos/2024/04/b64dd2cd-94fb-47fa-90b6-459e2d375a69.pdf).
//
// Questão: 27 do caderno tipo 1 do 47º (prova de 6/9/2026), gabarito definitivo A. Texto do
// caderno, igual ao do acervo. CF, arts. 151, III, e 148, I. A irmã é a 29 do caderno tipo 1
// do 44º (prova de 17/8/2025), gabarito definitivo A; a alternativa da calamidade é a B.
//
// Notícia: ADI 5.334, rel. Nunes Marques, proposta pela PGR, julgamento concluído em
// dezembro de 2026, por maioria (conjur.com.br/2026-dez-26/supremo-mantem-inscricao-na-oab-
// para-advogados-publicos-e-dispensa-defensores; direitonews.com.br/2026/12/defensores-
// publicos-nao-precisam-inscricao-oab-advogados-publicos-sim-decide-stf.html). Tema 936
// (RE 609.517), abril de 2026. Leis na Câmara: Lei 8.906/1994, art. 3º, § 1º; LC 80/1994,
// art. 4º, § 6º (incluído pela LC 132/2009). Edital do 48º, item 3.4.1.2.
//
// Você sabia: CF, art. 150, III, b e c, e § 1º (redação da EC 42/2003); arts. 155, III
// (IPVA), e 156, I (IPTU). Local de prova: cronograma do edital do 48º (4/1/2027).
export const EDICAO_30: NewsletterEdicao = {
  numero: 30,
  subject: "☕ Café com OAB #30: a FGV repetiu regra, e até pegadinha",
  preheader:
    "Comparei o 47º com as nove provas anteriores: pelo menos 11 das 80 questões voltaram a uma regra ou a um artigo que já tinha caído. E a sua prova é em 12 dias.",
  intro: [
    "Última semana do ano, e faltam 12 dias para a 1ª fase do 48º. A pergunta desta edição é de reta final: vale a pena refazer prova antiga? 🗓️",
    "O termômetro responde com o 47º: comparei as 80 questões com as das nove provas anteriores, e a FGV voltou a regras que já tinha cobrado. Em dois casos, repetiu até a alternativa errada. 🔁",
    "E a questão da semana se passa nesta mesma semana do calendário: uma lei federal publicada em 29 de dezembro isenta o IPTU do ano seguinte. ⚖️",
  ],
  termometro:
    "🟡 <strong>Pelo menos 11 das 80 questões do 47º voltaram a uma regra ou a um artigo das provas anteriores.</strong> Comparei o texto de cada questão do 47º, de setembro, com o das 720 questões do 38º ao 46º, no caderno oficial, e li os 29 pares mais parecidos. 🔁 <strong>Em 6, a mesma regra decidia as duas questões:</strong> a União não pode isentar imposto municipal (44º e 47º); em regra, não há ITBI quando o sócio integraliza o capital com um imóvel (40º e 47º); a representação por captação ilícita de sufrágio vai até a diplomação (43º e 47º); a empresa responde por crime ambiental cometido por decisão do seu representante, em benefício dela (44º e 47º); o regime de bens segue a lei do país do domicílio dos noivos (46º e 47º); e o governador decreta a intervenção no município, sem ordem judicial, quando faltam as contas ou o mínimo da educação (46º e 47º). <strong>Em outras 5, voltou o artigo, com outra pergunta:</strong> qual estado cobra o ITCMD, o parcelamento da dívida na execução, a equiparação salarial, o recurso adesivo e o servidor com regime próprio de previdência. 🎭 E em duas a FGV repetiu até a alternativa errada: a calamidade pública como licença para a União isentar, e a empresa que não poderia responder por crime. 📌 São 11 de 80, cerca de uma em cada sete, e o número é um piso: comparei só com nove provas, e a busca por texto parecido não acha a regra que volta escrita de outro jeito.",
  questao: {
    titulo: "🎯 A questão da semana: a lei de 29 de dezembro",
    fonte: "FGV · Exame de Ordem XLVII/2026 · questão 27 do caderno tipo 1",
    enunciado:
      "Em razão de grave calamidade pública causada por fortes enchentes no território do Município Alfa no final de 2024, a União transferiu a tal Município, devidamente autorizada por lei específica, vultosos recursos para combater os efeitos da calamidade natural. De modo a também aliviar a pressão tributária sobre os cidadãos dessa municipalidade, lei ordinária federal, publicada em 29/12/2024, previu também a isenção de Imposto sobre a Propriedade Predial e Territorial Urbana (IPTU) nesse Município, durante todo o ano de 2025. Sabendo-se que o fato gerador do IPTU, nesse Município, ocorre em 1º de janeiro de cada ano, assinale a afirmativa correta.",
    alternativas: [
      { letra: "A", texto: "Tal isenção, ainda que concedida por razões humanitárias, viola a autonomia tributária municipal, por ter sido concedida pela União." },
      { letra: "B", texto: "Por configurar lei de isenção mais benéfica ao contribuinte, seu efeito de impedir a cobrança do IPTU poderá ser produzido imediatamente." },
      { letra: "C", texto: "Tal lei, embora constitucional, não poderá produzir seus efeitos em 1º de janeiro de 2025, sob pena de violação à anterioridade tributária nonagesimal." },
      { letra: "D", texto: "Tratando-se de estado de calamidade pública, existe autorização constitucional para que o Congresso Nacional, com sanção do Presidente da República, conceda esse tipo de isenção." },
    ],
    gabarito: "A",
    comentario:
      "A questão parece pedir a data em que a isenção começa, mas a resposta vem antes: quem pode dar essa isenção? 🔍 O IPTU é imposto municipal, e a Constituição proíbe a União de “<em>instituir isenções de tributos da competência dos Estados, do Distrito Federal ou dos Municípios</em>” (art. 151, III). Quem tem o poder de cobrar o imposto é quem pode dispensá-lo, e a União, que não cobra IPTU, não pode isentá-lo, nem pelo melhor dos motivos. É a letra A. 🚫 A B e a C discutem a partir de quando a isenção valeria, como se ela valesse; a C chega a dizer que a lei é constitucional. E a D inventa uma autorização que a Constituição não dá. 🔁 <strong>A FGV já tinha cobrado essa regra no 44º, em 2025,</strong> com a mesma cena: calamidade no município, dinheiro da União e isenção federal de IPTU. Lá, a certa dizia que a isenção “<em>deveria ter sido veiculada por lei municipal</em>”. Resposta: <strong>A</strong>.",
  },
  pegadinha:
    "A isca é a calamidade pública, e ela funciona porque existe na Constituição tributária, só que para outra coisa. 🎭 A calamidade deixa a União <strong>cobrar mais</strong>: por lei complementar, ela pode instituir empréstimo compulsório “<em>para atender a despesas extraordinárias, decorrentes de calamidade pública, de guerra externa ou sua iminência</em>” (art. 148, I). Nada ali deixa a União abrir mão do imposto de outro ente. No 44º, uma alternativa errada dizia que, na calamidade, a União “<em>fica autorizada por lei federal a conceder isenção de qualquer imposto municipal</em>”; no 47º, a D fala em “<em>autorização constitucional</em>” para o Congresso. Quem guarda a palavra e esquece a regra cai nas duas. 🧠 <strong>Fixa assim:</strong> isenção vem de quem tem o poder de cobrar. Imposto municipal, lei municipal.",
  noticia: {
    titulo: "📰 Tá rolando: advogado público precisa de OAB, e defensor, não",
    texto:
      "⚖️ Em dezembro, o STF concluiu o julgamento da ADI 5.334, em que a Procuradoria-Geral da República questionou regras do Estatuto da Advocacia. Por maioria, seguindo o relator, Nunes Marques, a Corte manteve obrigatória a inscrição na OAB para os advogados públicos (da AGU, das procuradorias e afins), que, quando atuam nas funções do cargo, respondem só às corregedorias da própria carreira. E dispensou dela os defensores públicos. Para a advocacia pública, a conclusão repete a do Tema 936, julgado em abril. 📚 <strong>Para a prova:</strong> a letra do Estatuto não mudou. Exercem advocacia, “<em>além do regime próprio a que se subordinem</em>”, os integrantes da Advocacia-Geral da União, da Procuradoria da Fazenda Nacional, “<em>da Defensoria Pública</em>” e das procuradorias de Estados, Distrito Federal e Municípios (art. 3º, § 1º). O que o STF fixou foi a leitura: o defensor está na lista, mas não depende de inscrição, porque a capacidade postulatória dele “<em>decorre exclusivamente de sua nomeação e posse no cargo público</em>” (Lei Complementar 80/1994, art. 4º, § 6º). E o edital do 48º avisa que a resposta pode ter de refletir “<em>a jurisprudência pacificada dos Tribunais Superiores</em>” (item 3.4.1.2).",
  },
  curiosidade: {
    titulo: "💡 Você sabia?",
    texto:
      "Lei que aumenta imposto, publicada nestes últimos dias do ano, em regra não vale em 1º de janeiro. A Constituição exige duas esperas: o ano seguinte ao da publicação e mais 90 dias, porque o imposto não pode ser cobrado antes de decorridos “<em>noventa dias da data em que haja sido publicada a lei que os instituiu ou aumentou</em>” (art. 150, III, b e c). Mas há exceções, e uma delas pega justamente dois impostos cujo fato gerador costuma ser 1º de janeiro: a espera de 90 dias não se aplica “<em>à fixação da base de cálculo dos impostos previstos nos arts. 155, III, e 156, I</em>”, que são o IPVA e o IPTU (art. 150, § 1º). Por isso o município que atualiza o valor dos imóveis numa lei publicada até 31 de dezembro já usa a base nova no IPTU do ano que começa. A alíquota, não: lei que aumenta a alíquota do IPTU espera os 90 dias. 🎆",
  },
  dica:
    "São <strong>12 dias</strong> até 10 de janeiro. 🧭 Se a FGV repete regra, a revisão que mais rende agora é a dos seus erros. Pegue as questões que você errou nas últimas provas e simulados e escreva, para cada uma, em uma linha, a regra que decidia a questão, como “isenção de imposto municipal, só por lei municipal”. Na véspera, você relê só as linhas, e não as questões. 🎯 No app, o <a href=\"" +
    APP_URL +
    "/dashboard/treino\" style=\"color:#c8a04a;font-weight:600;\">treino</a> puxa as matérias em que você mais erra e não repete questão que você já acertou. 📍 E anote: pelo cronograma do edital, o local de prova sai na segunda, 4 de janeiro, em oab.fgv.br. Boa semana e feliz Ano-Novo. 🎆",
  examDays: 12,
  examLabel: "até a 1ª fase do 48º",
}

// ATENÇÃO: o cron de segunda recria o rascunho da CURRENT_EDICAO sem checar se ela
// já foi enviada. Esquecer de mover este ponteiro gera, no Resend, um rascunho
// idêntico ao da semana passada. Aconteceu em 03/ago/2026 com a #8, em
// 21/set/2026 com a #15, em 28/set/2026 com a #16, em 05/out/2026 com a #17, em
// 12/out/2026 com a #18, em 19/out/2026 com a #19, em 26/out/2026 com a #20, em
// 02/nov/2026 com a #21 e em 09/nov/2026 com a #22.
export const CURRENT_EDICAO: NewsletterEdicao = EDICAO_30
