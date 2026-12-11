/**
 * Testi delle email, in italiano. Restano qui e non nei service,
 * così si correggono senza toccare la logica.
 */
export interface MailContent {
  subject: string;
  text: string;
  html: string;
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function verifyEmailTemplate(firstName: string, link: string): MailContent {
  const name = escapeHtml(firstName);
  const href = escapeHtml(link);
  return {
    subject: 'Nido · conferma la tua email',
    text: [
      `Ciao ${firstName},`,
      '',
      'grazie per esserti registrato su Nido. Per confermare la tua email apri questo link:',
      link,
      '',
      'Il link vale 24 ore e si può usare una sola volta.',
      "Dopo la verifica l'account dovrà essere approvato dalla segreteria.",
      '',
      "Se non sei stato tu a registrarti, ignora questa email.",
    ].join('\n'),
    html: `<p>Ciao ${name},</p>
<p>grazie per esserti registrato su Nido. Per confermare la tua email premi il pulsante:</p>
<p><a href="${href}" style="display:inline-block;padding:10px 18px;background:#0f766e;color:#fff;border-radius:6px;text-decoration:none">Conferma email</a></p>
<p>Oppure copia questo indirizzo nel browser:<br>${href}</p>
<p>Il link vale 24 ore e si può usare una sola volta. Dopo la verifica l'account dovrà essere approvato dalla segreteria.</p>
<p>Se non sei stato tu a registrarti, ignora questa email.</p>`,
  };
}
