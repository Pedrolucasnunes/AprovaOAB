import Link from "next/link"
import type { Metadata } from "next"
import { ArrowLeft } from "lucide-react"

// Ver o comentário em app/termos-de-uso/page.tsx — mesma correção.
export const metadata: Metadata = {
  title: "Política de Privacidade",
  description:
    "Como o AprovaOAB coleta, usa e protege seus dados: quais informações são guardadas, com quem são compartilhadas e como exercer seus direitos pela LGPD.",
  alternates: { canonical: "/politica-de-privacidade" },
}

export default function PoliticaDePrivacidadePage() {
  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-3xl px-4 py-12">
        <Link
          href="/"
          className="mb-8 inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar
        </Link>

        <h1 className="mb-2 text-3xl font-bold text-foreground">Política de Privacidade</h1>
        <p className="mb-10 text-sm text-muted-foreground">Última atualização: dezembro de 2026</p>

        <div className="space-y-8 text-sm leading-7 text-muted-foreground">
          <section>
            <h2 className="mb-3 text-base font-semibold text-foreground">1. Quem somos</h2>
            <p>
              A AprovaOAB (<strong className="text-foreground">aprovaoab.app.br</strong>) é uma plataforma de preparação
              inteligente para o Exame da Ordem dos Advogados do Brasil (OAB), desenvolvida para ajudar estudantes a
              organizarem seus estudos, praticarem questões e acompanharem seu desempenho.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-base font-semibold text-foreground">2. Dados que coletamos</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li><strong className="text-foreground">Dados de cadastro:</strong> nome completo e endereço de e-mail.</li>
              <li><strong className="text-foreground">Dados de autenticação:</strong> quando você usa o Login com Google, recebemos seu nome e e-mail fornecidos pelo Google.</li>
              <li><strong className="text-foreground">Dados de uso:</strong> respostas de questões, resultados de simulados e eventos da agenda de estudos.</li>
              <li><strong className="text-foreground">Dados de pagamento:</strong> o pagamento é feito na Stripe. Guardamos o identificador de cliente e a situação da compra, nunca o número do cartão.</li>
              <li><strong className="text-foreground">Integração com Google Calendar:</strong> se você optar por conectar sua conta do Google Calendar, armazenamos tokens de acesso para criar e gerenciar eventos em seu calendário. Você pode revogar esse acesso a qualquer momento.</li>
            </ul>
          </section>

          <section>
            <h2 className="mb-3 text-base font-semibold text-foreground">3. Como usamos seus dados</h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>Criar e gerenciar sua conta na plataforma.</li>
              <li>Personalizar sua experiência de estudos e gerar relatórios de desempenho.</li>
              <li>Sincronizar eventos de estudo com o Google Calendar, quando autorizado.</li>
              <li>Enviar comunicações importantes sobre sua conta (ex.: confirmação de e-mail).</li>
              <li>Enviar a newsletter e ofertas do AprovaOAB, com opção de descadastro em cada e-mail.</li>
            </ul>
          </section>

          <section>
            <h2 className="mb-3 text-base font-semibold text-foreground">4. Compartilhamento de dados</h2>
            <p>
              Não vendemos seus dados pessoais. Compartilhamos o necessário com os serviços que operam a plataforma, e
              alguns deles processam dados fora do Brasil:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li><strong className="text-foreground">Supabase:</strong> banco de dados e autenticação.</li>
              <li><strong className="text-foreground">Vercel:</strong> hospedagem da aplicação e contagem de visitas sem cookies.</li>
              <li><strong className="text-foreground">Google APIs:</strong> autenticação via Google e integração com Google Calendar.</li>
              <li><strong className="text-foreground">Stripe:</strong> pagamentos.</li>
              <li><strong className="text-foreground">Resend:</strong> envio de e-mails (nome e endereço).</li>
              <li><strong className="text-foreground">Microsoft Clarity:</strong> mapas de calor e gravação de navegação (categoria análise).</li>
              <li><strong className="text-foreground">Sentry:</strong> registro de erros.</li>
              <li><strong className="text-foreground">Cloudflare Turnstile:</strong> verificação de que quem se cadastra, entra ou pede e-mail de acesso é uma pessoa.</li>
              <li><strong className="text-foreground">Upstash:</strong> limite de tentativas para proteger contra abuso.</li>
            </ul>
          </section>

          <section>
            <h2 className="mb-3 text-base font-semibold text-foreground">5. Retenção de dados</h2>
            <p>
              Seus dados são mantidos enquanto sua conta estiver ativa. Ao solicitar a exclusão da conta, removemos
              todos os seus dados pessoais em até 30 dias, exceto quando obrigados por lei a mantê-los por período maior.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-base font-semibold text-foreground">6. Seus direitos</h2>
            <p>Você tem direito a:</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Acessar os dados que temos sobre você.</li>
              <li>Corrigir dados incorretos.</li>
              <li>Solicitar a exclusão dos seus dados.</li>
              <li>Revogar o acesso ao Google Calendar a qualquer momento nas configurações da plataforma.</li>
            </ul>
          </section>

          <section>
            <h2 className="mb-3 text-base font-semibold text-foreground">7. Segurança</h2>
            <p>
              Adotamos medidas técnicas para proteger seus dados, incluindo criptografia em trânsito (HTTPS) e
              armazenamento seguro de credenciais. Tokens do Google Calendar são armazenados de forma criptografada
              e nunca expostos ao lado do cliente.
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-base font-semibold text-foreground">8. Cookies e tecnologias de rastreamento</h2>
            <p>
              Utilizamos <strong className="text-foreground">Google Tag Manager</strong> e{" "}
              <strong className="text-foreground">Google Analytics 4</strong> para coletar
              métricas de uso — páginas visitadas, jornada dentro da plataforma e tipo
              de dispositivo. Esses dados nos ajudam a entender quais funcionalidades ajudam mais
              na sua preparação.
            </p>
            <p className="mt-3">
              <strong className="text-foreground">Base legal:</strong> os cookies de{" "}
              <strong className="text-foreground">análise</strong> (Google Analytics e Microsoft
              Clarity) são tratados com fundamento no{" "}
              <strong className="text-foreground">legítimo interesse</strong>. Eles registram como o
              site é usado, incluindo gravações de navegação e mapas de calor no caso do Clarity,
              ficam ativos por padrão, e você pode recusá-los a qualquer momento. Os cookies de{" "}
              <strong className="text-foreground">marketing</strong> dependem do seu{" "}
              <strong className="text-foreground">consentimento explícito</strong> e permanecem
              desativados até que você os autorize.
            </p>
            <p className="mt-3">
              Quando você compra, o nosso servidor registra a compra (produto e valor) no Google
              Analytics, sem nome nem e-mail, se você não tiver recusado a análise.
            </p>
            <p className="mt-3">
              Você pode revisar ou alterar suas preferências a qualquer momento clicando em{" "}
              <strong className="text-foreground">&ldquo;Gerenciar cookies&rdquo;</strong> no rodapé do site.
              Saiba mais sobre como o Google processa esses dados em{" "}
              <a
                href="https://policies.google.com/privacy"
                target="_blank"
                rel="noopener noreferrer"
                className="text-primary hover:underline"
              >
                policies.google.com/privacy
              </a>
              .
            </p>
          </section>

          <section>
            <h2 className="mb-3 text-base font-semibold text-foreground">9. Contato</h2>
            <p>
              Dúvidas sobre esta política? Entre em contato pelo e-mail{" "}
              <a href="mailto:contato.aprovaoab@gmail.com" className="text-primary hover:underline">
                contato.aprovaoab@gmail.com
              </a>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  )
}
