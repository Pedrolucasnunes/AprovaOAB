// Esqueleto dos e-mails de aviso: o de cobrança, o do Passe e os da campanha,
// para a série parecer uma só. Puro (sem imports), porque o script de campanha
// também o carrega fora do Next.

export type BlocoDeEmail = string | { lista: string[] }

export function buildAvisoHtml(o: {
  titulo: string
  corTitulo: string
  greeting: string
  paragrafos: BlocoDeEmail[]
  destaque: string | null
  ctaUrl: string
  ctaLabel: string
  rodape: string
  /** Texto de prévia que a caixa de entrada mostra ao lado do assunto. */
  preheader?: string
  /** Só em e-mail de marketing: o link de saída (`lib/email-optout.ts`). */
  descadastroUrl?: string
  /** Link discreto logo abaixo do botão, para uma segunda opção. */
  linkSecundario?: { url: string; label: string }
}): string {
  const paragrafosHtml = o.paragrafos
    .map((p) =>
      typeof p === "string"
        ? `<p style="margin: 0 0 16px 0; color: #1f2937; font-size: 15px; line-height: 1.6;">${p}</p>`
        : `<ul style="margin: 0 0 16px 0; padding: 0 0 0 20px; color: #1f2937; font-size: 15px; line-height: 1.6;">${p.lista
            .map((item) => `<li style="margin: 0 0 6px 0;">${item}</li>`)
            .join("")}</ul>`,
    )
    .join("\n    ")

  const destaqueHtml = o.destaque
    ? `<div style="margin: 0 0 28px 0; padding: 16px; background-color: #fffbeb; border-left: 4px solid #f59e0b; border-radius: 0 8px 8px 0;">
      <p style="margin: 0; color: #1f2937; font-size: 14px; line-height: 1.6;">${o.destaque}</p>
    </div>`
    : `<div style="height: 12px;"></div>`

  const preheaderHtml = o.preheader
    ? `<div style="display: none; max-height: 0; overflow: hidden; opacity: 0;">${o.preheader}</div>`
    : ""

  const descadastroHtml = o.descadastroUrl
    ? `<p style="margin: 24px 0 0 0; padding-top: 16px; border-top: 1px solid #e5e7eb; color: #9ca3af; font-size: 12px; line-height: 1.5;">
      Você recebe este e-mail porque tem conta no AprovaOAB. Não quer mais receber e-mails como este?
      <a href="${o.descadastroUrl}" style="color: #6b7280; text-decoration: underline;">Descadastrar</a>.
      Os e-mails da sua conta, como o código de acesso, continuam chegando.
    </p>`
    : ""

  return `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><title>${o.titulo}</title></head>
<body style="margin: 0; padding: 32px 16px; background-color: #f9fafb; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;">
  ${preheaderHtml}
  <div style="max-width: 560px; margin: 0 auto; background-color: white; border-radius: 12px; padding: 40px 32px; box-shadow: 0 1px 3px rgba(0,0,0,0.05);">
    <h1 style="margin: 0 0 8px 0; color: ${o.corTitulo}; font-size: 24px; font-weight: 700;">${o.titulo}</h1>
    <p style="margin: 0 0 24px 0; color: #4b5563; font-size: 16px;">${o.greeting}</p>
    ${paragrafosHtml}
    ${destaqueHtml}
    <a href="${o.ctaUrl}" style="display: inline-block; padding: 12px 24px; background-color: #10b981; color: white; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 15px;">
      ${o.ctaLabel}
    </a>${
      o.linkSecundario
        ? `
    <p style="margin: 14px 0 0 0; font-size: 13px; line-height: 1.5;">
      <a href="${o.linkSecundario.url}" style="color: #6b7280; text-decoration: underline;">${o.linkSecundario.label}</a>
    </p>`
        : ""
    }
    <p style="margin: 32px 0 0 0; color: #4b5563; font-size: 14px; line-height: 1.6;">
      ${o.rodape}
    </p>
    <p style="margin: 24px 0 0 0; color: #9ca3af; font-size: 13px; line-height: 1.5;">
      Time AprovaOAB
    </p>
    ${descadastroHtml}
  </div>
</body>
</html>`
}
